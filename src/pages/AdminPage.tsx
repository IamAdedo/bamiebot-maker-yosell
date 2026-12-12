import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  BadgeCheck,
  Ban,
  Coins,
  LayoutDashboard,
  LogOut,
  Receipt,
  RefreshCw,
  ShieldAlert,
  Store,
} from 'lucide-react';
import { YoSellMark } from '../components/Navbar';
import { api, type AdminOverviewPayload, type PlanId } from '../lib/api';
import { useAuth } from '../lib/auth';

type AdminTab = 'overview' | 'merchants' | 'ledger' | 'fraud';

export function AdminPage() {
  const { user, loading, logout } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [data, setData] = useState<AdminOverviewPayload | null>(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  const loadOverview = useCallback(async () => {
    setError('');
    try {
      const res = await api.getAdminOverview();
      setData(res);
    } catch (err) {
      setError((err as Error).message || 'Failed to load admin overview.');
    }
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      navigate('/login');
      return;
    }
    if (user.role === 'super_admin') {
      void loadOverview();
    }
  }, [loading, user, navigate, loadOverview]);

  const handleUpdateMerchant = async (
    id: number,
    patch: { verified?: boolean; suspended?: boolean; plan?: PlanId }
  ) => {
    setBusyId(id);
    try {
      await api.updateAdminMerchant(id, patch);
      await loadOverview();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fcfcfc] text-sm text-slate-600">
        Verifying Founder Admin session...
      </div>
    );
  }

  if (user && user.role !== 'super_admin') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#fcfcfc] px-4 text-center">
        <div className="max-w-md rounded-3xl border border-gray-200 bg-white p-8 shadow-sm">
          <ShieldAlert className="mx-auto h-10 w-10 text-red-500" />
          <h1 className="mt-4 font-heading text-2xl text-[#0f172a]">Founder Super-Admin Only</h1>
          <p className="mt-2 text-sm text-slate-600">
            You are signed in as <span className="font-mono">{user.email}</span> (merchant role). Sign in
            with the Founder Super-Admin account to access platform-wide revenue & merchant controls.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              to="/dashboard"
              className="rounded-full bg-[#2563EB] px-5 py-2.5 text-sm font-bold text-white"
            >
              Merchant Console
            </Link>
            <Link
              to="/login"
              className="rounded-full border border-gray-300 px-5 py-2.5 text-sm font-semibold text-slate-700"
            >
              Switch Account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'merchants', label: 'Merchants', icon: Store },
    { id: 'ledger', label: 'Fee Ledger', icon: Receipt },
    { id: 'fraud', label: 'Fraud Radar', icon: ShieldAlert },
  ];

  return (
    <div className="min-h-screen bg-[#fcfcfc] pb-20 lg:flex lg:pb-0">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between bg-[#0b1220] p-5 text-white lg:flex">
        <div>
          <Link to="/" className="inline-flex">
            <YoSellMark dark />
          </Link>
          <div className="mt-3 rounded-xl border border-blue-500/30 bg-blue-500/15 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-blue-200">
            Founder Super-Admin
          </div>

          <nav className="mt-6 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                    tab === item.id
                      ? 'bg-[#2563EB] text-white'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 border-t border-slate-800 pt-4 text-xs">
          <div className="text-slate-400">
            <p className="font-bold text-white">{user?.full_name}</p>
            <p className="font-mono text-[11px]">{user?.email}</p>
          </div>
          <Link
            to="/dashboard"
            className="block rounded-xl border border-slate-700 px-3 py-2 text-center font-semibold text-slate-200 hover:bg-slate-800"
          >
            View Merchant Console
          </Link>
          <button
            type="button"
            onClick={async () => {
              await logout();
              navigate('/');
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-800 px-3 py-2 font-semibold text-slate-300 hover:bg-red-600 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8">
        <div className="mx-auto max-w-6xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="mb-2 flex items-center gap-2 lg:hidden">
                <Link to="/">
                  <YoSellMark />
                </Link>
                <span className="rounded-full bg-[#0b1220] px-2.5 py-0.5 text-[10px] font-bold uppercase text-blue-300">
                  Admin
                </span>
              </div>
              <h1 className="font-heading text-2xl text-[#0f172a] sm:text-3xl">
                YoSell Platform Command Center
              </h1>
              <p className="text-xs text-slate-500 sm:text-sm">
                Real-time GMV, split-fee revenue, SaaS subscriptions, merchant approvals & fraud defense.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadOverview()}
              className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 shadow-xs hover:border-[#2563EB] hover:text-[#2563EB]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
              {error}
            </div>
          )}

          {/* KPI Strip */}
          {data && (
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {[
                {
                  label: 'Total Platform GMV',
                  value: `₦${data.kpis.totalGmvNgn.toLocaleString('en-NG')}`,
                  sub: `${data.kpis.verifiedOrdersCount} verified orders`,
                  icon: Activity,
                },
                {
                  label: 'Split Fee Revenue',
                  value: `₦${data.kpis.platformFeeRevenueNgn.toLocaleString('en-NG')}`,
                  sub: 'Auto-split per settled order',
                  icon: Coins,
                },
                {
                  label: 'Monthly SaaS MRR',
                  value: `₦${data.kpis.monthlySaasMrrNgn.toLocaleString('en-NG')}`,
                  sub: 'Growth & Scale plans',
                  icon: Receipt,
                },
                {
                  label: 'Active Merchants',
                  value: `${data.kpis.totalMerchants}`,
                  sub: `${data.kpis.verifiedMerchants} verified stores`,
                  icon: Store,
                },
                {
                  label: 'Fake Alerts Blocked',
                  value: `${data.kpis.fakeAlertsBlocked}`,
                  sub: 'HMAC-SHA512 shield',
                  icon: ShieldAlert,
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.label}
                    className="rounded-2xl border border-gray-200 bg-white p-4 shadow-xs"
                  >
                    <div className="flex items-center justify-between text-slate-500">
                      <span className="text-[11px] font-bold uppercase tracking-wide">{card.label}</span>
                      <Icon className="h-4 w-4 text-[#2563EB]" />
                    </div>
                    <p className="mt-2 font-mono text-xl font-bold text-[#0f172a] sm:text-2xl">
                      {card.value}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">{card.sub}</p>
                  </div>
                );
              })}
            </div>
          )}

          {/* Overview / Merchants Table */}
          {data && (tab === 'overview' || tab === 'merchants') && (
            <section className="mt-6 rounded-3xl border border-gray-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-xl text-[#0f172a]">Merchants on YoSell</h2>
                <span className="text-xs font-semibold text-slate-500">
                  {data.merchants.length} total accounts
                </span>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-gray-200 text-[11px] uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 pr-3">Store</th>
                      <th className="py-2.5 px-3">Plan</th>
                      <th className="py-2.5 px-3">GMV</th>
                      <th className="py-2.5 px-3">Platform Fees</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 pl-3 text-right">Admin Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {data.merchants.map((m) => (
                      <tr key={m.id} className="hover:bg-slate-50/70">
                        <td className="py-3 pr-3">
                          <Link
                            to={`/store/${m.slug}`}
                            className="font-bold text-[#0f172a] hover:text-[#2563EB]"
                          >
                            {m.name}
                          </Link>
                          <div className="text-[11px] text-slate-500">
                            /{m.slug} · {m.city} · {m.productCount} SKUs
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <select
                            disabled={busyId === m.id}
                            value={m.plan}
                            onChange={(e) =>
                              void handleUpdateMerchant(m.id, { plan: e.target.value as PlanId })
                            }
                            className="rounded-lg border border-gray-300 bg-white px-2 py-1 font-mono text-xs capitalize"
                          >
                            <option value="starter">starter</option>
                            <option value="growth">growth</option>
                            <option value="scale">scale</option>
                          </select>
                        </td>
                        <td className="py-3 px-3 font-mono font-semibold text-slate-900">
                          ₦{m.gmvNgn.toLocaleString('en-NG')}
                        </td>
                        <td className="py-3 px-3 font-mono font-semibold text-[#2563EB]">
                          ₦{m.platformFeesNgn.toLocaleString('en-NG')}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex flex-wrap gap-1">
                            {m.suspended ? (
                              <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-[10px] font-bold text-red-700">
                                Suspended
                              </span>
                            ) : m.verified ? (
                              <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[10px] font-bold text-[#1D4ED8]">
                                Verified
                              </span>
                            ) : (
                              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                                Pending Review
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyId === m.id}
                              onClick={() => void handleUpdateMerchant(m.id, { verified: !m.verified })}
                              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-[#1D4ED8] hover:bg-blue-100"
                            >
                              <BadgeCheck className="h-3.5 w-3.5" />
                              {m.verified ? 'Unverify' : 'Verify'}
                            </button>
                            <button
                              type="button"
                              disabled={busyId === m.id}
                              onClick={() => void handleUpdateMerchant(m.id, { suspended: !m.suspended })}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-700 hover:bg-red-100"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              {m.suspended ? 'Reactivate' : 'Suspend'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Split-Fee Ledger */}
          {data && (tab === 'overview' || tab === 'ledger') && (
            <section className="mt-6 rounded-3xl border border-gray-200 bg-white p-5 shadow-xs">
              <h2 className="font-heading text-xl text-[#0f172a]">Global Split-Fee Ledger</h2>
              <p className="text-xs text-slate-500">
                Every verified settlement split automatically between YoSell platform revenue and merchant net payout.
              </p>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-gray-200 text-[11px] uppercase tracking-wider text-slate-500">
                      <th className="py-2 pr-3">Order</th>
                      <th className="py-2 px-3">Merchant</th>
                      <th className="py-2 px-3">Gross Paid</th>
                      <th className="py-2 px-3">YoSell Fee</th>
                      <th className="py-2 px-3">Merchant Net</th>
                      <th className="py-2 pl-3">Rail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {data.feeLedger.map((row) => (
                      <tr key={row.order_code}>
                        <td className="py-2.5 pr-3 font-mono font-bold text-[#2563EB]">
                          <Link to={`/receipt/${row.order_code}`} className="hover:underline">
                            {row.order_code}
                          </Link>
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="font-semibold text-slate-900">{row.merchant_name}</span>{' '}
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-600">
                            {row.merchant_plan}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono">₦{row.total_ngn.toLocaleString('en-NG')}</td>
                        <td className="py-2.5 px-3 font-mono font-bold text-[#2563EB]">
                          +₦{row.platform_fee_ngn.toLocaleString('en-NG')}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-700">
                          ₦{row.merchant_net_ngn.toLocaleString('en-NG')}
                        </td>
                        <td className="py-2.5 pl-3 font-mono uppercase text-slate-500">
                          {row.payment_provider}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Global Fraud Radar */}
          {data && (tab === 'overview' || tab === 'fraud') && (
            <section className="mt-6 rounded-3xl border border-gray-200 bg-white p-5 shadow-xs">
              <h2 className="font-heading text-xl text-[#0f172a]">Global Fraud Radar (Blocked Attempts)</h2>
              <div className="mt-4 space-y-2.5">
                {data.fraudEvents.length === 0 ? (
                  <p className="text-xs text-slate-500">No blocked fraud events logged yet.</p>
                ) : (
                  data.fraudEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-red-100 bg-red-50/50 px-4 py-3 text-xs"
                    >
                      <div>
                        <span className="font-mono font-bold text-red-700">{ev.verification_status}</span>
                        <span className="mx-2 text-slate-400">·</span>
                        <span className="font-mono text-slate-700">{ev.order_code || 'N/A'}</span>
                        <p className="mt-0.5 text-slate-600">{ev.reason}</p>
                      </div>
                      <span className="font-mono font-bold text-slate-800">
                        ₦{ev.amount_ngn.toLocaleString('en-NG')}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>
          )}
        </div>
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t border-gray-200 bg-white/95 py-2 backdrop-blur-md lg:hidden">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-bold ${
                active ? 'text-[#2563EB]' : 'text-slate-500'
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
