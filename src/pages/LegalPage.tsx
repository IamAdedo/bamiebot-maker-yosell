import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';

export function LegalPage({ type }: { type: 'terms' | 'privacy' }) {
  const isTerms = type === 'terms';
  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-200 px-4 py-12">
      <div className="mx-auto max-w-3xl space-y-6">
        <Link to="/" className="inline-flex items-center gap-2 text-xs font-bold text-blue-400 hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back to YoSell
        </Link>

        <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-7 sm:p-10 space-y-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold text-white">
                {isTerms ? 'Terms of Service' : 'Privacy Policy (NDPR Compliant)'}
              </h1>
              <p className="text-xs text-slate-400">Effective December 2026 · YoSell Commerce OS</p>
            </div>
          </div>

          {isTerms ? (
            <div className="space-y-4 text-sm leading-relaxed text-slate-300">
              <p>
                YoSell provides WhatsApp commerce automation, order tracking, cryptographic receipts, and payment
                webhook verification for verified Nigerian and African merchants.
              </p>
              <h2 className="text-base font-bold text-white">1. Merchant Responsibility</h2>
              <p>
                Merchants are responsible for accurate product descriptions, pricing, inventory counts, and timely
                dispatch of verified orders. YoSell never accepts payment screenshots as proof of transfer.
              </p>
              <h2 className="text-base font-bold text-white">2. Payments &amp; Settlement</h2>
              <p>
                Payments are verified exclusively via server-to-server HMAC-SHA512 webhooks from licensed payment
                processors (Paystack or Monnify). Unpaid orders automatically expire after 15 minutes and release
                reserved stock.
              </p>
              <h2 className="text-base font-bold text-white">3. Disputes &amp; Support</h2>
              <p>
                For billing, merchant verification, or order disputes, contact{' '}
                <a href="mailto:support@yosell.bamietech.com.ng" className="text-blue-400 hover:underline">
                  support@yosell.bamietech.com.ng
                </a>
                .
              </p>
            </div>
          ) : (
            <div className="space-y-4 text-sm leading-relaxed text-slate-300">
              <p>
                YoSell collects only the minimum information required to process WhatsApp orders, verify bank
                transfers, and issue cryptographic delivery receipts in accordance with the Nigeria Data Protection
                Regulation (NDPR).
              </p>
              <h2 className="text-base font-bold text-white">1. Data We Collect</h2>
              <p>
                Merchant account details (business name, email, bank settlement info) and buyer checkout details (name,
                WhatsApp phone number, delivery area/address, and order history).
              </p>
              <h2 className="text-base font-bold text-white">2. Security &amp; Retention</h2>
              <p>
                Passwords are salted and hashed with scrypt. Webhook signatures and receipt hashes are verified with
                constant-time cryptographic checks. We never sell user or customer data to third parties.
              </p>
              <h2 className="text-base font-bold text-white">3. Data Deletion Requests</h2>
              <p>
                Email{' '}
                <a href="mailto:support@yosell.bamietech.com.ng" className="text-blue-400 hover:underline">
                  support@yosell.bamietech.com.ng
                </a>{' '}
                to export or permanently delete your merchant account data.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
