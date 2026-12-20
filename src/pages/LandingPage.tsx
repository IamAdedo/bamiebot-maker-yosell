import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Bot,
  Calculator,
  CameraOff,
  CheckCircle2,
  ChevronDown,
  FileWarning,
  Landmark,
  Lock,
  MessageSquareText,
  Package,
  QrCode,
  Receipt,
  ShieldAlert,
  ShieldCheck,
  Store,
} from 'lucide-react';
import { HeroCarousel3D } from '../components/HeroCarousel3D';
import { Navbar, YoSellMark } from '../components/Navbar';

const MERCHANT_TABS = [
  {
    id: 'catalogue',
    label: 'Inventory & Variants',
    icon: Package,
    headline: 'Every branch, variant, and price locked to one source of truth.',
    desc: 'Stop quoting wrong prices or overselling the last pair of sneakers across Lekki, Ikeja, and Abuja. YoSell quotes deterministically from your live catalogue and holds stock for 15 minutes per order.',
    stats: [
      ['Catalogue SKUs', '8 active items'],
      ['Branch Routing', 'Lekki · Ikeja · Abuja'],
      ['Stock Lock', '15-min auto hold'],
    ],
  },
  {
    id: 'settlement',
    label: 'Payout Accounts',
    icon: Landmark,
    headline: 'Instant dedicated bank accounts straight to your settlement bank.',
    desc: 'Every order gets its own unique Moniepoint or Wema virtual account number. No shared account confusion, no narration guesswork, and zero platform float holding your money.',
    stats: [
      ['Merchant Bank', 'Providus · 5401928374'],
      ['Payment Gateways', 'Monnify + Paystack'],
      ['Signature Guard', 'HMAC-SHA512 timingSafeEqual'],
    ],
  },
  {
    id: 'conversations',
    label: 'Status & AI Bot',
    icon: MessageSquareText,
    headline: 'Post 9:16 WhatsApp Statuses in 5 languages — then close every DM automatically.',
    desc: 'Generate 9:16 Status posters with AI captions in English, Pidgin, Yorùbá, Hausa & Igbo plus an embedded Smart Order Link. When buyers tap it, YoSell locks stock, quotes the bank account, and blocks fake alerts automatically.',
    stats: [
      ['Status Studio', '9:16 PNG · 5 Languages'],
      ['Real WhatsApp', 'QR Linked + Cloud API'],
      ['Staff Control', '1-Tap Human Takeover'],
    ],
  },
  {
    id: 'revenue',
    label: 'Audit & Delivery PINs',
    icon: BarChart3,
    headline: 'Zero guesswork between bank credit and rider doorstep handover.',
    desc: 'Only cryptographically verified bank webhooks move revenue up. Every settled order emits a scannable QR receipt PNG into WhatsApp plus a 4-digit PIN only the buyer holds.',
    stats: [
      ['Revenue Rule', 'Webhook-Verified Only'],
      ['Receipt Seal', 'HMAC-SHA256 QR PNG'],
      ['Handover Lock', '4-Digit Rider PIN'],
    ],
  },
] as const;

const FAQS = [
  {
    q: 'Do my customers need to install an app to buy from me?',
    a: 'Never. Buyers chat on their normal WhatsApp, pick items by replying 1–8 or texting in Pidgin/English, transfer to a dedicated virtual bank account, and receive a QR receipt image + 4-digit Delivery PIN right inside WhatsApp.',
  },
  {
    q: 'How fast can I connect my real WhatsApp phone number?',
    a: 'About 10 seconds. Open Merchant Console → Connect WhatsApp, scan the live QR code (or enter the 8-digit pairing code on a single phone), and YoSell immediately goes live on your real WhatsApp number — no Meta business review required.',
  },
  {
    q: 'How does YoSell stop fake OPay and transfer alert screenshots?',
    a: 'YoSell runs a strict Screenshot Shield. Incoming payment photos or chat claims ("I don pay") are blocked automatically. Orders only settle when Paystack or Monnify hits YoSell with a valid HMAC-SHA512 webhook for the full Naira amount.',
  },
  {
    q: 'What if a buyer underpays or sends a partial transfer?',
    a: 'YoSell catches the exact Naira shortfall, logs BLOCKED_UNDERPAYMENT in your audit feed, holds stock on AWAITING_PAYMENT, and messages the buyer on WhatsApp with the exact balance left.',
  },
  {
    q: 'How does the 4-digit Delivery PIN protect my riders and buyers?',
    a: 'Paid orders generate a random 4-digit PIN inside the buyer’s verified receipt. Dispatch riders cannot mark an order DELIVERED until they enter the buyer’s exact PIN at drop-off.',
  },
];

