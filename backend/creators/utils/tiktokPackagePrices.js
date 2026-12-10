'use strict';

// TikTok package prices, from "Yepper Pricing New Model.xlsx"
// (sheet "TikTokInstagram-only Pricing", 1-month advertiser price per post).
//
// Creators set their own price for every TikTok package except the
// Advertiser-Provided Image Post, which stays Yepper-priced (it's the
// creator posting an image they were given, so the price is standardised).
// When an account connects, or an admin adds one, it's seeded with the
// defaults for its follower tier below; the creator (or an admin, for mock
// accounts) can then change them. There is no follower minimum: accounts
// under 1K start from the Entry tier.
//
// 3- and 6-month commitments are still discounted by the active pricing
// config's commitment discounts (5% / 10%) on top of these monthly prices.

const CREATOR_PRICED_TIKTOK_PACKAGES = Object.freeze([
  'brand_visit_video',
  'creator_location_video',
  'creator_captured_photo',
  'story',
]);

const SYSTEM_PRICED_TIKTOK_PACKAGE = 'advertiser_image_post';

const TIKTOK_PACKAGE_DEFAULT_TIERS = Object.freeze([
  { name: 'Entry', min: 0, max: 4_999, prices: { brand_visit_video: 30_000, creator_location_video: 25_000, creator_captured_photo: 15_000, advertiser_image_post: 8_000, story: 5_000 } },
  { name: 'Nano', min: 5_000, max: 9_999, prices: { brand_visit_video: 40_000, creator_location_video: 35_000, creator_captured_photo: 20_000, advertiser_image_post: 10_000, story: 7_500 } },
  { name: 'Micro', min: 10_000, max: 24_999, prices: { brand_visit_video: 55_000, creator_location_video: 45_000, creator_captured_photo: 25_000, advertiser_image_post: 15_000, story: 10_000 } },
  { name: 'Growing', min: 25_000, max: 49_999, prices: { brand_visit_video: 70_000, creator_location_video: 60_000, creator_captured_photo: 30_000, advertiser_image_post: 18_000, story: 12_000 } },
  { name: 'Established', min: 50_000, max: 99_999, prices: { brand_visit_video: 90_000, creator_location_video: 75_000, creator_captured_photo: 40_000, advertiser_image_post: 22_000, story: 15_000 } },
  { name: 'Macro', min: 100_000, max: 249_999, prices: { brand_visit_video: 115_000, creator_location_video: 95_000, creator_captured_photo: 50_000, advertiser_image_post: 28_000, story: 18_000 } },
  { name: 'Major', min: 250_000, max: 499_999, prices: { brand_visit_video: 140_000, creator_location_video: 115_000, creator_captured_photo: 60_000, advertiser_image_post: 32_000, story: 22_000 } },
  { name: 'Star', min: 500_000, max: 999_999, prices: { brand_visit_video: 165_000, creator_location_video: 135_000, creator_captured_photo: 70_000, advertiser_image_post: 38_000, story: 25_000 } },
  { name: 'Top Star', min: 1_000_000, max: Infinity, prices: { brand_visit_video: 200_000, creator_location_video: 165_000, creator_captured_photo: 85_000, advertiser_image_post: 45_000, story: 30_000 } },
]);

// Yepper's fee on creator-priced packages: added ON TOP of the creator's price.
// The creator earns exactly the price they set; brands see and pay +5%.
const YEPPER_TIKTOK_FEE_RATE = 0.05;

function withYepperFee(creatorPrice) {
  return Math.round(Number(creatorPrice) * (1 + YEPPER_TIKTOK_FEE_RATE));
}

// Guard rails for a creator-entered monthly price (RWF, whole numbers).
const MIN_PACKAGE_PRICE = 500;
const MAX_PACKAGE_PRICE = 50_000_000;

function isCreatorPricedPackage(packageCode) {
  return CREATOR_PRICED_TIKTOK_PACKAGES.includes(packageCode);
}

function tiktokDefaultTier(followers) {
  const count = Math.max(0, Number(followers) || 0);
  return TIKTOK_PACKAGE_DEFAULT_TIERS.find((tier) => count >= tier.min && count <= tier.max)
    || TIKTOK_PACKAGE_DEFAULT_TIERS[0];
}

/** Spreadsheet defaults for the creator-priced packages at this follower count. */
function defaultTikTokPackagePrices(followers) {
  const tier = tiktokDefaultTier(followers);
  return Object.fromEntries(CREATOR_PRICED_TIKTOK_PACKAGES.map((code) => [code, tier.prices[code]]));
}

function isValidPackagePrice(value) {
  return Number.isInteger(value) && value >= MIN_PACKAGE_PRICE && value <= MAX_PACKAGE_PRICE;
}

/** Strict parse for user-entered prices: digits only (no "1e5", "=", "-", decimals). */
function parseWholePrice(raw) {
  if (typeof raw === 'number') return Number.isInteger(raw) ? raw : NaN;
  if (typeof raw === 'string' && /^\d{1,9}$/.test(raw.trim())) return Number(raw.trim());
  return NaN;
}

/** The creator's saved prices, with any missing/invalid entry filled from the defaults. */
function resolveTikTokPackagePrices(profile, followers) {
  const defaults = defaultTikTokPackagePrices(followers);
  const saved = profile && typeof profile === 'object' && profile.packagePrices && typeof profile.packagePrices === 'object'
    ? profile.packagePrices
    : {};
  return Object.fromEntries(CREATOR_PRICED_TIKTOK_PACKAGES.map((code) => {
    const value = Number(saved[code]);
    return [code, isValidPackagePrice(value) ? value : defaults[code]];
  }));
}

/**
 * Validates prices sent by a creator/admin. Returns { prices } with every
 * creator-priced package, or { error } describing the first problem.
 */
function sanitizeTikTokPackagePrices(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { error: 'Send a price for each TikTok package' };
  }
  const prices = {};
  for (const code of CREATOR_PRICED_TIKTOK_PACKAGES) {
    const value = parseWholePrice(input[code]);
    if (!isValidPackagePrice(value)) {
      return { error: `Each price must be a whole number between RWF ${MIN_PACKAGE_PRICE.toLocaleString('en-US')} and RWF ${MAX_PACKAGE_PRICE.toLocaleString('en-US')}` };
    }
    prices[code] = value;
  }
  return { prices };
}

module.exports = {
  parseWholePrice,
  isValidPackagePrice,
  YEPPER_TIKTOK_FEE_RATE,
  withYepperFee,
  CREATOR_PRICED_TIKTOK_PACKAGES,
  SYSTEM_PRICED_TIKTOK_PACKAGE,
  TIKTOK_PACKAGE_DEFAULT_TIERS,
  MIN_PACKAGE_PRICE,
  MAX_PACKAGE_PRICE,
  isCreatorPricedPackage,
  tiktokDefaultTier,
  defaultTikTokPackagePrices,
  resolveTikTokPackagePrices,
  sanitizeTikTokPackagePrices,
};
