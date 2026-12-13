'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

process.env.JWT_SECRET = 'test-profile-invite-secret';
const { createInviteToken, hashInviteToken, parseInviteToken } = require('./creatorProfileInvites');

test('creator profile invite tokens are signed and tied to a profile', () => {
  const nonce = '123e4567-e89b-42d3-a456-426614174000';
  const token = createInviteToken(42, nonce);
  assert.deepEqual(parseInviteToken(token), { creatorId: '42', nonce });
  const [creatorId, noncePart, signature] = token.split('.');
  const tampered = `${creatorId}.${noncePart}.${signature[0] === 'a' ? 'b' : 'a'}${signature.slice(1)}`;
  assert.equal(parseInviteToken(tampered), null);
  assert.match(hashInviteToken(token), /^[a-f0-9]{64}$/);
});

test('creator profile invite tokens reject malformed values', () => {
  assert.equal(parseInviteToken('42.bad.signature'), null);
  assert.equal(parseInviteToken(`0.${'123e4567-e89b-42d3-a456-426614174000'}.signature`), null);
  assert.equal(parseInviteToken(`42.${'a'.repeat(64)}.signature`), null);
});
