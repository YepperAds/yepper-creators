'use strict';

const crypto = require('crypto');
const { query } = require('../../config/db');

function getInviteSecret() {
  const secret = process.env.CREATOR_PROFILE_INVITE_SECRET || process.env.JWT_SECRET;
  if (!secret) throw new Error('Creator profile invite secret is not configured');
  return secret;
}

function signInvite(creatorId, nonce) {
  return crypto
    .createHmac('sha256', getInviteSecret())
    .update(`${creatorId}.${nonce}`)
    .digest('base64url');
}

function createInviteToken(creatorId, nonce) {
  return `${creatorId}.${nonce}.${signInvite(creatorId, nonce)}`;
}

function hashInviteToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function parseInviteToken(token) {
  const parts = String(token || '').split('.');
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (parts.length !== 3 || !/^[1-9]\d*$/.test(parts[0]) || !uuidPattern.test(parts[1])) return null;

  const [creatorId, nonce, signature] = parts;
  const expected = Buffer.from(signInvite(creatorId, nonce));
  const actual = Buffer.from(signature);
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;

  return { creatorId, nonce };
}

function createInviteLink(creatorId, nonce) {
  const frontendUrl = (process.env.FRONTEND_URL || process.env.FRONTEND_ORIGIN || 'http://localhost:3000').replace(/\/+$/, '');
  return `${frontendUrl}/creator/onboarding?invite=${encodeURIComponent(createInviteToken(creatorId, nonce))}`;
}

async function isProfileBookingEnabled(creatorId) {
  const result = await query(
    `SELECT profile_invite_required, profile_invite_accepted_at
     FROM creators WHERE id::text = $1 LIMIT 1`,
    [String(creatorId)],
  );
  const creator = result.rows[0];
  return Boolean(creator && (!creator.profile_invite_required || creator.profile_invite_accepted_at));
}

module.exports = {
  createInviteLink,
  createInviteToken,
  hashInviteToken,
  isProfileBookingEnabled,
  parseInviteToken,
};
