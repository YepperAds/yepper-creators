'use strict';

const { query } = require('../../config/db');

const YOUTUBE_TIERS = [
  { name: 'Test', min: 0, max: 999, monthlyPrice: 61_830 },
  { name: 'Nano', min: 1_000, max: 4_999, monthlyPrice: 51_510 },
  { name: 'Micro', min: 5_000, max: 19_999, monthlyPrice: 82_410 },
  { name: 'Mid', min: 20_000, max: 49_999, monthlyPrice: 154_560 },
  { name: 'Macro', min: 50_000, max: 149_999, monthlyPrice: 236_970 },
  { name: 'Mega', min: 150_000, max: 249_999, monthlyPrice: 300_000 },
  { name: 'Major', min: 250_000, max: 499_999, monthlyPrice: 400_000 },
  { name: 'Star', min: 500_000, max: 999_999, monthlyPrice: 500_000 },
  { name: 'Top Star', min: 1_000_000, max: null, monthlyPrice: 650_000 },
];

const SHORT_FORM_TIERS = [
  { name: 'Entry', min: 1_000, max: 4_999, packagePrices: { brand_visit_video: 30_000, creator_location_video: 25_000, creator_captured_photo: 15_000, advertiser_image_post: 8_000, story: 5_000 } },
  { name: 'Nano', min: 5_000, max: 9_999, packagePrices: { brand_visit_video: 40_000, creator_location_video: 40_000, creator_captured_photo: 25_000, advertiser_image_post: 10_000, story: 8_000 } },
  { name: 'Micro', min: 10_000, max: 24_999, packagePrices: { brand_visit_video: 55_000, creator_location_video: 50_000, creator_captured_photo: 30_000, advertiser_image_post: 15_000, story: 12_000 } },
  { name: 'Growing', min: 25_000, max: 49_999, packagePrices: { brand_visit_video: 70_000, creator_location_video: 65_000, creator_captured_photo: 35_000, advertiser_image_post: 20_000, story: 15_000 } },
  { name: 'Established', min: 50_000, max: 99_999, packagePrices: { brand_visit_video: 90_000, creator_location_video: 85_000, creator_captured_photo: 45_000, advertiser_image_post: 25_000, story: 18_000 } },
  { name: 'Macro', min: 100_000, max: 249_999, packagePrices: { brand_visit_video: 115_000, creator_location_video: 110_000, creator_captured_photo: 60_000, advertiser_image_post: 35_000, story: 25_000 } },
  { name: 'Major', min: 250_000, max: 499_999, packagePrices: { brand_visit_video: 140_000, creator_location_video: 135_000, creator_captured_photo: 70_000, advertiser_image_post: 40_000, story: 30_000 } },
  { name: 'Star', min: 500_000, max: 999_999, packagePrices: { brand_visit_video: 165_000, creator_location_video: 160_000, creator_captured_photo: 85_000, advertiser_image_post: 50_000, story: 35_000 } },
  { name: 'Top Star', min: 1_000_000, max: null, packagePrices: { brand_visit_video: 200_000, creator_location_video: 200_000, creator_captured_photo: 100_000, advertiser_image_post: 60_000, story: 45_000 } },
];

const DEFAULT_PERFORMANCE_MULTIPLIERS = Object.freeze({
  Low: 0.80,
  Developing: 0.90,
  Standard: 1.00,
  Strong: 1.10,
  'Very Strong': 1.20,
  Exceptional: 1.25,
});

const DEFAULT_CREATOR_PRICING = Object.freeze({
  creatorShare: 0.70,
  ownLinkCreatorShare: 0.70,
  commitmentDiscounts: { 1: 0, 3: 0.05, 6: 0.10 },
  crossPlatformDiscount: 0.10,
  performanceMultipliers: {
    youtube: { ...DEFAULT_PERFORMANCE_MULTIPLIERS },
    tiktok: { ...DEFAULT_PERFORMANCE_MULTIPLIERS },
    instagram: { ...DEFAULT_PERFORMANCE_MULTIPLIERS },
  },
  youtube: {
    deliverable_description: 'Deliverable to be defined by Yepper',
    tiers: YOUTUBE_TIERS,
  },
  tiktok: { tiers: SHORT_FORM_TIERS },
  instagram: { tiers: SHORT_FORM_TIERS },
});

