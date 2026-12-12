import { AlertTriangle, CheckCircle2, Clock, ShieldAlert, Truck, XCircle } from 'lucide-react';

export function StatusBadge({ status }: { status: string }) {
  switch (status) {
    case 'PAID':
    case 'VERIFIED_SETTLED':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 ring-1 ring-inset ring-blue-600/20">
          <CheckCircle2 className="h-3.5 w-3.5" />
          {status === 'PAID' ? 'Verified Paid' : 'Verified Settled'}
        </span>
      );
    case 'DELIVERED':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-800 ring-1 ring-inset ring-indigo-600/20">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Delivered
        </span>
      );
    case 'DISPATCHED':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700 ring-1 ring-inset ring-sky-600/20">
          <Truck className="h-3.5 w-3.5" />
          Dispatched
        </span>
      );
    case 'AWAITING_PAYMENT':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 ring-1 ring-inset ring-amber-600/20">
          <Clock className="h-3.5 w-3.5" />
          Awaiting Transfer
        </span>
      );
    case 'BLOCKED_INVALID_SIGNATURE':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 ring-1 ring-inset ring-red-600/20">
          <ShieldAlert className="h-3.5 w-3.5" />
          Fake Alert Blocked
        </span>
      );
    case 'BLOCKED_UNDERPAYMENT':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 px-2.5 py-1 text-xs font-semibold text-orange-700 ring-1 ring-inset ring-orange-600/20">
          <AlertTriangle className="h-3.5 w-3.5" />
          Underpayment Blocked
        </span>
      );
    case 'CANCELLED':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-600 ring-1 ring-inset ring-gray-500/20">
          <XCircle className="h-3.5 w-3.5" />
          Cancelled
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-700">
          {status}
        </span>
      );
  }
}
