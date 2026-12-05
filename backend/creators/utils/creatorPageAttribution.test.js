'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeCampaignSource } = require('./creatorPageAttribution');

test('normalizes campaign source values for attribution storage', () => {
  assert.equal(normalizeCampaignSource(' spring_launch-1.0 '), 'spring_launch-1.0');
  assert.equal(normalizeCampaignSource(''), 'direct');
  assert.equal(normalizeCampaignSource('creator/share'), 'direct');
  assert.equal(normalizeCampaignSource('a'.repeat(101)), 'direct');
});
