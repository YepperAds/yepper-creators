// admin/controllers/adminController.js  — PostgreSQL version
const crypto    = require('crypto');
const { query, getClient } = require('../config/db');
const User        = require('../models/User');
const Creator     = require('../creators/models/Creator');
const Website     = require('../AdPromoter/models/CreateWebsiteModel');
const TrafficGrant = require('../models/TrafficGrantModel');
const AdCategory  = require('../AdPromoter/models/CreateCategoryModel');
const ImportAd    = require('../AdOwner/models/WebAdvertiseModel');
const sendEmailNotification = require('./emailService');
const { getCampaignProcessingBudget } = require('../creators/utils/processingBudgetService');
const {
  TIKTOK_PACKAGES,
  INSTAGRAM_PACKAGES,
  calculateSocialItemPrice,
} = require('../creators/utils/socialCampaignPricing');
const {
  defaultTikTokPackagePrices,
  sanitizeTikTokPackagePrices,
} = require('../creators/utils/tiktokPackagePrices');
const { youtubePricingSummary } = require('../creators/utils/youtubeCreatorPrice');
const { getActiveCreatorPricingConfig } = require('../creators/utils/creatorPricingConfig');
const { getCreatorPerformanceMap } = require('../creators/utils/creatorPerformance');
const {
  createInviteLink,
  createInviteToken,
  hashInviteToken,
} = require('../creators/utils/creatorProfileInvites');
const { transferMockCreatorProfile } = require('../creators/utils/mockCreatorProfileTransfer');
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';

// ── helpers ───────────────────────────────────────────────────────────────────

const generateAccessToken = () => crypto.randomBytes(32).toString('hex');

const sendGrantEmail = async (user, grant, website) => {
  const link        = `${FRONTEND_URL}/traffic-grant?token=${grant.access_token}`;
  const websiteName = website ? website.website_name : 'your website';
  try {
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
      <body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f5f5f5;">
        <table width="100%" cellpadding="0" cellspacing="0" style="padding:30px 0;"><tr><td align="center">
          <table width="600" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:12px;box-shadow:0 2px 20px rgba(0,0,0,0.08);overflow:hidden;">
            <tr><td style="background:#000;padding:28px 40px;"><h1 style="color:#fff;margin:0;font-size:22px;font-weight:700;">Yepper</h1></td></tr>
            <tr><td style="padding:40px;">
              <p style="color:#333;font-size:17px;margin:0 0 8px 0;">Hi <strong>${user.name}</strong>,</p>
              <p style="color:#555;font-size:15px;line-height:1.6;margin:0 0 24px 0;">
                Great news! You've been selected to customize your analytics data for
                <strong>${websiteName}</strong>. Use the button below to set your traffic and views numbers.
              </p>
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr><td align="center" style="padding:10px 0 32px 0;">
                  <a href="${link}" style="display:inline-block;background:#000;color:#fff;padding:16px 36px;text-decoration:none;font-weight:600;font-size:15px;border-radius:8px;">
                    Set My Analytics Numbers →
                  </a>
                </td></tr>
              </table>
              <p style="color:#999;font-size:13px;line-height:1.5;margin:0;">
                This link is personal to your account and expires in 7 days.
              </p>
            </td></tr>
            <tr><td style="background:#fafafa;border-top:1px solid #eee;padding:20px 40px;">
              <p style="color:#bbb;font-size:12px;margin:0;text-align:center;">
                © ${new Date().getFullYear()} Yepper · <a href="${FRONTEND_URL}/privacy-policy" style="color:#bbb;">Privacy Policy</a>
              </p>
            </td></tr>
          </table>
        </td></tr></table>
      </body></html>`;

    const result = await sendEmailNotification(user.email, `🎁 You've been granted a special analytics boost for ${websiteName}`, html);
    if (result && result.skipped) {
      console.warn('Email sending skipped (SMTP not configured) for grant email');
      return true; // still return true so flow proceeds
    }
    return true;
  } catch (err) {
    console.error('Failed to send grant email:', err);
    return false;
  }
};

// Normalise a creator row for the frontend (adds _id alias, camelCase fields)
function safeUser(u) {
  if (!u) return null;
  const out = {
    ...u, _id: u.id,
    name: u.full_name || u.username,
    isVerified: true, // creators are Google-authenticated, no separate verification flow
    acceptsPayments: Boolean(u.accepts_payments),
    googleId: u.google_id,
    createdAt: u.created_at,
    updatedAt: u.updated_at,
  };
  delete out.password;
  return out;
}

function publicProfileUrl(username, creatorId) {
  const frontendUrl = (process.env.FRONTEND_URL || process.env.FRONTEND_ORIGIN || 'http://localhost:3000').replace(/\/+$/, '');
  return `${frontendUrl}/creator/${encodeURIComponent(username || String(creatorId))}`;
}

function isValidProfileUrl(value) {
  if (!value) return true;
  try {
    const url = new URL(String(value).trim());
    return ['http:', 'https:'].includes(url.protocol);
  } catch {
    return false;
  }
}

function profilePlatformUrl(provider, username) {
  const handle = String(username || '').trim().replace(/^@+/, '');
  if (!handle) return null;
  if (provider === 'youtube') return `https://www.youtube.com/@${encodeURIComponent(handle)}`;
  if (provider === 'tiktok') return `https://www.tiktok.com/@${encodeURIComponent(handle)}`;
  return `https://www.instagram.com/${encodeURIComponent(handle)}/`;
}

function mapProfilePlatform(row) {
  const profile = row.tiktok_profile && typeof row.tiktok_profile === 'object' ? row.tiktok_profile : {};
  return {
    username: String(row.username || '').replace(/^@+/, ''),
    profileUrl: row.profile_url || '',
    avatarUrl: row.avatar_url || '',
    followers: Number(row.followers_count || 0),
    totalViews: Number(row.total_views || 0),
    packagePrices: profile.packagePrices || null,
    adminPackagePrices: profile.adminPackagePrices || null,
    monthlyPrice: profile.monthlyPrice != null && Number.isInteger(Number(profile.monthlyPrice))
      ? Number(profile.monthlyPrice)
      : null,
  };
}

