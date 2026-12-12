import type {
  Branch,
  ChatMessage,
  Conversation,
  Merchant,
  Order,
  PaymentProvider,
  PlanId,
  Product,
  WebhookEvent,
  WhatsAppOutboxRecord,
} from '../../server/types';
import type { IntegrationStatus } from '../../server/gateways';
import type { PlanTier } from '../../server/pricing';
import type { LiveWhatsAppState } from '../../server/whatsappLive';

export type {
  Branch,
  ChatMessage,
  Conversation,
  IntegrationStatus,
  LiveWhatsAppState,
  Merchant,
  Order,
  PaymentProvider,
  PlanId,
  PlanTier,
  Product,
  WebhookEvent,
  WhatsAppOutboxRecord,
};

export interface AuthUser {
  id: number;
  email: string;
  full_name: string;
  role: 'merchant' | 'super_admin';
  merchant_id: number | null;
  created_at: string;
}

export interface DirectoryStore extends Merchant {
  productCount: number;
  branchCount: number;
  branches: string[];
}

export interface AdminOverviewPayload {
  kpis: {
    totalGmvNgn: number;
    platformFeeRevenueNgn: number;
    monthlySaasMrrNgn: number;
    totalMonthlyRunRateNgn: number;
    totalMerchants: number;
    verifiedMerchants: number;
    verifiedOrdersCount: number;
    fakeAlertsBlocked: number;
  };
  merchants: Array<
    Merchant & {
      productCount: number;
      ordersCount: number;
      settledOrdersCount: number;
      gmvNgn: number;
      platformFeesNgn: number;
      monthlySubscriptionNgn: number;
    }
  >;
  feeLedger: Array<{
    order_code: string;
    merchant_name: string;
    merchant_plan: PlanId;
    customer_name: string;
    total_ngn: number;
    platform_fee_ngn: number;
    merchant_net_ngn: number;
    payment_provider: PaymentProvider;
    paid_at: string;
  }>;
  fraudEvents: WebhookEvent[];
}

const TOKEN_KEY = 'yosell_token';

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options?.headers as Record<string, string>) || {}),
  };
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok && !('verificationStatus' in data)) {
    throw new Error(data.error || data.reason || `Request failed (${res.status})`);
  }
  return data as T;
}

export interface DashboardPayload {
  merchant?: Merchant;
  kpis: {
    verifiedRevenueNgn: number;
    platformFeesNgn?: number;
    netRevenueNgn?: number;
    pendingValueNgn: number;
    fakeAlertsBlocked: number;
    conversionRate: number;
    deliveredCount: number;
    totalOrders: number;
  };
  revenueSeries: Array<{ day: string; verifiedNgn: number; orders: number }>;
  branchBreakdown: Array<{ branch: string; city: string; orders: number; revenueNgn: number }>;
  lowStockAlerts: Array<{
    id: number;
    sku: string;
    name: string;
    stock_lekki: number;
    stock_ikeja: number;
    stock_abuja: number;
  }>;
  recentOrders: Order[];
}

