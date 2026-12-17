import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  ImagePlus,
  Languages,
  RefreshCw,
  Share2,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { Merchant, Product } from '../lib/api';
import { formatNaira } from '../lib/format';

type PosterStyle = 'spotlight' | 'brand' | 'full';
type CaptionLang = 'en' | 'pidgin' | 'yo' | 'ha' | 'ig';

interface StatusStudioProps {
  merchant: Merchant | null;
  products: Product[];
  onNotify: (msg: string) => void;
}

const LANG_META: Array<{ id: CaptionLang; label: string; badge?: string }> = [
  { id: 'en', label: 'English' },
  { id: 'pidgin', label: 'Pidgin' },
  { id: 'yo', label: 'Yorùbá', badge: 'AI' },
  { id: 'ha', label: 'Hausa', badge: 'AI' },
  { id: 'ig', label: 'Igbo', badge: 'AI' },
];

const STYLE_META: Array<{ id: PosterStyle; label: string }> = [
  { id: 'spotlight', label: 'Spotlight' },
  { id: 'brand', label: 'Brand Card' },
  { id: 'full', label: 'Full Photo' },
];

function cleanWhatsAppDigits(raw?: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (!digits) return '2348095550142';
  if (digits.startsWith('0') && digits.length === 11) return '234' + digits.slice(1);
  return digits;
}

