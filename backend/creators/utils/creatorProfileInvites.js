'use strict';

const crypto = require('crypto');
const { query, getClient } = require('../../config/db');

function inviteSecret() {
  const secret = process.env.INVITE_SECRET || process.env.JWT_SECRET;
  if (!secret) throw new Error('INVITE_SECRET or JWT_SECRET must be configured');
  return secret;
}

function tokenHash(token) {
  return crypto.createHmac('sha256', inviteSecret()).update(String(token)).digest('hex');
}

function buildInviteToken(creatorId, nonce) {
  return crypto.createHmac('sha256', inviteSecret())
    .update(`${String(creatorId)}:${String(nonce)}`)
    .digest('base64url');
}

async function createOrGetInvite(creatorId) {
  const existing = await query(
    `SELECT invite_nonce, claimed_at FROM creator_profile_invites WHERE creator_id = $1`,
    [creatorId],
  );
  if (existing.rows[0]) {
    const row = existing.rows[0];
    return {
      claimedAt: row.claimed_at,
      token: row.claimed_at ? null : buildInviteToken(creatorId, row.invite_nonce),
    };
  }
  const nonce = crypto.randomUUID();
  const token = buildInviteToken(creatorId, nonce);
  const inserted = await query(
    `INSERT INTO creator_profile_invites (creator_id, invite_nonce, token_hash)
     VALUES ($1,$2,$3)
     ON CONFLICT (creator_id) DO NOTHING
     RETURNING invite_nonce`,
    [creatorId, nonce, tokenHash(token)],
  );
  if (!inserted.rows[0]) return createOrGetInvite(creatorId);
  return { claimedAt: null, token };
}

function inviteUrl(token) {
  const frontendUrl = (process.env.FRONTEND_URL || process.env.FRONTEND_ORIGIN || 'http://localhost:3000').replace(/\/+$/, '');
  return `${frontendUrl}/creator-onboarding?invite=${encodeURIComponent(token)}`;
}

async function claimInvite({ token, creatorId }) {
  if (!token) return { status: 400, message: 'Invite link is required' };
  const client = await getClient();
  try {
    await client.query('BEGIN');
    const invite = await client.query(
      `SELECT i.creator_id, i.claimed_at, i.claimed_by_creator_id, c.email, c.profile_source
       FROM creator_profile_invites i
       JOIN creators c ON c.id = i.creator_id
       WHERE i.token_hash = $1
       FOR UPDATE`,
      [tokenHash(token)],
    );
    if (!invite.rowCount) {
      await client.query('ROLLBACK');
      return { status: 404, message: 'This invite link is invalid' };
    }
    const row = invite.rows[0];
    const account = await client.query(
      `SELECT id, email FROM creators WHERE id = $1 LIMIT 1`,
      [creatorId],
    );
    if (!account.rowCount || String(account.rows[0].email).toLowerCase() !== String(row.email).toLowerCase()) {
      await client.query('ROLLBACK');
      return { status: 403, message: 'Sign in with the email address this profile was created for' };
    }
    if (row.claimed_at) {
      if (String(row.claimed_by_creator_id) === String(creatorId)) {
        await client.query('COMMIT');
        return { status: 200, creatorId: row.creator_id };
      }
      await client.query('ROLLBACK');
      return { status: 409, message: 'This invite link has already been used' };
    }
    await client.query(
      `UPDATE creator_profile_invites
       SET claimed_at = NOW(), claimed_by_creator_id = $2
       WHERE creator_id = $1 AND claimed_at IS NULL`,
      [row.creator_id, creatorId],
    );
    await client.query(
      `UPDATE creators
       SET profile_enabled = TRUE, profile_source = 'manual',
           profile_claimed_at = NOW(), google_id = COALESCE(google_id, (SELECT google_id FROM creators WHERE id = $2)),
           updated_at = NOW()
       WHERE id = $1`,
      [row.creator_id, creatorId],
    );
    await client.query('COMMIT');
    return { status: 200, creatorId: row.creator_id };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  createOrGetInvite,
  inviteUrl,
  claimInvite,
};
