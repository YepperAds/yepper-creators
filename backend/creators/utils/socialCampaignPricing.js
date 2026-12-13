'use strict';

const { DEFAULT_CREATOR_PRICING } = require('./creatorPricingConfig');
const { resolveCreatorShare } = require('./creatorShare');
const { isCreatorPricedPackage, resolveTikTokPackagePrices, withYepperFee, YEPPER_TIKTOK_FEE_RATE } = require('./tiktokPackagePrices');
const { resolveYoutubeMonthlyPrice } = require('./youtubeCreatorPrice');
const CREATOR_SHARE = DEFAULT_CREATOR_PRICING.creatorShare;
const BUNDLE_DISCOUNT = DEFAULT_CREATOR_PRICING.crossPlatformDiscount;
const COMMITMENT_DISCOUNTS = Object.freeze(DEFAULT_CREATOR_PRICING.commitmentDiscounts);
const YOUTUBE_TIERS = Object.freeze(DEFAULT_CREATOR_PRICING.youtube.tiers.map((tier) => ({
  ...tier,
  monthly: tier.monthlyPrice,
  max: tier.max === null ? Infinity : tier.max,
})));
const TIKTOK_TIERS = Object.freeze(DEFAULT_CREATOR_PRICING.tiktok.tiers.map((tier) => ({
  ...tier,
  max: tier.max === null ? Infinity : tier.max,
  packages: tier.packagePrices,
})));

const TIKTOK_PERFORMANCE_LEVELS = Object.freeze([
  { minRatio: 0, level: 'Low', multiplier: 0.80 },
  { minRatio: 0.05, level: 'Developing', multiplier: 0.90 },
  { minRatio: 0.10, level: 'Standard', multiplier: 1.00 },
  { minRatio: 0.20, level: 'Strong', multiplier: 1.10 },
  { minRatio: 0.40, level: 'Very Strong', multiplier: 1.20 },
  { minRatio: 0.80, level: 'Exceptional', multiplier: 1.25 },
]);

// The five TikTok packages (see "Yepper Pricing New Model.xlsx").
// creatorPriced: the creator sets this price themselves (tiktokPackagePrices.js);
// otherwise it comes from Yepper's tier pricing config.
const TIKTOK_PACKAGES = Object.freeze([
  { code: 'brand_visit_video', name: 'Brand Visit Video', description: 'Creator visits your business and films a video there.', creatorPriced: true },
  { code: 'creator_location_video', name: 'Creator-Location Video', description: 'Creator promotes the product from their usual filming location.', creatorPriced: true },
  { code: 'creator_captured_photo', name: 'Creator-Captured Photo', description: 'Creator takes an original photo for the advertiser.', creatorPriced: true },
  { code: 'advertiser_image_post', name: 'Advertiser-Provided Image Post', description: 'Creator publishes an image supplied by the advertiser.', creatorPriced: false },
  { code: 'story', name: 'Story', description: 'Advertiser purchases a TikTok story placement.', creatorPriced: true },
]);
const INSTAGRAM_PACKAGES = Object.freeze([
  { code: 'brand_visit_video', name: 'Brand Visit Video', description: 'Creator visits your business and films a video there.' },
  { code: 'creator_location_video', name: 'Creator-Location Video', description: 'Creator promotes the product from their usual filming location.' },
  { code: 'creator_captured_photo', name: 'Creator-Captured Photo', description: 'Creator takes an original photo for the advertiser.' },
  { code: 'advertiser_image_post', name: 'Advertiser-Provided Image Post', description: 'Creator publishes an image supplied by the advertiser.' },
  { code: 'story', name: 'Story', description: 'Advertiser purchases an Instagram story placement.' },
]);
const TIKTOK_SPONSORSHIP_PACKAGE_CODE = 'creator_location_video';
const LEGACY_CUSTOM_QUOTE_PACKAGE_CODE = 'brand_visit_video';

function isLegacyCustomQuotePackage(packageCode) {
  return packageCode === LEGACY_CUSTOM_QUOTE_PACKAGE_CODE;
}