async function getAdminCreatorProfile(creatorId) {
  const [creatorResult, connectionResult, inviteResult, pricingConfig] = await Promise.all([
    query(
      `SELECT id, username, full_name, avatar, public_page_bio, what_they_do, public_page_settings,
              public_profile_enabled, is_mock,
              profile_invite_required, profile_invite_accepted_at
       FROM creators WHERE id = $1 LIMIT 1`,
      [creatorId],
    ),
    query(
      `SELECT provider, username, profile_url, followers_count, avatar_url, total_views,
              access_token, tiktok_profile, is_admin_profile
       FROM social_connections WHERE creator_id = $1
         AND provider IN ('tiktok', 'youtube', 'instagram')`,
      [creatorId],
    ),
    query(`SELECT i.invite_nonce, i.token_hash, i.claimed_at, i.claimed_by_creator_id,
                  claimed.full_name AS claimed_profile_name,
                  claimed.username AS claimed_profile_username,
                  claimed.public_profile_enabled AS claimed_profile_enabled
           FROM creator_profile_invites i
           LEFT JOIN creators claimed ON claimed.id = i.claimed_by_creator_id
           WHERE i.creator_id = $1 LIMIT 1`, [creatorId]),
    getActiveCreatorPricingConfig(),
  ]);
  const creator = creatorResult.rows[0];
  if (!creator) return null;
  const settings = typeof creator.public_page_settings === 'string'
    ? JSON.parse(creator.public_page_settings)
    : creator.public_page_settings || {};

  const platforms = Object.fromEntries(connectionResult.rows.map((row) => [row.provider, {
    ...mapProfilePlatform(row),
    avatar: row.avatar_url || '',
    adminManaged: Boolean(row.is_admin_profile),
    oauthConnected: Boolean(row.access_token),
  }]));
  const youtube = platforms.youtube;
  if (youtube) {
    const connection = connectionResult.rows.find((row) => row.provider === 'youtube');
    youtube.monthlyPrice = youtubePricingSummary(
      connection?.tiktok_profile,
      connection?.followers_count,
      pricingConfig,
    ).monthlyPrice;
  }
  const invite = inviteResult.rows[0];
  const hasProfile = Boolean(creator.public_profile_enabled);
  const profileTransferred = !hasProfile && Boolean(
    creator.is_mock
    && invite?.claimed_at
    && invite.claimed_by_creator_id
    && String(invite.claimed_by_creator_id) !== String(creator.id)
    && invite.claimed_profile_enabled,
  );
  return {
    id: String(creator.id),
    name: creator.full_name || '',
    avatarUrl: creator.avatar || '',
    username: creator.username || '',
    bio: creator.public_page_bio || creator.what_they_do || '',
    whatTheyDo: creator.what_they_do || '',
    city: settings.city || '',
    categories: Array.isArray(settings.categories) ? settings.categories : [],
    hasProfile,
    profileUrl: hasProfile
      ? publicProfileUrl(creator.username, creator.id)
      : profileTransferred
        ? publicProfileUrl(invite.claimed_profile_username, invite.claimed_by_creator_id)
        : null,
    profileTransferred,
    profileTransferredTo: profileTransferred
      ? invite.claimed_profile_name || invite.claimed_profile_username || 'another account'
      : null,
    inviteRequired: Boolean(creator.profile_invite_required),
    inviteAcceptedAt: creator.profile_invite_accepted_at || null,
    inviteUrl: creator.profile_invite_required && invite && !invite.claimed_at
      ? createInviteLink(creator.id, invite.invite_nonce)
      : null,
    inviteUsedAt: invite?.claimed_at || null,
    platforms,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/admin/users
// creators.id        → SERIAL integer
// websites.owner_id  → TEXT (stored as the creator id string)
// ─────────────────────────────────────────────────────────────────────────────
exports.getUsers = async (req, res) => {
  try {
    const { search = '', page = 1, limit = 20 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    const lim    = parseInt(limit);

    // Build optional WHERE
    const params = [];
    let where    = '';
    if (search) {
      params.push(`%${search}%`);
      where = `WHERE full_name ILIKE $1 OR email ILIKE $1 OR username ILIKE $1`;
    }

    const countRes = await query(`SELECT COUNT(*) FROM creators ${where}`, params);
    const total    = parseInt(countRes.rows[0].count, 10);

    // Paginated creators (real signed-up users — production auth writes here, not `users`)
    const usersRes = await query(
      `SELECT id, full_name, username, email, avatar, google_id, created_at, updated_at,
              is_mock, public_profile_enabled,
              accepts_payments,
              profile_invite_required, profile_invite_accepted_at
       FROM creators ${where}
       ORDER BY created_at DESC
       OFFSET $${params.length + 1} LIMIT $${params.length + 2}`,
      [...params, offset, lim]
    );
    const users = usersRes.rows;

    if (users.length === 0) {
      return res.json({ success: true, users: [], total, page: parseInt(page), limit: lim });
    }

    // websites.owner_id is TEXT, holding the creator's id
    const textIds = users.map(u => String(u.id));

    const [wcRes, socialRes, inviteRes, requestsRes] = await Promise.all([
      query(
      `SELECT owner_id, COUNT(*) AS cnt
       FROM websites
       WHERE owner_id = ANY($1::text[])
       GROUP BY owner_id`,
      [textIds]
      ),
      query(
        `SELECT creator_id, provider, is_admin_profile FROM social_connections
         WHERE creator_id = ANY($1::int[])
           AND provider IN ('youtube', 'tiktok', 'instagram')`,
        [users.map((user) => user.id)],
      ),
      query(
        `SELECT i.creator_id, i.invite_nonce, i.token_hash, i.claimed_at, i.claimed_by_creator_id,
                claimed.full_name AS claimed_profile_name,
                claimed.username AS claimed_profile_username,
                claimed.public_profile_enabled AS claimed_profile_enabled
         FROM creator_profile_invites i
         LEFT JOIN creators claimed ON claimed.id = i.claimed_by_creator_id
         WHERE i.creator_id = ANY($1::int[])`,
        [users.map((user) => user.id)],
      ),
      query(
        `SELECT creator_id, COUNT(*) AS cnt
         FROM creator_custom_quotes
         WHERE creator_id = ANY($1::int[]) AND status = 'requested'
         GROUP BY creator_id`,
        [users.map((user) => user.id)],
      ),
    ]);
    const countMap = {};
    for (const r of wcRes.rows) countMap[r.owner_id] = parseInt(r.cnt, 10);
    const requestCountMap = {};
    for (const r of requestsRes.rows) requestCountMap[String(r.creator_id)] = parseInt(r.cnt, 10);
    const connectionsByCreator = new Map();
    for (const row of socialRes.rows) {
      if (!connectionsByCreator.has(String(row.creator_id))) connectionsByCreator.set(String(row.creator_id), []);
      connectionsByCreator.get(String(row.creator_id)).push(row.provider);
    }
    const invitesByCreator = new Map(inviteRes.rows.map((row) => [String(row.creator_id), row]));

    // NOTE: traffic_grants.user_id is a FK into the legacy `users` table, so it
    // can't be matched against creators.id here. Grant status is unavailable
    // for creators until that table is migrated.
    const enriched = users.map((u) => {
      const invite = invitesByCreator.get(String(u.id));
      const profileExists = Boolean(u.public_profile_enabled);
      const profileTransferred = !profileExists && Boolean(
        u.is_mock
        && invite?.claimed_at
        && invite.claimed_by_creator_id
        && String(invite.claimed_by_creator_id) !== String(u.id)
        && invite.claimed_profile_enabled,
      );
      return {
        ...safeUser(u),
        websiteCount: countMap[String(u.id)] || 0,
        pendingRequestCount: requestCountMap[String(u.id)] || 0,
        grantStatus: null,
        profileExists,
        profileUrl: profileExists
          ? publicProfileUrl(u.username, u.id)
          : profileTransferred
            ? publicProfileUrl(invite.claimed_profile_username, invite.claimed_by_creator_id)
            : null,
        profileTransferred,
        profileTransferredTo: profileTransferred
          ? invite.claimed_profile_name || invite.claimed_profile_username || 'another account'
          : null,
        profilePlatforms: connectionsByCreator.get(String(u.id)) || [],
        profileInviteRequired: Boolean(u.profile_invite_required),
        profileInviteAcceptedAt: u.profile_invite_accepted_at || null,
        profileInviteUrl: u.profile_invite_required && invite
          ? createInviteLink(u.id, invite.invite_nonce)
          : null,
        profileInviteUsedAt: invite?.claimed_at || null,
      };
    });

    res.json({ success: true, users: enriched, total, page: parseInt(page), limit: lim });
  } catch (err) {
    console.error('getUsers error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getMockLinkTargets = async (req, res) => {
  const search = String(req.query?.search || '').trim();
  if (search.length < 2) {
    return res.json({ success: true, data: [] });
  }
  try {
    const result = await query(
      `SELECT id, full_name, username, email, avatar
       FROM creators
       WHERE is_mock = FALSE
         AND (full_name ILIKE $1 OR username ILIKE $1 OR email ILIKE $1)
       ORDER BY full_name NULLS LAST, email
       LIMIT 20`,
      [`%${search}%`],
    );
    return res.json({
      success: true,
      data: result.rows.map((row) => ({
        id: String(row.id),
        name: row.full_name || row.username || row.email || `User ${row.id}`,
        username: row.username || '',
        email: row.email || '',
        avatarUrl: row.avatar || '',
      })),
    });
  } catch (error) {
    console.error('getMockLinkTargets error:', error);
    return res.status(500).json({ success: false, message: 'Could not search eligible user accounts' });
  }
};

exports.linkMockAccountToUser = async (req, res) => {
  const mockCreatorId = Number(req.params.creatorId);
  const targetCreatorId = Number(req.body?.targetCreatorId);
  if (!Number.isSafeInteger(mockCreatorId) || mockCreatorId <= 0
    || !Number.isSafeInteger(targetCreatorId) || targetCreatorId <= 0) {
    return res.status(400).json({ success: false, message: 'Select a valid mock creator and user account' });
  }
  if (mockCreatorId === targetCreatorId) {
    return res.status(400).json({ success: false, message: 'A mock creator cannot be linked to itself' });
  }

  const client = await getClient();
  try {
    await client.query('BEGIN');
    const mockResult = await client.query(
      `SELECT id, full_name, username, avatar, public_page_bio, what_they_do,
              public_page_settings, is_mock, public_profile_enabled
       FROM creators WHERE id = $1 FOR UPDATE`,
      [mockCreatorId],
    );
    const mockCreator = mockResult.rows[0];
    if (!mockCreator || !mockCreator.is_mock) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Mock creator account not found' });
    }

    const targetResult = await client.query(
      `SELECT id, is_mock, full_name FROM creators WHERE id = $1 FOR UPDATE`,
      [targetCreatorId],
    );
    if (!targetResult.rowCount || targetResult.rows[0].is_mock) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Select an existing signed-up user account' });
    }

    const inviteResult = await client.query(
      `SELECT claimed_by_creator_id, claimed_at
       FROM creator_profile_invites WHERE creator_id = $1 FOR UPDATE`,
      [mockCreatorId],
    );
    const invite = inviteResult.rows[0];
    if (invite?.claimed_at) {
      await client.query('ROLLBACK');
      if (String(invite.claimed_by_creator_id) === String(targetCreatorId)) {
        return res.json({ success: true, alreadyLinked: true, targetCreatorId: String(targetCreatorId) });
      }
      return res.status(409).json({ success: false, message: 'This mock creator has already been linked to another account' });
    }

    await transferMockCreatorProfile(client, mockCreator, targetCreatorId);
    if (invite) {
      await client.query(
        `UPDATE creator_profile_invites
         SET claimed_by_creator_id = $2, claimed_at = NOW()
         WHERE creator_id = $1 AND claimed_at IS NULL`,
        [mockCreatorId, targetCreatorId],
      );
    } else {
      const nonce = crypto.randomUUID();
      const token = createInviteToken(mockCreatorId, nonce);
      await client.query(
        `INSERT INTO creator_profile_invites
           (creator_id, invite_nonce, token_hash, claimed_by_creator_id, claimed_at)
         VALUES ($1,$2,$3,$4,NOW())`,
        [mockCreatorId, nonce, hashInviteToken(token), targetCreatorId],
      );
    }
    await client.query('COMMIT');
    return res.json({
      success: true,
      alreadyLinked: false,
      targetCreatorId: String(targetCreatorId),
      targetName: targetResult.rows[0].full_name || '',
    });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    if (error.code === '23505') {
      return res.status(409).json({ success: false, message: 'A profile name or social account is already in use' });
    }
    console.error('linkMockAccountToUser error:', error);
    return res.status(500).json({ success: false, message: 'Could not link this mock creator to the user account' });
  } finally {
    client.release();
  }
};

exports.createMockCreator = async (req, res) => {
  const name = String(req.body?.name || '').trim();
  const avatar = String(req.body?.avatarUrl || '').trim();
  const whatTheyDo = String(req.body?.whatTheyDo || '').trim();
  const platforms = req.body?.platforms;
  const providers = ['youtube', 'tiktok', 'instagram'];

  const parseCount = (value, label, max = Number.MAX_SAFE_INTEGER) => {
    if (value === '' || value === null || value === undefined) {
      throw Object.assign(new Error(`${label} is required`), { status: 400 });
    }
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > max) {
      throw Object.assign(new Error(`${label} must be a non-negative whole number`), { status: 400 });
    }
    return parsed;
  };
  const parseUrl = (value, label, allowedHosts = null) => {
    if (!value) return null;
    try {
      const url = new URL(String(value).trim());
      if (!['http:', 'https:'].includes(url.protocol)
        || (allowedHosts && !allowedHosts.includes(url.hostname.toLowerCase()))) throw new Error();
      return url.toString();
    } catch {
      throw Object.assign(new Error(`${label} must be a valid ${allowedHosts ? 'platform' : 'HTTP(S)'} URL`), { status: 400 });
    }
  };
  const parseImage = (value, label) => {
    const url = parseUrl(value, label);
    if (!url) throw Object.assign(new Error(`${label} is required`), { status: 400 });
    return url;
  };
  const parsePackagePrices = (provider, input) => {
    const packages = provider === 'tiktok' ? TIKTOK_PACKAGES : INSTAGRAM_PACKAGES;
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw Object.assign(new Error(`Enter every ${provider} package price`), { status: 400 });
    }
    return Object.fromEntries(packages.map(({ code }) => {
      const price = Number(input[code]);
      if (!Number.isSafeInteger(price) || price < 500 || price > 50_000_000) {
        throw Object.assign(new Error(`${provider} ${code.replaceAll('_', ' ')} price must be between RWF 500 and RWF 50,000,000`), { status: 400 });
      }
      return [code, price];
    }));
  };

  if (!name || name.length > 255 || whatTheyDo.length > 100) {
    return res.status(400).json({ success: false, message: 'Enter a display name (255 characters max) and a short creator description (100 characters max)' });
  }
  if (!platforms || typeof platforms !== 'object' || Array.isArray(platforms)) {
    return res.status(400).json({ success: false, message: 'Select at least one social platform' });
  }

  let creatorAvatar;
  const normalized = {};
  try {
    creatorAvatar = parseImage(avatar, 'Creator profile image URL');
    for (const provider of providers) {
      const input = platforms[provider];
      if (!input?.enabled) continue;

      const platformAvatar = parseImage(input.avatarUrl, `${provider} profile image URL`);
      const username = String(provider === 'youtube' ? input.channelName : input.username || '')
        .trim()
        .replace(/^@+/, '');
      if (!username || username.length > 255) {
        throw Object.assign(new Error(`Enter a ${provider} ${provider === 'youtube' ? 'channel name' : 'username'}`), { status: 400 });
      }
      if (provider !== 'youtube' && !/^[a-zA-Z0-9._]+$/.test(username)) {
        throw Object.assign(new Error(`Enter a valid ${provider} username`), { status: 400 });
      }
      const followers = parseCount(provider === 'youtube' ? input.subscribers : input.followers,
        provider === 'youtube' ? 'YouTube subscribers' : `${provider} followers`, 2_147_483_647);
      const totalViews = provider === 'youtube' || (input.totalViews !== '' && input.totalViews != null)
        ? parseCount(input.totalViews, `${provider} total views`)
        : 0;
      const profileUrl = parseUrl(input.profileUrl, `${provider} profile URL`, provider === 'youtube'
        ? ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'www.youtu.be']
        : provider === 'tiktok'
          ? ['tiktok.com', 'www.tiktok.com', 'm.tiktok.com']
          : ['instagram.com', 'www.instagram.com']);
      const videoUrl = parseUrl(input.featuredContentUrl, `${provider} featured content URL`, provider === 'youtube'
        ? ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'www.youtu.be']
        : provider === 'tiktok'
          ? ['tiktok.com', 'www.tiktok.com', 'm.tiktok.com']
          : ['instagram.com', 'www.instagram.com']);
      const thumbnailUrl = parseUrl(input.featuredThumbnailUrl, `${provider} content thumbnail URL`);

      normalized[provider] = {
        username,
        followers,
        totalViews,
        profileUrl: profileUrl || (provider === 'tiktok'
          ? `https://www.tiktok.com/@${encodeURIComponent(username)}`
          : provider === 'instagram'
            ? `https://www.instagram.com/${encodeURIComponent(username)}/`
            : null),
        avatarUrl: platformAvatar,
        videoUrl,
        thumbnailUrl,
        packagePrices: provider === 'youtube' ? null : parsePackagePrices(provider, input.packagePrices),
      };
    }
  } catch (error) {
    return res.status(error.status || 400).json({ success: false, message: error.message });
  }

  if (Object.keys(normalized).length === 0) {
    return res.status(400).json({ success: false, message: 'Select at least one social platform' });
  }

  const mockId = crypto.randomUUID();
  const usernameSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30) || 'creator';
  const creatorUsername = `mock_${usernameSlug}_${mockId.slice(0, 8)}`;
  let client;
  try {
    client = await getClient();
    await client.query('BEGIN');
    const inserted = await client.query(
      `INSERT INTO creators
         (google_id, email, full_name, avatar, username, what_they_do, public_page_bio,
          is_mock, accepts_payments, public_profile_enabled)
       VALUES ($1,$2,$3,$4,$5,$6,$6,TRUE,FALSE,TRUE)
       RETURNING id`,
      [
        `manual-creator:${mockId}`,
        `manual-creator-${mockId}@mock.yepper.invalid`,
        name,
        creatorAvatar,
        creatorUsername,
        whatTheyDo || null,
      ],
    );
    const creatorId = inserted.rows[0].id;

    for (const [provider, platform] of Object.entries(normalized)) {
      const profile = provider === 'youtube'
        ? {}
        : provider === 'tiktok'
          ? {
            postsPerWeek: 1,
            sponsoredPostsPerMonth: 1,
            enabledPackages: TIKTOK_PACKAGES.map((item) => item.code),
            packagePrices: Object.fromEntries(Object.entries(platform.packagePrices)
              .filter(([code]) => code !== 'advertiser_image_post')),
            adminPackagePrices: {
              advertiser_image_post: platform.packagePrices.advertiser_image_post,
            },
          }
          : { adminPackagePrices: platform.packagePrices };
      await client.query(
        `INSERT INTO social_connections
           (creator_id, provider, username, followers_count, profile_url, avatar_url,
            total_views, total_posts, tiktok_profile, is_admin_profile)
         VALUES ($1,$2,$3,$4,$5,$6,$7,0,$8::jsonb,TRUE)`,
        [
          creatorId,
          provider,
          platform.username,
          platform.followers,
          platform.profileUrl,
          platform.avatarUrl,
          platform.totalViews,
          JSON.stringify(profile),
        ],
      );
      if (platform.videoUrl) {
        await client.query(
          `INSERT INTO social_video_stats
             (creator_id, provider, title, thumbnail_url, video_url, fetched_at)
           VALUES ($1,$2,$3,$4,$5,NOW())`,
          [
            creatorId,
            provider,
            `Featured ${provider} content`,
            platform.thumbnailUrl,
            platform.videoUrl,
          ],
        );
      }
    }
    await client.query('COMMIT');
    return res.status(201).json({ success: true, creatorId });
  } catch (error) {
    await client?.query('ROLLBACK').catch(() => {});
    if (error.code === '23505') {
      return res.status(409).json({ success: false, message: 'A mock creator with these account details already exists' });
    }
    console.error('createMockCreator error:', error);
    return res.status(500).json({ success: false, message: 'Could not create mock creator' });
  } finally {
    client?.release();
  }
};

