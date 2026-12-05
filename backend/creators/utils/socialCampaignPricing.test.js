'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  calculateSocialItemPrice,
  calculateSocialCampaignPrice,
  getTikTokPerformance,
  retainTikTokPerformanceLevel,
  isLegacyCustomQuotePackage,
} = require('./socialCampaignPricing');

test('legacy Brand Visit package is classified as a quote-only item, never a fixed-price package', () => {
  assert.equal(isLegacyCustomQuotePackage('brand_visit_video'), true);
  assert.equal(isLegacyCustomQuotePackage('creator_location_video'), false);
  assert.throws(() => calculateSocialItemPrice({
    platform: 'tiktok', audienceCount: 1_000, packageCode: 'brand_visit_video',
  }), /Invalid TikTok package/);
});

test('calculates platform-specific prices and commitment discounts once', () => {
  const youtube = calculateSocialItemPrice({
    platform: 'youtube',
    audienceCount: 1_000,
    packageCode: 'youtube_video',
    commitmentMonths: 3,
  });

  assert.equal(youtube.tier, 'Nano');
  assert.equal(youtube.monthlyPrice, 48_935);
  assert.equal(youtube.totalPrice, 146_805);

  const tiktok = calculateSocialItemPrice({
    platform: 'tiktok',
    audienceCount: 1_000,
    packageCode: 'creator_location_video',
    commitmentMonths: 3,
  });
  assert.equal(tiktok.monthlyPrice, 23_750);
  assert.equal(tiktok.totalPrice, 71_250);
  assert.equal(tiktok.creatorEarnings, 49_875);
  assert.equal(tiktok.yepperRevenue, 21_375);

  const sixMonthTikTok = calculateSocialItemPrice({
    platform: 'tiktok',
    audienceCount: 1_000,
    packageCode: 'creator_location_video',
    commitmentMonths: 6,
  });
  assert.equal(sixMonthTikTok.monthlyPrice, 22_500);
  assert.equal(sixMonthTikTok.totalPrice, 135_000);
  assert.equal(sixMonthTikTok.commitmentDiscountRate, 0.1);
});

test('matches workbook YouTube monthly rates and contract totals for every tier', () => {
  const tiers = [
    { audienceCount: 0, name: 'Test', monthly: [61_830, 58_739, 55_647] },
    { audienceCount: 1_000, name: 'Nano', monthly: [51_510, 48_935, 46_359] },
    { audienceCount: 5_000, name: 'Micro', monthly: [82_410, 78_290, 74_169] },
    { audienceCount: 20_000, name: 'Mid', monthly: [154_560, 146_832, 139_104] },
    { audienceCount: 50_000, name: 'Macro', monthly: [236_970, 225_122, 213_273] },
    { audienceCount: 150_000, name: 'Mega', monthly: [300_000, 285_000, 270_000] },
    { audienceCount: 250_000, name: 'Major', monthly: [400_000, 380_000, 360_000] },
    { audienceCount: 500_000, name: 'Star', monthly: [500_000, 475_000, 450_000] },
    { audienceCount: 1_000_000, name: 'Top Star', monthly: [650_000, 617_500, 585_000] },
  ];

  for (const tier of tiers) {
    for (const [index, commitmentMonths] of [1, 3, 6].entries()) {
      const priced = calculateSocialItemPrice({
        platform: 'youtube',
        audienceCount: tier.audienceCount,
        packageCode: 'youtube_video',
        commitmentMonths,
      });
      assert.equal(priced.tier, tier.name);
      assert.equal(priced.monthlyPrice, tier.monthly[index]);
      assert.equal(priced.totalPrice, tier.monthly[index] * commitmentMonths);
    }
  }
});

test('matches Entry-tier prices for all fixed-price TikTok packages', () => {
  const expectedPrices = {
    creator_location_video: 25_000,
    creator_captured_photo: 15_000,
    advertiser_image_post: 8_000,
    story: 5_000,
  };

  for (const [packageCode, amount] of Object.entries(expectedPrices)) {
    const priced = calculateSocialItemPrice({ platform: 'tiktok', audienceCount: 1_000, packageCode });
    assert.equal(priced.totalPrice, amount, packageCode);
  }
});

test('applies the bundle discount to each selected platform and removes it when one is removed', () => {
  const selections = [
    { platform: 'youtube', audienceCount: 1_000, packageCode: 'youtube_video', commitmentMonths: 1 },
    { platform: 'tiktok', audienceCount: 1_000, packageCode: 'story', commitmentMonths: 1 },
  ];
  const combined = calculateSocialCampaignPrice(selections);
  assert.equal(combined.bundled, true);
  assert.equal(combined.platforms.youtube.total, 46_359);
  assert.equal(combined.platforms.tiktok.total, 4_500);
  assert.equal(combined.crossPlatformDiscount, 5_651);
  assert.equal(combined.total, 50_859);
  assert.equal(combined.creatorEarnings + combined.yepperRevenue, combined.total);

  const youtubeOnly = calculateSocialCampaignPrice(selections.slice(0, 1));
  assert.equal(youtubeOnly.bundled, false);
  assert.equal(youtubeOnly.total, 51_510);
});

