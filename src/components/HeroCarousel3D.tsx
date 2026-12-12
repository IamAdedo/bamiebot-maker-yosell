import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  BatteryCharging,
  CheckCheck,
  CheckCircle2,
  KeyRound,
  MapPin,
  MoreVertical,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  TrendingUp,
  Wifi,
} from 'lucide-react';

interface PhoneCard {
  id: string;
  screenTitle: string;
  caption: string;
  to: string;
  renderScreen: () => React.ReactNode;
}

const PHONE_CARDS: PhoneCard[] = [
  {
    id: 'stores',
    screenTitle: 'Choose a store',
    caption: 'One WhatsApp number, every branch',
    to: '/store/zuri-lagos',
    renderScreen: () => (
      <div className="space-y-3 text-left">
        <div className="h-1 w-16 rounded-full bg-[#2563EB]" />
        <p className="text-[11px] font-semibold text-gray-400">Stores (3 branches)</p>
        <div className="flex items-center gap-2.5 rounded-2xl border border-[#2563EB]/60 bg-[#2563EB]/15 p-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2563EB] text-xs font-extrabold text-white">
            ZS
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold text-white">ZURI STREETWEAR</p>
            <p className="truncate text-[10px] text-blue-300">Lekki · Ikeja · Abuja</p>
          </div>
          <span className="h-2.5 w-2.5 rounded-full bg-[#3B82F6]" />
        </div>
        <div className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/5 p-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-xs font-bold text-blue-300">
            LG
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-gray-200">LAGOS GADGET HUB</p>
            <p className="truncate text-[10px] text-gray-400">Audio &amp; MagSafe · Ikeja</p>
          </div>
        </div>
      </div>
    ),
  },
  {
    id: 'pidgin-chat',
    screenTitle: 'Zuri Streetwear',
    caption: 'Pidgin & English DMs become carts',
    to: '/demo',
    renderScreen: () => (
      <div className="space-y-2.5 text-left text-[11px]">
        <div className="ml-auto max-w-[88%] rounded-2xl rounded-tr-sm bg-[#2563EB] px-3 py-2.5 font-medium text-white">
          Abeg 2 black joggers XL to Lekki Phase 1
          <span className="mt-1 flex items-center justify-end gap-0.5 text-[9px] text-blue-100">
            23:46 <CheckCheck className="h-2.5 w-2.5" />
          </span>
        </div>
        <div className="max-w-[92%] rounded-2xl rounded-tl-sm bg-white/10 p-3 text-gray-200 ring-1 ring-white/10">
          <p className="font-bold text-white">Order YS-8405 Locked</p>
          <p className="mt-1 font-mono text-[10px] text-blue-300">
            Moniepoint · 8291049921
          </p>
          <p className="font-mono text-xs font-bold text-white">₦73,500 exact</p>
        </div>
      </div>
    ),
  },
  {
    id: 'branch-stock',
    screenTitle: 'Branch Stock',
    caption: 'Auto-routed to nearest stock',
    to: '/dashboard',
    renderScreen: () => (
      <div className="space-y-2.5 text-left">
        <div className="flex items-center gap-1 text-[10px] font-bold text-blue-400">
          <MapPin className="h-3.5 w-3.5" />
          LIVE INVENTORY LOCK
        </div>
        {[
          ['Lekki Phase 1', '18 left', '₦3.5k'],
          ['Ikeja Mall', '12 left', '₦2.5k'],
          ['Wuse II Abuja', '8 left', '₦4.5k'],
        ].map(([b, s, f]) => (
          <div
            key={b}
            className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2 text-[11px] ring-1 ring-white/10"
          >
            <div>
              <p className="font-bold text-white">{b}</p>
              <p className="text-[10px] text-gray-400">{s}</p>
            </div>
            <span className="rounded-md bg-[#2563EB]/25 px-2 py-0.5 font-mono text-[10px] font-bold text-blue-300">
              {f}
            </span>
          </div>
        ))}
      </div>
    ),
  },
  {
    id: 'screenshot-shield',
    screenTitle: 'Security Shield',
    caption: 'Fake OPay alerts blocked automatically',
    to: '/demo',
    renderScreen: () => (
      <div className="space-y-3 text-left">
        <div className="rounded-xl border border-red-500/40 bg-red-500/15 p-3 text-[11px]">
          <div className="flex items-center gap-1.5 font-bold text-red-300">
            <ShieldAlert className="h-4 w-4" />
            SCREENSHOT BLOCKED
          </div>
          <p className="mt-1 text-[10px] text-red-200/90">
            Image receipt ignored. Awaiting HMAC-SHA512 bank webhook.
          </p>
        </div>
        <div className="rounded-xl border border-[#2563EB]/40 bg-[#2563EB]/15 p-3 text-[11px]">
          <div className="flex items-center gap-1.5 font-bold text-blue-300">
            <ShieldCheck className="h-4 w-4" />
            WEBHOOK VERIFIED
          </div>
          <p className="mt-1 font-mono text-[10px] text-blue-100">
            timingSafeEqual() → 200 OK
          </p>
        </div>
      </div>
    ),
  },
  {
    id: 'qr-receipt',
    screenTitle: 'Verified Receipt',
    caption: 'QR receipt + 4-digit Rider PIN',
    to: '/receipt/YS-8401',
    renderScreen: () => (
      <div className="space-y-3 text-left">
        <div className="flex items-center justify-between rounded-xl bg-white/10 p-3 ring-1 ring-white/15">
          <div>
            <span className="rounded-full bg-[#2563EB] px-2.5 py-0.5 text-[9px] font-bold text-white">
              SETTLED
            </span>
            <p className="mt-1.5 font-mono text-sm font-extrabold text-white">₦90,500</p>
            <p className="font-mono text-[10px] text-blue-300">YS-8401</p>
          </div>
          <QrCode className="h-11 w-11 text-white" />
        </div>
        <div className="flex items-center justify-between rounded-xl bg-[#2563EB]/20 px-3 py-2.5 ring-1 ring-[#2563EB]/40">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-blue-200">
            <KeyRound className="h-3.5 w-3.5" /> Delivery PIN
          </span>
          <span className="font-mono text-sm font-extrabold text-white">4821</span>
        </div>
      </div>
    ),
  },
  {
    id: 'console',
    screenTitle: 'Merchant Console',
    caption: 'Verified Naira revenue in real time',
    to: '/dashboard',
    renderScreen: () => (
      <div className="space-y-3 text-left">
        <div className="flex items-center justify-between text-[10px] font-bold text-blue-400">
          <span>SETTLED REVENUE</span>
          <TrendingUp className="h-4 w-4" />
        </div>
        <p className="font-mono text-xl font-extrabold text-white">₦226,500</p>
        <div className="flex h-20 items-end gap-1.5 rounded-xl bg-white/5 p-3 ring-1 ring-white/10">
          {[35, 58, 42, 76, 62, 95, 82].map((h, i) => (
            <div key={i} style={{ height: `${h}%` }} className="flex-1 rounded-t bg-[#2563EB]" />
          ))}
        </div>
      </div>
    ),
  },
  {
    id: 'order-whatsapp',
    screenTitle: 'Order on WhatsApp',
    caption: 'Zero app downloads for buyers',
    to: '/demo',
    renderScreen: () => (
      <div className="space-y-3 text-left">
        <div className="rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] p-4 text-center shadow-lg">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-[#2563EB] shadow-md">
            <ShoppingBag className="h-6 w-6" />
          </div>
          <p className="mt-2.5 text-sm font-extrabold text-white">Shop Inside Chat</p>
          <p className="text-[10px] text-blue-100">1–8 catalog · A/B/C branch pick</p>
        </div>
        <div className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2.5 text-[11px] text-gray-300">
          <span>Linked Devices Ready</span>
          <CheckCircle2 className="h-4 w-4 text-[#3B82F6]" />
        </div>
      </div>
    ),
  },
];

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function HeroCarousel3D() {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [vw, setVw] = useState(typeof window !== 'undefined' ? window.innerWidth : 1280);
  const dragStartRef = useRef<{ x: number; startOffset: number } | null>(null);
  const movedRef = useRef(false);

  useEffect(() => {
    const onResize = () => setVw(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (dragging) return;
    const timer = window.setInterval(() => {
      setOffset((prev) => prev + 0.0055);
    }, 30);
    return () => window.clearInterval(timer);
  }, [dragging]);

  const count = PHONE_CARDS.length;
  // Constrain elliptical orbit inside viewport width so phones never clip off screen edges
  const radiusX = vw < 640 ? Math.max(125, vw * 0.34) : vw < 1024 ? Math.min(vw * 0.35, 340) : Math.min(vw * 0.33, 455);

  const onPointerDown = (e: React.PointerEvent) => {
    setDragging(true);
    movedRef.current = false;
    dragStartRef.current = { x: e.clientX, startOffset: offset };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    if (Math.abs(dx) > 5) movedRef.current = true;
    setOffset(dragStartRef.current.startOffset - dx / 240);
  };

  const onPointerUp = () => {
    setDragging(false);
    dragStartRef.current = null;
  };

  return (
    <div className="relative mx-auto mt-1 w-full max-w-7xl select-none overflow-hidden sm:mt-0">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 46% 52% at 50% 54%, rgba(37,99,235,0.16), rgba(37,99,235,0) 72%)',
        }}
      />

      <div
        role="group"
        aria-label="YoSell live phone showcase"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={onPointerUp}
        className="relative h-[400px] w-full cursor-grab touch-pan-y overflow-hidden active:cursor-grabbing sm:h-[485px]"
        style={{ perspective: '1450px', perspectiveOrigin: '50% 48%' }}
      >
        <div className="absolute inset-0 [transform-style:preserve-3d]">
          {PHONE_CARDS.map((card, i) => {
            let rel = (i - offset) % count;
            if (rel > count / 2) rel -= count;
            if (rel < -count / 2) rel += count;
            if (rel > count / 2) rel -= count;

            const absRel = Math.abs(rel);
            const half = count / 2;
            const alpha = (rel / half) * Math.PI;

            // Closed-loop 3D elliptical orbit inside screen bounds:
            // Center phone dips low (smaller), flanking peaks rise tall & close,
            // and outer phones curve back into Z-space and dissolve smoothly inside viewport.
            const translateX = Math.sin(alpha) * radiusX;
            const frontFactor = Math.max(0, Math.cos(alpha));
            const peak = Math.sin(Math.min(1, absRel / 1.45) * (Math.PI / 2));

            const translateY =
              absRel <= 1.5
                ? 44 - peak * 58
                : -14 + smoothstep(1.5, half, absRel) * 32;

            const translateZ =
              absRel <= 1.5
                ? -70 + peak * 135
                : 65 - smoothstep(1.5, half, absRel) * 360;

            const rotateY = -Math.sin(alpha) * 28;
            const scale =
              absRel <= 1.5
                ? 0.78 + peak * 0.24
                : 1.02 - smoothstep(1.5, half, absRel) * 0.6;

            // Dissolve cleanly into space before reaching outer edge so nothing ever gets cut off
            const opacity =
              absRel <= 1.7
                ? 1
                : 1 - smoothstep(1.7, 2.75, absRel);

            const zIndex = Math.round(frontFactor * 40 + (1 - smoothstep(0, half, absRel)) * 30);

            return (
              <Link
                key={card.id}
                to={card.to}
                onClick={(e) => {
                  if (movedRef.current) e.preventDefault();
                }}
                draggable={false}
                style={{
                  width: vw < 640 ? '200px' : '248px',
                  height: vw < 640 ? '320px' : '392px',
                  zIndex,
                  opacity,
                  pointerEvents: opacity < 0.15 ? 'none' : 'auto',
                  transform: `translate(-50%, -50%) translate3d(${translateX}px, ${translateY}px, ${translateZ}px) rotateY(${rotateY}deg) scale(${scale})`,
                }}
                className="group absolute left-1/2 top-1/2 flex flex-col overflow-hidden rounded-[28px] border-[3px] border-slate-700/85 bg-[#0b1220] shadow-[0_32px_70px_-18px_rgba(15,23,42,0.58)] [backface-visibility:hidden] [will-change:transform,opacity] hover:border-[#3B82F6]"
              >
                {/* Phone Status Bar */}
                <div className="flex items-center justify-between px-4 pb-1 pt-2.5 text-[10px] font-semibold text-gray-300">
                  <span>23:48</span>
                  <div className="flex items-center gap-1">
                    <Wifi className="h-3 w-3" />
                    <BatteryCharging className="h-3.5 w-3.5 text-[#60A5FA]" />
                  </div>
                </div>

                {/* App Header Bar */}
                <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2">
                  <div className="flex items-center gap-2 text-white">
                    <ArrowLeft className="h-3.5 w-3.5 text-gray-400" />
                    <span className="text-xs font-bold">{card.screenTitle}</span>
                  </div>
                  <MoreVertical className="h-3.5 w-3.5 text-gray-400" />
                </div>

                {/* Screen Content */}
                <div className="flex-1 p-3.5">{card.renderScreen()}</div>

                {/* Caption Overlay */}
                <div
                  className="pointer-events-none absolute inset-x-0 bottom-0 p-3.5 pt-9"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(11,18,32,0) 0%, rgba(11,18,32,0.85) 50%, rgba(11,18,32,0.98) 100%)',
                  }}
                >
                  <p className="text-left text-xs font-bold leading-snug text-white">
                    {card.caption}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Soft atmospheric depth veil at inner edges */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-10 sm:w-20"
        style={{ background: 'linear-gradient(90deg, #fcfcfc 0%, rgba(252,252,252,0) 100%)' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 w-10 sm:w-20"
        style={{ background: 'linear-gradient(270deg, #fcfcfc 0%, rgba(252,252,252,0) 100%)' }}
      />
    </div>
  );
}
