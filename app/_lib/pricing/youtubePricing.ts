// Pricing is computed server-side (backend/creators/utils/youtubeTierPricing.js)
// from the creator's subscriber count, and returned by
// GET /api/social/youtube/ad-spaces/:creatorId as `tier` + `pricingRows`.
// These types just describe that shape for consumers on the frontend.
//
// YouTube placements use one Squeezeback format and are priced by subscriber
// tier and contract duration.

export type TierName = 'Test' | 'Nano' | 'Micro' | 'Mid' | 'Macro' | 'Mega' | 'Major' | 'Star' | 'Top Star';

export interface PricingRow {
  commitmentMonths: 1 | 3 | 6;
  monthlyPrice: number;
  totalPrice: number;
}

export interface YouTubePricingResult {
  tier: TierName;
  rows: PricingRow[];
}

const YOUTUBE_MONTHLY_PRICES = [
  { minSubscribers: 1_000_000, monthlyPrice: 650_000 },
  { minSubscribers: 500_000, monthlyPrice: 500_000 },
  { minSubscribers: 250_000, monthlyPrice: 400_000 },
  { minSubscribers: 150_000, monthlyPrice: 300_000 },
  { minSubscribers: 50_000, monthlyPrice: 236_970 },
  { minSubscribers: 20_000, monthlyPrice: 154_560 },
  { minSubscribers: 5_000, monthlyPrice: 82_410 },
  { minSubscribers: 1_000, monthlyPrice: 51_510 },
  { minSubscribers: 0, monthlyPrice: 61_830 },
] as const;

export function getYoutubePricingForCommitment(
  subscribers: number,
  commitmentMonths: PricingRow['commitmentMonths'],
): Omit<PricingRow, 'commitmentMonths'> {
  const tier = YOUTUBE_MONTHLY_PRICES.find((item) => subscribers >= item.minSubscribers)
    ?? YOUTUBE_MONTHLY_PRICES[YOUTUBE_MONTHLY_PRICES.length - 1];
  const discount = commitmentMonths === 1 ? 0 : commitmentMonths === 3 ? 0.05 : 0.10;
  // Fallback estimate only (the server sends the real, creator-set price):
  // the tier price is the creator's default, and brands pay it + Yepper's 5%.
  const brandMonthly = Math.round(tier.monthlyPrice * 1.05);
  const monthlyPrice = Math.round(brandMonthly * (1 - discount));
  return { monthlyPrice, totalPrice: monthlyPrice * commitmentMonths };
}
