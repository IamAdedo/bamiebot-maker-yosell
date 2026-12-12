import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  ExternalLink,
  MapPin,
  MessageSquareText,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { StatusBadge } from '../components/StatusBadge';
import { api, type Branch, type Merchant, type Order, type Product } from '../lib/api';
import { formatNaira, parseVariants } from '../lib/format';

interface CartLine {
  product: Product;
  variant: string;
  quantity: number;
}

export function StorefrontPage() {
  const { slug = 'zuri-lagos' } = useParams();
  const [merchant, setMerchant] = useState<Merchant | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [category, setCategory] = useState('All');
  const [variantChoice, setVariantChoice] = useState<Record<number, string>>({});
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartOpen, setCartOpen] = useState(false);

  const [buyerName, setBuyerName] = useState('Tobi Balogun');
  const [buyerPhone, setBuyerPhone] = useState('+234 803 555 0198');
  const [branchName, setBranchName] = useState('Lekki Phase 1');
  const [deliveryAddress, setDeliveryAddress] = useState('15 Admiralty Road, Lekki Phase 1, Lagos');
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api.getStore(slug).then((res) => {
      setMerchant(res.merchant);
      setBranches(res.branches);
      setProducts(res.products);
      if (res.branches[0]) setBranchName(res.branches[0].name);
    });
  }, [slug]);

  const categories = ['All', ...Array.from(new Set(products.map((p) => p.category)))];
  const visibleProducts =
    category === 'All' ? products : products.filter((p) => p.category === category);

  const addToCart = (product: Product) => {
    const variant = variantChoice[product.id] || parseVariants(product.variants_json)[0] || 'Standard';
    setCart((prev) => {
      const idx = prev.findIndex((l) => l.product.id === product.id && l.variant === variant);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
        return copy;
      }
      return [...prev, { product, variant, quantity: 1 }];
    });
    setCartOpen(true);
  };

  const selectedBranch = branches.find((b) => b.name === branchName);
  const subtotal = cart.reduce((s, l) => s + l.product.price_ngn * l.quantity, 0);
  const deliveryFee = selectedBranch?.delivery_fee_ngn ?? 3500;
  const total = subtotal + (cart.length > 0 ? deliveryFee : 0);

  const checkout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0 || submitting) return;
    setSubmitting(true);
    try {
      const res = await api.createOrder({
        customerName: buyerName,
        customerPhone: buyerPhone,
        channel: 'storefront',
        branchName,
        deliveryAddress,
        deliveryZone: selectedBranch?.city || 'Lagos',
        items: cart.map((l) => ({
          productId: l.product.id,
          variant: l.variant,
          quantity: l.quantity,
        })),
      });
      setCreatedOrder(res.order);
      setCart([]);
    } finally {
      setSubmitting(false);
    }
  };

  const verifyStoreOrder = async () => {
    if (!createdOrder) return;
    const res = await api.simulatePayment(createdOrder.id, 'valid');
    if (res.order) setCreatedOrder(res.order);
  };

  return (
    <div className="min-h-screen bg-[#fcfcfc] text-[#16232e]">
      <Navbar />

      <div className="border-b border-gray-200/80 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-8 sm:px-6 lg:px-8">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#2563EB]/10 px-3 py-1 text-xs font-bold text-[#1D4ED8]">
              <ShieldCheck className="h-3.5 w-3.5" />
              YoSell Verified Storefront
            </div>
            <h1 className="mt-2 font-heading text-3xl font-extrabold text-gray-900">
              {merchant?.name || 'Zuri Streetwear & Tech'}
            </h1>
            <p className="mt-1 text-sm text-gray-600">{merchant?.tagline}</p>
            <div className="mt-3 flex flex-wrap gap-3 text-xs text-gray-500">
              {branches.map((b) => (
                <span key={b.id} className="inline-flex items-center gap-1 rounded-lg bg-gray-100 px-2.5 py-1">
                  <MapPin className="h-3.5 w-3.5 text-blue-600" />
                  {b.name} ({formatNaira(b.delivery_fee_ngn)} delivery)
                </span>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/demo"
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-xs font-bold text-gray-800 hover:bg-gray-50"
            >
              <MessageSquareText className="h-4 w-4 text-blue-600" />
              Order via WhatsApp Bot
            </Link>
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0B0F17] px-4 py-2.5 text-xs font-bold text-white"
            >
              <ShoppingBag className="h-4 w-4" />
              Cart ({cart.reduce((s, c) => s + c.quantity, 0)})
            </button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap gap-2">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                category === cat
                  ? 'bg-[#0B0F17] text-white'
                  : 'border border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {visibleProducts.map((p) => {
            const variants = parseVariants(p.variants_json);
            const selectedVar = variantChoice[p.id] || variants[0];
            return (
              <div
                key={p.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <img src={p.image_url} alt={p.name} className="h-48 w-full object-cover" />
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-heading text-sm font-bold text-gray-900">{p.name}</h2>
                    <span className="font-mono text-sm font-extrabold text-blue-700">
                      {formatNaira(p.price_ngn)}
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-xs text-gray-500">{p.description}</p>

                  <div className="mt-auto pt-4">
                    <select
                      value={selectedVar}
                      onChange={(e) => setVariantChoice((prev) => ({ ...prev, [p.id]: e.target.value }))}
                      className="mb-2.5 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs font-medium"
                    >
                      {variants.map((v) => (
                        <option key={v} value={v}>{v}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => addToCart(p)}
                      className="w-full rounded-xl bg-[#0B0F17] py-2.5 text-xs font-bold text-white transition hover:bg-gray-800"
                    >
                      Add to Cart
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Cart & Checkout Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
              <h2 className="font-heading text-lg font-bold">Instant Verified Checkout</h2>
              <button type="button" onClick={() => setCartOpen(false)} className="rounded-lg p-1.5 hover:bg-gray-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {createdOrder ? (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-base font-extrabold text-gray-900">
                        {createdOrder.order_code}
                      </span>
                      <StatusBadge status={createdOrder.status} />
                    </div>
                    <p className="mt-2 text-sm font-semibold text-gray-900">
                      Transfer {formatNaira(createdOrder.total_ngn)} to:
                    </p>
                    <div className="mt-2 rounded-xl bg-[#0B0F17] p-3.5 font-mono text-white">
                      <p className="text-xs text-gray-400">{createdOrder.virtual_bank}</p>
                      <p className="text-lg font-bold text-blue-400">{createdOrder.virtual_account_number}</p>
                      <p className="text-[11px] text-gray-300">{createdOrder.virtual_account_name}</p>
                    </div>
                  </div>

                  {createdOrder.status === 'AWAITING_PAYMENT' ? (
                    <button
                      type="button"
                      onClick={verifyStoreOrder}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-sm font-bold text-white hover:bg-blue-700"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Simulate Bank Transfer Confirmation
                    </button>
                  ) : (
                    <div className="space-y-2 rounded-xl border border-blue-200 bg-white p-4">
                      <p className="text-sm font-bold text-blue-800">
                        Payment Verified! Delivery PIN: <span className="font-mono">{createdOrder.delivery_pin}</span>
                      </p>
                      <Link
                        to={`/receipt/${createdOrder.order_code}`}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0B0F17] py-2.5 text-xs font-bold text-white"
                      >
                        Open Cryptographic QR Receipt <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  )}
                </div>
              ) : cart.length === 0 ? (
                <p className="py-12 text-center text-sm text-gray-500">Your cart is empty.</p>
              ) : (
                <form onSubmit={checkout} className="space-y-4">
                  <div className="space-y-2.5">
                    {cart.map((line, i) => (
                      <div key={i} className="flex items-center justify-between rounded-xl border border-gray-200 p-3 text-sm">
                        <div>
                          <p className="font-semibold">{line.product.name}</p>
                          <p className="text-xs text-gray-500">{line.variant}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setCart((prev) =>
                                prev
                                  .map((l, idx) => (idx === i ? { ...l, quantity: l.quantity - 1 } : l))
                                  .filter((l) => l.quantity > 0)
                              )
                            }
                            className="rounded border p-1"
                          >
                            {line.quantity === 1 ? <Trash2 className="h-3 w-3" /> : <Minus className="h-3 w-3" />}
                          </button>
                          <span className="font-mono font-bold">{line.quantity}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setCart((prev) =>
                                prev.map((l, idx) => (idx === i ? { ...l, quantity: l.quantity + 1 } : l))
                              )
                            }
                            className="rounded border p-1"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-3 border-t border-gray-200 pt-4">
                    <input
                      required
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      placeholder="Full name"
                      className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
                    />
                    <input
                      required
                      value={buyerPhone}
                      onChange={(e) => setBuyerPhone(e.target.value)}
                      placeholder="WhatsApp phone (+234...)"
                      className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
                    />
                    <select
                      value={branchName}
                      onChange={(e) => setBranchName(e.target.value)}
                      className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
                    >
                      {branches.map((b) => (
                        <option key={b.id} value={b.name}>
                          {b.name} (+{formatNaira(b.delivery_fee_ngn)} delivery)
                        </option>
                      ))}
                    </select>
                    <input
                      required
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder="Delivery street address"
                      className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="rounded-xl bg-gray-50 p-3.5 text-sm">
                    <div className="flex justify-between text-gray-600">
                      <span>Subtotal</span>
                      <span className="font-mono">{formatNaira(subtotal)}</span>
                    </div>
                    <div className="mt-1 flex justify-between text-gray-600">
                      <span>Delivery</span>
                      <span className="font-mono">{formatNaira(deliveryFee)}</span>
                    </div>
                    <div className="mt-2 flex justify-between border-t border-gray-200 pt-2 font-bold">
                      <span>Total</span>
                      <span className="font-mono text-blue-700">{formatNaira(total)}</span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-xl bg-[#0B0F17] py-3 text-sm font-bold text-white hover:bg-gray-800"
                  >
                    {submitting ? 'Generating Virtual Account…' : `Generate Bank Transfer (${formatNaira(total)})`}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
