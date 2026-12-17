import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ExternalLink,
  Inbox,
  KeyRound,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  Package,
  Phone,
  Plus,
  QrCode,
  RefreshCw,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Truck,
  Unlink,
  UserCheck,
  X,
} from 'lucide-react';
import { YoSellMark } from '../components/Navbar';
import { StatusBadge } from '../components/StatusBadge';
import { StatusStudio } from '../components/StatusStudio';
import { useAuth } from '../lib/auth';
import {
  api,
  type Branch,
  type ChatMessage,
  type Conversation,
  type PlanId,
  type DashboardPayload,
  type IntegrationStatus,
  type LiveWhatsAppState,
  type Merchant,
  type Order,
  type PaymentProvider,
  type Product,
  type WebhookEvent,
  type WhatsAppOutboxRecord,
} from '../lib/api';
import { formatNaira, formatShortDate, formatTimeAgo, parseItems } from '../lib/format';

type Tab = 'overview' | 'orders' | 'inbox' | 'catalog' | 'status' | 'security';

export function DashboardPage() {
  const { user, logout, refresh: refreshAuth } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('overview');
  const [mobileMenu, setMobileMenu] = useState(false);
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderFilter, setOrderFilter] = useState('ALL');
  const [orderSearch, setOrderSearch] = useState('');
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConvId, setSelectedConvId] = useState<number | null>(null);
  const [convMessages, setConvMessages] = useState<ChatMessage[]>([]);
  const [convOrder, setConvOrder] = useState<Order | null>(null);
  const [merchantReply, setMerchantReply] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [webhookLogs, setWebhookLogs] = useState<WebhookEvent[]>([]);
  const [merchant, setMerchant] = useState<Merchant | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationStatus | null>(null);
  const [outbox, setOutbox] = useState<WhatsAppOutboxRecord[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  // Inline modal/action states
  const [pinByOrder, setPinByOrder] = useState<Record<number, string>>({});
  const [newProdName, setNewProdName] = useState('');
  const [newProdCat, setNewProdCat] = useState('Apparel');
  const [newProdPrice, setNewProdPrice] = useState('30000');
  const [testWaPhone, setTestWaPhone] = useState('+234 809 555 0142');
  const [sendingPing, setSendingPing] = useState(false);
  const [liveWa, setLiveWa] = useState<LiveWhatsAppState | null>(null);
  const [pairingPhone, setPairingPhone] = useState('');
  const [waBusy, setWaBusy] = useState(false);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadAll = async () => {
    const [d, o, c, p, w, s, integ, ob, lw] = await Promise.all([
      api.getDashboard(),
      api.getOrders(orderFilter),
      api.getConversations(),
      api.getProducts(),
      api.getWebhookLogs(),
      api.getSettings(),
      api.getIntegrationsStatus(),
      api.getWhatsAppOutbox(),
      api.getLiveWhatsAppStatus(),
    ]);
    setDashboard(d);
    setOrders(o.orders);
    setConversations(c.conversations);
    setProducts(p.products);
    setWebhookLogs(w.events);
    setMerchant(s.merchant);
    setBranches(s.branches);
    setIntegrations(integ);
    setOutbox(ob.outbox);
    setLiveWa(lw);

    const activeConvId = selectedConvId ?? c.conversations[0]?.id ?? null;
    if (activeConvId) {
      setSelectedConvId(activeConvId);
      const cm = await api.getConversationMessages(activeConvId);
      setConvMessages(cm.messages);
      setConvOrder(cm.activeOrder);
    }
  };

  useEffect(() => {
    loadAll().catch((err) => notify((err as Error).message));
  }, [orderFilter]);

  useEffect(() => {
    if (!liveWa || !['connecting', 'qr_ready', 'pairing_ready'].includes(liveWa.status)) return;
    const t = window.setInterval(() => {
      api.getLiveWhatsAppStatus().then((lw) => {
        setLiveWa(lw);
        if (lw.status === 'connected') {
          notify(`WhatsApp linked live: ${lw.connectedPhone || lw.connectedName}!`);
          void loadAll();
        }
      }).catch(() => {});
    }, 2000);
    return () => window.clearInterval(t);
  }, [liveWa?.status]);

  const handleConnectLiveWa = async (usePairingCode = false) => {
    setWaBusy(true);
    try {
      const st = await api.connectLiveWhatsApp(usePairingCode ? pairingPhone.trim() : undefined);
      setLiveWa(st);
      setTab('security');
    } catch (err) {
      notify((err as Error).message);
    } finally {
      setWaBusy(false);
    }
  };

  const handleDisconnectLiveWa = async () => {
    setWaBusy(true);
    try {
      const st = await api.disconnectLiveWhatsApp();
      setLiveWa(st);
      notify('WhatsApp session disconnected');
      await loadAll();
    } finally {
      setWaBusy(false);
    }
  };

  const selectConversation = async (id: number) => {
    setSelectedConvId(id);
    const cm = await api.getConversationMessages(id);
    setConvMessages(cm.messages);
    setConvOrder(cm.activeOrder);
  };

  const handleToggleBot = async (id: number) => {
    const res = await api.toggleBot(id);
    notify(res.bot_paused ? 'AI Bot paused — Human Takeover active' : 'AI Bot resumed');
    await loadAll();
  };

  const handleMerchantReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConvId || !merchantReply.trim()) return;
    await api.sendMerchantReply(selectedConvId, merchantReply.trim());
    setMerchantReply('');
    await selectConversation(selectedConvId);
  };

  const handleSimulatePayment = async (orderId: number, mode: 'valid' | 'underpaid' | 'fake_signature') => {
    const res = await api.simulatePayment(orderId, mode);
    notify(res.reason);
    await loadAll();
  };

  const handleDispatch = async (orderId: number) => {
    const res = await api.dispatchOrder(orderId, 'Kazeem Dispatch', '+234 805 119 4401');
    notify(`Order ${res.order.order_code} dispatched!`);
    await loadAll();
  };

  const handleConfirmPin = async (orderId: number) => {
    const pin = pinByOrder[orderId] || '';
    try {
      const res = await api.confirmDelivery(orderId, pin);
      notify(`Order ${res.order.order_code} delivered & verified!`);
      await loadAll();
    } catch (err) {
      notify((err as Error).message);
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProdName.trim()) return;
    await api.createProduct({
      name: newProdName.trim(),
      category: newProdCat,
      price_ngn: Number(newProdPrice) || 25000,
      description: 'Added via Merchant Console',
      variants: ['Standard', 'Black / L', 'Black / XL'],
    });
    setNewProdName('');
    notify('Product added across all 3 branches');
    await loadAll();
  };

  const handleBumpStock = async (p: Product, branch: 'stock_lekki' | 'stock_ikeja' | 'stock_abuja', delta: number) => {
    const nextVal = Math.max(0, p[branch] + delta);
    await api.updateProduct(p.id, { [branch]: nextVal });
    await loadAll();
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!merchant) return;
    await api.updateSettings({
      name: merchant.name,
      bank_name: merchant.bank_name,
      account_number: merchant.account_number,
      account_name: merchant.account_name,
      settlement_provider: merchant.settlement_provider,
      branches,
    });
    notify('Settlement & delivery settings saved');
    await loadAll();
  };

  const handleSendTestPing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testWaPhone.trim() || sendingPing) return;
    setSendingPing(true);
    try {
      const res = await api.sendTestWhatsApp(testWaPhone.trim());
      notify(`WhatsApp Ping queued/sent (${res.outbox.delivery_mode}: ${res.outbox.status})`);
      await loadAll();
    } catch (err) {
      notify((err as Error).message);
    } finally {
      setSendingPing(false);
    }
  };

  const filteredOrders = orders.filter((o) => {
    const q = orderSearch.toLowerCase();
    if (!q) return true;
    return (
      o.order_code.toLowerCase().includes(q) ||
      (o.customer_name || '').toLowerCase().includes(q) ||
      o.branch_name.toLowerCase().includes(q)
    );
  });

  const selectedConv = conversations.find((c) => c.id === selectedConvId);

  const navItems: Array<{ id: Tab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'orders', label: 'Orders & Dispatch', icon: ShoppingBag },
    { id: 'inbox', label: 'Inbox & Takeover', icon: Inbox },
    { id: 'catalog', label: 'Catalog & Branches', icon: Package },
    { id: 'status', label: 'Status Studio', icon: Sparkles },
    { id: 'security', label: 'Security & Settings', icon: Settings },
  ];

  return (
    <div className="flex min-h-screen bg-[#fcfcfc] text-[#16232e]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-gray-200/80 bg-white lg:flex">
        <div className="flex h-16 items-center border-b border-gray-200/80 px-5">
          <Link to="/">
            <YoSellMark />
          </Link>
        </div>

        <div className="flex-1 space-y-1 p-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-full px-4 py-2.5 text-sm font-semibold transition ${
                  active
                    ? 'bg-[#2563EB] text-white shadow-sm'
                    : 'text-gray-600 hover:bg-gray-100 hover:text-[#111827]'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="space-y-2 border-t border-gray-200/80 p-4">
          {merchant && (
            <div className="rounded-2xl border border-blue-100 bg-blue-50/70 p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold uppercase tracking-wider text-[#1D4ED8]">
                  {merchant.plan || 'starter'} Plan
                </span>
                <Link to="/pricing" className="font-semibold text-[#2563EB] hover:underline">
                  Compare
                </Link>
              </div>
              {user && (
                <select
                  value={merchant.plan || 'starter'}
                  onChange={async (e) => {
                    const nextPlan = e.target.value as PlanId;
                    await api.upgradePlan(nextPlan);
                    await refreshAuth();
                    await loadAll();
                    notify(`Switched plan to ${nextPlan.toUpperCase()}`);
                  }}
                  className="mt-2 w-full rounded-lg border border-blue-200 bg-white px-2 py-1 font-mono text-[11px] capitalize text-slate-800"
                >
                  <option value="starter">Starter (₦0/mo · 1.0%)</option>
                  <option value="growth">Growth (₦12.5k · 0.5%)</option>
                  <option value="scale">Scale (₦35k · 0.25%)</option>
                </select>
              )}
            </div>
          )}
          {user?.role === 'super_admin' && (
            <Link
              to="/admin"
              className="flex items-center justify-center gap-2 rounded-full bg-[#0b1220] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-slate-800"
            >
              <ShieldCheck className="h-4 w-4 text-[#60A5FA]" />
              Founder Admin Panel
            </Link>
          )}
          <Link
            to={`/store/${merchant?.slug || 'zuri-lagos'}`}
            className="flex items-center justify-center gap-2 rounded-full border border-gray-200 bg-gray-50 px-3.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100"
          >
            <Store className="h-4 w-4" />
            View Public Storefront
          </Link>
          {user ? (
            <div className="flex gap-1.5">
              <Link
                to="/onboarding"
                className="flex-1 rounded-full border border-gray-200 px-3 py-1.5 text-center text-[11px] font-semibold text-gray-600 hover:bg-gray-50"
              >
                Setup Wizard
              </Link>
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  navigate('/');
                }}
                className="inline-flex items-center justify-center gap-1 rounded-full border border-red-200 px-3 py-1.5 text-[11px] font-semibold text-red-600 hover:bg-red-50"
              >
                <LogOut className="h-3 w-3" />
                Exit
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              className="flex items-center justify-center gap-2 rounded-full bg-[#2563EB] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#1D4ED8]"
            >
              Sign In / Switch Store
            </Link>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-gray-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenu((v) => !v)}
              className="rounded-lg border border-gray-200 p-2 lg:hidden"
              aria-label="Open navigation"
            >
              {mobileMenu ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-heading text-lg font-bold text-gray-900">
                  {merchant?.name || 'Zuri Streetwear & Tech'}
                </h1>
                {merchant?.plan && (
                  <span className="hidden rounded-full bg-blue-50 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#1D4ED8] sm:inline-flex">
                    {merchant.plan}
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-500">
                Direct settlement: {merchant?.bank_name} · {merchant?.account_number}
                {typeof dashboard?.kpis.netRevenueNgn === 'number' && (
                  <span className="ml-2 font-mono font-semibold text-[#2563EB]">
                    · Net Payout: ₦{dashboard.kpis.netRevenueNgn.toLocaleString('en-NG')}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('security')}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition ${
                liveWa?.status === 'connected'
                  ? 'bg-[#2563EB]/15 text-[#1D4ED8] ring-1 ring-[#2563EB]/40'
                  : 'border border-gray-200 bg-white text-gray-800 hover:border-[#2563EB]'
              }`}
            >
              <Link2 className="h-3.5 w-3.5" />
              {liveWa?.status === 'connected' ? `WA Live (${liveWa.connectedPhone || 'On'})` : 'Connect WhatsApp'}
            </button>
            <button
              type="button"
              onClick={() => loadAll()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
            <Link
              to="/demo"
              className="hidden rounded-full bg-[#2563EB] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#1D4ED8] sm:inline-flex"
            >
              Test Buyer Flow
            </Link>
          </div>
        </header>

        {mobileMenu && (
          <div className="border-b border-gray-200 bg-white p-3 lg:hidden">
            <div className="flex flex-wrap gap-1.5">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setMobileMenu(false);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    tab === item.id ? 'bg-[#0B0F17] text-white' : 'bg-gray-100 text-gray-700'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {toast && (
          <div className="mx-4 mt-4 flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-medium text-blue-900 sm:mx-6">
            <span>{toast}</span>
            <button type="button" onClick={() => setToast(null)} className="text-xs font-bold">
              Dismiss
            </button>
          </div>
        )}

        <main className="flex-1 p-4 pb-24 sm:p-6 lg:pb-6">
          {/* OVERVIEW TAB */}
          {tab === 'overview' && dashboard && (
            <div className="space-y-6">
              {/* Real WhatsApp E2E Quick Connection Banner */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#2563EB]/35 bg-[#2563EB]/[0.07] p-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0b1220] text-[#2563EB]">
                    <QrCode className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-heading text-sm font-bold text-[#111827]">
                      {liveWa?.status === 'connected'
                        ? `Real WhatsApp Connected (${liveWa.connectedPhone || liveWa.connectedName})`
                        : 'Link Your Real WhatsApp Phone (Zero API Keys Needed)'}
                    </p>
                    <p className="text-xs text-gray-600">
                      {liveWa?.status === 'connected'
                        ? `Live E2E active · Inbound: ${liveWa.inboundCount} · Outbound: ${liveWa.outboundCount}`
                        : 'Scan 1 QR code or enter an 8-digit pairing code to run YoSell live on your real WhatsApp number.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => (liveWa?.status === 'connected' ? setTab('security') : handleConnectLiveWa(false))}
                  className="rounded-full bg-[#2563EB] px-5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#1D4ED8]"
                >
                  {liveWa?.status === 'connected' ? 'Manage Connection' : 'Link Real WhatsApp QR'}
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Verified Revenue (Settled)
                  </p>
                  <p className="mt-2 font-mono text-2xl font-extrabold text-blue-700">
                    {formatNaira(dashboard.kpis.verifiedRevenueNgn)}
                  </p>
                  <p className="mt-1 text-xs text-gray-500">
                    {dashboard.kpis.conversionRate}% chat-to-paid conversion
                  </p>
                </div>

                <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Awaiting Bank Transfer
                  </p>
                  <p className="mt-2 font-mono text-2xl font-extrabold text-amber-600">
                    {formatNaira(dashboard.kpis.pendingValueNgn)}
                  </p>
                  <p className="mt-1 text-xs text-gray-500">
                    Held on 15-min stock lock
                  </p>
                </div>

                <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Fake Alerts Blocked
                  </p>
                  <p className="mt-2 font-mono text-2xl font-extrabold text-red-600">
                    {dashboard.kpis.fakeAlertsBlocked}
                  </p>
                  <p className="mt-1 text-xs text-gray-500">
                    HMAC-SHA512 + underpayment traps
                  </p>
                </div>

                <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                    PIN-Confirmed Deliveries
                  </p>
                  <p className="mt-2 font-mono text-2xl font-extrabold text-gray-900">
                    {dashboard.kpis.deliveredCount} / {dashboard.kpis.totalOrders}
                  </p>
                  <p className="mt-1 text-xs text-gray-500">Zero disputed handovers</p>
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-3">
                <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm lg:col-span-2">
                  <h2 className="font-heading text-base font-bold text-gray-900">
                    7-Day Verified Settlement Revenue (₦)
                  </h2>
                  <div className="mt-4 h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={dashboard.revenueSeries}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                        <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#6B7280' }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 11, fill: '#6B7280' }} axisLine={false} tickLine={false} />
                        <Tooltip formatter={(val: number) => formatNaira(val)} />
                        <Bar dataKey="verifiedNgn" fill="#2563EB" radius={[8, 8, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                    <h2 className="font-heading text-base font-bold text-gray-900">Branch Revenue</h2>
                    <div className="mt-3 space-y-3">
                      {dashboard.branchBreakdown.map((b) => (
                        <div key={b.branch} className="flex items-center justify-between text-sm">
                          <div>
                            <p className="font-semibold text-gray-900">{b.branch}</p>
                            <p className="text-xs text-gray-500">{b.orders} verified orders</p>
                          </div>
                          <span className="font-mono font-bold text-gray-900">
                            {formatNaira(b.revenueNgn)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5">
                    <h2 className="flex items-center gap-1.5 font-heading text-sm font-bold text-amber-900">
                      <AlertTriangle className="h-4 w-4 text-amber-600" />
                      Low Branch Stock Alerts
                    </h2>
                    <div className="mt-2.5 space-y-1.5 text-xs text-amber-900">
                      {dashboard.lowStockAlerts.map((a) => (
                        <div key={a.id} className="flex justify-between">
                          <span className="font-medium">{a.name}</span>
                          <span className="font-mono">
                            LKK:{a.stock_lekki} IKJ:{a.stock_ikeja} ABJ:{a.stock_abuja}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Recent Orders */}
              <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <h2 className="font-heading text-base font-bold text-gray-900">Recent Orders</h2>
                  <button
                    type="button"
                    onClick={() => setTab('orders')}
                    className="text-xs font-semibold text-blue-700 hover:underline"
                  >
                    Manage all orders →
                  </button>
                </div>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-gray-200 text-xs uppercase text-gray-500">
                        <th className="pb-2.5">Code</th>
                        <th className="pb-2.5">Customer</th>
                        <th className="pb-2.5">Branch</th>
                        <th className="pb-2.5">Total</th>
                        <th className="pb-2.5">Status</th>
                        <th className="pb-2.5 text-right">Receipt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {dashboard.recentOrders.map((o) => (
                        <tr key={o.id}>
                          <td className="py-3 font-mono font-bold">{o.order_code}</td>
                          <td className="py-3">{o.customer_name || 'Buyer'}</td>
                          <td className="py-3 text-gray-600">{o.branch_name}</td>
                          <td className="py-3 font-mono font-semibold">{formatNaira(o.total_ngn)}</td>
                          <td className="py-3"><StatusBadge status={o.status} /></td>
                          <td className="py-3 text-right">
                            <Link
                              to={`/receipt/${o.order_code}`}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
                            >
                              Inspect <ExternalLink className="h-3 w-3" />
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ORDERS & DISPATCH TAB */}
          {tab === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {['ALL', 'AWAITING_PAYMENT', 'PAID', 'DISPATCHED', 'DELIVERED'].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setOrderFilter(s)}
                      className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                        orderFilter === s
                          ? 'bg-[#0B0F17] text-white'
                          : 'border border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                      }`}
                    >
                      {s.replace('_', ' ')}
                    </button>
                  ))}
                </div>
                <input
                  type="search"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Search order code, buyer, branch…"
                  className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm sm:w-64"
                />
              </div>

              <div className="space-y-3">
                {filteredOrders.map((o) => (
                  <div key={o.id} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-base font-extrabold">{o.order_code}</span>
                          <StatusBadge status={o.status} />
                          <span className="text-xs text-gray-500">{formatShortDate(o.created_at)}</span>
                        </div>
                        <p className="mt-1 text-sm font-medium text-gray-800">
                          {o.customer_name} ({o.customer_phone}) · {o.branch_name}
                        </p>
                        <p className="text-xs text-gray-500">
                          {parseItems(o.items_json)
                            .map((i) => `${i.quantity}x ${i.name} (${i.variant})`)
                            .join(', ')}{' '}
                          · Deliver to: {o.delivery_address}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-lg font-extrabold text-gray-900">
                          {formatNaira(o.total_ngn)}
                        </p>
                        <p className="font-mono text-xs text-gray-500">
                          {o.virtual_bank} {o.virtual_account_number}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3">
                      <div className="flex flex-wrap items-center gap-2">
                        {o.status === 'AWAITING_PAYMENT' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleSimulatePayment(o.id, 'valid')}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700"
                            >
                              <ShieldCheck className="h-3.5 w-3.5" />
                              Simulate Valid Transfer
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSimulatePayment(o.id, 'underpaid')}
                              className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800"
                            >
                              Test Underpay
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSimulatePayment(o.id, 'fake_signature')}
                              className="rounded-xl border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700"
                            >
                              Test Fake Alert
                            </button>
                          </>
                        )}

                        {o.status === 'PAID' && (
                          <button
                            type="button"
                            onClick={() => handleDispatch(o.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-sky-700"
                          >
                            <Truck className="h-3.5 w-3.5" />
                            Dispatch Rider
                          </button>
                        )}

                        {o.status === 'DISPATCHED' && (
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-gray-600">
                              Rider: <strong>{o.rider_name}</strong> · Expected PIN:{' '}
                              <code className="font-mono font-bold text-blue-700">{o.delivery_pin}</code>
                            </span>
                            <input
                              value={pinByOrder[o.id] || ''}
                              onChange={(e) => setPinByOrder((prev) => ({ ...prev, [o.id]: e.target.value }))}
                              placeholder="PIN"
                              maxLength={4}
                              className="w-20 rounded-lg border border-gray-300 px-2 py-1 text-center font-mono text-xs font-bold"
                            />
                            <button
                              type="button"
                              onClick={() => handleConfirmPin(o.id)}
                              className="inline-flex items-center gap-1 rounded-xl bg-[#0B0F17] px-3 py-1.5 text-xs font-bold text-white"
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                              Confirm Delivery
                            </button>
                          </div>
                        )}
                      </div>

                      <Link
                        to={`/receipt/${o.order_code}`}
                        className="inline-flex items-center gap-1 rounded-xl border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-semibold text-gray-800 hover:bg-gray-100"
                      >
                        QR Receipt <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* INBOX & 1-TAP HUMAN TAKEOVER TAB */}
          {tab === 'inbox' && (
            <div className="grid gap-5 lg:grid-cols-12">
              <div className="space-y-2 rounded-2xl border border-gray-200 bg-white p-3 shadow-sm lg:col-span-4">
                <h2 className="px-2 py-1 font-heading text-sm font-bold text-gray-900">
                  WhatsApp &amp; IG Threads
                </h2>
                {conversations.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => selectConversation(c.id)}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      selectedConvId === c.id
                        ? 'border-blue-500 bg-blue-50/70'
                        : 'border-gray-100 bg-gray-50/60 hover:bg-gray-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-gray-900">{c.customer_name}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          c.bot_paused ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {c.bot_paused ? 'Human Active' : 'AI Bot'}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-1 text-xs text-gray-600">{c.last_message || 'No messages'}</p>
                    <p className="mt-1 text-[10px] uppercase text-gray-400">
                      {c.channel} · {formatTimeAgo(c.last_message_at)}
                    </p>
                  </button>
                ))}
              </div>

              <div className="flex flex-col rounded-2xl border border-gray-200 bg-white shadow-sm lg:col-span-8">
                {selectedConv ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 px-5 py-3.5">
                      <div>
                        <p className="font-heading text-sm font-bold text-gray-900">
                          {selectedConv.customer_name} · {selectedConv.customer_phone}
                        </p>
                        <p className="text-xs text-gray-500">
                          {convOrder ? `Active Order: ${convOrder.order_code} (${convOrder.status})` : 'No order on thread'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleBot(selectedConv.id)}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                          selectedConv.bot_paused
                            ? 'bg-blue-600 text-white hover:bg-blue-700'
                            : 'bg-amber-500 text-white hover:bg-amber-600'
                        }`}
                      >
                        {selectedConv.bot_paused ? <Bot className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
                        {selectedConv.bot_paused ? 'Resume AI Bot' : '1-Tap Human Takeover'}
                      </button>
                    </div>

                    <div className="wa-wallpaper h-96 space-y-2.5 overflow-y-auto p-4">
                      {convMessages.map((m) => (
                        <div
                          key={m.id}
                          className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs shadow-sm ${
                            m.sender === 'buyer'
                              ? 'bg-white text-gray-900'
                              : m.sender === 'merchant'
                              ? 'ml-auto bg-[#0B0F17] text-white'
                              : 'ml-auto bg-blue-100 text-blue-950'
                          }`}
                        >
                          <p className="mb-0.5 text-[10px] font-bold uppercase opacity-70">{m.sender}</p>
                          <p className="whitespace-pre-line">{m.body}</p>
                        </div>
                      ))}
                    </div>

                    <form onSubmit={handleMerchantReply} className="flex gap-2 border-t border-gray-200 p-3">
                      <input
                        value={merchantReply}
                        onChange={(e) => setMerchantReply(e.target.value)}
                        placeholder="Reply directly as merchant staff…"
                        className="flex-1 rounded-xl border border-gray-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B0F17] px-4 py-2 text-xs font-bold text-white"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Send Reply
                      </button>
                    </form>
                  </>
                ) : (
                  <div className="p-10 text-center text-sm text-gray-500">Select a conversation</div>
                )}
              </div>
            </div>
          )}

          {/* CATALOG & BRANCHES TAB */}
          {tab === 'catalog' && (
            <div className="space-y-6">
              <form
                onSubmit={handleCreateProduct}
                className="flex flex-wrap items-end gap-3 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm"
              >
                <div className="min-w-[200px] flex-1">
                  <label className="text-xs font-semibold text-gray-600">New Product Name</label>
                  <input
                    value={newProdName}
                    onChange={(e) => setNewProdName(e.target.value)}
                    placeholder="e.g. Lagos Linen Overshirt"
                    className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
                  />
                </div>
                <div className="w-36">
                  <label className="text-xs font-semibold text-gray-600">Category</label>
                  <select
                    value={newProdCat}
                    onChange={(e) => setNewProdCat(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
                  >
                    <option>Apparel</option>
                    <option>Tech</option>
                    <option>Accessories</option>
                    <option>Footwear</option>
                  </select>
                </div>
                <div className="w-36">
                  <label className="text-xs font-semibold text-gray-600">Price (₦)</label>
                  <input
                    type="number"
                    value={newProdPrice}
                    onChange={(e) => setNewProdPrice(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B0F17] px-4 py-2.5 text-xs font-bold text-white"
                >
                  <Plus className="h-4 w-4" />
                  Add Product
                </button>
              </form>

              <div className="grid gap-4 md:grid-cols-2">
                {products.map((p) => (
                  <div key={p.id} className="flex gap-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
                    <img
                      src={p.image_url}
                      alt={p.name}
                      className="h-24 w-28 shrink-0 rounded-xl object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-heading text-sm font-bold text-gray-900">{p.name}</p>
                          <p className="font-mono text-xs text-gray-500">
                            {p.sku} · {p.category} · Reserved: {p.reserved_stock}
                          </p>
                        </div>
                        <span className="font-mono text-sm font-extrabold text-blue-700">
                          {formatNaira(p.price_ngn)}
                        </span>
                      </div>

                      <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                        {([
                          ['stock_lekki', 'Lekki'],
                          ['stock_ikeja', 'Ikeja'],
                          ['stock_abuja', 'Abuja'],
                        ] as const).map(([field, label]) => (
                          <div key={field} className="rounded-lg border border-gray-200 bg-gray-50 p-1.5 text-center">
                            <p className="text-[10px] font-bold uppercase text-gray-500">{label}</p>
                            <div className="mt-1 flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleBumpStock(p, field, -1)}
                                className="h-5 w-5 rounded bg-white text-xs font-bold ring-1 ring-gray-200"
                              >
                                -
                              </button>
                              <span className="font-mono font-bold">{p[field]}</span>
                              <button
                                type="button"
                                onClick={() => handleBumpStock(p, field, 1)}
                                className="h-5 w-5 rounded bg-white text-xs font-bold ring-1 ring-gray-200"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SECURITY & SETTINGS TAB */}
          {tab === 'security' && (
            <div className="space-y-6">
              {/* Direct Real WhatsApp Multi-Device QR & Pairing Studio */}
              <div className="rounded-3xl border border-[#2563EB]/40 bg-white p-5 shadow-sm sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
                  <div>
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-[#2563EB]/15 px-3 py-1 text-[11px] font-bold uppercase text-[#1D4ED8]">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          liveWa?.status === 'connected' ? 'bg-[#2563EB] animate-pulse' : 'bg-amber-400'
                        }`}
                      />
                      {liveWa?.status === 'connected' ? 'LIVE ON REAL WHATSAPP' : `STATUS: ${(liveWa?.status || 'disconnected').toUpperCase()}`}
                    </div>
                    <h2 className="mt-2 font-heading text-lg font-extrabold text-[#111827]">
                      Connect Your Real WhatsApp Number (Direct Linked Device)
                    </h2>
                    <p className="text-xs text-gray-600">
                      Zero Meta Business approval or sandbox needed. Buyers text your real WhatsApp and YoSell replies, quotes, blocks screenshots, and sends QR receipts automatically.
                    </p>
                  </div>
                  {liveWa?.status === 'connected' && (
                    <button
                      type="button"
                      disabled={waBusy}
                      onClick={handleDisconnectLiveWa}
                      className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-4 py-2 text-xs font-bold text-red-700 hover:bg-red-100"
                    >
                      <Unlink className="h-3.5 w-3.5" />
                      Disconnect
                    </button>
                  )}
                </div>

                {liveWa?.lastError && (
                  <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900">
                    {liveWa.lastError}
                  </div>
                )}

                {liveWa?.status === 'connected' ? (
                  <div className="mt-5 grid gap-4 sm:grid-cols-3">
                    <div className="rounded-2xl border border-[#2563EB]/30 bg-[#2563EB]/[0.06] p-4">
                      <p className="text-[11px] font-bold uppercase text-gray-500">Linked Phone</p>
                      <p className="mt-1 font-mono text-base font-extrabold text-[#111827]">
                        {liveWa.connectedPhone || 'Linked'}
                      </p>
                      <p className="text-xs text-gray-600">{liveWa.connectedName}</p>
                    </div>
                    <div className="rounded-2xl border border-gray-200 bg-gray-50 p-4">
                      <p className="text-[11px] font-bold uppercase text-gray-500">Live Traffic</p>
                      <p className="mt-1 font-mono text-base font-extrabold text-[#111827]">
                        {liveWa.inboundCount} in · {liveWa.outboundCount} out
                      </p>
                      <p className="text-xs text-gray-600">Auto-sends PNG QR receipts on payment</p>
                    </div>
                    <div className="flex flex-col justify-center rounded-2xl border border-gray-200 bg-gray-50 p-4">
                      <button
                        type="button"
                        onClick={() => api.sendTestWhatsApp(liveWa.connectedPhone || testWaPhone).then(() => notify('Live WhatsApp test ping sent to your phone!'))}
                        className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#2563EB] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#1D4ED8]"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Ping My WhatsApp Now
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-5 grid gap-6 md:grid-cols-2">
                    {/* Option 1: QR Code Scan */}
                    <div className="flex flex-col items-center justify-center rounded-2xl border border-gray-200 bg-[#fcfcfc] p-5 text-center">
                      {liveWa?.qrCodeDataUrl ? (
                        <>
                          <img
                            src={liveWa.qrCodeDataUrl}
                            alt="Scan with WhatsApp Linked Devices"
                            className="h-52 w-52 rounded-2xl border border-gray-200 bg-white p-2 shadow-sm"
                          />
                          <p className="mt-3 text-xs font-semibold text-[#111827]">
                            Open WhatsApp → Settings → Linked Devices → Link a Device → Scan QR
                          </p>
                        </>
                      ) : (
                        <>
                          <QrCode className="h-12 w-12 text-[#2563EB]" />
                          <p className="mt-2 font-heading text-sm font-bold text-[#111827]">
                            Method 1: Instant QR Scan
                          </p>
                          <p className="mt-1 text-xs text-gray-500">
                            Generates a live WhatsApp Web Multi-Device QR code right here.
                          </p>
                          <button
                            type="button"
                            disabled={waBusy}
                            onClick={() => handleConnectLiveWa(false)}
                            className="mt-4 rounded-full bg-[#2563EB] px-6 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#1D4ED8] disabled:opacity-50"
                          >
                            {waBusy || liveWa?.status === 'connecting' ? 'Generating QR…' : 'Generate WhatsApp QR Code'}
                          </button>
                        </>
                      )}
                    </div>

                    {/* Option 2: 8-Digit Phone Pairing Code */}
                    <div className="flex flex-col justify-center rounded-2xl border border-gray-200 bg-[#fcfcfc] p-5">
                      <div className="flex items-center gap-2 text-sm font-bold text-[#111827]">
                        <Phone className="h-4 w-4 text-[#2563EB]" />
                        Method 2: 8-Digit Phone Pairing Code (Same Phone!)
                      </div>
                      <p className="mt-1 text-xs text-gray-600">
                        Only have one phone? Enter your WhatsApp number (e.g. <code className="font-mono">0809...</code> or <code className="font-mono">234809...</code>) and type the 8-digit code in Linked Devices → Link with phone number instead.
                      </p>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <input
                          value={pairingPhone}
                          onChange={(e) => setPairingPhone(e.target.value)}
                          placeholder="e.g. 2348095550142"
                          className="min-w-[160px] flex-1 rounded-xl border border-gray-200 bg-white px-3.5 py-2 font-mono text-sm"
                        />
                        <button
                          type="button"
                          disabled={waBusy || !pairingPhone.trim()}
                          onClick={() => handleConnectLiveWa(true)}
                          className="rounded-full bg-[#0b1220] px-5 py-2 text-xs font-bold text-white hover:bg-gray-800 disabled:opacity-40"
                        >
                          Get Pairing Code
                        </button>
                      </div>
                      {liveWa?.pairingCode && (
                        <div className="mt-4 rounded-xl border border-[#2563EB] bg-[#2563EB]/10 p-3 text-center">
                          <p className="text-[11px] font-bold uppercase text-[#1D4ED8]">Enter on WhatsApp Phone</p>
                          <p className="mt-1 font-mono text-2xl font-extrabold tracking-[0.2em] text-[#111827]">
                            {liveWa.pairingCode}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {integrations && (
                <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-heading text-base font-bold text-gray-900">
                      Live Production Gateway Readiness
                    </h2>
                    <div className="flex flex-wrap gap-2 font-mono text-[11px] text-gray-500">
                      <span>Meta: {integrations.publicBaseUrl}/api/webhooks/whatsapp</span>
                      <span>· Twilio: {integrations.publicBaseUrl}/api/webhooks/twilio-whatsapp</span>
                    </div>
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {([
                      ['Direct Linked WhatsApp', integrations.liveWhatsAppBridge],
                      ['Meta WhatsApp Cloud', integrations.whatsappCloudApi],
                      ['Twilio WA Sandbox', integrations.twilioWhatsApp],
                      ['Paystack Webhooks', integrations.paystack],
                      ['Monnify Virtual Accts', integrations.monnify],
                      ['Pidgin/English AI', integrations.llmParser],
                    ] as const).map(([label, item]) => (
                      <div key={label} className="rounded-xl border border-gray-200 bg-gray-50/70 p-3.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-gray-900">{label}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              item.mode === 'live'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {item.mode}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[11px] leading-relaxed text-gray-600">{item.description}</p>
                        {item.missingEnvVars.length > 0 && (
                          <p className="mt-2 font-mono text-[10px] text-gray-500">
                            Need: {item.missingEnvVars.join(', ')}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid gap-6 lg:grid-cols-12">
                <div className="space-y-6 lg:col-span-7">
                  <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                    <h2 className="flex items-center gap-2 font-heading text-base font-bold text-gray-900">
                      <ShieldAlert className="h-4 w-4 text-blue-600" />
                      Cryptographic Webhook Audit Trail
                    </h2>
                    <div className="mt-4 space-y-2.5">
                      {webhookLogs.map((ev) => (
                        <div key={ev.id} className="rounded-xl border border-gray-200 bg-gray-50/70 p-3 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono font-bold text-gray-900">
                              #{ev.id} · {ev.provider.toUpperCase()} · {ev.order_code || 'N/A'} ·{' '}
                              {formatNaira(ev.amount_ngn)}
                            </span>
                            <StatusBadge status={ev.verification_status} />
                          </div>
                          <p className="mt-1 text-gray-600">{ev.reason}</p>
                          <p className="mt-1 font-mono text-[10px] text-gray-400">
                            Ref: {ev.payment_ref || 'None'} · Sig Valid: {ev.signature_valid ? 'TRUE' : 'FALSE'} ·{' '}
                            {formatShortDate(ev.created_at)}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h2 className="font-heading text-base font-bold text-gray-900">
                        WhatsApp Outbox ({outbox.length})
                      </h2>
                      <form onSubmit={handleSendTestPing} className="flex flex-wrap items-center gap-2">
                        <input
                          value={testWaPhone}
                          onChange={(e) => setTestWaPhone(e.target.value)}
                          placeholder="+234 809..."
                          className="w-40 rounded-lg border border-gray-200 px-2.5 py-1.5 font-mono text-xs"
                        />
                        <button
                          type="submit"
                          disabled={sendingPing}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#0f172a] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1e293b] disabled:opacity-50"
                        >
                          <Send className="h-3 w-3" />
                          {sendingPing ? 'Sending…' : 'Test WhatsApp Ping'}
                        </button>
                      </form>
                    </div>
                    <div className="mt-3 space-y-2">
                      {outbox.length === 0 ? (
                        <p className="text-xs text-gray-500">
                          No outbound WhatsApp messages queued yet. Send a message in Live Sandbox to inspect Meta Graph API payloads.
                        </p>
                      ) : (
                        outbox.slice(0, 8).map((ob) => (
                          <div key={ob.id} className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono font-bold text-gray-900">
                                → {ob.to_phone} · {ob.message_kind}
                              </span>
                              <span className="rounded-full bg-blue-100 px-2 py-0.5 font-mono text-[10px] font-bold text-blue-800">
                                {ob.delivery_mode} ({ob.status})
                              </span>
                            </div>
                            <p className="mt-1 line-clamp-2 font-mono text-[10px] text-gray-500">
                              {ob.payload_json}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                {merchant && (
                  <form
                    onSubmit={handleSaveSettings}
                    className="h-fit space-y-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm lg:col-span-5"
                  >
                    <h2 className="font-heading text-base font-bold text-gray-900">
                      Direct Settlement &amp; Zone Fees
                    </h2>
                    <div>
                      <label className="text-xs font-semibold text-gray-600">Settlement Provider</label>
                      <select
                        value={merchant.settlement_provider}
                        onChange={(e) =>
                          setMerchant({ ...merchant, settlement_provider: e.target.value as PaymentProvider })
                        }
                        className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
                      >
                        <option value="monnify">Monnify (Moniepoint Virtual Accounts)</option>
                        <option value="paystack">Paystack (Wema Virtual Accounts)</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-semibold text-gray-600">Bank Name</label>
                        <input
                          value={merchant.bank_name}
                          onChange={(e) => setMerchant({ ...merchant, bank_name: e.target.value })}
                          className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-gray-600">Account Number</label>
                        <input
                          value={merchant.account_number}
                          onChange={(e) => setMerchant({ ...merchant, account_number: e.target.value })}
                          className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 font-mono text-sm"
                        />
                      </div>
                    </div>
                    <div className="space-y-2 border-t border-gray-100 pt-3">
                      <p className="text-xs font-bold uppercase tracking-wider text-gray-500">
                        Branch Delivery Fees (₦)
                      </p>
                      {branches.map((b, idx) => (
                        <div key={b.id} className="flex items-center justify-between gap-2">
                          <span className="text-sm text-gray-700">{b.name}</span>
                          <input
                            type="number"
                            value={b.delivery_fee_ngn}
                            onChange={(e) => {
                              const copy = [...branches];
                              copy[idx] = { ...b, delivery_fee_ngn: Number(e.target.value) };
                              setBranches(copy);
                            }}
                            className="w-28 rounded-lg border border-gray-200 px-2.5 py-1.5 text-right font-mono text-sm"
                          />
                        </div>
                      ))}
                    </div>
                    <button
                      type="submit"
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B0F17] px-4 py-2.5 text-sm font-bold text-white hover:bg-gray-800"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Save Merchant Config
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}

          {/* ==================== STATUS STUDIO (9:16 POSTERS + 5-LANGUAGE AI CAPTIONS) ==================== */}
          {tab === 'status' && (
            <StatusStudio merchant={merchant} products={products} onNotify={notify} />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-gray-200 bg-white/95 backdrop-blur-md lg:hidden">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[10px] font-bold ${
                active ? 'text-blue-700' : 'text-gray-500'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
