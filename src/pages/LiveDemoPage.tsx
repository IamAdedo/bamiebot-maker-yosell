import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Bot,
  Camera,
  CheckCheck,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  KeyRound,
  ListChecks,
  PauseCircle,
  PlayCircle,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Truck,
  UserCheck,
  X,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { StatusBadge } from '../components/StatusBadge';
import { api, type ChatMessage, type Order, type Product, type WebhookEvent } from '../lib/api';
import { formatNaira, formatTimeAgo, parseItems } from '../lib/format';

interface WaListMenu {
  buttonText: string;
  sectionTitle: string;
  items: Array<{ id: string; title: string; description: string }>;
}

interface WaReplyButton {
  id: string;
  title: string;
}

const QUICK_PROMPTS = [
  'Show me what you sell',
  'Abeg I want 2 black joggers XL to Lekki Phase 1',
  '1 ANC earbuds and 1 powerbank to Ikeja',
  'I don pay via OPay oh, see my alert!',
  'Talk to human agent',
];

export function LiveDemoPage() {
  const [conversationId, setConversationId] = useState<number | undefined>(undefined);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [botPaused, setBotPaused] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [webhookLogs, setWebhookLogs] = useState<WebhookEvent[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [riderName, setRiderName] = useState('Kazeem Dispatch');
  const [riderPhone, setRiderPhone] = useState('+234 805 119 4401');
  const [pinInput, setPinInput] = useState('');
  const [openListMenu, setOpenListMenu] = useState<WaListMenu | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const refreshOps = async (convId?: number) => {
    const [logsRes, prodRes] = await Promise.all([api.getWebhookLogs(), api.getProducts()]);
    setWebhookLogs(logsRes.events.slice(0, 6));
    setProducts(prodRes.products.slice(0, 4));

    const targetConvId = convId ?? conversationId;
    if (targetConvId) {
      const convRes = await api.getConversationMessages(targetConvId);
      setMessages(convRes.messages);
      setActiveOrder(convRes.activeOrder);
      setBotPaused(convRes.conversation.bot_paused === 1);
    }
  };

  useEffect(() => {
    api
      .getConversationMessages(4)
      .then((res) => {
        setConversationId(4);
        setMessages(res.messages);
        setActiveOrder(res.activeOrder);
        setBotPaused(res.conversation.bot_paused === 1);
      })
      .catch(() => {});
    refreshOps().catch(() => {});
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async (
    textToSend?: string,
    opts?: { messageKind?: 'text' | 'interactive_button' | 'interactive_list' | 'image'; interactiveId?: string }
  ) => {
    const msg = (textToSend ?? input).trim();
    if (!msg || sending) return;
    setSending(true);
    setFeedback(null);
    setOpenListMenu(null);
    if (!textToSend) setInput('');

    try {
      const res = await api.sendBuyerChat({
        conversationId,
        buyerName: 'Chinedu Eze',
        channel: 'whatsapp',
        text: msg,
        messageKind: opts?.messageKind,
        interactiveId: opts?.interactiveId,
      });
      setConversationId(res.conversationId);
      setBotPaused(res.botPaused);
      if (res.activeOrder) setActiveOrder(res.activeOrder);
      await refreshOps(res.conversationId);
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    } finally {
      setSending(false);
    }
  };

  const startFreshChat = async () => {
    setConversationId(undefined);
    setMessages([]);
    setActiveOrder(null);
    setBotPaused(false);
    setFeedback(null);
    setPinInput('');
    setOpenListMenu(null);
    const res = await api.sendBuyerChat({
      buyerName: 'Adaeze Nwosu',
      channel: 'whatsapp',
      text: 'Show me what you sell',
    });
    setConversationId(res.conversationId);
    await refreshOps(res.conversationId);
  };

  const triggerWebhook = async (mode: 'valid' | 'underpaid' | 'fake_signature') => {
    if (!activeOrder) return;
    setFeedback(null);
    const res = await api.simulatePayment(activeOrder.id, mode);
    if (res.order) setActiveOrder(res.order);
    await refreshOps();
    if (res.ok) {
      setFeedback({
        type: 'ok',
        text: `Verified! HMAC-SHA512 passed, stock deducted & Delivery PIN ${res.order?.delivery_pin} issued.`,
      });
    } else if (res.verificationStatus === 'BLOCKED_UNDERPAYMENT') {
      setFeedback({ type: 'warn', text: res.reason });
    } else {
      setFeedback({ type: 'err', text: res.reason });
    }
  };

  const handleDispatch = async () => {
    if (!activeOrder) return;
    try {
      const res = await api.dispatchOrder(activeOrder.id, riderName, riderPhone);
      setActiveOrder(res.order);
      await refreshOps();
      setFeedback({ type: 'ok', text: `Rider ${riderName} dispatched from ${res.order.branch_name}.` });
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  const handleVerifyPin = async () => {
    if (!activeOrder) return;
    try {
      const res = await api.confirmDelivery(activeOrder.id, pinInput);
      setActiveOrder(res.order);
      await refreshOps();
      setFeedback({ type: 'ok', text: `Delivery confirmed! PIN ${pinInput} matched.` });
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  };

  const handleToggleBot = async () => {
    if (!conversationId) return;
    const res = await api.toggleBot(conversationId);
    setBotPaused(res.bot_paused === 1);
    await refreshOps();
  };

  const steps = ['AWAITING_PAYMENT', 'PAID', 'DISPATCHED', 'DELIVERED'];
  const currentStepIdx = activeOrder ? steps.indexOf(activeOrder.status) : -1;

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#fcfcfc] text-[#16232e]">
      <Navbar />

      <div className="mx-auto max-w-7xl px-3 py-5 sm:px-6 lg:px-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#2563EB]/10 px-3.5 py-1 text-xs font-bold text-[#1D4ED8] ring-1 ring-[#2563EB]/25">
              <Sparkles className="h-3.5 w-3.5" />
              100% WhatsApp-First Interactive Sandbox
            </div>
            <h1 className="mt-1.5 font-heading text-xl font-extrabold tracking-tight text-[#111827] sm:text-3xl">
              WhatsApp Buyer ↔ Merchant Live Ops
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={startFreshChat}
              className="rounded-full border border-gray-200 bg-white px-4 py-2 text-xs font-bold text-[#111827] shadow-xs transition hover:border-[#2563EB]/50 hover:text-[#1D4ED8]"
            >
              + New Buyer Thread
            </button>
            <Link
              to="/dashboard"
              className="rounded-full bg-[#2563EB] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#1D4ED8]"
            >
              Full Merchant Console
            </Link>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* LEFT PANE: WhatsApp Phone Sandbox */}
          <div className="min-w-0 lg:col-span-5">
            <div className="relative overflow-hidden rounded-[26px] border border-gray-300 bg-white shadow-xl">
              {/* WhatsApp Header */}
              <div className="flex items-center justify-between bg-[#0f172a] px-4 py-3.5 text-white">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-400/20 font-heading text-sm font-bold text-blue-200 ring-1 ring-white/20">
                    ZS
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 truncate text-sm font-bold">
                      <span className="truncate">Zuri Streetwear &amp; Tech</span>
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-blue-300" />
                    </div>
                    <p className="truncate text-[11px] text-blue-100/80">
                      {botPaused ? 'Human agent active · AI paused' : 'YoSell WhatsApp Bot · Online'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleToggleBot}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-white/25"
                >
                  {botPaused ? <PlayCircle className="h-3.5 w-3.5" /> : <PauseCircle className="h-3.5 w-3.5" />}
                  {botPaused ? 'Resume AI' : 'Takeover'}
                </button>
              </div>

              {/* Chat Feed */}
              <div className="wa-wallpaper h-[400px] space-y-3 overflow-y-auto p-3.5 sm:p-4">
                {messages.map((m) => {
                  const isBuyer = m.sender === 'buyer';
                  const isSystem = m.sender === 'system';
                  const meta = m.metadata_json ? JSON.parse(m.metadata_json) : null;
                  const buttons: WaReplyButton[] | undefined = meta?.buttons;
                  const listMenu: WaListMenu | undefined = meta?.listMenu;

                  if (isSystem) {
                    return (
                      <div key={m.id} className="mx-auto max-w-[94%] rounded-xl border border-blue-200 bg-blue-50/95 p-3 text-xs text-blue-950 shadow-sm">
                        <div className="flex items-center gap-1.5 font-bold text-blue-800">
                          <ShieldCheck className="h-4 w-4" />
                          YoSell Verified Protocol
                        </div>
                        <p className="mt-1 whitespace-pre-line leading-relaxed">{m.body}</p>
                        {meta?.orderCode && m.message_type === 'receipt' && (
                          <Link
                            to={`/receipt/${meta.orderCode}`}
                            className="mt-2 inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-800"
                          >
                            Open QR Receipt ({meta.orderCode})
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        )}
                      </div>
                    );
                  }

                  return (
                    <div key={m.id} className={`flex flex-col ${isBuyer ? 'items-end' : 'items-start'}`}>
                      <div
                        className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] shadow-sm ${
                          isBuyer
                            ? 'rounded-tr-sm bg-[#DBEAFE] text-gray-900'
                            : m.message_type === 'alert'
                            ? 'rounded-tl-sm border border-amber-300 bg-amber-50 text-amber-950'
                            : 'rounded-tl-sm bg-white text-gray-900'
                        }`}
                      >
                        <div className="mb-0.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-500">
                          {isBuyer ? 'Buyer' : m.sender === 'merchant' ? 'Human Staff' : 'YoSell Bot'}
                        </div>
                        <p className="whitespace-pre-line break-words leading-relaxed">{m.body}</p>
                        {meta?.orderCode && m.message_type === 'receipt' && (
                          <Link
                            to={`/receipt/${meta.orderCode}`}
                            className="mt-2 inline-flex items-center gap-1 rounded-lg bg-[#0B0F17] px-2.5 py-1 text-[11px] font-semibold text-white"
                          >
                            Verify QR Receipt <ExternalLink className="h-3 w-3" />
                          </Link>
                        )}
                        <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-gray-400">
                          {formatTimeAgo(m.created_at)}
                          {isBuyer && <CheckCheck className="h-3 w-3 text-sky-500" />}
                        </div>
                      </div>

                      {/* Real WhatsApp Interactive List Trigger */}
                      {listMenu && !isBuyer && (
                        <button
                          type="button"
                          onClick={() => setOpenListMenu(listMenu)}
                          className="mt-1.5 inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-2 text-xs font-bold text-[#0f172a] shadow-sm transition hover:bg-blue-50"
                        >
                          <ListChecks className="h-4 w-4" />
                          {listMenu.buttonText}
                        </button>
                      )}

                      {/* Real WhatsApp Reply Buttons */}
                      {buttons && buttons.length > 0 && !isBuyer && (
                        <div className="mt-1.5 flex max-w-[88%] flex-wrap gap-1.5">
                          {buttons.map((b) => (
                            <button
                              key={b.id}
                              type="button"
                              disabled={sending}
                              onClick={() =>
                                sendMessage(b.title, {
                                  messageKind: 'interactive_button',
                                  interactiveId: b.id,
                                })
                              }
                              className="rounded-xl border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0f172a] shadow-sm transition hover:border-blue-400 hover:bg-blue-50 disabled:opacity-50"
                            >
                              {b.title}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
                <div ref={chatEndRef} />
              </div>

              {/* WhatsApp Interactive Catalog List Drawer inside Phone */}
              {openListMenu && (
                <div className="absolute inset-x-0 bottom-0 z-20 max-h-[75%] overflow-y-auto rounded-t-2xl border-t border-gray-200 bg-white p-4 shadow-2xl">
                  <div className="mb-3 flex items-center justify-between border-b border-gray-100 pb-2">
                    <div>
                      <p className="font-heading text-sm font-bold text-gray-900">{openListMenu.sectionTitle}</p>
                      <p className="text-[11px] text-gray-500">Tap any item to select &amp; choose branch</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOpenListMenu(null)}
                      className="rounded-lg p-1 text-gray-500 hover:bg-gray-100"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="space-y-2">
                    {openListMenu.items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() =>
                          sendMessage(item.title, {
                            messageKind: 'interactive_list',
                            interactiveId: item.id,
                          })
                        }
                        className="flex w-full items-center justify-between rounded-xl border border-gray-200 bg-gray-50/70 px-3 py-2.5 text-left transition hover:border-blue-400 hover:bg-blue-50"
                      >
                        <div className="min-w-0 pr-2">
                          <p className="truncate text-xs font-bold text-gray-900">{item.title}</p>
                          <p className="truncate text-[11px] text-gray-500">{item.description}</p>
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-blue-700" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Quick Prompts */}
              <div className="border-t border-gray-200 bg-gray-50 px-3 py-2.5">
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-500">
                  1-Tap Nigerian Buyer Prompts
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_PROMPTS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      disabled={sending}
                      onClick={() => sendMessage(p)}
                      className="rounded-full border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-medium text-gray-700 transition hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800 disabled:opacity-50"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              {/* Composer + Screenshot Shield Button */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendMessage();
                }}
                className="flex items-center gap-1.5 border-t border-gray-200 bg-white p-3"
              >
                <button
                  type="button"
                  title="Send Fake OPay Screenshot (Test Zero-Trust Shield)"
                  disabled={sending}
                  onClick={() =>
                    sendMessage('[Image Attachment: OPay_Transfer_Alert_Screenshot.jpg]', {
                      messageKind: 'image',
                    })
                  }
                  className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2.5 text-[11px] font-bold text-red-700 transition hover:bg-red-100 disabled:opacity-40"
                >
                  <Camera className="h-4 w-4" />
                  <span className="hidden sm:inline">Fake Receipt</span>
                </button>
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder='Pidgin or English (e.g. "2 hoodies XL to Lekki")'
                  className="min-w-0 flex-1 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sending || !input.trim()}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0f172a] text-white transition hover:bg-[#1e293b] disabled:opacity-40"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          </div>

          {/* RIGHT PANE: Real-Time Merchant Ops & Webhook Simulator */}
          <div className="min-w-0 space-y-5 lg:col-span-7">
            {feedback && (
              <div
                className={`flex items-start gap-2.5 rounded-2xl border p-4 text-sm font-medium ${
                  feedback.type === 'ok'
                    ? 'border-blue-200 bg-blue-50 text-blue-900'
                    : feedback.type === 'warn'
                    ? 'border-amber-200 bg-amber-50 text-amber-900'
                    : 'border-red-200 bg-red-50 text-red-900'
                }`}
              >
                {feedback.type === 'ok' ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />
                ) : feedback.type === 'warn' ? (
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                ) : (
                  <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                )}
                <span className="break-words">{feedback.text}</span>
              </div>
            )}

            {/* Active Order Card */}
            <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-4">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Active Thread Order
                  </span>
                  <div className="mt-1 flex flex-wrap items-center gap-2.5">
                    <h2 className="font-mono text-xl font-bold text-gray-900">
                      {activeOrder ? activeOrder.order_code : 'No Order Yet'}
                    </h2>
                    {activeOrder && <StatusBadge status={activeOrder.status} />}
                  </div>
                </div>
                {activeOrder && (
                  <div className="text-right">
                    <span className="text-xs text-gray-500">Total Escrow / Settlement</span>
                    <p className="font-mono text-xl font-extrabold text-blue-700">
                      {formatNaira(activeOrder.total_ngn)}
                    </p>
                  </div>
                )}
              </div>

              {activeOrder ? (
                <>
                  {/* Lifecycle Stepper */}
                  <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {steps.map((step, idx) => {
                      const reached = currentStepIdx >= idx;
                      return (
                        <div
                          key={step}
                          className={`rounded-xl border px-2 py-2 text-center text-[10px] font-bold transition sm:text-[11px] ${
                            reached
                              ? 'border-blue-500/40 bg-blue-50 text-blue-800'
                              : 'border-gray-200 bg-gray-50 text-gray-400'
                          }`}
                        >
                          {step.replace('_', ' ')}
                        </div>
                      );
                    })}
                  </div>

                  {/* Items & Virtual Account */}
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3.5">
                      <p className="text-xs font-bold uppercase tracking-wider text-gray-500">
                        Structured Cart · {activeOrder.branch_name}
                      </p>
                      <div className="mt-2 space-y-1.5 text-sm">
                        {parseItems(activeOrder.items_json).map((item, i) => (
                          <div key={i} className="flex justify-between gap-2">
                            <span className="text-gray-800">
                              {item.quantity}x {item.name}{' '}
                              <span className="text-xs text-gray-500">({item.variant})</span>
                            </span>
                            <span className="shrink-0 font-mono font-semibold">
                              {formatNaira(item.lineTotalNgn)}
                            </span>
                          </div>
                        ))}
                        <div className="flex justify-between border-t border-gray-200 pt-1.5 text-xs text-gray-500">
                          <span>Delivery ({activeOrder.delivery_zone})</span>
                          <span className="font-mono">{formatNaira(activeOrder.delivery_fee_ngn)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-gray-200 bg-[#0B0F17] p-3.5 text-white">
                      <p className="text-xs font-bold uppercase tracking-wider text-gray-400">
                        Dedicated Virtual Account ({activeOrder.payment_provider})
                      </p>
                      <p className="mt-1.5 font-mono text-lg font-bold tracking-wider text-blue-400">
                        {activeOrder.virtual_account_number}
                      </p>
                      <p className="truncate text-xs text-gray-300">
                        {activeOrder.virtual_bank} · {activeOrder.virtual_account_name}
                      </p>
                      {activeOrder.delivery_pin && (
                        <div className="mt-2.5 flex items-center justify-between rounded-lg bg-white/10 px-2.5 py-1.5">
                          <span className="text-xs text-gray-300">Buyer Delivery PIN:</span>
                          <span className="font-mono text-sm font-extrabold text-amber-300">
                            {activeOrder.delivery_pin}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Step A: Webhook Simulator */}
                  {activeOrder.status === 'AWAITING_PAYMENT' && (
                    <div className="mt-4 rounded-xl border border-gray-200 bg-gray-50 p-4">
                      <p className="text-xs font-bold uppercase tracking-wider text-gray-600">
                        Test Payment Webhook Verification (Server-to-Server)
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => triggerWebhook('valid')}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-blue-700"
                        >
                          <ShieldCheck className="h-4 w-4" />
                          Simulate Verified Transfer (HMAC-SHA512)
                        </button>
                        <button
                          type="button"
                          onClick={() => triggerWebhook('underpaid')}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs font-bold text-amber-800 transition hover:bg-amber-100"
                        >
                          <AlertTriangle className="h-4 w-4" />
                          Underpayment Trap
                        </button>
                        <button
                          type="button"
                          onClick={() => triggerWebhook('fake_signature')}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-red-300 bg-red-50 px-3 py-2.5 text-xs font-bold text-red-700 transition hover:bg-red-100"
                        >
                          <ShieldAlert className="h-4 w-4" />
                          Fake Alert / Forged Sig
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Step B: Dispatch Rider */}
                  {activeOrder.status === 'PAID' && (
                    <div className="mt-4 flex flex-wrap items-end gap-3 rounded-xl border border-sky-200 bg-sky-50/70 p-4">
                      <div className="min-w-[140px] flex-1">
                        <label className="text-xs font-semibold text-gray-700">Rider Name</label>
                        <input
                          value={riderName}
                          onChange={(e) => setRiderName(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="min-w-[140px] flex-1">
                        <label className="text-xs font-semibold text-gray-700">Rider Phone</label>
                        <input
                          value={riderPhone}
                          onChange={(e) => setRiderPhone(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleDispatch}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-sky-700"
                      >
                        <Truck className="h-4 w-4" />
                        Assign &amp; Dispatch Rider
                      </button>
                      <Link
                        to={`/receipt/${activeOrder.order_code}`}
                        className="inline-flex items-center gap-1 rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-gray-800 hover:bg-gray-50"
                      >
                        View QR Receipt <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  )}

                  {/* Step C: Confirm Delivery PIN */}
                  {activeOrder.status === 'DISPATCHED' && (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/70 p-4">
                      <div>
                        <p className="text-xs font-bold text-blue-900">
                          Rider En Route ({activeOrder.rider_name})
                        </p>
                        <p className="text-xs text-blue-800">
                          Enter buyer&apos;s 4-digit PIN (<span className="font-mono font-bold">{activeOrder.delivery_pin}</span>) to complete delivery.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          value={pinInput}
                          onChange={(e) => setPinInput(e.target.value)}
                          placeholder="4-digit PIN"
                          maxLength={4}
                          className="w-28 rounded-xl border border-gray-300 bg-white px-3 py-2 text-center font-mono text-sm font-bold"
                        />
                        <button
                          type="button"
                          onClick={handleVerifyPin}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B0F17] px-4 py-2.5 text-xs font-bold text-white hover:bg-gray-800"
                        >
                          <KeyRound className="h-4 w-4" />
                          Verify PIN
                        </button>
                      </div>
                    </div>
                  )}

                  {activeOrder.status === 'DELIVERED' && (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 p-4">
                      <div className="flex items-center gap-2 text-sm font-bold text-teal-900">
                        <UserCheck className="h-5 w-5 text-teal-700" />
                        Order Delivered &amp; Cryptographically Audited
                      </div>
                      <Link
                        to={`/receipt/${activeOrder.order_code}`}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800"
                      >
                        Inspect Public QR Receipt <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  )}
                </>
              ) : (
                <div className="py-6 text-center text-sm text-gray-500">
                  <Bot className="mx-auto mb-2 h-8 w-8 text-gray-300" />
                  Tap a quick prompt or &ldquo;Browse Catalog&rdquo; on the WhatsApp phone to watch YoSell parse a real Nigerian order live.
                </div>
              )}
            </div>

            {/* Live Stock Ticker + Security Webhook Feed */}
            <div className="grid gap-5 md:grid-cols-2">
              <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
                <h3 className="font-heading text-sm font-bold text-gray-900">
                  Live Multi-Branch Inventory Ticker
                </h3>
                <div className="mt-3 space-y-2.5">
                  {products.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-2 rounded-xl border border-gray-100 bg-gray-50 px-3 py-2 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-gray-900">{p.name}</p>
                        <p className="font-mono text-[11px] text-gray-500">
                          Reserved: {p.reserved_stock}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1 font-mono text-[10px]">
                        <span className="rounded bg-white px-1.5 py-0.5 ring-1 ring-gray-200">LKK {p.stock_lekki}</span>
                        <span className="rounded bg-white px-1.5 py-0.5 ring-1 ring-gray-200">IKJ {p.stock_ikeja}</span>
                        <span className="rounded bg-white px-1.5 py-0.5 ring-1 ring-gray-200">ABJ {p.stock_abuja}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
                <h3 className="font-heading text-sm font-bold text-gray-900">
                  Live Webhook Security Audit Feed
                </h3>
                <div className="mt-3 space-y-2">
                  {webhookLogs.map((ev) => (
                    <div key={ev.id} className="rounded-xl border border-gray-100 bg-gray-50 p-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="font-mono font-bold text-gray-900">
                          {ev.order_code || 'N/A'} · {ev.provider.toUpperCase()}
                        </span>
                        <StatusBadge status={ev.verification_status} />
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px] text-gray-600">{ev.reason}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
