import './env.ts';
import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { randomInt } from 'node:crypto';
import { getDb, queryAll, queryOne } from './db.ts';
import {
  attachAuthUser,
  createSession,
  deleteSession,
  getMerchantById,
  hashPassword,
  requireAuth,
  requireSuperAdmin,
  resolveMerchantId,
  sanitizeUser,
  verifyPassword,
} from './auth.ts';
import { PLAN_LIST, PLANS } from './pricing.ts';
import {
  getSupabaseStatus,
  mirrorSignupToSupabaseAuth,
  syncMerchantToSupabase,
} from './supabase.ts';
import { createVirtualPaymentAccount, getIntegrationStatus } from './gateways.ts';
import {
  getStockColumnForBranch,
  processPaymentWebhook,
  signWebhookPayload,
  verifyReceiptSignature,
} from './payments.ts';
import { processBuyerChatMessage } from './orderParser.ts';
import {
  buildTwimlXml,
  markWhatsAppMessageRead,
  normalizeWhatsAppPhone,
  sendWhatsAppDeliveryConfirmed,
  sendWhatsAppDispatchUpdate,
  sendWhatsAppReply,
  verifyWhatsAppWebhookSignature,
} from './whatsapp.ts';
import {
  connectLiveWhatsApp,
  disconnectLiveWhatsApp,
  getLiveWhatsAppState,
} from './whatsappLive.ts';
import type { Branch, Customer, Merchant, Order, OrderItem, PaymentProvider, PlanId, Product, User } from './types.ts';

declare module 'express-serve-static-core' {
  interface Request {
    rawBody?: string;
  }
}

function getOrderWithCustomer(idOrCode: string | number): Order | undefined {
  const db = getDb();
  const isNum = typeof idOrCode === 'number' || /^\d+$/.test(String(idOrCode));
  const query = `
    SELECT o.*, c.name as customer_name, c.phone as customer_phone, c.channel as channel
    FROM orders o
    LEFT JOIN customers c ON o.customer_id = c.id
    WHERE ${isNum ? 'o.id = ?' : 'o.order_code = ?'}
  `;
  return db.prepare(query).get(isNum ? Number(idOrCode) : String(idOrCode).toUpperCase()) as Order | undefined;
}

