import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  CreditCard,
  MapPin,
  MessageSquare,
  Package,
  Plus,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { YoSellMark } from '../components/Navbar';
import { api, type LiveWhatsAppState, type PlanId } from '../lib/api';
import { useAuth } from '../lib/auth';

const STEPS = [
  { id: 1, title: 'Store Profile', icon: Building2 },
  { id: 2, title: 'Branches', icon: MapPin },
  { id: 3, title: 'Bank Payout', icon: CreditCard },
  { id: 4, title: 'Starter Catalog', icon: Package },
  { id: 5, title: 'Plan & WhatsApp', icon: MessageSquare },
];

export function OnboardingPage() {
  const { user, merchant, loading, refresh } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Step 1: Profile
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [tagline, setTagline] = useState('');
  const [category, setCategory] = useState('Fashion & Apparel');
  const [city, setCity] = useState('Lagos');
  const [whatsappNumber, setWhatsappNumber] = useState('');

  // Step 2: Branches
  const [branches, setBranches] = useState([
    { name: 'Lekki Phase 1', city: 'Lagos Island', address: 'Admiralty Way, Lekki', delivery_fee_ngn: 3500 },
  ]);

  // Step 3: Bank Settlement
  const [bankName, setBankName] = useState('Providus Bank');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState('');
  const [settlementProvider, setSettlementProvider] = useState<'monnify' | 'paystack'>('monnify');

  // Step 4: Starter Catalog
  const [products, setProducts] = useState([
    { name: 'Signature Streetwear Hoodie', category: 'Apparel', price_ngn: 45000, stock: 15 },
    { name: 'Essential Everyday Tee', category: 'Apparel', price_ngn: 20000, stock: 25 },
  ]);

  // Step 5: Plan & Live WhatsApp
  const [plan, setPlan] = useState<PlanId>('starter');
  const [waState, setWaState] = useState<LiveWhatsAppState | null>(null);
  const [pairingPhone, setPairingPhone] = useState('');
  const [waBusy, setWaBusy] = useState(false);

  useEffect(() => {
    if (!loading && !user) {
      navigate('/login');
    }
  }, [loading, user, navigate]);

  useEffect(() => {
    if (merchant) {
      setName(merchant.name || '');
      setSlug(merchant.slug || '');
      setTagline(merchant.tagline || '');
      setCategory(merchant.category || 'Fashion & Apparel');
      setCity(merchant.city || 'Lagos');
      setWhatsappNumber(merchant.whatsapp_number || '');
      setBankName(merchant.bank_name || 'Providus Bank');
      setAccountNumber(merchant.account_number === '0000000000' ? '' : merchant.account_number || '');
      setAccountName(merchant.account_name || merchant.name?.toUpperCase() || '');
      setSettlementProvider(merchant.settlement_provider || 'monnify');
      setPlan(merchant.plan || 'starter');
    }
  }, [merchant]);

  useEffect(() => {
    if (step !== 5) return;
    let active = true;
    const poll = () => {
      api
        .getLiveWhatsAppStatus()
        .then((s) => {
          if (active) setWaState(s);
        })
        .catch(() => {});
    };
    poll();
    const t = setInterval(poll, 3000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [step]);

  const handleConnectWhatsApp = async (withPhone = false) => {
    setWaBusy(true);
    try {
      const s = await api.connectLiveWhatsApp(withPhone ? pairingPhone : undefined);
      setWaState(s);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setWaBusy(false);
    }
  };

  const handleFinish = async () => {
    setError('');
    setSaving(true);
    try {
      await api.completeOnboarding({
        name,
        slug,
        tagline,
        category,
        city,
        whatsapp_number: whatsappNumber,
        bank_name: bankName,
        account_number: accountNumber || '0123456789',
        account_name: accountName || name.toUpperCase(),
        settlement_provider: settlementProvider,
        plan,
        branches: branches.filter((b) => b.name.trim()),
        products: products.filter((p) => p.name.trim() && Number(p.price_ngn) > 0),
      });
      await refresh();
      navigate('/dashboard');
    } catch (err) {
      setError((err as Error).message || 'Could not save onboarding.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fcfcfc] text-sm text-slate-600">
        Loading your workspace...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#fcfcfc] light-dot-grid pb-16">
      <header className="border-b border-gray-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link to="/">
            <YoSellMark />
          </Link>
          <div className="flex items-center gap-3 text-xs font-semibold text-slate-600">
            <span className="hidden sm:inline">Step {step} of 5</span>
            <Link to="/dashboard" className="rounded-full border border-gray-200 px-3.5 py-1.5 hover:bg-gray-50">
              Skip to Console
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-8 sm:px-6">
        {/* Progress Stepper */}
        <div className="mb-7 grid grid-cols-5 gap-2">
          {STEPS.map((s) => {
            const Icon = s.icon;
            const active = s.id === step;
            const done = s.id < step;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(s.id)}
                className={`flex flex-col items-center gap-1.5 rounded-2xl border p-2.5 text-center transition ${
                  active
                    ? 'border-[#2563EB] bg-blue-50 text-[#1D4ED8]'
                    : done
                      ? 'border-blue-200 bg-white text-[#2563EB]'
                      : 'border-gray-200 bg-white text-slate-400'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="hidden text-[11px] font-bold sm:block">{s.title}</span>
              </button>
            );
          })}
        </div>

        <div className="rounded-3xl border border-gray-200/90 bg-white p-6 shadow-sm sm:p-8">
          {error && (
            <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700">
              {error}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <h1 className="font-heading text-2xl text-[#0f172a]">1. Store Identity & Public Handle</h1>
              <p className="text-sm text-slate-600">
                Buyers will see this on your YoSell storefront link and verified QR receipts.
              </p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">Store Name</label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                    Public Store URL Slug
                  </label>
                  <div className="flex items-center rounded-xl border border-gray-300 px-3 py-2.5 text-sm focus-within:border-[#2563EB]">
                    <span className="font-mono text-xs text-slate-400">/store/</span>
                    <input
                      value={slug}
                      onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                      className="w-full bg-transparent pl-1 font-mono text-sm focus:outline-none"
                    />
                  </div>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">Store Tagline</label>
                <input
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">Category</label>
                  <input
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">City</label>
                  <input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">WhatsApp Number</label>
                  <input
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value)}
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="font-heading text-2xl text-[#0f172a]">2. Branches & Delivery Fees</h1>
                  <p className="text-sm text-slate-600">
                    YoSell auto-routes WhatsApp orders to the branch closest to the buyer.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setBranches((prev) => [
                      ...prev,
                      { name: '', city, address: '', delivery_fee_ngn: 3000 },
                    ])
                  }
                  className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3.5 py-2 text-xs font-bold text-[#1D4ED8] hover:bg-blue-100"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Branch
                </button>
              </div>
              <div className="space-y-3">
                {branches.map((b, idx) => (
                  <div key={idx} className="grid grid-cols-1 gap-3 rounded-2xl border border-gray-200 p-4 sm:grid-cols-4">
                    <input
                      placeholder="Branch name (e.g. Ikeja)"
                      value={b.name}
                      onChange={(e) =>
                        setBranches((prev) => prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))
                      }
                      className="rounded-xl border border-gray-300 px-3 py-2 text-sm"
                    />
                    <input
                      placeholder="City / Zone"
                      value={b.city}
                      onChange={(e) =>
                        setBranches((prev) => prev.map((x, i) => (i === idx ? { ...x, city: e.target.value } : x)))
                      }
                      className="rounded-xl border border-gray-300 px-3 py-2 text-sm"
                    />
                    <input
                      type="number"
                      placeholder="Delivery fee (₦)"
                      value={b.delivery_fee_ngn}
                      onChange={(e) =>
                        setBranches((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, delivery_fee_ngn: Number(e.target.value) } : x))
                        )
                      }
                      className="rounded-xl border border-gray-300 px-3 py-2 font-mono text-sm"
                    />
                    <button
                      type="button"
                      disabled={branches.length === 1}
                      onClick={() => setBranches((prev) => prev.filter((_, i) => i !== idx))}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-red-200 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <h1 className="font-heading text-2xl text-[#0f172a]">3. Nigerian Bank Settlement</h1>
              <p className="text-sm text-slate-600">
                Every verified transfer settles directly to your bank subaccount minus YoSell's capped split fee.
              </p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">Settlement Rail</label>
                  <select
                    value={settlementProvider}
                    onChange={(e) => setSettlementProvider(e.target.value as 'monnify' | 'paystack')}
                    className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm"
                  >
                    <option value="monnify">Monnify (Moniepoint / Wema Virtual Accounts)</option>
                    <option value="paystack">Paystack (Titan / Wema Dedicated Accounts)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">Bank Name</label>
                  <input
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="Providus Bank / GTBank / Moniepoint"
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                    10-Digit NUBAN Account Number
                  </label>
                  <input
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="0123456789"
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">Account Name</label>
                  <input
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    placeholder="YOUR BUSINESS LTD"
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="font-heading text-2xl text-[#0f172a]">4. Add Your First Products</h1>
                  <p className="text-sm text-slate-600">
                    Your WhatsApp bot will immediately quote these items when buyers text you.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setProducts((prev) => [...prev, { name: '', category, price_ngn: 15000, stock: 10 }])
                  }
                  className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3.5 py-2 text-xs font-bold text-[#1D4ED8] hover:bg-blue-100"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Product
                </button>
              </div>
              <div className="space-y-3">
                {products.map((p, idx) => (
                  <div key={idx} className="grid grid-cols-1 gap-3 rounded-2xl border border-gray-200 p-4 sm:grid-cols-4">
                    <input
                      placeholder="Product name"
                      value={p.name}
                      onChange={(e) =>
                        setProducts((prev) => prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))
                      }
                      className="rounded-xl border border-gray-300 px-3 py-2 text-sm sm:col-span-2"
                    />
                    <input
                      type="number"
                      placeholder="Price (₦)"
                      value={p.price_ngn}
                      onChange={(e) =>
                        setProducts((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, price_ngn: Number(e.target.value) } : x))
                        )
                      }
                      className="rounded-xl border border-gray-300 px-3 py-2 font-mono text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setProducts((prev) => prev.filter((_, i) => i !== idx))}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-red-200 text-xs font-semibold text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-6">
              <div>
                <h1 className="font-heading text-2xl text-[#0f172a]">5. Confirm Plan & Link Real WhatsApp</h1>
                <p className="text-sm text-slate-600">
                  Link your real WhatsApp now via QR or 8-digit pairing code, or finish and link anytime in your console.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {(
                  [
                    { id: 'starter', label: 'Starter', price: '₦0/mo', split: '1.0% (cap ₦1,500)' },
                    { id: 'growth', label: 'Growth', price: '₦12,500/mo', split: '0.5% (cap ₦1,000)' },
                    { id: 'scale', label: 'Scale', price: '₦35,000/mo', split: '0.25% (cap ₦750)' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPlan(p.id)}
                    className={`rounded-2xl border p-4 text-left transition ${
                      plan === p.id
                        ? 'border-[#2563EB] bg-blue-50 ring-1 ring-[#2563EB]'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <span className="font-heading text-lg text-[#0f172a]">{p.label}</span>
                    <span className="mt-1 block font-mono text-sm font-bold text-[#2563EB]">{p.price}</span>
                    <span className="mt-0.5 block text-xs text-slate-500">{p.split}</span>
                  </button>
                ))}
              </div>

              <div className="rounded-2xl border border-gray-200 bg-slate-50 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Smartphone className="h-5 w-5 text-[#2563EB]" />
                    <span className="font-bold text-slate-900">Live WhatsApp Device Bridge</span>
                  </div>
                  <span className="rounded-full bg-white px-3 py-1 font-mono text-xs font-semibold text-slate-700 border border-gray-200">
                    Status: {waState?.status || 'disconnected'}
                  </span>
                </div>

                {waState?.status === 'connected' ? (
                  <div className="mt-4 flex items-center gap-2 rounded-xl bg-blue-50 px-4 py-3 text-sm font-semibold text-[#1D4ED8]">
                    <CheckCircle2 className="h-5 w-5" />
                    Connected live as +{waState.connectedPhone} ({waState.connectedName || 'WhatsApp Business'})
                  </div>
                ) : (
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="rounded-xl bg-white p-4 border border-gray-200 flex flex-col items-center justify-center">
                      {waState?.qrCodeDataUrl ? (
                        <>
                          <img
                            src={waState.qrCodeDataUrl}
                            alt="WhatsApp Live QR Code"
                            className="h-44 w-44 rounded-xl border border-gray-200"
                          />
                          <p className="mt-2 text-center text-[11px] text-slate-500">
                            Scan in WhatsApp → Linked Devices
                          </p>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={waBusy}
                          onClick={() => handleConnectWhatsApp(false)}
                          className="rounded-full bg-[#2563EB] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#1D4ED8]"
                        >
                          {waBusy ? 'Generating QR...' : 'Generate WhatsApp QR'}
                        </button>
                      )}
                    </div>
                    <div className="rounded-xl bg-white p-4 border border-gray-200 space-y-2.5">
                      <p className="text-xs font-bold text-slate-800">Or 8-Digit Pairing Code (Same Phone)</p>
                      <input
                        value={pairingPhone}
                        onChange={(e) => setPairingPhone(e.target.value)}
                        placeholder="0809... or 234809..."
                        className="w-full rounded-xl border border-gray-300 px-3 py-2 font-mono text-xs"
                      />
                      <button
                        type="button"
                        disabled={waBusy || !pairingPhone.trim()}
                        onClick={() => handleConnectWhatsApp(true)}
                        className="w-full rounded-full bg-[#0b1220] px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                      >
                        Get Pairing Code
                      </button>
                      {waState?.pairingCode && (
                        <div className="rounded-lg bg-blue-50 p-2 text-center font-mono text-base font-bold tracking-widest text-[#1D4ED8]">
                          {waState.pairingCode}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Footer Buttons */}
          <div className="mt-8 flex items-center justify-between border-t border-gray-100 pt-5">
            <button
              type="button"
              disabled={step === 1}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              className="inline-flex items-center gap-1.5 rounded-full border border-gray-300 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-gray-50 disabled:opacity-40"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>

            {step < 5 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(5, s + 1))}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#2563EB] px-6 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#1D4ED8]"
              >
                Continue
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={handleFinish}
                className="inline-flex items-center gap-2 rounded-full bg-[#2563EB] px-7 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#1D4ED8] disabled:opacity-60"
              >
                {saving ? 'Launching store...' : 'Launch My Store'}
                <CheckCircle2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
