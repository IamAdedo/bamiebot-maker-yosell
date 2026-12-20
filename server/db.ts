import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { createHmac, randomBytes, scryptSync } from 'node:crypto';
import { calculatePlatformFee } from './pricing.ts';

function hashSeedPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

let dbInstance: DatabaseSync | null = null;

function makeSvgThumb(title: string, badge: string, accent: string, bg: string, motif: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${bg}"/>
      <stop offset="100%" stop-color="#0B0F17"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="45%" r="55%">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="${accent}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="480" height="360" rx="20" fill="url(#g)"/>
  <circle cx="240" cy="165" r="145" fill="url(#glow)"/>
  <g fill="none" stroke="${accent}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.95">${motif}</g>
  <rect x="24" y="22" width="118" height="28" rx="14" fill="rgba(255,255,255,0.09)" stroke="rgba(255,255,255,0.16)"/>
  <text x="83" y="40" text-anchor="middle" fill="#E5E7EB" font-family="Inter,system-ui,sans-serif" font-size="11" font-weight="700" letter-spacing="1.2">${badge}</text>
  <text x="24" y="322" fill="#FFFFFF" font-family="Inter,system-ui,sans-serif" font-size="18" font-weight="700">${title}</text>
</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  const dbPath = process.env.YOSELL_DB_PATH || path.join(process.cwd(), 'data', 'yosell.db');
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  dbInstance = new DatabaseSync(dbPath);
  dbInstance.exec('PRAGMA journal_mode = WAL;');
  dbInstance.exec('PRAGMA foreign_keys = ON;');
  initSchema(dbInstance);
  if (process.env.YOSELL_DB_PATH === ':memory:' || process.env.YOSELL_SEED_DEMO === '1') {
    seedIfEmpty(dbInstance);
  }
  ensurePlatformAccountsAndBackfill(dbInstance);
  return dbInstance;
}

export function queryAll<T>(sql: string, ...params: Array<string | number | null>): T[] {
  return getDb().prepare(sql).all(...params) as unknown as T[];
}

export function queryOne<T>(sql: string, ...params: Array<string | number | null>): T | undefined {
  return getDb().prepare(sql).get(...params) as unknown as T | undefined;
}

export function resetDbForTests(): DatabaseSync {
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // ignore close errors in test teardown
    }
    dbInstance = null;
  }
  return getDb();
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS merchants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      tagline TEXT NOT NULL,
      whatsapp_number TEXT NOT NULL,
      bank_name TEXT NOT NULL,
      account_number TEXT NOT NULL,
      account_name TEXT NOT NULL,
      subaccount_code TEXT NOT NULL,
      settlement_provider TEXT NOT NULL DEFAULT 'monnify'
    );

    CREATE TABLE IF NOT EXISTS branches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      merchant_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      city TEXT NOT NULL,
      address TEXT NOT NULL,
      delivery_fee_ngn INTEGER NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      FOREIGN KEY (merchant_id) REFERENCES merchants(id)
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      merchant_id INTEGER NOT NULL,
      sku TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      price_ngn INTEGER NOT NULL,
      description TEXT NOT NULL,
      image_url TEXT NOT NULL,
      variants_json TEXT NOT NULL,
      stock_lekki INTEGER NOT NULL DEFAULT 0,
      stock_ikeja INTEGER NOT NULL DEFAULT 0,
      stock_abuja INTEGER NOT NULL DEFAULT 0,
      reserved_stock INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      FOREIGN KEY (merchant_id) REFERENCES merchants(id)
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phone TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'whatsapp',
      total_spent_ngn INTEGER NOT NULL DEFAULT 0,
      orders_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL,
      channel TEXT NOT NULL DEFAULT 'whatsapp',
      status TEXT NOT NULL DEFAULT 'open',
      bot_paused INTEGER NOT NULL DEFAULT 0,
      pending_product_id INTEGER,
      pending_variant TEXT,
      last_message_at TEXT NOT NULL,
      FOREIGN KEY (customer_id) REFERENCES customers(id)
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL,
      sender TEXT NOT NULL,
      body TEXT NOT NULL,
      message_type TEXT NOT NULL DEFAULT 'text',
      metadata_json TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (conversation_id) REFERENCES conversations(id)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_code TEXT UNIQUE NOT NULL,
      merchant_id INTEGER NOT NULL,
      customer_id INTEGER NOT NULL,
      conversation_id INTEGER,
      branch_name TEXT NOT NULL,
      delivery_address TEXT NOT NULL,
      delivery_zone TEXT NOT NULL,
      items_json TEXT NOT NULL,
      subtotal_ngn INTEGER NOT NULL,
      delivery_fee_ngn INTEGER NOT NULL,
      total_ngn INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'AWAITING_PAYMENT',
      virtual_bank TEXT NOT NULL,
      virtual_account_number TEXT NOT NULL,
      virtual_account_name TEXT NOT NULL,
      payment_ref TEXT,
      payment_provider TEXT NOT NULL DEFAULT 'monnify',
      receipt_hash TEXT,
      delivery_pin TEXT,
      rider_name TEXT,
      rider_phone TEXT,
      created_at TEXT NOT NULL,
      paid_at TEXT,
      dispatched_at TEXT,
      delivered_at TEXT,
      FOREIGN KEY (merchant_id) REFERENCES merchants(id),
      FOREIGN KEY (customer_id) REFERENCES customers(id)
    );

    CREATE TABLE IF NOT EXISTS webhook_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      provider TEXT NOT NULL,
      event_type TEXT NOT NULL,
      order_code TEXT,
      payment_ref TEXT,
      amount_ngn INTEGER NOT NULL DEFAULT 0,
      signature_valid INTEGER NOT NULL DEFAULT 0,
      verification_status TEXT NOT NULL,
      reason TEXT NOT NULL,
      raw_payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS whatsapp_outbox (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      to_phone TEXT NOT NULL,
      message_kind TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      delivery_mode TEXT NOT NULL,
      meta_message_id TEXT,
      status TEXT NOT NULL,
      error TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'merchant',
      merchant_id INTEGER,
      created_at TEXT NOT NULL,
      FOREIGN KEY (merchant_id) REFERENCES merchants(id)
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
  `);

  // Safe migrations for existing DB files on disk
  const convCols = new Set(
    (db.prepare('PRAGMA table_info(conversations)').all() as Array<{ name: string }>).map((c) => c.name)
  );
  if (!convCols.has('pending_product_id')) {
    db.exec('ALTER TABLE conversations ADD COLUMN pending_product_id INTEGER;');
  }
  if (!convCols.has('pending_variant')) {
    db.exec('ALTER TABLE conversations ADD COLUMN pending_variant TEXT;');
  }

  const merchCols = new Set(
    (db.prepare('PRAGMA table_info(merchants)').all() as Array<{ name: string }>).map((c) => c.name)
  );
  if (!merchCols.has('category')) db.exec("ALTER TABLE merchants ADD COLUMN category TEXT NOT NULL DEFAULT 'Fashion & Tech';");
  if (!merchCols.has('city')) db.exec("ALTER TABLE merchants ADD COLUMN city TEXT NOT NULL DEFAULT 'Lagos';");
  if (!merchCols.has('plan')) db.exec("ALTER TABLE merchants ADD COLUMN plan TEXT NOT NULL DEFAULT 'growth';");
  if (!merchCols.has('verified')) db.exec('ALTER TABLE merchants ADD COLUMN verified INTEGER NOT NULL DEFAULT 1;');
  if (!merchCols.has('suspended')) db.exec('ALTER TABLE merchants ADD COLUMN suspended INTEGER NOT NULL DEFAULT 0;');
  if (!merchCols.has('onboarding_completed')) db.exec('ALTER TABLE merchants ADD COLUMN onboarding_completed INTEGER NOT NULL DEFAULT 1;');
  if (!merchCols.has('created_at')) db.exec("ALTER TABLE merchants ADD COLUMN created_at TEXT DEFAULT '2026-12-01T10:00:00.000Z';");

  const orderCols = new Set(
    (db.prepare('PRAGMA table_info(orders)').all() as Array<{ name: string }>).map((c) => c.name)
  );
  if (!orderCols.has('platform_fee_ngn')) db.exec('ALTER TABLE orders ADD COLUMN platform_fee_ngn INTEGER NOT NULL DEFAULT 0;');
  if (!orderCols.has('merchant_net_ngn')) db.exec('ALTER TABLE orders ADD COLUMN merchant_net_ngn INTEGER NOT NULL DEFAULT 0;');
}

function daysAgoIso(daysAgo: number, hourOffset = 12): string {
  const d = new Date(Date.now() - daysAgo * 86400_000);
  d.setUTCHours(hourOffset, 15, 0, 0);
  return d.toISOString();
}

function receiptHashSeed(orderCode: string, totalNgn: number, paymentRef: string, paidAt: string): string {
  const secret = process.env.YOSELL_RECEIPT_SECRET || 'yosell-dev-receipt-hmac-2026';
  return createHmac('sha256', secret)
    .update(`${orderCode}|${totalNgn}|${paymentRef}|${paidAt}|1`)
    .digest('hex');
}

function seedIfEmpty(db: DatabaseSync): void {
  const existing = db.prepare('SELECT COUNT(*) as cnt FROM merchants').get() as { cnt: number };
  if (existing.cnt > 0) return;

  db.prepare(`
    INSERT INTO merchants (slug, name, tagline, whatsapp_number, bank_name, account_number, account_name, subaccount_code, settlement_provider)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'zuri-lagos',
    'Zuri Streetwear & Tech',
    'Lagos & Abuja streetwear, audio gear & verified express delivery',
    '+234 809 555 0142',
    'Providus Bank',
    '5401928374',
    'ZURI STREETWEAR & TECH LTD',
    'ACCT_ZURI_NG_9941',
    'monnify'
  );

  const insertBranch = db.prepare(`
    INSERT INTO branches (merchant_id, name, city, address, delivery_fee_ngn, active)
    VALUES (1, ?, ?, ?, ?, 1)
  `);
  insertBranch.run('Lekki Phase 1', 'Lagos Island', '14 Admiralty Way, Lekki Phase 1, Lagos', 3500);
  insertBranch.run('Ikeja City Mall', 'Lagos Mainland', 'Obafemi Awolowo Way, Alausa, Ikeja', 2500);
  insertBranch.run('Wuse II Abuja', 'Abuja FCT', '28 Aminu Kano Crescent, Wuse II, Abuja', 4500);

  const insertProduct = db.prepare(`
    INSERT INTO products (merchant_id, sku, name, category, price_ngn, description, image_url, variants_json, stock_lekki, stock_ikeja, stock_abuja, reserved_stock, active)
    VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);

  const products = [
    [
      'ZURI-HD-01',
      'Heavyweight Lagos Hoodie',
      'Apparel',
      45000,
      '420gsm brushed organic cotton fleece with drop-shoulder Lagos skyline embroidery.',
      makeSvgThumb('Heavyweight Lagos Hoodie', 'APPAREL', '#10B981', '#111827', '<path d="M180 120 L210 95 Q240 112 270 95 L300 120 L330 165 L300 180 L290 150 L290 235 L190 235 L190 150 L180 180 L150 165 Z"/><path d="M215 95 Q240 70 265 95"/>'),
      JSON.stringify(['Black / M', 'Black / L', 'Black / XL', 'Olive / L']),
      14, 9, 6, 1
    ],
    [
      'ZURI-JG-02',
      'Obsidian Cargo Joggers',
      'Apparel',
      35000,
      'Tapered ripstop cargo joggers with concealed zip pockets and ankle toggles.',
      makeSvgThumb('Obsidian Cargo Joggers', 'BESTSELLER', '#34D399', '#0F172A', '<path d="M195 95 L285 95 L298 245 L260 245 L240 160 L220 245 L182 245 Z"/><line x1="192" y1="155" x2="215" y2="155"/><line x1="265" y1="155" x2="288" y2="155"/>'),
      JSON.stringify(['Black / M', 'Black / L', 'Black / XL', 'Charcoal / L']),
      18, 12, 8, 2
    ],
    [
      'ZURI-TE-03',
      'Eko Classic Graphic Tee',
      'Apparel',
      22000,
      '260gsm boxy heavyweight tee, pre-shrunk combed cotton with puff-print back motif.',
      makeSvgThumb('Eko Classic Graphic Tee', 'APPAREL', '#38BDF8', '#111827', '<path d="M175 108 L212 92 Q240 110 268 92 L305 108 L330 148 L298 164 L286 138 L286 238 L194 238 L194 138 L182 164 L150 148 Z"/>'),
      JSON.stringify(['White / M', 'White / L', 'Black / L', 'Sand / XL']),
      24, 16, 11, 0
    ],
    [
      'ZURI-EB-04',
      'Zuri ANC Wireless Earbuds',
      'Tech',
      58000,
      'Active Noise Cancellation up to 42dB, 36h USB-C battery, IPX5 sweatproof.',
      makeSvgThumb('Zuri ANC Wireless Earbuds', 'TECH AUDIO', '#10B981', '#0B1324', '<rect x="175" y="105" width="130" height="120" rx="34"/><line x1="175" y1="150" x2="305" y2="150"/><circle cx="240" cy="182" r="7"/>'),
      JSON.stringify(['Matte Black', 'Pearl White']),
      11, 4, 7, 1
    ],
    [
      'ZURI-PB-05',
      'MagSafe Power Bank 20000mAh',
      'Tech',
      42000,
      'NEPA-proof 65W PD fast-charging magnetic power bank for phones & MacBooks.',
      makeSvgThumb('MagSafe Power Bank 20k', 'POWER', '#F59E0B', '#171412', '<rect x="188" y="92" width="104" height="156" rx="18"/><circle cx="240" cy="162" r="28"/><path d="M244 146 L232 164 L244 164 L236 180"/>'),
      JSON.stringify(['Titanium Grey', 'Obsidian Black']),
      15, 10, 5, 0
    ],
    [
      'ZURI-CP-06',
      'Vintage Island Dad Cap',
      'Accessories',
      15000,
      'Washed twill 6-panel cap with brushed brass strap buckle.',
      makeSvgThumb('Vintage Island Dad Cap', 'ACCESSORY', '#A78BFA', '#161326', '<path d="M168 180 C168 122 312 122 312 180 Z"/><path d="M155 180 Q240 205 335 186"/>'),
      JSON.stringify(['Forest Green', 'Washed Black', 'Cream']),
      20, 14, 9, 0
    ],
    [
      'ZURI-BG-07',
      'Crossbody Utility Sling',
      'Accessories',
      38000,
      'Water-resistant ballistic nylon sling with magnetic fidlock clasp and RFID pocket.',
      makeSvgThumb('Crossbody Utility Sling', 'CARRY', '#2DD4BF', '#0D1B1E', '<rect x="172" y="132" width="136" height="92" rx="18"/><path d="M188 132 Q240 82 292 132"/><line x1="172" y1="168" x2="308" y2="168"/>'),
      JSON.stringify(['Stealth Black', 'Coyote Tan']),
      8, 6, 3, 0
    ],
    [
      'ZURI-SN-08',
      'Velocity Knit Runners',
      'Footwear',
      68000,
      'Breathable knit upper with nitrogen-infused midsole built for Lagos streets.',
      makeSvgThumb('Velocity Knit Runners', 'LIMITED', '#FB7185', '#1C1016', '<path d="M155 198 L315 198 C328 198 332 218 312 222 L158 222 Z"/><path d="M172 198 L195 142 L228 156 L262 172 L305 184 L315 198"/>'),
      JSON.stringify(['UK 42 / Black', 'UK 43 / Black', 'UK 44 / Triple White']),
      5, 3, 2, 0
    ]
  ] as const;

  for (const p of products) {
    insertProduct.run(...p);
  }

  const insertCustomer = db.prepare(`
    INSERT INTO customers (phone, name, channel, total_spent_ngn, orders_count, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertCustomer.run('+234 803 412 8891', 'Tunde Bakare', 'whatsapp', 131500, 2, daysAgoIso(6));
  insertCustomer.run('+234 812 778 4410', 'Amaka Okafor', 'whatsapp', 73500, 1, daysAgoIso(3));
  insertCustomer.run('+234 706 901 2345', 'Sadiq Abdullahi', 'instagram', 62500, 1, daysAgoIso(1));
  insertCustomer.run('+234 809 331 9920', 'Chinedu Eze', 'whatsapp', 0, 1, daysAgoIso(0, 9));

  const insertConv = db.prepare(`
    INSERT INTO conversations (customer_id, channel, status, bot_paused, last_message_at)
    VALUES (?, ?, ?, ?, ?)
  `);
  insertConv.run(1, 'whatsapp', 'resolved', 0, daysAgoIso(2, 16));
  insertConv.run(2, 'whatsapp', 'open', 0, daysAgoIso(1, 14));
  insertConv.run(3, 'instagram', 'open', 1, daysAgoIso(0, 11));
  insertConv.run(4, 'whatsapp', 'awaiting_payment', 0, daysAgoIso(0, 9));

  const insertOrder = db.prepare(`
    INSERT INTO orders (
      order_code, merchant_id, customer_id, conversation_id, branch_name, delivery_address,
      delivery_zone, items_json, subtotal_ngn, delivery_fee_ngn, total_ngn, status,
      virtual_bank, virtual_account_number, virtual_account_name, payment_ref,
      payment_provider, receipt_hash, delivery_pin, rider_name, rider_phone,
      created_at, paid_at, dispatched_at, delivered_at
    ) VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const paid1 = daysAgoIso(5, 14);
  insertOrder.run(
    'YS-8401', 1, 1, 'Lekki Phase 1', '22 Freedom Way, Lekki Phase 1, Lagos', 'Lekki / VI',
    JSON.stringify([
      { productId: 1, sku: 'ZURI-HD-01', name: 'Heavyweight Lagos Hoodie', variant: 'Black / XL', quantity: 1, unitPriceNgn: 45000, lineTotalNgn: 45000 },
      { productId: 5, sku: 'ZURI-PB-05', name: 'MagSafe Power Bank 20000mAh', variant: 'Titanium Grey', quantity: 1, unitPriceNgn: 42000, lineTotalNgn: 42000 }
    ]),
    87000, 3500, 90500, 'DELIVERED',
    'Moniepoint MFB', '8291044112', 'YOSELL/ZURI-YS8401', 'MNFY|YS8401|99102', 'monnify',
    receiptHashSeed('YS-8401', 90500, 'MNFY|YS8401|99102', paid1),
    '4821', 'Kazeem Dispatch', '+234 805 119 4401',
    daysAgoIso(5, 13), paid1, daysAgoIso(5, 15), daysAgoIso(5, 18)
  );

  const paid2 = daysAgoIso(3, 11);
  insertOrder.run(
    'YS-8402', 2, 2, 'Lekki Phase 1', 'Plot 8B Adeola Odeku, Victoria Island', 'Lekki / VI',
    JSON.stringify([
      { productId: 2, sku: 'ZURI-JG-02', name: 'Obsidian Cargo Joggers', variant: 'Black / L', quantity: 2, unitPriceNgn: 35000, lineTotalNgn: 70000 }
    ]),
    70000, 3500, 73500, 'DELIVERED',
    'Wema Bank', '9041827361', 'YOSELL/ZURI-YS8402', 'PSK_9928410_YS8402', 'paystack',
    receiptHashSeed('YS-8402', 73500, 'PSK_9928410_YS8402', paid2),
    '7319', 'Musa Express', '+234 802 994 1180',
    daysAgoIso(3, 10), paid2, daysAgoIso(3, 13), daysAgoIso(3, 17)
  );

  const paid3 = daysAgoIso(2, 15);
  insertOrder.run(
    'YS-8403', 1, 1, 'Ikeja City Mall', '7 Allen Avenue, Ikeja, Lagos', 'Ikeja / Mainland',
    JSON.stringify([
      { productId: 7, sku: 'ZURI-BG-07', name: 'Crossbody Utility Sling', variant: 'Stealth Black', quantity: 1, unitPriceNgn: 38000, lineTotalNgn: 38000 }
    ]),
    38000, 2500, 40500, 'DISPATCHED',
    'Moniepoint MFB', '8291044889', 'YOSELL/ZURI-YS8403', 'MNFY|YS8403|77201', 'monnify',
    receiptHashSeed('YS-8403', 40500, 'MNFY|YS8403|77201', paid3),
    '5904', 'Seyi Gokada', '+234 818 220 7731',
    daysAgoIso(2, 14), paid3, daysAgoIso(1, 10), null
  );

  const paid4 = daysAgoIso(1, 13);
  insertOrder.run(
    'YS-8404', 3, 3, 'Wuse II Abuja', '19 Adetokunbo Ademola Crescent, Wuse II, Abuja', 'Abuja FCT',
    JSON.stringify([
      { productId: 4, sku: 'ZURI-EB-04', name: 'Zuri ANC Wireless Earbuds', variant: 'Matte Black', quantity: 1, unitPriceNgn: 58000, lineTotalNgn: 58000 }
    ]),
    58000, 4500, 62500, 'PAID',
    'Moniepoint MFB', '8291045102', 'YOSELL/ZURI-YS8404', 'MNFY|YS8404|66190', 'monnify',
    receiptHashSeed('YS-8404', 62500, 'MNFY|YS8404|66190', paid4),
    '2647', null, null,
    daysAgoIso(1, 12), paid4, null, null
  );

  insertOrder.run(
    'YS-8405', 4, 4, 'Lekki Phase 1', '12 Chevron Drive, Lekki, Lagos', 'Lekki / VI',
    JSON.stringify([
      { productId: 2, sku: 'ZURI-JG-02', name: 'Obsidian Cargo Joggers', variant: 'Black / XL', quantity: 1, unitPriceNgn: 35000, lineTotalNgn: 35000 },
      { productId: 3, sku: 'ZURI-TE-03', name: 'Eko Classic Graphic Tee', variant: 'White / L', quantity: 1, unitPriceNgn: 22000, lineTotalNgn: 22000 }
    ]),
    57000, 3500, 60500, 'AWAITING_PAYMENT',
    'Moniepoint MFB', '8291049921', 'YOSELL/ZURI-YS8405', null, 'monnify',
    null, null, null, null,
    daysAgoIso(0, 9), null, null, null
  );

  // Seed conversation messages
  const insertMsg = db.prepare(`
    INSERT INTO messages (conversation_id, sender, body, message_type, metadata_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertMsg.run(1, 'buyer', 'Abeg I need 1 Heavyweight Lagos Hoodie XL and 1 MagSafe Power Bank to 22 Freedom Way Lekki', 'text', null, daysAgoIso(5, 13));
  insertMsg.run(1, 'bot', 'Order YS-8401 locked! Transfer ₦90,500 to Moniepoint MFB 8291044112 (YOSELL/ZURI-YS8401).', 'payment_prompt', JSON.stringify({ orderCode: 'YS-8401', totalNgn: 90500 }), daysAgoIso(5, 13));
  insertMsg.run(1, 'system', 'Monnify webhook verified ₦90,500 (HMAC-SHA512). Receipt & Delivery PIN 4821 issued.', 'receipt', JSON.stringify({ orderCode: 'YS-8401', deliveryPin: '4821' }), paid1);

  insertMsg.run(2, 'buyer', 'Hi, 2 Obsidian Cargo Joggers L to Adeola Odeku VI please', 'text', null, daysAgoIso(3, 10));
  insertMsg.run(2, 'bot', 'Order YS-8402 created for ₦73,500. Pay to Wema Bank 9041827361.', 'payment_prompt', JSON.stringify({ orderCode: 'YS-8402', totalNgn: 73500 }), daysAgoIso(3, 10));
  insertMsg.run(2, 'system', 'Paystack webhook settled ₦73,500. Delivered with PIN 7319.', 'receipt', JSON.stringify({ orderCode: 'YS-8402', deliveryPin: '7319' }), paid2);

  insertMsg.run(3, 'buyer', 'Hello! Can you engrave initials on the ANC Earbuds box before sending to Wuse II?', 'text', null, daysAgoIso(0, 10));
  insertMsg.run(3, 'merchant', 'Yes Sadiq! We can add a gold gift card note for free before dispatch today.', 'text', null, daysAgoIso(0, 11));

  insertMsg.run(4, 'buyer', 'I want 1 black joggers XL and 1 classic tee white L to Chevron Lekki', 'text', null, daysAgoIso(0, 9));
  insertMsg.run(4, 'bot', 'Order YS-8405 created! Total: ₦60,500 (incl. ₦3,500 Lekki delivery). Transfer to Moniepoint MFB 8291049921.', 'payment_prompt', JSON.stringify({ orderCode: 'YS-8405', totalNgn: 60500 }), daysAgoIso(0, 9));
  insertMsg.run(4, 'buyer', 'I don send money via OPay oh, see my alert screenshot!', 'text', null, daysAgoIso(0, 10));
  insertMsg.run(4, 'bot', 'We received your message, Chinedu — however our bank settlement webhook has not confirmed ₦60,500 for YS-8405 yet. YoSell never releases stock on screenshots alone. Once the transfer hits Moniepoint 8291049921, your QR receipt unlocks automatically.', 'alert', JSON.stringify({ orderCode: 'YS-8405', status: 'AWAITING_PAYMENT' }), daysAgoIso(0, 10));

  // Seed webhook audit trail (including 1 blocked fake-alert attempt!)
  const insertWebhook = db.prepare(`
    INSERT INTO webhook_events (provider, event_type, order_code, payment_ref, amount_ngn, signature_valid, verification_status, reason, raw_payload_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertWebhook.run('monnify', 'SUCCESSFUL_TRANSACTION', 'YS-8401', 'MNFY|YS8401|99102', 90500, 1, 'VERIFIED_SETTLED', 'HMAC-SHA512 valid; full Naira settlement matched order total', JSON.stringify({ orderCode: 'YS-8401', amountPaid: 90500 }), paid1);
  insertWebhook.run('paystack', 'charge.success', 'YS-8402', 'PSK_9928410_YS8402', 73500, 1, 'VERIFIED_SETTLED', 'HMAC-SHA512 valid; full Naira settlement matched order total', JSON.stringify({ orderCode: 'YS-8402', amount: 7350000 }), paid2);
  insertWebhook.run('monnify', 'SUCCESSFUL_TRANSACTION', 'YS-8405', 'FAKE_ALERT_91823', 60500, 0, 'BLOCKED_INVALID_SIGNATURE', 'Forged webhook signature rejected by HMAC-SHA512 timingSafeEqual check', JSON.stringify({ orderCode: 'YS-8405', amountPaid: 60500, spoofed: true }), daysAgoIso(0, 10));
  insertWebhook.run('monnify', 'SUCCESSFUL_TRANSACTION', 'YS-8404', 'MNFY|YS8404|66190', 62500, 1, 'VERIFIED_SETTLED', 'HMAC-SHA512 valid; full Naira settlement matched order total', JSON.stringify({ orderCode: 'YS-8404', amountPaid: 62500 }), paid4);
}

function ensurePlatformAccountsAndBackfill(db: DatabaseSync): void {
  const now = new Date().toISOString();

  // 1. Seed default Founder Super-Admin & Zuri Merchant Owner accounts if users table is empty
  const founderEmail = (process.env.YOSELL_ADMIN_EMAIL || 'bamiebot@gmail.com').trim().toLowerCase();
  const founderPassword = process.env.YOSELL_ADMIN_PASSWORD || 'Yosell22#2027';

  const demoSeedEnabled = process.env.YOSELL_DB_PATH === ':memory:' || process.env.YOSELL_SEED_DEMO === '1';
  const userCount = db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
  if (userCount.cnt === 0) {
    const insertUser = db.prepare(`
      INSERT INTO users (email, password_hash, full_name, role, merchant_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertUser.run(
      founderEmail,
      hashSeedPassword(founderPassword),
      'Ibrahim Bamidele (Founder)',
      'super_admin',
      null,
      now
    );
    const hasMerchant1 = db.prepare('SELECT id FROM merchants WHERE id = 1').get();
    if (demoSeedEnabled && hasMerchant1) {
      insertUser.run(
        'merchant@zurilagos.com',
        hashSeedPassword('Merchant123!'),
        'Zuri Store Manager',
        'merchant',
        1,
        now
      );
    }
  } else {
    // Migrate legacy default admin@yosell.app account on existing DBs to the founder's credentials
    const legacyAdmin = db
      .prepare("SELECT id FROM users WHERE email = 'admin@yosell.app' AND role = 'super_admin'")
      .get() as { id: number } | undefined;
    if (legacyAdmin) {
      db.prepare('UPDATE users SET email = ?, password_hash = ? WHERE id = ?').run(
        founderEmail,
        hashSeedPassword(founderPassword),
        legacyAdmin.id
      );
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(legacyAdmin.id);
    }
  }

  // 2. Seed additional sample directory merchants ONLY when demo seed is enabled (tests / dev)
  const merchCount = db.prepare('SELECT COUNT(*) as cnt FROM merchants').get() as { cnt: number };
  if (demoSeedEnabled && merchCount.cnt < 2) {
    const extraMerchants = [
      {
        slug: 'lagos-gadget-hub',
        name: 'Lagos Gadget Hub',
        tagline: 'Apple, Samsung, Starlink & MagSafe accessories with same-day Computer Village dispatch',
        whatsapp_number: '+234 814 220 9011',
        bank_name: 'GTBank',
        account_number: '0429182736',
        account_name: 'LAGOS GADGET HUB NIG LTD',
        subaccount_code: 'ACCT_LGH_NG_2019',
        settlement_provider: 'paystack',
        category: 'Electronics & Tech',
        city: 'Lagos',
        plan: 'scale',
        branch: { name: 'Ikeja Computer Village', city: 'Lagos Mainland', address: '12 Otigba Street, Ikeja, Lagos', fee: 2500 },
        products: [
          {
            sku: 'LGH-AP-01',
            name: 'AirPods Pro 2 (USB-C)',
            category: 'Audio',
            price: 345000,
            desc: 'Sealed Apple AirPods Pro 2nd Gen with MagSafe USB-C charging case & 1-year warranty.',
            img: makeSvgThumb('AirPods Pro 2 USB-C', 'TECH', '#2563EB', '#0F172A', '<rect x="175" y="105" width="130" height="120" rx="34"/><line x1="175" y1="150" x2="305" y2="150"/><circle cx="240" cy="182" r="7"/>'),
            variants: ['White / Sealed'],
          },
          {
            sku: 'LGH-OR-02',
            name: 'Oraimo 27000mAh Laptop PowerBank',
            category: 'Power',
            price: 68000,
            desc: '65W PD fast-charging backup bank for MacBook, Windows laptops and phones.',
            img: makeSvgThumb('Oraimo 27k 65W', 'POWER', '#38BDF8', '#0B1324', '<rect x="188" y="92" width="104" height="156" rx="18"/><path d="M244 146 L232 164 L244 164 L236 180"/>'),
            variants: ['Matte Black'],
          },
        ],
      },
      {
        slug: 'eko-kitchen-express',
        name: 'Eko Kitchen Express',
        tagline: 'Smoky party jollof, peppered turkey & corporate lunch bowls across Victoria Island & Lekki',
        whatsapp_number: '+234 803 778 1920',
        bank_name: 'Moniepoint MFB',
        account_number: '8037781920',
        account_name: 'EKO KITCHEN EXPRESS LTD',
        subaccount_code: 'ACCT_EKE_NG_3310',
        settlement_provider: 'monnify',
        category: 'Food & Catering',
        city: 'Lagos',
        plan: 'starter',
        branch: { name: 'Victoria Island Kitchen', city: 'Lagos Island', address: '9 Akin Adesola Street, VI, Lagos', fee: 2000 },
        products: [
          {
            sku: 'EKE-JL-01',
            name: 'Smoky Party Jollof & Peppered Turkey',
            category: 'Meals',
            price: 12500,
            desc: 'Firewood smoky jollof rice with jumbo peppered turkey, dodo and coleslaw.',
            img: makeSvgThumb('Smoky Jollof Bowl', 'HOT MEAL', '#F59E0B', '#1C140D', '<circle cx="240" cy="168" r="68"/><path d="M195 155 Q240 120 285 155"/>'),
            variants: ['Regular Bowl', 'XL Executive Pack'],
          },
          {
            sku: 'EKE-TR-02',
            name: 'Office Team Tray (Serves 5)',
            category: 'Catering',
            price: 55000,
            desc: '5 portions of jollof & fried rice, 5 grilled chicken laps, plantain & chilled zobo.',
            img: makeSvgThumb('Office Team Tray', 'CATERING', '#FB7185', '#1C1016', '<rect x="155" y="120" width="170" height="96" rx="16"/><line x1="155" y1="168" x2="325" y2="168"/>'),
            variants: ['Jollof + Fried Mix', 'All Jollof'],
          },
        ],
      },
      {
        slug: 'glow-by-amara',
        name: 'Glow by Amara Skincare',
        tagline: 'Dermatologist-curated serums, sunscreens & body oils for melanin-rich skin in Abuja & Lagos',
        whatsapp_number: '+234 809 441 7823',
        bank_name: 'Access Bank',
        account_number: '1492837465',
        account_name: 'GLOW BY AMARA BEAUTY ENTERPRISE',
        subaccount_code: 'ACCT_GBA_NG_4182',
        settlement_provider: 'paystack',
        category: 'Beauty & Skincare',
        city: 'Abuja',
        plan: 'growth',
        branch: { name: 'Wuse II Flagship', city: 'Abuja FCT', address: '44 Ademola Adetokunbo, Wuse II, Abuja', fee: 3000 },
        products: [
          {
            sku: 'GBA-VC-01',
            name: '20% Vitamin C + Niacinamide Glow Serum',
            category: 'Skincare',
            price: 28500,
            desc: 'Brightening antioxidant serum formulated for humid tropical climates, zero white cast.',
            img: makeSvgThumb('Vitamin C Glow Serum', 'SKINCARE', '#A78BFA', '#161326', '<rect x="210" y="108" width="60" height="128" rx="14"/><rect x="226" y="84" width="28" height="24" rx="4"/>'),
            variants: ['30ml Dropper', '60ml Value Bottle'],
          },
          {
            sku: 'GBA-SF-02',
            name: 'Invisible Gel Sunscreen SPF 50+',
            category: 'Skincare',
            price: 24000,
            desc: 'Featherlight invisible gel SPF 50+ PA++++ with zero ashiness on deep skin tones.',
            img: makeSvgThumb('Invisible SPF 50+', 'SUN CARE', '#34D399', '#0D1B1E', '<circle cx="240" cy="165" r="52"/><path d="M240 92 L240 105 M240 225 L240 238 M167 165 L180 165 M300 165 L313 165"/>'),
            variants: ['50ml Tube'],
          },
        ],
      },
    ];

    const insertMerchant = db.prepare(`
      INSERT INTO merchants (
        slug, name, tagline, whatsapp_number, bank_name, account_number, account_name,
        subaccount_code, settlement_provider, category, city, plan, verified, suspended, onboarding_completed, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, 1, ?)
    `);
    const insertBranch = db.prepare(`
      INSERT INTO branches (merchant_id, name, city, address, delivery_fee_ngn, active)
      VALUES (?, ?, ?, ?, ?, 1)
    `);
    const insertProduct = db.prepare(`
      INSERT INTO products (
        merchant_id, sku, name, category, price_ngn, description, image_url, variants_json,
        stock_lekki, stock_ikeja, stock_abuja, reserved_stock, active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 12, 10, 8, 0, 1)
    `);

    for (const m of extraMerchants) {
      const res = insertMerchant.run(
        m.slug,
        m.name,
        m.tagline,
        m.whatsapp_number,
        m.bank_name,
        m.account_number,
        m.account_name,
        m.subaccount_code,
        m.settlement_provider,
        m.category,
        m.city,
        m.plan,
        daysAgoIso(4, 10)
      );
      const merchantId = Number(res.lastInsertRowid);
      insertBranch.run(merchantId, m.branch.name, m.branch.city, m.branch.address, m.branch.fee);
      for (const p of m.products) {
        insertProduct.run(
          merchantId,
          p.sku,
          p.name,
          p.category,
          p.price,
          p.desc,
          p.img,
          JSON.stringify(p.variants)
        );
      }
    }
  }

  // 3. Backfill platform_fee_ngn and merchant_net_ngn for settled orders that haven't been backfilled
  const settledOrders = db
    .prepare(
      `SELECT o.id, o.total_ngn, m.plan
       FROM orders o
       JOIN merchants m ON m.id = o.merchant_id
       WHERE o.status IN ('PAID', 'DISPATCHED', 'DELIVERED')
         AND o.merchant_net_ngn = 0`
    )
    .all() as Array<{ id: number; total_ngn: number; plan: string }>;

  const updateFees = db.prepare(
    'UPDATE orders SET platform_fee_ngn = ?, merchant_net_ngn = ? WHERE id = ?'
  );
  for (const row of settledOrders) {
    const { platformFeeNgn, merchantNetNgn } = calculatePlatformFee(row.total_ngn, row.plan);
    updateFees.run(platformFeeNgn, merchantNetNgn, row.id);
  }
}
