'use strict';

const COMMITMENT_MONTHS = [1, 3, 6];
const { calculateSocialItemPrice } = require('./socialCampaignPricing');

// youtubeProfile carries the creator's own monthly price (youtubeCreatorPrice.js).
function getYoutubeTierPricing(subscribers, pricingConfig, performanceMultiplier = 1, youtubeProfile = null) {
  const audienceCount = Number.isFinite(Number(subscribers)) && Number(subscribers) > 0
    ? Math.round(Number(subscribers))
    : 0;
  const plans = COMMITMENT_MONTHS.map((commitmentMonths) => calculateSocialItemPrice({
    platform: 'youtube',
    audienceCount,
    packageCode: 'youtube_video',
    commitmentMonths,
    performanceMultiplier,
    youtubeProfile,
    ...(pricingConfig ? { pricingConfig } : {}),
  }));
  return {
    tier: plans[0].tier,
    rows: plans.map((plan) => ({
      commitmentMonths: plan.commitmentMonths,
      monthlyPrice: plan.monthlyPrice,
      totalPrice: plan.totalPrice,
    })),
  };
}

function getYoutubeChannelPackagePricing(subscribers, pricingConfig, performanceMultiplier = 1, youtubeProfile = null) {
  const pricing = getYoutubeTierPricing(subscribers, pricingConfig, performanceMultiplier, youtubeProfile);
  return { tier: pricing.tier, plans: pricing.rows };
}

function getYoutubeChannelCampaignPricing(subscribers, commitmentMonths, pricingConfig, performanceMultiplier = 1, youtubeProfile = null) {
  if (!COMMITMENT_MONTHS.includes(Number(commitmentMonths))) return null;
  const pricing = getYoutubeTierPricing(subscribers, pricingConfig, performanceMultiplier, youtubeProfile);
  const plan = pricing.rows.find((row) => row.commitmentMonths === Number(commitmentMonths));
  if (!plan) return null;
  return {
    tier: pricing.tier,
    commitmentMonths: plan.commitmentMonths,
    monthlyPrice: plan.monthlyPrice,
    totalCost: plan.totalPrice,
  };
}

module.exports = {
  COMMITMENT_MONTHS,
  getYoutubeTierPricing,
  getYoutubeChannelPackagePricing,
  getYoutubeChannelCampaignPricing,
};