export const api = {
  signup: (payload: {
    email: string;
    password: string;
    fullName: string;
    businessName: string;
    whatsappNumber?: string;
    category?: string;
    city?: string;
    plan?: PlanId;
  }) =>
    request<{ token: string; user: AuthUser; merchant: Merchant }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (email: string, password: string) =>
    request<{ token: string; user: AuthUser; merchant: Merchant | null }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  getMe: () => request<{ user: AuthUser | null; merchant: Merchant | null }>('/api/auth/me'),
  completeOnboarding: (payload: Record<string, unknown>) =>
    request<{ ok: boolean; merchant: Merchant; branches: Branch[]; products: Product[] }>(
      '/api/onboarding/complete',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
  upgradePlan: (plan: PlanId) =>
    request<{ ok: boolean; merchant: Merchant; planDetails: PlanTier }>('/api/billing/upgrade', {
      method: 'POST',
      body: JSON.stringify({ plan }),
    }),
  getPricing: () => request<{ plans: PlanTier[] }>('/api/pricing'),
  getStores: (params?: { q?: string; category?: string }) => {
    const sp = new URLSearchParams();
    if (params?.q) sp.set('q', params.q);
    if (params?.category && params.category !== 'All') sp.set('category', params.category);
    const qs = sp.toString();
    return request<{ stores: DirectoryStore[] }>(`/api/stores${qs ? `?${qs}` : ''}`);
  },
  getAdminOverview: () => request<AdminOverviewPayload>('/api/admin/overview'),
  updateAdminMerchant: (
    id: number,
    payload: { verified?: boolean; suspended?: boolean; plan?: PlanId }
  ) =>
    request<{ ok: boolean; merchant: Merchant }>(`/api/admin/merchants/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  getDashboard: () => request<DashboardPayload>('/api/dashboard'),
  getStore: (slug: string) =>
    request<{ merchant: Merchant; branches: Branch[]; products: Product[] }>(`/api/store/${slug}`),
  getProducts: () => request<{ products: Product[] }>('/api/products'),
  createProduct: (payload: Record<string, unknown>) =>
    request<{ product: Product }>('/api/products', { method: 'POST', body: JSON.stringify(payload) }),
  updateProduct: (id: number, payload: Record<string, unknown>) =>
    request<{ product: Product }>(`/api/products/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  getOrders: (status = 'ALL') =>
    request<{ orders: Order[] }>(`/api/orders?status=${encodeURIComponent(status)}`),
  createOrder: (payload: Record<string, unknown>) =>
    request<{ order: Order }>('/api/orders', { method: 'POST', body: JSON.stringify(payload) }),
  simulatePayment: (
    orderIdOrCode: number | string,
    mode: 'valid' | 'underpaid' | 'fake_signature',
    provider?: PaymentProvider
  ) =>
    request<{
      ok: boolean;
      verificationStatus: string;
      reason: string;
      order?: Order;
    }>(`/api/orders/${orderIdOrCode}/simulate-payment`, {
      method: 'POST',
      body: JSON.stringify({ mode, provider }),
    }),
  dispatchOrder: (orderIdOrCode: number | string, riderName: string, riderPhone: string) =>
    request<{ ok: boolean; order: Order }>(`/api/orders/${orderIdOrCode}/dispatch`, {
      method: 'POST',
      body: JSON.stringify({ riderName, riderPhone }),
    }),
  confirmDelivery: (orderIdOrCode: number | string, pin: string) =>
    request<{ ok: boolean; order: Order }>(`/api/orders/${orderIdOrCode}/confirm-delivery`, {
      method: 'POST',
      body: JSON.stringify({ pin }),
    }),
  getConversations: () => request<{ conversations: Conversation[] }>('/api/conversations'),
  getConversationMessages: (id: number) =>
    request<{ conversation: Conversation; messages: ChatMessage[]; activeOrder: Order | null }>(
      `/api/conversations/${id}/messages`
    ),
  toggleBot: (id: number, paused?: boolean) =>
    request<{ ok: boolean; bot_paused: number }>(`/api/conversations/${id}/toggle-bot`, {
      method: 'POST',
      body: JSON.stringify(typeof paused === 'boolean' ? { paused } : {}),
    }),
  sendMerchantReply: (id: number, text: string) =>
    request<{ message: ChatMessage }>(`/api/conversations/${id}/merchant-reply`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),
  sendBuyerChat: (payload: {
    conversationId?: number;
    buyerName?: string;
    buyerPhone?: string;
    channel?: string;
    text: string;
    messageKind?: 'text' | 'interactive_button' | 'interactive_list' | 'image';
    interactiveId?: string;
  }) =>
    request<{
      conversationId: number;
      botPaused: boolean;
      messagesAdded: ChatMessage[];
      activeOrder: Order | null;
    }>('/api/chat/send', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getReceipt: (code: string) =>
    request<{
      order: Order;
      merchant: Merchant;
      verification: { valid: boolean; expectedHash: string; actualHash: string | null; reason: string };
    }>(`/api/receipts/${encodeURIComponent(code)}`),
  verifyReceipt: (code: string, tamperAmount?: number) =>
    request<{
      orderCode: string;
      totalNgn: number;
      checkedAmountNgn: number;
      valid: boolean;
      expectedHash: string;
      actualHash: string | null;
      reason: string;
    }>(
      `/api/receipts/${encodeURIComponent(code)}/verify${
        typeof tamperAmount === 'number' ? `?tamperAmount=${tamperAmount}` : ''
      }`
    ),
  getWebhookLogs: () => request<{ events: WebhookEvent[] }>('/api/webhooks/logs'),
  getIntegrationsStatus: () => request<IntegrationStatus>('/api/integrations/status'),
  getWhatsAppOutbox: () => request<{ outbox: WhatsAppOutboxRecord[] }>('/api/whatsapp/outbox'),
  getLiveWhatsAppStatus: () => request<LiveWhatsAppState>('/api/whatsapp/live/status'),
  connectLiveWhatsApp: (pairingPhone?: string) =>
    request<LiveWhatsAppState>('/api/whatsapp/live/connect', {
      method: 'POST',
      body: JSON.stringify(pairingPhone ? { pairingPhone } : {}),
    }),
  disconnectLiveWhatsApp: () =>
    request<LiveWhatsAppState>('/api/whatsapp/live/disconnect', { method: 'POST' }),
  sendTestWhatsApp: (toPhone: string, message?: string) =>
    request<{ ok: boolean; outbox: WhatsAppOutboxRecord }>('/api/whatsapp/test-send', {
      method: 'POST',
      body: JSON.stringify({ toPhone, message }),
    }),
  getSettings: () => request<{ merchant: Merchant; branches: Branch[] }>('/api/settings'),
  updateSettings: (payload: Record<string, unknown>) =>
    request<{ merchant: Merchant; branches: Branch[] }>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};