function buildSmartOrderLink(merchant: Merchant | null, product: Product): string {
  const phone = cleanWhatsAppDigits(merchant?.whatsapp_number);
  const text = `YoSell Order ${product.sku} — I want 1 ${product.name}`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

function generateSalesCaption(
  product: Product,
  merchantName: string,
  lang: CaptionLang,
  variantIdx: number,
  shorter: boolean,
  orderLink: string
): { caption: string; englishMeaning?: string } {
  const price = formatNaira(product.price_ngn);
  const totalStock = product.stock_lekki + product.stock_ikeja + product.stock_abuja;
  const stockTag = totalStock > 0 ? `${totalStock} units ready across branches` : 'Restocking soon';

  if (lang === 'en') {
    const hooks = [
      `Fresh drop from ${merchantName}: ${product.name} is live right now.`,
      `Upgrade your everyday look with our ${product.name} — limited stock available.`,
      `Back in stock! Grab the ${product.name} before today's dispatch closes.`,
    ];
    const hook = hooks[variantIdx % hooks.length];
    const body = shorter
      ? `${product.name} · ${price} (${product.sku})\nTap to order & get instant verified checkout:\n${orderLink}`
      : `${hook}\n\nPrice: ${price} · Code: ${product.sku}\nStock: ${stockTag}\nInstant WhatsApp quote, bank verification & Rider PIN.\nTap to order now:\n${orderLink}`;
    return { caption: body };
  }

  if (lang === 'pidgin') {
    const hooks = [
      `${product.name} don land sharp-sharp for ${merchantName}! This one sweet die.`,
      `No dulling! Original ${product.name} dey ground right now — rush am before e finish.`,
      `Quality wey dey speak! ${product.name} available for instant delivery today.`,
    ];
    const hook = hooks[variantIdx % hooks.length];
    const body = shorter
      ? `${product.name} don land! ${price} (${product.sku})\nTap link make YoSell process your order sharp-sharp:\n${orderLink}`
      : `${hook}\n\nPrice: ${price} · Code: ${product.sku}\n${stockTag} — fast dispatch to Lekki, Ikeja & Abuja.\nTap link to order & pay automatically:\n${orderLink}`;
    return {
      caption: body,
      englishMeaning: `${product.name} just arrived at ${merchantName}! Price ${price}, code ${product.sku}. Tap the link for instant automated WhatsApp checkout.`,
    };
  }

  if (lang === 'yo') {
    const hooks = [
      `Ọjà tuntun ti dé ní ${merchantName}! ${product.name} wà ní ìkàwọ́ báyìí.`,
      `Má jẹ́ kó tán! ${product.name} tó dára jùlọ ti ṣetán fún ìfijiṣẹ́ lónìí.`,
    ];
    const hook = hooks[variantIdx % hooks.length];
    const body = shorter
      ? `${product.name} · ${price} (${product.sku})\nTẹ ìjápọ̀ yìí láti ra lẹ́sẹ̀kẹsẹ̀:\n${orderLink}`
      : `${hook}\n\nIye owó: ${price} · Kóòdù: ${product.sku}\nTẹ ìjápọ̀ yìí láti bẹ̀rẹ̀ ìràwọ̀ rẹ lórí WhatsApp lẹ́sẹ̀kẹsẹ̀:\n${orderLink}`;
    return {
      caption: body,
      englishMeaning: `New arrival at ${merchantName}! ${product.name} is ready for delivery today at ${price} (${product.sku}). Tap the link to buy instantly on WhatsApp.`,
    };
  }

  if (lang === 'ha') {
    const hooks = [
      `Sabon kaya ya iso a ${merchantName}! ${product.name} yana nan yanzu.`,
      `Kar a bari ya wuce ku! Ingantaccen ${product.name} a shirye don isarwa yau.`,
    ];
    const hook = hooks[variantIdx % hooks.length];
    const body = shorter
      ? `${product.name} · ${price} (${product.sku})\nDanna nan don yin oda nan take:\n${orderLink}`
      : `${hook}\n\nFarashi: ${price} · Lamba: ${product.sku}\nDanna wannan mahada don yin oda da biya kai tsaye a WhatsApp:\n${orderLink}`;
    return {
      caption: body,
      englishMeaning: `Fresh stock has arrived at ${merchantName}! Quality ${product.name} is ready for delivery today at ${price} (${product.sku}). Tap the link to order on WhatsApp.`,
    };
  }

  // Igbo
  const hooks = [
    `Ngwaahịa ọhụrụ abatala na ${merchantName}! ${product.name} dị ugbu a.`,
    `Egbula oge! Ezigbo ${product.name} dị njikere maka nnyefe taa.`,
  ];
  const hook = hooks[variantIdx % hooks.length];
  const body = shorter
    ? `${product.name} · ${price} (${product.sku})\nPịa ebe a ka ị zụta ozugbo:\n${orderLink}`
    : `${hook}\n\nỌnụ ahịa: ${price} · Koodu: ${product.sku}\nPịa njikọ a ka ị nye iwu ma kwụọ ụgwọ ozugbo na WhatsApp:\n${orderLink}`;
  return {
    caption: body,
    englishMeaning: `Fresh stock has arrived at ${merchantName}! Quality ${product.name} is ready for delivery today at ${price} (${product.sku}). Tap the link to order and pay instantly on WhatsApp.`,
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function StatusStudio({ merchant, products, onNotify }: StatusStudioProps) {
  const [selectedId, setSelectedId] = useState<number>(() => products[0]?.id ?? 0);
  const [style, setStyle] = useState<PosterStyle>('spotlight');
  const [lang, setLang] = useState<CaptionLang>('pidgin');
  const [variantIdx, setVariantIdx] = useState(0);
  const [shorter, setShorter] = useState(false);
  const [photoByProduct, setPhotoByProduct] = useState<Record<number, string>>({});
  const [postedIds, setPostedIds] = useState<number[]>([]);
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [sharing, setSharing] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const activeProduct = useMemo(
    () => products.find((p) => p.id === selectedId) || products[0] || null,
    [products, selectedId]
  );

  useEffect(() => {
    if (!activeProduct && products[0]) {
      setSelectedId(products[0].id);
    }
  }, [activeProduct, products]);

  const merchantName = merchant?.name || 'Zuri Streetwear';
  const orderLink = activeProduct ? buildSmartOrderLink(merchant, activeProduct) : '';
  const { caption, englishMeaning } = useMemo(() => {
    if (!activeProduct) return { caption: '' };
    return generateSalesCaption(activeProduct, merchantName, lang, variantIdx, shorter, orderLink);
  }, [activeProduct, merchantName, lang, variantIdx, shorter, orderLink]);

  const [customCaption, setCustomCaption] = useState('');
  useEffect(() => {
    setCustomCaption(caption);
  }, [caption]);

  // Render high-res 1080x1920 9:16 WhatsApp Status Poster onto Canvas
  useEffect(() => {
    if (!activeProduct || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 1080;
    const H = 1920;
    canvas.width = W;
    canvas.height = H;

    const photoDataUrl = photoByProduct[activeProduct.id];
    const totalStock = activeProduct.stock_lekki + activeProduct.stock_ikeja + activeProduct.stock_abuja;

    const paintPoster = (img: HTMLImageElement | null) => {
      // Base backdrop by style
      if (style === 'spotlight') {
        const g = ctx.createLinearGradient(0, 0, W, H);
        g.addColorStop(0, '#091124');
        g.addColorStop(0.5, '#0F1F44');
        g.addColorStop(1, '#070D19');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);

        // Ambient blue glow
        const rad = ctx.createRadialGradient(W / 2, H * 0.42, 40, W / 2, H * 0.42, 560);
        rad.addColorStop(0, 'rgba(37, 99, 235, 0.45)');
        rad.addColorStop(1, 'rgba(37, 99, 235, 0)');
        ctx.fillStyle = rad;
        ctx.fillRect(0, 0, W, H);
      } else if (style === 'brand') {
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#2563EB';
        ctx.fillRect(0, 0, W, 300);
      } else {
        ctx.fillStyle = '#0B1220';
        ctx.fillRect(0, 0, W, H);
      }

      // Draw product image or sleek generated card art
      if (img) {
        if (style === 'full') {
          const scale = Math.max(W / img.width, H / img.height);
          const dw = img.width * scale;
          const dh = img.height * scale;
          ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
          const scrim = ctx.createLinearGradient(0, H * 0.45, 0, H);
          scrim.addColorStop(0, 'rgba(11, 18, 32, 0)');
          scrim.addColorStop(1, 'rgba(11, 18, 32, 0.94)');
          ctx.fillStyle = scrim;
          ctx.fillRect(0, 0, W, H);
        } else {
          const boxX = 96;
          const boxY = 340;
          const boxW = W - 192;
          const boxH = 880;
          ctx.save();
          drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 44);
          ctx.clip();
          const scale = Math.max(boxW / img.width, boxH / img.height);
          const dw = img.width * scale;
          const dh = img.height * scale;
          ctx.drawImage(img, boxX + (boxW - dw) / 2, boxY + (boxH - dh) / 2, dw, dh);
          ctx.restore();
          ctx.strokeStyle = style === 'brand' ? '#E2E8F0' : 'rgba(255,255,255,0.18)';
          ctx.lineWidth = 4;
          drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 44);
          ctx.stroke();
        }
      } else {
        // Sleek geometric studio product showcase card when merchant hasn't uploaded a photo yet
        const boxX = 96;
        const boxY = 340;
        const boxW = W - 192;
        const boxH = 860;
        drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 48);
        const cardGrad = ctx.createLinearGradient(boxX, boxY, boxX + boxW, boxY + boxH);
        cardGrad.addColorStop(0, style === 'brand' ? '#1E3A8A' : '#1E40AF');
        cardGrad.addColorStop(1, style === 'brand' ? '#2563EB' : '#0F172A');
        ctx.fillStyle = cardGrad;
        ctx.fill();

        ctx.strokeStyle = 'rgba(255,255,255,0.18)';
        ctx.lineWidth = 4;
        ctx.stroke();

        // Category badge inside studio box
        drawRoundedRect(ctx, boxX + 54, boxY + 54, 300, 62, 31);
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.fill();
        ctx.font = '800 28px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = '#93C5FD';
        ctx.textAlign = 'center';
        ctx.fillText(activeProduct.category.toUpperCase(), boxX + 204, boxY + 95);

        // Big monogram + product showcase typography
        ctx.font = '900 180px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillText(activeProduct.name.slice(0, 2).toUpperCase(), W / 2, boxY + 460);

        ctx.font = '900 64px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(activeProduct.name.slice(0, 24), W / 2, boxY + 590);

        ctx.font = '700 32px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = '#BFDBFE';
        ctx.fillText(
          totalStock > 0 ? `${totalStock} IN STOCK · READY FOR DISPATCH` : 'AVAILABLE TO ORDER',
          W / 2,
          boxY + 670
        );
        ctx.textAlign = 'left';
      }

      // Top Brand Header Bar
      ctx.font = '900 44px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = style === 'brand' ? '#FFFFFF' : '#FFFFFF';
      ctx.fillText(merchantName.slice(0, 22), 96, 165);

      ctx.font = '700 26px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = style === 'brand' ? '#DBEAFE' : '#60A5FA';
      ctx.fillText('VERIFIED BY YOSELL · INSTANT WHATSAPP CHECKOUT', 96, 215);

      // SKU Pill Top-Right
      drawRoundedRect(ctx, W - 340, 120, 244, 68, 34);
      ctx.fillStyle = style === 'brand' ? 'rgba(255,255,255,0.22)' : 'rgba(37, 99, 235, 0.35)';
      ctx.fill();
      ctx.font = '800 28px Consolas, monospace';
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.fillText(activeProduct.sku, W - 218, 164);
      ctx.textAlign = 'left';

      // Bottom Product Title + Price Pill + Automated Checkout CTA
      const textDark = style === 'brand';
      ctx.font = '900 68px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = textDark ? '#0F172A' : '#FFFFFF';
      ctx.fillText(activeProduct.name.slice(0, 24), 96, 1365);

      // Price Pill
      drawRoundedRect(ctx, 96, 1410, 480, 128, 32);
      ctx.fillStyle = '#2563EB';
      ctx.fill();
      ctx.font = '900 64px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.fillText(formatNaira(activeProduct.price_ngn), 336, 1496);
      ctx.textAlign = 'left';

      // Stock badge next to price
      drawRoundedRect(ctx, 600, 1410, 384, 128, 32);
      ctx.fillStyle = textDark ? '#ECFDF5' : 'rgba(16, 185, 129, 0.16)';
      ctx.fill();
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.font = '800 30px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = textDark ? '#047857' : '#34D399';
      ctx.textAlign = 'center';
      ctx.fillText(totalStock > 0 ? `${totalStock} UNITS READY` : 'IN STOCK', 792, 1468);
      ctx.font = '600 24px "Segoe UI", system-ui, sans-serif';
      ctx.fillText('Lekki · Ikeja · Abuja', 792, 1510);
      ctx.textAlign = 'left';

      // Bottom CTA Strip
      drawRoundedRect(ctx, 96, 1595, W - 192, 180, 36);
      ctx.fillStyle = textDark ? '#0F172A' : 'rgba(255,255,255,0.08)';
      ctx.fill();
      ctx.font = '800 36px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.fillText('TAP THE ORDER LINK IN CAPTION TO BUY NOW', W / 2, 1672);
      ctx.font = '600 26px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#93C5FD';
      ctx.fillText('Instant Bank Quote · Fake Alert Shield · QR Receipt & Rider PIN', W / 2, 1728);
      ctx.textAlign = 'left';
    };

    if (photoDataUrl) {
      const img = new Image();
      img.onload = () => paintPoster(img);
      img.onerror = () => paintPoster(null);
      img.src = photoDataUrl;
    } else {
      paintPoster(null);
    }
  }, [activeProduct, merchantName, photoByProduct, style]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeProduct) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoByProduct((prev) => ({ ...prev, [activeProduct.id]: reader.result as string }));
        onNotify(`Loaded photo for ${activeProduct.name}`);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCopyCaption = async () => {
    try {
      await navigator.clipboard.writeText(customCaption);
      setCopiedCaption(true);
      setTimeout(() => setCopiedCaption(false), 1800);
      onNotify('Caption + Smart YoSell Order Link copied!');
    } catch {
      onNotify('Select and copy the caption text below.');
    }
  };

  const handleShareOrDownload = async () => {
    if (!activeProduct || !canvasRef.current) return;
    setSharing(true);
    try {
      // Copy caption FIRST (WhatsApp drops text when sharing images from web!)
      try {
        await navigator.clipboard.writeText(customCaption);
      } catch {
        // ignore clipboard permission on insecure context
      }

      const blob = await new Promise<Blob | null>((resolve) =>
        canvasRef.current!.toBlob(resolve, 'image/png')
      );
      if (!blob) return;

      const file = new File([blob], `yosell-status-${activeProduct.sku.toLowerCase()}.png`, {
        type: 'image/png',
      });

      const nav = navigator as Navigator & {
        canShare?: (data: { files?: File[] }) => boolean;
      };

      if (nav.share && nav.canShare?.({ files: [file] })) {
        await nav.share({
          files: [file],
          title: `${activeProduct.name} — ${formatNaira(activeProduct.price_ngn)}`,
          text: customCaption,
        });
        onNotify('Caption copied & Status image shared! Long-press paste in WhatsApp Status.');
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = file.name;
        a.click();
        URL.revokeObjectURL(url);
        onNotify('9:16 Status PNG downloaded + Caption copied! Paste straight into WhatsApp Status.');
      }

      setPostedIds((prev) => (prev.includes(activeProduct.id) ? prev : [...prev, activeProduct.id]));
    } catch {
      onNotify('Share cancelled — you can still download the PNG or copy the caption.');
    } finally {
      setSharing(false);
    }
  };

  const handleNextInRun = () => {
    if (!activeProduct || products.length < 2) return;
    const idx = products.findIndex((p) => p.id === activeProduct.id);
    const next = products[(idx + 1) % products.length];
    setSelectedId(next.id);
  };

  if (!activeProduct) {
    return (
      <div className="rounded-2xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
        Add a product in Catalog &amp; Branches first to create 9:16 WhatsApp Status posters.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Banner: Why YoSell Status Studio beats standalone status posters */}
      <div className="rounded-3xl bg-[#0B1220] p-5 sm:p-6 text-white shadow-lg">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/20 border border-blue-400/30 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-blue-300">
              <Sparkles className="h-3.5 w-3.5" />
              Status-to-Settlement Loop · 5 Nigerian Languages
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight">
              WhatsApp Status Studio &amp; Morning Run
            </h2>
            <p className="max-w-2xl text-xs sm:text-sm text-slate-300">
              Generate 9:16 Status posters with AI captions in{' '}
              <strong className="text-white">English, Pidgin, Yorùbá, Hausa &amp; Igbo</strong>. When a buyer taps
              your Status link, YoSell&apos;s WhatsApp Bot immediately locks branch stock, quotes the bank account,
              blocks fake alerts, and issues a QR receipt + Rider PIN.
            </p>
          </div>
          <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 shrink-0">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Morning Run</div>
              <div className="text-lg font-black text-emerald-400">
                {postedIds.length} / {products.length} Posted
              </div>
            </div>
            <button
              type="button"
              onClick={handleNextInRun}
              className="rounded-xl bg-[#2563EB] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-blue-500 transition"
            >
              Next Item →
            </button>
          </div>
        </div>
      </div>

      {/* Main Studio Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Live 9:16 Poster Preview */}
        <div className="lg:col-span-5 space-y-3">
          <div className="rounded-3xl border border-gray-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex gap-1.5">
                {STYLE_META.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStyle(s.id)}
                    className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                      style === s.id
                        ? 'bg-[#2563EB] text-white'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-[#1D4ED8] hover:bg-blue-100 transition">
                <ImagePlus className="h-3.5 w-3.5" />
                {photoByProduct[activeProduct.id] ? 'Change Photo' : 'Add Photo'}
                <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
              </label>
            </div>

            <div className="mx-auto max-w-[300px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 shadow-xl">
              <canvas ref={canvasRef} className="block h-auto w-full" />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleShareOrDownload}
                disabled={sharing}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] py-3 px-3 text-xs font-extrabold text-white hover:bg-blue-700 transition shadow-sm"
              >
                <Share2 className="h-4 w-4" />
                {sharing ? 'Preparing…' : 'Share / Save PNG'}
              </button>
              <button
                type="button"
                onClick={handleCopyCaption}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-300 bg-white py-3 px-3 text-xs font-extrabold text-slate-900 hover:bg-gray-50 transition"
              >
                {copiedCaption ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                {copiedCaption ? 'Copied!' : 'Copy Caption'}
              </button>
            </div>
            <p className="mt-2 text-center text-[11px] text-gray-500">
              Caption auto-copies to clipboard when sharing so your WhatsApp number stays 100% ban-safe.
            </p>
          </div>
        </div>

        {/* Right: Catalog Selector + 5-Language AI Caption + Smart Order Link */}
        <div className="lg:col-span-7 space-y-5">
          {/* Product Picker */}
          <div className="rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-extrabold text-slate-900">1. Pick Product from Live Catalog</h3>
              <span className="text-xs font-semibold text-gray-500">{products.length} synced SKUs</span>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2 max-h-56 overflow-y-auto pr-1">
              {products.map((p) => {
                const selected = p.id === activeProduct.id;
                const posted = postedIds.includes(p.id);
                const stock = p.stock_lekki + p.stock_ikeja + p.stock_abuja;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedId(p.id)}
                    className={`flex items-center justify-between rounded-2xl border p-3 text-left transition ${
                      selected
                        ? 'border-[#2563EB] bg-blue-50/70 ring-1 ring-[#2563EB]'
                        : 'border-gray-200 bg-white hover:border-blue-300'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-extrabold text-slate-900">{p.name}</span>
                        {posted && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-gray-500">
                        {p.sku} · {stock} in stock
                      </div>
                    </div>
                    <span className="ml-2 shrink-0 text-xs font-black text-[#1D4ED8]">
                      {formatNaira(p.price_ngn)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5-Language AI Caption Engine */}
          <div className="rounded-3xl border border-gray-200 bg-white p-5 shadow-sm space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Languages className="h-4 w-4 text-[#2563EB]" />
                <h3 className="text-sm font-extrabold text-slate-900">2. AI Sales Caption (5 Languages)</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setVariantIdx((v) => v + 1)}
                  className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-gray-50 px-3 py-1 text-[11px] font-bold text-slate-700 hover:bg-gray-100 transition"
                >
                  <RefreshCw className="h-3 w-3" /> Rewrite
                </button>
                <button
                  type="button"
                  onClick={() => setShorter((s) => !s)}
                  className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                    shorter
                      ? 'bg-[#2563EB] text-white'
                      : 'border border-gray-200 bg-gray-50 text-slate-700 hover:bg-gray-100'
                  }`}
                >
                  {shorter ? 'Full Version' : 'Shorter'}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {LANG_META.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setLang(item.id)}
                  className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                    lang === item.id
                      ? 'bg-[#0B1220] text-white'
                      : 'border border-gray-200 bg-white text-slate-700 hover:bg-gray-50'
                  }`}
                >
                  {item.label}
                  {item.badge && (
                    <span className="rounded bg-blue-500/20 px-1 py-0.5 text-[9px] font-extrabold text-blue-300">
                      {item.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>

            <textarea
              rows={5}
              value={customCaption}
              onChange={(e) => setCustomCaption(e.target.value)}
              className="w-full rounded-2xl border border-gray-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-900 focus:border-[#2563EB] focus:outline-none"
            />

            {englishMeaning && (
              <div className="rounded-xl border border-blue-100 bg-blue-50/70 px-3.5 py-2.5 text-[11px] text-blue-950">
                <strong className="font-bold">English meaning:</strong> {englishMeaning}
              </div>
            )}

            {/* Automated Smart Order Link Callout */}
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-900">
                  <Zap className="h-3.5 w-3.5 text-emerald-600" />
                  YoSell Automated WhatsApp Order Link Embedded
                </div>
                <a
                  href={orderLink}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:underline"
                >
                  Test Link in WhatsApp <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <div className="font-mono text-[11px] text-emerald-900/80 break-all">{orderLink}</div>
              <p className="text-[11px] text-emerald-800">
                When a buyer taps this link from your Status, YoSell&apos;s bot automatically detects{' '}
                <strong>{activeProduct.sku}</strong>, reserves branch stock, sends a dedicated bank account, blocks fake
                screenshots, and issues a verified QR receipt + 4-digit Rider PIN.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
