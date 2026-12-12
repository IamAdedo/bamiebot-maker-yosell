export type PlanId = 'starter' | 'growth' | 'scale';

export interface PlanTier {
  id: PlanId;
  name: string;
  tagline: string;
  monthlyPriceNgn: number;
  feeRate: number; // e.g. 0.01 = 1.0%
  feeRatePct: string;
  feeCapNgn: number;
  branchLimit: number;
  skuLimit: number;
  popular?: boolean;
  features: string[];
}

export const PLANS: Record<PlanId, PlanTier> = {
  starter: {
    id: 'starter',
    name: 'Starter',
    tagline: 'For solo Instagram & WhatsApp vendors starting out',
    monthlyPriceNgn: 0,
    feeRate: 0.01,
    feeRatePct: '1.0%',
    feeCapNgn: 1500,
    branchLimit: 1,
    skuLimit: 25,
    features: [
      '1 branch location & up to 25 SKUs',
      'Direct Real WhatsApp QR / Pairing Link',
      'Pidgin & English automated cart quoting',
      'Screenshot Shield + HMAC-SHA512 webhooks',
      'Tamper-proof QR receipts + 4-digit Rider PIN',
      '1.0% platform fee per verified order (capped at ₦1,500)',
    ],
  },
  growth: {
    id: 'growth',
    name: 'Growth',
    tagline: 'For scaling multi-branch shops cutting transaction costs',
    monthlyPriceNgn: 12500,
    feeRate: 0.005,
    feeRatePct: '0.5%',
    feeCapNgn: 1000,
    branchLimit: 3,
    skuLimit: 500,
    popular: true,
    features: [
      'Up to 3 branches & 500 SKUs',
      '1-Tap Human Takeover merchant inbox',
      'Custom public storefront (/store/your-brand)',
      'Automatic branch stock fallback & reservation lock',
      'Priority Paystack & Monnify split settlement',
      '0.5% platform fee per verified order (capped at ₦1,000)',
    ],
  },
  scale: {
    id: 'scale',
    name: 'Scale',
    tagline: 'For high-volume brands & multi-city retail chains',
    monthlyPriceNgn: 35000,
    feeRate: 0.0025,
    feeRatePct: '0.25%',
    feeCapNgn: 750,
    branchLimit: 25,
    skuLimit: 5000,
    features: [
      'Up to 25 branches & 5,000 SKUs',
      'Official Meta WhatsApp Cloud API + Twilio rails',
      'Dedicated webhook & fraud audit trails',
      'Lowest split fee: 0.25% (capped at ₦750/order)',
      'Verified Blue Checkmark on YoSell Stores Directory',
      'Priority onboarding & founder WhatsApp support',
    ],
  },
};

export const PLAN_LIST: PlanTier[] = [PLANS.starter, PLANS.growth, PLANS.scale];

export function calculatePlatformFee(
  totalNgn: number,
  planId: string = 'starter'
): { platformFeeNgn: number; merchantNetNgn: number; ratePct: string; capNgn: number } {
  const plan = PLANS[(planId as PlanId) in PLANS ? (planId as PlanId) : 'starter'];
  const rawFee = Math.round(Math.max(0, totalNgn) * plan.feeRate);
  const platformFeeNgn = Math.min(plan.feeCapNgn, rawFee);
  const merchantNetNgn = Math.max(0, totalNgn - platformFeeNgn);
  return {
    platformFeeNgn,
    merchantNetNgn,
    ratePct: plan.feeRatePct,
    capNgn: plan.feeCapNgn,
  };
}