function findTier(tiers, audienceCount) {
  const count = Number(audienceCount);
  if (!Number.isFinite(count) || count < 0) throw new TypeError('Audience count must be a non-negative number');
  return tiers.find((tier) => count >= tier.min && count <= tier.max);
}

function getTikTokPerformance(eligibleVideos, followers, now = new Date(), multipliers = null) {
  const performanceMultiplier = (level) => Number(multipliers?.[level] ?? (
    TIKTOK_PERFORMANCE_LEVELS.find((item) => item.level === level)?.multiplier ?? 1
  ));
  const count = Number(followers);
  if (!Number.isFinite(count) || count <= 0) {
    return { level: 'Standard', multiplier: performanceMultiplier('Standard'), medianViews: null, medianViewsToFollowers: null, eligibleVideoCount: 0, evaluable: false };
  }
  const nowMs = new Date(now).getTime();
  const cutoffMs = nowMs - 90 * 24 * 60 * 60 * 1000;
  // Numeric inputs are already eligible views in newest-first order.
  const views = Array.isArray(eligibleVideos)
    ? eligibleVideos.flatMap((video) => {
      if (typeof video === 'number') return Number.isFinite(video) && video >= 0 ? [{ views: video, date: null }] : [];
      if (!video || typeof video !== 'object' || video.paidBoosted === true || video.isPaidBoosted === true) return [];
      const videoViews = Number(video.views);
      const date = new Date(video.createdAt || video.publishedAt || video.published_at).getTime();
      if (!Number.isFinite(videoViews) || videoViews < 0 || !Number.isFinite(date) || date < cutoffMs || date > nowMs) return [];
      return [{ views: videoViews, date }];
    }).sort((a, b) => {
      if (a.date === null) return b.date === null ? 0 : -1;
      if (b.date === null) return 1;
      return b.date - a.date;
    }).slice(0, 12).map((video) => video.views)
    : [];
  if (views.length < 8) {
    return { level: 'Standard', multiplier: performanceMultiplier('Standard'), medianViews: null, medianViewsToFollowers: null, eligibleVideoCount: views.length, evaluable: false };
  }
  const sorted = [...views].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const medianViews = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  const ratio = medianViews / count;
  const performance = [...TIKTOK_PERFORMANCE_LEVELS].reverse().find((level) => ratio >= level.minRatio);
  return {
    level: performance.level,
    multiplier: performanceMultiplier(performance.level),
    medianViews,
    medianViewsToFollowers: ratio,
    eligibleVideoCount: views.length,
    evaluable: true,
  };
}

function retainTikTokPerformanceLevel(reviewLevels, currentLevel = 'Standard') {
  if (!Array.isArray(reviewLevels) || reviewLevels.length < 2) return currentLevel;
  const [latest, previous] = reviewLevels.slice(-2).reverse();
  return latest && latest === previous ? latest : currentLevel;
}

