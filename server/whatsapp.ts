import { createHmac, timingSafeEqual } from 'node:crypto';
import QRCode from 'qrcode';
import { getDb, queryOne } from './db.ts';
import {
  isLiveBaileysConnected,
  sendLiveBaileysImage,
  sendLiveBaileysMessage,
} from './whatsappLive.ts';
import type {
  Customer,
  Order,
  WhatsAppListMenu,
  WhatsAppOutboxRecord,
  WhatsAppReplyButton,
} from './types.ts';

export function normalizeWhatsAppPhone(phone: string): string {
  const digits = phone.replace(/^whatsapp:/i, '').replace(/[^\d]/g, '');
  if (digits.length === 11 && digits.startsWith('0')) {
    return `234${digits.slice(1)}`;
  }
  return digits;
}

function clampText(value: string, max: number): string {
  const clean = value.trim();
  return clean.length <= max ? clean : clean.slice(0, max);
}

export function isWhatsAppLiveConfigured(): boolean {
  const token = (process.env.WHATSAPP_ACCESS_TOKEN || '').trim();
  const phoneId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  return Boolean(token && phoneId);
}

export function isTwilioWhatsAppConfigured(): boolean {
  const sid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
  const token = (process.env.TWILIO_AUTH_TOKEN || '').trim();
  const from = (process.env.TWILIO_WHATSAPP_FROM || '').trim();
  return Boolean(sid && token && from);
}

export function verifyWhatsAppWebhookSignature(
  rawBody: string,
  signatureHeader: string | undefined
): { valid: boolean; mode: 'enforced' | 'sandbox_unsigned'; reason: string } {
  const appSecret = (process.env.WHATSAPP_APP_SECRET || '').trim();
  if (!appSecret) {
    return {
      valid: true,
      mode: 'sandbox_unsigned',
      reason: 'WHATSAPP_APP_SECRET not configured; sandbox unsigned mode allowed.',
    };
  }

  const sig = (signatureHeader || '').trim();
  if (!sig.startsWith('sha256=')) {
    return {
      valid: false,
      mode: 'enforced',
      reason: 'Missing or malformed X-Hub-Signature-256 header.',
    };
  }

  const providedHex = sig.slice('sha256='.length).toLowerCase();
  const expectedHex = createHmac('sha256', appSecret).update(rawBody).digest('hex').toLowerCase();
  const a = Buffer.from(providedHex, 'utf8');
  const b = Buffer.from(expectedHex, 'utf8');
  const valid = a.length === b.length && timingSafeEqual(a, b);

  return {
    valid,
    mode: 'enforced',
    reason: valid ? 'Valid Meta X-Hub-Signature-256.' : 'Invalid Meta X-Hub-Signature-256.',
  };
}

export interface DispatchWhatsAppInput {
  toPhone: string;
  kind: string;
  text: string;
  buttons?: WhatsAppReplyButton[];
  listMenu?: WhatsAppListMenu;
  qrUrl?: string;
}

export function buildMetaWhatsAppPayload(input: DispatchWhatsAppInput): Record<string, unknown> {
  const to = normalizeWhatsAppPhone(input.toPhone);

  if (input.listMenu && input.listMenu.items.length > 0) {
    return {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'interactive',
      interactive: {
        type: 'list',
        body: { text: clampText(input.text, 4096) },
        footer: { text: clampText('YoSell Verified WhatsApp Commerce', 60) },
        action: {
          button: clampText(input.listMenu.buttonText, 20),
          sections: [
            {
              title: clampText(input.listMenu.sectionTitle, 24),
              rows: input.listMenu.items.slice(0, 10).map((it) => ({
                id: clampText(it.id, 200),
                title: clampText(it.title, 24),
                description: clampText(it.description, 72),
              })),
            },
          ],
        },
      },
    };
  }

  if (input.buttons && input.buttons.length > 0) {
    return {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'interactive',
      interactive: {
        type: 'button',
        body: { text: clampText(input.text, 1024) },
        footer: { text: clampText('YoSell Verified WhatsApp Commerce', 60) },
        action: {
          buttons: input.buttons.slice(0, 3).map((b) => ({
            type: 'reply',
            reply: {
              id: clampText(b.id, 256),
              title: clampText(b.title, 20),
            },
          })),
        },
      },
    };
  }

  return {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'text',
    text: {
      preview_url: true,
      body: clampText(input.text, 4096),
    },
  };
}

