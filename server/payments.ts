import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { getDb, queryOne } from './db.ts';
import { calculatePlatformFee } from './pricing.ts';
import { sendWhatsAppOrderReceipt } from './whatsapp.ts';
import type { Merchant, Order, OrderItem, PaymentProvider } from './types.ts';

const RECEIPT_SECRET = () => process.env.YOSELL_RECEIPT_SECRET || 'yosell-dev-receipt-hmac-2026';
const PAYSTACK_SECRET = () => process.env.PAYSTACK_SECRET_KEY || 'sk_test_yosell_paystack_demo_secret';
const MONNIFY_SECRET = () => process.env.MONNIFY_SECRET_KEY || 'monnify_test_yosell_demo_secret';

export function buildCanonicalReceiptString(order: {
  order_code: string;
  total_ngn: number;
  payment_ref: string | null;
  paid_at: string | null;
  merchant_id: number;
}): string {
  return `${order.order_code}|${order.total_ngn}|${order.payment_ref || ''}|${order.paid_at || ''}|${order.merchant_id}`;
}

export function signReceiptPayload(order: {
  order_code: string;
  total_ngn: number;
  payment_ref: string | null;
  paid_at: string | null;
  merchant_id: number;
}): string {
  return createHmac('sha256', RECEIPT_SECRET())
    .update(buildCanonicalReceiptString(order))
    .digest('hex');
}

export function verifyReceiptSignature(
  order: Order,
  claimedTotalNgn?: number
): { valid: boolean; expectedHash: string; actualHash: string | null; reason: string } {
  if (!order.receipt_hash || !order.paid_at || !order.payment_ref) {
    return {
      valid: false,
      expectedHash: '',
      actualHash: order.receipt_hash,
      reason: 'Order has not been settled by a verified payment webhook yet.',
    };
  }

  const totalToCheck = typeof claimedTotalNgn === 'number' ? claimedTotalNgn : order.total_ngn;
  const expectedHash = signReceiptPayload({
    order_code: order.order_code,
    total_ngn: totalToCheck,
    payment_ref: order.payment_ref,
    paid_at: order.paid_at,
    merchant_id: order.merchant_id,
  });

  const a = Buffer.from(expectedHash, 'hex');
  const b = Buffer.from(order.receipt_hash, 'hex');
  const valid = a.length === b.length && timingSafeEqual(a, b);

  return {
    valid,
    expectedHash,
    actualHash: order.receipt_hash,
    reason: valid
      ? 'Cryptographic HMAC-SHA256 seal matches settled Naira amount and payment reference.'
      : `TAMPER ALERT: Expected hash for ₦${totalToCheck.toLocaleString('en-NG')} does not match immutable settlement seal.`,
  };
}

export function getProviderSecret(provider: PaymentProvider): string {
  return provider === 'paystack' ? PAYSTACK_SECRET() : MONNIFY_SECRET();
}

export function signWebhookPayload(provider: PaymentProvider, rawBody: string): string {
  return createHmac('sha512', getProviderSecret(provider)).update(rawBody).digest('hex');
}

function safeCompareHex(aHex: string, bHex: string): boolean {
  const cleanA = aHex.trim().toLowerCase();
  const cleanB = bHex.trim().toLowerCase();
  if (!cleanA || cleanA.length !== cleanB.length) return false;
  try {
    return timingSafeEqual(Buffer.from(cleanA, 'utf8'), Buffer.from(cleanB, 'utf8'));
  } catch {
    return false;
  }
}

export function getStockColumnForBranch(branchName: string): 'stock_lekki' | 'stock_ikeja' | 'stock_abuja' {
  const lower = branchName.toLowerCase();
  if (lower.includes('ikeja')) return 'stock_ikeja';
  if (lower.includes('abuja') || lower.includes('wuse')) return 'stock_abuja';
  return 'stock_lekki';
}

export interface WebhookInput {
  provider: PaymentProvider;
  rawBody: string;
  signature: string;
  parsed: {
    eventType?: string;
    orderCode?: string;
    virtualAccountNumber?: string;
    paymentRef?: string;
    amountNgn?: number;
  };
}

export interface WebhookResult {
  ok: boolean;
  statusCode: number;
  verificationStatus:
    | 'VERIFIED_SETTLED'
    | 'BLOCKED_INVALID_SIGNATURE'
    | 'BLOCKED_UNDERPAYMENT'
    | 'IGNORED_ALREADY_SETTLED'
    | 'NOT_FOUND';
  reason: string;
  order?: Order;
}

