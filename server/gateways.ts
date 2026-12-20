import { randomInt } from 'node:crypto';
import type { PaymentProvider } from './types.ts';

import { isLiveBaileysConnected } from './whatsappLive.ts';

export interface GatewayStatusItem {
  configured: boolean;
  mode: 'live' | 'sandbox';
  missingEnvVars: string[];
  description: string;
}

export interface IntegrationStatus {
  liveWhatsAppBridge: GatewayStatusItem;
  whatsappCloudApi: GatewayStatusItem;
  twilioWhatsApp: GatewayStatusItem;
  paystack: GatewayStatusItem;
  monnify: GatewayStatusItem;
  llmParser: GatewayStatusItem;
  publicBaseUrl: string;
}

const DEMO_PAYSTACK = 'sk_test_yosell_paystack_demo_secret';
const DEMO_MONNIFY = 'monnify_test_yosell_demo_secret';

export function getIntegrationStatus(): IntegrationStatus {
  const waToken = (process.env.WHATSAPP_ACCESS_TOKEN || '').trim();
  const waPhoneId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  const waAppSecret = (process.env.WHATSAPP_APP_SECRET || '').trim();

  const waMissing: string[] = [];
  if (!waToken) waMissing.push('WHATSAPP_ACCESS_TOKEN');
  if (!waPhoneId) waMissing.push('WHATSAPP_PHONE_NUMBER_ID');
  if (!waAppSecret) waMissing.push('WHATSAPP_APP_SECRET');

  const paystackKey = (process.env.PAYSTACK_SECRET_KEY || '').trim();
  const paystackLive = Boolean(paystackKey && paystackKey !== DEMO_PAYSTACK);

  const monnifyApiKey = (process.env.MONNIFY_API_KEY || '').trim();
  const monnifySecret = (process.env.MONNIFY_SECRET_KEY || '').trim();
  const monnifyContract = (process.env.MONNIFY_CONTRACT_CODE || '').trim();
  const monnifyMissing: string[] = [];
  if (!monnifyApiKey) monnifyMissing.push('MONNIFY_API_KEY');
  if (!monnifySecret || monnifySecret === DEMO_MONNIFY) monnifyMissing.push('MONNIFY_SECRET_KEY');
  if (!monnifyContract) monnifyMissing.push('MONNIFY_CONTRACT_CODE');

  const openai = (process.env.OPENAI_API_KEY || '').trim();
  const gemini = (process.env.GEMINI_API_KEY || '').trim();
  const llmLive = Boolean(openai || gemini);

  const twSid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
  const twToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
  const twFrom = (process.env.TWILIO_WHATSAPP_FROM || '').trim();
  const twMissing: string[] = [];
  if (!twSid) twMissing.push('TWILIO_ACCOUNT_SID');
  if (!twToken) twMissing.push('TWILIO_AUTH_TOKEN');
  if (!twFrom) twMissing.push('TWILIO_WHATSAPP_FROM');

  const liveBridge = isLiveBaileysConnected();

  return {
    liveWhatsAppBridge: {
      configured: liveBridge,
      mode: liveBridge ? 'live' : 'sandbox',
      missingEnvVars: liveBridge ? [] : ['Scan QR in Console (zero API keys needed)'],
      description: liveBridge
        ? 'Connected directly to your real WhatsApp phone via Multi-Device Linked Devices.'
        : 'Link any real WhatsApp phone in 10 seconds via QR scan or 8-digit pairing code.',
    },
    whatsappCloudApi: {
      configured: Boolean(waToken && waPhoneId),
      mode: waToken && waPhoneId ? 'live' : 'sandbox',
      missingEnvVars: waMissing,
      description:
        waToken && waPhoneId
          ? 'Meta Graph API v22.0 outbound messaging & X-Hub-Signature-256 live.'
          : 'Sandbox outbox queues exact Meta Graph API v22.0 payloads locally until Meta credentials are added.',
    },
    twilioWhatsApp: {
      configured: twMissing.length === 0,
      mode: twMissing.length === 0 ? 'live' : 'sandbox',
      missingEnvVars: twMissing,
      description:
        twMissing.length === 0
          ? 'Twilio WhatsApp Sandbox webhook + REST outbound active (instant real phone testing).'
          : 'TwiML webhook ready at /api/webhooks/twilio-whatsapp; add Twilio keys to send outbound messages.',
    },
    paystack: {
      configured: paystackLive,
      mode: paystackLive ? 'live' : 'sandbox',
      missingEnvVars: paystackLive ? [] : ['PAYSTACK_SECRET_KEY'],
      description: paystackLive
        ? 'Paystack live API + HMAC-SHA512 webhook verification active.'
        : 'HMAC-SHA512 webhook verifier active using demo secret; add real PAYSTACK_SECRET_KEY for live checkout links.',
    },
    monnify: {
      configured: monnifyMissing.length === 0,
      mode: monnifyMissing.length === 0 ? 'live' : 'sandbox',
      missingEnvVars: monnifyMissing,
      description:
        monnifyMissing.length === 0
          ? 'Monnify reserved virtual bank accounts & HMAC-SHA512 webhook verification live.'
          : 'Generates sandbox Moniepoint virtual accounts + enforces HMAC-SHA512 webhooks; add Monnify keys for live NUBANs.',
    },
    llmParser: {
      configured: llmLive,
      mode: llmLive ? 'live' : 'sandbox',
      missingEnvVars: llmLive ? [] : ['GEMINI_API_KEY or OPENAI_API_KEY (optional)'],
      description: llmLive
        ? 'Live LLM + deterministic Nigerian Pidgin/English hybrid parser active.'
        : 'Deterministic Nigerian Pidgin/English & WhatsApp interactive list parser active (zero API cost).',
    },
    publicBaseUrl: process.env.PUBLIC_BASE_URL || 'http://localhost:4000',
  };
}

