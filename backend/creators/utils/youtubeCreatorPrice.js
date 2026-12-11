'use strict';

// YouTube creators set their own monthly price, like TikTok creators do.
//
// The price lives in the YouTube row's profile JSON
// (social_connections.tiktok_profile, the generic per-account profile column,
// under `monthlyPrice`). Until a creator saves one, the default is the
// subscriber tier's monthly price from the active pricing config.
//
// Brands see and pay the creator's price + Yepper's 5% fee; the creator earns
// exactly what they set. 3- and 6-month commitment discounts still apply.

const {
  MIN_PACKAGE_PRICE,
  MAX_PACKAGE_PRICE,
  YEPPER_TIKTOK_FEE_RATE,
  isValidPackagePrice,
  parseWholePrice,
  withYepperFee,
} = require('./tiktokPackagePrices');

const YEPPER_YOUTUBE_FEE_RATE = YEPPER_TIKTOK_FEE_RATE;

function findYoutubeTier(tiers, subscribers) {
  const count = Math.max(0, Number(subscribers) || 0);
  const list = Array.isArray(tiers) ? tiers : [];
  return list.find((tier) => count >= tier.min && (tier.max === null || tier.max === Infinity || count <= tier.max))
    || list[0]
    || null;
}

/** The tier's monthly price: the starting point before a creator sets their own. */
function defaultYoutubeMonthlyPrice(subscribers, pricingConfig) {
  const tier = findYoutubeTier(pricingConfig?.youtube?.tiers, subscribers);
  return tier ? Math.round(Number(tier.monthlyPrice) || 0) : 0;
}

/** The creator's saved price, if it's a valid one. */
function savedYoutubeMonthlyPrice(profile) {
  const value = Number(profile && typeof profile === 'object' ? profile.monthlyPrice : NaN);
  return isValidPackagePrice(value) ? value : null;
}

/** What the creator earns per month: their saved price, else the tier default. */
function resolveYoutubeMonthlyPrice(profile, subscribers, pricingConfig) {
  return savedYoutubeMonthlyPrice(profile) ?? defaultYoutubeMonthlyPrice(subscribers, pricingConfig);
}

function sanitizeYoutubeMonthlyPrice(input) {
  const value = parseWholePrice(input);
  if (!isValidPackagePrice(value)) {
    return { error: `Your price must be a whole number between RWF ${MIN_PACKAGE_PRICE.toLocaleString('en-US')} and RWF ${MAX_PACKAGE_PRICE.toLocaleString('en-US')}` };
  }
  return { price: value };
}

/** Dashboard/admin summary of a YouTube channel's price. */
function youtubePricingSummary(profile, subscribers, pricingConfig) {
  const monthlyPrice = resolveYoutubeMonthlyPrice(profile, subscribers, pricingConfig);
  const tier = findYoutubeTier(pricingConfig?.youtube?.tiers, subscribers);
  return {
    monthlyPrice,
    advertiserMonthlyPrice: withYepperFee(monthlyPrice),
    defaultMonthlyPrice: defaultYoutubeMonthlyPrice(subscribers, pricingConfig),
    customized: savedYoutubeMonthlyPrice(profile) !== null,
    yepperFeeRate: YEPPER_YOUTUBE_FEE_RATE,
    commitmentDiscounts: pricingConfig?.commitmentDiscounts || null,
    priceTier: tier?.name || null,
    subscribers: Number(subscribers || 0),
  };
}

module.exports = {
  YEPPER_YOUTUBE_FEE_RATE,
  defaultYoutubeMonthlyPrice,
  savedYoutubeMonthlyPrice,
  resolveYoutubeMonthlyPrice,
  sanitizeYoutubeMonthlyPrice,
  youtubePricingSummary,
};