export async function processPaymentWebhook(input: WebhookInput): Promise<WebhookResult> {
  const db = getDb();
  const now = new Date().toISOString();
  const expectedSig = signWebhookPayload(input.provider, input.rawBody);
  const sigValid = safeCompareHex(input.signature, expectedSig);

  const eventType =
    input.parsed.eventType ||
    (input.provider === 'paystack' ? 'charge.success' : 'SUCCESSFUL_TRANSACTION');
  const amountNgn = Math.round(Number(input.parsed.amountNgn || 0));
  const paymentRef =
    input.parsed.paymentRef ||
    `${input.provider === 'paystack' ? 'PSK' : 'MNFY'}_${Date.now()}_${randomInt(100, 999)}`;

  const logEvent = (
    verificationStatus: WebhookResult['verificationStatus'],
    reason: string,
    orderCode: string | null,
    isSigValid: boolean
  ) => {
    db.prepare(`
      INSERT INTO webhook_events (
        provider, event_type, order_code, payment_ref, amount_ngn,
        signature_valid, verification_status, reason, raw_payload_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      input.provider,
      eventType,
      orderCode,
      paymentRef,
      amountNgn,
      isSigValid ? 1 : 0,
      verificationStatus,
      reason,
      input.rawBody,
      now
    );
  };

  if (!sigValid) {
    const reason = `Forged or invalid ${input.provider.toUpperCase()} HMAC-SHA512 signature rejected — zero trust for unverified alerts.`;
    logEvent('BLOCKED_INVALID_SIGNATURE', reason, input.parsed.orderCode || null, false);
    if (input.parsed.orderCode) {
      const order = db
        .prepare('SELECT * FROM orders WHERE order_code = ?')
        .get(input.parsed.orderCode) as Order | undefined;
      if (order?.conversation_id) {
        db.prepare(`
          INSERT INTO messages (conversation_id, sender, body, message_type, metadata_json, created_at)
          VALUES (?, 'system', ?, 'alert', ?, ?)
        `).run(
          order.conversation_id,
          `Security Alert: A spoofed payment confirmation for ${order.order_code} was blocked by HMAC-SHA512 verification.`,
          JSON.stringify({ orderCode: order.order_code, status: 'BLOCKED_INVALID_SIGNATURE' }),
          now
        );
      }
    }
    return {
      ok: false,
      statusCode: 401,
      verificationStatus: 'BLOCKED_INVALID_SIGNATURE',
      reason,
    };
  }

  let order: Order | undefined;
  if (input.parsed.orderCode) {
    order = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(input.parsed.orderCode) as
      | Order
      | undefined;
  } else if (input.parsed.virtualAccountNumber) {
    order = db
      .prepare('SELECT * FROM orders WHERE virtual_account_number = ? ORDER BY id DESC LIMIT 1')
      .get(input.parsed.virtualAccountNumber) as Order | undefined;
  }

  if (!order) {
    const reason = 'Valid webhook signature, but matching order code / virtual account was not found.';
    logEvent('NOT_FOUND', reason, input.parsed.orderCode || null, true);
    return { ok: false, statusCode: 404, verificationStatus: 'NOT_FOUND', reason };
  }

  if (order.status !== 'AWAITING_PAYMENT') {
    const reason = `Order ${order.order_code} is already ${order.status}; replay ignored.`;
    logEvent('IGNORED_ALREADY_SETTLED', reason, order.order_code, true);
    return {
      ok: true,
      statusCode: 200,
      verificationStatus: 'IGNORED_ALREADY_SETTLED',
      reason,
      order,
    };
  }

  if (amountNgn < order.total_ngn) {
    const shortfall = order.total_ngn - amountNgn;
    const reason = `Underpayment blocked for ${order.order_code}: received ₦${amountNgn.toLocaleString('en-NG')}, expected ₦${order.total_ngn.toLocaleString('en-NG')} (short by ₦${shortfall.toLocaleString('en-NG')}).`;
    logEvent('BLOCKED_UNDERPAYMENT', reason, order.order_code, true);
    if (order.conversation_id) {
      db.prepare(`
        INSERT INTO messages (conversation_id, sender, body, message_type, metadata_json, created_at)
        VALUES (?, 'bot', ?, 'alert', ?, ?)
      `).run(
        order.conversation_id,
        `Partial transfer detected: We received ₦${amountNgn.toLocaleString('en-NG')} for ${order.order_code}, which is short by ₦${shortfall.toLocaleString('en-NG')}. Please transfer the remaining ₦${shortfall.toLocaleString('en-NG')} to unlock your receipt.`,
        JSON.stringify({ orderCode: order.order_code, paidNgn: amountNgn, shortfallNgn: shortfall }),
        now
      );
      db.prepare('UPDATE conversations SET last_message_at = ? WHERE id = ?').run(now, order.conversation_id);
    }
    return {
      ok: false,
      statusCode: 422,
      verificationStatus: 'BLOCKED_UNDERPAYMENT',
      reason,
      order,
    };
  }

  // Full verified settlement
  const deliveryPin = String(randomInt(1000, 9999));
  const receiptHash = signReceiptPayload({
    order_code: order.order_code,
    total_ngn: order.total_ngn,
    payment_ref: paymentRef,
    paid_at: now,
    merchant_id: order.merchant_id,
  });

  const stockCol = getStockColumnForBranch(order.branch_name);
  const items: OrderItem[] = JSON.parse(order.items_json);
  const merchant = queryOne<Merchant>('SELECT * FROM merchants WHERE id = ?', order.merchant_id);
  const { platformFeeNgn, merchantNetNgn } = calculatePlatformFee(
    order.total_ngn,
    merchant?.plan || 'starter'
  );

  db.exec('BEGIN');
  try {
    db.prepare(`
      UPDATE orders
      SET status = 'PAID',
          paid_at = ?,
          payment_ref = ?,
          payment_provider = ?,
          receipt_hash = ?,
          delivery_pin = ?,
          platform_fee_ngn = ?,
          merchant_net_ngn = ?
      WHERE id = ?
    `).run(
      now,
      paymentRef,
      input.provider,
      receiptHash,
      deliveryPin,
      platformFeeNgn,
      merchantNetNgn,
      order.id
    );

    for (const item of items) {
      db.prepare(`
        UPDATE products
        SET ${stockCol} = MAX(0, ${stockCol} - ?),
            reserved_stock = MAX(0, reserved_stock - ?)
        WHERE id = ?
      `).run(item.quantity, item.quantity, item.productId);
    }

    db.prepare(`
      UPDATE customers
      SET total_spent_ngn = total_spent_ngn + ?,
          orders_count = orders_count + 1
      WHERE id = ?
    `).run(order.total_ngn, order.customer_id);

    logEvent(
      'VERIFIED_SETTLED',
      `HMAC-SHA512 valid; full ₦${order.total_ngn.toLocaleString('en-NG')} settled & receipt sealed.`,
      order.order_code,
      true
    );

    if (order.conversation_id) {
      db.prepare(`
        INSERT INTO messages (conversation_id, sender, body, message_type, metadata_json, created_at)
        VALUES (?, 'system', ?, 'receipt', ?, ?)
      `).run(
        order.conversation_id,
        `Payment Verified! ₦${order.total_ngn.toLocaleString('en-NG')} received for ${order.order_code}. Your Delivery PIN is ${deliveryPin} — share this PIN ONLY with the rider when your package arrives.`,
        JSON.stringify({
          orderCode: order.order_code,
          totalNgn: order.total_ngn,
          paymentRef,
          receiptHash,
          deliveryPin,
          branchName: order.branch_name,
        }),
        now
      );
      db.prepare('UPDATE conversations SET status = ?, last_message_at = ? WHERE id = ?').run(
        'open',
        now,
        order.conversation_id
      );
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const updated = queryOne<Order>('SELECT * FROM orders WHERE id = ?', order.id)!;
  await sendWhatsAppOrderReceipt(updated);
  return {
    ok: true,
    statusCode: 200,
    verificationStatus: 'VERIFIED_SETTLED',
    reason: `Order ${order.order_code} settled & verified.`,
    order: updated,
  };
}

export function expireStaleUnpaidOrders(maxAgeMinutes = 15): number {
  const db = getDb();
  const cutoffIso = new Date(Date.now() - maxAgeMinutes * 60_000).toISOString();
  const stale = db
    .prepare("SELECT id, items_json FROM orders WHERE status = 'AWAITING_PAYMENT' AND created_at < ?")
    .all(cutoffIso) as Array<{ id: number; items_json: string }>;
  if (stale.length === 0) return 0;

  db.exec('BEGIN');
  try {
    for (const row of stale) {
      db.prepare("UPDATE orders SET status = 'CANCELLED' WHERE id = ? AND status = 'AWAITING_PAYMENT'").run(row.id);
      try {
        const items = JSON.parse(row.items_json) as OrderItem[];
        for (const item of items) {
          db.prepare('UPDATE products SET reserved_stock = MAX(0, reserved_stock - ?) WHERE id = ?').run(
            item.quantity,
            item.productId
          );
        }
      } catch {
        // ignore malformed json
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return stale.length;
}
