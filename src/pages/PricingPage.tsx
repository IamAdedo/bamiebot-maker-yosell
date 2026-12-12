import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Calculator, Check, ShieldCheck, Sparkles } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { api, type PlanId, type PlanTier } from '../lib/api';

const FALLBACK_PLANS: PlanTier[] = [
  {
    id: 'starter',
    name: 'Starter',
    tagline: 'Launch free. Pay only when YoSell verifies a sale.',
    monthlyPriceNgn: 0,
    feeRate: 0.01,
    feeRatePct: '1.0%',
    feeCapNgn: 1500,
    branchLimit: 1,
    skuLimit: 25,
    features: [
      '1.0% platform fee per verified order (capped at ₦1,500)',
      '1 store branch & up to 25 active SKUs',
      'Live WhatsApp Bot (QR & 8-digit pairing code)',
      'HMAC-SHA512 Screenshot Shield & QR receipts',
    ],
  },
  {
    id: 'growth',
    name: 'Growth',
    tagline: 'For scaling Instagram & WhatsApp brands with multi-branch stock.',
    monthlyPriceNgn: 12500,
    feeRate: 0.005,
    feeRatePct: '0.5%',
    feeCapNgn: 1000,
    branchLimit: 3,
    skuLimit: 500,
    popular: true,
    features: [
      '0.5% platform fee per verified order (capped at ₦1,000)',
      'Up to 3 branches (e.g. Lekki, Ikeja, Abuja) & 500 SKUs',
      '1-Tap Human Takeover + Rider Delivery PINs',
      'Verified Merchant badge in YoSell Stores directory',
    ],
  },
  {
    id: 'scale',
    name: 'Scale',
    tagline: 'Lowest split fees for high-volume retail chains & distributors.',
    monthlyPriceNgn: 35000,
    feeRate: 0.0025,
    feeRatePct: '0.25%',
    feeCapNgn: 750,
    branchLimit: 25,
    skuLimit: 5000,
    features: [
      '0.25% platform fee per verified order (capped at ₦750)',
      'Up to 25 branches & 5,000 SKUs with auto-routing',
      'Dedicated Paystack/Monnify subaccount split & webhook SLA',
      'Priority WhatsApp Cloud API + custom branded receipts',
    ],
  },
];

function computeMonthlyCost(plan: PlanTier, monthlyOrders: number, avgOrderNgn: number) {
  const rawFee = Math.round(avgOrderNgn * plan.feeRate);
  const perOrderFee = Math.min(rawFee, plan.feeCapNgn);
  const splitFeesTotal = perOrderFee * monthlyOrders;
  const totalCost = plan.monthlyPriceNgn + splitFeesTotal;
  return { perOrderFee, splitFeesTotal, totalCost };
}