export function buildTwimlXml(message: string): string {
  const escaped = message
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
  return `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${escaped}</Message></Response>`;
}

export async function markWhatsAppMessageRead(messageId: string): Promise<void> {
  if (!isWhatsAppLiveConfigured() || !messageId) return;
  const token = process.env.WHATSAPP_ACCESS_TOKEN!.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID!.trim();
  try {
    await fetch(`https://graph.facebook.com/v22.0/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        status: 'read',
        message_id: messageId,
      }),
      signal: AbortSignal.timeout(4000),
    });
  } catch {
    // Best-effort read receipt
  }
}

function formatTextForRealWhatsApp(input: DispatchWhatsAppInput): string {
  let body = input.text;
  if (input.buttons?.length && !body.includes('Reply A') && !body.includes('Reply 1')) {
    body += `\n\n_Quick actions:_ ${input.buttons.map((b) => `*${b.title}*`).join(' · ')}`;
  }
  return body;
}

export async function dispatchWhatsAppMessage(
  input: DispatchWhatsAppInput
): Promise<WhatsAppOutboxRecord> {
  const db = getDb();
  const now = new Date().toISOString();
  const normalizedPhone = normalizeWhatsAppPhone(input.toPhone);
  const payload = buildMetaWhatsAppPayload(input);
  const payloadJson = JSON.stringify(payload);

  let deliveryMode = 'sandbox_queued';
  let metaMessageId: string | null = null;
  let status = 'queued_sandbox';
  let error: string | null = null;

  // Priority 1: Real Linked WhatsApp via Baileys Multi-Device QR Bridge
  if (isLiveBaileysConnected()) {
    deliveryMode = 'whatsapp_live_baileys';
    try {
      if (input.kind === 'verified_receipt' && input.qrUrl) {
        const pngBuf = await QRCode.toBuffer(input.qrUrl, {
          width: 360,
          margin: 2,
          color: { dark: '#0B1220', light: '#FFFFFF' },
        });
        metaMessageId = await sendLiveBaileysImage(
          normalizedPhone,
          pngBuf,
          formatTextForRealWhatsApp(input)
        );
      } else {
        metaMessageId = await sendLiveBaileysMessage(
          normalizedPhone,
          formatTextForRealWhatsApp(input)
        );
      }
      status = 'sent_whatsapp';
    } catch (err) {
      status = 'baileys_error';
      error = (err as Error).message;
    }
  } else if (isWhatsAppLiveConfigured()) {
    // Priority 2: Official Meta Cloud API v22.0
    deliveryMode = 'meta_cloud_live';
    const token = process.env.WHATSAPP_ACCESS_TOKEN!.trim();
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID!.trim();
    const url = `https://graph.facebook.com/v22.0/${phoneNumberId}/messages`;

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: payloadJson,
        signal: AbortSignal.timeout(8000),
      });
      const json = (await res.json().catch(() => ({}))) as {
        messages?: Array<{ id?: string }>;
        error?: { message?: string };
      };
      if (res.ok && json.messages?.[0]?.id) {
        metaMessageId = json.messages[0].id;
        status = 'sent_meta';
      } else {
        status = 'meta_error';
        error = json.error?.message || `Meta Graph API returned HTTP ${res.status}`;
      }
    } catch (err) {
      status = 'meta_error';
      error = (err as Error).message;
    }
  } else if (isTwilioWhatsAppConfigured()) {
    // Priority 3: Twilio WhatsApp Sandbox
    deliveryMode = 'twilio_sandbox_live';
    const sid = process.env.TWILIO_ACCOUNT_SID!.trim();
    const token = process.env.TWILIO_AUTH_TOKEN!.trim();
    const fromRaw = process.env.TWILIO_WHATSAPP_FROM!.trim();
    const from = fromRaw.startsWith('whatsapp:') ? fromRaw : `whatsapp:${fromRaw}`;
    const to = `whatsapp:+${normalizedPhone}`;

    try {
      const form = new URLSearchParams({
        From: from,
        To: to,
        Body: clampText(formatTextForRealWhatsApp(input), 1600),
      });
      const auth = Buffer.from(`${sid}:${token}`).toString('base64');
      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
        signal: AbortSignal.timeout(8000),
      });
      const json = (await res.json().catch(() => ({}))) as { sid?: string; message?: string };
      if (res.ok && json.sid) {
        metaMessageId = json.sid;
        status = 'sent_twilio';
      } else {
        status = 'twilio_error';
        error = json.message || `Twilio API returned HTTP ${res.status}`;
      }
    } catch (err) {
      status = 'twilio_error';
      error = (err as Error).message;
    }
  }

  const res = db
    .prepare(`
      INSERT INTO whatsapp_outbox (
        to_phone, message_kind, payload_json, delivery_mode, meta_message_id, status, error, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(normalizedPhone || input.toPhone, input.kind, payloadJson, deliveryMode, metaMessageId, status, error, now);

  return queryOne<WhatsAppOutboxRecord>(
    'SELECT * FROM whatsapp_outbox WHERE id = ?',
    Number(res.lastInsertRowid)
  )!;
}

export async function sendWhatsAppReply(
  toPhone: string,
  text: string,
  options?: { buttons?: WhatsAppReplyButton[]; listMenu?: WhatsAppListMenu; kind?: string }
): Promise<WhatsAppOutboxRecord> {
  return dispatchWhatsAppMessage({
    toPhone,
    kind: options?.kind || (options?.listMenu ? 'interactive_list' : options?.buttons ? 'interactive_buttons' : 'text'),
    text,
    buttons: options?.buttons,
    listMenu: options?.listMenu,
  });
}

function getCustomerPhoneForOrder(order: Order): string | null {
  if (order.customer_phone) return order.customer_phone;
  const cust = queryOne<Customer>('SELECT * FROM customers WHERE id = ?', order.customer_id);
  return cust?.phone || null;
}

export async function sendWhatsAppOrderReceipt(order: Order): Promise<WhatsAppOutboxRecord | null> {
  const phone = getCustomerPhoneForOrder(order);
  if (!phone) return null;
  const baseUrl = (process.env.PUBLIC_BASE_URL || 'http://localhost:4000').replace(/\/$/, '');
  const receiptUrl = `${baseUrl}/receipt/${order.order_code}`;

  const text = [
    `✅ *PAYMENT VERIFIED — ${order.order_code}*`,
    `Amount Settled: ₦${order.total_ngn.toLocaleString('en-NG')} (${order.payment_provider.toUpperCase()})`,
    `Branch: ${order.branch_name}`,
    `🔐 *Delivery PIN: ${order.delivery_pin}* (Give ONLY to rider upon delivery)`,
    `Verify QR Receipt: ${receiptUrl}`,
  ].join('\n');

  return dispatchWhatsAppMessage({
    toPhone: phone,
    kind: 'verified_receipt',
    text,
    qrUrl: receiptUrl,
    buttons: [
      { id: `TRACK:${order.order_code}`, title: 'Track Order' },
      { id: 'HUMAN_AGENT', title: 'Talk to Human' },
    ],
  });
}

export async function sendWhatsAppDispatchUpdate(order: Order): Promise<WhatsAppOutboxRecord | null> {
  const phone = getCustomerPhoneForOrder(order);
  if (!phone) return null;

  const text = [
    `🛵 *RIDER DISPATCHED — ${order.order_code}*`,
    `Rider: ${order.rider_name || 'Dispatch Rider'} (${order.rider_phone || 'N/A'})`,
    `From: ${order.branch_name} → ${order.delivery_address}`,
    `🔐 Remember: Share your Delivery PIN *${order.delivery_pin}* ONLY when your package arrives.`,
  ].join('\n');

  return dispatchWhatsAppMessage({
    toPhone: phone,
    kind: 'dispatch_update',
    text,
    buttons: [{ id: `TRACK:${order.order_code}`, title: 'Order Status' }],
  });
}

export async function sendWhatsAppDeliveryConfirmed(order: Order): Promise<WhatsAppOutboxRecord | null> {
  const phone = getCustomerPhoneForOrder(order);
  if (!phone) return null;

  const text = [
    `🎉 *DELIVERED — ${order.order_code}*`,
    `PIN verified & delivery completed. Thank you for shopping with Zuri Streetwear & Tech on YoSell!`,
    `Reply "Show menu" anytime to shop again.`,
  ].join('\n');

  return dispatchWhatsAppMessage({
    toPhone: phone,
    kind: 'delivery_confirmed',
    text,
    buttons: [{ id: 'MENU', title: 'Shop Again' }],
  });
}
