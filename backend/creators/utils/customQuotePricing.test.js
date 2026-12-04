'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateCustomQuoteTotals } = require('./customQuotePricing');

test('adds separate transport once before applying the creator share', () => {
  assert.deepEqual(calculateCustomQuoteTotals({
    creatorAmount: 1_000,
    transportIncluded: false,
    transportAmount: 500,
    creatorShare: 0.7,
  }), {
    creatorTotalReceive: 1_500,
    transportAmount: 500,
    advertiserTotal: 2_143,
    yepperEarnings: 643,
  });
});

test('does not add transport again when it is included in the creator amount', () => {
  assert.deepEqual(calculateCustomQuoteTotals({
    creatorAmount: 1_500,
    transportIncluded: true,
    transportAmount: 0,
    creatorShare: 0.7,
  }), {
    creatorTotalReceive: 1_500,
    transportAmount: 0,
    advertiserTotal: 2_143,
    yepperEarnings: 643,
  });
});

test('rejects invalid quote pricing values', () => {
  assert.throws(() => calculateCustomQuoteTotals({
    creatorAmount: 1_000, transportIncluded: false, transportAmount: 0, creatorShare: 0,
  }), /inputs are invalid/);
});