test('cross-platform discount is limited to the same creator and is reported as a separate amount', () => {
  const selections = [
    { creatorId: 'one', platform: 'youtube', audienceCount: 1_000, packageCode: 'youtube_video' },
    { creatorId: 'two', platform: 'tiktok', audienceCount: 1_000, packageCode: 'story' },
  ];
  const priced = calculateSocialCampaignPrice(selections);
  assert.equal(priced.bundled, false);
  assert.equal(priced.total, 56_510);
  assert.equal(priced.crossPlatformDiscount, 0);

  const customConfig = {
    ...require('./creatorPricingConfig').DEFAULT_CREATOR_PRICING,
    creatorShare: 0.8,
    crossPlatformDiscount: 0.1,
    youtube: {
      ...require('./creatorPricingConfig').DEFAULT_CREATOR_PRICING.youtube,
      tiers: require('./creatorPricingConfig').DEFAULT_CREATOR_PRICING.youtube.tiers.map((tier) => (
        tier.name === 'Nano' ? { ...tier, monthlyPrice: 100_000 } : tier
      )),
    },
  };
  const changed = calculateSocialItemPrice({
    platform: 'youtube',
    audienceCount: 1_000,
    packageCode: 'youtube_video',
    pricingConfig: customConfig,
  });
  assert.equal(changed.monthlyPrice, 100_000);
  assert.equal(changed.creatorEarnings, 80_000);
});

test('applies TikTok performance multipliers and requires enough eligible videos', () => {
  const insufficient = getTikTokPerformance([100, 200, 300, 400, 500, 600, 700], 1_000);
  assert.equal(insufficient.evaluable, false);
  assert.equal(insufficient.multiplier, 1);

  const strong = getTikTokPerformance([200, 210, 220, 230, 240, 250, 260, 270], 1_000);
  assert.equal(strong.medianViews, 235);
  assert.equal(strong.level, 'Strong');
  assert.equal(strong.multiplier, 1.1);
  assert.equal(getTikTokPerformance([200, 210, 220, 230, 240, 250, 260, 270], 1_000, new Date(), {
    Strong: 1.35,
    Standard: 1,
  }).multiplier, 1.35);
});

test('applies performance multipliers to YouTube rates but keeps Test tier fixed', () => {
  const pricingConfig = require('./creatorPricingConfig').DEFAULT_CREATOR_PRICING;
  const boostedYoutube = calculateSocialItemPrice({
    platform: 'youtube',
    audienceCount: 1_000,
    packageCode: 'youtube_video',
    performanceMultiplier: 1.2,
    pricingConfig,
  });
  assert.equal(boostedYoutube.monthlyPrice, 61_812);
  assert.equal(boostedYoutube.performanceMultiplier, 1.2);

  const testTier = calculateSocialItemPrice({
    platform: 'youtube',
    audienceCount: 0,
    packageCode: 'youtube_video',
    performanceMultiplier: 1.5,
    pricingConfig,
  });
  assert.equal(testTier.monthlyPrice, 61_830);
  assert.equal(testTier.performanceMultiplier, 1);
});

test('performance evaluation ignores paid-boosted and out-of-window videos and requires two reviews to change level', () => {
  const now = new Date('2026-11-25T00:00:00Z');
  const recentVideos = Array.from({ length: 8 }, (_, index) => ({
    views: 450 + index,
    publishedAt: new Date(now.getTime() - index * 24 * 60 * 60 * 1000).toISOString(),
  }));
  recentVideos.push(
    { views: 10_000, paidBoosted: true, publishedAt: '2026-11-24T00:00:00Z' },
    { views: 1, publishedAt: '2026-01-01T00:00:00Z' },
  );
  const result = getTikTokPerformance(recentVideos, 1_000, now);
  assert.equal(result.eligibleVideoCount, 8);
  assert.equal(result.level, 'Very Strong');
  assert.equal(result.multiplier, 1.2);
  assert.equal(retainTikTokPerformanceLevel(['Standard', 'Strong'], 'Standard'), 'Standard');
  assert.equal(retainTikTokPerformanceLevel(['Strong', 'Strong'], 'Standard'), 'Strong');
});

test('rejects invalid package and commitment selections', () => {
  assert.throws(() => calculateSocialItemPrice({
    platform: 'tiktok',
    audienceCount: 1_000,
    packageCode: 'unknown',
  }), /Invalid TikTok package/);
  assert.throws(() => calculateSocialItemPrice({
    platform: 'youtube',
    audienceCount: 1_000,
    packageCode: 'youtube_video',
    commitmentMonths: 2,
  }), /Commitment/);
});
