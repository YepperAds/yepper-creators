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

test('legacy Brand Visit Hot Deal items stay quote-only, while Brand Visit is now a creator-priced package', () => {
  assert.equal(isLegacyCustomQuotePackage('brand_visit_video'), true);
  assert.equal(isLegacyCustomQuotePackage('creator_location_video'), false);
  const brandVisit = calculateSocialItemPrice({
    platform: 'tiktok', audienceCount: 1_000, packageCode: 'brand_visit_video',
  });
  // Creator's default price 30,000 + Yepper's 5% fee; the creator earns exactly 30,000.
  assert.equal(brandVisit.monthlyPrice, 31_500);
  assert.equal(brandVisit.creatorEarnings, 30_000);
  assert.equal(brandVisit.yepperRevenue, 1_500);
  assert.equal(brandVisit.creatorPriced, true);
});

test('TikTok creators set their own prices, except the Yepper-priced Advertiser-Provided Image Post', () => {
  const tiktokProfile = { packagePrices: { brand_visit_video: 99_000, creator_location_video: 70_000, creator_captured_photo: 41_000, story: 12_500 } };
  const priced = (packageCode, commitmentMonths = 1) => calculateSocialItemPrice({
    platform: 'tiktok', audienceCount: 12_000, packageCode, commitmentMonths, performanceMultiplier: 1.2, tiktokProfile,
  });
  // Creator prices + 5% Yepper fee (no performance multiplier), commitment discounts on top.
  assert.equal(priced('brand_visit_video').monthlyPrice, 103_950);
  assert.equal(priced('brand_visit_video').creatorEarnings, 99_000);
  assert.equal(priced('creator_location_video', 3).monthlyPrice, 69_825);
  assert.equal(priced('creator_location_video', 3).totalPrice, 209_475);
  assert.equal(priced('story', 6).monthlyPrice, 11_813);
  // Image Post ignores any creator price and uses the tier config (with performance).
  assert.equal(priced('advertiser_image_post').creatorPriced, false);
  assert.equal(priced('advertiser_image_post').monthlyPrice, Math.round(15_000 * 1.2));
});

test('TikTok has no follower minimum: small accounts use the Entry tier defaults', () => {
  for (const audienceCount of [0, 250, 999]) {
    assert.equal(calculateSocialItemPrice({ platform: 'tiktok', audienceCount, packageCode: 'creator_location_video' }).monthlyPrice, 26_250);
    assert.equal(calculateSocialItemPrice({ platform: 'tiktok', audienceCount, packageCode: 'advertiser_image_post' }).monthlyPrice, 8_000);
  }
});

test('missing or invalid saved prices fall back to the follower-tier defaults', () => {
  const tiktokProfile = { packagePrices: { story: 'abc', creator_location_video: -5 } };
  assert.equal(calculateSocialItemPrice({ platform: 'tiktok', audienceCount: 60_000, packageCode: 'story', tiktokProfile }).monthlyPrice, 15_750);
  assert.equal(calculateSocialItemPrice({ platform: 'tiktok', audienceCount: 60_000, packageCode: 'creator_location_video', tiktokProfile }).monthlyPrice, 78_750);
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
  assert.equal(tiktok.monthlyPrice, 24_938);
  assert.equal(tiktok.totalPrice, 74_814);
  assert.equal(tiktok.creatorEarnings, 71_251);
  assert.equal(tiktok.yepperRevenue, 3_563);

  const sixMonthTikTok = calculateSocialItemPrice({
    platform: 'tiktok',
    audienceCount: 1_000,
    packageCode: 'creator_location_video',
    commitmentMonths: 6,
  });
  assert.equal(sixMonthTikTok.monthlyPrice, 23_625);
  assert.equal(sixMonthTikTok.totalPrice, 141_750);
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
  // Creator-priced packages: sheet default + 5% Yepper fee; Image Post: Yepper's price.
  const expectedPrices = {
    creator_location_video: 26_250,
    creator_captured_photo: 15_750,
    advertiser_image_post: 8_000,
    story: 5_250,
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
  assert.equal(combined.platforms.tiktok.total, 4_725);
  assert.equal(combined.crossPlatformDiscount, 5_676);
  assert.equal(combined.total, 51_084);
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
  assert.equal(priced.total, 56_760);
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