export interface VirtualAccountResult {
  bank: string;
  accountNumber: string;
  accountName: string;
  checkoutUrl?: string;
  mode: 'live' | 'sandbox';
}

export async function createVirtualPaymentAccount(params: {
  provider: PaymentProvider;
  orderCode: string;
  amountNgn: number;
  customerName: string;
  customerPhone: string;
  merchantSlug?: string;
}): Promise<VirtualAccountResult> {
  const slugTag = (params.merchantSlug || 'STORE').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 10) || 'STORE';
  const accountName = `YOSELL/${slugTag}-${params.orderCode.replace('-', '')}`;

  // Optional live Monnify Reserved Account creation when real keys are configured
  const monnifyKey = (process.env.MONNIFY_API_KEY || '').trim();
  const monnifySecret = (process.env.MONNIFY_SECRET_KEY || '').trim();
  const monnifyContract = (process.env.MONNIFY_CONTRACT_CODE || '').trim();
  if (
    params.provider === 'monnify' &&
    monnifyKey &&
    monnifySecret &&
    monnifySecret !== DEMO_MONNIFY &&
    monnifyContract
  ) {
    try {
      const base = process.env.MONNIFY_BASE_URL || 'https://api.monnify.com';
      const authHeader = Buffer.from(`${monnifyKey}:${monnifySecret}`).toString('base64');
      const loginRes = await fetch(`${base}/api/v1/auth/login`, {
        method: 'POST',
        headers: { Authorization: `Basic ${authHeader}` },
        signal: AbortSignal.timeout(6000),
      });
      const loginJson = (await loginRes.json()) as { responseBody?: { accessToken?: string } };
      const bearer = loginJson.responseBody?.accessToken;
      if (bearer) {
        const resvRes = await fetch(`${base}/api/v2/bank-transfer/reserved-accounts`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${bearer}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            accountReference: params.orderCode,
            accountName,
            currencyCode: 'NGN',
            contractCode: monnifyContract,
            customerEmail: `${params.orderCode.toLowerCase()}@buyers.yosell.app`,
            customerName: params.customerName,
            getAllAvailableBanks: false,
            preferredBanks: ['50515'],
          }),
          signal: AbortSignal.timeout(6000),
        });
        const resvJson = (await resvRes.json()) as {
          responseBody?: { accounts?: Array<{ bankName: string; accountNumber: string; accountName: string }> };
        };
        const acct = resvJson.responseBody?.accounts?.[0];
        if (acct?.accountNumber) {
          return {
            bank: acct.bankName || 'Moniepoint MFB',
            accountNumber: acct.accountNumber,
            accountName: acct.accountName || accountName,
            mode: 'live',
          };
        }
      }
    } catch {
      // Graceful fallback to deterministic virtual account
    }
  }

  // Optional live Paystack checkout link when real Paystack key is configured
  let checkoutUrl: string | undefined;
  const paystackKey = (process.env.PAYSTACK_SECRET_KEY || '').trim();
  if (params.provider === 'paystack' && paystackKey && paystackKey !== DEMO_PAYSTACK) {
    try {
      const initRes = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${paystackKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: `${params.orderCode.toLowerCase()}@buyers.yosell.app`,
          amount: Math.round(params.amountNgn * 100),
          reference: `PSK_${params.orderCode}_${Date.now()}`,
          metadata: { orderCode: params.orderCode, phone: params.customerPhone },
        }),
        signal: AbortSignal.timeout(6000),
      });
      const initJson = (await initRes.json()) as { data?: { authorization_url?: string } };
      if (initJson.data?.authorization_url) {
        checkoutUrl = initJson.data.authorization_url;
      }
    } catch {
      // Graceful fallback
    }
  }

  // Fail closed in strict production unless sandbox accounts are explicitly enabled
  const isStrictProd =
    process.env.NODE_ENV === 'production' &&
    process.env.YOSELL_DB_PATH !== ':memory:' &&
    process.env.YOSELL_ALLOW_SANDBOX_ACCOUNTS !== '1';
  if (isStrictProd && !checkoutUrl) {
    throw new Error(
      `Live ${params.provider.toUpperCase()} credentials are required in production to issue real virtual payment accounts.`
    );
  }

  const bank = params.provider === 'paystack' ? 'Wema Bank' : 'Moniepoint MFB';
  const prefix = params.provider === 'paystack' ? '90' : '82';
  let rest = '';
  for (let i = 0; i < 8; i++) rest += String(randomInt(0, 10));

  return {
    bank,
    accountNumber: `${prefix}${rest}`,
    accountName,
    checkoutUrl,
    mode: checkoutUrl ? 'live' : 'sandbox',
  };
}
