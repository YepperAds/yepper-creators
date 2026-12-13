'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  DEFAULT_CREATOR_PRICING,
  normalizeCreatorPricingConfig,
  isValidCreatorPricingConfig,
} = require('./creatorPricingConfig');

test('default creator pricing config has all required platform tiers and explicit YouTube deliverable placeholder', () => {
  assert.equal(isValidCreatorPricingConfig(DEFAULT_CREATOR_PRICING), true);
  assert.equal(DEFAULT_CREATOR_PRICING.youtube.deliverable_description, 'Deliverable to be defined by Yepper');
  assert.equal(DEFAULT_CREATOR_PRICING.youtube.tiers.find((tier) => tier.name === 'Test').monthlyPrice, 61_830);
});

test('short-form starter rates match the approved price matrix on both platforms', () => {
  const expected = {
    brand_visit_video: [30_000, 40_000, 55_000, 70_000, 90_000, 115_000, 140_000, 165_000, 200_000],
    creator_location_video: [25_000, 40_000, 50_000, 65_000, 85_000, 110_000, 135_000, 160_000, 200_000],
    creator_captured_photo: [15_000, 25_000, 30_000, 35_000, 45_000, 60_000, 70_000, 85_000, 100_000],
    advertiser_image_post: [8_000, 10_000, 15_000, 20_000, 25_000, 35_000, 40_000, 50_000, 60_000],
    story: [5_000, 8_000, 12_000, 15_000, 18_000, 25_000, 30_000, 35_000, 45_000],
  };
  for (const platform of ['tiktok', 'instagram']) {
    for (const [packageCode, prices] of Object.entries(expected)) {
      assert.deepEqual(
        DEFAULT_CREATOR_PRICING[platform].tiers.map((tier) => tier.packagePrices[packageCode]),
        prices,
      );
    }
  }
});

test('creator pricing validation rejects incomplete tiers and invalid share rates', () => {
  assert.equal(isValidCreatorPricingConfig({
    ...DEFAULT_CREATOR_PRICING,
    creatorShare: 1.2,
  }), false);
  assert.equal(isValidCreatorPricingConfig({
    ...DEFAULT_CREATOR_PRICING,
    tiktok: { tiers: [] },
  }), false);
});

test('creator pricing validates independent performance multipliers by platform', () => {
  const config = structuredClone(DEFAULT_CREATOR_PRICING);
  config.performanceMultipliers.youtube.Strong = 1.15;
  assert.equal(isValidCreatorPricingConfig(config), true);
  config.performanceMultipliers.tiktok.Low = 0.1;
  assert.equal(isValidCreatorPricingConfig(config), false);
});

test('older creator pricing versions receive default performance multipliers', () => {
  const { performanceMultipliers, ...legacyConfig } = DEFAULT_CREATOR_PRICING;
  assert.deepEqual(normalizeCreatorPricingConfig(legacyConfig).performanceMultipliers, performanceMultipliers);
});

test('older Instagram pricing versions receive the new Brand Visit default prices', () => {
  const legacyConfig = structuredClone(DEFAULT_CREATOR_PRICING);
  for (const tier of legacyConfig.instagram.tiers) {
    delete tier.packagePrices.brand_visit_video;
  }
  legacyConfig.instagram.tiers[0].packagePrices.creator_location_video = 27_000;

  const normalized = normalizeCreatorPricingConfig(legacyConfig);
  assert.equal(normalized.instagram.tiers[0].packagePrices.brand_visit_video, 30_000);
  assert.equal(normalized.instagram.tiers[0].packagePrices.creator_location_video, 27_000);
});
