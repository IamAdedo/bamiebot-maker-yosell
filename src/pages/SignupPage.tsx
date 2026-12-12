import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Building2, CheckCircle2, Lock, Mail, Phone, Sparkles, User } from 'lucide-react';
import { YoSellMark } from '../components/Navbar';
import { useAuth } from '../lib/auth';
import type { PlanId } from '../lib/api';

const CATEGORIES = [
  'Fashion & Apparel',
  'Electronics & Tech',
  'Food & Catering',
  'Beauty & Skincare',
  'Home & Lifestyle',
  'Pharmacy & Wellness',
];

const CITIES = ['Lagos', 'Abuja', 'Port Harcourt', 'Ibadan', 'Kano', 'Enugu'];

export function SignupPage() {
  const { signup } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialPlan = (searchParams.get('plan') as PlanId) || 'starter';

  const [fullName, setFullName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [email, setEmail] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [city, setCity] = useState(CITIES[0]);
  const [password, setPassword] = useState('');
  const [plan, setPlan] = useState<PlanId>(
    initialPlan === 'growth' || initialPlan === 'scale' ? initialPlan : 'starter'
  );
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await signup({
        fullName,
        businessName,
        email,
        password,
        whatsappNumber: whatsappNumber || '+234 800 000 0000',
        category,
        city,
        plan,
      });
      navigate('/onboarding');
    } catch (err) {
      setError((err as Error).message || 'Could not create account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#fcfcfc] light-dot-grid lg:grid lg:grid-cols-2">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex flex-col justify-between bg-[#0b1220] p-12 text-white relative overflow-hidden">
        <div
          className="pointer-events-none absolute -left-24 bottom-10 h-80 w-80 rounded-full opacity-25 blur-3xl"
          style={{ background: '#2563EB' }}
        />
        <div className="relative z-10">
          <Link to="/" className="inline-flex">
            <YoSellMark dark />
          </Link>
        </div>

        <div className="relative z-10 max-w-md space-y-6">
          <span className="inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/15 px-3.5 py-1 text-xs font-semibold text-blue-200">
            <Sparkles className="h-3.5 w-3.5" />
            ₦0/month Starter · Pay only when you sell
          </span>
          <h1 className="font-heading text-4xl leading-tight tracking-tight text-white">
            Turn your WhatsApp into an automated Naira storefront.
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            Launch in 3 minutes. Connect your real WhatsApp via QR or 8-digit pairing code, upload
            products, and settle directly into your Nigerian bank account.
          </p>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-2.5 text-sm text-slate-200">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2 text-xs text-slate-400">
              <span>TRANSPARENT HYBRID PRICING</span>
              <Link to="/pricing" className="text-blue-400 hover:underline">
                Compare plans →
              </Link>
            </div>
            {[
              'Starter: ₦0/mo + 1.0% fee (capped at ₦1,500/order)',
              'Growth: ₦12,500/mo + 0.5% fee (capped at ₦1,000/order)',
              'Scale: ₦35,000/mo + 0.25% fee (capped at ₦750/order)',
            ].map((line) => (
              <div key={line} className="flex items-center gap-2 text-xs">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#60A5FA]" />
                <span>{line}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-slate-400">
          <span>Monnify & Paystack Split Ready</span>
          <Link to="/login" className="text-blue-300 hover:underline">
            Already have an account? Sign in →
          </Link>
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="flex min-h-screen flex-col justify-center px-4 py-8 sm:px-8 lg:px-14">
        <div className="mx-auto w-full max-w-lg">
          <div className="mb-6 flex items-center justify-between lg:hidden">
            <Link to="/">
              <YoSellMark />
            </Link>
            <Link to="/login" className="text-sm font-semibold text-[#2563EB] hover:underline">
              Sign In
            </Link>
          </div>

          <div className="rounded-3xl border border-gray-200/90 bg-white p-6 shadow-sm sm:p-8">
            <h2 className="font-heading text-2xl tracking-tight text-[#0f172a] sm:text-3xl">
              Create your store
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Set up your merchant account and complete the 5-step onboarding wizard.
            </p>

            {error && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Your Full Name
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Adaeze Okonkwo"
                      className="w-full rounded-xl border border-gray-300 py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Business / Store Name
                  </label>
                  <div className="relative">
                    <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="Vibe Kicks Lagos"
                      className="w-full rounded-xl border border-gray-300 py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Work Email
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="owner@vibekicks.ng"
                      className="w-full rounded-xl border border-gray-300 py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    WhatsApp Number
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="tel"
                      value={whatsappNumber}
                      onChange={(e) => setWhatsappNumber(e.target.value)}
                      placeholder="+234 809 555 0199"
                      className="w-full rounded-xl border border-gray-300 py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Primary City
                  </label>
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
                  >
                    {CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Password (min 6 characters)
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a strong password"
                    className="w-full rounded-xl border border-gray-300 py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Starting Plan
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'starter', label: 'Starter', sub: '₦0/mo · 1.0%' },
                      { id: 'growth', label: 'Growth', sub: '₦12.5k · 0.5%' },
                      { id: 'scale', label: 'Scale', sub: '₦35k · 0.25%' },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPlan(p.id)}
                      className={`rounded-xl border p-2.5 text-left transition ${
                        plan === p.id
                          ? 'border-[#2563EB] bg-blue-50 text-[#0f172a] ring-1 ring-[#2563EB]'
                          : 'border-gray-200 bg-white text-slate-700 hover:border-gray-300'
                      }`}
                    >
                      <span className="block text-xs font-bold">{p.label}</span>
                      <span className="block font-mono text-[10px] text-slate-500">{p.sub}</span>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#2563EB] px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1D4ED8] disabled:opacity-60"
              >
                {submitting ? 'Creating workspace...' : 'Continue to Onboarding'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <p className="mt-5 text-center text-sm text-slate-600">
              Already registered?{' '}
              <Link to="/login" className="font-bold text-[#2563EB] hover:underline">
                Sign in here
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
