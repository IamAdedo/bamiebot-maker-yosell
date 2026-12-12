import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';

process.env.YOSELL_DB_PATH = ':memory:';

const { resetDbForTests, getDb, queryOne } = await import('./db.ts');
const { verifyWhatsAppWebhookSignature, buildMetaWhatsAppPayload, normalizeWhatsAppPhone, buildTwimlXml } = await import('./whatsapp.ts');
const { signReceiptPayload, verifyReceiptSignature, signWebhookPayload } = await import('./payments.ts');
const { processBuyerChatMessage } = await import('./orderParser.ts');
const { getIntegrationStatus } = await import('./gateways.ts');
const { calculatePlatformFee } = await import('./pricing.ts');
const { hashPassword, verifyPassword } = await import('./auth.ts');

resetDbForTests();

let passed = 0;
function check(name: string, fn: () => void | Promise<void>) {
  return Promise.resolve(fn()).then(() => {
    passed += 1;
    console.log(`  ✓ ${name}`);
  });
}

console.log('Running YoSell Unit Test Suite...');

await check('1. Meta X-Hub-Signature-256 sandbox unsigned mode when secret unset', () => {
  delete process.env.WHATSAPP_APP_SECRET;
  const r = verifyWhatsAppWebhookSignature('{"hello":"world"}', undefined);
  assert.equal(r.valid, true);
  assert.equal(r.mode, 'sandbox_unsigned');
});

await check('2. Meta X-Hub-Signature-256 enforces valid vs forged vs malformed signatures', () => {
  process.env.WHATSAPP_APP_SECRET = 'unit_secret_123';
  const body = '{"object":"whatsapp_business_account"}';
  const validSig = 'sha256=' + createHmac('sha256', 'unit_secret_123').update(body).digest('hex');
  assert.equal(verifyWhatsAppWebhookSignature(body, validSig).valid, true);
  assert.equal(verifyWhatsAppWebhookSignature(body, 'sha256=deadbeef').valid, false);
  assert.equal(verifyWhatsAppWebhookSignature(body, 'badheader').valid, false);
  delete process.env.WHATSAPP_APP_SECRET;
});

await check('3. Meta Graph API interactive list & button payload builder', () => {
  const btnPayload = buildMetaWhatsAppPayload({
    toPhone: '+234 803 000 1111',
    kind: 'test',
    text: 'Pick branch',
    buttons: [{ id: 'B1', title: 'Lekki' }],
  }) as { type: string; to: string; interactive: { type: string; action: { buttons: unknown[] } } };
  assert.equal(btnPayload.to, '2348030001111');
  assert.equal(btnPayload.type, 'interactive');
  assert.equal(btnPayload.interactive.type, 'button');
  assert.equal(btnPayload.interactive.action.buttons.length, 1);

  const listPayload = buildMetaWhatsAppPayload({
    toPhone: '+234 803 000 1111',
    kind: 'menu',
    text: 'Catalog',
    listMenu: {
      buttonText: 'Browse Catalog',
      sectionTitle: 'Products',
      items: [{ id: 'SKU:1', title: 'Hoodie', description: '₦45,000' }],
    },
  }) as { interactive: { type: string; action: { sections: Array<{ rows: unknown[] }> } } };
  assert.equal(listPayload.interactive.type, 'list');
  assert.equal(listPayload.interactive.action.sections[0].rows.length, 1);
});

await check('4. Receipt HMAC-SHA256 signing & anti-tamper verification', () => {
  const paidAt = '2026-12-12T00:00:00.000Z';
  const hash = signReceiptPayload({
    order_code: 'YS-9001',
    total_ngn: 73500,
    payment_ref: 'MNFY_TEST_1',
    paid_at: paidAt,
    merchant_id: 1,
  });
  const fakeOrder = {
    id: 99,
    order_code: 'YS-9001',
    merchant_id: 1,
    customer_id: 1,
    conversation_id: null,
    branch_name: 'Lekki Phase 1',
    delivery_address: 'Lekki',
    delivery_zone: 'Lagos',
    items_json: '[]',
    subtotal_ngn: 70000,
    delivery_fee_ngn: 3500,
    total_ngn: 73500,
    platform_fee_ngn: 368,
    merchant_net_ngn: 73132,
    status: 'PAID' as const,
    virtual_bank: 'Moniepoint MFB',
    virtual_account_number: '8200000001',
    virtual_account_name: 'YOSELL/ZURI-YS9001',
    payment_ref: 'MNFY_TEST_1',
    payment_provider: 'monnify' as const,
    receipt_hash: hash,
    delivery_pin: '1234',
    rider_name: null,
    rider_phone: null,
    created_at: paidAt,
    paid_at: paidAt,
    dispatched_at: null,
    delivered_at: null,
  };
  assert.equal(verifyReceiptSignature(fakeOrder).valid, true);
  assert.equal(verifyReceiptSignature(fakeOrder, 23500).valid, false);
  assert.equal(verifyReceiptSignature({ ...fakeOrder, receipt_hash: null }).valid, false);
});

