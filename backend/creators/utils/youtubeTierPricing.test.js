'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  COMMITMENT_MONTHS,
  getYoutubeTierPricing,
  getYoutubeChannelPackagePricing,
  getYoutubeChannelCampaignPricing,
} = require('./youtubeTierPricing');

test('YouTube monthly rates and commitment totals match the pricing workbook', () => {
  assert.deepStrictEqual(COMMITMENT_MONTHS, [1, 3, 6]);

  const tiers = [
    { subscribers: 0, tier: 'Test', prices: [61_830, 58_739, 55_647] },
    { subscribers: 999, tier: 'Test', prices: [61_830, 58_739, 55_647] },
    { subscribers: 1_000, tier: 'Nano', prices: [51_510, 48_935, 46_359] },
    { subscribers: 4_999, tier: 'Nano', prices: [51_510, 48_935, 46_359] },
    { subscribers: 5_000, tier: 'Micro', prices: [82_410, 78_290, 74_169] },
    { subscribers: 19_999, tier: 'Micro', prices: [82_410, 78_290, 74_169] },
    { subscribers: 20_000, tier: 'Mid', prices: [154_560, 146_832, 139_104] },
    { subscribers: 49_999, tier: 'Mid', prices: [154_560, 146_832, 139_104] },
    { subscribers: 50_000, tier: 'Macro', prices: [236_970, 225_122, 213_273] },
    { subscribers: 149_999, tier: 'Macro', prices: [236_970, 225_122, 213_273] },
    { subscribers: 150_000, tier: 'Mega', prices: [300_000, 285_000, 270_000] },
    { subscribers: 250_000, tier: 'Major', prices: [400_000, 380_000, 360_000] },
    { subscribers: 500_000, tier: 'Star', prices: [500_000, 475_000, 450_000] },
    { subscribers: 1_000_000, tier: 'Top Star', prices: [650_000, 617_500, 585_000] },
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
