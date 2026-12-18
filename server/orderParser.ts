import { randomInt } from 'node:crypto';
import { getDb, queryAll, queryOne } from './db.ts';
import { createVirtualPaymentAccount } from './gateways.ts';
import { getStockColumnForBranch } from './payments.ts';
import { normalizeWhatsAppPhone, sendWhatsAppReply } from './whatsapp.ts';
import type {
  Branch,
  ChatMessage,
  Customer,
  Order,
  OrderItem,
  PaymentProvider,
  Product,
  WhatsAppListMenu,
  WhatsAppReplyButton,
} from './types.ts';

interface ZoneMatch {
  branchName: string;
  zoneLabel: string;
  feeNgn: number;
  addressHint: string;
}

const WORD_NUMBERS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
};

const PRODUCT_ALIASES: Array<{ keywords: string[]; sku: string }> = [
  { keywords: ['hoodie', 'hoodies', 'hoody', 'sweatshirt', 'fleece'], sku: 'ZURI-HD-01' },
  { keywords: ['jogger', 'joggers', 'joger', 'jogers', 'cargo', 'pant', 'pants', 'trouser'], sku: 'ZURI-JG-02' },
  { keywords: ['tee', 'tees', 't-shirt', 'tshirt', 'shirt', 'top'], sku: 'ZURI-TE-03' },
  { keywords: ['earbud', 'earbuds', 'ear bud', 'airpod', 'airpods', 'earpiece', 'anc', 'audio'], sku: 'ZURI-EB-04' },
  { keywords: ['powerbank', 'powerbanks', 'power bank', 'magsafe', 'charger', 'battery', '20000'], sku: 'ZURI-PB-05' },
  { keywords: ['cap', 'caps', 'hat', 'snapback'], sku: 'ZURI-CP-06' },
  { keywords: ['bag', 'bags', 'sling', 'crossbody', 'pouch'], sku: 'ZURI-BG-07' },
  { keywords: ['sneaker', 'sneakers', 'shoe', 'shoes', 'runner', 'runners', 'kicks'], sku: 'ZURI-SN-08' },
];

export function detectDeliveryZone(text: string, branches: Branch[]): ZoneMatch {
  const lower = text.toLowerCase();

  if (/(abuja|wuse|maitama|garki|gwarinpa|asokoro)/.test(lower)) {
    const b = branches.find((br) => br.name.toLowerCase().includes('abuja')) || branches[0];
    return {
      branchName: b.name,
      zoneLabel: 'Abuja FCT',
      feeNgn: b.delivery_fee_ngn,
      addressHint: extractAddress(text, 'Wuse II, Abuja'),
    };
  }
  if (/(ikeja|yaba|surulere|maryland|alausa|mainland|gbagada|ogba|festac)/.test(lower)) {
    const b = branches.find((br) => br.name.toLowerCase().includes('ikeja')) || branches[0];
    return {
      branchName: b.name,
      zoneLabel: 'Lagos Mainland',
      feeNgn: b.delivery_fee_ngn,
      addressHint: extractAddress(text, 'Ikeja, Lagos'),
    };
  }
  const lekki = branches.find((br) => br.name.toLowerCase().includes('lekki')) || branches[0];
  return {
    branchName: lekki.name,
    zoneLabel: 'Lekki / VI / Ikoyi',
    feeNgn: lekki.delivery_fee_ngn,
    addressHint: extractAddress(text, 'Lekki Phase 1, Lagos'),
  };
}

function extractAddress(text: string, fallback: string): string {
  const toMatch = text.match(/(?:to|deliver to|delivery to|send to|for)\s+([a-zA-Z0-9,\s.-]{3,55})/i);
  if (toMatch?.[1]) {
    return toMatch[1].trim().replace(/[.!?]+$/, '');
  }
  return fallback;
}

function extractQuantityBeforeKeyword(text: string, keyword: string): number {
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const numRegex = new RegExp(`(\\d+|one|two|three|four|five|six)\\s+(?:[a-z]+\\s+){0,2}${escaped}`, 'i');
  const m = text.match(numRegex);
  if (!m) return 1;
  const token = m[1].toLowerCase();
  if (WORD_NUMBERS[token]) return WORD_NUMBERS[token];
  const parsed = Number.parseInt(token, 10);
  return Number.isFinite(parsed) && parsed > 0 && parsed <= 20 ? parsed : 1;
}