await check('5. Paystack & Monnify HMAC-SHA512 webhook signatures are distinct', () => {
  const body = '{"amount":5000}';
  const p = signWebhookPayload('paystack', body);
  const m = signWebhookPayload('monnify', body);
  assert.equal(p.length, 128);
  assert.equal(m.length, 128);
  assert.notEqual(p, m);
});

await check('6. Multi-item Nigerian Pidgin order routes to Abuja with exact Naira math', async () => {
  const res = await processBuyerChatMessage({
    buyerName: 'Musa Unit',
    buyerPhone: '+2348011112222',
    text: 'Abeg I want 2 hoodies L and 1 cap to Abuja',
  });
  assert.ok(res.activeOrder);
  assert.equal(res.activeOrder.branch_name, 'Wuse II Abuja');
  // 2 * 45,000 + 15,000 + 4,500 Abuja delivery = 109,500
  assert.equal(res.activeOrder.total_ngn, 109500);
});

await check('7. Typo tolerance ("joger" -> joggers, "Yaba" -> Ikeja City Mall)', async () => {
  const res = await processBuyerChatMessage({
    buyerName: 'Tolu Unit',
    buyerPhone: '+2348011113333',
    text: 'send 2 joger XL to Yaba',
  });
  assert.ok(res.activeOrder);
  assert.equal(res.activeOrder.branch_name, 'Ikeja City Mall');
  // 2 * 35,000 + 2,500 Ikeja delivery = 72,500
  assert.equal(res.activeOrder.total_ngn, 72500);
});

await check('8. Price-only inquiry does NOT prematurely create an unpaid order', async () => {
  const res = await processBuyerChatMessage({
    buyerName: 'Sola Unit',
    buyerPhone: '+2348011114444',
    text: 'how much be sneakers',
  });
  assert.equal(res.activeOrder, null);
  assert.ok(res.messagesAdded.some((m) => m.body.includes('68,000')));
});

await check('9. Two-tap WhatsApp interactive list -> branch button checkout', async () => {
  const menuRes = await processBuyerChatMessage({
    buyerName: 'Bisi Interactive',
    buyerPhone: '+2348011115555',
    text: 'Show me what you sell',
  });
  const botMeta = JSON.parse(menuRes.messagesAdded[1].metadata_json || '{}');
  assert.ok(botMeta.listMenu?.items?.length >= 6);

  const pickRes = await processBuyerChatMessage({
    conversationId: menuRes.conversationId,
    text: 'Zuri ANC Wireless Earbuds',
    messageKind: 'interactive_list',
    interactiveId: 'SKU:ZURI-EB-04',
  });
  const pickMeta = JSON.parse(pickRes.messagesAdded[1].metadata_json || '{}');
  assert.equal(pickMeta.buttons.length, 3);

  const orderRes = await processBuyerChatMessage({
    conversationId: menuRes.conversationId,
    text: 'Ikeja (₦2.5k)',
    messageKind: 'interactive_button',
    interactiveId: 'BRANCH:Ikeja City Mall',
  });
  assert.ok(orderRes.activeOrder);
  assert.equal(orderRes.activeOrder.branch_name, 'Ikeja City Mall');
  assert.equal(orderRes.activeOrder.total_ngn, 58000 + 2500);
});

await check('10. Screenshot image shield rejects fake OPay screenshot images', async () => {
  const res = await processBuyerChatMessage({
    buyerName: 'Scam Unit',
    buyerPhone: '+2348011116666',
    text: '[Image Attachment]',
    messageKind: 'image',
  });
  assert.ok(res.messagesAdded.some((m) => m.message_type === 'alert' && m.body.includes('Screenshot Shield')));
});

await check('11. Automatic branch stock fallback when preferred branch has 0 units', async () => {
  const db = getDb();
  db.prepare("UPDATE products SET stock_lekki = 0 WHERE sku = 'ZURI-SN-08'").run();
  const res = await processBuyerChatMessage({
    buyerName: 'Fallback Unit',
    buyerPhone: '+2348011117777',
    text: 'I want 1 sneakers UK 43 to Lekki',
  });
  assert.ok(res.activeOrder);
  assert.notEqual(res.activeOrder.branch_name, 'Lekki Phase 1');
});

await check('12. Integration status never exposes secret values and reports sandbox readiness', () => {
  const status = getIntegrationStatus();
  assert.equal(status.whatsappCloudApi.mode, 'sandbox');
  assert.equal(status.twilioWhatsApp.mode, 'sandbox');
  assert.ok(status.whatsappCloudApi.missingEnvVars.includes('WHATSAPP_ACCESS_TOKEN'));
  const outboxCount = queryOne<{ cnt: number }>('SELECT COUNT(*) as cnt FROM whatsapp_outbox')!.cnt;
  assert.ok(outboxCount >= 4, 'Expected WhatsApp outbox messages logged');
});

