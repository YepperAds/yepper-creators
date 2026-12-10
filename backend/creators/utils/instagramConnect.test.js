'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');

test('Instagram OAuth state is signed, creator-bound and tamper-proof', () => {
  const { _internals: { signState, readState } } = require('../controllers/instagramConnectController');
  const state = signState(42, 'app-secret');
  assert.equal(readState(state, 'app-secret'), '42');
  assert.equal(readState(state.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A')), 'app-secret'), null);
  assert.equal(readState(state, 'another-secret'), null);
  assert.equal(readState('garbage', 'app-secret'), null);
  assert.equal(readState('', 'app-secret'), null);
});

test('social tokens are stored encrypted and only decrypt with the right key', () => {
  process.env.SOCIAL_TOKEN_ENCRYPTION_KEY = crypto.randomBytes(32).toString('base64');
  const { encryptToken, decryptToken } = require('./tokenCrypto');
  const stored = encryptToken('EAAG-real-token');
  assert.match(stored, /^enc:v1:/);
  assert.ok(!stored.includes('EAAG-real-token'));
  assert.equal(decryptToken(stored), 'EAAG-real-token');
  assert.equal(decryptToken('EAAG-real-token'), null);
  process.env.SOCIAL_TOKEN_ENCRYPTION_KEY = crypto.randomBytes(32).toString('base64');
  assert.equal(decryptToken(stored), null);
});
