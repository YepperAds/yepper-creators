'use strict';

const { query } = require('../../config/db');
const { saveCreatorPackages } = require('../utils/creatorPackages');
const { createOrGetInvite, inviteUrl } = require('../utils/creatorProfileInvites');

const PROVIDERS = new Set(['youtube', 'tiktok', 'instagram']);

function clean(value, maxLength = 255) {
  return String(value || '').trim().slice(0, maxLength);
}

function normalizeUsername(value) {
  return clean(value, 50).toLowerCase().replace(/^@+/, '').replace(/[^a-z0-9_.]/g, '');
}

function validProfileUrl(value) {
  if (!value) return null;
  try {
    const url = new URL(String(value).trim());
    return ['http:', 'https:'].includes(url.protocol) ? url.toString() : null;
  } catch {
    return null;
  }
}

function profilePayload(body) {
  const username = normalizeUsername(body?.username);
  if (!username || username.length < 3 || /^[_\.]/.test(username) || /[_\.]$/.test(username)) {
    throw new TypeError('Use a username with at least 3 letters, numbers, underscores, or periods');
  }
  const name = clean(body?.name || body?.fullName, 255);
  if (!name) throw new TypeError('Profile name is required');
  const bio = clean(body?.bio, 160);
  const whatTheyDo = clean(body?.whatTheyDo || body?.what_they_do, 100);
  const avatar = validProfileUrl(body?.avatar);
  if (body?.avatar && !avatar) throw new TypeError('Avatar must be a valid http or https URL');
  const platforms = {};
  for (const provider of PROVIDERS) {
    const source = body?.platforms?.[provider] || {};
    const usernameValue = clean(source.username, 255).replace(/^@+/, '');
    const profileUrl = validProfileUrl(source.profileUrl);
    if (source.profileUrl && !profileUrl) throw new TypeError(`${provider} profile URL is invalid`);
    const followers = Number(source.followersCount ?? 0);
    if (!Number.isInteger(followers) || followers < 0 || followers > 1_000_000_000) {
      throw new TypeError(`${provider} follower count must be a whole number`);
    }
    platforms[provider] = {
      username: usernameValue,
      profileUrl,
      followers,
      avatar: validProfileUrl(source.avatar),
    };
  }
  return { username, name, bio, whatTheyDo, avatar, platforms };
}

exports.upsertProfile = async (req, res) => {
  const creatorId = String(req.params.userId || '');
  try {
    const profile = profilePayload(req.body);
    const existing = await query(
      `SELECT id, google_id, profile_source FROM creators WHERE id = $1 LIMIT 1`,
      [creatorId],
    );
    if (!existing.rowCount) return res.status(404).json({ success: false, message: 'User not found' });
    const source = existing.rows[0].profile_source === 'manual' || req.body?.manual === true
      ? 'manual'
      : 'account';
    const updated = await query(
      `UPDATE creators SET
         full_name = $2, username = $3, what_they_do = $4,
         public_page_bio = $5, avatar = COALESCE($6, avatar),
         profile_enabled = TRUE, profile_source = $7, updated_at = NOW()
       WHERE id = $1
       RETURNING id`,
      [creatorId, profile.name, profile.username, profile.whatTheyDo || null,
        profile.bio || null, profile.avatar, source],
    );
    if (!updated.rowCount) return res.status(404).json({ success: false, message: 'Profile not found' });

    for (const provider of PROVIDERS) {
      const platform = profile.platforms[provider];
      if (!platform.username && !platform.profileUrl) {
        if (source === 'manual') {
          await query(`DELETE FROM social_connections WHERE creator_id = $1 AND provider = $2`, [creatorId, provider]);
        }
        continue;
      }
      await query(
        `INSERT INTO social_connections
           (creator_id, provider, username, profile_url, followers_count, avatar_url)
         VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (creator_id, provider) DO UPDATE SET
           username = EXCLUDED.username, profile_url = EXCLUDED.profile_url,
           followers_count = EXCLUDED.followers_count,
           avatar_url = COALESCE(EXCLUDED.avatar_url, social_connections.avatar_url)`,
        [creatorId, provider, platform.username || null, platform.profileUrl, platform.followers, platform.avatar],
      );
    }

    if (Array.isArray(req.body?.packages)) {
      await saveCreatorPackages(creatorId, req.body.packages);
    }

    let invite = null;
    if (source === 'manual') {
      const created = await createOrGetInvite(creatorId);
      invite = created.claimedAt ? null : { url: inviteUrl(created.token), claimedAt: null };
    }
    return res.json({
      success: true,
      data: {
        profileEnabled: true,
        profileSource: source,
        invite,
      },
    });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ success: false, message: 'That username is already in use' });
    if (error instanceof TypeError) return res.status(400).json({ success: false, message: error.message });
    console.error('[adminProfile] upsertProfile error:', error);
    return res.status(500).json({ success: false, message: 'Could not save this creator profile' });
  }
};