export function PricingPage() {
  const [plans, setPlans] = useState<PlanTier[]>(FALLBACK_PLANS);
  const [monthlyOrders, setMonthlyOrders] = useState(120);
  const [avgOrderNgn, setAvgOrderNgn] = useState(45000);

  useEffect(() => {
    api
      .getPricing()
      .then((res) => {
        if (res.plans?.length) setPlans(res.plans);
      })
      .catch(() => {});
  }, []);

  const monthlyGmv = monthlyOrders * avgOrderNgn;
  const costs = plans.map((p) => ({ plan: p, ...computeMonthlyCost(p, monthlyOrders, avgOrderNgn) }));
  const bestPlanId: PlanId = [...costs].sort((a, b) => a.totalCost - b.totalCost)[0]?.plan.id || 'growth';

  return (
    <div className="min-h-screen bg-[#fcfcfc] light-dot-grid text-[#0f172a]">
      <Navbar />

      <main className="mx-auto max-w-6xl px-4 pb-20 pt-8 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3.5 py-1 text-xs font-bold text-[#1D4ED8]">
            <Sparkles className="h-3.5 w-3.5" />
            HYBRID SPLIT + SAAS PRICING
          </span>
          <h1 className="mt-4 font-heading text-3xl tracking-tight text-[#0f172a] sm:text-5xl">
            Start free. Keep more as you scale.
          </h1>
          <p className="mt-3 text-sm text-slate-600 sm:text-base">
            Every tier includes real WhatsApp automation, HMAC-SHA512 Screenshot Shield, and instant
            subaccount payouts. Platform fees are always capped per order — no surprise percentages on
            big-ticket sales.
          </p>
        </div>

        {/* Pricing Cards */}
        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
          {plans.map((plan) => {
            const isPopular = Boolean(plan.popular);
            return (
              <div
                key={plan.id}
                className={`relative flex flex-col justify-between rounded-3xl border p-6 shadow-sm transition sm:p-7 ${
                  isPopular
                    ? 'border-[#2563EB] bg-[#0b1220] text-white shadow-xl ring-2 ring-[#2563EB]/30'
                    : 'border-gray-200 bg-white text-[#0f172a]'
                }`}
              >
                <div>
                  {isPopular && (
                    <span className="inline-flex rounded-full bg-[#2563EB] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
                      Most Popular
                    </span>
                  )}
                  <h2 className={`mt-3 font-heading text-2xl ${isPopular ? 'text-white' : 'text-[#0f172a]'}`}>
                    {plan.name}
                  </h2>
                  <p className={`mt-1.5 text-xs leading-relaxed ${isPopular ? 'text-slate-300' : 'text-slate-600'}`}>
                    {plan.tagline}
                  </p>

                  <div className="mt-5 flex items-baseline gap-1.5">
                    <span className="font-mono text-3xl font-bold">
                      ₦{plan.monthlyPriceNgn.toLocaleString('en-NG')}
                    </span>
                    <span className={`text-xs ${isPopular ? 'text-slate-400' : 'text-slate-500'}`}>/month</span>
                  </div>
                  <div
                    className={`mt-2 inline-flex items-center rounded-xl px-3 py-1.5 font-mono text-xs font-semibold ${
                      isPopular ? 'bg-blue-500/20 text-blue-200' : 'bg-blue-50 text-[#1D4ED8]'
                    }`}
                  >
                    + {plan.feeRatePct} per verified order · cap ₦
                    {plan.feeCapNgn.toLocaleString('en-NG')}
                  </div>

                  <ul className="mt-6 space-y-3 text-sm">
                    {plan.features.map((f: string) => (
                      <li key={f} className="flex items-start gap-2.5">
                        <Check
                          className={`mt-0.5 h-4 w-4 shrink-0 ${isPopular ? 'text-[#60A5FA]' : 'text-[#2563EB]'}`}
                        />
                        <span className={isPopular ? 'text-slate-200' : 'text-slate-700'}>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  to={`/signup?plan=${plan.id}`}
                  className={`mt-8 inline-flex w-full items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-bold transition ${
                    isPopular
                      ? 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]'
                      : 'bg-[#0b1220] text-white hover:bg-slate-800'
                  }`}
                >
                  Start with {plan.name}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            );
          })}
        </div>

        {/* Interactive Naira Fee Calculator */}
        <section className="mt-14 rounded-3xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#2563EB]">
                <Calculator className="h-4 w-4" />
                Interactive Naira Fee Calculator
              </span>
              <h3 className="mt-1 font-heading text-2xl text-[#0f172a]">
                See your exact take-home payout
              </h3>
            </div>
            <div className="rounded-2xl bg-slate-900 px-4 py-2.5 text-right text-white">
              <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                Estimated Monthly GMV
              </span>
              <span className="font-mono text-lg font-bold text-[#60A5FA]">
                ₦{monthlyGmv.toLocaleString('en-NG')}
              </span>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
            <div>
              <div className="flex items-center justify-between text-sm font-semibold">
                <span>Verified Orders / Month</span>
                <span className="font-mono text-[#2563EB]">{monthlyOrders} orders</span>
              </div>
              <input
                type="range"
                min={10}
                max={1000}
                step={10}
                value={monthlyOrders}
                onChange={(e) => setMonthlyOrders(Number(e.target.value))}
                className="mt-2 w-full accent-[#2563EB]"
              />
              <div className="mt-1 flex justify-between text-[11px] text-slate-400">
                <span>10</span>
                <span>250</span>
                <span>500</span>
                <span>1,000</span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-sm font-semibold">
                <span>Average Order Value</span>
                <span className="font-mono text-[#2563EB]">₦{avgOrderNgn.toLocaleString('en-NG')}</span>
              </div>
              <input
                type="range"
                min={5000}
                max={300000}
                step={5000}
                value={avgOrderNgn}
                onChange={(e) => setAvgOrderNgn(Number(e.target.value))}
                className="mt-2 w-full accent-[#2563EB]"
              />
              <div className="mt-1 flex justify-between text-[11px] text-slate-400">
                <span>₦5k</span>
                <span>₦75k</span>
                <span>₦150k</span>
                <span>₦300k</span>
              </div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
            {costs.map(({ plan, perOrderFee, splitFeesTotal, totalCost }) => {
              const isBest = plan.id === bestPlanId;
              const effectiveRate = monthlyGmv > 0 ? ((totalCost / monthlyGmv) * 100).toFixed(2) : '0.00';
              return (
                <div
                  key={plan.id}
                  className={`rounded-2xl border p-4 ${
                    isBest ? 'border-[#2563EB] bg-blue-50/70' : 'border-gray-200 bg-slate-50/70'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-heading text-lg text-[#0f172a]">{plan.name}</span>
                    {isBest && (
                      <span className="rounded-full bg-[#2563EB] px-2.5 py-0.5 text-[10px] font-bold uppercase text-white">
                        Best Value
                      </span>
                    )}
                  </div>
                  <p className="mt-2 font-mono text-2xl font-bold text-[#0f172a]">
                    ₦{totalCost.toLocaleString('en-NG')}
                    <span className="text-xs font-normal text-slate-500"> /mo total</span>
                  </p>
                  <div className="mt-2 space-y-1 text-xs text-slate-600">
                    <div className="flex justify-between">
                      <span>Per-order split fee:</span>
                      <span className="font-mono font-semibold">₦{perOrderFee.toLocaleString('en-NG')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Total split fees:</span>
                      <span className="font-mono font-semibold">₦{splitFeesTotal.toLocaleString('en-NG')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Effective rate on GMV:</span>
                      <span className="font-mono font-bold text-[#2563EB]">{effectiveRate}%</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-900 px-5 py-4 text-xs text-slate-300">
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#60A5FA]" />
              Automatic Paystack & Monnify subaccount split: your net payout hits your Nigerian bank
              directly while YoSell collects its capped platform fee transparently.
            </span>
            <Link to="/signup" className="font-bold text-[#60A5FA] hover:underline">
              Launch your store free →
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