function pickVariant(text: string, variantsJson: string): string {
  const variants: string[] = JSON.parse(variantsJson);
  const lower = text.toLowerCase();

  const sizeMatch = lower.match(/\b(xl|l|m|s|uk\s*42|uk\s*43|uk\s*44)\b/i);
  const colorMatch = lower.match(/\b(black|white|olive|charcoal|sand|green|cream|titanium|tan)\b/i);

  if (sizeMatch || colorMatch) {
    const scored = variants
      .map((v) => {
        const vl = v.toLowerCase();
        let score = 0;
        if (sizeMatch && new RegExp(`\\b${sizeMatch[1].toLowerCase().replace(/\s+/g, '\\s*')}\\b`).test(vl)) score += 2;
        if (colorMatch && vl.includes(colorMatch[1].toLowerCase())) score += 2;
        return { v, score };
      })
      .sort((a, b) => b.score - a.score);
    if (scored[0] && scored[0].score > 0) return scored[0].v;
  }
  return variants[0] || 'Standard';
}

function nextOrderCode(): string {
  for (let i = 0; i < 20; i++) {
    const code = `YS-${randomInt(10000, 99999)}`;
    if (!queryOne<{ id: number }>('SELECT id FROM orders WHERE order_code = ?', code)) {
      return code;
    }
  }
  return `YS-${Date.now().toString().slice(-6)}`;
}