async function getActiveCreatorPricingConfig() {
  const { rows } = await query(
    `SELECT config FROM creator_pricing_versions WHERE is_active = TRUE ORDER BY version DESC LIMIT 1`,
  );
  if (!rows[0]) throw new Error('No active creator pricing configuration is available');
  const config = typeof rows[0].config === 'string' ? JSON.parse(rows[0].config) : rows[0].config;
  return normalizeCreatorPricingConfig(config);
}

function normalizeCreatorPricingConfig(config) {
  const instagramDefaults = DEFAULT_CREATOR_PRICING.instagram.tiers;
  return {
    ...config,
    instagram: {
      ...config.instagram,
      tiers: config.instagram.tiers.map((tier, index) => ({
        ...tier,
        packagePrices: {
          ...instagramDefaults[index].packagePrices,
          ...tier.packagePrices,
        },
      })),
    },
    performanceMultipliers: Object.fromEntries(
      ['youtube', 'tiktok', 'instagram'].map((platform) => [
        platform,
        { ...DEFAULT_PERFORMANCE_MULTIPLIERS, ...(config.performanceMultipliers?.[platform] || {}) },
      ]),
    ),
  };
}

function isValidCreatorPricingConfig(config) {
  if (!config || typeof config !== 'object') return false;
  const shareValid = (value) => Number.isFinite(value) && value >= 0 && value <= 1;
  if (!shareValid(config.creatorShare) || !shareValid(config.ownLinkCreatorShare)
    || !shareValid(config.crossPlatformDiscount)) return false;
  if (!config.commitmentDiscounts || [1, 3, 6].some((months) => (
    !Number.isFinite(config.commitmentDiscounts[months])
    || config.commitmentDiscounts[months] < 0
    || config.commitmentDiscounts[months] >= 1
  )) || config.commitmentDiscounts[1] !== 0) return false;
  if (!config.youtube || typeof config.youtube.deliverable_description !== 'string'
    || !config.youtube.deliverable_description.trim() || !Array.isArray(config.youtube.tiers)
    || !Array.isArray(config.tiktok?.tiers) || !Array.isArray(config.instagram?.tiers)) return false;
  const performanceLevels = Object.keys(DEFAULT_PERFORMANCE_MULTIPLIERS);
  if (!config.performanceMultipliers || ['youtube', 'tiktok', 'instagram'].some((platform) => (
    !config.performanceMultipliers[platform]
    || performanceLevels.some((level) => (
      !Number.isFinite(config.performanceMultipliers[platform][level])
      || config.performanceMultipliers[platform][level] < 0.5
      || config.performanceMultipliers[platform][level] > 2
    ))
  ))) return false;

  const validTiers = (tiers, platform) => tiers.length === 9 && tiers.every((tier) => (
    typeof tier.name === 'string'
    && Number.isFinite(tier.min) && tier.min >= 0
    && (tier.max === null || (Number.isFinite(tier.max) && tier.max >= tier.min))
    && (platform === 'youtube'
      ? Number.isFinite(tier.monthlyPrice) && tier.monthlyPrice >= 0
      : tier.packagePrices && [
        'creator_location_video',
        'creator_captured_photo',
        'advertiser_image_post',
        'story',
        ...(platform === 'instagram' ? ['brand_visit_video'] : []),
      ]
        .every((code) => Number.isFinite(tier.packagePrices[code]) && tier.packagePrices[code] >= 0))
  ));
  const tierStructureMatches = (tiers, defaults) => tiers.every((tier, index) => (
    tier.name === defaults[index].name
    && tier.min === defaults[index].min
    && tier.max === defaults[index].max
  ));
  return validTiers(config.youtube.tiers, 'youtube')
    && validTiers(config.tiktok.tiers, 'tiktok')
    && validTiers(config.instagram.tiers, 'instagram')
    && tierStructureMatches(config.youtube.tiers, YOUTUBE_TIERS)
    && tierStructureMatches(config.tiktok.tiers, SHORT_FORM_TIERS)
    && tierStructureMatches(config.instagram.tiers, SHORT_FORM_TIERS)
    && config.youtube.tiers[0].monthlyPrice === 61_830;
}

module.exports = {
  DEFAULT_CREATOR_PRICING,
  DEFAULT_PERFORMANCE_MULTIPLIERS,
  normalizeCreatorPricingConfig,
  getActiveCreatorPricingConfig,
  isValidCreatorPricingConfig,
};