function calculateSocialItemPrice({
  platform,
  creatorId = null,
  source_creator_id = null,
  audienceCount,
  packageCode,
  commitmentMonths = 1,
  bundled = false,
  performanceMultiplier = 1,
  pricingConfig = DEFAULT_CREATOR_PRICING,
  // TikTok account profile (social_connections.tiktok_profile): carries the
  // creator's own package prices. Optional; spreadsheet defaults otherwise.
  tiktokProfile = null,
  // YouTube channel profile (the YouTube row's profile JSON): carries the
  // creator's own monthly price. Optional; the tier price otherwise.
  youtubeProfile = null,
}) {
  if (!['youtube', 'tiktok', 'instagram'].includes(platform)) throw new TypeError('Platform must be youtube, tiktok, or instagram');
  if (!Object.prototype.hasOwnProperty.call(pricingConfig.commitmentDiscounts, commitmentMonths)) {
    throw new TypeError('Commitment must be 1, 3, or 6 months');
  }
  if (!Number.isFinite(performanceMultiplier) || performanceMultiplier <= 0) {
    throw new TypeError('Performance multiplier must be a positive number');
  }

  const platformConfig = pricingConfig[platform];
  if (!platformConfig?.tiers) throw new TypeError(`Pricing is not configured for ${platform}`);
  const tiers = platformConfig.tiers.map((item) => ({
    ...item,
    max: item.max === null ? Infinity : item.max,
    packages: item.packagePrices || item.packages,
  }));
  // No follower minimum: an account below the first tier prices as that tier.
  const tier = findTier(tiers, audienceCount)
    || (Number(audienceCount) < tiers[0].min ? tiers[0] : undefined);
  if (!tier) throw new TypeError('No pricing tier found for audience count');

  let baseMonthlyPrice;
  let appliedMultiplier = performanceMultiplier;
  const adminPackagePrice = Number(tiktokProfile?.adminPackagePrices?.[packageCode]);
  const hasAdminPackagePrice = Number.isSafeInteger(adminPackagePrice) && adminPackagePrice >= 500 && adminPackagePrice <= 50_000_000;
  if (platform === 'youtube') {
    if (packageCode !== 'youtube_video') throw new TypeError('Invalid YouTube package');
    // Creator-set monthly price (tier price until they set one), not scaled
    // by performance. Brands pay it + Yepper's 5%; the creator earns it.
    baseMonthlyPrice = withYepperFee(resolveYoutubeMonthlyPrice(youtubeProfile, audienceCount, pricingConfig));
    appliedMultiplier = 1;
  } else if (platform === 'tiktok' && (isCreatorPricedPackage(packageCode) || hasAdminPackagePrice)) {
    // The creator chose this number, so it isn't scaled by performance.
    // Brands pay it plus Yepper's 5% fee; the creator earns their own price.
    baseMonthlyPrice = withYepperFee(hasAdminPackagePrice
      ? adminPackagePrice
      : resolveTikTokPackagePrices(tiktokProfile, audienceCount)[packageCode]);
    appliedMultiplier = 1;
  } else if (platform === 'instagram' && hasAdminPackagePrice) {
    baseMonthlyPrice = adminPackagePrice;
    appliedMultiplier = 1;
  } else {
    if (!Object.prototype.hasOwnProperty.call(tier.packages, packageCode)) {
      throw new TypeError(platform === 'instagram' ? 'Invalid Instagram package' : 'Invalid TikTok package');
    }
    baseMonthlyPrice = Math.round(tier.packages[packageCode] * performanceMultiplier);
  }

  const commitmentDiscountRate = pricingConfig.commitmentDiscounts[commitmentMonths];
  const commitmentMonthlyPrice = Math.round(baseMonthlyPrice * (1 - commitmentDiscountRate));
  const bundleDiscountRate = bundled ? pricingConfig.crossPlatformDiscount : 0;
  const monthlyPrice = Math.round(commitmentMonthlyPrice * (1 - bundleDiscountRate));
  const listSubtotal = baseMonthlyPrice * commitmentMonths;
  const commitmentDiscountAmount = listSubtotal - (commitmentMonthlyPrice * commitmentMonths);
  const totalPrice = monthlyPrice * commitmentMonths;
  const bundleDiscountAmount = (commitmentMonthlyPrice * commitmentMonths) - totalPrice;
  const creatorPriced = platform === 'youtube' || (platform === 'tiktok' && (isCreatorPricedPackage(packageCode) || hasAdminPackagePrice));
  // Creator-priced packages: everything except Yepper's 5% goes to the creator.
  const creatorShare = creatorPriced
    ? 1 / (1 + YEPPER_TIKTOK_FEE_RATE)
    : resolveCreatorShare({
      creatorId,
      sourceCreatorId: source_creator_id,
      creatorShare: pricingConfig.creatorShare,
      ownLinkCreatorShare: pricingConfig.ownLinkCreatorShare,
    });
  const creatorEarnings = Math.round(totalPrice * creatorShare);

  return {
    platform,
    tier: tier.name,
    packageCode,
    commitmentMonths,
    baseMonthlyPrice,
    commitmentDiscountRate,
    commitmentDiscountAmount,
    bundleDiscountRate,
    bundleDiscountAmount,
    listSubtotal,
    commitmentTotal: commitmentMonthlyPrice * commitmentMonths,
    monthlyPrice,
    totalPrice,
    creatorEarnings,
    yepperRevenue: totalPrice - creatorEarnings,
    performanceMultiplier: tier.name === 'Test' ? 1 : appliedMultiplier,
    creatorPriced,
    yepperFeeRate: creatorPriced ? YEPPER_TIKTOK_FEE_RATE : null,
  };
}

