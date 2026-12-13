'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { hasEligiblePublicProfileConnection } = require('./publicProfileVisibility');

test('mock channels need an admin-managed profile connection', () => {
  assert.equal(hasEligiblePublicProfileConnection(true, [{ is_admin_profile: false }]), false);
  assert.equal(hasEligiblePublicProfileConnection(true, [{ is_admin_profile: true }]), true);
});

test('connected creator accounts can have a public profile', () => {
  assert.equal(hasEligiblePublicProfileConnection(false, [{ is_admin_profile: false }]), true);
  assert.equal(hasEligiblePublicProfileConnection(false, []), false);
});