export function createApp() {
  const app = express();
  getDb(); // Ensure schema exists at startup

  const rateBuckets = new Map<string, { count: number; resetAt: number }>();
  const rateLimit = (maxPerMin: number): express.RequestHandler => (req, res, next) => {
    if (process.env.YOSELL_DB_PATH === ':memory:') {
      next();
      return;
    }
    const key = `${req.path}:${req.ip || req.socket.remoteAddress || 'unknown'}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
      next();
      return;
    }
    if (bucket.count >= maxPerMin) {
      res.status(429).json({ error: 'Too many requests. Please wait a minute and try again.' });
      return;
    }
    bucket.count += 1;
    next();
  };

  const requireProdAuth: express.RequestHandler = (req, res, next) => {
    if (process.env.YOSELL_DB_PATH === ':memory:') {
      next();
      return;
    }
    requireAuth(req, res, next);
  };

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });
  app.use(cors());
  app.use(express.urlencoded({ extended: false }));
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as express.Request).rawBody = buf.toString('utf8');
      },
    })
  );
  app.use(attachAuthUser);

  // 0. Authentication, Onboarding, Pricing & Public Directory
  app.post('/api/auth/signup', rateLimit(15), async (req, res) => {
    const db = getDb();
    const {
      email,
      password,
      fullName,
      businessName,
      whatsappNumber = '+234 800 000 0000',
      category = 'Fashion & Apparel',
      city = 'Lagos',
      plan = 'starter',
    } = req.body || {};

    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPassword = String(password || '');
    const cleanFullName = String(fullName || '').trim();
    const cleanBusinessName = String(businessName || '').trim();

    if (!cleanEmail || !cleanEmail.includes('@')) {
      res.status(400).json({ error: 'A valid email address is required.' });
      return;
    }
    if (cleanPassword.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (!cleanFullName || !cleanBusinessName) {
      res.status(400).json({ error: 'Full name and business name are required.' });
      return;
    }

    const existing = queryOne<User>('SELECT * FROM users WHERE email = ?', cleanEmail);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      return;
    }

    const validPlan: PlanId = plan === 'growth' || plan === 'scale' ? plan : 'starter';
    const baseSlug =
      cleanBusinessName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'store';
    let slug = baseSlug;
    let suffix = 1;
    while (queryOne<{ id: number }>('SELECT id FROM merchants WHERE slug = ?', slug)) {
      slug = `${baseSlug}-${suffix++}`;
    }

    const now = new Date().toISOString();
    const subaccountCode = `ACCT_${slug.slice(0, 6).toUpperCase().replace(/[^A-Z0-9]/g, 'X')}_${randomInt(1000, 9999)}`;

    db.exec('BEGIN');
    let userId = 0;
    let merchantId = 0;
    try {
      const mRes = db
        .prepare(`
          INSERT INTO merchants (
            slug, name, tagline, whatsapp_number, bank_name, account_number, account_name,
            subaccount_code, settlement_provider, category, city, plan, verified, suspended, onboarding_completed, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'monnify', ?, ?, ?, 0, 0, 0, ?)
        `)
        .run(
          slug,
          cleanBusinessName,
          `${cleanBusinessName} — Verified WhatsApp ordering & instant bank settlement`,
          String(whatsappNumber).trim() || '+234 800 000 0000',
          'Providus Bank',
          '0000000000',
          cleanBusinessName.toUpperCase(),
          subaccountCode,
          String(category),
          String(city),
          validPlan,
          now
        );
      merchantId = Number(mRes.lastInsertRowid);

      db.prepare(`
        INSERT INTO branches (merchant_id, name, city, address, delivery_fee_ngn, active)
        VALUES (?, ?, ?, ?, ?, 1)
      `).run(merchantId, `${city} Main Branch`, String(city), `${city}, Nigeria`, 3000);

      const uRes = db
        .prepare(`
          INSERT INTO users (email, password_hash, full_name, role, merchant_id, created_at)
          VALUES (?, ?, ?, 'merchant', ?, ?)
        `)
        .run(cleanEmail, hashPassword(cleanPassword), cleanFullName, merchantId, now);
      userId = Number(uRes.lastInsertRowid);

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const token = createSession(userId);
    const user = queryOne<User>('SELECT * FROM users WHERE id = ?', userId)!;
    const merchant = getMerchantById(merchantId)!;
    const supabaseSync = await mirrorSignupToSupabaseAuth(cleanEmail, cleanPassword, cleanFullName);
    void syncMerchantToSupabase(merchant);
    res.status(201).json({ token, user: sanitizeUser(user), merchant, supabaseSync });
  });

  app.post('/api/auth/login', rateLimit(20), (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const user = queryOne<User>('SELECT * FROM users WHERE email = ?', email);
    if (!user || !verifyPassword(password, user.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    if (user.merchant_id) {
      const m = getMerchantById(user.merchant_id);
      if (m?.suspended) {
        res.status(403).json({ error: 'This merchant account has been suspended. Contact support@yosell.app.' });
        return;
      }
    }
    const token = createSession(user.id);
    const merchant = user.merchant_id ? getMerchantById(user.merchant_id) : null;
    res.json({ token, user: sanitizeUser(user), merchant });
  });

  app.post('/api/auth/logout', (req, res) => {
    if (req.authToken) {
      deleteSession(req.authToken);
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req, res) => {
    if (!req.authUser) {
      res.json({ user: null, merchant: null });
      return;
    }
    const merchant = req.authUser.merchant_id ? getMerchantById(req.authUser.merchant_id) : null;
    res.json({ user: sanitizeUser(req.authUser), merchant });
  });

  app.post('/api/onboarding/complete', requireAuth, (req, res) => {
    const db = getDb();
    const merchantId = resolveMerchantId(req);
    const current = getMerchantById(merchantId);
    if (!current) {
      res.status(404).json({ error: 'Merchant not found' });
      return;
    }

    const {
      name = current.name,
      slug = current.slug,
      tagline = current.tagline,
      category = current.category,
      city = current.city,
      whatsapp_number = current.whatsapp_number,
      bank_name = current.bank_name,
      account_number = current.account_number,
      account_name = current.account_name,
      settlement_provider = current.settlement_provider,
      plan = current.plan,
      branches = [],
      products = [],
    } = req.body || {};

    const cleanSlug = String(slug)
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-|-$/g, '') || current.slug;

    const slugConflict = queryOne<{ id: number }>(
      'SELECT id FROM merchants WHERE slug = ? AND id != ?',
      cleanSlug,
      merchantId
    );
    if (slugConflict) {
      res.status(409).json({ error: `Store handle "${cleanSlug}" is already taken.` });
      return;
    }

    const validPlan: PlanId = plan === 'growth' || plan === 'scale' ? plan : 'starter';

    db.exec('BEGIN');
    try {
      db.prepare(`
        UPDATE merchants
        SET name = ?, slug = ?, tagline = ?, category = ?, city = ?, whatsapp_number = ?,
            bank_name = ?, account_number = ?, account_name = ?, settlement_provider = ?,
            plan = ?, onboarding_completed = 1
        WHERE id = ?
      `).run(
        String(name).trim() || current.name,
        cleanSlug,
        String(tagline).trim() || current.tagline,
        String(category),
        String(city),
        String(whatsapp_number),
        String(bank_name),
        String(account_number),
        String(account_name),
        settlement_provider === 'paystack' ? 'paystack' : 'monnify',
        validPlan,
        merchantId
      );

      if (Array.isArray(branches) && branches.length > 0) {
        db.prepare('DELETE FROM branches WHERE merchant_id = ?').run(merchantId);
        const insBranch = db.prepare(`
          INSERT INTO branches (merchant_id, name, city, address, delivery_fee_ngn, active)
          VALUES (?, ?, ?, ?, ?, 1)
        `);
        for (const b of branches) {
          if (!b?.name) continue;
          insBranch.run(
            merchantId,
            String(b.name).trim(),
            String(b.city || city).trim(),
            String(b.address || `${b.name}, ${city}`).trim(),
            Math.max(0, Number(b.delivery_fee_ngn || 2500))
          );
        }
      }

      if (Array.isArray(products) && products.length > 0) {
        const insProd = db.prepare(`
          INSERT INTO products (
            merchant_id, sku, name, category, price_ngn, description, image_url, variants_json,
            stock_lekki, stock_ikeja, stock_abuja, reserved_stock, active
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1)
        `);
        for (const p of products) {
          if (!p?.name || !Number(p?.price_ngn)) continue;
          const sku = `${cleanSlug.slice(0, 4).toUpperCase()}-${randomInt(1000, 9999)}`;
          const safeTitle = String(p.name).replace(/[<>&"]/g, '');
          const thumb = `data:image/svg+xml;utf8,${encodeURIComponent(
            `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360"><rect width="480" height="360" rx="20" fill="#0B1220"/><text x="24" y="320" fill="#fff" font-family="Inter,sans-serif" font-size="18" font-weight="700">${safeTitle}</text></svg>`
          )}`;
          insProd.run(
            merchantId,
            sku,
            String(p.name).trim(),
            String(p.category || category),
            Math.max(100, Number(p.price_ngn)),
            String(p.description || `${p.name} from ${name}`).trim(),
            thumb,
            JSON.stringify(Array.isArray(p.variants) && p.variants.length ? p.variants : ['Standard']),
            Number(p.stock ?? 15),
            Number(p.stock ?? 10),
            Number(p.stock ?? 5)
          );
        }
      }

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const updatedMerchant = getMerchantById(merchantId)!;
    void syncMerchantToSupabase(updatedMerchant);
    const updatedBranches = queryAll<Branch>('SELECT * FROM branches WHERE merchant_id = ? ORDER BY id ASC', merchantId);
    const updatedProducts = queryAll<Product>('SELECT * FROM products WHERE merchant_id = ? ORDER BY id ASC', merchantId);
    res.json({ ok: true, merchant: updatedMerchant, branches: updatedBranches, products: updatedProducts });
  });

  app.post('/api/billing/upgrade', requireAuth, (req, res) => {
    const db = getDb();
    const merchantId = resolveMerchantId(req);
    const plan = String(req.body?.plan || '') as PlanId;
    if (!PLANS[plan]) {
      res.status(400).json({ error: 'Invalid plan. Choose starter, growth, or scale.' });
      return;
    }
    db.prepare('UPDATE merchants SET plan = ? WHERE id = ?').run(plan, merchantId);
    const merchant = getMerchantById(merchantId);
    res.json({ ok: true, merchant, planDetails: PLANS[plan] });
  });

  app.get('/api/pricing', (_req, res) => {
    res.json({ plans: PLAN_LIST });
  });

  app.get('/api/stores', (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const category = String(req.query.category || '').trim().toLowerCase();
    const merchants = queryAll<Merchant>(
      'SELECT * FROM merchants WHERE suspended = 0 ORDER BY verified DESC, id ASC'
    );

    const enriched = merchants
      .filter((m) => {
        if (category && category !== 'all' && m.category.toLowerCase() !== category) return false;
        if (q) {
          const hay = `${m.name} ${m.tagline} ${m.category} ${m.city} ${m.slug}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .map((m) => {
        const prodCount = queryOne<{ cnt: number }>(
          'SELECT COUNT(*) as cnt FROM products WHERE merchant_id = ? AND active = 1',
          m.id
        )?.cnt || 0;
        const branches = queryAll<Branch>('SELECT * FROM branches WHERE merchant_id = ? AND active = 1', m.id);
        return {
          ...m,
          productCount: prodCount,
          branchCount: branches.length,
          branches: branches.map((b) => b.name),
        };
      });

    res.json({ stores: enriched });
  });

  // 0B. Founder Super-Admin Panel APIs
  app.get('/api/admin/overview', requireSuperAdmin, (_req, res) => {
    const db = getDb();
    const merchants = queryAll<Merchant>('SELECT * FROM merchants ORDER BY id DESC');
    const orders = queryAll<Order>(`
      SELECT o.*, c.name as customer_name, c.phone as customer_phone, c.channel as channel
      FROM orders o
      LEFT JOIN customers c ON o.customer_id = c.id
      ORDER BY o.id DESC
    `);

    const settledOrders = orders.filter((o) => ['PAID', 'DISPATCHED', 'DELIVERED'].includes(o.status));
    const totalGmvNgn = settledOrders.reduce((s, o) => s + o.total_ngn, 0);
    const platformFeeRevenueNgn = settledOrders.reduce((s, o) => s + (o.platform_fee_ngn || 0), 0);
    const monthlySaasMrrNgn = merchants
      .filter((m) => !m.suspended)
      .reduce((s, m) => s + (PLANS[m.plan]?.monthlyPriceNgn || 0), 0);

    const fraudEvents = db
      .prepare(`
        SELECT * FROM webhook_events
        WHERE verification_status IN ('BLOCKED_INVALID_SIGNATURE', 'BLOCKED_UNDERPAYMENT')
        ORDER BY id DESC LIMIT 30
      `)
      .all();

    const merchantMap = new Map(merchants.map((m) => [m.id, m]));
    const merchantRows = merchants.map((m) => {
      const mOrders = orders.filter((o) => o.merchant_id === m.id);
      const mSettled = mOrders.filter((o) => ['PAID', 'DISPATCHED', 'DELIVERED'].includes(o.status));
      const prodCount =
        queryOne<{ cnt: number }>('SELECT COUNT(*) as cnt FROM products WHERE merchant_id = ? AND active = 1', m.id)
          ?.cnt || 0;
      return {
        ...m,
        productCount: prodCount,
        ordersCount: mOrders.length,
        settledOrdersCount: mSettled.length,
        gmvNgn: mSettled.reduce((s, o) => s + o.total_ngn, 0),
        platformFeesNgn: mSettled.reduce((s, o) => s + (o.platform_fee_ngn || 0), 0),
        monthlySubscriptionNgn: PLANS[m.plan]?.monthlyPriceNgn || 0,
      };
    });

    const feeLedger = settledOrders.slice(0, 30).map((o) => {
      const m = merchantMap.get(o.merchant_id);
      return {
        order_code: o.order_code,
        merchant_name: m?.name || `Merchant #${o.merchant_id}`,
        merchant_plan: m?.plan || 'starter',
        customer_name: o.customer_name || 'Buyer',
        total_ngn: o.total_ngn,
        platform_fee_ngn: o.platform_fee_ngn || 0,
        merchant_net_ngn: o.merchant_net_ngn || o.total_ngn,
        payment_provider: o.payment_provider,
        paid_at: o.paid_at || o.created_at,
      };
    });

    res.json({
      kpis: {
        totalGmvNgn,
        platformFeeRevenueNgn,
        monthlySaasMrrNgn,
        totalMonthlyRunRateNgn: monthlySaasMrrNgn + platformFeeRevenueNgn,
        totalMerchants: merchants.length,
        verifiedMerchants: merchants.filter((m) => m.verified && !m.suspended).length,
        verifiedOrdersCount: settledOrders.length,
        fakeAlertsBlocked: fraudEvents.length,
      },
      merchants: merchantRows,
      feeLedger,
      fraudEvents,
    });
  });

  app.patch('/api/admin/merchants/:id', requireSuperAdmin, (req, res) => {
    const db = getDb();
    const id = Number(req.params.id);
    const existing = getMerchantById(id);
    if (!existing) {
      res.status(404).json({ error: 'Merchant not found' });
      return;
    }

    const nextVerified =
      typeof req.body?.verified === 'boolean' || typeof req.body?.verified === 'number'
        ? req.body.verified
          ? 1
          : 0
        : existing.verified;
    const nextSuspended =
      typeof req.body?.suspended === 'boolean' || typeof req.body?.suspended === 'number'
        ? req.body.suspended
          ? 1
          : 0
        : existing.suspended;
    const nextPlan: PlanId =
      req.body?.plan && PLANS[req.body.plan as PlanId] ? (req.body.plan as PlanId) : existing.plan;

    db.prepare('UPDATE merchants SET verified = ?, suspended = ?, plan = ? WHERE id = ?').run(
      nextVerified,
      nextSuspended,
      nextPlan,
      id
    );

    const updated = getMerchantById(id)!;
    void syncMerchantToSupabase(updated);
    res.json({ ok: true, merchant: updated });
  });

  // 1. Health check
  app.get('/api/health', (_req, res) => {
    const db = getDb();
    const row = db.prepare('SELECT COUNT(*) as orders FROM orders').get() as { orders: number };
    res.json({ ok: true, service: 'yosell-api', timestamp: new Date().toISOString(), orders: row.orders });
  });

  // 2. Dashboard KPIs & analytics (multi-tenant scoped via resolveMerchantId)
  app.get('/api/dashboard', requireProdAuth, (req, res) => {
    const db = getDb();
    const merchantId = resolveMerchantId(req);
    const merchant = getMerchantById(merchantId);
    const orders = queryAll<Order>(
      `
        SELECT o.*, c.name as customer_name, c.phone as customer_phone, c.channel as channel
        FROM orders o
        LEFT JOIN customers c ON o.customer_id = c.id
        WHERE o.merchant_id = ?
        ORDER BY o.id DESC
      `,
      merchantId
    );

    const paidOrders = orders.filter((o) => ['PAID', 'DISPATCHED', 'DELIVERED'].includes(o.status));
    const pendingOrders = orders.filter((o) => o.status === 'AWAITING_PAYMENT');
    const deliveredOrders = orders.filter((o) => o.status === 'DELIVERED');

    const verifiedRevenueNgn = paidOrders.reduce((s, o) => s + o.total_ngn, 0);
    const platformFeesNgn = paidOrders.reduce((s, o) => s + (o.platform_fee_ngn || 0), 0);
    const netRevenueNgn = paidOrders.reduce((s, o) => s + (o.merchant_net_ngn || o.total_ngn), 0);
    const pendingValueNgn = pendingOrders.reduce((s, o) => s + o.total_ngn, 0);

    const blockedRow = db
      .prepare(`
        SELECT COUNT(*) as cnt
        FROM webhook_events
        WHERE verification_status IN ('BLOCKED_INVALID_SIGNATURE', 'BLOCKED_UNDERPAYMENT')
      `)
      .get() as { cnt: number };

    const conversionRate = orders.length > 0 ? Math.round((paidOrders.length / orders.length) * 100) : 0;

    // 7-day revenue series
    const dayMap = new Map<string, { day: string; verifiedNgn: number; orders: number }>();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400_000);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-US', { weekday: 'short' });
      dayMap.set(key, { day: label, verifiedNgn: 0, orders: 0 });
    }
    for (const o of paidOrders) {
      const key = (o.paid_at || o.created_at).slice(0, 10);
      const bucket = dayMap.get(key);
      if (bucket) {
        bucket.verifiedNgn += o.total_ngn;
        bucket.orders += 1;
      }
    }

    // Branch breakdown
    const branches = queryAll<Branch>('SELECT * FROM branches WHERE merchant_id = ?', merchantId);
    const branchBreakdown = branches.map((b) => {
      const matching = paidOrders.filter((o) => o.branch_name === b.name);
      return {
        branch: b.name,
        city: b.city,
        orders: matching.length,
        revenueNgn: matching.reduce((s, o) => s + o.total_ngn, 0),
      };
    });

    const products = queryAll<Product>('SELECT * FROM products WHERE merchant_id = ? AND active = 1', merchantId);
    const lowStockAlerts = products
      .filter((p) => p.stock_lekki <= 6 || p.stock_ikeja <= 5 || p.stock_abuja <= 3)
      .map((p) => ({
        id: p.id,
        sku: p.sku,
        name: p.name,
        stock_lekki: p.stock_lekki,
        stock_ikeja: p.stock_ikeja,
        stock_abuja: p.stock_abuja,
      }));

    res.json({
      merchant,
      kpis: {
        verifiedRevenueNgn,
        platformFeesNgn,
        netRevenueNgn,
        pendingValueNgn,
        fakeAlertsBlocked: blockedRow.cnt,
        conversionRate,
        deliveredCount: deliveredOrders.length,
        totalOrders: orders.length,
      },
      revenueSeries: Array.from(dayMap.values()),
      branchBreakdown,
      lowStockAlerts,
      recentOrders: orders.slice(0, 8),
    });
  });

  // 3. Public storefront
  app.get('/api/store/:slug', (req, res) => {
    const db = getDb();
    const merchant = db.prepare('SELECT * FROM merchants WHERE slug = ?').get(req.params.slug) as
      | Merchant
      | undefined;
    if (!merchant) {
      res.status(404).json({ error: 'Storefront not found' });
      return;
    }
    const branches = queryAll<Branch>('SELECT * FROM branches WHERE merchant_id = ? AND active = 1', merchant.id);
    const products = queryAll<Product>(
      'SELECT * FROM products WHERE merchant_id = ? AND active = 1 ORDER BY id ASC',
      merchant.id
    );
    res.json({ merchant, branches, products });
  });

  // 4. Products CRUD (multi-tenant scoped)
  app.get('/api/products', (req, res) => {
    const merchantId = resolveMerchantId(req);
    const products = queryAll<Product>('SELECT * FROM products WHERE merchant_id = ? ORDER BY id ASC', merchantId);
    res.json({ products });
  });

  app.post('/api/products', requireProdAuth, (req, res) => {
    const db = getDb();
    const merchantId = resolveMerchantId(req);
    const {
      name,
      category = 'Apparel',
      price_ngn,
      description = '',
      variants = ['Standard'],
      stock_lekki = 10,
      stock_ikeja = 10,
      stock_abuja = 5,
    } = req.body || {};

    if (!name || !price_ngn) {
      res.status(400).json({ error: 'name and price_ngn are required' });
      return;
    }

    const sku = `YS-${merchantId}-${randomInt(1000, 9999)}`;
    const thumb = `data:image/svg+xml;utf8,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360"><rect width="480" height="360" rx="20" fill="#0B0F17"/><text x="24" y="320" fill="#fff" font-family="Inter,sans-serif" font-size="18" font-weight="700">${String(name).replace(/[<>&"]/g, '')}</text></svg>`
    )}`;

    const result = db
      .prepare(`
        INSERT INTO products (merchant_id, sku, name, category, price_ngn, description, image_url, variants_json, stock_lekki, stock_ikeja, stock_abuja, reserved_stock, active)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1)
      `)
      .run(
        merchantId,
        sku,
        name,
        category,
        Number(price_ngn),
        description,
        thumb,
        JSON.stringify(Array.isArray(variants) ? variants : ['Standard']),
        Number(stock_lekki),
        Number(stock_ikeja),
        Number(stock_abuja)
      );

    const product = db.prepare('SELECT * FROM products WHERE id = ?').get(Number(result.lastInsertRowid));
    res.status(201).json({ product });
  });

  app.patch('/api/products/:id', requireProdAuth, (req, res) => {
    const db = getDb();
    const merchantId = resolveMerchantId(req);
    const existing = db
      .prepare('SELECT * FROM products WHERE id = ? AND merchant_id = ?')
      .get(Number(req.params.id), merchantId) as Product | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }
    const {
      name = existing.name,
      category = existing.category,
      price_ngn = existing.price_ngn,
      description = existing.description,
      stock_lekki = existing.stock_lekki,
      stock_ikeja = existing.stock_ikeja,
      stock_abuja = existing.stock_abuja,
      active = existing.active,
    } = req.body || {};

    db.prepare(`
      UPDATE products
      SET name = ?, category = ?, price_ngn = ?, description = ?,
          stock_lekki = ?, stock_ikeja = ?, stock_abuja = ?, active = ?
      WHERE id = ?
    `).run(
      name,
      category,
      Number(price_ngn),
      description,
      Number(stock_lekki),
      Number(stock_ikeja),
      Number(stock_abuja),
      Number(active),
      existing.id
    );

    const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(existing.id);
    res.json({ product: updated });
  });

  app.delete('/api/products/:id', requireProdAuth, (req, res) => {
    const db = getDb();
    const merchantId = resolveMerchantId(req);
    db.prepare('UPDATE products SET active = 0 WHERE id = ? AND merchant_id = ?').run(
      Number(req.params.id),
      merchantId
    );
    res.json({ ok: true });
  });

  // 5. Orders CRUD + Lifecycle actions (multi-tenant scoped)
  app.get('/api/orders', (req, res) => {
    const merchantId = resolveMerchantId(req);
    const status = req.query.status ? String(req.query.status) : null;
    const query = `
      SELECT o.*, c.name as customer_name, c.phone as customer_phone, c.channel as channel
      FROM orders o
      LEFT JOIN customers c ON o.customer_id = c.id
    `;
    const orders =
      status && status !== 'ALL'
        ? queryAll<Order>(`${query} WHERE o.merchant_id = ? AND o.status = ? ORDER BY o.id DESC`, merchantId, status)
        : queryAll<Order>(`${query} WHERE o.merchant_id = ? ORDER BY o.id DESC`, merchantId);
    res.json({ orders });
  });

  app.get('/api/orders/:id', (req, res) => {
    const order = getOrderWithCustomer(req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }
    res.json({ order });
  });

  app.post('/api/orders', async (req, res) => {
    const db = getDb();
    const {
      customerName = 'Web Customer',
      customerPhone = `+234 809 ${randomInt(100, 999)} ${randomInt(1000, 9999)}`,
      channel = 'storefront',
      branchName = 'Lekki Phase 1',
      deliveryAddress = 'Lekki Phase 1, Lagos',
      deliveryZone = 'Lekki / VI',
      items = [],
    } = req.body || {};

    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'At least one item is required' });
      return;
    }

    const now = new Date().toISOString();
    const merchant = queryOne<Merchant>('SELECT * FROM merchants WHERE id = 1')!;
    const branch = db.prepare('SELECT * FROM branches WHERE name = ?').get(branchName) as Branch | undefined;
    const deliveryFeeNgn = branch?.delivery_fee_ngn ?? 3500;
    const stockCol = getStockColumnForBranch(branchName);

    const normalizedItems: OrderItem[] = [];
    for (const rawItem of items) {
      const prod = db.prepare('SELECT * FROM products WHERE id = ?').get(Number(rawItem.productId)) as
        | Product
        | undefined;
      if (!prod) {
        res.status(404).json({ error: `Product ${rawItem.productId} not found` });
        return;
      }
      const qty = Math.max(1, Number(rawItem.quantity || 1));
      if (prod[stockCol] < qty) {
        res.status(409).json({ error: `Insufficient stock for ${prod.name} at ${branchName}` });
        return;
      }
      normalizedItems.push({
        productId: prod.id,
        sku: prod.sku,
        name: prod.name,
        variant: rawItem.variant || JSON.parse(prod.variants_json)[0] || 'Standard',
        quantity: qty,
        unitPriceNgn: prod.price_ngn,
        lineTotalNgn: prod.price_ngn * qty,
      });
    }

    const subtotalNgn = normalizedItems.reduce((s, i) => s + i.lineTotalNgn, 0);
    const totalNgn = subtotalNgn + deliveryFeeNgn;
    let orderCode = `YS-${randomInt(10000, 99999)}`;
    while (queryOne<{ id: number }>('SELECT id FROM orders WHERE order_code = ?', orderCode)) {
      orderCode = `YS-${randomInt(10000, 99999)}`;
    }
    const provider: PaymentProvider = merchant.settlement_provider || 'monnify';
    const virtualAcct = await createVirtualPaymentAccount({
      provider,
      orderCode,
      amountNgn: totalNgn,
      customerName,
      customerPhone,
    });
    const virtualBank = virtualAcct.bank;
    const virtualAcc = virtualAcct.accountNumber;
    const virtualAccName = virtualAcct.accountName;

    let customer = db.prepare('SELECT * FROM customers WHERE phone = ?').get(customerPhone) as
      | { id: number }
      | undefined;
    if (!customer) {
      const cRes = db
        .prepare('INSERT INTO customers (phone, name, channel, total_spent_ngn, orders_count, created_at) VALUES (?, ?, ?, 0, 0, ?)')
        .run(customerPhone, customerName, channel, now);
      customer = { id: Number(cRes.lastInsertRowid) };
    }

    const convRes = db
      .prepare('INSERT INTO conversations (customer_id, channel, status, bot_paused, last_message_at) VALUES (?, ?, ?, 0, ?)')
      .run(customer.id, channel, 'awaiting_payment', now);
    const conversationId = Number(convRes.lastInsertRowid);

    const oRes = db
      .prepare(`
        INSERT INTO orders (
          order_code, merchant_id, customer_id, conversation_id, branch_name, delivery_address,
          delivery_zone, items_json, subtotal_ngn, delivery_fee_ngn, total_ngn, status,
          virtual_bank, virtual_account_number, virtual_account_name, payment_provider, created_at
        ) VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'AWAITING_PAYMENT', ?, ?, ?, ?, ?)
      `)
      .run(
        orderCode,
        customer.id,
        conversationId,
        branchName,
        deliveryAddress,
        deliveryZone,
        JSON.stringify(normalizedItems),
        subtotalNgn,
        deliveryFeeNgn,
        totalNgn,
        virtualBank,
        virtualAcc,
        virtualAccName,
        provider,
        now
      );

    for (const item of normalizedItems) {
      db.prepare('UPDATE products SET reserved_stock = reserved_stock + ? WHERE id = ?').run(
        item.quantity,
        item.productId
      );
    }

    db.prepare(`
      INSERT INTO messages (conversation_id, sender, body, message_type, metadata_json, created_at)
      VALUES (?, 'bot', ?, 'payment_prompt', ?, ?)
    `).run(
      conversationId,
      `Storefront order ${orderCode} created! Transfer ₦${totalNgn.toLocaleString('en-NG')} to ${virtualBank} ${virtualAcc} (${virtualAccName}).`,
      JSON.stringify({ orderCode, totalNgn, virtualBank, virtualAccountNumber: virtualAcc }),
      now
    );

    const order = getOrderWithCustomer(Number(oRes.lastInsertRowid));
    res.status(201).json({ order });
  });

  // 6. Test-Only Webhook Payment Trigger (strictly disabled in production!)
  app.post('/api/orders/:id/simulate-payment', async (req, res) => {
    if (process.env.YOSELL_DB_PATH !== ':memory:' && process.env.NODE_ENV !== 'test') {
      res.status(404).json({ error: 'Not found' });
      return;
    }
    const order = getOrderWithCustomer(req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }

    const mode: 'valid' | 'underpaid' | 'fake_signature' = req.body?.mode || 'valid';
    const provider: PaymentProvider = (req.body?.provider || order.payment_provider || 'monnify') as PaymentProvider;

    const amountNgn =
      mode === 'underpaid' ? Math.max(1000, Math.round(order.total_ngn * 0.4)) : order.total_ngn;

    const payloadObj = {
      eventType: provider === 'paystack' ? 'charge.success' : 'SUCCESSFUL_TRANSACTION',
      orderCode: order.order_code,
      virtualAccountNumber: order.virtual_account_number,
      paymentRef: `${provider === 'paystack' ? 'PSK' : 'MNFY'}_${order.order_code}_${Date.now()}`,
      amountNgn,
    };
    const rawBody = JSON.stringify(payloadObj);
    const signature =
      mode === 'fake_signature'
        ? '000000deadbeef_forged_screenshot_webhook_signature_999999'
        : signWebhookPayload(provider, rawBody);

    const result = await processPaymentWebhook({
      provider,
      rawBody,
      signature,
      parsed: payloadObj,
    });

    res.status(result.statusCode).json({
      ...result,
      order: result.order ? getOrderWithCustomer(result.order.id) : getOrderWithCustomer(order.id),
    });
  });

  // 7. Dispatch rider & confirm delivery PIN
  app.post('/api/orders/:id/dispatch', async (req, res) => {
    const db = getDb();
    const order = getOrderWithCustomer(req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }
    if (order.status !== 'PAID') {
      res.status(400).json({ error: `Cannot dispatch order in status ${order.status}. Payment must be verified first.` });
      return;
    }

    const riderName = req.body?.riderName || 'Tunde Dispatch';
    const riderPhone = req.body?.riderPhone || '+234 805 442 1900';
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE orders SET status = 'DISPATCHED', rider_name = ?, rider_phone = ?, dispatched_at = ?
      WHERE id = ?
    `).run(riderName, riderPhone, now, order.id);

    if (order.conversation_id) {
      db.prepare(`
        INSERT INTO messages (conversation_id, sender, body, message_type, metadata_json, created_at)
        VALUES (?, 'bot', ?, 'order_card', ?, ?)
      `).run(
        order.conversation_id,
        `Rider Dispatched! ${riderName} (${riderPhone}) is on the way from ${order.branch_name}. Give him your Delivery PIN (${order.delivery_pin}) ONLY upon receiving your items.`,
        JSON.stringify({ orderCode: order.order_code, riderName, riderPhone }),
        now
      );
      db.prepare('UPDATE conversations SET last_message_at = ? WHERE id = ?').run(now, order.conversation_id);
    }

    const updated = getOrderWithCustomer(order.id)!;
    await sendWhatsAppDispatchUpdate(updated);
    res.json({ ok: true, order: updated });
  });

  app.post('/api/orders/:id/confirm-delivery', async (req, res) => {
    const db = getDb();
    const order = getOrderWithCustomer(req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }
    if (!['PAID', 'DISPATCHED'].includes(order.status)) {
      res.status(400).json({ error: `Order ${order.order_code} is in status ${order.status}` });
      return;
    }

    const submittedPin = String(req.body?.pin || '').trim();
    if (!order.delivery_pin || submittedPin !== order.delivery_pin) {
      res.status(403).json({
        ok: false,
        error: 'Invalid 4-digit Delivery PIN. Ask the buyer for the exact PIN from their verified YoSell receipt.',
      });
      return;
    }

    const now = new Date().toISOString();
    db.prepare("UPDATE orders SET status = 'DELIVERED', delivered_at = ? WHERE id = ?").run(now, order.id);

    if (order.conversation_id) {
      db.prepare(`
        INSERT INTO messages (conversation_id, sender, body, message_type, metadata_json, created_at)
        VALUES (?, 'system', ?, 'receipt', ?, ?)
      `).run(
        order.conversation_id,
        `Delivery Confirmed! PIN ${submittedPin} verified. Order ${order.order_code} is marked DELIVERED.`,
        JSON.stringify({ orderCode: order.order_code, status: 'DELIVERED' }),
        now
      );
      db.prepare('UPDATE conversations SET status = ?, last_message_at = ? WHERE id = ?').run(
        'resolved',
        now,
        order.conversation_id
      );
    }

    const updated = getOrderWithCustomer(order.id)!;
    await sendWhatsAppDeliveryConfirmed(updated);
    res.json({ ok: true, order: updated });
  });

  // 8. Conversations & 1-Tap Human Takeover
  app.get('/api/conversations', (_req, res) => {
    const db = getDb();
    const conversations = db
      .prepare(`
        SELECT cv.*, c.name as customer_name, c.phone as customer_phone,
          (SELECT body FROM messages m WHERE m.conversation_id = cv.id ORDER BY m.id DESC LIMIT 1) as last_message
        FROM conversations cv
        JOIN customers c ON cv.customer_id = c.id
        ORDER BY cv.last_message_at DESC
      `)
      .all();
    res.json({ conversations });
  });

  app.get('/api/conversations/:id/messages', (req, res) => {
    const db = getDb();
    const conv = db
      .prepare(`
        SELECT cv.*, c.name as customer_name, c.phone as customer_phone
        FROM conversations cv
        JOIN customers c ON cv.customer_id = c.id
        WHERE cv.id = ?
      `)
      .get(Number(req.params.id));
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found' });
      return;
    }
    const messages = db
      .prepare('SELECT * FROM messages WHERE conversation_id = ? ORDER BY id ASC')
      .all(Number(req.params.id));
    const activeOrder = db
      .prepare('SELECT * FROM orders WHERE conversation_id = ? ORDER BY id DESC LIMIT 1')
      .get(Number(req.params.id)) as Order | undefined;
    res.json({ conversation: conv, messages, activeOrder: activeOrder || null });
  });

  app.post('/api/conversations/:id/toggle-bot', (req, res) => {
    const db = getDb();
    const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(Number(req.params.id)) as
      | { id: number; bot_paused: number }
      | undefined;
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found' });
      return;
    }
    const nextPaused = typeof req.body?.paused === 'boolean' ? (req.body.paused ? 1 : 0) : conv.bot_paused ? 0 : 1;
    const now = new Date().toISOString();
    db.prepare('UPDATE conversations SET bot_paused = ?, last_message_at = ? WHERE id = ?').run(
      nextPaused,
      now,
      conv.id
    );
    db.prepare(`
      INSERT INTO messages (conversation_id, sender, body, message_type, metadata_json, created_at)
      VALUES (?, 'system', ?, 'alert', ?, ?)
    `).run(
      conv.id,
      nextPaused
        ? '1-Tap Human Takeover: AI bot paused. Merchant replies go directly to buyer.'
        : 'AI Auto-Order Bot resumed for this thread.',
      JSON.stringify({ botPaused: Boolean(nextPaused) }),
      now
    );
    res.json({ ok: true, bot_paused: nextPaused });
  });

  app.post('/api/conversations/:id/merchant-reply', async (req, res) => {
    const db = getDb();
    const convId = Number(req.params.id);
    const text = String(req.body?.text || '').trim();
    if (!text) {
      res.status(400).json({ error: 'Reply text required' });
      return;
    }
    const conv = queryOne<{ customer_id: number }>('SELECT customer_id FROM conversations WHERE id = ?', convId);
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found' });
      return;
    }
    const cust = queryOne<Customer>('SELECT * FROM customers WHERE id = ?', conv.customer_id);
    const now = new Date().toISOString();
    const r = db
      .prepare("INSERT INTO messages (conversation_id, sender, body, message_type, metadata_json, created_at) VALUES (?, 'merchant', ?, 'text', NULL, ?)")
      .run(convId, text, now);
    db.prepare('UPDATE conversations SET last_message_at = ? WHERE id = ?').run(now, convId);
    if (cust?.phone) {
      await sendWhatsAppReply(cust.phone, text, { kind: 'merchant_takeover' });
    }
    const message = db.prepare('SELECT * FROM messages WHERE id = ?').get(Number(r.lastInsertRowid));
    res.status(201).json({ message });
  });

  // 9. Interactive Buyer Chat Sandbox (multi-tenant scoped to signed-in merchant!)
  app.post('/api/chat/send', async (req, res) => {
    const merchantId = resolveMerchantId(req);
    const { conversationId, buyerName, buyerPhone, channel, text, messageKind, interactiveId } = req.body || {};
    if (!text || !String(text).trim()) {
      res.status(400).json({ error: 'Message text is required' });
      return;
    }
    try {
      const result = await processBuyerChatMessage({
        merchantId,
        conversationId: conversationId ? Number(conversationId) : undefined,
        buyerName,
        buyerPhone,
        channel,
        text: String(text),
        messageKind,
        interactiveId,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // 9b. Confirmly-Style Public "Shop on WhatsApp" Storefront & Checkout API
  app.get('/api/shop/stores', (_req, res) => {
    const stores = queryAll<Merchant & { products_count: number; categories: string }>(`
      SELECT m.*,
        (SELECT COUNT(*) FROM products p WHERE p.merchant_id = m.id AND p.active = 1) AS products_count,
        COALESCE((SELECT GROUP_CONCAT(DISTINCT p.category) FROM products p WHERE p.merchant_id = m.id AND p.active = 1), 'Store') AS categories
      FROM merchants m
      ORDER BY m.id DESC
    `);
    res.json({ stores });
  });

  app.get('/api/shop/stores/:slug', (req, res) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const merchant = queryOne<Merchant>('SELECT * FROM merchants WHERE LOWER(slug) = ?', slug);
    if (!merchant) {
      res.status(404).json({ error: 'Store not found' });
      return;
    }
    const products = queryAll<Product>(
      'SELECT * FROM products WHERE merchant_id = ? AND active = 1 ORDER BY id DESC',
      merchant.id
    );
    const branches = queryAll<Branch>(
      'SELECT * FROM branches WHERE merchant_id = ? AND active = 1 ORDER BY id ASC',
      merchant.id
    );
    res.json({ merchant, products, branches });
  });

  app.post('/api/shop/checkout', rateLimit(25), async (req, res) => {
    const db = getDb();
    const { storeSlug, customerName, customerPhone, items, branchName, deliveryAddress } = req.body || {};
    if (!storeSlug || !Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'storeSlug and at least one cart item are required' });
      return;
    }
    const merchant = queryOne<Merchant>('SELECT * FROM merchants WHERE LOWER(slug) = ?', String(storeSlug).trim().toLowerCase());
    if (!merchant) {
      res.status(404).json({ error: 'Store not found' });
      return;
    }
    const branches = queryAll<Branch>('SELECT * FROM branches WHERE merchant_id = ? AND active = 1 ORDER BY id ASC', merchant.id);
    const products = queryAll<Product>('SELECT * FROM products WHERE merchant_id = ? AND active = 1', merchant.id);

    const chosenBranch =
      branches.find((b) => b.name === branchName) ||
      branches[0] || {
        name: 'Store Pickup',
        city: 'Lagos',
        delivery_fee_ngn: 0,
      };

    const stockCol = getStockColumnForBranch(chosenBranch.name);
    const orderItems: OrderItem[] = [];
    for (const raw of items) {
      const prod = products.find((p) => p.id === Number(raw.productId));
      if (!prod) continue;
      const qty = Math.max(1, Math.min(20, Number(raw.quantity) || 1));
      const available = Math.max(0, prod.stock_lekki + prod.stock_ikeja + prod.stock_abuja - prod.reserved_stock);
      if (available < qty && prod[stockCol] < qty) {
        res.status(409).json({ error: `Insufficient stock for ${prod.name} (${available} available).` });
        return;
      }
      const variant = String(raw.variant || 'Standard').slice(0, 80);
      orderItems.push({
        productId: prod.id,
        sku: prod.sku,
        name: prod.name,
        variant,
        quantity: qty,
        unitPriceNgn: prod.price_ngn,
        lineTotalNgn: prod.price_ngn * qty,
      });
    }
    if (orderItems.length === 0) {
      res.status(400).json({ error: 'No valid products found in cart' });
      return;
    }

    const subtotalNgn = orderItems.reduce((s, it) => s + it.lineTotalNgn, 0);
    const deliveryFeeNgn = chosenBranch.delivery_fee_ngn || 0;
    const totalNgn = subtotalNgn + deliveryFeeNgn;
    const now = new Date().toISOString();
    const cleanPhone = normalizeWhatsAppPhone(String(customerPhone || `+234809${randomInt(1000000, 9999999)}`));
    const cleanName = String(customerName || 'WhatsApp Shopper').trim().slice(0, 80);

    let customer = queryOne<Customer>('SELECT * FROM customers WHERE phone = ?', cleanPhone);
    if (!customer) {
      const cRes = db
        .prepare('INSERT INTO customers (phone, name, channel, total_spent_ngn, orders_count, created_at) VALUES (?, ?, ?, 0, 0, ?)')
        .run(cleanPhone, cleanName, 'whatsapp', now);
      customer = queryOne<Customer>('SELECT * FROM customers WHERE id = ?', Number(cRes.lastInsertRowid))!;
    }

    let conv = queryOne<{ id: number }>(
      "SELECT id FROM conversations WHERE customer_id = ? AND status != 'archived' ORDER BY id DESC LIMIT 1",
      customer.id
    );
    if (!conv) {
      const cvRes = db
        .prepare('INSERT INTO conversations (customer_id, channel, status, bot_paused, last_message_at) VALUES (?, ?, ?, 0, ?)')
        .run(customer.id, 'whatsapp', 'open', now);
      conv = { id: Number(cvRes.lastInsertRowid) };
    }

    let orderCode = `YS-${randomInt(10000, 99999)}`;
    while (queryOne<{ id: number }>('SELECT id FROM orders WHERE order_code = ?', orderCode)) {
      orderCode = `YS-${randomInt(10000, 99999)}`;
    }

    const virtualAcct = await createVirtualPaymentAccount({
      provider: merchant.settlement_provider,
      orderCode,
      amountNgn: totalNgn,
      customerName: customer.name,
      customerPhone: customer.phone,
      merchantSlug: merchant.slug,
    });

    db.exec('BEGIN');
    let orderId: number;
    try {
      const oRes = db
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
          merchant.id,
          customer.id,
          conv.id,
          chosenBranch.name,
          String(deliveryAddress || chosenBranch.city || 'Store Pickup').slice(0, 600),
          chosenBranch.city || chosenBranch.name,
          JSON.stringify(orderItems),
          subtotalNgn,
          deliveryFeeNgn,
          totalNgn,
          virtualAcct.bank,
          virtualAcct.accountNumber,
          virtualAcct.accountName,
          merchant.settlement_provider,
          now
        );
      orderId = Number(oRes.lastInsertRowid);
      for (const item of orderItems) {
        db.prepare('UPDATE products SET reserved_stock = reserved_stock + ? WHERE id = ?').run(item.quantity, item.productId);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const order = queryOne<Order>('SELECT * FROM orders WHERE id = ?', orderId)!;
    const itemLines = orderItems.map((i) => `${i.quantity} × ${i.name} (${i.variant}) — NGN ${i.lineTotalNgn.toLocaleString('en-NG')}`).join('\n');
    const waText = `✅ *Order ${order.order_code} confirmed — ${merchant.name}*\n${itemLines}\nDelivery (${order.branch_name}): NGN ${order.delivery_fee_ngn.toLocaleString('en-NG')}\n💰 *Total due: NGN ${order.total_ngn.toLocaleString('en-NG')}*\n\nTransfer directly to:\n${order.virtual_bank}\n*${order.virtual_account_number}*\n${order.virtual_account_name}\n\n_We verify every payment automatically — no screenshots needed. Your QR receipt & Delivery PIN land here the moment it's confirmed._`;

    db.prepare('INSERT INTO messages (conversation_id, sender, body, message_type, metadata_json, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      conv.id,
      'bot',
      waText,
      'payment_prompt',
      JSON.stringify({ orderCode: order.order_code, totalNgn: order.total_ngn }),
      now
    );

    if (customerPhone) {
      await sendWhatsAppReply(customer.phone, waText, { kind: 'shop_checkout' }).catch(() => {});
    }

    res.status(201).json({ order, merchant, items: orderItems });
  });

  // 10. Public Cryptographic Receipts & Verification
  app.get('/api/receipts/:code', (req, res) => {
    const db = getDb();
    const order = getOrderWithCustomer(req.params.code);
    if (!order) {
      res.status(404).json({ error: 'Receipt not found' });
      return;
    }
    const merchant = queryOne<Merchant>('SELECT * FROM merchants WHERE id = ?', order.merchant_id)!;
    const verification = verifyReceiptSignature(order);
    res.json({ order, merchant, verification });
  });

  app.get('/api/receipts/:code/verify', (req, res) => {
    const order = getOrderWithCustomer(req.params.code);
    if (!order) {
      res.status(404).json({ error: 'Receipt not found' });
      return;
    }
    const tamperAmount = req.query.tamperAmount ? Number(req.query.tamperAmount) : undefined;
    const verification = verifyReceiptSignature(order, tamperAmount);
    res.json({ orderCode: order.order_code, totalNgn: order.total_ngn, checkedAmountNgn: tamperAmount ?? order.total_ngn, ...verification });
  });

  // 11. Real Production Webhooks (Paystack, Monnify, WhatsApp Cloud API)
  app.get('/api/webhooks/logs', (_req, res) => {
    const db = getDb();
    const events = db.prepare('SELECT * FROM webhook_events ORDER BY id DESC LIMIT 40').all();
    res.json({ events });
  });

  app.post('/api/webhooks/paystack', async (req, res) => {
    const rawBody = req.rawBody || JSON.stringify(req.body || {});
    const signature = String(req.headers['x-paystack-signature'] || '');
    const data = req.body?.data || req.body || {};
    const amountKobo = Number(data.amount || 0);
    const amountNgn = amountKobo > 0 ? Math.round(amountKobo / 100) : Number(req.body?.amountNgn || 0);
    const result = await processPaymentWebhook({
      provider: 'paystack',
      rawBody,
      signature,
      parsed: {
        eventType: req.body?.event || 'charge.success',
        orderCode: data.metadata?.orderCode || req.body?.orderCode,
        virtualAccountNumber: data.authorization?.receiver_bank_account_number || req.body?.virtualAccountNumber,
        paymentRef: data.reference || req.body?.paymentRef,
        amountNgn,
      },
    });
    res.status(result.statusCode).json(result);
  });

  app.post('/api/webhooks/monnify', async (req, res) => {
    const rawBody = req.rawBody || JSON.stringify(req.body || {});
    const signature = String(req.headers['monnify-signature'] || '');
    const eventData = req.body?.eventData || req.body || {};
    const result = await processPaymentWebhook({
      provider: 'monnify',
      rawBody,
      signature,
      parsed: {
        eventType: req.body?.eventType || 'SUCCESSFUL_TRANSACTION',
        orderCode: eventData.product?.reference || req.body?.orderCode,
        virtualAccountNumber: eventData.destinationAccountInformation?.accountNumber || req.body?.virtualAccountNumber,
        paymentRef: eventData.transactionReference || req.body?.paymentRef,
        amountNgn: Number(eventData.amountPaid || req.body?.amountNgn || 0),
      },
    });
    res.status(result.statusCode).json(result);
  });

  app.get('/api/webhooks/whatsapp', (req, res) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    const expected = process.env.WHATSAPP_VERIFY_TOKEN || 'yosell_whatsapp_verify_2026';
    if (mode === 'subscribe' && token === expected) {
      res.status(200).send(String(challenge || ''));
      return;
    }
    res.status(403).json({ error: 'Webhook verification failed' });
  });

  app.post('/api/webhooks/whatsapp', async (req, res) => {
    const rawBody = req.rawBody || JSON.stringify(req.body || {});
    const sigCheck = verifyWhatsAppWebhookSignature(
      rawBody,
      req.headers['x-hub-signature-256'] as string | undefined
    );
    if (!sigCheck.valid) {
      res.status(401).json({ ok: false, error: sigCheck.reason });
      return;
    }

    const entry = req.body?.entry?.[0]?.changes?.[0]?.value;
    const msg = entry?.messages?.[0];
    if (!msg && !req.body?.text) {
      res.status(200).json({ ok: true, ignored: true });
      return;
    }

    const phone = msg?.from || req.body?.from || '+234 800 000 0000';
    const name = entry?.contacts?.[0]?.profile?.name || req.body?.name || 'WhatsApp Buyer';

    let messageKind: 'text' | 'interactive_button' | 'interactive_list' | 'image' = 'text';
    let interactiveId: string | undefined;
    let bodyText = msg?.text?.body || req.body?.text || '';

    if (msg?.type === 'interactive') {
      if (msg.interactive?.button_reply) {
        messageKind = 'interactive_button';
        interactiveId = msg.interactive.button_reply.id;
        bodyText = msg.interactive.button_reply.title || interactiveId || '';
      } else if (msg.interactive?.list_reply) {
        messageKind = 'interactive_list';
        interactiveId = msg.interactive.list_reply.id;
        bodyText = msg.interactive.list_reply.title || interactiveId || '';
      }
    } else if (msg?.type === 'image') {
      messageKind = 'image';
      bodyText = msg.image?.caption || '[Image Attachment: Payment Alert Screenshot]';
    }

    if (!bodyText) {
      res.status(200).json({ ok: true, ignored: true });
      return;
    }

    if (msg?.id) {
      void markWhatsAppMessageRead(msg.id);
    }

    const result = await processBuyerChatMessage({
      buyerPhone: phone,
      buyerName: name,
      channel: 'whatsapp',
      text: bodyText,
      messageKind,
      interactiveId,
    });
    res.status(200).json({ ok: true, signatureMode: sigCheck.mode, result });
  });

  // Twilio WhatsApp Sandbox Webhook (application/x-www-form-urlencoded -> TwiML XML)
  app.post('/api/webhooks/twilio-whatsapp', async (req, res) => {
    const from = String(req.body?.From || '+2348000000000');
    const name = String(req.body?.ProfileName || 'WhatsApp Buyer');
    const numMedia = Number.parseInt(String(req.body?.NumMedia || '0'), 10);
    const rawBodyText = String(req.body?.Body || '').trim();
    const isMedia = Number.isFinite(numMedia) && numMedia > 0;
    const text = isMedia
      ? rawBodyText || '[Image Attachment: Payment Alert Screenshot]'
      : rawBodyText || 'Show me what you sell';

    const result = await processBuyerChatMessage({
      buyerPhone: from,
      buyerName: name,
      channel: 'whatsapp',
      text,
      messageKind: isMedia ? 'image' : 'text',
    });

    const botReplies = result.messagesAdded.filter((m) => m.sender !== 'buyer');
    const replyText =
      botReplies.map((m) => m.body).join('\n\n') ||
      'Welcome to YoSell on WhatsApp! Reply "Menu" to browse available items.';

    res.status(200).type('text/xml').send(buildTwimlXml(replyText));
  });

  app.post('/api/whatsapp/test-send', async (req, res) => {
    const toPhone = String(req.body?.toPhone || '').trim();
    const message =
      String(req.body?.message || '').trim() ||
      'YoSell Live Ping: Your WhatsApp commerce & HMAC-verified payment system is online!';
    if (!toPhone) {
      res.status(400).json({ error: 'toPhone is required' });
      return;
    }
    const outbox = await sendWhatsAppReply(toPhone, message, {
      kind: 'test_ping',
      buttons: [{ id: 'MENU', title: 'Browse Catalog' }],
    });
    res.status(200).json({ ok: true, outbox });
  });

  app.get('/api/whatsapp/live/status', (req, res) => {
    const merchantId = resolveMerchantId(req);
    res.json(getLiveWhatsAppState(merchantId));
  });

  app.post('/api/whatsapp/live/connect', requireProdAuth, async (req, res) => {
    try {
      const merchantId = resolveMerchantId(req);
      const pairingPhone = req.body?.pairingPhone ? String(req.body.pairingPhone) : undefined;
      const status = await connectLiveWhatsApp({ pairingPhone, merchantId });
      res.json(status);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message, ...getLiveWhatsAppState(resolveMerchantId(req)) });
    }
  });

  app.post('/api/whatsapp/live/disconnect', requireProdAuth, async (req, res) => {
    const merchantId = resolveMerchantId(req);
    const status = await disconnectLiveWhatsApp(true, merchantId);
    res.json(status);
  });

  app.get('/api/integrations/status', (_req, res) => {
    res.json({
      ...getIntegrationStatus(),
      supabase: getSupabaseStatus(),
    });
  });

  app.get('/api/whatsapp/outbox', (_req, res) => {
    const db = getDb();
    const outbox = db.prepare('SELECT * FROM whatsapp_outbox ORDER BY id DESC LIMIT 30').all();
    res.json({ outbox });
  });

  // 12. Merchant Settings (multi-tenant scoped)
  app.get('/api/settings', (req, res) => {
    const db = getDb();
    const merchantId = resolveMerchantId(req);
    const merchant = db.prepare('SELECT * FROM merchants WHERE id = ?').get(merchantId);
    const branches = db.prepare('SELECT * FROM branches WHERE merchant_id = ? ORDER BY id ASC').all(merchantId);
    res.json({ merchant, branches });
  });

  app.patch('/api/settings', requireProdAuth, (req, res) => {
    const db = getDb();
    const merchantId = resolveMerchantId(req);
    const current = queryOne<Merchant>('SELECT * FROM merchants WHERE id = ?', merchantId)!;
    const {
      name = current.name,
      tagline = current.tagline,
      bank_name = current.bank_name,
      account_number = current.account_number,
      account_name = current.account_name,
      settlement_provider = current.settlement_provider,
      branches,
    } = req.body || {};

    db.prepare(`
      UPDATE merchants
      SET name = ?, tagline = ?, bank_name = ?, account_number = ?, account_name = ?, settlement_provider = ?
      WHERE id = ?
    `).run(name, tagline, bank_name, account_number, account_name, settlement_provider, merchantId);

    if (Array.isArray(branches)) {
      for (const b of branches) {
        if (b.id && typeof b.delivery_fee_ngn === 'number') {
          db.prepare('UPDATE branches SET delivery_fee_ngn = ? WHERE id = ? AND merchant_id = ?').run(
            Math.max(0, Number(b.delivery_fee_ngn)),
            Number(b.id),
            merchantId
          );
        }
      }
    }

    const updatedMerchant = db.prepare('SELECT * FROM merchants WHERE id = ?').get(merchantId);
    const updatedBranches = db.prepare('SELECT * FROM branches WHERE merchant_id = ? ORDER BY id ASC').all(merchantId);
    res.json({ merchant: updatedMerchant, branches: updatedBranches });
  });

  // Production static serving + SPA fallback
  const distDir = path.join(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}
