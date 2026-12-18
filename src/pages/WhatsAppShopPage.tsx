import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, Copy, ExternalLink, MoreVertical, ShieldCheck, ShoppingBag, X } from 'lucide-react';

interface ShopStore {
  id: number;
  slug: string;
  name: string;
  tagline: string;
  categories?: string;
  products_count?: number;
  settlement_provider?: string;
}

interface ShopProduct {
  id: number;
  sku: string;
  name: string;
  category: string;
  price_ngn: number;
  description: string;
  image_url: string;
  variants_json: string;
  stock_lekki: number;
  stock_ikeja: number;
  stock_abuja: number;
}

interface ShopBranch {
  id: number;
  name: string;
  city: string;
  delivery_fee_ngn: number;
}

interface CartItem {
  productId: number;
  name: string;
  variant: string;
  quantity: number;
  unitPriceNgn: number;
}

interface ConfirmedOrder {
  order_code: string;
  total_ngn: number;
  subtotal_ngn: number;
  delivery_fee_ngn: number;
  virtual_bank: string;
  virtual_account_number: string;
  virtual_account_name: string;
  branch_name: string;
  payment_provider: string;
}

type Step = 'welcome' | 'stores' | 'products' | 'detail' | 'cart' | 'delivery' | 'confirmed';

const AVATAR_COLORS = ['#0F766E', '#C2410C', '#4338CA', '#0369A1', '#7E22CE', '#15803D'];

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase() || 'YS';
}

function parseVariants(raw: string): string[] {
  try {
    const arr = JSON.parse(raw);
    if (Array.isArray(arr) && arr.length > 0) return arr.map(String);
  } catch {
    // ignore
  }
  return ['Standard'];
}

