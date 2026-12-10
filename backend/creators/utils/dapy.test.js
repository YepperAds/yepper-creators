'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { sanitizeDapy, dapyTotals, generateDapyCode } = require('./dapy');
const { sanitizeTikTokPackagePrices } = require('./tiktokPackagePrices');

test('dapY: Yepper keeps 3% of the agreed total, never adds it on top', () => {
  const deal = sanitizeDapy({ name: 'Kigali launch', items: [{ code: 'brand_visit_video', price: 100_000 }, { code: 'story', price: '20000' }] });
  assert.equal(deal.total, 120_000);
  assert.equal(deal.yepperFee, 3_600);
  assert.equal(deal.creatorAmount, 116_400);
  assert.deepEqual(dapyTotals(50_000), { total: 50_000, feeRate: 0.03, yepperFee: 1_500, creatorAmount: 48_500 });
});

test('dapY validation: needs a name, known packages once each, and digit-only prices', () => {
  assert.ok(sanitizeDapy({ name: '', items: [{ code: 'story', price: 1000 }] }).error);
  assert.ok(sanitizeDapy({ name: 'Deal', items: [] }).error);
  assert.ok(sanitizeDapy({ name: 'Deal', items: [{ code: 'nope', price: 1000 }] }).error);
  assert.ok(sanitizeDapy({ name: 'Deal', items: [{ code: 'story', price: 1000 }, { code: 'story', price: 2000 }] }).error);
  for (const bad of ['1e5', '=100', '-500', '10.5', '', 'abc', 100.5]) {
    assert.ok(sanitizeDapy({ name: 'Deal', items: [{ code: 'story', price: bad }] }).error, `price ${bad}`);
  }
  assert.match(generateDapyCode(), /^[a-z2-9]{8}$/);
});

test('TikTok price updates accept digits only', () => {
  const ok = { brand_visit_video: '30000', creator_location_video: 25000, creator_captured_photo: '15000', story: 5000 };
  assert.deepEqual(sanitizeTikTokPackagePrices(ok).prices, { brand_visit_video: 30_000, creator_location_video: 25_000, creator_captured_photo: 15_000, story: 5_000 });
  for (const bad of ['1e5', '=5000', '5,000']) {
    assert.ok(sanitizeTikTokPackagePrices({ ...ok, story: bad }).error, `story ${bad}`);
  }
});