async function createOrderForConversation(params: {
  merchantId: number;
  conversationId: number;
  customer: Customer;
  matchedItems: OrderItem[];
  zone: ZoneMatch;
  branches: Branch[];
  products: Product[];
  provider: PaymentProvider;
}): Promise<{ order: Order | null; errorMessage?: string }> {
  const db = getDb();
  const now = new Date().toISOString();
  const stockCol = getStockColumnForBranch(params.zone.branchName);

  let selectedBranch = params.zone.branchName;
  let deliveryFee = params.zone.feeNgn;

  for (const item of params.matchedItems) {
    const prod = params.products.find((p) => p.id === item.productId)!;
    if (prod[stockCol] < item.quantity) {
      const fallback = params.branches.find((b) => {
        const col = getStockColumnForBranch(b.name);
        return prod[col] >= item.quantity;
      });
      if (fallback) {
        selectedBranch = fallback.name;
        deliveryFee = fallback.delivery_fee_ngn;
      } else {
        return {
          order: null,
          errorMessage: `Sorry, we only have ${prod[stockCol]} unit(s) of ${prod.name} left at ${selectedBranch}.`,
        };
      }
    }
  }

  const subtotalNgn = params.matchedItems.reduce((sum, i) => sum + i.lineTotalNgn, 0);
  const totalNgn = subtotalNgn + deliveryFee;
  const orderCode = nextOrderCode();
  const virtualAcct = await createVirtualPaymentAccount({
    provider: params.provider,
    orderCode,
    amountNgn: totalNgn,
    customerName: params.customer.name,
    customerPhone: params.customer.phone,
  });

  db.exec('BEGIN');
  let orderId: number;
  try {
    const orderRes = db
      .prepare(`
        INSERT INTO orders (
          order_code, merchant_id, customer_id, conversation_id, branch_name,
          delivery_address, delivery_zone, items_json, subtotal_ngn, delivery_fee_ngn,
          total_ngn, status, virtual_bank, virtual_account_number, virtual_account_name,
          payment_provider, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'AWAITING_PAYMENT', ?, ?, ?, ?, ?)
      `)
      .run(
        orderCode,
        params.merchantId,
        params.customer.id,
        params.conversationId,
        selectedBranch,
        params.zone.addressHint,
        params.zone.zoneLabel,
        JSON.stringify(params.matchedItems),
        subtotalNgn,
        deliveryFee,
        totalNgn,
        virtualAcct.bank,
        virtualAcct.accountNumber,
        virtualAcct.accountName,
        params.provider,
        now
      );
    orderId = Number(orderRes.lastInsertRowid);

    for (const item of params.matchedItems) {
      db.prepare('UPDATE products SET reserved_stock = reserved_stock + ? WHERE id = ?').run(
        item.quantity,
        item.productId
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const order = queryOne<Order>('SELECT * FROM orders WHERE id = ?', orderId)!;
  return { order };
}

export interface ChatProcessResponse {
  conversationId: number;
  botPaused: boolean;
  messagesAdded: ChatMessage[];
  activeOrder: Order | null;
}

export async function processBuyerChatMessage(params: {
  merchantId?: number;
  conversationId?: number;
  buyerName?: string;
  buyerPhone?: string;
  channel?: string;
  text: string;
  messageKind?: 'text' | 'interactive_button' | 'interactive_list' | 'image';
  interactiveId?: string;
}): Promise<ChatProcessResponse> {
  const db = getDb();
  const now = new Date().toISOString();
  const text = params.text.trim();
  const lower = text.toLowerCase();
  const kind = params.messageKind || 'text';
  const interactiveId = params.interactiveId?.trim();

  let conversationId = params.conversationId;
  let customer: Customer;

  if (conversationId) {
    const conv = queryOne<{ id: number; customer_id: number; bot_paused: number }>(
      'SELECT * FROM conversations WHERE id = ?',
      conversationId
    );
    if (!conv) {
      throw new Error(`Conversation ${conversationId} not found`);
    }
    customer = queryOne<Customer>('SELECT * FROM customers WHERE id = ?', conv.customer_id)!;
  } else {
    const rawPhone = params.buyerPhone || `+234 809 ${randomInt(100, 999)} ${randomInt(1000, 9999)}`;
    const phone = normalizeWhatsAppPhone(rawPhone);
    const name = params.buyerName || 'Kemi Adeyemi';
    const existingCust = queryOne<Customer>('SELECT * FROM customers WHERE phone = ?', phone);
    if (existingCust) {
      customer = existingCust;
    } else {
      const res = db
        .prepare('INSERT INTO customers (phone, name, channel, total_spent_ngn, orders_count, created_at) VALUES (?, ?, ?, 0, 0, ?)')
        .run(phone, name, params.channel || 'whatsapp', now);
      customer = queryOne<Customer>('SELECT * FROM customers WHERE id = ?', Number(res.lastInsertRowid))!;
    }
    const existingConv = queryOne<{ id: number }>(
      "SELECT id FROM conversations WHERE customer_id = ? AND status != 'archived' ORDER BY id DESC LIMIT 1",
      customer.id
    );
    if (existingConv && params.buyerPhone) {
      conversationId = existingConv.id;
    } else {
      const convRes = db
        .prepare('INSERT INTO conversations (customer_id, channel, status, bot_paused, last_message_at) VALUES (?, ?, ?, 0, ?)')
        .run(customer.id, params.channel || 'whatsapp', 'open', now);
      conversationId = Number(convRes.lastInsertRowid);
    }
  }

  const added: ChatMessage[] = [];
  const insertMsg = (
    sender: ChatMessage['sender'],
    body: string,
    messageType: ChatMessage['message_type'] = 'text',
    metadata: Record<string, unknown> | null = null
  ): ChatMessage => {
    const res = db
      .prepare('INSERT INTO messages (conversation_id, sender, body, message_type, metadata_json, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(conversationId!, sender, body, messageType, metadata ? JSON.stringify(metadata) : null, new Date().toISOString());
    db.prepare('UPDATE conversations SET last_message_at = ? WHERE id = ?').run(now, conversationId!);
    const row = queryOne<ChatMessage>('SELECT * FROM messages WHERE id = ?', Number(res.lastInsertRowid))!;
    added.push(row);
    return row;
  };

  const replyWithOutbox = async (
    sender: ChatMessage['sender'],
    body: string,
    messageType: ChatMessage['message_type'],
    opts?: {
      buttons?: WhatsAppReplyButton[];
      listMenu?: WhatsAppListMenu;
      metadata?: Record<string, unknown>;
    }
  ) => {
    const meta: Record<string, unknown> = {
      ...(opts?.metadata || {}),
      ...(opts?.buttons ? { buttons: opts.buttons } : {}),
      ...(opts?.listMenu ? { listMenu: opts.listMenu } : {}),
    };
    insertMsg(sender, body, messageType, Object.keys(meta).length ? meta : null);
    await sendWhatsAppReply(customer.phone, body, {
      buttons: opts?.buttons,
      listMenu: opts?.listMenu,
      kind: messageType,
    });
  };

  insertMsg('buyer', text, 'text', interactiveId ? { interactiveId, messageKind: kind } : kind === 'image' ? { messageKind: 'image' } : null);

  const convRow = queryOne<{
    id: number;
    customer_id: number;
    bot_paused: number;
    pending_product_id: number | null;
    pending_variant: string | null;
  }>('SELECT * FROM conversations WHERE id = ?', conversationId)!;

  if (convRow.bot_paused === 1 && interactiveId !== 'RESUME_BOT') {
    const latestOrder = queryOne<Order>('SELECT * FROM orders WHERE conversation_id = ? ORDER BY id DESC LIMIT 1', conversationId);
    return { conversationId, botPaused: true, messagesAdded: added, activeOrder: latestOrder || null };
  }

  const requestedMerchantId = params.merchantId && params.merchantId > 0 ? params.merchantId : 1;
  const merchant =
    queryOne<{ id: number; slug: string; name: string; settlement_provider: PaymentProvider }>(
      'SELECT id, slug, name, settlement_provider FROM merchants WHERE id = ?',
      requestedMerchantId
    ) ||
    queryOne<{ id: number; slug: string; name: string; settlement_provider: PaymentProvider }>(
      'SELECT id, slug, name, settlement_provider FROM merchants ORDER BY id ASC LIMIT 1'
    )!;
  const targetMerchantId = merchant.id;
  const branches = queryAll<Branch>('SELECT * FROM branches WHERE merchant_id = ? AND active = 1', targetMerchantId);
  const products = queryAll<Product>('SELECT * FROM products WHERE merchant_id = ? AND active = 1', targetMerchantId);
  const publicBaseUrl = (process.env.PUBLIC_APP_URL || 'https://yosell.bamietech.com.ng').replace(/\/+$/, '');
  const shopUrl = `${publicBaseUrl}/shop/${encodeURIComponent(merchant.slug)}?phone=${encodeURIComponent(customer.phone)}`;

  // 1. Screenshot / Image Shield (Zero trust for uploaded alert screenshots)
  if (kind === 'image') {
    const latestOrder = queryOne<Order>('SELECT * FROM orders WHERE conversation_id = ? ORDER BY id DESC LIMIT 1', conversationId);
    await replyWithOutbox(
      'bot',
      `Screenshot Shield Active: YoSell does not verify payments from images or OPay/bank screenshots.\n${
        latestOrder && latestOrder.status === 'AWAITING_PAYMENT'
          ? `Order ${latestOrder.order_code} is still waiting for bank webhook confirmation of ₦${latestOrder.total_ngn.toLocaleString('en-NG')} into ${latestOrder.virtual_bank} ${latestOrder.virtual_account_number}.`
          : 'Once your bank transfer clears server-to-server, your QR receipt & Delivery PIN unlock automatically.'
      }`,
      'alert',
      {
        buttons: [
          { id: 'CHECK_PAYMENT', title: 'Check Payment Status' },
          { id: 'HUMAN_AGENT', title: 'Talk to Human' },
        ],
        metadata: { screenshotBlocked: true, orderCode: latestOrder?.order_code },
      }
    );
    return { conversationId, botPaused: false, messagesAdded: added, activeOrder: latestOrder || null };
  }

  // 2. Human Takeover escalation
  if (interactiveId === 'HUMAN_AGENT' || /(human|agent|real person|staff|manager|talk to somebody|speak to someone|complain)/.test(lower)) {
    db.prepare('UPDATE conversations SET bot_paused = 1 WHERE id = ?').run(conversationId);
    await replyWithOutbox(
      'system',
      `Human Takeover Activated: AI auto-responder is now paused. A live ${merchant.name} staff member has joined this WhatsApp thread.`,
      'alert',
      { metadata: { takeover: true } }
    );
    const latestOrder = queryOne<Order>('SELECT * FROM orders WHERE conversation_id = ? ORDER BY id DESC LIMIT 1', conversationId);
    return { conversationId, botPaused: true, messagesAdded: added, activeOrder: latestOrder || null };
  }

  // 3. Payment Claim ("I don pay" / CHECK_PAYMENT button)
  if (
    interactiveId === 'CHECK_PAYMENT' ||
    /(i don pay|don pay|i have paid|just paid|sent the money|transfer done|check my transfer|check payment|see alert|see receipt|i paid)/.test(lower)
  ) {
    const latestOrder = queryOne<Order>('SELECT * FROM orders WHERE conversation_id = ? ORDER BY id DESC LIMIT 1', conversationId);
    if (!latestOrder) {
      await replyWithOutbox(
        'bot',
        'I could not find an active order on this chat yet. Tap "Browse Catalog" or type what you want (e.g. "2 black joggers XL to Lekki").',
        'text',
        { buttons: [{ id: 'MENU', title: 'Browse Catalog' }] }
      );
      return { conversationId, botPaused: false, messagesAdded: added, activeOrder: null };
    }

    if (latestOrder.status === 'AWAITING_PAYMENT') {
      await replyWithOutbox(
        'bot',
        `Security Hold on ${latestOrder.order_code}: Our server has NOT received a verified ${latestOrder.payment_provider.toUpperCase()} settlement for ₦${latestOrder.total_ngn.toLocaleString('en-NG')} yet. YoSell never confirms orders from chat claims or screenshots. Complete transfer to ${latestOrder.virtual_bank} ${latestOrder.virtual_account_number}.`,
        'alert',
        {
          buttons: [
            { id: 'CHECK_PAYMENT', title: 'Refresh Status' },
            { id: 'CANCEL_ORDER', title: 'Cancel Order' },
            { id: 'HUMAN_AGENT', title: 'Talk to Human' },
          ],
          metadata: { orderCode: latestOrder.order_code, status: 'AWAITING_PAYMENT' },
        }
      );
    } else {
      await replyWithOutbox(
        'bot',
        `Verified! Order ${latestOrder.order_code} is ${latestOrder.status} (₦${latestOrder.total_ngn.toLocaleString('en-NG')}). Delivery PIN: ${latestOrder.delivery_pin || 'N/A'}.`,
        'receipt',
        {
          buttons: [{ id: `TRACK:${latestOrder.order_code}`, title: 'Track Order' }],
          metadata: {
            orderCode: latestOrder.order_code,
            totalNgn: latestOrder.total_ngn,
            deliveryPin: latestOrder.delivery_pin,
            receiptHash: latestOrder.receipt_hash,
          },
        }
      );
    }
    return { conversationId, botPaused: false, messagesAdded: added, activeOrder: latestOrder };
  }

  // 4. Cancel active unpaid order
  if (interactiveId === 'CANCEL_ORDER' || /\bcancel\b/.test(lower)) {
    const latestOrder = queryOne<Order>(
      "SELECT * FROM orders WHERE conversation_id = ? AND status = 'AWAITING_PAYMENT' ORDER BY id DESC LIMIT 1",
      conversationId
    );
    if (latestOrder) {
      const items: OrderItem[] = JSON.parse(latestOrder.items_json);
      for (const item of items) {
        db.prepare('UPDATE products SET reserved_stock = MAX(0, reserved_stock - ?) WHERE id = ?').run(
          item.quantity,
          item.productId
        );
      }
      db.prepare("UPDATE orders SET status = 'CANCELLED' WHERE id = ?").run(latestOrder.id);
      await replyWithOutbox(
        'bot',
        `Order ${latestOrder.order_code} cancelled and reserved branch inventory released.`,
        'text',
        { buttons: [{ id: 'MENU', title: 'Browse Catalog' }] }
      );
      const refreshed = queryOne<Order>('SELECT * FROM orders WHERE id = ?', latestOrder.id)!;
      return { conversationId, botPaused: false, messagesAdded: added, activeOrder: refreshed };
    }
  }

  // 5. WhatsApp Interactive OR Text-Number Product Selection ("1"-"8" or SKU:...)
  const numSelection = /^\s*([1-8])\s*$/.exec(text);
  const selectedFromNumber = numSelection ? products[Number(numSelection[1]) - 1] : undefined;
  const selectedSku = interactiveId?.startsWith('SKU:') ? interactiveId.slice(4) : selectedFromNumber?.sku;

  if (selectedSku) {
    const product = products.find((p) => p.sku === selectedSku);
    if (product) {
      const defaultVar = (JSON.parse(product.variants_json) as string[])[0] || 'Standard';
      db.prepare('UPDATE conversations SET pending_product_id = ?, pending_variant = ? WHERE id = ?').run(
        product.id,
        defaultVar,
        conversationId
      );
      await replyWithOutbox(
        'bot',
        `Great choice! *${product.name}* (${defaultVar}) — ₦${product.price_ngn.toLocaleString('en-NG')}.\nStock: Lekki (${product.stock_lekki}) · Ikeja (${product.stock_ikeja}) · Abuja (${product.stock_abuja}).\n\nChoose your delivery branch:\nReply *A* for Lekki Phase 1 (₦3,500)\nReply *B* for Ikeja City Mall (₦2,500)\nReply *C* for Wuse II Abuja (₦4,500)`,
        'text',
        {
          buttons: branches.slice(0, 3).map((b) => ({
            id: `BRANCH:${b.name}`,
            title: `${b.name.split(' ')[0]} (₦${Math.round(b.delivery_fee_ngn / 1000 * 10) / 10}k)`,
          })),
          metadata: { selectedSku },
        }
      );
      const latestOrder = queryOne<Order>('SELECT * FROM orders WHERE conversation_id = ? ORDER BY id DESC LIMIT 1', conversationId);
      return { conversationId, botPaused: false, messagesAdded: added, activeOrder: latestOrder || null };
    }
  }

  // 6. WhatsApp Interactive OR Text Branch Selection ("A"/"B"/"C" or BRANCH:...)
  let textBranchChoice: string | null = null;
  if (convRow.pending_product_id) {
    if (/^\s*a\s*$/i.test(text) || /\blekki\b/i.test(lower)) textBranchChoice = 'Lekki Phase 1';
    else if (/^\s*b\s*$/i.test(text) || /\bikeja\b/i.test(lower)) textBranchChoice = 'Ikeja City Mall';
    else if (/^\s*c\s*$/i.test(text) || /\babuja\b|\bwuse\b/i.test(lower)) textBranchChoice = 'Wuse II Abuja';
  }
  const branchSelection = interactiveId?.startsWith('BRANCH:')
    ? interactiveId.slice('BRANCH:'.length)
    : textBranchChoice;

  if (branchSelection && convRow.pending_product_id) {
    const branchChoice = branchSelection;
    const prod = products.find((p) => p.id === convRow.pending_product_id);
    if (prod) {
      db.prepare('UPDATE conversations SET pending_product_id = NULL, pending_variant = NULL WHERE id = ?').run(
        conversationId
      );
      const chosenBranch = branches.find((b) => b.name === branchChoice) || branches[0];
      const zone: ZoneMatch = {
        branchName: chosenBranch.name,
        zoneLabel: chosenBranch.city,
        feeNgn: chosenBranch.delivery_fee_ngn,
        addressHint: `${chosenBranch.name}, ${chosenBranch.city}`,
      };
      const variant = convRow.pending_variant || (JSON.parse(prod.variants_json) as string[])[0] || 'Standard';
      const item: OrderItem = {
        productId: prod.id,
        sku: prod.sku,
        name: prod.name,
        variant,
        quantity: 1,
        unitPriceNgn: prod.price_ngn,
        lineTotalNgn: prod.price_ngn,
      };
      const created = await createOrderForConversation({
        merchantId: targetMerchantId,
        conversationId,
        customer,
        matchedItems: [item],
        zone,
        branches,
        products,
        provider: merchant.settlement_provider,
      });

      if (created.errorMessage || !created.order) {
        await replyWithOutbox('bot', created.errorMessage || 'Out of stock.', 'alert');
        return { conversationId, botPaused: false, messagesAdded: added, activeOrder: null };
      }

      const o = created.order;
      await replyWithOutbox(
        'bot',
        `Order ${o.order_code} locked from ${o.branch_name}!\n1x ${prod.name} (${variant}) — ₦${prod.price_ngn.toLocaleString('en-NG')}\nDelivery (${o.delivery_zone}): ₦${o.delivery_fee_ngn.toLocaleString('en-NG')}\nTotal: ₦${o.total_ngn.toLocaleString('en-NG')}\n\nTransfer exact ₦${o.total_ngn.toLocaleString('en-NG')} to:\n${o.virtual_bank} · ${o.virtual_account_number}\nAccount Name: ${o.virtual_account_name}`,
        'payment_prompt',
        {
          buttons: [
            { id: 'CHECK_PAYMENT', title: 'I Have Transferred' },
            { id: 'CANCEL_ORDER', title: 'Cancel Order' },
            { id: 'HUMAN_AGENT', title: 'Talk to Human' },
          ],
          metadata: { orderCode: o.order_code, totalNgn: o.total_ngn },
        }
      );
      return { conversationId, botPaused: false, messagesAdded: added, activeOrder: o };
    }
  }

  // 7. Track Order (avoid colliding with "WhatsApp Status" in Status Order Links!)
  const trackIdCode = interactiveId?.startsWith('TRACK:') ? interactiveId.slice(6) : null;
  const trackMatch = trackIdCode || text.match(/YS-\d{4}/i)?.[0];
  if (trackMatch || /(track|where is my order|where my order|order status|check status)/.test(lower)) {
    const targetOrder = trackMatch
      ? queryOne<Order>('SELECT * FROM orders WHERE order_code = ?', trackMatch.toUpperCase())
      : queryOne<Order>('SELECT * FROM orders WHERE conversation_id = ? ORDER BY id DESC LIMIT 1', conversationId);
    if (targetOrder) {
      await replyWithOutbox(
        'bot',
        `Order ${targetOrder.order_code} · Status: ${targetOrder.status} · Branch: ${targetOrder.branch_name} · Total: ₦${targetOrder.total_ngn.toLocaleString('en-NG')}${
          targetOrder.rider_name ? ` · Rider: ${targetOrder.rider_name} (${targetOrder.rider_phone})` : ''
        }.`,
        'order_card',
        {
          buttons: targetOrder.status === 'AWAITING_PAYMENT'
            ? [{ id: 'CHECK_PAYMENT', title: 'I Have Transferred' }, { id: 'CANCEL_ORDER', title: 'Cancel Order' }]
            : [{ id: 'MENU', title: 'Browse Catalog' }],
          metadata: { orderCode: targetOrder.order_code, status: targetOrder.status },
        }
      );
      return { conversationId, botPaused: false, messagesAdded: added, activeOrder: targetOrder };
    }
  }

  // 8. Catalog / Interactive List Menu (English, Pidgin, Yorùbá, Hausa, Igbo)
  const isStatusOrderLink = /yosell\s+order|item\s+#/i.test(lower);
  if (
    !isStatusOrderLink &&
    (interactiveId === 'MENU' ||
      /^(hi|hello|hey|good morning|good afternoon|start|shop|shop now|how far|e kaaro|bawo ni|sannu|ina kwana|kedu|ndewo)\b/i.test(lower) ||
      /(menu|catalog|catalogue|what do you sell|what you sell|wetin you get|wetin you sell|wetin dey|show products|show me.*sell|price list)/.test(lower))
  ) {
    const listMenu: WhatsAppListMenu = {
      buttonText: 'Browse Catalog',
      sectionTitle: merchant.name.slice(0, 24),
      items: products.slice(0, 8).map((p) => ({
        id: `SKU:${p.sku}`,
        title: p.name.slice(0, 24),
        description: `₦${p.price_ngn.toLocaleString('en-NG')} · Lekki:${p.stock_lekki} Ikeja:${p.stock_ikeja} Abj:${p.stock_abuja}`,
      })),
    };
    const lines =
      products.length > 0
        ? products
            .slice(0, 8)
            .map((p, idx) => `*${idx + 1}.* ${p.name} — ₦${p.price_ngn.toLocaleString('en-NG')}`)
            .join('\n')
        : '_No products added yet — open your YoSell Merchant Dashboard to add your store items._';
    const sampleName = products[0]?.name || 'your item';
    await replyWithOutbox(
      'bot',
      `🛍️ *Shop on WhatsApp — ${merchant.name}*\nOrder from ${merchant.name} without leaving the chat. Pick your items, choose delivery, and pay securely — zero fake screenshots.\n\n👉 *Shop Now (Interactive Store):*\n${shopUrl}\n\n${lines}\n\nOr reply *1–${Math.max(1, Math.min(8, products.length))}* right here, or text e.g. _"I want 2 ${sampleName} to Lekki"_.`,
      'text',
      { listMenu }
    );
    const latestOrder = queryOne<Order>('SELECT * FROM orders WHERE conversation_id = ? ORDER BY id DESC LIMIT 1', conversationId);
    return { conversationId, botPaused: false, messagesAdded: added, activeOrder: latestOrder || null };
  }

  // 9. Product Matching (Smart Status Order Links by SKU + Dynamic Catalog Names & Words + English/Pidgin/Local Aliases)
  const matchedItems: OrderItem[] = [];
  const matchedProductIds = new Set<number>();

  // 9a. Direct SKU or full product name match (works for EVERY real merchant's custom products!)
  for (const product of products) {
    if (matchedProductIds.has(product.id)) continue;
    const skuLower = product.sku.toLowerCase();
    const nameLower = product.name.toLowerCase();
    if (lower.includes(skuLower) || (nameLower.length >= 4 && lower.includes(nameLower))) {
      matchedProductIds.add(product.id);
      const qtyKw = lower.includes(skuLower) ? product.sku : product.name;
      const qty = extractQuantityBeforeKeyword(text, qtyKw);
      const variant = pickVariant(text, product.variants_json);
      matchedItems.push({
        productId: product.id,
        sku: product.sku,
        name: product.name,
        variant,
        quantity: qty,
        unitPriceNgn: product.price_ngn,
        lineTotalNgn: product.price_ngn * qty,
      });
    }
  }

  for (const mapping of PRODUCT_ALIASES) {
    const hitKw = mapping.keywords.find((kw) => new RegExp(`\\b${kw}\\b`, 'i').test(lower));
    if (!hitKw) continue;
    const product = products.find((p) => p.sku === mapping.sku);
    if (!product || matchedProductIds.has(product.id)) continue;
    matchedProductIds.add(product.id);

    const qty = extractQuantityBeforeKeyword(text, hitKw);
    const variant = pickVariant(text, product.variants_json);
    matchedItems.push({
      productId: product.id,
      sku: product.sku,
      name: product.name,
      variant,
      quantity: qty,
      unitPriceNgn: product.price_ngn,
      lineTotalNgn: product.price_ngn * qty,
    });
  }

  // 9b. Dynamic keyword fallback for custom merchant catalogs (e.g., "tote", "ankara", "iphone")
  if (matchedItems.length === 0) {
    const STOP_TOKENS = new Set([
      'with', 'from', 'pack', 'size', 'free', 'best', 'item', 'black', 'white', 'olive',
      'green', 'blue', 'grey', 'gray', 'sand', 'cream', 'zuri', 'classic', 'premium',
      'signature', 'obsidian', 'edition', 'combo', 'original', 'super', 'luxury',
    ]);
    for (const product of products) {
      if (matchedProductIds.has(product.id)) continue;
      const tokens = product.name
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length >= 4 && !STOP_TOKENS.has(t));
      const hit = tokens.find((tok) => new RegExp(`\\b${tok}s?\\b`, 'i').test(lower));
      if (hit) {
        matchedProductIds.add(product.id);
        const qty = extractQuantityBeforeKeyword(text, hit);
        const variant = pickVariant(text, product.variants_json);
        matchedItems.push({
          productId: product.id,
          sku: product.sku,
          name: product.name,
          variant,
          quantity: qty,
          unitPriceNgn: product.price_ngn,
          lineTotalNgn: product.price_ngn * qty,
        });
      }
    }
  }

  if (matchedItems.length > 0) {
    const isPriceOnlyQuery =
      /(how much|price|cost|wetin be the price)/.test(lower) &&
      !/(want|buy|order|send|need|deliver|give me|abeg)/.test(lower);

    if (isPriceOnlyQuery && matchedItems.length === 1) {
      const prod = products.find((p) => p.id === matchedItems[0].productId)!;
      db.prepare('UPDATE conversations SET pending_product_id = ?, pending_variant = ? WHERE id = ?').run(
        prod.id,
        matchedItems[0].variant,
        conversationId
      );
      await replyWithOutbox(
        'bot',
        `${prod.name} (${matchedItems[0].variant}) costs ₦${prod.price_ngn.toLocaleString('en-NG')}.\nIn stock: Lekki (${prod.stock_lekki}) · Ikeja (${prod.stock_ikeja}) · Abuja (${prod.stock_abuja}).\nTap a branch to order 1 now:`,
        'text',
        {
          buttons: branches.slice(0, 3).map((b) => ({
            id: `BRANCH:${b.name}`,
            title: `${b.name.split(' ')[0]} (₦${Math.round((b.delivery_fee_ngn / 1000) * 10) / 10}k)`,
          })),
        }
      );
      const latestOrder = queryOne<Order>('SELECT * FROM orders WHERE conversation_id = ? ORDER BY id DESC LIMIT 1', conversationId);
      return { conversationId, botPaused: false, messagesAdded: added, activeOrder: latestOrder || null };
    }

    const zone = detectDeliveryZone(text, branches);
    const created = await createOrderForConversation({
      merchantId: targetMerchantId,
      conversationId,
      customer,
      matchedItems,
      zone,
      branches,
      products,
      provider: merchant.settlement_provider,
    });

    if (created.errorMessage || !created.order) {
      await replyWithOutbox('bot', created.errorMessage || 'Out of stock.', 'alert', {
        buttons: [{ id: 'MENU', title: 'Browse Catalog' }],
      });
      return { conversationId, botPaused: false, messagesAdded: added, activeOrder: null };
    }

    const o = created.order;
    const summaryLines = matchedItems
      .map((i) => `${i.quantity}x ${i.name} (${i.variant}) — ₦${i.lineTotalNgn.toLocaleString('en-NG')}`)
      .join('\n');

    await replyWithOutbox(
      'bot',
      `Order ${o.order_code} locked from ${o.branch_name}!\n${summaryLines}\nDelivery (${o.delivery_zone}): ₦${o.delivery_fee_ngn.toLocaleString('en-NG')}\nTotal: ₦${o.total_ngn.toLocaleString('en-NG')}\n\nTransfer exact ₦${o.total_ngn.toLocaleString('en-NG')} to:\n${o.virtual_bank} · ${o.virtual_account_number}\nAccount Name: ${o.virtual_account_name}\n\nStock is reserved for 15 mins. Your QR receipt & Delivery PIN unlock automatically once verified.`,
      'payment_prompt',
      {
        buttons: [
          { id: 'CHECK_PAYMENT', title: 'I Have Transferred' },
          { id: 'CANCEL_ORDER', title: 'Cancel Order' },
          { id: 'HUMAN_AGENT', title: 'Talk to Human' },
        ],
        metadata: {
          orderCode: o.order_code,
          totalNgn: o.total_ngn,
          subtotalNgn: o.subtotal_ngn,
          deliveryFeeNgn: o.delivery_fee_ngn,
          branchName: o.branch_name,
          virtualBank: o.virtual_bank,
          virtualAccountNumber: o.virtual_account_number,
          virtualAccountName: o.virtual_account_name,
          items: matchedItems,
        },
      }
    );

    return { conversationId, botPaused: false, messagesAdded: added, activeOrder: o };
  }

  // Fallback with helpful WhatsApp buttons
  await replyWithOutbox(
    'bot',
    `Welcome to *${merchant.name}*! Tap our interactive store to browse & check out:\n👉 ${shopUrl}\n\nOr reply *Menu* to see items right here.`,
    'text',
    {
      buttons: [
        { id: 'MENU', title: 'Browse Catalog' },
        { id: 'HUMAN_AGENT', title: 'Talk to Human' },
      ],
    }
  );
  const latestOrder = queryOne<Order>('SELECT * FROM orders WHERE conversation_id = ? ORDER BY id DESC LIMIT 1', conversationId);
  return { conversationId, botPaused: false, messagesAdded: added, activeOrder: latestOrder || null };
}