exports.getUserCreatorProfile = async (req, res) => {
  const creatorId = Number(req.params.userId);
  if (!Number.isSafeInteger(creatorId) || creatorId <= 0) {
    return res.status(400).json({ success: false, message: 'Invalid user ID' });
  }
  try {
    const profile = await getAdminCreatorProfile(creatorId);
    if (!profile) return res.status(404).json({ success: false, message: 'User not found' });
    return res.json({ success: true, profile });
  } catch (error) {
    console.error('getUserCreatorProfile error:', error);
    return res.status(500).json({ success: false, message: 'Could not load creator profile' });
  }
};

exports.saveUserCreatorProfile = async (req, res) => {
  const creatorId = Number(req.params.userId);
  if (!Number.isSafeInteger(creatorId) || creatorId <= 0) {
    return res.status(400).json({ success: false, message: 'Invalid user ID' });
  }

  const name = String(req.body?.name || '').trim();
  const username = String(req.body?.username || '').trim().replace(/^@+/, '');
  const bio = String(req.body?.bio || '').trim();
  const whatTheyDo = String(req.body?.whatTheyDo || '').trim();
  const creatorAvatar = String(req.body?.avatarUrl || '').trim();
  const city = String(req.body?.city || '').trim();
  if (req.body?.categories !== undefined && !Array.isArray(req.body.categories)) {
    return res.status(400).json({ success: false, message: 'Categories must be a list' });
  }
  const categories = Array.isArray(req.body?.categories)
    ? [...new Set(req.body.categories.map((category) => String(category).trim()).filter(Boolean))]
    : [];
  const platforms = req.body?.platforms;
  if (!name || name.length > 255 || !username || username.length > 50
    || !/^[A-Za-z0-9._-]+$/.test(username) || bio.length > 160 || whatTheyDo.length > 100
    || !isValidProfileUrl(creatorAvatar) || !creatorAvatar
    || city.length > 100 || categories.length > 10 || categories.some((category) => category.length > 40)
    || !platforms || typeof platforms !== 'object' || Array.isArray(platforms)) {
    return res.status(400).json({ success: false, message: 'Check the name, profile URL, bio, and platform details' });
  }

  const normalizedPlatforms = {};
  for (const provider of ['tiktok', 'youtube', 'instagram']) {
    const input = platforms[provider] || {};
    const handle = String(input.username || '').trim().replace(/^@+/, '');
    const profileUrl = String(input.profileUrl || '').trim();
    const avatarUrl = String(input.avatarUrl || '').trim();
    const followers = input.followers === '' || input.followers == null ? 0 : Number(input.followers);
    const totalViews = input.totalViews === '' || input.totalViews == null ? 0 : Number(input.totalViews);
    if (handle.length > 255 || profileUrl.length > 2048 || !isValidProfileUrl(profileUrl)
      || (handle && (!avatarUrl || avatarUrl.length > 2048 || !isValidProfileUrl(avatarUrl)))
      || !Number.isSafeInteger(followers) || followers < 0 || followers > 2_000_000_000) {
      return res.status(400).json({ success: false, message: `Check the ${provider} account details` });
    }
    if (!Number.isSafeInteger(totalViews) || totalViews < 0) {
      return res.status(400).json({ success: false, message: `Check the ${provider} total views` });
    }
    if (handle) {
      normalizedPlatforms[provider] = {
        username: handle,
        profileUrl: profileUrl || profilePlatformUrl(provider, handle),
        avatarUrl,
        followers,
        totalViews,
        input,
      };
    }
  }

  let tiktokPackagePrices = null;
  if (normalizedPlatforms.tiktok) {
    const rawPrices = platforms.tiktok.packagePrices;
    const pricesInput = rawPrices && typeof rawPrices === 'object'
      ? rawPrices
      : defaultTikTokPackagePrices(normalizedPlatforms.tiktok.followers);
    const validated = sanitizeTikTokPackagePrices(pricesInput);
    if (validated.error) return res.status(400).json({ success: false, message: validated.error });
    tiktokPackagePrices = validated.prices;
  }
  let instagramPackagePrices = null;
  if (normalizedPlatforms.instagram) {
    const rawPrices = platforms.instagram.packagePrices;
    const hasAnyPrice = rawPrices && typeof rawPrices === 'object'
      && INSTAGRAM_PACKAGES.some((item) => String(rawPrices[item.code] ?? '').trim());
    const hasAllPrices = rawPrices && typeof rawPrices === 'object'
      && INSTAGRAM_PACKAGES.every((item) => String(rawPrices[item.code] ?? '').trim());
    if (hasAnyPrice && !hasAllPrices) {
      return res.status(400).json({ success: false, message: 'Enter all Instagram package prices, or leave them all blank to use the default prices.' });
    }
    if (hasAllPrices) {
      instagramPackagePrices = {};
      for (const { code } of INSTAGRAM_PACKAGES) {
        const price = Number(rawPrices[code]);
        if (!Number.isSafeInteger(price) || price < 500 || price > 50_000_000) {
          return res.status(400).json({ success: false, message: 'Instagram package prices must be between RWF 500 and RWF 50,000,000' });
        }
        instagramPackagePrices[code] = price;
      }
    }
  }
  if (normalizedPlatforms.youtube && platforms.youtube.monthlyPrice !== undefined
    && platforms.youtube.monthlyPrice !== null && platforms.youtube.monthlyPrice !== '') {
    const price = Number(platforms.youtube.monthlyPrice);
    if (!Number.isSafeInteger(price) || price < 500 || price > 50_000_000) {
      return res.status(400).json({ success: false, message: 'YouTube price must be between RWF 500 and RWF 50,000,000' });
    }
  }

  let client;
  let inviteCreated = false;
  try {
    client = await getClient();
    await client.query('BEGIN');
    const creatorResult = await client.query(
      `SELECT id, profile_invite_accepted_at
       FROM creators WHERE id = $1 FOR UPDATE`,
      [creatorId],
    );
    if (!creatorResult.rowCount) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    const usernameConflict = await client.query(
      `SELECT id FROM creators WHERE LOWER(username) = LOWER($1) AND id <> $2 LIMIT 1`,
      [username, creatorId],
    );
    if (usernameConflict.rowCount) {
      await client.query('ROLLBACK');
      return res.status(409).json({ success: false, message: 'That public profile name is already in use' });
    }
    if (!normalizedPlatforms.tiktok && !normalizedPlatforms.youtube && !normalizedPlatforms.instagram) {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: 'Add at least one supported social profile' });
    }

    await client.query(
      `UPDATE creators SET
         full_name = $2, username = $3, avatar = $4, public_page_bio = $5, what_they_do = $6,
         public_page_settings = COALESCE(public_page_settings, '{}'::jsonb) ||
           jsonb_build_object('city', $7::text, 'categories', $8::jsonb),
         public_profile_enabled = TRUE,
         profile_invite_required = TRUE,
         updated_at = NOW()
       WHERE id = $1`,
      [creatorId, name, username, creatorAvatar, bio || null, whatTheyDo || null, city, JSON.stringify(categories)],
    );

    for (const [provider, platform] of Object.entries(normalizedPlatforms)) {
      const currentConnectionResult = await client.query(
        `SELECT tiktok_profile FROM social_connections
         WHERE creator_id = $1 AND provider = $2 FOR UPDATE`,
        [creatorId, provider],
      );
      const existingProfile = currentConnectionResult.rows[0]?.tiktok_profile || {};
      let profilePatch = {};
      if (provider === 'tiktok') {
        profilePatch = {
          packagePrices: tiktokPackagePrices,
          ...(currentConnectionResult.rowCount ? {} : {
            enabledPackages: TIKTOK_PACKAGES.map((item) => item.code),
            postsPerWeek: 1,
            sponsoredPostsPerMonth: 1,
          }),
        };
      } else if (provider === 'youtube' && platforms.youtube.monthlyPrice !== undefined
        && platforms.youtube.monthlyPrice !== null && platforms.youtube.monthlyPrice !== '') {
        profilePatch.monthlyPrice = Number(platforms.youtube.monthlyPrice);
      } else if (provider === 'instagram' && instagramPackagePrices) {
        profilePatch.adminPackagePrices = instagramPackagePrices;
      }
      const profile = { ...existingProfile, ...profilePatch };

      await client.query(
        `INSERT INTO social_connections
           (creator_id, provider, username, followers_count, profile_url, avatar_url,
            access_token, refresh_token, total_views, total_posts, tiktok_profile, is_admin_profile)
         VALUES ($1,$2,$3,$4,$5,$6,NULL,NULL,$7,0,$8::jsonb,TRUE)
         ON CONFLICT (creator_id, provider) DO UPDATE SET
           username = CASE WHEN social_connections.access_token IS NULL THEN EXCLUDED.username ELSE social_connections.username END,
           followers_count = CASE WHEN social_connections.access_token IS NULL THEN EXCLUDED.followers_count ELSE social_connections.followers_count END,
           profile_url = CASE WHEN social_connections.access_token IS NULL THEN EXCLUDED.profile_url ELSE social_connections.profile_url END,
           avatar_url = CASE WHEN social_connections.access_token IS NULL THEN EXCLUDED.avatar_url ELSE social_connections.avatar_url END,
           total_views = CASE WHEN social_connections.access_token IS NULL THEN EXCLUDED.total_views ELSE social_connections.total_views END,
           tiktok_profile = EXCLUDED.tiktok_profile,
           is_admin_profile = CASE WHEN social_connections.access_token IS NULL THEN TRUE ELSE social_connections.is_admin_profile END`,
        [creatorId, provider, platform.username, platform.followers, platform.profileUrl, platform.avatarUrl, platform.totalViews, JSON.stringify(profile)],
      );
    }

    for (const provider of ['tiktok', 'youtube', 'instagram']) {
      if (!normalizedPlatforms[provider]) {
        await client.query(
          `DELETE FROM social_connections
           WHERE creator_id = $1 AND provider = $2 AND is_admin_profile = TRUE`,
          [creatorId, provider],
        );
      }
    }

    if (!creatorResult.rows[0].profile_invite_accepted_at) {
      const inviteResult = await client.query(
        `SELECT creator_id FROM creator_profile_invites WHERE creator_id = $1`,
        [creatorId],
      );
      if (!inviteResult.rowCount) {
        const nonce = crypto.randomUUID();
        const token = createInviteToken(creatorId, nonce);
        await client.query(
          `INSERT INTO creator_profile_invites (creator_id, invite_nonce, token_hash)
           VALUES ($1,$2,$3)`,
          [creatorId, nonce, hashInviteToken(token)],
        );
        inviteCreated = true;
      }
    }

    await client.query('COMMIT');
  } catch (error) {
    await client?.query('ROLLBACK').catch(() => {});
    if (error.code === '23505') {
      return res.status(409).json({ success: false, message: 'That profile or social account is already in use' });
    }
    console.error('saveUserCreatorProfile error:', error);
    return res.status(500).json({ success: false, message: 'Could not save creator profile' });
  } finally {
    client?.release();
  }

  try {
    const profile = await getAdminCreatorProfile(creatorId);
    return res.json({ success: true, profile, inviteCreated });
  } catch (error) {
    console.error('saveUserCreatorProfile response error:', error);
    return res.status(500).json({ success: false, message: 'Profile was saved but could not be reloaded' });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/admin/youtubers
// Creators who have a connected YouTube channel (social_connections.provider
// = 'youtube'). Mirrors getUsers, but joins on the channel connection instead
// of websites.
// ─────────────────────────────────────────────────────────────────────────────
exports.getYoutubers = async (req, res) => {
  try {
    const { search = '', page = 1, limit = 20 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    const lim    = parseInt(limit);

    const params = [];
    let where    = '';
    if (search) {
      params.push(`%${search}%`);
      where = `WHERE c.full_name ILIKE $1 OR c.email ILIKE $1 OR c.username ILIKE $1 OR sc.username ILIKE $1`;
    }

    const countRes = await query(
      `SELECT COUNT(*) FROM creators c
       JOIN social_connections sc ON sc.creator_id = c.id AND sc.provider = 'youtube'
       ${where}`,
      params
    );
    const total = parseInt(countRes.rows[0].count, 10);

    const ytRes = await query(
      `SELECT c.id, c.full_name, c.username, c.email, c.avatar, c.google_id, c.created_at, c.updated_at,
              c.video_verification_status, c.is_mock, c.accepts_payments,
              sc.username AS channel_name, sc.profile_url AS channel_url,
              sc.avatar_url AS channel_avatar, sc.followers_count AS subscribers,
              sc.total_views, sc.total_posts, sc.connected_at, sc.tiktok_profile
       FROM creators c
       JOIN social_connections sc ON sc.creator_id = c.id AND sc.provider = 'youtube'
       ${where}
       ORDER BY sc.connected_at DESC
       OFFSET $${params.length + 1} LIMIT $${params.length + 2}`,
      [...params, offset, lim]
    );

    const pricingConfig = await getActiveCreatorPricingConfig();
    const youtubers = ytRes.rows.map(row => ({
      ...safeUser(row),
      channelName: row.channel_name,
      channelUrl:  row.channel_url,
      channelAvatar: row.channel_avatar,
      isMock: Boolean(row.is_mock),
      acceptsPayments: Boolean(row.accepts_payments),
      videoVerificationStatus: row.video_verification_status || 'unverified',
      subscribers: row.subscribers,
      totalViews:  row.total_views,
      totalPosts:  row.total_posts,
      connectedAt: row.connected_at,
      pricing: youtubePricingSummary(row.tiktok_profile, row.subscribers, pricingConfig),
    }));

    res.json({ success: true, youtubers, total, page: parseInt(page), limit: lim });
  } catch (err) {
    console.error('getYoutubers error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getTiktokers = async (req, res) => {
  try {
    const { search = '', page = 1, limit = 20 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    const lim = parseInt(limit);
    const params = [];
    let where = '';
    if (search) {
      params.push(`%${search}%`);
      where = `WHERE c.full_name ILIKE $1 OR c.email ILIKE $1 OR c.username ILIKE $1 OR sc.username ILIKE $1`;
    }

    const countRes = await query(
      `SELECT COUNT(*) FROM creators c
       JOIN social_connections sc ON sc.creator_id = c.id AND sc.provider = 'tiktok'
       ${where}`,
      params,
    );
    const total = parseInt(countRes.rows[0].count, 10);
    const result = await query(
      `SELECT c.id, c.full_name, c.username, c.email, c.avatar, c.google_id, c.created_at, c.updated_at,
              c.is_mock, c.accepts_payments, sc.username AS channel_name, sc.profile_url AS channel_url,
              sc.avatar_url AS channel_avatar, sc.followers_count AS followers,
              sc.total_views, sc.total_posts, sc.tiktok_profile, sc.connected_at
       FROM creators c
       JOIN social_connections sc ON sc.creator_id = c.id AND sc.provider = 'tiktok'
       ${where}
       ORDER BY sc.connected_at DESC
       OFFSET $${params.length + 1} LIMIT $${params.length + 2}`,
      [...params, offset, lim],
    );
    const tiktokers = result.rows.map(row => ({
      ...safeUser(row),
      channelName: row.channel_name,
      channelUrl: row.channel_url,
      channelAvatar: row.channel_avatar,
      isManuallyAdded: Boolean(row.is_mock),
      acceptsPayments: Boolean(row.accepts_payments),
      followers: row.followers,
      totalViews: row.total_views,
      totalPosts: row.total_posts,
      enabledPackages: Array.isArray(row.tiktok_profile?.enabledPackages)
        ? row.tiktok_profile.enabledPackages
        : TIKTOK_PACKAGES.map((item) => item.code),
      // Prices per package, including a custom image-post rate for mock creators.
      ...require('../creators/controllers/creatorController').tiktokPricingSummary(row.tiktok_profile, row.followers),
      connectedAt: row.connected_at,
    }));
    return res.json({ success: true, tiktokers, total, page: parseInt(page), limit: lim });
  } catch (err) {
    console.error('getTiktokers error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.getInstagramers = async (req, res) => {
  try {
    const { search = '', page = 1, limit = 20 } = req.query;
    const pageNumber = Math.max(1, parseInt(page, 10) || 1);
    const lim = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (pageNumber - 1) * lim;
    const params = [];
    let where = '';
    if (search) {
      params.push(`%${String(search).trim()}%`);
      where = `WHERE c.full_name ILIKE $1 OR c.email ILIKE $1 OR c.username ILIKE $1 OR sc.username ILIKE $1`;
    }

    const countRes = await query(
      `SELECT COUNT(*) FROM creators c
       JOIN social_connections sc ON sc.creator_id = c.id AND sc.provider = 'instagram'
       ${where}`,
      params,
    );
    const result = await query(
      `SELECT c.id, c.full_name, c.username, c.email, c.avatar, c.created_at, c.is_mock,
              c.accepts_payments, sc.username AS instagram_username,
              sc.profile_url AS profile_url, sc.avatar_url AS profile_avatar,
              sc.followers_count, sc.connected_at, sc.tiktok_profile
       FROM creators c
       JOIN social_connections sc ON sc.creator_id = c.id AND sc.provider = 'instagram'
       ${where}
       ORDER BY sc.connected_at DESC
       OFFSET $${params.length + 1} LIMIT $${params.length + 2}`,
      [...params, offset, lim],
    );
    const pricingConfig = await getActiveCreatorPricingConfig();
    const performanceByCreator = await getCreatorPerformanceMap(
      result.rows.map((row) => ({
        creatorId: row.id,
        platform: 'instagram',
        audienceCount: Number(row.followers_count || 0),
      })),
      pricingConfig,
    );
    const instagramers = result.rows.map((row) => {
      const followers = Number(row.followers_count || 0);
      const tier = pricingConfig.instagram.tiers.find((item) => (
        followers >= item.min && (item.max === null || followers <= item.max)
      )) || pricingConfig.instagram.tiers[0];
      const performance = performanceByCreator.get(`${row.id}:instagram`);
      return {
        ...safeUser(row),
        instagramUsername: row.instagram_username,
        profileUrl: row.profile_url,
        profileAvatar: row.profile_avatar,
        followers,
        priceTier: tier.name,
        packages: INSTAGRAM_PACKAGES.map((item) => ({
          ...item,
          monthlyPrice: calculateSocialItemPrice({
            platform: 'instagram',
            audienceCount: followers,
            packageCode: item.code,
            performanceMultiplier: performance.multiplier,
            pricingConfig,
            tiktokProfile: row.tiktok_profile,
          }).monthlyPrice,
        })),
        isManuallyAdded: Boolean(row.is_mock),
        acceptsPayments: Boolean(row.accepts_payments),
        connectedAt: row.connected_at,
      };
    });
    return res.json({
      success: true,
      instagramers,
      total: parseInt(countRes.rows[0].count, 10),
      page: pageNumber,
      limit: lim,
    });
  } catch (err) {
    console.error('getInstagramers error:', err);
    return res.status(500).json({ success: false, message: 'Could not load Instagram profiles' });
  }
};

exports.createManualInstagramer = async (req, res) => {
  const { channelName, username, followers, avatarUrl } = req.body || {};
  const name = typeof channelName === 'string' ? channelName.trim() : '';
  const handle = typeof username === 'string' ? username.trim().replace(/^@+/, '') : '';
  if (!name || name.length > 255) {
    return res.status(400).json({ success: false, message: 'Display name is required and must be 255 characters or fewer' });
  }
  if (!handle || handle.length > 30 || !/^[a-zA-Z0-9._]+$/.test(handle)) {
    return res.status(400).json({ success: false, message: 'Enter a valid Instagram username (letters, numbers, periods, or underscores)' });
  }

  const parseFollowers = () => {
    if (followers === undefined || followers === null || followers === '') return 0;
    const parsed = Number(followers);
    if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > 2_147_483_647) {
      throw Object.assign(new Error('Followers must be a non-negative whole number'), { status: 400 });
    }
    return parsed;
  };
  const parseAvatarUrl = () => {
    if (!avatarUrl) return null;
    try {
      const url = new URL(String(avatarUrl).trim());
      if (!['http:', 'https:'].includes(url.protocol)) throw new Error();
      return url.toString();
    } catch {
      throw Object.assign(new Error('Avatar URL must be a valid HTTP(S) URL'), { status: 400 });
    }
  };

  let connection;
  try {
    const followerCount = parseFollowers();
    const imageUrl = parseAvatarUrl();
    const { randomUUID } = require('crypto');
    const mockId = randomUUID();
    connection = await getClient();
    await connection.query('BEGIN');
    const creatorRes = await connection.query(
      `INSERT INTO creators (google_id, email, full_name, avatar, username, is_mock, accepts_payments)
       VALUES ($1,$2,$3,$4,$5,TRUE,FALSE) RETURNING id`,
      [
        `manual-instagram:${mockId}`,
        `manual-instagram-${mockId}@profiles.yepper.invalid`,
        name,
        imageUrl,
        `manual_instagram_${mockId.slice(0, 8)}`,
      ],
    );
    const creatorId = creatorRes.rows[0].id;
    await connection.query(
      `INSERT INTO social_connections
         (creator_id, provider, username, followers_count, profile_url, avatar_url,
          total_views, total_posts, is_admin_profile)
       VALUES ($1,'instagram',$2,$3,$4,$5,0,0,TRUE)`,
      [
        creatorId,
        handle,
        followerCount,
        `https://www.instagram.com/${encodeURIComponent(handle)}/`,
        imageUrl,
      ],
    );
    await connection.query('COMMIT');
    return res.status(201).json({ success: true, creatorId });
  } catch (err) {
    if (connection) await connection.query('ROLLBACK');
    console.error('createManualInstagramer error:', err);
    return res.status(err.status || 500).json({
      success: false,
      message: err.message || 'Could not add Instagram creator',
    });
  } finally {
    if (connection) connection.release();
  }
};

exports.setMockAccountPaymentMode = async (req, res) => {
  const { acceptsPayments } = req.body || {};
  if (typeof acceptsPayments !== 'boolean') {
    return res.status(400).json({ success: false, message: 'acceptsPayments must be true or false' });
  }
  try {
    const result = await query(
      `UPDATE creators
       SET accepts_payments = $1, updated_at = NOW()
       WHERE id = $2 AND is_mock = TRUE
       RETURNING id, accepts_payments`,
      [acceptsPayments, req.params.creatorId],
    );
    if (!result.rowCount) return res.status(404).json({ success: false, message: 'Mock account not found' });
    return res.json({ success: true, data: { creatorId: result.rows[0].id, acceptsPayments: result.rows[0].accepts_payments } });
  } catch (err) {
    console.error('setMockAccountPaymentMode error:', err);
    return res.status(500).json({ success: false, message: 'Could not update mock account payment mode' });
  }
};

exports.createManualTiktoker = async (req, res) => {
  const { channelName, username, followers, avatarUrl, featuredVideoUrl, videoThumbnailUrl } = req.body || {};
  const name = typeof channelName === 'string' ? channelName.trim() : '';
  const handle = typeof username === 'string' ? username.trim().replace(/^@+/, '') : '';
  if (!name || name.length > 255) {
    return res.status(400).json({ success: false, message: 'Display name is required and must be 255 characters or fewer' });
  }
  if (!handle || handle.length > 24 || !/^[a-zA-Z0-9._]+$/.test(handle)) {
    return res.status(400).json({ success: false, message: 'Enter a valid TikTok username (letters, numbers, periods, or underscores)' });
  }

  const parseCount = (value, label, max) => {
    if (value === undefined || value === null || value === '') return 0;
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > max) {
      throw Object.assign(new Error(`${label} must be a non-negative whole number`), { status: 400 });
    }
    return parsed;
  };
  const validateUrl = (value, label, allowedHosts) => {
    if (!value) return null;
    try {
      const url = new URL(String(value).trim());
      if (!['http:', 'https:'].includes(url.protocol) || (allowedHosts && !allowedHosts.includes(url.hostname.toLowerCase()))) {
        throw new Error();
      }
      return url.toString();
    } catch {
      throw Object.assign(new Error(`${label} must be a valid ${allowedHosts ? 'TikTok' : 'HTTP(S)'} URL`), { status: 400 });
    }
  };

  let connection;
  try {
    const followerCount = parseCount(followers, 'Followers', 2_147_483_647);
    const imageUrl = validateUrl(avatarUrl, 'Avatar URL');
    const videoUrl = validateUrl(featuredVideoUrl, 'Featured video URL', ['tiktok.com', 'www.tiktok.com', 'm.tiktok.com']);
    const thumbnailUrl = validateUrl(videoThumbnailUrl, 'Video thumbnail URL');
    if (videoUrl && !/\/video\/\d+/.test(new URL(videoUrl).pathname)) {
      return res.status(400).json({ success: false, message: 'Featured video URL must link to a TikTok video' });
    }

    const { randomUUID } = require('crypto');
    const mockId = randomUUID();
    const googleId = `manual-tiktok:${mockId}`;
    const email = `manual-tiktok-${mockId}@profiles.yepper.invalid`;
    const profileUrl = `https://www.tiktok.com/@${encodeURIComponent(handle)}`;
    connection = await getClient();
    await connection.query('BEGIN');
    const creatorRes = await connection.query(
      `INSERT INTO creators (google_id, email, full_name, avatar, username, is_mock, accepts_payments)
       VALUES ($1,$2,$3,$4,$5,TRUE,FALSE) RETURNING id`,
      [googleId, email, name, imageUrl, `manual_tiktok_${mockId.slice(0, 8)}`],
    );
    const creatorId = creatorRes.rows[0].id;
    await connection.query(
      `INSERT INTO social_connections
         (creator_id, provider, username, followers_count, profile_url, avatar_url, total_views, total_posts, tiktok_profile, last_public_video_refresh_at)
       VALUES ($1,'tiktok',$2,$3,$4,$5,0,0,$6::jsonb,NOW())`,
      [creatorId, handle, followerCount, profileUrl, imageUrl, JSON.stringify({
        postsPerWeek: 1,
        sponsoredPostsPerMonth: 100,
        enabledPackages: TIKTOK_PACKAGES.map((item) => item.code),
        // Seeded from the pricing sheet; editable from the admin TikTok page.
        packagePrices: defaultTikTokPackagePrices(followerCount),
      })],
    );
    if (videoUrl) {
      await connection.query(
        `INSERT INTO social_video_stats (creator_id, provider, title, thumbnail_url, video_url, fetched_at)
         VALUES ($1,'tiktok','Featured TikTok video',$2,$3,NOW())`,
        [creatorId, thumbnailUrl, videoUrl],
      );
    }
    await connection.query('COMMIT');
    return res.status(201).json({ success: true, creatorId });
  } catch (err) {
    if (connection) await connection.query('ROLLBACK');
    console.error('createManualTiktoker error:', err);
    return res.status(err.status || 500).json({ success: false, message: err.message || 'Could not add TikTok creator' });
  } finally {
    if (connection) connection.release();
  }
};

// PUT /api/admin/tiktoks/manual/:creatorId/package-prices: an admin sets the
// prices of a manually added (mock) TikTok account. Real creators set their own.
exports.updateManualTiktokerPrices = async (req, res) => {
  try {
    const { saveTikTokPackagePrices } = require('../creators/controllers/creatorController');
    const { status, body } = await saveTikTokPackagePrices(req.params.creatorId, req.body?.packagePrices, { mockOnly: true });
    return res.status(status).json(body);
  } catch (err) {
    console.error('updateManualTiktokerPrices error:', err);
    return res.status(500).json({ success: false, message: 'Could not save TikTok prices' });
  }
};

// PUT /api/admin/youtubers/mocks/:creatorId/price — { monthlyPrice }
exports.updateMockYoutuberPrice = async (req, res) => {
  try {
    const { saveYoutubeMonthlyPrice } = require('../creators/controllers/creatorController');
    const { status, body } = await saveYoutubeMonthlyPrice(req.params.creatorId, req.body?.monthlyPrice, { mockOnly: true });
    return res.status(status).json(body);
  } catch (err) {
    console.error('updateMockYoutuberPrice error:', err);
    return res.status(500).json({ success: false, message: 'Could not save YouTube price' });
  }
};

exports.deleteManualTiktoker = async (req, res) => {
  let connection;
  try {
    connection = await getClient();
    await connection.query('BEGIN');
    const creatorRes = await connection.query(
      `SELECT c.id, c.google_id FROM creators c
       JOIN social_connections sc ON sc.creator_id = c.id AND sc.provider = 'tiktok'
       WHERE c.id = $1 AND c.is_mock = TRUE
       FOR UPDATE OF c`,
      [req.params.creatorId],
    );
    const creator = creatorRes.rows[0];
    if (!creator) {
      await connection.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Manually added TikTok profile not found' });
    }
    await connection.query('DELETE FROM hot_deal_items WHERE creator_id = $1', [creator.id]);
    await connection.query('DELETE FROM creators WHERE id = $1 AND is_mock = TRUE', [creator.id]);
    await connection.query('COMMIT');
    return res.json({ success: true });
  } catch (err) {
    if (connection) await connection.query('ROLLBACK');
    console.error('deleteManualTiktoker error:', err);
    return res.status(500).json({ success: false, message: err.message || 'Could not remove TikTok profile' });
  } finally {
    if (connection) connection.release();
  }
};

// POST /api/admin/youtubers/mocks
exports.createMockYoutuber = async (req, res) => {
  const { channelName, channelUrl, subscribers, totalViews, totalPosts, avatarUrl, featuredVideoUrl } = req.body || {};
  const name = typeof channelName === 'string' ? channelName.trim() : '';
  if (!name) return res.status(400).json({ success: false, message: 'Channel name is required' });
  if (name.length > 255) return res.status(400).json({ success: false, message: 'Channel name must be 255 characters or fewer' });

  const parseCount = (value, label, max) => {
    if (value === undefined || value === null || value === '') return 0;
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > max) {
      throw Object.assign(new Error(`${label} must be a non-negative whole number`), { status: 400 });
    }
    return parsed;
  };
  const validateUrl = (value, label, allowedHosts) => {
    if (!value) return null;
    try {
      const url = new URL(String(value).trim());
      if (!['http:', 'https:'].includes(url.protocol) || (allowedHosts && !allowedHosts.includes(url.hostname.toLowerCase()))) {
        throw new Error();
      }
      return url.toString();
    } catch {
      throw Object.assign(new Error(`${label} must be a valid ${allowedHosts ? 'YouTube' : 'HTTP(S)'} URL`), { status: 400 });
    }
  };

  let connection;
  try {
    const subscriberCount = parseCount(subscribers, 'Subscribers', 2_147_483_647);
    const viewsCount = parseCount(totalViews, 'Total views', Number.MAX_SAFE_INTEGER);
    const postsCount = parseCount(totalPosts, 'Total videos', 2_147_483_647);
    const profileUrl = validateUrl(channelUrl, 'Channel URL', ['youtube.com', 'www.youtube.com', 'm.youtube.com']);
    const imageUrl = validateUrl(avatarUrl, 'Avatar URL');
    const videoUrl = validateUrl(featuredVideoUrl, 'Featured video URL', ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'www.youtu.be']);
    let videoId = null;
    if (videoUrl) {
      const parsed = new URL(videoUrl);
      videoId = parsed.hostname.includes('youtu.be')
        ? parsed.pathname.slice(1).split('/')[0]
        : parsed.searchParams.get('v') || parsed.pathname.match(/\/(?:shorts|embed)\/([^/?]+)/)?.[1];
      if (!videoId) return res.status(400).json({ success: false, message: 'Featured video URL must link to a YouTube video' });
    }

    const { randomUUID } = require('crypto');
    const mockId = randomUUID();
    const connectionId = `mock-youtube:${mockId}`;
    const email = `mock-youtube-${mockId}@mock.yepper.invalid`;
    const username = `mock_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 35)}_${mockId.slice(0, 8)}`;

    connection = await getClient();
    await connection.query('BEGIN');
    const creatorRes = await connection.query(
      `INSERT INTO creators (google_id, email, full_name, avatar, username, is_mock, accepts_payments)
       VALUES ($1,$2,$3,$4,$5,TRUE,FALSE) RETURNING id`,
      [connectionId, email, name, imageUrl, username],
    );
    const creatorId = creatorRes.rows[0].id;
    await connection.query(
      `INSERT INTO social_connections
         (creator_id, provider, username, followers_count, profile_url, avatar_url, total_views, total_posts, last_public_video_refresh_at)
       VALUES ($1,'youtube',$2,$3,$4,$5,$6,$7,NOW())`,
      [creatorId, name, subscriberCount, profileUrl, imageUrl, viewsCount, postsCount],
    );
    if (videoUrl) {
      await connection.query(
        `INSERT INTO social_video_stats (creator_id, provider, title, thumbnail_url, video_url, fetched_at)
         VALUES ($1,'youtube','Featured video',$2,$3,NOW())`,
        [creatorId, `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`, videoUrl],
      );
    }
    await connection.query('COMMIT');
    return res.status(201).json({ success: true, youtuberId: creatorId });
  } catch (err) {
    if (connection) await connection.query('ROLLBACK');
    console.error('createMockYoutuber error:', err);
    return res.status(err.status || 500).json({ success: false, message: err.message || 'Could not add mock YouTube channel' });
  } finally {
    if (connection) connection.release();
  }
};

// DELETE /api/admin/youtubers/mocks/:creatorId
exports.deleteMockYoutuber = async (req, res) => {
  let connection;
  try {
    connection = await getClient();
    await connection.query('BEGIN');
    await connection.query(
      `CREATE TABLE IF NOT EXISTS deleted_mock_youtube_channels (
         google_id TEXT PRIMARY KEY,
         deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
       )`,
    );
    const creatorRes = await connection.query(
      `SELECT id, google_id FROM creators
       WHERE id = $1 AND is_mock = TRUE
       FOR UPDATE`,
      [req.params.creatorId],
    );
    const creator = creatorRes.rows[0];
    if (!creator) {
      await connection.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Mock YouTube channel not found' });
    }

    await connection.query(
      `INSERT INTO deleted_mock_youtube_channels (google_id)
       VALUES ($1) ON CONFLICT (google_id) DO NOTHING`,
      [creator.google_id],
    );
    await connection.query('DELETE FROM hot_deal_items WHERE creator_id = $1', [creator.id]);
    await connection.query(
      `DELETE FROM youtube_channel_requests
       WHERE channel_id = $1 OR channel_id = $2`,
      [String(creator.id), creator.google_id],
    );
    await connection.query(
      `DELETE FROM creators WHERE id = $1 AND is_mock = TRUE`,
      [creator.id],
    );
    await connection.query('COMMIT');
    return res.json({ success: true });
  } catch (err) {
    if (connection) await connection.query('ROLLBACK');
    console.error('deleteMockYoutuber error:', err);
    return res.status(500).json({ success: false, message: err.message || 'Could not delete mock YouTube channel' });
  } finally {
    if (connection) connection.release();
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /api/admin/users/:userId  — { confirm: "<username or id>" }
// Permanently removes a creator account (real or mock): their profile, social
// connections, packages and websites. Refused while they still hold money
// (wallet balance, open withdrawals, or advertiser money on their ad spaces),
// so nobody is owed funds by a deleted account. Payment history is kept.
// ─────────────────────────────────────────────────────────────────────────────
exports.deleteUserAccount = async (req, res) => {
  const userId = Number.parseInt(req.params.userId, 10);
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return res.status(400).json({ success: false, message: 'Invalid user id' });
  }
  let client;
  try {
    client = await getClient();
    await client.query('BEGIN');
    const { rows } = await client.query(
      `SELECT id, username, full_name, google_id, is_mock FROM creators WHERE id = $1 FOR UPDATE`,
      [userId]
    );
    const creator = rows[0];
    if (!creator) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Account not found' });
    }
    const confirm = String(req.body?.confirm || '').trim().replace(/^@+/, '').toLowerCase();
    const expected = [String(creator.id), String(creator.username || '').toLowerCase()].filter(Boolean);
    if (!expected.includes(confirm)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: 'Type the account username to confirm deletion' });
    }

    const id = String(creator.id);
    const [walletRes, withdrawRes, trackerRes] = await Promise.all([
      client.query(`SELECT COALESCE(SUM(balance), 0) AS total FROM wallets WHERE owner_id = $1`, [id]),
      client.query(
        `SELECT COUNT(*) AS cnt FROM withdrawal_requests WHERE user_id = $1 AND status IN ('pending', 'approved')`,
        [id]
      ),
      client.query(
        `SELECT COUNT(*) AS cnt FROM payment_trackers pt
         JOIN ad_categories ac ON ac.id = pt.category_id
         WHERE ac.owner_id = $1 AND pt.status IN ('pending', 'available')`,
        [id]
      ),
    ]);
    const blockers = [];
    const balance = Number(walletRes.rows[0].total);
    if (balance > 0) blockers.push(`RWF ${balance.toLocaleString('en-US')} is still in their wallet`);
    if (Number(withdrawRes.rows[0].cnt) > 0) blockers.push('they have a withdrawal in progress');
    if (Number(trackerRes.rows[0].cnt) > 0) blockers.push('advertiser payments on their ad spaces are not paid out yet');
    if (blockers.length) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        success: false,
        message: `Can't delete this account yet: ${blockers.join('; ')}. Settle that first.`,
      });
    }

    const websites = await client.query(`SELECT id FROM websites WHERE owner_id = $1`, [id]);
    for (const site of websites.rows) await purgeWebsite(client, site.id);

    await client.query('DELETE FROM hot_deal_items WHERE creator_id = $1', [creator.id]);
    await client.query(
      `DELETE FROM youtube_channel_requests WHERE channel_id = $1 OR channel_id = $2`,
      [id, creator.google_id || id]
    );
    if (creator.is_mock && creator.google_id) {
      // Keeps a deleted mock YouTube channel from being seeded back in.
      await client.query(
        `CREATE TABLE IF NOT EXISTS deleted_mock_youtube_channels (
           google_id TEXT PRIMARY KEY,
           deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
         )`
      );
      await client.query(
        `INSERT INTO deleted_mock_youtube_channels (google_id) VALUES ($1) ON CONFLICT (google_id) DO NOTHING`,
        [creator.google_id]
      );
    }
    // Profile, social connections, packages, invites, sessions etc. cascade.
    await client.query('DELETE FROM creators WHERE id = $1', [creator.id]);
    await client.query('COMMIT');
    return res.json({
      success: true,
      message: `${creator.is_mock ? 'Mock account' : 'Account'} ${creator.full_name || creator.username || creator.id} deleted.`,
      websitesRemoved: websites.rows.length,
    });
  } catch (err) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    console.error('deleteUserAccount error:', err);
    return res.status(500).json({ success: false, message: err.message || 'Could not delete account' });
  } finally {
    if (client) client.release();
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/admin/users/:userId
// ─────────────────────────────────────────────────────────────────────────────
exports.getUserDetail = async (req, res) => {
  try {
    const { userId } = req.params;

    const user = await Creator.findById(userId);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    // websites.owner_id is TEXT, holding the creator's id
    const [websites, creatorProfile] = await Promise.all([
      Website.findByOwner(String(userId)),
      getAdminCreatorProfile(userId),
    ]);

    // traffic_grants.user_id is a uuid column tied to the legacy `users` table.
    // Creator ids are plain integers, so they'd never match — querying it would
    // throw "invalid input syntax for type uuid". Skip until that table is migrated.
    const grants = [];

    const websiteMap = {};
    for (const w of websites) websiteMap[String(w.id)] = w;

    const safeWebsites = websites.map(w => ({
      ...w, _id: w.id,
      websiteName: w.website_name, websiteLink: w.website_link,
      monthlyTraffic: w.monthly_traffic, trafficTier: w.traffic_tier,
    }));

    const safeGrants = grants.map(g => ({
      ...g, _id: g.id,
      grantedTraffic: g.granted_traffic, grantedViews: g.granted_views,
      grantedBy: g.granted_by, expiresAt: g.expires_at,
      websiteId: g.website_id ? {
        _id: g.website_id,
        websiteName: websiteMap[String(g.website_id)]?.website_name || null,
        websiteLink: websiteMap[String(g.website_id)]?.website_link || null,
      } : null,
    }));

    res.json({
      success: true,
      user: safeUser(user),
      websites: safeWebsites,
      grants: safeGrants,
      creatorProfile,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/admin/grants
// ─────────────────────────────────────────────────────────────────────────────
exports.createGrant = async (req, res) => {
  try {
    const { userId, websiteId, notes, expiryDays = 7 } = req.body;
    if (!userId) return res.status(400).json({ success: false, message: 'userId required' });

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    let website = null;
    if (websiteId) {
      website = await Website.findById(websiteId);
      if (!website) return res.status(404).json({ success: false, message: 'Website not found' });
    }

    // Revoke existing pending grants for this user+website combo
    // user_id is UUID, website_id is UUID (nullable)
    await query(
      `UPDATE traffic_grants SET status = 'revoked'
       WHERE user_id = $1::uuid
         AND website_id IS NOT DISTINCT FROM $2::uuid
         AND status = 'pending'`,
      [userId, websiteId || null]
    );

    const accessToken = generateAccessToken();
    const expiresAt   = new Date(Date.now() + expiryDays * 24 * 60 * 60 * 1000);

    const grant = await TrafficGrant.create({
      userId, websiteId: websiteId || null,
      accessToken, expiresAt,
      grantedBy: req.admin.username,
      notes: notes || '',
    });

    const emailOk = await sendGrantEmail(user, grant, website);
    if (emailOk) {
      await query(
        `UPDATE traffic_grants SET email_sent = TRUE, email_sent_at = NOW() WHERE id = $1`,
        [grant.id]
      );
    }

    res.json({ success: true, grant, emailSent: emailOk });
  } catch (err) {
    console.error('createGrant error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/admin/grants
// ─────────────────────────────────────────────────────────────────────────────
exports.getGrants = async (req, res) => {
  try {
    const { status, page = 1, limit = 30 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    const lim    = parseInt(limit);

    const params = [];
    let where    = '';
    if (status) { params.push(status); where = `WHERE tg.status = $1`; }

    const countRes = await query(`SELECT COUNT(*) FROM traffic_grants tg ${where}`, params);
    const total    = parseInt(countRes.rows[0].count, 10);

    const { rows: grants } = await query(
      `SELECT tg.*,
              u.name  AS user_name,  u.email AS user_email,
              w.website_name, w.website_link
       FROM traffic_grants tg
       LEFT JOIN users    u ON u.id    = tg.user_id
       LEFT JOIN websites w ON w.id   = tg.website_id
       ${where}
       ORDER BY tg.created_at DESC
       OFFSET $${params.length + 1} LIMIT $${params.length + 2}`,
      [...params, offset, lim]
    );

    const shaped = grants.map(g => ({
      ...g, _id: g.id,
      grantedTraffic: g.granted_traffic, grantedViews: g.granted_views,
      grantedBy: g.granted_by, expiresAt: g.expires_at,
      userId:    g.user_id    ? { _id: g.user_id,    name: g.user_name,    email: g.user_email }       : null,
      websiteId: g.website_id ? { _id: g.website_id, websiteName: g.website_name, websiteLink: g.website_link } : null,
    }));

    res.json({ success: true, grants: shaped, total });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /api/admin/grants/:grantId  — revoke
// ─────────────────────────────────────────────────────────────────────────────
exports.revokeGrant = async (req, res) => {
  try {
    const { rows } = await query(
      `UPDATE traffic_grants SET status = 'revoked', updated_at = NOW()
       WHERE id = $1::uuid RETURNING *`,
      [req.params.grantId]
    );
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Grant not found' });
    res.json({ success: true, grant: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/admin/grants/:grantId/resend-email
// ─────────────────────────────────────────────────────────────────────────────
exports.resendGrantEmail = async (req, res) => {
  try {
    const grant = await TrafficGrant.findById(req.params.grantId);
    if (!grant) return res.status(404).json({ success: false, message: 'Grant not found' });
    if (grant.status === 'revoked') return res.status(400).json({ success: false, message: 'Grant is revoked' });

    const user    = await User.findById(grant.user_id);
    const website = grant.website_id ? await Website.findById(grant.website_id) : null;

    const emailOk = await sendGrantEmail(user, grant, website);
    if (emailOk) {
      await query(
        `UPDATE traffic_grants SET email_sent = TRUE, email_sent_at = NOW() WHERE id = $1`,
        [grant.id]
      );
    }
    res.json({ success: true, emailSent: emailOk });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/admin/stats
// ─────────────────────────────────────────────────────────────────────────────
exports.getStats = async (req, res) => {
  try {
    const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const [a, b, c, d, e] = await Promise.all([
      query(`SELECT COUNT(*) FROM creators`),
      query(`SELECT COUNT(*) FROM websites`),
      query(`SELECT COUNT(*) FROM traffic_grants WHERE status = 'pending'`),
      query(`SELECT COUNT(*) FROM traffic_grants WHERE status = 'completed'`),
      query(`SELECT COUNT(*) FROM creators WHERE created_at >= $1`, [since7d]),
    ]);
    res.json({ success: true, stats: {
      totalUsers:      parseInt(a.rows[0].count, 10),
      totalWebsites:   parseInt(b.rows[0].count, 10),
      pendingGrants:   parseInt(c.rows[0].count, 10),
      completedGrants: parseInt(d.rows[0].count, 10),
      newUsers7d:      parseInt(e.rows[0].count, 10),
    }});
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/admin/reset-database — wipes every row in every table in the
// public schema (TRUNCATE ... RESTART IDENTITY CASCADE), then re-runs the
// creators schema init so the app is immediately usable again. Destructive
// and irreversible — requires the exact confirmation phrase in the body on
// top of normal adminAuth, specifically so a stray click/replayed request
// can't trigger it.
// ─────────────────────────────────────────────────────────────────────────────
exports.resetDatabase = async (req, res) => {
  if (req.body?.confirm !== 'RESET EVERYTHING') {
    return res.status(400).json({ success: false, message: 'Send { "confirm": "RESET EVERYTHING" } to proceed.' });
  }
  try {
    const tables = await query(`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`);
    const names = tables.rows.map((r) => r.tablename);
    if (names.length) {
      const ident = names.map((n) => `"${n.replace(/"/g, '""')}"`).join(', ');
      await query(`TRUNCATE TABLE ${ident} RESTART IDENTITY CASCADE`);
    }
    const { initCreatorsDatabase } = require('../creators/models/initDb');
    await initCreatorsDatabase();
    return res.json({ success: true, message: `Wiped ${names.length} tables and reinitialised schema.` });
  } catch (err) {
    console.error('[admin] resetDatabase error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// PUBLIC: GET /api/admin/grant-check?token=XXX
// ─────────────────────────────────────────────────────────────────────────────
exports.checkGrantToken = async (req, res) => {
  try {
    const { token } = req.query;
    if (!token) return res.status(400).json({ success: false, message: 'Token required' });

    const { rows } = await query(
      `SELECT tg.*,
              u.name AS user_name, u.email AS user_email,
              w.website_name, w.website_link,
              w.monthly_traffic, w.traffic_tier,
              w.granted_traffic_display, w.granted_views_display, w.granted_tier_display
       FROM traffic_grants tg
       LEFT JOIN users    u ON u.id  = tg.user_id
       LEFT JOIN websites w ON w.id  = tg.website_id
       WHERE tg.access_token = $1`,
      [token]
    );

    const g = rows[0];
    if (!g) return res.status(404).json({ success: false, message: 'Invalid or expired link' });
    if (g.status === 'revoked')   return res.status(403).json({ success: false, message: 'This link has been revoked' });
    if (g.status === 'completed') return res.json({ success: true, alreadyUsed: true,  grant: shapeGrant(g) });
    if (new Date() > new Date(g.expires_at)) {
      await query(`UPDATE traffic_grants SET status='expired' WHERE id=$1`, [g.id]);
      return res.status(410).json({ success: false, message: 'This link has expired' });
    }
    res.json({ success: true, alreadyUsed: false, grant: shapeGrant(g) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

function shapeGrant(g) {
  return {
    ...g, _id: g.id,
    accessToken: g.access_token, expiresAt: g.expires_at,
    grantedTraffic: g.granted_traffic, grantedViews: g.granted_views,
    userId:    g.user_id    ? { _id: g.user_id,    name: g.user_name, email: g.user_email } : null,
    websiteId: g.website_id ? {
      _id: g.website_id, websiteName: g.website_name, websiteLink: g.website_link,
      monthlyTraffic: g.monthly_traffic, trafficTier: g.traffic_tier,
      grantedTrafficDisplay: g.granted_traffic_display,
      grantedViewsDisplay:   g.granted_views_display,
      grantedTierDisplay:    g.granted_tier_display,
    } : null,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// PUBLIC: POST /api/admin/grant-apply
// ─────────────────────────────────────────────────────────────────────────────
const TIER_PRICES = {
  unverified: { 'Header':9000,'Above The Fold':7800,'Sticky Sidebar':6000,'Floating':4800,'Modal':4200,'Left Rail':3600,'Sidebar':3000,'Inline Content':2400,'Beneath Title':2100,'Pro Footer':1500,'Pre-roll':11200,'Mid-roll':13500,'Pause':5000 },
  starter:    { 'Header':3000,'Above The Fold':2600,'Sticky Sidebar':2000,'Floating':1600,'Modal':1400,'Left Rail':1200,'Sidebar':1000,'Inline Content':800,'Beneath Title':700,'Pro Footer':500,'Pre-roll':3800,'Mid-roll':4500,'Pause':1700 },
  basic:      { 'Header':15000,'Above The Fold':13000,'Sticky Sidebar':10000,'Floating':8000,'Modal':7000,'Left Rail':6000,'Sidebar':5000,'Inline Content':4000,'Beneath Title':3500,'Pro Footer':2500,'Pre-roll':18800,'Mid-roll':22500,'Pause':8200 },
  standard:   { 'Header':30000,'Above The Fold':26000,'Sticky Sidebar':20000,'Floating':16000,'Modal':14000,'Left Rail':12000,'Sidebar':10000,'Inline Content':8000,'Beneath Title':7000,'Pro Footer':5000,'Pre-roll':38000,'Mid-roll':45000,'Pause':17000 },
  premium:    { 'Header':82000,'Above The Fold':71000,'Sticky Sidebar':55000,'Floating':44000,'Modal':38000,'Left Rail':33000,'Sidebar':27000,'Inline Content':22000,'Beneath Title':19000,'Pro Footer':14000,'Pre-roll':102000,'Mid-roll':123000,'Pause':45000 },
  elite:      { 'Header':220000,'Above The Fold':190000,'Sticky Sidebar':148000,'Floating':118000,'Modal':102000,'Left Rail':88000,'Sidebar':73000,'Inline Content':59000,'Beneath Title':51000,'Pro Footer':37000,'Pre-roll':275000,'Mid-roll':330000,'Pause':121000 },
};
const SPACE_TYPE_MAP = {
  'Header':'Header','Above The Fold':'Above The Fold','Sticky Sidebar':'Sticky Sidebar',
  'stickySidebar':'Sticky Sidebar',
  'Floating':'Floating','floating':'Floating','Modal':'Modal','modalPic':'Modal',
  'Left Rail':'Left Rail','leftRail':'Left Rail',
  'Sidebar':'Sidebar','sidebar':'Sidebar',
  'Inline Content':'Inline Content','inlineContent':'Inline Content',
  'Beneath Title':'Beneath Title','beneathTitle':'Beneath Title',
  'Pro Footer':'Pro Footer','proFooter':'Pro Footer',
  'Pre-roll':'Pre-roll','preroll':'Pre-roll','Preroll':'Pre-roll','pre-roll':'Pre-roll',
  'Mid-roll':'Mid-roll','midroll':'Mid-roll','Midroll':'Mid-roll','mid-roll':'Mid-roll',
  'Pause':'Pause','pause':'Pause',
};

exports.applyGrant = async (req, res) => {
  try {
    const { token, traffic, views } = req.body;
    if (!token) return res.status(400).json({ success: false, message: 'Token required' });

    const grant = await TrafficGrant.findByToken(token);
    if (!grant) return res.status(404).json({ success: false, message: 'Invalid link' });
    if (grant.status !== 'pending') return res.status(400).json({ success: false, message: 'This grant is no longer active' });
    if (new Date() > new Date(grant.expires_at)) {
      await query(`UPDATE traffic_grants SET status='expired' WHERE id=$1`, [grant.id]);
      return res.status(410).json({ success: false, message: 'Link has expired' });
    }

    const trafficNum = Math.max(0, parseInt(traffic) || 0);
    const viewsNum   = Math.max(0, parseInt(views)   || 0);
    const displayNum = Math.max(trafficNum, viewsNum);

    // website_id is UUID; owner_id in websites is TEXT
    let websiteId = grant.website_id;
    if (!websiteId) {
      const sites = await Website.findByOwner(String(grant.user_id));
      if (!sites || sites.length === 0)
        return res.status(400).json({ success: false, message: 'No website found for your account' });
      websiteId = sites[0].id;
    }

    let grantedTier = 'unverified';
    if      (displayNum >= 200001) grantedTier = 'elite';
    else if (displayNum >= 50001)  grantedTier = 'premium';
    else if (displayNum >= 10001)  grantedTier = 'standard';
    else if (displayNum >= 2001)   grantedTier = 'basic';
    else if (displayNum >= 500)    grantedTier = 'starter';

    await query(
      `UPDATE websites SET
         traffic_tier = $1, grant_window_expires_at = NULL,
         granted_traffic_display = $2, granted_views_display = $3, granted_tier_display = $4
       WHERE id = $5::uuid`,
      [grantedTier, trafficNum, viewsNum, grantedTier, websiteId]
    );

    // Reprice unpaid ad spaces (selected_ads is UUID[], empty = no bookings)
    const { rows: unpaid } = await query(
      `SELECT * FROM ad_categories
       WHERE website_id = $1::uuid AND (selected_ads IS NULL OR array_length(selected_ads,1) IS NULL)`,
      [websiteId]
    );
    const tierPrices   = TIER_PRICES[grantedTier] || TIER_PRICES['unverified'];
    let spacesRepriced = 0;
    for (const s of unpaid) {
      const canonical = SPACE_TYPE_MAP[s.space_type] || s.space_type;
      const newPrice  = tierPrices[canonical];
      if (newPrice !== undefined && parseFloat(newPrice) !== parseFloat(s.price)) {
        await query(`UPDATE ad_categories SET price=$1, tier=$2 WHERE id=$3`, [newPrice, grantedTier, s.id]);
        spacesRepriced++;
      }
    }

    await query(
      `UPDATE traffic_grants SET
         granted_traffic=$1, granted_views=$2, status='completed',
         token_used=TRUE, token_used_at=NOW(), completed_at=NOW(), updated_at=NOW()
       WHERE id=$3`,
      [trafficNum, viewsNum, grant.id]
    );

    res.json({ success: true, message: 'Analytics updated successfully', grantedTraffic: trafficNum, grantedViews: viewsNum, trafficTier: grantedTier, spacesRepriced });
  } catch (err) {
    console.error('applyGrant error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// PUBLIC: GET /api/admin/user-grant-status  (requires user JWT)
// ─────────────────────────────────────────────────────────────────────────────
exports.getUserGrantStatus = async (req, res) => {
  try {
    const userId = req.user?.userId || req.user?.id || req.user?._id;

    const { rows: pending } = await query(
      `SELECT tg.*, w.website_name, w.id AS w_id
       FROM traffic_grants tg
       LEFT JOIN websites w ON w.id = tg.website_id
       WHERE tg.user_id = $1::uuid AND tg.status = 'pending'
       ORDER BY tg.created_at DESC LIMIT 1`,
      [userId]
    );
    if (pending[0]) {
      const g = pending[0];
      return res.json({ success: true, hasGrant: true, grantType: 'pending',
        grantId: g.id, websiteId: g.w_id || null, websiteName: g.website_name || null,
        expiresAt: g.expires_at, accessToken: g.access_token });
    }

    const { rows: completed } = await query(
      `SELECT tg.*, w.website_name, w.id AS w_id,
              w.granted_traffic_display, w.granted_views_display, w.granted_tier_display
       FROM traffic_grants tg
       LEFT JOIN websites w ON w.id = tg.website_id
       WHERE tg.user_id = $1::uuid AND tg.status = 'completed'
         AND w.granted_traffic_display IS NOT NULL
       ORDER BY tg.completed_at DESC LIMIT 1`,
      [userId]
    );
    if (completed[0]) {
      const g = completed[0];
      return res.json({ success: true, hasGrant: true, grantType: 'active_window',
        grantId: g.id, websiteId: g.w_id || null, websiteName: g.website_name || null,
        grantedTraffic: g.granted_traffic, grantedViews: g.granted_views,
        trafficTier: g.granted_tier_display || null });
    }

    res.json({ success: true, hasGrant: false });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/admin/users/:userId/content
// websites.owner_id   → TEXT
// ad_categories.owner_id → TEXT
// import_ads.user_id  → TEXT
// ─────────────────────────────────────────────────────────────────────────────
exports.getUserContent = async (req, res) => {
  try {
    const { userId } = req.params;
    // All three tables store the owner as TEXT, so cast once
    const id = String(userId);
    const creatorId = Number.parseInt(id, 10);
    const [websites, adSpaces, ads, youtube] = await Promise.all([
      Website.findByOwner(id),
      AdCategory.findByOwner(id),
      ImportAd.findByUser(id),
      Number.isInteger(creatorId)
        ? (async () => {
            const [creatorResult, connectionResult, slotsResult] = await Promise.all([
              query(`SELECT active_ad_slots FROM creators WHERE id = $1`, [creatorId]),
              query(
                `SELECT username, profile_url, followers_count, total_views, total_posts
                 FROM social_connections
                 WHERE creator_id = $1 AND provider = 'youtube'
                 LIMIT 1`,
                [creatorId],
              ),
              query(
                `SELECT slot.slot_type,
                        c.id IS NOT NULL
                          AND COALESCE(c.active_ad_slots, '["8pct","25pct","45pct","65pct","85pct"]'::jsonb) ? slot.slot_type AS enabled,
                        claim.id AS claim_id, claim.advertiser_id, claim.status AS claim_status,
                        claim.image_url, claim.ad_type, claim.ad_size, claim.created_at AS claimed_at,
                        campaign.id AS campaign_id, campaign.status AS campaign_status,
                        campaign.payment_status AS campaign_payment_status,
                        campaign.expires_at,
                        post.id AS post_id, post.tracking_code, post.video_url, post.title AS video_title
                 FROM (VALUES ('8pct'), ('25pct'), ('45pct'), ('65pct'), ('85pct')) AS slot(slot_type)
                 LEFT JOIN creators c ON c.id = $1
                 LEFT JOIN LATERAL (
                   SELECT claim.*
                   FROM youtube_ad_claims claim
                   LEFT JOIN ad_campaigns linked_campaign ON linked_campaign.id = claim.campaign_id
                   WHERE claim.creator_id = $1 AND claim.slot_type = slot.slot_type
                     AND claim.payment_status = 'paid' AND claim.status <> 'cancelled'
                     AND (
                       (claim.campaign_id IS NULL AND claim.status IN ('pending', 'used'))
                       OR (linked_campaign.status = 'active'
                           AND linked_campaign.payment_status = 'paid'
                           AND linked_campaign.expires_at > NOW())
                     )
                   ORDER BY claim.created_at DESC, claim.id DESC
                   LIMIT 1
                 ) claim ON true
                 LEFT JOIN ad_campaigns campaign ON campaign.id = claim.campaign_id
                 LEFT JOIN LATERAL (
                   SELECT p.id, p.tracking_code, p.video_url, p.title
                   FROM youtube_ad_video_claims video_claim
                   JOIN ad_video_posts p ON p.id = video_claim.ad_video_post_id
                   WHERE video_claim.claim_id = claim.id
                   ORDER BY p.id DESC
                   LIMIT 1
                 ) post ON true
                 ORDER BY slot.slot_type`,
                [creatorId],
              ),
            ]);
            const slots = await Promise.all(slotsResult.rows.map(async (slot) => {
              if (!slot.campaign_id) return slot;
              const budget = await getCampaignProcessingBudget({ query }, slot.campaign_id);
              return {
                ...slot,
                processing_budget_rwf: budget.budget,
                processing_spent_rwf: budget.spent,
                processing_remaining_rwf: budget.remaining,
              };
            }));
            return {
              channel: connectionResult.rows[0] || null,
              configured: Boolean(creatorResult.rowCount),
              slots: slots.map((slot) => ({
                ...slot,
                enabled: Boolean(slot.enabled),
                claimed: Boolean(slot.claim_id),
              })),
            };
          })()
        : Promise.resolve({ channel: null, configured: false, slots: [] }),
    ]);
    res.json({ success: true, websites, adSpaces, ads, youtube });
  } catch (err) {
    console.error('getUserContent error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
};

// DELETE /api/admin/users/:userId/youtube-claims/:claimId
// Clears the paid claim and campaign state while preserving payment history
// and any creator video post linked to that claim.
exports.clearYoutubeClaim = async (req, res) => {
  const client = await getClient();
  try {
    const { userId, claimId } = req.params;
    await client.query('BEGIN');
    const claimResult = await client.query(
      `SELECT id, campaign_id
       FROM youtube_ad_claims
       WHERE id = $1 AND creator_id = $2 AND payment_status = 'paid'
         AND status <> 'cancelled'
       FOR UPDATE`,
      [claimId, userId],
    );
    if (!claimResult.rowCount) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Active YouTube ad claim not found.' });
    }

    const claim = claimResult.rows[0];
    await client.query(
      `UPDATE youtube_ad_claims SET status = 'cancelled' WHERE id = $1`,
      [claim.id],
    );
    if (claim.campaign_id) {
      await client.query(
        `UPDATE ad_campaigns
         SET status = 'cancelled', updated_at = NOW()
         WHERE id = $1 AND creator_id = $2 AND status = 'active'`,
        [claim.campaign_id, userId],
      );
    }

    await client.query('COMMIT');
    return res.json({ success: true, message: 'YouTube ad claim cleared.' });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('clearYoutubeClaim error:', err);
    return res.status(500).json({ success: false, message: 'Failed to clear YouTube ad claim.' });
  } finally {
    client.release();
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/admin/users/:userId/websites/:websiteId/advertiser-check
// Reports any advertisers with an active/approved placement on this website,
// so the admin gets a warning before deleting it out from under them.
// ─────────────────────────────────────────────────────────────────────────────
exports.checkWebsiteAdvertisers = async (req, res) => {
  try {
    const { websiteId } = req.params;

    const { rows: categories } = await query(
      `SELECT id, category_name FROM ad_categories WHERE website_id = $1::uuid`,
      [websiteId]
    );
    const categoryNameMap = {};
    for (const c of categories) categoryNameMap[String(c.id)] = c.category_name;

    const { rows: ads } = await query(
      `SELECT id, business_name, ad_owner_email, website_selections
       FROM import_ads
       WHERE EXISTS (
         SELECT 1 FROM jsonb_array_elements(website_selections) sel
         WHERE sel->>'websiteId' = $1
           AND COALESCE((sel->>'isRejected')::boolean, false) = false
           AND ((sel->>'approved')::boolean = true OR (sel->>'confirmed')::boolean = true OR sel->>'status' = 'active')
       )`,
      [websiteId]
    );

    const advertisers = ads.map(ad => {
      const selections = Array.isArray(ad.website_selections)
        ? ad.website_selections
        : JSON.parse(ad.website_selections || '[]');
      const spaces = [...new Set(
        selections
          .filter(s => s.websiteId === websiteId && !s.isRejected && (s.approved === true || s.confirmed === true || s.status === 'active'))
          .flatMap(s => Array.isArray(s.categories) ? s.categories : [])
          .map(catId => categoryNameMap[String(catId)])
          .filter(Boolean)
      )];
      return { adId: ad.id, businessName: ad.business_name, email: ad.ad_owner_email, spaces };
    });

    res.json({ success: true, hasAdvertisers: advertisers.length > 0, advertisers });
  } catch (err) {
    console.error('checkWebsiteAdvertisers error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/admin/users/:userId/ad-spaces/:spaceId/advertiser-check
// ─────────────────────────────────────────────────────────────────────────────
exports.checkAdSpaceAdvertisers = async (req, res) => {
  try {
    const { spaceId } = req.params;

    const { rows: catRows } = await query(`SELECT category_name FROM ad_categories WHERE id = $1::uuid`, [spaceId]);
    const spaceName = catRows[0]?.category_name || null;

    const { rows: ads } = await query(
      `SELECT id, business_name, ad_owner_email
       FROM import_ads
       WHERE EXISTS (
         SELECT 1 FROM jsonb_array_elements(website_selections) sel
         WHERE COALESCE((sel->>'isRejected')::boolean, false) = false
           AND ((sel->>'approved')::boolean = true OR (sel->>'confirmed')::boolean = true OR sel->>'status' = 'active')
           AND EXISTS (
             SELECT 1 FROM jsonb_array_elements_text(sel->'categories') cat_id
             WHERE cat_id = $1
           )
       )`,
      [spaceId]
    );

    const advertisers = ads.map(ad => ({
      adId: ad.id, businessName: ad.business_name, email: ad.ad_owner_email,
      spaces: spaceName ? [spaceName] : [],
    }));

    res.json({ success: true, hasAdvertisers: advertisers.length > 0, advertisers });
  } catch (err) {
    console.error('checkAdSpaceAdvertisers error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /api/admin/users/:userId/websites/:websiteId
// payments/traffic_grants keep historical rows, so their dangling FKs are
// nulled rather than deleted; website_page_views are just analytics events
// and get removed along with the website.
//
// import_ads isn't linked to websites by a foreign key — an ad targets sites
// via the website_selections JSONB array, and one ad can target several
// websites at once. So deleting a website strips just that website's entry
// out of every ad's website_selections; an ad that ends up with no
// selections left (this was its only target) is then deleted outright, same
// as deleteAd below (nulling its wallet_transactions/payment_trackers/
// payments references first so the FK constraints don't block it).
// ─────────────────────────────────────────────────────────────────────────────
// Removes one website, its ad spaces and any ads left with no other target.
// Payment and wallet records are kept, with their links to the website cleared.
async function purgeWebsite(client, websiteId) {
  await client.query(
    `UPDATE payment_trackers SET category_id = NULL
     WHERE category_id IN (SELECT id FROM ad_categories WHERE website_id = $1::uuid)`,
    [websiteId]
  );
  await client.query(
    `DELETE FROM hot_deal_items
     WHERE website_id = $1::uuid
        OR category_id IN (SELECT id FROM ad_categories WHERE website_id = $1::uuid)`,
    [websiteId]
  );
  await client.query(
    `UPDATE payments SET category_id = NULL
     WHERE category_id IN (SELECT id FROM ad_categories WHERE website_id = $1::uuid)`,
    [websiteId]
  );
  await client.query(`UPDATE payments SET website_id = NULL WHERE website_id = $1::uuid`, [websiteId]);
  await client.query(`UPDATE traffic_grants SET website_id = NULL WHERE website_id = $1::uuid`, [websiteId]);
  // website_page_views.website_id is TEXT (not uuid, despite other website_id FKs being uuid)
  await client.query(`DELETE FROM website_page_views WHERE website_id = $1`, [websiteId]);

  const { rows: strippedAds } = await client.query(
    `UPDATE import_ads
     SET website_selections = (
       SELECT COALESCE(jsonb_agg(sel), '[]'::jsonb)
       FROM jsonb_array_elements(website_selections) sel
       WHERE sel->>'websiteId' <> $1
     )
     WHERE EXISTS (
       SELECT 1 FROM jsonb_array_elements(website_selections) sel
       WHERE sel->>'websiteId' = $1
     )
     RETURNING id, website_selections`,
    [websiteId]
  );
  const emptiedAdIds = strippedAds
    .filter(a => {
      const sel = Array.isArray(a.website_selections) ? a.website_selections : JSON.parse(a.website_selections || '[]');
      return sel.length === 0;
    })
    .map(a => a.id);
  if (emptiedAdIds.length) {
    await client.query(`UPDATE payments SET ad_id = NULL WHERE ad_id = ANY($1::uuid[])`, [emptiedAdIds]);
    await client.query(`UPDATE wallet_transactions SET ad_id = NULL WHERE ad_id = ANY($1::uuid[])`, [emptiedAdIds]);
    await client.query(`UPDATE payment_trackers SET ad_id = NULL WHERE ad_id = ANY($1::uuid[])`, [emptiedAdIds]);
    await client.query(`DELETE FROM import_ads WHERE id = ANY($1::uuid[])`, [emptiedAdIds]);
  }

  await client.query(`DELETE FROM ad_categories WHERE website_id = $1::uuid`, [websiteId]);
  await client.query(`DELETE FROM websites WHERE id = $1::uuid`, [websiteId]);
}

exports.deleteWebsite = async (req, res) => {
  const client = await getClient();
  try {
    const { websiteId } = req.params;
    await client.query('BEGIN');

    await purgeWebsite(client, websiteId);

    await client.query('COMMIT');
    res.json({ success: true, message: 'Website, its ad spaces, and any ads left with no other target deleted.' });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('deleteWebsite error:', err);
    res.status(500).json({ success: false, message: err.message });
  } finally {
    client.release();
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /api/admin/users/:userId/ad-spaces/:spaceId
// ─────────────────────────────────────────────────────────────────────────────
exports.deleteAdSpace = async (req, res) => {
  const client = await getClient();
  try {
    const { spaceId } = req.params;
    await client.query('BEGIN');

    await client.query(`UPDATE payments SET category_id = NULL WHERE category_id = $1::uuid`, [spaceId]);
    await client.query(`DELETE FROM ad_categories WHERE id = $1::uuid`, [spaceId]);

    await client.query('COMMIT');
    res.json({ success: true, message: 'Ad space deleted.' });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('deleteAdSpace error:', err);
    res.status(500).json({ success: false, message: err.message });
  } finally {
    client.release();
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /api/admin/users/:userId/ads/:adId
// ─────────────────────────────────────────────────────────────────────────────
exports.deleteAd = async (req, res) => {
  const client = await getClient();
  try {
    const { adId } = req.params;
    await client.query('BEGIN');

    // payments, wallet_transactions, and payment_trackers all reference
    // import_ads(id) with no ON DELETE behavior — every one of them has to be
    // nulled first or the delete below fails with a foreign key violation,
    // paid ad or not.
    await client.query(`UPDATE payments SET ad_id = NULL WHERE ad_id = $1::uuid`, [adId]);
    await client.query(`UPDATE wallet_transactions SET ad_id = NULL WHERE ad_id = $1::uuid`, [adId]);
    await client.query(`UPDATE payment_trackers SET ad_id = NULL WHERE ad_id = $1::uuid`, [adId]);
    await client.query(`DELETE FROM import_ads WHERE id = $1::uuid`, [adId]);

    await client.query('COMMIT');
    res.json({ success: true, message: 'Ad deleted.' });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('deleteAd error:', err);
    res.status(500).json({ success: false, message: err.message });
  } finally {
    client.release();
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// PUT /api/admin/users/:userId/websites/:websiteId/tier
// Admin sets a website's tier directly, no traffic-grant token/email round
// trip needed. Reprices every currently-unpaid ad space on the site to
// match, the same cascade applyGrant already does when a tier is reached via
// the owner-facing grant flow — this is just a second, direct way to land on
// the same tier value.
// ─────────────────────────────────────────────────────────────────────────────
const VALID_TIERS = Object.keys(TIER_PRICES);

exports.setWebsiteTier = async (req, res) => {
  try {
    const { websiteId } = req.params;
    const { tier } = req.body;
    if (!VALID_TIERS.includes(tier)) {
      return res.status(400).json({ success: false, message: `Tier must be one of: ${VALID_TIERS.join(', ')}` });
    }

    await query(
      `UPDATE websites SET traffic_tier = $1, granted_tier_display = $1 WHERE id = $2::uuid`,
      [tier, websiteId]
    );

    const { rows: unpaid } = await query(
      `SELECT * FROM ad_categories
       WHERE website_id = $1::uuid AND (selected_ads IS NULL OR array_length(selected_ads,1) IS NULL)`,
      [websiteId]
    );
    const tierPrices = TIER_PRICES[tier];
    let spacesRepriced = 0;
    for (const s of unpaid) {
      const canonical = SPACE_TYPE_MAP[s.space_type] || s.space_type;
      const newPrice = tierPrices[canonical];
      if (newPrice !== undefined && parseFloat(newPrice) !== parseFloat(s.price)) {
        await query(`UPDATE ad_categories SET price=$1, tier=$2 WHERE id=$3`, [newPrice, tier, s.id]);
        spacesRepriced++;
      }
    }

    res.json({ success: true, message: `Website set to ${tier}.`, tier, spacesRepriced });
  } catch (err) {
    console.error('setWebsiteTier error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// PUT /api/admin/users/:userId/ad-spaces/:spaceId/tier
// Sets ONE ad space's tier independently of its website's tier: the website
// keeps whatever tier it already has, only this one space's price/tier
// changes. Always re-settable, even once a space already has one or more
// ads selected into it (selected_ads is an array — a space can carry
// several ads at once, e.g. in rotation): the space's price is what every
// ad sitting in it is priced against, so reselecting the tier here is meant
// to move all of them to the new tier's price together, not just future ones.
// ─────────────────────────────────────────────────────────────────────────────
exports.setAdSpaceTier = async (req, res) => {
  try {
    const { spaceId } = req.params;
    const { tier } = req.body;
    if (!VALID_TIERS.includes(tier)) {
      return res.status(400).json({ success: false, message: `Tier must be one of: ${VALID_TIERS.join(', ')}` });
    }

    const { rows } = await query(`SELECT * FROM ad_categories WHERE id = $1::uuid`, [spaceId]);
    const space = rows[0];
    if (!space) return res.status(404).json({ success: false, message: 'Ad space not found.' });

    const canonical = SPACE_TYPE_MAP[space.space_type] || space.space_type;
    const newPrice = TIER_PRICES[tier][canonical];
    if (newPrice === undefined) {
      return res.status(400).json({ success: false, message: `No price defined for space type "${space.space_type}" at tier "${tier}".` });
    }

    await query(`UPDATE ad_categories SET price=$1, tier=$2 WHERE id=$3`, [newPrice, tier, spaceId]);
    res.json({ success: true, message: `Ad space set to ${tier}.`, tier, price: newPrice });
  } catch (err) {
    console.error('setAdSpaceTier error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
};
