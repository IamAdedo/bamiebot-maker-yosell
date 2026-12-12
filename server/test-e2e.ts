import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';

process.env.YOSELL_DB_PATH = ':memory:';

const { resetDbForTests, getDb } = await import('./db.ts');
const { createApp } = await import('./app.ts');
const { signWebhookPayload } = await import('./payments.ts');

resetDbForTests();
const app = createApp();
const server = app.listen(0);
const port = (server.address() as AddressInfo).port;
const baseUrl = `http://127.0.0.1:${port}`;

async function jsonReq<T>(path: string, init?: RequestInit): Promise<{ status: number; data: T }> {
  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
  });
  const data = (await res.json()) as T;
  return { status: res.status, data };
}

try {
  // 1. Health check
  const health = await jsonReq<{ ok: boolean; orders: number }>('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);
  assert.ok(health.data.orders >= 5, 'Expected seeded historical orders');
  console.log('✓ 1. Health & seed verified');

  // 2. Dashboard KPIs
  const dash = await jsonReq<{ kpis: { verifiedRevenueNgn: number; fakeAlertsBlocked: number } }>('/api/dashboard');
  assert.equal(dash.status, 200);
  assert.ok(dash.data.kpis.verifiedRevenueNgn > 0);
  assert.ok(dash.data.kpis.fakeAlertsBlocked >= 1);
  console.log('✓ 2. Dashboard KPIs verified');

  // Record initial Lekki joggers stock
  const db = getDb();
  const joggerBefore = db.prepare("SELECT * FROM products WHERE sku = 'ZURI-JG-02'").get() as {
    id: number;
    stock_lekki: number;
    reserved_stock: number;
  };

  // 3. Pidgin chat order creation + stock reservation
  const chatOrder = await jsonReq<{
    conversationId: number;
    activeOrder: { id: number; order_code: string; total_ngn: number; status: string };
  }>('/api/chat/send', {
    method: 'POST',
    body: JSON.stringify({
      buyerName: 'Efe Ojo',
      channel: 'whatsapp',
      text: 'Abeg I want 2 black joggers XL to Lekki Phase 1',
    }),
  });
  assert.equal(chatOrder.status, 200);
  assert.ok(chatOrder.data.activeOrder);
  assert.equal(chatOrder.data.activeOrder.status, 'AWAITING_PAYMENT');
  assert.equal(chatOrder.data.activeOrder.total_ngn, 73500); // 2 * 35,000 + 3,500 Lekki delivery

  const joggerReserved = db.prepare("SELECT reserved_stock FROM products WHERE sku = 'ZURI-JG-02'").get() as {
    reserved_stock: number;
  };
  assert.equal(joggerReserved.reserved_stock, joggerBefore.reserved_stock + 2);
  console.log('✓ 3. Pidgin chat order + stock reservation verified');

  // 4. Buyer fake-alert claim in chat must NOT confirm order
  const claimRes = await jsonReq<{ messagesAdded: Array<{ body: string; message_type: string }> }>('/api/chat/send', {
    method: 'POST',
    body: JSON.stringify({
      conversationId: chatOrder.data.conversationId,
      text: 'I don pay via OPay oh, see my alert!',
    }),
  });
  assert.equal(claimRes.status, 200);
  assert.ok(claimRes.data.messagesAdded.some((m) => m.message_type === 'alert' && m.body.includes('NOT received')));
  console.log('✓ 4. Chat fake-alert defense verified');

  // 5. Forged HMAC-SHA512 webhook rejected (401)
  const forged = await jsonReq<{ ok: boolean; verificationStatus: string }>(
    `/api/orders/${chatOrder.data.activeOrder.id}/simulate-payment`,
    { method: 'POST', body: JSON.stringify({ mode: 'fake_signature' }) }
  );
  assert.equal(forged.status, 401);
  assert.equal(forged.data.verificationStatus, 'BLOCKED_INVALID_SIGNATURE');
  console.log('✓ 5. Forged webhook signature rejected (401)');

  // 6. Underpayment webhook rejected (422)
  const underpay = await jsonReq<{ ok: boolean; verificationStatus: string }>(
    `/api/orders/${chatOrder.data.activeOrder.id}/simulate-payment`,
    { method: 'POST', body: JSON.stringify({ mode: 'underpaid' }) }
  );
  assert.equal(underpay.status, 422);
  assert.equal(underpay.data.verificationStatus, 'BLOCKED_UNDERPAYMENT');
  console.log('✓ 6. Underpayment trap rejected (422)');

  // 7. Real Paystack HMAC-SHA512 webhook endpoint settles order + deducts Lekki stock + mints PIN & receipt hash
  const paystackPayload = JSON.stringify({
    event: 'charge.success',
    data: {
      reference: `PSK_E2E_${Date.now()}`,
      amount: 73500 * 100, // kobo
      metadata: { orderCode: chatOrder.data.activeOrder.order_code },
    },
  });
  const paystackSig = signWebhookPayload('paystack', paystackPayload);
  const settledRes = await fetch(`${baseUrl}/api/webhooks/paystack`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-paystack-signature': paystackSig,
    },
    body: paystackPayload,
  });
  const settled = (await settledRes.json()) as {
    ok: boolean;
    verificationStatus: string;
    order: { status: string; receipt_hash: string; delivery_pin: string };
  };
  assert.equal(settledRes.status, 200);
  assert.equal(settled.ok, true);
  assert.equal(settled.verificationStatus, 'VERIFIED_SETTLED');
  assert.equal(settled.order.status, 'PAID');
  assert.ok(settled.order.receipt_hash.length === 64);
  assert.match(settled.order.delivery_pin, /^\d{4}$/);

  const joggerAfter = db.prepare("SELECT stock_lekki, reserved_stock FROM products WHERE sku = 'ZURI-JG-02'").get() as {
    stock_lekki: number;
    reserved_stock: number;
  };
  assert.equal(joggerAfter.stock_lekki, joggerBefore.stock_lekki - 2);
  assert.equal(joggerAfter.reserved_stock, joggerBefore.reserved_stock);
  console.log('✓ 7. Paystack HMAC-SHA512 settlement & atomic stock deduction verified');

  // 8. Receipt HMAC verification + anti-tamper check
  const goodReceipt = await jsonReq<{ valid: boolean }>(`/api/receipts/${chatOrder.data.activeOrder.order_code}/verify`);
  assert.equal(goodReceipt.data.valid, true);
  const tamperedReceipt = await jsonReq<{ valid: boolean }>(
    `/api/receipts/${chatOrder.data.activeOrder.order_code}/verify?tamperAmount=123500`
  );
  assert.equal(tamperedReceipt.data.valid, false);
  console.log('✓ 8. Cryptographic receipt verification & tamper detection verified');

  // 9. Rider dispatch + invalid PIN rejected + valid PIN delivery confirmed
  const dispatch = await jsonReq<{ ok: boolean; order: { status: string } }>(
    `/api/orders/${chatOrder.data.activeOrder.id}/dispatch`,
    { method: 'POST', body: JSON.stringify({ riderName: 'Ibrahim Express', riderPhone: '+234 805 000 1111' }) }
  );
  assert.equal(dispatch.status, 200);
  assert.equal(dispatch.data.order.status, 'DISPATCHED');

  const badPin = await jsonReq<{ ok: boolean }>(
    `/api/orders/${chatOrder.data.activeOrder.id}/confirm-delivery`,
    { method: 'POST', body: JSON.stringify({ pin: '0000' === settled.order.delivery_pin ? '1111' : '0000' }) }
  );
  assert.equal(badPin.status, 403);

  const goodPin = await jsonReq<{ ok: boolean; order: { status: string } }>(
    `/api/orders/${chatOrder.data.activeOrder.id}/confirm-delivery`,
    { method: 'POST', body: JSON.stringify({ pin: settled.order.delivery_pin }) }
  );
  assert.equal(goodPin.status, 200);
  assert.equal(goodPin.data.order.status, 'DELIVERED');
  console.log('✓ 9. Rider dispatch & 4-digit Delivery PIN enforcement verified');

  // 10. 1-Tap Human Takeover
  const toggle = await jsonReq<{ ok: boolean; bot_paused: number }>(
    `/api/conversations/${chatOrder.data.conversationId}/toggle-bot`,
    { method: 'POST', body: JSON.stringify({ paused: true }) }
  );
  assert.equal(toggle.status, 200);
  assert.equal(toggle.data.bot_paused, 1);
  console.log('✓ 10. 1-Tap Human Takeover verified');

  // 11. Twilio WhatsApp Sandbox form-urlencoded webhook (Pidgin order -> TwiML + Screenshot Shield)
  const twilioOrderRes = await fetch(`${baseUrl}/api/webhooks/twilio-whatsapp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      From: 'whatsapp:+2348091234567',
      ProfileName: 'Ngozi Twilio',
      Body: 'Abeg I want 1 hoodie XL to Lekki',
      NumMedia: '0',
    }).toString(),
  });
  const twimlOrder = await twilioOrderRes.text();
  assert.equal(twilioOrderRes.status, 200);
  assert.ok(twilioOrderRes.headers.get('content-type')?.includes('xml'));
  assert.ok(twimlOrder.includes('Order YS-') && twimlOrder.includes('Moniepoint MFB'));

  const twilioMediaRes = await fetch(`${baseUrl}/api/webhooks/twilio-whatsapp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      From: 'whatsapp:+2348091234567',
      ProfileName: 'Ngozi Twilio',
      Body: '',
      NumMedia: '1',
      MediaUrl0: 'https://example.com/fake-opay.jpg',
    }).toString(),
  });
  const twimlMedia = await twilioMediaRes.text();
  assert.equal(twilioMediaRes.status, 200);
  assert.ok(twimlMedia.includes('Screenshot Shield'));
  console.log('✓ 11. Twilio WhatsApp Sandbox TwiML order & Screenshot Shield verified');

  // 12. 1-click WhatsApp test-send endpoint
  const ping = await jsonReq<{ ok: boolean; outbox: { to_phone: string; delivery_mode: string } }>(
    '/api/whatsapp/test-send',
    { method: 'POST', body: JSON.stringify({ toPhone: '08095550142' }) }
  );
  assert.equal(ping.status, 200);
  assert.equal(ping.data.ok, true);
  assert.equal(ping.data.outbox.to_phone, '2348095550142');
  console.log('✓ 12. WhatsApp test-send ping & phone normalization verified');

  // 13. Live WhatsApp Multi-Device status endpoint
  const liveSt = await jsonReq<{ status: string; inboundCount: number; outboundCount: number }>(
    '/api/whatsapp/live/status'
  );
  assert.equal(liveSt.status, 200);
  assert.equal(liveSt.data.status, 'disconnected');
  console.log('✓ 13. Live WhatsApp Multi-Device status endpoint verified');

  // 14. Merchant Signup -> Onboarding -> Public Stores Directory listing
  const signupRes = await jsonReq<{
    token: string;
    user: { id: number; email: string; role: string; merchant_id: number };
    merchant: { id: number; slug: string; plan: string; onboarding_completed: number };
  }>('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({
      email: 'adaeze@vibekicks.ng',
      password: 'Password123!',
      fullName: 'Adaeze Okonkwo',
      businessName: 'Vibe Kicks Lagos',
      whatsappNumber: '+2348095550199',
      category: 'Fashion & Apparel',
      city: 'Lagos',
      plan: 'growth',
    }),
  });
  assert.equal(signupRes.status, 201);
  assert.ok(signupRes.data.token);
  assert.equal(signupRes.data.merchant.slug, 'vibe-kicks-lagos');
  const merchantToken = signupRes.data.token;
  const newMerchantId = signupRes.data.merchant.id;

  const onboardRes = await jsonReq<{ ok: boolean; merchant: { onboarding_completed: number }; products: unknown[] }>(
    '/api/onboarding/complete',
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${merchantToken}` },
      body: JSON.stringify({
        name: 'Vibe Kicks Lagos',
        slug: 'vibe-kicks-lagos',
        tagline: 'Verified Lagos sneaker drops',
        category: 'Fashion & Apparel',
        city: 'Lagos',
        bank_name: 'GTBank',
        account_number: '0123456789',
        account_name: 'VIBE KICKS LAGOS LTD',
        plan: 'growth',
        branches: [{ name: 'Lekki Drop Hub', city: 'Lagos', address: 'Lekki Phase 1', delivery_fee_ngn: 3000 }],
        products: [{ name: 'Air Vibe Retro 4', category: 'Footwear', price_ngn: 85000, stock: 12 }],
      }),
    }
  );
  assert.equal(onboardRes.status, 200);
  assert.equal(onboardRes.data.merchant.onboarding_completed, 1);
  assert.equal(onboardRes.data.products.length, 1);

  const storesRes = await jsonReq<{ stores: Array<{ slug: string; productCount: number }> }>(
    '/api/stores?q=vibe'
  );
  assert.equal(storesRes.status, 200);
  assert.ok(storesRes.data.stores.some((s) => s.slug === 'vibe-kicks-lagos' && s.productCount === 1));
  console.log('✓ 14. Merchant signup -> 5-step onboarding -> public /api/stores directory verified');

  // 15. Role-Based Access Control: Merchant blocked (403) from /api/admin/overview; Founder Super-Admin allowed (200)
  const forbiddenAdmin = await jsonReq<{ error: string }>('/api/admin/overview', {
    headers: { Authorization: `Bearer ${merchantToken}` },
  });
  assert.equal(forbiddenAdmin.status, 403);

  const adminLogin = await jsonReq<{ token: string; user: { role: string } }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'bamiebot@gmail.com', password: 'Yosell22#2027' }),
  });
  assert.equal(adminLogin.status, 200);
  assert.equal(adminLogin.data.user.role, 'super_admin');
  const adminToken = adminLogin.data.token;

  const adminOverview = await jsonReq<{
    kpis: { totalGmvNgn: number; platformFeeRevenueNgn: number; monthlySaasMrrNgn: number; totalMerchants: number };
    merchants: Array<{ id: number; slug: string }>;
    feeLedger: Array<{ platform_fee_ngn: number }>;
  }>('/api/admin/overview', {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(adminOverview.status, 200);
  assert.ok(adminOverview.data.kpis.totalGmvNgn > 0);
  assert.ok(adminOverview.data.kpis.platformFeeRevenueNgn > 0);
  assert.ok(adminOverview.data.kpis.monthlySaasMrrNgn > 0);
  assert.ok(adminOverview.data.kpis.totalMerchants >= 5);
  console.log('✓ 15. RBAC enforced (403 for merchant) & Founder Super-Admin KPIs/Fee Ledger verified');

  // 16. Founder Super-Admin merchant governance (verify + plan switch + suspend)
  const patchMerch = await jsonReq<{ ok: boolean; merchant: { verified: number; plan: string } }>(
    `/api/admin/merchants/${newMerchantId}`,
    {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ verified: true, plan: 'scale' }),
    }
  );
  assert.equal(patchMerch.status, 200);
  assert.equal(patchMerch.data.merchant.verified, 1);
  assert.equal(patchMerch.data.merchant.plan, 'scale');
  console.log('✓ 16. Founder Super-Admin merchant verification & plan override verified');

  console.log('\nALL 16 E2E VERIFICATION CHECKS PASSED!');
} finally {
  server.close();
}
