import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Printer,
  Share2,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { QrCodeCanvas } from '../components/QrCodeCanvas';
import { StatusBadge } from '../components/StatusBadge';
import { api, type Merchant, type Order } from '../lib/api';
import { formatNaira, formatShortDate, parseItems } from '../lib/format';

export function ReceiptPage() {
  const { code = 'YS-8401' } = useParams();
  const [order, setOrder] = useState<Order | null>(null);
  const [merchant, setMerchant] = useState<Merchant | null>(null);
  const [verification, setVerification] = useState<{
    valid: boolean;
    expectedHash: string;
    actualHash: string | null;
    reason: string;
  } | null>(null);
  const [tamperCheckAmount, setTamperCheckAmount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setTamperCheckAmount(null);
    api
      .getReceipt(code)
      .then((res) => {
        setOrder(res.order);
        setMerchant(res.merchant);
        setVerification(res.verification);
        setError(null);
      })
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  }, [code]);

  const runTamperSimulation = async (tampered: boolean) => {
    if (!order) return;
    const testAmount = tampered ? order.total_ngn + 50000 : undefined;
    const res = await api.verifyReceipt(order.order_code, testAmount);
    setTamperCheckAmount(tampered ? res.checkedAmountNgn : null);
    setVerification({
      valid: res.valid,
      expectedHash: res.expectedHash,
      actualHash: res.actualHash,
      reason: res.reason,
    });
  };

  const receiptUrl = typeof window !== 'undefined' ? window.location.href : `https://yosell.app/receipt/${code}`;

  return (
    <div className="min-h-screen bg-[#fcfcfc] text-[#16232e]">
      <Navbar />

      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 no-print">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Merchant Console
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-300 bg-white px-3.5 py-2 text-xs font-semibold text-gray-800 hover:bg-gray-50"
            >
              <Printer className="h-4 w-4" />
              Print Receipt
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(`Verified YoSell Receipt for ${code}: ${receiptUrl}`)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Share2 className="h-4 w-4" />
              Share on WhatsApp
            </a>
          </div>
        </div>

        {loading && (
          <div className="rounded-2xl border border-gray-200 bg-white p-12 text-center text-sm text-gray-500">
            Verifying cryptographic receipt seal…
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center text-sm font-semibold text-red-700">
            {error}
          </div>
        )}

        {order && merchant && verification && (
          <div className="overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-lg">
            {/* Live Verification Banner */}
            <div
              className={`flex flex-wrap items-center justify-between gap-3 px-6 py-4 text-white ${
                verification.valid ? 'bg-blue-600' : 'bg-red-600'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {verification.valid ? (
                  <ShieldCheck className="h-6 w-6 shrink-0" />
                ) : (
                  <ShieldAlert className="h-6 w-6 shrink-0" />
                )}
                <div>
                  <p className="font-heading text-sm font-extrabold uppercase tracking-wider">
                    {verification.valid
                      ? 'CRYPTOGRAPHICALLY VERIFIED RECEIPT'
                      : 'TAMPERED OR UNVERIFIED RECEIPT'}
                  </p>
                  <p className="text-xs text-white/90">{verification.reason}</p>
                </div>
              </div>
              <StatusBadge status={order.status} />
            </div>

            <div className="p-6 sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-6 border-b border-gray-200 pb-6">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-blue-700">
                    Official Merchant Receipt
                  </p>
                  <h1 className="mt-1 font-heading text-2xl font-extrabold text-gray-900">
                    {merchant.name}
                  </h1>
                  <p className="mt-0.5 text-sm text-gray-600">{merchant.tagline}</p>
                  <div className="mt-3 flex flex-wrap gap-4 text-xs text-gray-500">
                    <span>
                      Order: <strong className="font-mono text-gray-900">{order.order_code}</strong>
                    </span>
                    <span>
                      Branch: <strong className="text-gray-900">{order.branch_name}</strong>
                    </span>
                    <span>
                      Settled: <strong className="text-gray-900">{formatShortDate(order.paid_at)}</strong>
                    </span>
                  </div>
                </div>

                <div className="flex flex-col items-center">
                  <QrCodeCanvas value={receiptUrl} size={120} />
                  <span className="mt-1.5 font-mono text-[10px] text-gray-500">
                    Scan to verify online
                  </span>
                </div>
              </div>

              {/* Buyer & Payment Meta */}
              <div className="mt-6 grid gap-4 rounded-2xl border border-gray-200 bg-gray-50/70 p-4 sm:grid-cols-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Customer</p>
                  <p className="mt-1 text-sm font-semibold text-gray-900">{order.customer_name || 'Verified Buyer'}</p>
                  <p className="text-xs text-gray-500">{order.delivery_address}</p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Payment Rail</p>
                  <p className="mt-1 font-mono text-sm font-semibold uppercase text-gray-900">
                    {order.payment_provider} · {order.virtual_bank}
                  </p>
                  <p className="font-mono text-xs text-gray-500">{order.payment_ref || 'Pending settlement'}</p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Delivery PIN</p>
                  <p className="mt-1 font-mono text-lg font-extrabold text-blue-700">
                    {order.delivery_pin || '—'}
                  </p>
                  <p className="text-xs text-gray-500">
                    {order.rider_name ? `Rider: ${order.rider_name}` : 'Awaiting dispatch'}
                  </p>
                </div>
              </div>

              {/* Items Table */}
              <div className="mt-6">
                <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                  Verified Line Items
                </h2>
                <div className="mt-2 divide-y divide-gray-200 rounded-2xl border border-gray-200">
                  {parseItems(order.items_json).map((item, i) => (
                    <div key={i} className="flex items-center justify-between px-4 py-3 text-sm">
                      <div>
                        <p className="font-semibold text-gray-900">
                          {item.quantity}x {item.name}
                        </p>
                        <p className="text-xs text-gray-500">
                          {item.sku} · {item.variant} · {formatNaira(item.unitPriceNgn)} each
                        </p>
                      </div>
                      <span className="font-mono font-bold text-gray-900">
                        {formatNaira(item.lineTotalNgn)}
                      </span>
                    </div>
                  ))}
                  <div className="flex items-center justify-between bg-gray-50 px-4 py-2.5 text-xs text-gray-600">
                    <span>Delivery ({order.delivery_zone})</span>
                    <span className="font-mono font-semibold">{formatNaira(order.delivery_fee_ngn)}</span>
                  </div>
                  <div className="flex items-center justify-between bg-[#0B0F17] px-4 py-3.5 text-white">
                    <span className="text-sm font-bold">
                      {tamperCheckAmount !== null ? 'TAMPERED CLAIMED TOTAL' : 'VERIFIED SETTLED TOTAL'}
                    </span>
                    <span className="font-mono text-xl font-extrabold text-blue-400">
                      {formatNaira(tamperCheckAmount ?? order.total_ngn)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Cryptographic Signature Box + Interactive Anti-Tamper Demo */}
              <div className="mt-6 rounded-2xl border border-gray-200 bg-gray-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-700">
                    {verification.valid ? (
                      <CheckCircle2 className="h-4 w-4 text-blue-600" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-red-600" />
                    )}
                    HMAC-SHA256 Digital Seal
                  </div>
                  <div className="flex flex-wrap gap-2 no-print">
                    <button
                      type="button"
                      onClick={() => runTamperSimulation(true)}
                      className="rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100"
                    >
                      Test Anti-Tamper Check (+₦50,000 fake edit)
                    </button>
                    {tamperCheckAmount !== null && (
                      <button
                        type="button"
                        onClick={() => runTamperSimulation(false)}
                        className="rounded-lg border border-blue-300 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
                      >
                        Restore Real Settled Amount
                      </button>
                    )}
                  </div>
                </div>
                <p className="mt-2 break-all font-mono text-[11px] text-gray-600">
                  SEAL: {verification.actualHash || 'NOT_SETTLED'}
                </p>
                {tamperCheckAmount !== null && (
                  <p className="mt-1 break-all font-mono text-[11px] text-red-600">
                    COMPUTED FOR TAMPERED TOTAL: {verification.expectedHash}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
