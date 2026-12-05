'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveCreatorShare } = require('./creatorShare');

test('uses the normal 70 percent creator share by default', () => {
  assert.equal(resolveCreatorShare({
    creatorId: 12, sourceCreatorId: null, creatorShare: 0.70, ownLinkCreatorShare: 0.85,
  }), 0.70);
});

test('uses 85 percent for a booking from the creator own link', () => {
  assert.equal(resolveCreatorShare({
    creatorId: 12, sourceCreatorId: '12', creatorShare: 0.70, ownLinkCreatorShare: 0.85,
  }), 0.85);
});

test('keeps 70 percent for a booking not from the creator own link', () => {
  assert.equal(resolveCreatorShare({
    creatorId: 12, sourceCreatorId: '99', creatorShare: 0.70, ownLinkCreatorShare: 0.85,
  }), 0.70);
});