await check('13. normalizeWhatsAppPhone unifies Nigerian 080, +234, and whatsapp:+ formats', () => {
  assert.equal(normalizeWhatsAppPhone('08095550142'), '2348095550142');
  assert.equal(normalizeWhatsAppPhone('+234 809 555 0142'), '2348095550142');
  assert.equal(normalizeWhatsAppPhone('whatsapp:+2348095550142'), '2348095550142');
  assert.equal(normalizeWhatsAppPhone('2348095550142'), '2348095550142');
});

await check('14. Meta v22 strict character limits & TwiML XML escaping', () => {
  const payload = buildMetaWhatsAppPayload({
    toPhone: '08095550142',
    kind: 'test',
    text: 'Choose',
    buttons: [{ id: 'B', title: 'Very Long Button Label Over 20 Chars' }],
  }) as { interactive: { action: { buttons: Array<{ reply: { title: string } }> } } };
  assert.ok(payload.interactive.action.buttons[0].reply.title.length <= 20);

  const listPayload = buildMetaWhatsAppPayload({
    toPhone: '08095550142',
    kind: 'list',
    text: 'Menu',
    listMenu: {
      buttonText: 'Super Long Button Text > 20',
      sectionTitle: 'Super Long Section Title Over 24 Chars',
      items: [
        {
          id: 'SKU:1',
          title: 'Very Long Product Title Over 24 Characters',
          description: 'Description that exceeds seventy two characters by quite a lot so Meta does not reject it',
        },
      ],
    },
  }) as {
    interactive: {
      action: {
        button: string;
        sections: Array<{ title: string; rows: Array<{ title: string; description: string }> }>;
      };
    };
  };
  assert.ok(listPayload.interactive.action.button.length <= 20);
  assert.ok(listPayload.interactive.action.sections[0].title.length <= 24);
  assert.ok(listPayload.interactive.action.sections[0].rows[0].title.length <= 24);
  assert.ok(listPayload.interactive.action.sections[0].rows[0].description.length <= 72);

  const xml = buildTwimlXml('Price < ₦50,000 & "verified"');
  assert.ok(xml.includes('&lt;'));
  assert.ok(xml.includes('&amp;'));
  assert.ok(xml.includes('&quot;'));
});

await check('15. Real-WhatsApp text-native 1-8 item + A/B/C branch checkout without interactive buttons', async () => {
  const menuRes = await processBuyerChatMessage({
    buyerName: 'Text Flow Buyer',
    buyerPhone: '+2348019998888',
    text: 'Show me what you sell',
  });
  assert.ok(menuRes.messagesAdded[1].body.includes('*2.*'));

  const pickRes = await processBuyerChatMessage({
    conversationId: menuRes.conversationId,
    text: '2',
  });
  assert.ok(pickRes.messagesAdded[1].body.includes('Reply *A*'));

  const branchRes = await processBuyerChatMessage({
    conversationId: menuRes.conversationId,
    text: 'A',
  });
  assert.ok(branchRes.activeOrder);
  assert.equal(branchRes.activeOrder.branch_name, 'Lekki Phase 1');
  assert.equal(branchRes.activeOrder.total_ngn, 35000 + 3500);
});

await check('16. Hybrid Split Fee calculation & per-order caps across Starter, Growth, and Scale', () => {
  // Starter: 1.0%, cap ₦1,500
  const sSmall = calculatePlatformFee(50_000, 'starter');
  assert.equal(sSmall.platformFeeNgn, 500);
  assert.equal(sSmall.merchantNetNgn, 49_500);
  const sCapped = calculatePlatformFee(300_000, 'starter');
  assert.equal(sCapped.platformFeeNgn, 1500);
  assert.equal(sCapped.merchantNetNgn, 298_500);

  // Growth: 0.5%, cap ₦1,000
  const gSmall = calculatePlatformFee(100_000, 'growth');
  assert.equal(gSmall.platformFeeNgn, 500);
  const gCapped = calculatePlatformFee(400_000, 'growth');
  assert.equal(gCapped.platformFeeNgn, 1000);

  // Scale: 0.25%, cap ₦750
  const scSmall = calculatePlatformFee(100_000, 'scale');
  assert.equal(scSmall.platformFeeNgn, 250);
  const scCapped = calculatePlatformFee(500_000, 'scale');
  assert.equal(scCapped.platformFeeNgn, 750);
});

await check('17. Scrypt password hashing & constant-time verification', () => {
  const hashed = hashPassword('SuperSecret2026!');
  assert.ok(hashed.includes(':'));
  assert.equal(verifyPassword('SuperSecret2026!', hashed), true);
  assert.equal(verifyPassword('WrongPassword!', hashed), false);
});

console.log(`\nALL ${passed} UNIT TESTS PASSED!`);
