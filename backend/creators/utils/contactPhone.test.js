'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeContactPhone } = require('./contactPhone');

test('accepts a valid E.164 phone number', () => {
  assert.equal(normalizeContactPhone('+250788123456'), '+250788123456');
});

test('rejects missing, non-E.164, and invalid phone numbers', () => {
  assert.equal(normalizeContactPhone(''), null);
  assert.equal(normalizeContactPhone('0788123456'), null);
  assert.equal(normalizeContactPhone('+999123456789'), null);
  assert.equal(normalizeContactPhone('+250 788 123 456'), null);
});
