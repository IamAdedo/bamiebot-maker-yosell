import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Lock, Mail, ShieldCheck } from 'lucide-react';
import { YoSellMark } from '../components/Navbar';
import { useAuth } from '../lib/auth';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const { user, merchant } = await login(email.trim(), password);
      if (user.role === 'super_admin') {
        navigate('/admin');
      } else if (merchant && !merchant.onboarding_completed) {
        navigate('/onboarding');
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      setError((err as Error).message || 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#fcfcfc] light-dot-grid lg:grid lg:grid-cols-2">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex flex-col justify-between bg-[#0b1220] p-12 text-white relative overflow-hidden">
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full opacity-25 blur-3xl"
          style={{ background: '#2563EB' }}
        />
        <div className="relative z-10">
          <Link to="/" className="inline-flex">
            <YoSellMark dark />
          </Link>
        </div>

        <div className="relative z-10 max-w-md space-y-6">
          <span className="inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/15 px-3.5 py-1 text-xs font-semibold text-blue-200">
            <ShieldCheck className="h-3.5 w-3.5" />
            WhatsApp Commerce OS · Multi-Tenant
          </span>
          <h1 className="font-heading text-4xl leading-tight tracking-tight text-white">
            Sign in to your verified sales desk.
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            Manage live WhatsApp orders, real-time branch inventory, HMAC-SHA512 verified bank payouts,
            and rider delivery PINs from one unified workspace.
          </p>

          <div className="space-y-3 pt-2 text-sm text-slate-200">
            {[
              'Zero fake bank alerts — every transfer verified cryptographically',
              'Instant WhatsApp PNG QR receipts sent straight to buyers',
              'Transparent split-fee ledger & instant Naira subaccount payout',
            ].map((item) => (
              <div key={item} className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#60A5FA]" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-slate-400">
          <span>© 2026 YoSell Commerce Technologies</span>
          <Link to="/stores" className="text-blue-300 hover:underline">
            Browse verified stores →
          </Link>
        </div>
      </div>

      {/* Right Login Form */}
      <div className="flex min-h-screen flex-col justify-center px-5 py-10 sm:px-8 lg:px-14">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 flex items-center justify-between lg:hidden">
            <Link to="/">
              <YoSellMark />
            </Link>
            <Link to="/signup" className="text-sm font-semibold text-[#2563EB] hover:underline">
              Create account
            </Link>
          </div>

          <div className="rounded-3xl border border-gray-200/90 bg-white p-6 shadow-sm sm:p-8">
            <h2 className="font-heading text-2xl tracking-tight text-[#0f172a] sm:text-3xl">
              Welcome back
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Sign in to your merchant console or founder admin workspace.
            </p>

            {error && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Work Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@yourstore.com"
                    className="w-full rounded-xl border border-gray-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-gray-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#2563EB] px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1D4ED8] disabled:opacity-60"
              >
                {submitting ? 'Signing in...' : 'Sign In'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            {/* Quick-fill sample merchant account */}
            <div className="mt-6 rounded-2xl border border-blue-100 bg-blue-50/60 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#1D4ED8]">
                Sample Merchant Account
              </p>
              <div className="mt-2">
                <button
                  type="button"
                  onClick={() => {
                    setEmail('merchant@zurilagos.com');
                    setPassword('Merchant123!');
                  }}
                  className="w-full rounded-xl border border-blue-200 bg-white px-3 py-2 text-left text-xs transition hover:border-[#2563EB]"
                >
                  <span className="block font-bold text-slate-900">Zuri Streetwear & Tech (Merchant)</span>
                  <span className="font-mono text-[10px] text-slate-500">merchant@zurilagos.com</span>
                </button>
              </div>
            </div>

            <p className="mt-6 text-center text-sm text-slate-600">
              New to YoSell?{' '}
              <Link to="/signup" className="font-bold text-[#2563EB] hover:underline">
                Create your merchant account
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