export function LandingPage() {
  const [activeTab, setActiveTab] = useState<(typeof MERCHANT_TABS)[number]['id']>('catalogue');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const currentTab = MERCHANT_TABS.find((t) => t.id === activeTab) || MERCHANT_TABS[0];

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#fcfcfc] text-[#0f172a]">
      <Navbar />

      <main className="flex-1">
        {/* 1. HERO (#product) — Matches exact screenshot framing & breathable hierarchy */}
        <section id="product" className="relative overflow-hidden pb-14 pt-3 sm:pb-20 sm:pt-6">
          <div className="light-dot-grid pointer-events-none absolute inset-0" />
          <div className="relative mx-auto flex w-full max-w-7xl flex-col items-center px-4 text-center sm:px-6 lg:px-8">
            <h1 className="mt-1 max-w-4xl font-heading text-[2.75rem] font-black leading-[1.03] tracking-[-0.035em] text-[#0f172a] sm:mt-3 sm:text-6xl md:text-7xl lg:text-[5.25rem]">
              From hello <br />
              to paid <span className="text-[#2563EB]">in</span> <br />
              <span className="text-[#2563EB]">seconds.</span>
            </h1>

            <p className="mt-3 max-w-2xl text-sm font-medium text-gray-600 sm:mt-4 sm:text-base">
              Give your customers the fastest way to buy from you.{' '}
              <span className="font-bold uppercase tracking-[0.16em] text-[#2563EB]">
                Chat. Order. Pay. Confirm.
              </span>
            </p>

            {/* Concave 3D Smartphone-Screen Amphitheater */}
            <HeroCarousel3D />

            {/* Clean CTAs tucked right below the 3D arc */}
            <div className="relative z-20 mt-4 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                to="/signup"
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#2563EB] px-7 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#1D4ED8] active:scale-95 sm:w-auto"
              >
                Get Started Free
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/stores"
                className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-gray-200 bg-white px-7 py-3.5 text-sm font-bold text-[#0f172a] shadow-sm transition hover:border-[#2563EB]/50 hover:text-[#2563EB] sm:w-auto"
              >
                Browse Verified Stores
              </Link>
            </div>
          </div>
        </section>

        {/* 2. PAIN GRID */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-xs font-bold uppercase tracking-widest text-[#2563EB]">
              The Social Commerce Leak
            </p>
            <h2 className="mt-2 font-heading text-3xl font-extrabold tracking-tight text-[#0f172a] sm:text-4xl">
              WhatsApp brings the buyers. Manual ops kill the profit.
            </h2>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: MessageSquareText,
                title: 'DMs buried in noise',
                desc: 'Sizes, colors, and delivery landmarks get lost across dozens of concurrent chats every afternoon.',
              },
              {
                icon: CameraOff,
                title: 'Doctored transfer alerts',
                desc: 'Edited OPay and bank screenshots slip past rushed staff before real settlement alerts arrive.',
              },
              {
                icon: Calculator,
                title: 'Manual quoting errors',
                desc: 'Wrong subtotal math or forgotten Lekki, Ikeja, and Abuja dispatch fees silently eat your margin.',
              },
              {
                icon: FileWarning,
                title: 'Unmatched bank inflows',
                desc: 'Multiple buyers paying the same amount into one account leaves your team guessing who paid.',
              },
              {
                icon: Receipt,
                title: 'Nightly receipt typing',
                desc: 'Spending hours manually creating Canva invoices and chasing riders for proof of handover.',
              },
              {
                icon: ShieldAlert,
                title: 'Zero audit accountability',
                desc: 'No cryptographic trail connecting the DM, the Naira webhook, the branch stock, and the delivery.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-3xl border border-gray-200/80 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-[#2563EB]/40 hover:shadow-md"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#2563EB]/10 text-[#2563EB]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 font-heading text-lg font-bold text-[#0f172a]">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-gray-600">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 3. HOW IT WORKS (#how-it-works) */}
        <section id="how-it-works" className="border-y border-gray-200/70 bg-white py-16 sm:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-3xl text-center">
              <p className="text-xs font-bold uppercase tracking-widest text-[#2563EB]">End-to-End Pipeline</p>
              <h2 className="mt-2 font-heading text-3xl font-extrabold tracking-tight text-[#0f172a] sm:text-4xl">
                Five automated steps from first DM to rider PIN.
              </h2>
            </div>

            <div className="mt-12 grid gap-5 md:grid-cols-5">
              {[
                {
                  step: '01',
                  title: 'Link your WhatsApp',
                  desc: 'Scan one QR code in YoSell Console or enter your 8-digit pairing code.',
                },
                {
                  step: '02',
                  title: 'Buyers order naturally',
                  desc: 'Reply 1–8 from the menu or text Pidgin/English directly inside WhatsApp.',
                },
                {
                  step: '03',
                  title: 'Stock & account locked',
                  desc: 'Nearest branch reserves units and generates a unique virtual bank account.',
                },
                {
                  step: '04',
                  title: 'Bank webhook verified',
                  desc: 'Paystack & Monnify HMAC-SHA512 webhooks confirm exact Naira settlement.',
                },
                {
                  step: '05',
                  title: 'QR PNG + Rider PIN',
                  desc: 'Scannable QR receipt image + 4-digit PIN land straight in the buyer’s WhatsApp.',
                },
              ].map((s) => (
                <div
                  key={s.step}
                  className="relative flex flex-col rounded-3xl border border-gray-200/80 bg-[#fcfcfc] p-5 shadow-xs"
                >
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#2563EB] font-mono text-xs font-extrabold text-white">
                    {s.step}
                  </span>
                  <h3 className="mt-4 font-heading text-base font-bold text-[#0f172a]">{s.title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-gray-600">{s.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 4. TRUTH COMPARISON */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-xs font-bold uppercase tracking-widest text-[#2563EB]">Zero-Trust Settlement</p>
            <h2 className="mt-2 font-heading text-3xl font-extrabold tracking-tight text-[#0f172a] sm:text-4xl">
              A bank screenshot is a picture. A signed webhook is cash.
            </h2>
          </div>

          <div className="mt-10 grid gap-6 lg:grid-cols-2">
            <div className="rounded-3xl border border-red-200/90 bg-red-50/50 p-7 sm:p-8">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-700">
                <ShieldAlert className="h-3.5 w-3.5" />
                WHAT SCAMMERS EXPLOIT
              </span>
              <h3 className="mt-4 font-heading text-2xl font-bold text-[#0f172a]">
                Relying on chat screenshots &amp; &ldquo;I don pay&rdquo; texts
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-gray-600">
                Forged OPay receipts look indistinguishable from real alerts on a small phone screen.
                Once the dispatch bike leaves, the stock and money are gone.
              </p>
              <div className="mt-5 rounded-2xl border border-red-200 bg-white p-4 font-mono text-xs text-red-700">
                YoSell Screenshot Shield: Image rejected → Order stays AWAITING_PAYMENT.
              </div>
            </div>

            <div className="rounded-3xl border border-[#2563EB]/35 bg-[#2563EB]/[0.05] p-7 sm:p-8">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#2563EB]/15 px-3 py-1 text-xs font-bold text-[#1D4ED8]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                WHAT YOSELL ENFORCES
              </span>
              <h3 className="mt-4 font-heading text-2xl font-bold text-[#0f172a]">
                Server-to-server HMAC-SHA512 confirmation only
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-gray-600">
                Paystack and Monnify cryptographically sign every Naira deposit. Only an exact full
                match deducts branch stock and unlocks the buyer&apos;s QR receipt + Delivery PIN.
              </p>
              <div className="mt-5 rounded-2xl border border-[#2563EB]/30 bg-white p-4 font-mono text-xs text-[#1D4ED8]">
                HMAC-SHA512 Verified → 200 OK → Stock -2 · QR Receipt &amp; PIN Sent.
              </div>
            </div>
          </div>
        </section>

        {/* 5. FOR MERCHANTS (#for-merchants) */}
        <section id="for-merchants" className="border-y border-gray-200/70 bg-white py-16 sm:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-2xl">
                <p className="text-xs font-bold uppercase tracking-widest text-[#2563EB]">Merchant Operations</p>
                <h2 className="mt-2 font-heading text-3xl font-extrabold tracking-tight text-[#0f172a] sm:text-4xl">
                  Command every branch, chat, and payout in one screen.
                </h2>
              </div>
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 rounded-full bg-[#0f172a] px-6 py-3 text-sm font-bold text-white transition hover:bg-slate-800"
              >
                Open Live Console <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="mt-8 flex flex-wrap gap-2">
              {MERCHANT_TABS.map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold transition ${
                      active
                        ? 'bg-[#2563EB] text-white shadow-sm'
                        : 'border border-gray-200 bg-[#fcfcfc] text-gray-700 hover:border-[#2563EB]/50'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {t.label}
                  </button>
                );
              })}
            </div>

            <div className="mt-6 grid gap-6 rounded-3xl border border-gray-200/80 bg-[#fcfcfc] p-6 sm:p-8 lg:grid-cols-12">
              <div className="flex flex-col justify-center lg:col-span-6">
                <h3 className="font-heading text-2xl font-extrabold text-[#0f172a]">
                  {currentTab.headline}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-gray-600 sm:text-base">
                  {currentTab.desc}
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Link
                    to="/signup"
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#2563EB] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#1D4ED8]"
                  >
                    Create Your Store <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <Link
                    to="/pricing"
                    className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-5 py-2.5 text-xs font-bold text-gray-800 hover:bg-gray-50"
                  >
                    See Hybrid Pricing
                  </Link>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3 lg:col-span-6 lg:grid-cols-1">
                {currentTab.stats.map(([label, val]) => (
                  <div
                    key={label}
                    className="flex items-center justify-between rounded-2xl border border-gray-200 bg-white p-4 shadow-xs"
                  >
                    <span className="text-xs font-bold uppercase tracking-wider text-gray-500">{label}</span>
                    <span className="font-mono text-sm font-extrabold text-[#0f172a]">{val}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 6. SECURITY DARK BLOCK (#security) */}
        <section id="security" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-[32px] bg-[#0b1220] p-7 text-white shadow-2xl sm:p-12">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full opacity-30 blur-3xl"
              style={{ background: '#2563EB' }}
            />
            <div className="relative max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#2563EB]/20 px-3.5 py-1 text-xs font-bold text-[#60A5FA]">
                <Lock className="h-3.5 w-3.5" />
                CRYPTOGRAPHIC COMMERCE STACK
              </span>
              <h2 className="mt-4 font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">
                Built so fake alerts never leave your shop.
              </h2>
              <p className="mt-2 text-sm text-gray-300 sm:text-base">
                Every bank webhook, branch stock deduction, QR receipt, and rider handover is verified
                with production cryptography.
              </p>
            </div>

            <div className="relative mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[
                {
                  icon: CameraOff,
                  title: 'Screenshot Shield on every chat',
                  desc: 'Images and unverified transfer claims are rejected automatically across WhatsApp and web.',
                },
                {
                  icon: Package,
                  title: 'Deterministic catalogue pricing',
                  desc: 'Line items and branch delivery fees always calculate server-side from locked SKU tariffs.',
                },
                {
                  icon: ShieldCheck,
                  title: 'HMAC-SHA512 webhook verification',
                  desc: 'Constant-time crypto.timingSafeEqual checks stop forged webhooks and partial payments.',
                },
                {
                  icon: Landmark,
                  title: 'Direct merchant settlement',
                  desc: 'Dedicated virtual accounts settle straight into your configured Nigerian business account.',
                },
                {
                  icon: Bot,
                  title: 'Full webhook & WhatsApp outbox',
                  desc: 'Inspect every inbound security decision and outbound message payload in real time.',
                },
                {
                  icon: QrCode,
                  title: 'Anti-tamper QR receipts + PIN',
                  desc: 'HMAC-SHA256 receipts catch ₦1 edits instantly, backed by a 4-digit rider Delivery PIN.',
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.title}
                    className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 transition hover:border-[#3B82F6]/50"
                  >
                    <Icon className="h-5 w-5 text-[#60A5FA]" />
                    <h3 className="mt-3 font-heading text-base font-bold text-white">{card.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-gray-300">{card.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 7. STORES & NICHES (#stores) */}
        <section id="stores" className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[#2563EB]">Live Showcase</p>
              <h2 className="mt-2 font-heading text-3xl font-extrabold tracking-tight text-[#0f172a] sm:text-4xl">
                Built for modern African social commerce.
              </h2>
            </div>
            <div className="flex gap-2">
              <Link
                to="/store/zuri-lagos"
                className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-5 py-2.5 text-xs font-bold text-[#0f172a] hover:border-[#2563EB]"
              >
                <Store className="h-4 w-4 text-[#2563EB]" />
                Browse Zuri Storefront
              </Link>
              <Link
                to="/receipt/YS-8401"
                className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-5 py-2.5 text-xs font-bold text-[#0f172a] hover:border-[#2563EB]"
              >
                <QrCode className="h-4 w-4 text-[#2563EB]" />
                Verify Sample Receipt
              </Link>
            </div>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                name: 'Zuri Streetwear & Tech',
                niche: 'Fashion · Audio · Lagos & Abuja',
                metric: '3 branches synced',
                to: '/store/zuri-lagos',
              },
              {
                name: 'Quick-Bite Kitchens',
                niche: 'Food & Pastries · Zone Delivery',
                metric: 'Pidgin DM orders',
                to: '/demo',
              },
              {
                name: 'Gadget & Phone Plugs',
                niche: 'High-Ticket · Zero Fake Alerts',
                metric: 'HMAC-SHA512 gated',
                to: '/dashboard',
              },
              {
                name: 'Skincare & Beauty Co.',
                niche: 'Variants · Rider PIN Handover',
                metric: '4-digit PIN proof',
                to: '/receipt/YS-8401',
              },
            ].map((s) => (
              <Link
                key={s.name}
                to={s.to}
                className="group rounded-3xl border border-gray-200/80 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-[#2563EB]/50 hover:shadow-md"
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-[#2563EB]/10 px-3 py-1 font-mono text-[11px] font-bold text-[#1D4ED8]">
                    {s.metric}
                  </span>
                  <ArrowRight className="h-4 w-4 text-gray-400 transition group-hover:translate-x-0.5 group-hover:text-[#2563EB]" />
                </div>
                <h3 className="mt-4 font-heading text-base font-bold text-[#0f172a]">{s.name}</h3>
                <p className="mt-1 text-xs text-gray-500">{s.niche}</p>
              </Link>
            ))}
          </div>
        </section>

        {/* 8. CTA BANNER (#chat-on-whatsapp) */}
        <section id="chat-on-whatsapp" className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
          <div className="rounded-[32px] border border-[#2563EB]/25 bg-gradient-to-br from-[#2563EB]/10 via-white to-[#2563EB]/5 p-8 text-center shadow-sm sm:p-14">
            <p className="text-xs font-bold uppercase tracking-widest text-[#1D4ED8]">
              Ready in 10 Seconds
            </p>
            <h2 className="mx-auto mt-3 max-w-2xl font-heading text-3xl font-extrabold tracking-tight text-[#0f172a] sm:text-4xl">
              Link your WhatsApp in 10 seconds. Start closing real orders.
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-gray-600 sm:text-base">
              Scan one QR code inside Merchant Console to run YoSell live on your real phone, or test every fraud trap inside the interactive demo.
            </p>
            <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                to="/signup"
                className="inline-flex items-center gap-2 rounded-full bg-[#2563EB] px-8 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#1D4ED8] active:scale-95"
              >
                Create Free Merchant Account
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/pricing"
                className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white px-7 py-3.5 text-sm font-bold text-[#0f172a] hover:bg-gray-50"
              >
                Compare Plans & Fees
              </Link>
            </div>
          </div>
        </section>

        {/* 9. FAQ (#faq) */}
        <section id="faq" className="mx-auto max-w-4xl px-4 pb-20 sm:px-6 lg:px-8">
          <h2 className="text-center font-heading text-3xl font-extrabold tracking-tight text-[#0f172a]">
            Frequently Asked Questions
          </h2>
          <div className="mt-8 space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-xs"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-bold text-[#0f172a] sm:text-base"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#2563EB] transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="border-t border-gray-100 px-5 py-4 text-sm leading-relaxed text-gray-600">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-gray-200/80 bg-white py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <YoSellMark />
            <span className="text-xs text-gray-500">
              DM. Quote. Verify. Deliver. · Zura Hack Beta Edition
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs font-semibold text-gray-600">
            <Link to="/shop" className="hover:text-[#2563EB]">Shop on WhatsApp</Link>
            <Link to="/stores" className="hover:text-[#2563EB]">Stores Directory</Link>
            <Link to="/pricing" className="hover:text-[#2563EB]">Pricing</Link>
            <Link to="/login" className="hover:text-[#2563EB]">Sign In</Link>
            <Link to="/signup" className="hover:text-[#2563EB]">Get Started</Link>
            <Link to="/terms" className="hover:text-[#2563EB]">Terms</Link>
            <Link to="/privacy" className="hover:text-[#2563EB]">Privacy</Link>
            <a href="mailto:support@yosell.bamietech.com.ng" className="hover:text-[#2563EB]">Support</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