function calculateSocialCampaignPrice(selections, pricingConfig = DEFAULT_CREATOR_PRICING) {
  if (!Array.isArray(selections) || selections.length === 0) throw new TypeError('At least one package selection is required');
  if (selections.some((selection) => !['youtube', 'tiktok', 'instagram'].includes(selection.platform))) {
    throw new TypeError('Platform must be youtube, tiktok, or instagram');
  }
  const platformsByCreator = new Map();
  for (const selection of selections) {
    const creatorKey = selection.creatorId == null ? 'single-creator' : String(selection.creatorId);
    if (!platformsByCreator.has(creatorKey)) platformsByCreator.set(creatorKey, new Set());
    platformsByCreator.get(creatorKey).add(selection.platform);
  }
  const bundled = [...platformsByCreator.values()].some((platforms) => platforms.size >= 2);
  const items = selections.map((selection) => {
    const creatorKey = selection.creatorId == null ? 'single-creator' : String(selection.creatorId);
    return calculateSocialItemPrice({
      ...selection,
      bundled: platformsByCreator.get(creatorKey).size >= 2,
      pricingConfig,
    });
  });
  const summary = items.reduce((result, item) => {
    const current = result[item.platform] || {
      listSubtotal: 0,
      commitmentDiscount: 0,
      bundleDiscount: 0,
      crossPlatformDiscount: 0,
      total: 0,
      creatorEarnings: 0,
      yepperRevenue: 0,
    };
    current.listSubtotal += item.listSubtotal;
    current.commitmentDiscount += item.commitmentDiscountAmount;
    current.bundleDiscount += item.bundleDiscountAmount;
    current.crossPlatformDiscount += item.bundleDiscountAmount;
    current.total += item.totalPrice;
    current.creatorEarnings += item.creatorEarnings;
    current.yepperRevenue += item.yepperRevenue;
    result[item.platform] = current;
    return result;
  }, {});
  return {
    bundled,
    bundleDiscountRate: bundled ? pricingConfig.crossPlatformDiscount : 0,
    crossPlatformDiscountRate: bundled ? pricingConfig.crossPlatformDiscount : 0,
    items,
    platforms: summary,
    total: items.reduce((sum, item) => sum + item.totalPrice, 0),
    crossPlatformDiscount: items.reduce((sum, item) => sum + item.bundleDiscountAmount, 0),
    creatorEarnings: items.reduce((sum, item) => sum + item.creatorEarnings, 0),
    yepperRevenue: items.reduce((sum, item) => sum + item.yepperRevenue, 0),
  };
}

module.exports = {
  CREATOR_SHARE,
  BUNDLE_DISCOUNT,
  COMMITMENT_DISCOUNTS,
  YOUTUBE_TIERS,
  TIKTOK_TIERS,
  TIKTOK_PACKAGES,
  INSTAGRAM_PACKAGES,
  TIKTOK_SPONSORSHIP_PACKAGE_CODE,
  LEGACY_CUSTOM_QUOTE_PACKAGE_CODE,
  isLegacyCustomQuotePackage,
  TIKTOK_PERFORMANCE_LEVELS,
  getTikTokPerformance,
  retainTikTokPerformanceLevel,
  calculateSocialItemPrice,
  calculateSocialCampaignPrice,
};
