'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULT_CREATOR_PRICING } = require('./creatorPricingConfig');
const { evaluatePerformance } = require('./creatorPerformance');

test('evaluates a platform against its own audience and multiplier settings', () => {
  const config = {
    ...DEFAULT_CREATOR_PRICING,
    performanceMultipliers: {
      ...DEFAULT_CREATOR_PRICING.performanceMultipliers,
      youtube: { ...DEFAULT_CREATOR_PRICING.performanceMultipliers.youtube, Strong: 1.3 },
      tiktok: { ...DEFAULT_CREATOR_PRICING.performanceMultipliers.tiktok, Strong: 1.1 },
    },
  };
  const videos = Array.from({ length: 8 }, (_, index) => ({
    views: 230 + index,
    publishedAt: new Date(Date.now() - index * 60_000).toISOString(),
  }));
  const youtube = evaluatePerformance(videos, 1_000, 'youtube', config);
  const tiktok = evaluatePerformance(videos, 1_000, 'tiktok', config);
  assert.equal(youtube.level, 'Strong');
  assert.equal(youtube.multiplier, 1.3);
  assert.equal(tiktok.multiplier, 1.1);
});

test('uses the standard platform rate until enough recent videos are available', () => {
  const result = evaluatePerformance(
    Array.from({ length: 7 }, (_, index) => ({ views: 1_000, publishedAt: new Date().toISOString() })),
    1_000,
    'youtube',
    DEFAULT_CREATOR_PRICING,
  );
  assert.equal(result.evaluable, false);
  assert.equal(result.level, 'Standard');
  assert.equal(result.multiplier, DEFAULT_CREATOR_PRICING.performanceMultipliers.youtube.Standard);
});

test('accepts provider-scoped database video rows using snake-case timestamps', () => {
  const videos = Array.from({ length: 8 }, (_, index) => ({
    views: 230 + index,
    published_at: new Date(Date.now() - index * 60_000).toISOString(),
  }));
  const result = evaluatePerformance(videos, 1_000, 'youtube', DEFAULT_CREATOR_PRICING);
  assert.equal(result.evaluable, true);
  assert.equal(result.level, 'Strong');
});
