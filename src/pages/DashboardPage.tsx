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
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowUp,
  Bell,
  Bot,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  Globe,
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

  const workspaceNav: Array<{ id: Tab; label: string; icon: typeof LayoutDashboard; dot?: boolean }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'orders', label: 'Orders & Dispatch', icon: ShoppingBag },
    { id: 'inbox', label: 'Inbox & Takeover', icon: Inbox, dot: conversations.length > 0 },
    { id: 'catalog', label: 'Catalog & Branches', icon: Package },
    { id: 'status', label: 'Status Studio', icon: Sparkles },
  ];
  const manageNav: Array<{ id: Tab; label: string; icon: typeof LayoutDashboard; dot?: boolean }> = [
    { id: 'security', label: 'WhatsApp & Settings', icon: Settings, dot: liveWa?.status === 'connected' },
  ];

  const revValues = (dashboard?.revenueSeries || []).map((r) => r.verifiedNgn);
  const maxRev = Math.max(1, ...revValues);
  const conversionGauge = Math.min(100, Math.max(0, Math.round(dashboard?.kpis.conversionRate || 0)));

  return (
    <div className="flex min-h-screen bg-[#F4F6F5] text-[#0F172A] overflow-x-clip">
      {/* Desktop Obsidian Sidebar (Curve-inspired, sticky full-height) */}
      <aside className="hidden lg:flex sticky top-0 h-screen w-[252px] shrink-0 flex-col justify-between bg-[#0A0A0A] text-white border-r border-white/10 overflow-y-auto">
        <div className="p-4 space-y-5">
          {/* Brand Lockup */}
          <Link to="/" className="flex items-center gap-2.5 px-2 pt-1 group">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#2563EB] text-white font-black text-base shadow-sm">
              Y
            </div>
            <span className="font-heading text-xl font-extrabold tracking-tight text-white">
              yosell<span className="text-[#3B82F6]">.</span>
            </span>
          </Link>

          {/* Workspace / Store Pill */}
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#141414] px-3 py-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <Globe className="h-4 w-4 text-[#60A5FA] shrink-0" />
              <span className="truncate text-xs font-semibold text-white/90">
                {merchant?.name || 'Your Store'}
              </span>
            </div>
            <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-[#60A5FA] shrink-0">
              {merchant?.plan || 'starter'}
            </span>
          </div>

          {/* WORKSPACE Section */}
          <div>
            <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-500">
              Workspace
            </p>
            <nav className="space-y-1">
              {workspaceNav.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-[13px] font-semibold transition ${
                      active
                        ? 'bg-[#2563EB] text-white font-bold shadow-[0_6px_20px_-4px_rgba(37,99,235,0.55)]'
                        : 'text-neutral-300 hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-white' : 'text-neutral-400'}`} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.dot && !active && (
                      <span className="h-1.5 w-1.5 rounded-full bg-[#3B82F6]" />
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* MANAGE Section */}
          <div>
            <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-500">
              Manage
            </p>
            <nav className="space-y-1">
              {manageNav.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-[13px] font-semibold transition ${
                      active
                        ? 'bg-[#2563EB] text-white font-bold shadow-[0_6px_20px_-4px_rgba(37,99,235,0.55)]'
                        : 'text-neutral-300 hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-white' : 'text-neutral-400'}`} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.dot && !active && (
                      <span className="h-1.5 w-1.5 rounded-full bg-[#3B82F6]" />
                    )}
                  </button>
                );
              })}
              {user?.role === 'super_admin' && (
                <Link
                  to="/admin"
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-semibold text-neutral-300 hover:bg-white/[0.06] hover:text-white transition"
                >
                  <ShieldCheck className="h-4 w-4 text-[#60A5FA]" />
                  Founder Admin
                </Link>
              )}
              {merchant && user && (
                <div className="px-2 pt-2">
                  <select
                    value={merchant.plan || 'starter'}
                    onChange={async (e) => {
                      const nextPlan = e.target.value as PlanId;
                      await api.upgradePlan(nextPlan);
                      await refreshAuth();
                      await loadAll();
                      notify(`Switched plan to ${nextPlan.toUpperCase()}`);
                    }}
                    className="w-full rounded-xl border border-white/10 bg-[#141414] px-2.5 py-2 font-mono text-[11px] text-neutral-200 focus:border-[#2563EB] focus:outline-none"
                  >
                    <option value="starter">Starter (₦0/mo · 1.0%)</option>
                    <option value="growth">Growth (₦12.5k · 0.5%)</option>
                    <option value="scale">Scale (₦35k · 0.25%)</option>
                  </select>
                </div>
              )}
            </nav>
          </div>

          {/* RESOURCES Section */}
          <div>
            <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-500">
              Resources
            </p>
            <div className="space-y-1">
              <Link
                to={`/shop/${merchant?.slug || ''}`}
                className="flex items-center justify-between rounded-xl px-3 py-2 text-[13px] font-semibold text-neutral-300 hover:bg-white/[0.06] hover:text-white transition"
              >
                <span className="flex items-center gap-3">
                  <Store className="h-4 w-4 text-neutral-400" />
                  WhatsApp Shop
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-neutral-500" />
              </Link>
              <Link
                to="/onboarding"
                className="flex items-center justify-between rounded-xl px-3 py-2 text-[13px] font-semibold text-neutral-300 hover:bg-white/[0.06] hover:text-white transition"
              >
                <span className="flex items-center gap-3">
                  <Sparkles className="h-4 w-4 text-neutral-400" />
                  Setup Wizard
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-neutral-500" />
              </Link>
            </div>
          </div>
        </div>

        {/* Bottom Profile Bar */}
        <div className="border-t border-white/10 p-4">
          {user ? (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#2563EB] to-sky-400 text-xs font-black text-white shrink-0">
                  {(user.full_name || user.email || 'M').slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-white">{user.full_name || 'Merchant'}</p>
                  <p className="truncate text-[10px] text-neutral-400">Account owner</p>
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  navigate('/');
                }}
                className="rounded-lg p-2 text-neutral-400 hover:bg-white/10 hover:text-rose-400 transition"
                title="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              className="flex w-full items-center justify-center rounded-xl bg-[#2563EB] py-2.5 text-xs font-extrabold text-white hover:bg-[#1D4ED8]"
            >
              Sign In / Switch Store
            </Link>
          )}
        </div>
      </aside>

      {/* Mobile Slide-Over Obsidian Drawer */}
      {mobileMenu && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" onClick={() => setMobileMenu(false)} />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col justify-between bg-[#0A0A0A] text-white p-4 shadow-2xl overflow-y-auto">
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <span className="font-heading text-xl font-extrabold text-white">
                  yosell<span className="text-[#3B82F6]">.</span>
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenu(false)}
                  className="rounded-lg p-1.5 text-neutral-400 hover:bg-white/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="space-y-1">
                {[...workspaceNav, ...manageNav].map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setTab(item.id);
                        setMobileMenu(false);
                      }}
                      className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold ${
                        active ? 'bg-[#2563EB] text-white font-bold' : 'text-neutral-300 hover:bg-white/10'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="border-t border-white/10 pt-3 space-y-2">
              <Link
                to={`/shop/${merchant?.slug || ''}`}
                onClick={() => setMobileMenu(false)}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 py-2 text-xs font-bold text-white"
              >
                <Store className="h-3.5 w-3.5 text-[#60A5FA]" /> Open WhatsApp Shop
              </Link>
              {user && (
                <button
                  type="button"
                  onClick={async () => {
                    await logout();
                    navigate('/');
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-500/15 py-2 text-xs font-bold text-rose-300"
                >
                  <LogOut className="h-3.5 w-3.5" /> Sign Out
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact Mobile Top Bar (Desktop stays pure Curve minimal canvas!) */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-black/5 bg-white/95 backdrop-blur-md px-4 lg:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenu(true)}
              className="rounded-xl bg-[#2563EB] p-2 text-white"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="truncate font-heading text-sm font-extrabold text-[#0A0A0A]">
              {merchant?.name || 'YoSell'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('security')}
              className={`rounded-xl px-2.5 py-1.5 text-[11px] font-bold ${
                liveWa?.status === 'connected'
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-[#0A0A0A] text-white'
              }`}
            >
              {liveWa?.status === 'connected' ? 'WA Live' : 'Link WA'}
            </button>
            <button
              type="button"
              onClick={() => loadAll()}
              className="rounded-xl border border-black/10 bg-white p-1.5 text-slate-700"
              aria-label="Refresh"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        </header>

        {toast && (
          <div className="mx-4 mt-4 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-950 sm:mx-6">
            <span>{toast}</span>
            <button type="button" onClick={() => setToast(null)} className="text-xs font-bold">
              Dismiss
            </button>
          </div>
        )}

        <main className="flex-1 p-4 pb-24 sm:p-6 lg:p-7 lg:pb-10 space-y-6">
          {/* OVERVIEW TAB — Curve Obsidian-Lime Aesthetic */}
          {tab === 'overview' && dashboard && (
            <div className="space-y-6">
              {/* Top Hero Banner Card (Exact Curve Dark Glowing Banner + Circular Gauge + Lime Bell) */}
              <div className="relative overflow-hidden rounded-2xl bg-[#080909] p-6 sm:p-8 text-white shadow-xl border border-black/10">
                {/* Ambient Vertical Equalizer Glow */}
                <div
                  className="pointer-events-none absolute inset-0 opacity-65"
                  style={{
                    background:
                      'radial-gradient(circle at 82% 55%, rgba(37,99,235,0.62) 0%, rgba(56,189,248,0.22) 34%, rgba(8,9,9,0) 68%), repeating-linear-gradient(90deg, rgba(255,255,255,0.035) 0px, rgba(255,255,255,0.035) 2px, transparent 2px, transparent 7px)',
                  }}
                />
                <div className="relative z-10 flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-2.5 max-w-xl">
                    <div className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-300">
                      <Globe className="h-3.5 w-3.5 text-[#60A5FA]" />
                      <span>Workspace overview · {merchant?.name || 'YoSell Store'}</span>
                    </div>
                    <h1 className="font-heading text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
                      Your workspace, at a glance.
                    </h1>
                    <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed">
                      Follow your WhatsApp orders, bank-verified settlements, and real-time branch stock across{' '}
                      {merchant?.bank_name || 'your bank'} ({merchant?.account_number || 'Direct Settlement'}).
                    </p>
                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => (liveWa?.status === 'connected' ? setTab('security') : handleConnectLiveWa(false))}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#1D4ED8] transition"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        {liveWa?.status === 'connected'
                          ? `WhatsApp Live (${liveWa.connectedPhone || 'Connected'})`
                          : 'Link Real WhatsApp QR'}
                      </button>
                      <Link
                        to={`/shop/${merchant?.slug || ''}`}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/15 transition"
                      >
                        Open WhatsApp Shop <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>

                  {/* Right Circular Gauge + Lime Notification Bell */}
                  <div className="flex items-center justify-between sm:justify-end gap-5 shrink-0">
                    <div className="relative flex flex-col items-center">
                      <span className="text-[11px] font-semibold text-neutral-300 mb-1">Conversion %</span>
                      <div className="relative flex h-28 w-28 sm:h-32 sm:w-32 items-center justify-center rounded-full border border-dashed border-white/25 bg-black/35">
                        <div className="text-center">
                          <div className="font-mono text-3xl sm:text-4xl font-black tracking-tight text-white">
                            {conversionGauge}%
                          </div>
                          <div className="text-[10px] font-bold text-[#60A5FA]">Verified</div>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => loadAll()}
                      className="self-start flex h-10 w-10 items-center justify-center rounded-xl bg-[#2563EB] text-white shadow-lg hover:bg-[#1D4ED8] transition"
                      title="Refresh live workspace"
                    >
                      <Bell className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Performance Section Header */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h2 className="font-heading text-base font-extrabold text-[#0A0A0A]">Performance</h2>
                  <span className="rounded-full bg-black/5 px-2.5 py-0.5 text-[11px] font-semibold text-neutral-600">
                    Live verified data
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => loadAll()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-black/10 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> 7 days
                </button>
              </div>

              {/* 4 Curve-Style Bracketed KPI Cards */}
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {/* Card 1: Verified Revenue + Mini Bar Chart */}
                <div className="relative rounded-2xl border border-black/[0.07] bg-gradient-to-b from-[#ECFDF3] via-white to-white p-5 shadow-xs">
                  <span className="pointer-events-none absolute top-0 left-0 h-3 w-3 border-t-2 border-l-2 border-neutral-400/70 rounded-tl-md" />
                  <span className="pointer-events-none absolute top-0 right-0 h-3 w-3 border-t-2 border-r-2 border-neutral-400/70 rounded-tr-md" />
                  <span className="pointer-events-none absolute bottom-0 left-0 h-3 w-3 border-b-2 border-l-2 border-neutral-400/70 rounded-bl-md" />
                  <span className="pointer-events-none absolute bottom-0 right-0 h-3 w-3 border-b-2 border-r-2 border-neutral-400/70 rounded-br-md" />

                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-600 text-white">
                        <CheckCircle2 className="h-4 w-4" />
                      </span>
                      <span className="text-xs font-bold text-neutral-800">Verified Revenue</span>
                    </div>
                    <span className="rounded-md bg-emerald-700 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                      {dashboard.kpis.conversionRate}%
                    </span>
                  </div>
                  <div className="mt-4 flex items-end justify-between">
                    <div>
                      <p className="font-mono text-2xl font-black text-[#0A0A0A] tabular-nums">
                        {formatNaira(dashboard.kpis.verifiedRevenueNgn)}
                      </p>
                      <p className="text-[11px] text-neutral-500 mt-0.5">Bank webhook settled</p>
                    </div>
                    <ArrowUp className="h-4 w-4 text-emerald-700" />
                  </div>
                  <div className="mt-4 flex items-end gap-1 h-10">
                    {(revValues.length > 0 ? revValues : [12, 24, 18, 30, 22, 35, 28]).map((v, idx, arr) => (
                      <div
                        key={idx}
                        className={`flex-1 rounded-t-sm ${idx === arr.length - 1 ? 'bg-amber-400' : 'bg-emerald-600/35'}`}
                        style={{ height: `${Math.max(18, Math.round((v / maxRev) * 100))}%` }}
                      />
                    ))}
                  </div>
                </div>

                {/* Card 2: Awaiting Transfer + Blue Bar Strips */}
                <div className="relative rounded-2xl border border-black/[0.07] bg-gradient-to-b from-[#EFF6FF] via-white to-white p-5 shadow-xs">
                  <span className="pointer-events-none absolute top-0 left-0 h-3 w-3 border-t-2 border-l-2 border-neutral-400/70 rounded-tl-md" />
                  <span className="pointer-events-none absolute top-0 right-0 h-3 w-3 border-t-2 border-r-2 border-neutral-400/70 rounded-tr-md" />
                  <span className="pointer-events-none absolute bottom-0 left-0 h-3 w-3 border-b-2 border-l-2 border-neutral-400/70 rounded-bl-md" />
                  <span className="pointer-events-none absolute bottom-0 right-0 h-3 w-3 border-b-2 border-r-2 border-neutral-400/70 rounded-br-md" />

                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-white">
                        <ShoppingBag className="h-4 w-4" />
                      </span>
                      <span className="text-xs font-bold text-neutral-800">Pending Transfers</span>
                    </div>
                    <span className="rounded-md bg-emerald-700 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                      15m lock
                    </span>
                  </div>
                  <div className="mt-4 flex items-end justify-between">
                    <div>
                      <p className="font-mono text-2xl font-black text-[#0A0A0A] tabular-nums">
                        {formatNaira(dashboard.kpis.pendingValueNgn)}
                      </p>
                      <p className="text-[11px] text-neutral-500 mt-0.5">Awaiting virtual bank alert</p>
                    </div>
                    <ArrowUp className="h-4 w-4 text-blue-600" />
                  </div>
                  <div className="mt-4 flex items-center gap-1 h-10">
                    {Array.from({ length: 18 }).map((_, i) => (
                      <div key={i} className="h-6 flex-1 rounded-xs bg-blue-600/80" />
                    ))}
                  </div>
                </div>

                {/* Card 3: Fake Alerts Blocked + Orange Sparkline */}
                <div className="relative rounded-2xl border border-black/[0.07] bg-gradient-to-b from-[#FFF7ED] via-white to-white p-5 shadow-xs">
                  <span className="pointer-events-none absolute top-0 left-0 h-3 w-3 border-t-2 border-l-2 border-neutral-400/70 rounded-tl-md" />
                  <span className="pointer-events-none absolute top-0 right-0 h-3 w-3 border-t-2 border-r-2 border-neutral-400/70 rounded-tr-md" />
                  <span className="pointer-events-none absolute bottom-0 left-0 h-3 w-3 border-b-2 border-l-2 border-neutral-400/70 rounded-bl-md" />
                  <span className="pointer-events-none absolute bottom-0 right-0 h-3 w-3 border-b-2 border-r-2 border-neutral-400/70 rounded-br-md" />

                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-orange-600 text-white">
                        <ShieldAlert className="h-4 w-4" />
                      </span>
                      <span className="text-xs font-bold text-neutral-800">Fake Alerts Blocked</span>
                    </div>
                    <span className="rounded-md bg-emerald-700 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                      HMAC
                    </span>
                  </div>
                  <div className="mt-4 flex items-end justify-between">
                    <div>
                      <p className="font-mono text-2xl font-black text-[#0A0A0A] tabular-nums">
                        {dashboard.kpis.fakeAlertsBlocked}
                      </p>
                      <p className="text-[11px] text-neutral-500 mt-0.5">Screenshot Shield active</p>
                    </div>
                    <ArrowUp className="h-4 w-4 text-orange-600" />
                  </div>
                  <svg viewBox="0 0 180 40" className="mt-4 h-10 w-full">
                    <polyline
                      fill="none"
                      stroke="#EA580C"
                      strokeWidth="2.2"
                      points="0,30 20,26 38,34 56,14 78,24 98,18 118,26 138,12 158,28 180,10"
                    />
                  </svg>
                </div>

                {/* Card 4: PIN-Confirmed Deliveries + Activity Pulse Grid */}
                <div className="relative rounded-2xl border border-black/[0.07] bg-gradient-to-b from-[#ECFDF5] via-white to-white p-5 shadow-xs">
                  <span className="pointer-events-none absolute top-0 left-0 h-3 w-3 border-t-2 border-l-2 border-neutral-400/70 rounded-tl-md" />
                  <span className="pointer-events-none absolute top-0 right-0 h-3 w-3 border-t-2 border-r-2 border-neutral-400/70 rounded-tr-md" />
                  <span className="pointer-events-none absolute bottom-0 left-0 h-3 w-3 border-b-2 border-l-2 border-neutral-400/70 rounded-bl-md" />
                  <span className="pointer-events-none absolute bottom-0 right-0 h-3 w-3 border-b-2 border-r-2 border-neutral-400/70 rounded-br-md" />

                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500 text-white">
                        <Activity className="h-4 w-4" />
                      </span>
                      <span className="text-xs font-bold text-neutral-800">PIN Deliveries</span>
                    </div>
                    <span className="rounded-md bg-emerald-700 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                      {dashboard.kpis.deliveredCount}/{dashboard.kpis.totalOrders}
                    </span>
                  </div>
                  <div className="mt-4 grid grid-cols-10 gap-1">
                    {Array.from({ length: 30 }).map((_, idx) => {
                      const level = (idx * 7 + dashboard.kpis.totalOrders) % 4;
                      const cls =
                        level === 3
                          ? 'bg-emerald-700'
                          : level === 2
                          ? 'bg-emerald-500'
                          : level === 1
                          ? 'bg-emerald-200'
                          : 'bg-neutral-200/80';
                      return <div key={idx} className={`h-2.5 rounded-[2px] ${cls}`} />;
                    })}
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[10px] text-neutral-500">
                    <span>Zero disputed handovers</span>
                    <span className="font-mono font-bold text-emerald-700">100% PIN</span>
                  </div>
                </div>
              </div>

              {/* Bottom 2-Column Activity Panels (Curve Website Activity + Endpoint Activity Layout) */}
              <div className="grid gap-5 lg:grid-cols-2 min-w-0">
                {/* Left: Recent Orders Activity */}
                <div className="min-w-0 overflow-hidden rounded-2xl border border-black/[0.07] bg-white p-4 sm:p-5 shadow-xs">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="font-heading text-sm font-extrabold text-[#0A0A0A]">Order activity</h3>
                      <p className="text-xs text-neutral-500">Most recent WhatsApp &amp; shop orders.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab('orders')}
                      className="inline-flex items-center gap-1 text-xs font-bold text-neutral-800 hover:text-black"
                    >
                      View all <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {dashboard.recentOrders.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-neutral-200 p-6 text-center text-xs text-neutral-500">
                      No orders yet. Share your WhatsApp Shop link to receive your first verified order.
                    </div>
                  ) : (
                    <div className="divide-y divide-neutral-100">
                      {dashboard.recentOrders.slice(0, 5).map((o) => (
                        <Link
                          key={o.id}
                          to={`/receipt/${o.order_code}`}
                          className="flex items-center justify-between gap-2 py-3 hover:bg-neutral-50/80 rounded-lg px-2 -mx-2 transition"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-neutral-900">
                              {o.order_code} · {o.customer_name || 'Buyer'}
                            </p>
                            <p className="truncate text-[11px] text-neutral-500">{o.branch_name}</p>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <StatusBadge status={o.status} />
                            <span className="font-mono text-xs font-bold text-neutral-900">
                              {formatNaira(o.total_ngn)}
                            </span>
                            <ChevronRight className="h-3.5 w-3.5 text-neutral-400" />
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>

                {/* Right: Branch & Settlement Health */}
                <div className="min-w-0 overflow-hidden rounded-2xl border border-black/[0.07] bg-white p-4 sm:p-5 shadow-xs">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="font-heading text-sm font-extrabold text-[#0A0A0A]">Branch &amp; stock activity</h3>
                      <p className="text-xs text-neutral-500">Live branch revenue and low-stock monitors.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab('catalog')}
                      className="inline-flex items-center gap-1 text-xs font-bold text-neutral-800 hover:text-black"
                    >
                      View all <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="divide-y divide-neutral-100">
                    {dashboard.branchBreakdown.map((b) => (
                      <div key={b.branch} className="flex items-center justify-between gap-2 py-3">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-neutral-900">{b.branch}</p>
                          <p className="text-[11px] text-neutral-500">{b.orders} verified order(s)</p>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                            ✓ Active
                          </span>
                          <span className="font-mono text-xs font-bold text-neutral-900">
                            {formatNaira(b.revenueNgn)}
                          </span>
                        </div>
                      </div>
                    ))}
                    {dashboard.lowStockAlerts.slice(0, 3).map((a) => (
                      <div key={a.id} className="flex items-center justify-between gap-2 py-3">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-neutral-900">{a.name}</p>
                          <p className="font-mono text-[10px] text-neutral-500">
                            LKK:{a.stock_lekki} · IKJ:{a.stock_ikeja} · ABJ:{a.stock_abuja}
                          </p>
                        </div>
                        <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-700 shrink-0">
                          • Low stock
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 7-Day Settlement Revenue Bar Chart */}
              <div className="min-w-0 overflow-hidden rounded-2xl border border-black/[0.07] bg-white p-4 sm:p-5 shadow-xs">
                <h2 className="font-heading text-sm font-extrabold text-[#0A0A0A]">
                  7-Day Verified Settlement Revenue (₦)
                </h2>
                <div className="mt-4 h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dashboard.revenueSeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                      <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#6B7280' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#6B7280' }} axisLine={false} tickLine={false} />
                      <Tooltip formatter={(val: number) => formatNaira(val)} />
                      <Bar dataKey="verifiedNgn" fill="#0A0A0A" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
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
                          <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Awaiting Verified Bank Webhook ({o.payment_provider.toUpperCase()})
                          </span>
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

      {/* Mobile Obsidian Bottom Navigation Bar */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-white/10 bg-[#0A0A0A]/95 backdrop-blur-md lg:hidden">
        {[...workspaceNav, ...manageNav].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[10px] font-bold transition ${
                active ? 'text-[#60A5FA]' : 'text-neutral-400'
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
