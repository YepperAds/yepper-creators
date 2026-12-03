// Pricing is computed server-side (backend/creators/utils/youtubeTierPricing.js)
// from the creator's subscriber count, and returned by
// GET /api/social/youtube/ad-spaces/:creatorId as `tier` + `pricingRows`.
// These types just describe that shape for consumers on the frontend.
//
// YouTube placements use one Squeezeback format and are priced by subscriber
// tier and contract duration.

export type TierName = 'Test' | 'Nano' | 'Micro' | 'Mid' | 'Macro' | 'Mega';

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
  { minSubscribers: 150_000, monthlyPrices: [360_000, 342_000, 324_000] },
  { minSubscribers: 50_000, monthlyPrices: [236_970, 225_122, 213_273] },
  { minSubscribers: 20_000, monthlyPrices: [154_560, 146_832, 139_104] },
  { minSubscribers: 5_000, monthlyPrices: [82_410, 78_290, 74_169] },
  { minSubscribers: 1_000, monthlyPrices: [51_510, 48_935, 46_359] },
  { minSubscribers: 0, monthlyPrices: [61_830, 58_739, 55_647] },
] as const;

export function getYoutubePricingForCommitment(
  subscribers: number,
  commitmentMonths: PricingRow['commitmentMonths'],
): Omit<PricingRow, 'commitmentMonths'> {
  const tier = YOUTUBE_MONTHLY_PRICES.find((item) => subscribers >= item.minSubscribers)
    ?? YOUTUBE_MONTHLY_PRICES[YOUTUBE_MONTHLY_PRICES.length - 1];
  const priceIndex = commitmentMonths === 1 ? 0 : commitmentMonths === 3 ? 1 : 2;
  const monthlyPrice = tier.monthlyPrices[priceIndex];
  return { monthlyPrice, totalPrice: monthlyPrice * commitmentMonths };
}
