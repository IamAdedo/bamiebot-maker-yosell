import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import type { AddressInfo } from 'node:net';

process.env.YOSELL_DB_PATH = ':memory:';
process.env.WHATSAPP_APP_SECRET = 'yosell_meta_stress_secret_2026';

const { resetDbForTests, getDb } = await import('./db.ts');
const { createApp } = await import('./app.ts');
const { signWebhookPayload, getStockColumnForBranch } = await import('./payments.ts');

resetDbForTests();
const app = createApp();
const server = app.listen(0);
const port = (server.address() as AddressInfo).port;
const baseUrl = `http://127.0.0.1:${port}`;

function signMeta(rawBody: string): string {
  return 'sha256=' + createHmac('sha256', process.env.WHATSAPP_APP_SECRET!).update(rawBody).digest('hex');
}

async function postMetaWebhook(payloadObj: unknown, forged = false) {
  const rawBody = JSON.stringify(payloadObj);
  const res = await fetch(`${baseUrl}/api/webhooks/whatsapp`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-hub-signature-256': forged ? 'sha256=deadbeefforged' : signMeta(rawBody),
    },
    body: rawBody,
  });
  const data = await res.json();
  return { status: res.status, data };
}

async function jsonReq<T>(path: string, init?: RequestInit): Promise<{ status: number; data: T }> {
  const res = await fetch(`${baseUrl}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  });
  const data = (await res.json()) as T;
  return { status: res.status, data };
}

try {
  console.log('Running YoSell 20x Full-Lifecycle WhatsApp Cloud API Stress Test...');

  // First confirm forged Meta webhook signature is strictly rejected (401)
  const forgedWa = await postMetaWebhook({ text: 'hello' }, true);
  assert.equal(forgedWa.status, 401, 'Forged Meta X-Hub-Signature-256 must return 401');

  const db = getDb();
  // Top up branch stocks enough for 20 stress iterations without artificial exhaustion
  db.prepare('UPDATE products SET stock_lekki = 100, stock_ikeja = 100, stock_abuja = 100').run();

  const initialStocks = db
    .prepare('SELECT id, sku, stock_lekki, stock_ikeja, stock_abuja, reserved_stock FROM products')
    .all() as Array<{
    id: number;
    sku: string;
    stock_lekki: number;
    stock_ikeja: number;
    stock_abuja: number;
    reserved_stock: number;
  }>;

  const soldTracker = new Map<string, number>(); // `${sku}:${stockCol}` -> qty

  const scenarios = [
    { text: 'Abeg I want 1 hoodie XL to Lekki', sku: 'ZURI-HD-01', qty: 1, provider: 'monnify' as const },
    { text: 'send 2 black joggers L to Ikeja', sku: 'ZURI-JG-02', qty: 2, provider: 'paystack' as const },
    { text: '1 ANC earbuds to Wuse II Abuja', sku: 'ZURI-EB-04', qty: 1, provider: 'monnify' as const },
    { text: '2 classic tee white M to Surulere', sku: 'ZURI-TE-03', qty: 2, provider: 'paystack' as const },
    { text: '1 powerbank to Victoria Island', sku: 'ZURI-PB-05', qty: 1, provider: 'monnify' as const },
  ];

  const ITERATIONS = 20;
  for (let i = 1; i <= ITERATIONS; i++) {
    const sc = scenarios[(i - 1) % scenarios.length];
    const phone = `234809000${String(1000 + i)}`;

    // Step 1: Signed WhatsApp message asking for catalog menu
    const menuHook = await postMetaWebhook({
      entry: [
        {
          changes: [
            {
              value: {
                contacts: [{ profile: { name: `Stress Buyer ${i}` } }],
                messages: [{ from: phone, type: 'text', text: { body: 'Show me what you sell' } }],
              },
            },
          ],
        },
      ],
    });
    assert.equal(menuHook.status, 200);
    assert.equal(menuHook.data.signatureMode, 'enforced');

    // Step 2: Signed WhatsApp Pidgin order OR 2-tap interactive flow on every 4th iteration
    let orderResult: { id: number; order_code: string; branch_name: string; total_ngn: number; status: string };
    let expectedSku = sc.sku;
    let expectedQty = sc.qty;

    if (i % 4 === 0) {
      await postMetaWebhook({
        entry: [
          {
            changes: [
              {
                value: {
                  contacts: [{ profile: { name: `Stress Buyer ${i}` } }],
                  messages: [
                    {
                      from: phone,
                      type: 'interactive',
                      interactive: { list_reply: { id: 'SKU:ZURI-CP-06', title: 'Vintage Island Dad Cap' } },
                    },
                  ],
                },
              },
            ],
          },
        ],
      });
      const branchHook = await postMetaWebhook({
        entry: [
          {
            changes: [
              {
                value: {
                  contacts: [{ profile: { name: `Stress Buyer ${i}` } }],
                  messages: [
                    {
                      from: phone,
                      type: 'interactive',
                      interactive: { button_reply: { id: 'BRANCH:Lekki Phase 1', title: 'Lekki (₦3.5k)' } },
                    },
                  ],
                },
              },
            ],
          },
        ],
      });
      assert.equal(branchHook.status, 200);
      orderResult = branchHook.data.result.activeOrder;
      expectedSku = 'ZURI-CP-06';
      expectedQty = 1;
    } else {
      const textHook = await postMetaWebhook({
        entry: [
          {
            changes: [
              {
                value: {
                  contacts: [{ profile: { name: `Stress Buyer ${i}` } }],
                  messages: [{ from: phone, type: 'text', text: { body: sc.text } }],
                },
              },
            ],
          },
        ],
      });
      assert.equal(textHook.status, 200);
      orderResult = textHook.data.result.activeOrder;
    }

    assert.ok(orderResult?.order_code, `Iteration ${i}: order should be created`);
    assert.equal(orderResult.status, 'AWAITING_PAYMENT');

    // Step 3: Signed WhatsApp fake screenshot image -> blocked by Screenshot Shield
    const imgHook = await postMetaWebhook({
      entry: [
        {
          changes: [
            {
              value: {
                contacts: [{ profile: { name: `Stress Buyer ${i}` } }],
                messages: [{ from: phone, type: 'image', image: { caption: 'OPay alert' } }],
              },
            },
          ],
        },
      ],
    });
    assert.equal(imgHook.status, 200);
    assert.ok(
      imgHook.data.result.messagesAdded.some((m: { message_type: string }) => m.message_type === 'alert')
    );

    // Step 4: Forged payment signature -> 401
    const forgedPay = await jsonReq<{ verificationStatus: string }>(
      `/api/orders/${orderResult.id}/simulate-payment`,
      { method: 'POST', body: JSON.stringify({ mode: 'fake_signature', provider: sc.provider }) }
    );
    assert.equal(forgedPay.status, 401);
    assert.equal(forgedPay.data.verificationStatus, 'BLOCKED_INVALID_SIGNATURE');

    // Step 5: Underpayment -> 422
    const underPay = await jsonReq<{ verificationStatus: string }>(
      `/api/orders/${orderResult.id}/simulate-payment`,
      { method: 'POST', body: JSON.stringify({ mode: 'underpaid', provider: sc.provider }) }
    );
    assert.equal(underPay.status, 422);
    assert.equal(underPay.data.verificationStatus, 'BLOCKED_UNDERPAYMENT');

    // Step 6: Valid settlement via real Paystack/Monnify HMAC-SHA512 webhook
    const payPayloadObj =
      sc.provider === 'paystack'
        ? {
            event: 'charge.success',
            data: {
              reference: `PSK_STRESS_${i}_${Date.now()}`,
              amount: orderResult.total_ngn * 100,
              metadata: { orderCode: orderResult.order_code },
            },
          }
        : {
            eventType: 'SUCCESSFUL_TRANSACTION',
            eventData: {
              transactionReference: `MNFY_STRESS_${i}_${Date.now()}`,
              amountPaid: orderResult.total_ngn,
              product: { reference: orderResult.order_code },
            },
          };
    const payRaw = JSON.stringify(payPayloadObj);
    const paySig = signWebhookPayload(sc.provider, payRaw);
    const payRes = await fetch(`${baseUrl}/api/webhooks/${sc.provider}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(sc.provider === 'paystack' ? { 'x-paystack-signature': paySig } : { 'monnify-signature': paySig }),
      },
      body: payRaw,
    });
    const settled = (await payRes.json()) as {
      ok: boolean;
      order: { status: string; delivery_pin: string; receipt_hash: string };
    };
    assert.equal(payRes.status, 200);
    assert.equal(settled.ok, true);
    assert.equal(settled.order.status, 'PAID');
    assert.match(settled.order.delivery_pin, /^\d{4}$/);

    const col = getStockColumnForBranch(orderResult.branch_name);
    soldTracker.set(`${expectedSku}:${col}`, (soldTracker.get(`${expectedSku}:${col}`) || 0) + expectedQty);

    // Step 7: Receipt HMAC valid & tampered check
    const rOk = await jsonReq<{ valid: boolean }>(`/api/receipts/${orderResult.order_code}/verify`);
    assert.equal(rOk.data.valid, true);
    const rTamper = await jsonReq<{ valid: boolean }>(
      `/api/receipts/${orderResult.order_code}/verify?tamperAmount=${orderResult.total_ngn + 1000}`
    );
    assert.equal(rTamper.data.valid, false);

    // Step 8: Dispatch -> wrong PIN (403) -> right PIN (200 DELIVERED)
    const disp = await jsonReq<{ ok: boolean }>(`/api/orders/${orderResult.id}/dispatch`, {
      method: 'POST',
      body: JSON.stringify({ riderName: `Rider ${i}`, riderPhone: '+2348050000001' }),
    });
    assert.equal(disp.status, 200);

    const wrongPin = settled.order.delivery_pin === '9999' ? '1111' : '9999';
    const badPinRes = await jsonReq<{ ok: boolean }>(`/api/orders/${orderResult.id}/confirm-delivery`, {
      method: 'POST',
      body: JSON.stringify({ pin: wrongPin }),
    });
    assert.equal(badPinRes.status, 403);

    const goodPinRes = await jsonReq<{ ok: boolean; order: { status: string } }>(
      `/api/orders/${orderResult.id}/confirm-delivery`,
      { method: 'POST', body: JSON.stringify({ pin: settled.order.delivery_pin }) }
    );
    assert.equal(goodPinRes.status, 200);
    assert.equal(goodPinRes.data.order.status, 'DELIVERED');
  }

  // Verify exact stock conservation across all 3 branches after 20 full cycles
  const finalStocks = db
    .prepare('SELECT id, sku, stock_lekki, stock_ikeja, stock_abuja, reserved_stock FROM products')
    .all() as typeof initialStocks;

  for (const init of initialStocks) {
    const fin = finalStocks.find((f) => f.id === init.id)!;
    for (const col of ['stock_lekki', 'stock_ikeja', 'stock_abuja'] as const) {
      const sold = soldTracker.get(`${init.sku}:${col}`) || 0;
      assert.equal(fin[col], init[col] - sold, `Stock mismatch on ${init.sku} ${col}`);
    }
    assert.equal(fin.reserved_stock, init.reserved_stock, `Reserved stock leak on ${init.sku}`);
  }

  const outboxCount = (db.prepare('SELECT COUNT(*) as cnt FROM whatsapp_outbox').get() as { cnt: number }).cnt;
  assert.ok(outboxCount >= ITERATIONS * 6, `Expected >= 120 outbox messages, got ${outboxCount}`);

  console.log(`✓ 20/20 consecutive WhatsApp Cloud API full-lifecycle stress cycles PASSED!`);
  console.log(`✓ Exact 3-branch stock conservation & ${outboxCount} WhatsApp outbox payloads verified!`);
} finally {
  server.close();
}