export function WhatsAppShopPage() {
  const { slug: routeSlug } = useParams<{ slug?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [step, setStep] = useState<Step>(routeSlug ? 'products' : 'welcome');
  const [stores, setStores] = useState<ShopStore[]>([]);
  const [selectedSlug, setSelectedSlug] = useState<string>(routeSlug || '');
  const [activeStore, setActiveStore] = useState<ShopStore | null>(null);
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [branches, setBranches] = useState<ShopBranch[]>([]);
  const [loading, setLoading] = useState(false);

  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);
  const [qty, setQty] = useState(1);
  const [selectedVariant, setSelectedVariant] = useState('Standard');

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartChoice, setCartChoice] = useState<'continue' | 'checkout' | 'remove'>('checkout');
  const [cartToast, setCartToast] = useState<string | null>(null);

  const [branchName, setBranchName] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState(searchParams.get('phone') || '');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<ConfirmedOrder | null>(null);
  const [copiedAcct, setCopiedAcct] = useState(false);

  // Load all active stores
  useEffect(() => {
    fetch('/api/shop/stores')
      .then((r) => r.json())
      .then((d: { stores?: ShopStore[] }) => {
        if (Array.isArray(d.stores)) setStores(d.stores);
      })
      .catch(() => {});
  }, []);

  // Load store details when a slug is chosen or present in URL
  const loadStore = async (slugToLoad: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/shop/stores/${encodeURIComponent(slugToLoad)}`);
      const data = (await res.json()) as {
        merchant?: ShopStore;
        products?: ShopProduct[];
        branches?: ShopBranch[];
        error?: string;
      };
      if (!res.ok || !data.merchant) {
        setErrorMsg(data.error || 'Store not found');
        setStep('stores');
        return;
      }
      setActiveStore(data.merchant);
      setProducts(data.products || []);
      setBranches(data.branches || []);
      if (data.branches?.[0]) setBranchName(data.branches[0].name);
      setStep('products');
    } catch {
      setErrorMsg('Failed to load store catalog');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (routeSlug) {
      setSelectedSlug(routeSlug);
      void loadStore(routeSlug);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeSlug]);

  const activeProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) || null,
    [products, selectedProductId]
  );

  const activeVariants = useMemo(
    () => (activeProduct ? parseVariants(activeProduct.variants_json) : ['Standard']),
    [activeProduct]
  );

  useEffect(() => {
    setSelectedVariant(activeVariants[0] || 'Standard');
    setQty(1);
  }, [activeProduct?.id, activeVariants]);

  const subtotalNgn = useMemo(
    () => cart.reduce((sum, it) => sum + it.unitPriceNgn * it.quantity, 0),
    [cart]
  );

  const chosenBranch = useMemo(
    () => branches.find((b) => b.name === branchName) || branches[0] || null,
    [branches, branchName]
  );

  const progressPct = useMemo(() => {
    switch (step) {
      case 'welcome': return 14;
      case 'stores': return 28;
      case 'products': return 44;
      case 'detail': return 58;
      case 'cart': return 72;
      case 'delivery': return 86;
      case 'confirmed': return 100;
    }
  }, [step]);

  const headerTitle = useMemo(() => {
    switch (step) {
      case 'welcome': return 'Order on WhatsApp';
      case 'stores': return 'Choose a store';
      case 'products':
      case 'detail':
      case 'cart':
        return 'Shop';
      case 'delivery': return 'Delivery';
      case 'confirmed': return 'Payment';
    }
  }, [step]);

  const handleBack = () => {
    setErrorMsg(null);
    if (step === 'stores') setStep('welcome');
    else if (step === 'products') setStep('stores');
    else if (step === 'detail') setStep('products');
    else if (step === 'cart') setStep('products');
    else if (step === 'delivery') setStep('cart');
    else if (step === 'confirmed') navigate('/');
    else navigate('/');
  };

  const handleAddToCart = () => {
    if (!activeProduct) return;
    setCart((prev) => [
      ...prev,
      {
        productId: activeProduct.id,
        name: activeProduct.name,
        variant: selectedVariant,
        quantity: qty,
        unitPriceNgn: activeProduct.price_ngn,
      },
    ]);
    setCartToast(`Added ${qty} × ${activeProduct.name}. Continue shopping or check out.`);
    setCartChoice('checkout');
    setStep('cart');
  };

  const handleCartContinue = () => {
    if (cartChoice === 'continue') {
      setStep('products');
    } else if (cartChoice === 'remove') {
      const next = cart.slice(0, -1);
      setCart(next);
      if (next.length === 0) setStep('products');
    } else {
      setStep('delivery');
    }
  };

  const handleCheckout = async () => {
    if (!activeStore || cart.length === 0) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/shop/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeSlug: activeStore.slug,
          customerName: customerName.trim() || 'WhatsApp Shopper',
          customerPhone: customerPhone.trim() || undefined,
          items: cart.map((c) => ({
            productId: c.productId,
            variant: c.variant,
            quantity: c.quantity,
          })),
          branchName: chosenBranch?.name || 'Store Pickup',
          deliveryAddress: deliveryAddress.trim(),
        }),
      });
      const data = (await res.json()) as { order?: ConfirmedOrder; error?: string };
      if (!res.ok || !data.order) {
        setErrorMsg(data.error || 'Checkout failed. Please try again.');
        return;
      }
      setConfirmed(data.order);
      setStep('confirmed');
    } catch {
      setErrorMsg('Network error placing order.');
    } finally {
      setSubmitting(false);
    }
  };

  const copyAccount = async () => {
    if (!confirmed) return;
    try {
      await navigator.clipboard.writeText(confirmed.virtual_account_number);
      setCopiedAcct(true);
      setTimeout(() => setCopiedAcct(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#060D11] text-[#E9EDEF] flex items-center justify-center sm:p-4">
      {/* Dark-mode WhatsApp Flow Bottom Sheet Shell */}
      <div className="w-full max-w-[430px] min-h-screen sm:min-h-[780px] sm:max-h-[92vh] bg-[#0B141A] sm:rounded-[28px] sm:border sm:border-[#202C33] shadow-2xl flex flex-col overflow-hidden">
        {/* Top Grabber */}
        <div className="flex justify-center pt-2.5 pb-1">
          <div className="h-1 w-10 rounded-full bg-[#374248]" />
        </div>

        {/* Sheet Header */}
        <div className="flex items-center justify-between px-4 py-2.5">
          <button
            type="button"
            onClick={handleBack}
            className="p-1.5 rounded-full text-[#E9EDEF] hover:bg-[#202C33] transition"
            aria-label="Back"
          >
            {step === 'welcome' ? <X className="h-5 w-5" /> : <ArrowLeft className="h-5 w-5" />}
          </button>
          <span className="text-[16px] font-semibold tracking-tight text-[#E9EDEF]">{headerTitle}</span>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="p-1.5 rounded-full text-[#8696A0] hover:bg-[#202C33] transition"
            aria-label="Menu"
          >
            <MoreVertical className="h-5 w-5" />
          </button>
        </div>

        {/* WhatsApp Green Progress Bar */}
        <div className="h-[3px] w-full bg-[#202C33]">
          <div
            className="h-full bg-[#00A884] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Scrollable Sheet Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {errorMsg && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          {/* ==================== STEP 1: WELCOME ==================== */}
          {step === 'welcome' && (
            <div className="space-y-6">
              <div className="rounded-2xl bg-gradient-to-br from-[#10B981] via-[#059669] to-[#047857] p-7 flex items-center justify-between shadow-lg">
                <div className="flex h-24 w-24 items-center justify-center rounded-2xl bg-white/95 text-[#047857] shadow-md">
                  <ShoppingBag className="h-12 w-12" />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {['#F59E0B', '#EF4444', '#38BDF8', '#A855F7', '#14B8A6', '#84CC16'].map((c) => (
                    <div
                      key={c}
                      className="h-9 w-9 rounded-lg shadow-sm flex items-center justify-center"
                      style={{ backgroundColor: c }}
                    >
                      <div className="h-3 w-3 rounded-full bg-white/90" />
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                <h1 className="text-[22px] font-bold text-white leading-snug">What do you want to order?</h1>
                <p className="text-[14px] text-[#AEBAC1] leading-relaxed">
                  Find a verified store and check out without leaving WhatsApp. Payments verify automatically — zero
                  fake screenshots needed.
                </p>
              </div>
            </div>
          )}

          {/* ==================== STEP 2: CHOOSE A STORE ==================== */}
          {step === 'stores' && (
            <div className="space-y-4">
              <div className="text-xs font-semibold text-[#8696A0]">Stores ({stores.length})</div>
              {stores.length === 0 ? (
                <div className="rounded-2xl border border-[#202C33] bg-[#111B21] p-6 text-center text-sm text-[#8696A0]">
                  Loading active YoSell stores…
                </div>
              ) : (
                <div className="space-y-2">
                  {stores.map((st, idx) => {
                    const selected = selectedSlug === st.slug;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setSelectedSlug(st.slug)}
                        className="w-full flex items-center justify-between gap-3 rounded-2xl px-2 py-2.5 text-left hover:bg-[#111B21] transition"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div
                            className="h-14 w-14 rounded-xl flex items-center justify-center text-lg font-extrabold text-white shrink-0"
                            style={{ backgroundColor: AVATAR_COLORS[idx % AVATAR_COLORS.length] }}
                          >
                            {initials(st.name)}
                          </div>
                          <div className="min-w-0">
                            <div className="text-[15px] font-semibold text-[#E9EDEF] truncate">{st.name}</div>
                            <div className="text-xs text-[#8696A0] truncate mt-0.5">
                              {st.products_count ?? 0} item(s) · {st.slug.toUpperCase()}
                            </div>
                          </div>
                        </div>
                        <div
                          className={`h-5 w-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                            selected ? 'border-[#00A884] bg-[#00A884]' : 'border-[#8696A0]'
                          }`}
                        >
                          {selected && <div className="h-2 w-2 rounded-full bg-[#0B141A]" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ==================== STEP 3: CHOOSE A PRODUCT ==================== */}
          {step === 'products' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-[21px] font-bold text-white">{activeStore?.name || 'Store'}</h2>
                <div className="text-xs font-semibold text-[#8696A0] mt-1">
                  Choose a product {cart.length > 0 ? `· ${cart.length} in cart` : ''}
                </div>
              </div>

              {loading ? (
                <div className="py-10 text-center text-sm text-[#8696A0]">Loading store items…</div>
              ) : products.length === 0 ? (
                <div className="rounded-2xl border border-[#202C33] bg-[#111B21] p-6 text-center text-sm text-[#8696A0]">
                  This store has not added any products yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {products.map((p) => {
                    const selected = selectedProductId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedProductId(p.id)}
                        className="w-full flex items-center justify-between gap-3 rounded-2xl px-2 py-2.5 text-left hover:bg-[#111B21] transition"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <img
                            src={p.image_url}
                            alt={p.name}
                            className="h-14 w-14 rounded-xl object-cover bg-[#111B21] border border-[#202C33] shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-[15px] font-semibold text-[#E9EDEF] truncate">{p.name}</div>
                            <div className="text-xs text-[#8696A0] mt-0.5">
                              {p.category} · NGN {p.price_ngn.toLocaleString('en-NG')}
                            </div>
                          </div>
                        </div>
                        <div
                          className={`h-5 w-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                            selected ? 'border-[#00A884] bg-[#00A884]' : 'border-[#8696A0]'
                          }`}
                        >
                          {selected && <div className="h-2 w-2 rounded-full bg-[#0B141A]" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ==================== STEP 4: PRODUCT DETAIL ==================== */}
          {step === 'detail' && activeProduct && (
            <div className="space-y-4">
              <div className="text-[18px] font-bold text-white">{activeStore?.name}</div>
              <div className="rounded-2xl overflow-hidden bg-[#111B21] border border-[#202C33]">
                <img
                  src={activeProduct.image_url}
                  alt={activeProduct.name}
                  className="w-full h-56 object-cover"
                />
              </div>
              <div>
                <h2 className="text-[20px] font-bold text-white">{activeProduct.name}</h2>
                <div className="text-[17px] font-bold text-[#00A884] mt-1">
                  NGN {activeProduct.price_ngn.toLocaleString('en-NG')}
                </div>
                <p className="text-xs text-[#AEBAC1] mt-1.5 leading-relaxed">{activeProduct.description}</p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8696A0] mb-1.5">Quantity</label>
                <select
                  value={qty}
                  onChange={(e) => setQty(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#2A3942] bg-[#111B21] px-4 py-3 text-sm text-[#E9EDEF] focus:border-[#00A884] focus:outline-none"
                >
                  {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? 'unit' : 'units'} — NGN {(activeProduct.price_ngn * n).toLocaleString('en-NG')}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#8696A0]">Size / Variant</div>
                {activeVariants.map((v) => {
                  const sel = selectedVariant === v;
                  return (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setSelectedVariant(v)}
                      className="w-full flex items-center justify-between rounded-xl px-3 py-2.5 text-sm text-[#E9EDEF] hover:bg-[#111B21]"
                    >
                      <span>{v}</span>
                      <div
                        className={`h-5 w-5 rounded-full border-2 flex items-center justify-center ${
                          sel ? 'border-[#00A884] bg-[#00A884]' : 'border-[#8696A0]'
                        }`}
                      >
                        {sel && <div className="h-2 w-2 rounded-full bg-[#0B141A]" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ==================== STEP 5: CART ==================== */}
          {step === 'cart' && (
            <div className="space-y-5">
              <div className="text-[20px] font-bold text-white">{activeStore?.name}</div>

              <div className="space-y-1.5 text-sm text-[#E9EDEF]">
                <div className="text-xs font-semibold text-[#8696A0]">🛒 Your cart</div>
                {cart.map((item, i) => (
                  <div key={`${item.productId}-${i}`} className="text-[14px]">
                    {item.quantity} × {item.name} ({item.variant}) — NGN{' '}
                    {(item.unitPriceNgn * item.quantity).toLocaleString('en-NG')}
                  </div>
                ))}
              </div>

              <div className="text-[18px] font-extrabold text-white">
                Subtotal: NGN {subtotalNgn.toLocaleString('en-NG')}
              </div>

              <div className="space-y-2 pt-2">
                <div className="text-xs font-semibold text-[#8696A0]">What next?</div>
                {[
                  { id: 'continue' as const, label: 'Continue shopping' },
                  { id: 'checkout' as const, label: 'Checkout' },
                  { id: 'remove' as const, label: 'Remove last item' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCartChoice(opt.id)}
                    className="w-full flex items-center justify-between py-2.5 text-[15px] text-[#E9EDEF]"
                  >
                    <span>{opt.label}</span>
                    <div
                      className={`h-5 w-5 rounded-full border-2 flex items-center justify-center ${
                        cartChoice === opt.id ? 'border-[#00A884] bg-[#00A884]' : 'border-[#8696A0]'
                      }`}
                    >
                      {cartChoice === opt.id && <div className="h-2 w-2 rounded-full bg-[#0B141A]" />}
                    </div>
                  </button>
                ))}
              </div>

              {cartToast && (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-white px-4 py-3 text-xs font-semibold text-[#0B141A] shadow-lg">
                  <span>{cartToast}</span>
                  <button
                    type="button"
                    onClick={() => setCartToast(null)}
                    className="font-extrabold text-[#00A884] shrink-0"
                  >
                    OK
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ==================== STEP 6: DELIVERY ==================== */}
          {step === 'delivery' && (
            <div className="space-y-4">
              <h2 className="text-[20px] font-bold text-white">Where should we deliver?</h2>

              <div>
                <label className="block text-xs font-semibold text-[#8696A0] mb-1.5">Delivery area</label>
                <select
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  className="w-full rounded-xl border border-[#2A3942] bg-[#111B21] px-4 py-3.5 text-sm text-[#E9EDEF] focus:border-[#00A884] focus:outline-none"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.name}>
                      {b.name} ({b.city}) — NGN {b.delivery_fee_ngn.toLocaleString('en-NG')}
                    </option>
                  ))}
                  {branches.length === 0 && <option value="Store Pickup">Store Pickup — NGN 0</option>}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8696A0] mb-1.5">
                  Delivery address (optional)
                </label>
                <textarea
                  rows={3}
                  maxLength={600}
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="House number, street and landmark. Leave blank for store pickup."
                  className="w-full rounded-xl border border-[#2A3942] bg-[#111B21] px-4 py-3 text-sm text-[#E9EDEF] placeholder-[#667781] focus:border-[#00A884] focus:outline-none"
                />
                <div className="text-right text-[11px] text-[#8696A0] mt-1">{deliveryAddress.length} / 600</div>
              </div>

              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#8696A0] mb-1">Your name</label>
                  <input
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Tunde Balogun"
                    className="w-full rounded-xl border border-[#2A3942] bg-[#111B21] px-4 py-3 text-sm text-[#E9EDEF] focus:border-[#00A884] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#8696A0] mb-1">
                    WhatsApp phone (for instant receipt)
                  </label>
                  <input
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="e.g. 0803 123 4567"
                    className="w-full rounded-xl border border-[#2A3942] bg-[#111B21] px-4 py-3 text-sm text-[#E9EDEF] focus:border-[#00A884] focus:outline-none"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-[#202C33] bg-[#111B21] p-3.5 flex items-center justify-between text-sm">
                <span className="text-[#8696A0]">Total due (incl. delivery)</span>
                <span className="font-extrabold text-[#00A884]">
                  NGN {(subtotalNgn + (chosenBranch?.delivery_fee_ngn || 0)).toLocaleString('en-NG')}
                </span>
              </div>
            </div>
          )}

          {/* ==================== STEP 7: ORDER CONFIRMED + PAYMENT ==================== */}
          {step === 'confirmed' && confirmed && (
            <div className="space-y-5">
              <div className="space-y-1.5">
                <h2 className="text-[22px] font-extrabold text-white">Order confirmed ✅</h2>
                <p className="text-sm text-[#E9EDEF]">Order {confirmed.order_code} is confirmed.</p>
                <p className="text-base font-extrabold text-white">
                  Total due: NGN {confirmed.total_ngn.toLocaleString('en-NG')}
                </p>
              </div>

              <div className="rounded-2xl border border-[#00A884]/40 bg-[#111B21] p-4 space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wider text-[#00A884]">
                  Transfer Directly ({confirmed.virtual_bank})
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-2xl font-extrabold text-white tracking-wide">
                    {confirmed.virtual_account_number}
                  </span>
                  <button
                    type="button"
                    onClick={copyAccount}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#202C33] px-3 py-1.5 text-xs font-bold text-[#00A884]"
                  >
                    {copiedAcct ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedAcct ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <div className="text-xs text-[#AEBAC1]">{confirmed.virtual_account_name}</div>
              </div>

              <p className="text-xs text-[#8696A0] leading-relaxed">
                We verify every payment automatically via {confirmed.payment_provider.toUpperCase()} — no screenshots
                needed. Your cryptographic QR receipt &amp; Delivery PIN land in your WhatsApp chat the moment it&apos;s
                confirmed.
              </p>

              <button
                type="button"
                onClick={() => navigate(`/receipt/${confirmed.order_code}`)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#00A884]/40 bg-[#00A884]/10 py-3 text-sm font-bold text-[#00A884] hover:bg-[#00A884]/20 transition"
              >
                <ExternalLink className="h-4 w-4" /> Open Live Order Receipt &amp; Status
              </button>
            </div>
          )}
        </div>

        {/* Sticky Bottom CTA + "Managed by YoSell" Footer */}
        <div className="border-t border-[#202C33] bg-[#0B141A] px-5 pt-3.5 pb-4 space-y-3">
          {step === 'welcome' && (
            <button
              type="button"
              onClick={() => setStep('stores')}
              className="w-full rounded-full bg-[#00A884] py-3 text-sm font-bold text-[#062E25] hover:bg-[#06CF9C] transition"
            >
              Browse stores
            </button>
          )}
          {step === 'stores' && (
            <button
              type="button"
              disabled={!selectedSlug}
              onClick={() => void loadStore(selectedSlug)}
              className="w-full rounded-full bg-[#00A884] py-3 text-sm font-bold text-[#062E25] hover:bg-[#06CF9C] transition disabled:opacity-40"
            >
              Continue
            </button>
          )}
          {step === 'products' && (
            <button
              type="button"
              disabled={!selectedProductId}
              onClick={() => setStep('detail')}
              className="w-full rounded-full bg-[#00A884] py-3 text-sm font-bold text-[#062E25] hover:bg-[#06CF9C] transition disabled:opacity-40"
            >
              Continue
            </button>
          )}
          {step === 'detail' && (
            <button
              type="button"
              onClick={handleAddToCart}
              className="w-full rounded-full bg-[#00A884] py-3 text-sm font-bold text-[#062E25] hover:bg-[#06CF9C] transition"
            >
              Add to cart
            </button>
          )}
          {step === 'cart' && (
            <button
              type="button"
              onClick={handleCartContinue}
              className="w-full rounded-full bg-[#00A884] py-3 text-sm font-bold text-[#062E25] hover:bg-[#06CF9C] transition"
            >
              Continue
            </button>
          )}
          {step === 'delivery' && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleCheckout()}
              className="w-full rounded-full bg-[#00A884] py-3 text-sm font-bold text-[#062E25] hover:bg-[#06CF9C] transition disabled:opacity-40"
            >
              {submitting ? 'Confirming order…' : 'Continue'}
            </button>
          )}
          {step === 'confirmed' && (
            <button
              type="button"
              onClick={() => navigate('/')}
              className="w-full rounded-full bg-[#00A884] py-3 text-sm font-bold text-[#062E25] hover:bg-[#06CF9C] transition"
            >
              Done
            </button>
          )}

          <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#8696A0]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#00A884]" />
            <span>
              Managed by <strong className="text-[#E9EDEF]">YoSell</strong> · Verified Checkout
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
