'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  COMMITMENT_MONTHS,
  getYoutubeTierPricing,
  getYoutubeChannelPackagePricing,
  getYoutubeChannelCampaignPricing,
} = require('./youtubeTierPricing');

// Creators set their own YouTube price; until they do it's the workbook tier
// price. Brands see it + Yepper's 5%, then the 3/6-month discount (5%/10%).
const withFee = (tierPrice, discount) => Math.round(Math.round(tierPrice * 1.05) * (1 - discount));
const prices = (tierPrice) => [withFee(tierPrice, 0), withFee(tierPrice, 0.05), withFee(tierPrice, 0.1)];

test('YouTube default prices are the workbook tier rates + 5%, with commitment discounts', () => {
  assert.deepStrictEqual(COMMITMENT_MONTHS, [1, 3, 6]);

  const tiers = [
    { subscribers: 0, tier: 'Test', prices: prices(61_830) },
    { subscribers: 999, tier: 'Test', prices: prices(61_830) },
    { subscribers: 1_000, tier: 'Nano', prices: prices(51_510) },
    { subscribers: 4_999, tier: 'Nano', prices: prices(51_510) },
    { subscribers: 5_000, tier: 'Micro', prices: prices(82_410) },
    { subscribers: 19_999, tier: 'Micro', prices: prices(82_410) },
    { subscribers: 20_000, tier: 'Mid', prices: prices(154_560) },
    { subscribers: 49_999, tier: 'Mid', prices: prices(154_560) },
    { subscribers: 50_000, tier: 'Macro', prices: prices(236_970) },
    { subscribers: 149_999, tier: 'Macro', prices: prices(236_970) },
    { subscribers: 150_000, tier: 'Mega', prices: prices(300_000) },
    { subscribers: 250_000, tier: 'Major', prices: prices(400_000) },
    { subscribers: 500_000, tier: 'Star', prices: prices(500_000) },
    { subscribers: 1_000_000, tier: 'Top Star', prices: prices(650_000) },
  ];

  for (const expected of tiers) {
    const pricing = getYoutubeTierPricing(expected.subscribers);
    assert.equal(pricing.tier, expected.tier);
    assert.deepStrictEqual(pricing.rows, COMMITMENT_MONTHS.map((commitmentMonths, index) => ({
      commitmentMonths,
      monthlyPrice: expected.prices[index],
      totalPrice: expected.prices[index] * commitmentMonths,
    })));

    assert.deepStrictEqual(getYoutubeChannelPackagePricing(expected.subscribers), {
      tier: expected.tier,
      plans: pricing.rows,
    });

    for (const row of pricing.rows) {
      assert.deepStrictEqual(
        getYoutubeChannelCampaignPricing(expected.subscribers, row.commitmentMonths),
        {
          tier: expected.tier,
          commitmentMonths: row.commitmentMonths,
          monthlyPrice: row.monthlyPrice,
          totalCost: row.totalPrice,
        },
      );
    }
  }

  assert.equal(getYoutubeChannelCampaignPricing(1_000, 2), null);
});

test('YouTube uses the creator\'s own monthly price when set, ignoring performance', () => {
  const profile = { monthlyPrice: 120_000 };
  const pricing = getYoutubeTierPricing(1_000, undefined, 1.3, profile);
  assert.deepStrictEqual(pricing.rows.map((row) => row.monthlyPrice), [126_000, 119_700, 113_400]);
  assert.equal(getYoutubeChannelCampaignPricing(1_000, 6, undefined, 1.3, profile).totalCost, 113_400 * 6);
  // Invalid saved prices fall back to the tier default.
  assert.equal(getYoutubeTierPricing(1_000, undefined, 1, { monthlyPrice: 'abc' }).rows[0].monthlyPrice, 54_086);
});
