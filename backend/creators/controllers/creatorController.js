'use strict';

const crypto    = require('crypto');
const dns       = require('dns/promises');
const jwt       = require('jsonwebtoken');

const { query, getClient } = require('../../config/db');
const { fetchYoutubeVideos, fetchLatestYoutubeVideo } = require('../utils/youtubeDataApi');
const Creator = require('../models/Creator');
const Payment = require('../../AdOwner/models/PaymentModel');
const { Wallet } = require('../../AdPromoter/models/walletModel');
const { addSseClient, removeSseClient, broadcastUnreadCount, createNotification } = require('../utils/notificationUtils');
const sendEmailNotification = require('../../controllers/emailService');
const WithdrawalRequest = require('../../AdPromoter/models/WithdrawalModel');
const { getWithdrawalCooldown, getEarningsHold } = require('../../AdPromoter/utils/withdrawalCooldown');
const { getSessionUserId, uploadCreativeToCloudinary, SLOT_TYPES, getPostingEstimate } = require('./adSpaceController');
const { generateFlutterwavePaymentUrl, verifyFlutterwaveTransaction, upsertWallet, generateUniqueTransactionRef } = require('../../AdOwner/controllers/PaymentController');
const { getYoutubeChannelCampaignPricing } = require('../utils/youtubeTierPricing');
const { sanitizeYoutubeMonthlyPrice, youtubePricingSummary } = require('../utils/youtubeCreatorPrice');
const { getActiveCreatorPricingConfig } = require('../utils/creatorPricingConfig');
const { hasEligiblePublicProfileConnection } = require('../utils/publicProfileVisibility');
const { calculateSocialItemPrice, INSTAGRAM_PACKAGES, TIKTOK_PACKAGES } = require('../utils/socialCampaignPricing');
const { resolveCreatorShare } = require('../utils/creatorShare');
const { evaluatePerformance, getCreatorPerformance } = require('../utils/creatorPerformance');
const { fetchLatestTikTokVideo } = require('./tiktokSponsorshipController');
const {
  CREATOR_PRICED_TIKTOK_PACKAGES,
  resolveTikTokPackagePrices,
  defaultTikTokPackagePrices,
  sanitizeTikTokPackagePrices,
  tiktokDefaultTier,
  withYepperFee,
  YEPPER_TIKTOK_FEE_RATE,
} = require('../utils/tiktokPackagePrices');
const { AD_SIZES } = require('../utils/adOverlay');
const {
  shouldBypassProcessingBudget,
} = require('../utils/processingBudget');
const {
  getVideoStudioConfig,
} = require('../utils/videoStudioPolicy');
const {
  evaluateCreatorVideoRequest,
  makeVideoFingerprint,
  releaseVideoJobReservation,
  reserveVideoJobForApproval,
  writeVideoProcessingAudit,
} = require('../utils/videoStudioService');
const { getAdSlots } = require('../utils/videoAdInjector');
const {
  abortVideoMultipartUpload,
  buildMediaConvertInsertableImages,
  buildMediaConvertSettings,
  completeVideoMultipartUpload,
  createOutputDownloadUrl,
  createPartUploadUrl,
  createVideoMultipartUpload,
  getAwsVideoConfig,
  getCompletedVideoSize,
  getMediaConvertJob,
  getMultipartPartCount,
  MULTIPART_PART_SIZE,
  submitMediaConvertJob,
} = require('../utils/awsVideoPipeline');

// ─── JWT helpers ──────────────────────────────────────────────────────────────

const JWT_SECRET = () => {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET environment variable is not set');
  return process.env.JWT_SECRET;
};

function generateCreatorToken(creator) {
  const payload = {
    userId:     String(creator.id),
    email:      creator.email      || undefined,
    name:       creator.full_name  || undefined,
    username:   creator.username   || undefined,
    whatTheyDo: creator.what_they_do || undefined,
  };
  Object.keys(payload).forEach(k => payload[k] === undefined && delete payload[k]);
  return jwt.sign(payload, JWT_SECRET(), { expiresIn: '7d' });
}

function getCreatorId(req) {
  // The main login (app/api/auth/google/callback/route.ts) sets yepper_session
  // as SameSite=Lax, scoped to the frontend's own domain — browsers never send
  // that cross-site to this backend's domain. Direct cross-origin requests
  // (video/image uploads, which can't go through the size-limited Vercel
  // proxy) instead carry the same JWT as an Authorization: Bearer header,
  // sourced from the non-httpOnly yepper_token cookie readable by frontend JS.
  const authHeader = req.headers?.authorization;
  const val = (authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null) || req.cookies?.yepper_session;
  if (!val) return null;
  if (val.split('.').length === 3) {
    try {
      const decoded = jwt.verify(val, JWT_SECRET());
      return decoded.userId || decoded.id || null;
    } catch {
      return null;
    }
  }
  return val; // legacy: raw integer stored as string
}
exports.getCreatorId = getCreatorId;

// ─── SMTP (creators-specific mailer) ─────────────────────────────────────────

const FRONTEND_URL = process.env.FRONTEND_URL || process.env.FRONTEND_ORIGIN || 'http://localhost:3000';
const TIKTOK_CLIENT_KEY = process.env.TIKTOK_CLIENT_KEY;
const TIKTOK_CLIENT_SECRET = process.env.TIKTOK_CLIENT_SECRET;
const TIKTOK_AUTH_URL = process.env.TIKTOK_AUTH_URL || 'https://www.tiktok.com/v2/auth/authorize/';
const TIKTOK_TOKEN_URL = process.env.TIKTOK_TOKEN_URL || 'https://open.tiktokapis.com/v2/oauth/token/';

async function sendEmail(to, subject, html) {
  try {
    const result = await sendEmailNotification(to, subject, html);
    if (result && result.skipped) {
      console.log(`[creators] Skipping email to ${to}: ${result.reason}.`);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[creators] Failed to send email:', err);
    return false;
  }
}

// ─── Website helpers ──────────────────────────────────────────────────────────

function normalizeWebsiteUrl(input) {
  const raw = String(input || '').trim();
  if (!raw) return null;
  const withProtocol = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(withProtocol);
    url.hash = '';
    url.search = '';
    const domain = url.hostname.replace(/^www\./i, '').toLowerCase();
    if (!domain || !domain.includes('.')) return null;
    return { url: url.toString().replace(/\/$/, ''), domain };
  } catch {
    return null;
  }
}

function websiteVerificationRecords(domain, token) {
  return {
    method: 'TXT',
    txtHost: '_yepper',
    txtLookupHost: `_yepper.${domain}`,
    txtValue: `yepper-site-verification=${token}`,
  };
}

async function checkWebsiteExists(url) {
  try {
    let response = await fetch(url, { method: 'HEAD', redirect: 'follow' });
    if (response.ok) return true;
    response = await fetch(url, { method: 'GET', redirect: 'follow' });
    return response.ok;
  } catch {
    return false;
  }
}

async function checkDnsOwnership(domain, token) {
  const records = websiteVerificationRecords(domain, token);
  try {
    const txtRecords = await dns.resolveTxt(records.txtLookupHost);
    const flattened  = txtRecords.map((parts) => parts.join(''));
    if (flattened.includes(records.txtValue)) return { verified: true, method: 'TXT' };
  } catch {}
  return { verified: false, method: null };
}

function secondsToDuration(seconds) {
  if (seconds === null || seconds === undefined || Number.isNaN(Number(seconds))) return null;
  const totalSeconds = Math.max(0, Math.floor(Number(seconds)));
  const hours   = String(Math.floor(totalSeconds / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
  const secs    = String(totalSeconds % 60).padStart(2, '0');
  return `${hours}:${minutes}:${secs}`;
}

function emptyFirstPartyTraffic(domain) {
  return { monthly_visits: 0, pageviews: 0, unique_visitors: 0, bounce_rate: 0, avg_duration: null, top_country: null, domain };
}

async function estimateWebsiteTraffic(domain) {
  return { ...emptyFirstPartyTraffic(domain), mode: 'estimated' };
}

function formatCountdown(targetDate) {
  const target = new Date(targetDate);
  if (Number.isNaN(target.getTime())) return null;
  const diff = target.getTime() - Date.now();
  if (diff <= 0) return '00d 00h 00m';
  const totalMinutes = Math.floor(diff / 60000);
  const days    = Math.floor(totalMinutes / (60 * 24));
  const hours   = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  return `${String(days).padStart(2, '0')}d ${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m`;
}

function normalizeSocialFollowerCount(value) {
  if (value === null || value === undefined || value === '') return 0;
  if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, Math.round(value));
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return 0;
    const numeric = Number(trimmed.replace(/[,\s]/g, ''));
    if (Number.isFinite(numeric)) return Math.max(0, Math.round(numeric));
  }
  if (typeof value === 'object') {
    const nested = value.value ?? value.count ?? value.total ?? value.follower_count ?? value.followers_count ?? value.followerCount ?? value.followers ?? value.data;
    if (nested !== undefined && nested !== null && nested !== value) return normalizeSocialFollowerCount(nested);
  }
  return 0;
}

async function summarizeWebsiteTraffic(creatorId, domain) {
  const result = await query(
    `WITH events AS (
       SELECT * FROM website_traffic_events
       WHERE creator_id = $1 AND created_at >= NOW() - INTERVAL '30 days'
     ),
     sessions AS (
       SELECT session_id,
         COUNT(*) FILTER (WHERE event_type = 'pageview') AS pageviews,
         MAX(duration_seconds) AS duration_seconds,
         MAX(country) FILTER (WHERE country IS NOT NULL AND country != '') AS country
       FROM events GROUP BY session_id
     ),
     top_country AS (
       SELECT country FROM sessions WHERE country IS NOT NULL AND country != ''
       GROUP BY country ORDER BY COUNT(*) DESC LIMIT 1
     )
     SELECT
       COUNT(*)::int AS monthly_visits,
       COALESCE(SUM(pageviews), 0)::int AS pageviews,
       COUNT(*) FILTER (WHERE pageviews = 1)::int AS bounced_visits,
       COALESCE(AVG(NULLIF(duration_seconds, 0)), 0)::float AS avg_duration_seconds,
       (SELECT country FROM top_country) AS top_country,
       (SELECT COUNT(DISTINCT visitor_hash)::int FROM events WHERE visitor_hash IS NOT NULL) AS unique_visitors
     FROM sessions;`,
    [creatorId],
  );
  const row = result.rows[0] || {};
  const monthlyVisits      = Number(row.monthly_visits      || 0);
  const pageviews          = Number(row.pageviews           || 0);
  const bouncedVisits      = Number(row.bounced_visits      || 0);
  const avgDurationSeconds = Number(row.avg_duration_seconds || 0);
  return {
    monthly_visits:  monthlyVisits,
    pageviews,
    unique_visitors: Number(row.unique_visitors || 0),
    bounce_rate:     monthlyVisits > 0 ? Math.round((bouncedVisits / monthlyVisits) * 100) : 0,
    avg_duration:    avgDurationSeconds > 0 ? secondsToDuration(avgDurationSeconds) : null,
    top_country:     row.top_country || null,
    domain,
  };
}

async function buildWebsiteTrafficSnapshot({ creatorId, domain, websiteStatus, websiteTraffic, actualStatsAvailableAt, forceActual = false }) {
  const actualReady    = actualStatsAvailableAt && new Date(actualStatsAvailableAt).getTime() <= Date.now();
  const shouldUseActual = forceActual || actualReady;

  if (websiteStatus !== 'verified') {
    return websiteTraffic?.mode === 'actual'
      ? websiteTraffic
      : { ...emptyFirstPartyTraffic(domain), mode: 'estimated', next_update_at: actualStatsAvailableAt || null, countdown: actualStatsAvailableAt ? formatCountdown(actualStatsAvailableAt) : null };
  }
  if (!shouldUseActual) {
    const estimate = websiteTraffic?.mode === 'estimated' ? websiteTraffic : await estimateWebsiteTraffic(domain);
    return { ...estimate, mode: 'estimated', next_update_at: actualStatsAvailableAt || null, countdown: actualStatsAvailableAt ? formatCountdown(actualStatsAvailableAt) : null };
  }
  const actual = await summarizeWebsiteTraffic(creatorId, domain);
  return { ...actual, mode: 'actual', next_update_at: actualStatsAvailableAt || null, countdown: actualStatsAvailableAt ? formatCountdown(actualStatsAvailableAt) : null };
}

// ─── SSE helpers ──────────────────────────────────────────────────────────────

// SSE clients and notification helpers are in ../utils/notificationUtils.js

// ─── Auth ─────────────────────────────────────────────────────────────────────

exports.googleInitiate = (req, res) => {
  const clientId     = process.env.GOOGLE_CLIENT_ID;
  const redirectUri  = `${req.protocol}://${req.get('host')}/auth/creator/google/callback`;
  if (!clientId) return res.status(500).json({ success: false, message: 'Google OAuth client ID not configured.' });

  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id',     clientId);
  authUrl.searchParams.set('redirect_uri',  redirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope',         'openid email profile');
  authUrl.searchParams.set('access_type',   'online');
  authUrl.searchParams.set('prompt',        'select_account');
  res.redirect(authUrl.toString());
};

exports.googleCallback = async (req, res) => {
  const { code } = req.query;
  if (!code) return res.redirect(`${FRONTEND_URL}/login?error=missing_code`);

  const clientId     = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return res.redirect(`${FRONTEND_URL}/login?error=google_config_missing`);

  const redirectUri = `${req.protocol}://${req.get('host')}/auth/creator/google/callback`;

  try {
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: 'authorization_code' }),
    });
    const tokenData = await tokenResponse.json().catch(() => null);
    if (!tokenData) return res.redirect(`${FRONTEND_URL}/login?error=invalid_token_response`);

    const accessToken = tokenData.access_token;
    if (!accessToken) return res.redirect(`${FRONTEND_URL}/login?error=missing_access_token`);

    const userInfoRes = await fetch(`https://www.googleapis.com/oauth2/v3/userinfo?access_token=${encodeURIComponent(accessToken)}`);
    const userInfo    = await userInfoRes.json().catch(() => null);
    if (!userInfo?.sub) return res.redirect(`${FRONTEND_URL}/login?error=invalid_user_info`);

    const { id: creatorId, isNew } = await Creator.upsertFromGoogle({
      googleId: userInfo.sub,
      email:    userInfo.email    || '',
      fullName: userInfo.name     || '',
      avatar:   userInfo.picture  || '',
    });

    const creator = await Creator.findById(creatorId);
    const token   = generateCreatorToken(creator || { id: creatorId });

    if (isNew) {
      const displayName = userInfo.name || userInfo.email || 'there';
      createNotification(creatorId, 'welcome', 'Welcome to Yepper!',
        `Hey ${displayName.split(' ')[0]}, your creator account is ready. Connect your social accounts and add your website to get started.`,
        { icon: '🎉' }
      ).catch(() => {});
      sendEmail(
        userInfo.email,
        'Welcome to Yepper!',
        `<div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:32px">
          <h2 style="margin:0 0 8px">Welcome to Yepper, ${displayName.split(' ')[0]}!</h2>
          <p style="color:#6b7280">Your creator account is ready. Here's how to get started:</p>
          <ul style="color:#374151;padding-left:20px">
            <li style="margin-bottom:8px">Connect your social media accounts (YouTube, Instagram, etc.)</li>
            <li style="margin-bottom:8px">Add your website to start earning from ad placements</li>
            <li style="margin-bottom:8px">Track your analytics and earnings from the dashboard</li>
          </ul>
          <a href="${FRONTEND_URL}/explore" style="display:inline-block;margin-top:16px;padding:12px 24px;background:#000;color:#fff;text-decoration:none;border-radius:8px;font-weight:600">Go to Dashboard →</a>
        </div>`
      ).catch(() => {});
    }

    // Video/image uploads now go straight from the browser to this backend
    // (a different site than the Vercel frontend), so the cookie has to be
    // SameSite=None+Secure to survive that cross-site request — gating this
    // on NODE_ENV is fragile (depends on Render actually having it set);
    // req.secure (via `trust proxy`) reflects the real scheme reliably.
    res.cookie('yepper_session', token, {
      httpOnly: true,
      secure:   req.secure,
      sameSite: req.secure ? 'none' : 'lax',
      maxAge:   7 * 24 * 60 * 60 * 1000,
      path:     '/',
    });

    if (!creator?.username || !creator?.what_they_do) {
      return res.redirect(`${FRONTEND_URL}/choose-role`);
    }
    return res.redirect(`${FRONTEND_URL}/explore`);
  } catch (err) {
    console.error('[creators] Google OAuth callback error:', err);
    return res.redirect(`${FRONTEND_URL}/login?error=server_error`);
  }
};

exports.getSession = async (req, res) => {
  const creatorId = getCreatorId(req);
  if (!creatorId) return res.json({ success: false, message: 'No session.' });

  const result = await query(
    `SELECT id, google_id, email, full_name, avatar, username, what_they_do,
            website_name, website_url, website_domain, website_status,
            website_icon, website_traffic, website_tracking_started_at,
            website_actual_stats_available_at, website_verified_at
     FROM creators WHERE id = $1 LIMIT 1;`,
    [creatorId],
  );
  if (result.rowCount === 0) return res.json({ success: false, message: 'Session not found.' });

  const user = result.rows[0];
  return res.json({
    success: true,
    data: {
      user: {
        user_uuid:    String(user.id),
        id:           String(user.id),
        google_id:    user.google_id,
        fullname:     user.full_name ?? '',
        email:        user.email,
        username:     user.username ?? undefined,
        what_they_do: user.what_they_do ?? undefined,
        website: {
          name:                     user.website_name   ?? undefined,
          url:                      user.website_url    ?? undefined,
          domain:                   user.website_domain ?? undefined,
          status:                   user.website_status ?? 'not_connected',
          icon:                     user.website_icon   ?? undefined,
          traffic:                  user.website_traffic ?? {},
          tracking_started_at:      user.website_tracking_started_at ?? undefined,
          actual_stats_available_at:user.website_actual_stats_available_at ?? undefined,
          verified_at:              user.website_verified_at ?? undefined,
        },
        avatar: user.avatar ?? undefined,
        status: 'verified',
        role:   'creator',
      },
    },
  });
};

exports.checkUsername = async (req, res) => {
  const raw = String(req.query.username ?? '').trim().toLowerCase();
  if (!raw)              return res.json({ available: false, reason: 'Username is required.' });
  if (raw.length < 3)   return res.json({ available: false, reason: 'Must be at least 3 characters.' });
  if (raw.length > 50)  return res.json({ available: false, reason: 'Must be 50 characters or fewer.' });
  if (!/^[a-z0-9_\.]+$/.test(raw)) return res.json({ available: false, reason: 'Only letters, numbers, _ and . allowed.' });
  if (/^[_\.]/.test(raw) || /[_\.]$/.test(raw)) return res.json({ available: false, reason: 'Cannot start or end with _ or .' });

  const available = await Creator.isUsernameAvailable(raw);
  return res.json({ available, reason: available ? '' : 'Username is already taken.' });
};

exports.logout = (req, res) => {
  res.clearCookie('yepper_session', { path: '/' });
  return res.json({ success: true, message: 'Logged out.' });
};

// ─── Social stats ─────────────────────────────────────────────────────────────

// Google verification for the youtube.readonly scope is still pending, so
// "Connect YouTube" via OAuth shows Google's unverified-app warning to real
// users. Until that clears, creators can add their channel manually instead
// — same social_connections row, just no access_token, so nothing here
// depends on Google's review finishing.
exports.manualConnectSocial = async (req, res) => {
  const session = getCreatorId(req);
  if (!session) return res.status(401).json({ success: false });
  const { provider } = req.params;
  if (!['youtube', 'tiktok'].includes(provider)) {
    return res.status(400).json({ success: false, message: 'Unsupported provider' });
  }
  const { username, followers, avatar } = req.body;
  if (!username || !String(username).trim()) {
    return res.status(400).json({ success: false, message: 'Channel name is required' });
  }
  const channelName = String(username).trim().replace(/^@+/, '');
  const profileUrl = provider === 'tiktok'
    ? `https://www.tiktok.com/@${encodeURIComponent(channelName)}`
    : `https://www.youtube.com/@${encodeURIComponent(channelName)}`;
  try {
    await query(
      `INSERT INTO social_connections (creator_id, provider, username, followers_count, profile_url, avatar_url, access_token, refresh_token, total_views, total_posts)
       VALUES ($1,$2,$3,$4,$5,$6,NULL,NULL,0,0)
       ON CONFLICT (creator_id, provider) DO UPDATE SET
         username=EXCLUDED.username, followers_count=EXCLUDED.followers_count,
         profile_url=EXCLUDED.profile_url, avatar_url=EXCLUDED.avatar_url,
         is_admin_profile=FALSE`,
      [session, provider, channelName, Number(followers) || 0, profileUrl, avatar ? String(avatar).trim() : null],
    );
    if (provider === 'tiktok') await seedTikTokPackagePrices(session);
    return res.json({ success: true });
  } catch (err) {
    console.error('[creators] manualConnectSocial error:', err);
    return res.status(500).json({ success: false, message: 'Failed to save channel' });
  }
};

exports.getSocialStats = async (req, res) => {
  const userUuid = req.query.user_uuid;
  if (!userUuid) return res.status(400).json({ success: false, message: 'user_uuid required' });
  try {
    const result = await query(
      `SELECT provider, username, followers_count, profile_url, avatar_url, connected_at,
              COALESCE(total_views, 0) AS total_views, COALESCE(total_posts, 0) AS total_posts
      FROM social_connections
      WHERE creator_id = $1 AND is_admin_profile = FALSE
      ORDER BY connected_at DESC`,
      [userUuid],
    );
    const data = result.rows.map(r => ({
      provider:  r.provider,
      username:  String(r.username || '').replace(/^@+/, ''),
      followers: normalizeSocialFollowerCount(r.followers_count),
      avatar:    r.avatar_url || '',
      channelUrl: r.profile_url || '',
      analysis: {
        total_views:      Number(r.total_views  || 0),
        total_posts:      Number(r.total_posts  || 0),
        engagement_score: '0',
        predicted_reach:  0,
        predicted_likes:  0,
        recommendation:   '',
        ai_review:        '',
        growth_trend:     'steady',
      },
    }));
    return res.json({ success: true, data });
  } catch (err) {
    console.error('[creators] /api/social/stats error:', err);
    return res.status(500).json({ success: false, message: 'Failed to fetch social stats' });
  }
};

exports.getSocialVideoStats = async (req, res) => {
  const { provider, user_uuid } = req.query;
  if (!provider || !user_uuid) return res.status(400).json({ success: false, message: 'provider and user_uuid required' });
  try {
    const result = await query(
      `SELECT * FROM (
         SELECT DISTINCT ON (COALESCE(video_url, title))
           title,
           views,
           likes,
           0 AS comments,
           published_at,
           thumbnail_url AS thumbnail,
           video_url     AS url
         FROM social_video_stats
         WHERE creator_id = $1 AND provider = $2
         ORDER BY COALESCE(video_url, title), published_at DESC NULLS LAST, id DESC
       ) deduped
       ORDER BY published_at DESC NULLS LAST
       LIMIT 5`,
      [user_uuid, provider],
    );
    return res.json({ success: true, data: result.rows });
  } catch (err) {
    console.error('[creators] /api/social/video-stats error:', err);
    return res.status(500).json({ success: false, message: 'Failed to fetch video stats' });
  }
};

function normalizeTikTokMediaKit(profile) {
  if (!profile || typeof profile !== 'object') return null;
  const postsPerWeek = Number(profile.postsPerWeek);
  const sponsoredPostsPerMonth = Number(profile.sponsoredPostsPerMonth);
  if (!Number.isInteger(postsPerWeek) || postsPerWeek < 1 || postsPerWeek > 100) return null;
  if (!Number.isInteger(sponsoredPostsPerMonth) || sponsoredPostsPerMonth < 0 || sponsoredPostsPerMonth > 100) return null;
  const validPackageCodes = new Set(TIKTOK_PACKAGES.map((item) => item.code));
  const enabledPackages = Array.isArray(profile.enabledPackages)
    ? [...new Set(profile.enabledPackages.filter((code) => validPackageCodes.has(code)))]
    : [...validPackageCodes];
  return { postsPerWeek, sponsoredPostsPerMonth, enabledPackages };
}

// A newly connected TikTok account starts with the pricing-sheet defaults for
// its follower tier. Never overwrites prices the creator has already set.
async function seedTikTokPackagePrices(creatorId) {
  const result = await query(
    `SELECT followers_count FROM social_connections
     WHERE creator_id = $1 AND provider = 'tiktok' AND (tiktok_profile -> 'packagePrices') IS NULL`,
    [creatorId],
  );
  if (!result.rowCount) return;
  await query(
    `UPDATE social_connections
     SET tiktok_profile = jsonb_set(COALESCE(tiktok_profile, '{}'::jsonb), '{packagePrices}', $1::jsonb, true)
     WHERE creator_id = $2 AND provider = 'tiktok' AND (tiktok_profile -> 'packagePrices') IS NULL`,
    [JSON.stringify(defaultTikTokPackagePrices(result.rows[0].followers_count)), creatorId],
  );
}

// What a TikTok account charges per package (1-month price, RWF). Image Post
// uses Yepper's default unless a mock creator has a custom rate.
function tiktokPricingSummary(profile, followers) {
  const saved = profile?.packagePrices && typeof profile.packagePrices === 'object' ? profile.packagePrices : {};
  const packagePrices = resolveTikTokPackagePrices(profile, followers);
  const adminPackagePrices = profile?.adminPackagePrices && typeof profile.adminPackagePrices === 'object'
    ? profile.adminPackagePrices
    : {};
  return {
    // What the creator earns per month (what they typed)…
    packagePrices,
    // …and what brands see and pay: + Yepper's 5% fee.
    advertiserPackagePrices: Object.fromEntries(Object.entries(packagePrices).map(([code, value]) => [code, withYepperFee(value)])),
    yepperFeeRate: YEPPER_TIKTOK_FEE_RATE,
    defaultPackagePrices: defaultTikTokPackagePrices(followers),
    adminPackagePrices,
    customizedPackages: CREATOR_PRICED_TIKTOK_PACKAGES.filter((code) => Number.isInteger(Number(saved[code])) && saved[code] !== undefined),
    priceTier: tiktokDefaultTier(followers).name,
    followers: Number(followers || 0),
  };
}
exports.tiktokPricingSummary = tiktokPricingSummary;

/** Writes validated package prices into a TikTok account's profile. */
async function saveTikTokPackagePrices(creatorId, input, { mockOnly = false } = {}) {
  const { prices, error } = sanitizeTikTokPackagePrices(input);
  if (error) return { status: 400, body: { success: false, message: error } };
  let customImagePrice = {};
  if (input.advertiser_image_post !== undefined && input.advertiser_image_post !== null && input.advertiser_image_post !== '') {
    const raw = input.advertiser_image_post;
    const parsed = typeof raw === 'number' ? raw : (/^\d{1,9}$/.test(String(raw).trim()) ? Number(raw) : NaN);
    if (!Number.isSafeInteger(parsed) || parsed < 500 || parsed > 50_000_000) {
      return { status: 400, body: { success: false, message: 'Image post price must be between RWF 500 and RWF 50,000,000' } };
    }
    customImagePrice = { advertiser_image_post: parsed };
  }
  const result = await query(
    `UPDATE social_connections sc
     SET tiktok_profile = jsonb_set(
       jsonb_set(COALESCE(sc.tiktok_profile, '{}'::jsonb), '{packagePrices}', $1::jsonb, true),
       '{adminPackagePrices}',
       COALESCE(sc.tiktok_profile->'adminPackagePrices', '{}'::jsonb) || $2::jsonb,
       true
     )
     FROM creators c
     WHERE c.id = sc.creator_id AND sc.creator_id = $3 AND sc.provider = 'tiktok'
       ${mockOnly ? 'AND c.is_mock = TRUE' : ''}
     RETURNING sc.tiktok_profile, sc.followers_count`,
    [JSON.stringify(prices), JSON.stringify(customImagePrice), creatorId],
  );
  if (!result.rowCount) {
    return { status: 404, body: { success: false, message: mockOnly ? 'Manually added TikTok profile not found' : 'TikTok is not connected' } };
  }
  return {
    status: 200,
    body: { success: true, data: tiktokPricingSummary(result.rows[0].tiktok_profile, result.rows[0].followers_count) },
  };
}
exports.saveTikTokPackagePrices = saveTikTokPackagePrices;

// POST /api/social/tiktok/package-prices — the signed-in creator sets their own prices.
exports.updateTikTokPackagePrices = async (req, res) => {
  const creatorId = getCreatorId(req);
  if (!creatorId) return res.status(401).json({ success: false, message: 'Log in to update your TikTok prices' });
  try {
    const { status, body } = await saveTikTokPackagePrices(creatorId, req.body?.packagePrices);
    return res.status(status).json(body);
  } catch (err) {
    console.error('[creators] updateTikTokPackagePrices error:', err);
    return res.status(500).json({ success: false, message: 'Failed to save TikTok prices' });
  }
};

// ── YouTube: the creator sets their own monthly price ─────────────────────
// Stored in the YouTube row's profile JSON (tiktok_profile column) as
// monthlyPrice. Brands see it + 5%; the creator earns exactly this.
async function saveYoutubeMonthlyPrice(creatorId, input, { mockOnly = false } = {}) {
  const { price, error } = sanitizeYoutubeMonthlyPrice(input);
  if (error) return { status: 400, body: { success: false, message: error } };
  const result = await query(
    `UPDATE social_connections sc
     SET tiktok_profile = jsonb_set(COALESCE(sc.tiktok_profile, '{}'::jsonb), '{monthlyPrice}', to_jsonb($1::int), true)
     FROM creators c
     WHERE c.id = sc.creator_id AND sc.creator_id = $2 AND sc.provider = 'youtube'
       ${mockOnly ? 'AND c.is_mock = TRUE' : ''}
     RETURNING sc.tiktok_profile, sc.followers_count`,
    [price, creatorId],
  );
  if (!result.rowCount) {
    return { status: 404, body: { success: false, message: mockOnly ? 'Mock YouTube channel not found' : 'YouTube is not connected' } };
  }
  const pricingConfig = await getActiveCreatorPricingConfig();
  return {
    status: 200,
    body: { success: true, data: youtubePricingSummary(result.rows[0].tiktok_profile, result.rows[0].followers_count, pricingConfig) },
  };
}
exports.saveYoutubeMonthlyPrice = saveYoutubeMonthlyPrice;

// GET /api/social/youtube/pricing
exports.getYoutubePricing = async (req, res) => {
  const creatorId = getCreatorId(req);
  if (!creatorId) return res.status(401).json({ success: false, message: 'Log in to view your YouTube price' });
  try {
    const result = await query(
      `SELECT tiktok_profile, followers_count FROM social_connections WHERE creator_id = $1 AND provider = 'youtube' LIMIT 1`,
      [creatorId],
    );
    if (!result.rowCount) return res.status(404).json({ success: false, message: 'YouTube is not connected' });
    const pricingConfig = await getActiveCreatorPricingConfig();
    return res.json({
      success: true,
      data: youtubePricingSummary(result.rows[0].tiktok_profile, result.rows[0].followers_count, pricingConfig),
    });
  } catch (err) {
    console.error('[creators] getYoutubePricing error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load YouTube price' });
  }
};

// GET /api/social/instagram/pricing
exports.getInstagramPricing = async (req, res) => {
  const creatorId = getCreatorId(req);
  if (!creatorId) return res.status(401).json({ success: false, message: 'Log in to view your Instagram prices' });
  try {
    const result = await query(
      `SELECT followers_count FROM social_connections WHERE creator_id = $1 AND provider = 'instagram' LIMIT 1`,
      [creatorId],
    );
    if (!result.rowCount) return res.status(404).json({ success: false, message: 'Instagram is not connected' });

    const followers = normalizeSocialFollowerCount(result.rows[0].followers_count);
    const pricingConfig = await getActiveCreatorPricingConfig();
    const performance = await getCreatorPerformance(creatorId, 'instagram', followers, pricingConfig);
    const packages = INSTAGRAM_PACKAGES.map((item) => {
      const price = calculateSocialItemPrice({
        platform: 'instagram',
        creatorId,
        audienceCount: followers,
        packageCode: item.code,
        performanceMultiplier: performance.multiplier,
        pricingConfig,
      });
      return { ...item, price: price.monthlyPrice, tier: price.tier };
    });

    return res.json({
      success: true,
      data: { followers, priceTier: packages[0]?.tier ?? null, packages },
    });
  } catch (err) {
    console.error('[creators] getInstagramPricing error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load Instagram prices' });
  }
};

// POST /api/social/youtube/pricing — { monthlyPrice }
exports.updateYoutubePricing = async (req, res) => {
  const creatorId = getCreatorId(req);
  if (!creatorId) return res.status(401).json({ success: false, message: 'Log in to update your YouTube price' });
  try {
    const { status, body } = await saveYoutubeMonthlyPrice(creatorId, req.body?.monthlyPrice);
    return res.status(status).json(body);
  } catch (err) {
    console.error('[creators] updateYoutubePricing error:', err);
    return res.status(500).json({ success: false, message: 'Failed to save YouTube price' });
  }
};

exports.getTikTokProfile = async (req, res) => {
  const creatorId = getCreatorId(req);
  if (!creatorId) return res.status(401).json({ success: false, message: 'Log in to view your TikTok profile' });

  try {
    const result = await query(
      `SELECT tiktok_profile, followers_count FROM social_connections WHERE creator_id = $1 AND provider = 'tiktok' LIMIT 1`,
      [creatorId],
    );
    if (!result.rowCount) return res.status(404).json({ success: false, message: 'TikTok is not connected' });
    const row = result.rows[0];
    return res.json({
      success: true,
      data: {
        ...(normalizeTikTokMediaKit(row.tiktok_profile) || {}),
        ...tiktokPricingSummary(row.tiktok_profile, row.followers_count),
      },
    });
  } catch (err) {
    console.error('[creators] getTikTokProfile error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load TikTok profile' });
  }
};

exports.updateTikTokProfile = async (req, res) => {
  const creatorId = getCreatorId(req);
  if (!creatorId) return res.status(401).json({ success: false, message: 'Log in to update your TikTok profile' });

  const postsPerWeek = Number(req.body?.postsPerWeek);
  const sponsoredPostsPerMonth = Number(req.body?.sponsoredPostsPerMonth);
  const enabledPackages = req.body?.enabledPackages;

  if (!Number.isInteger(postsPerWeek) || postsPerWeek < 1 || postsPerWeek > 100) {
    return res.status(400).json({ success: false, message: 'Posts per week must be between 1 and 100' });
  }
  if (!Number.isInteger(sponsoredPostsPerMonth) || sponsoredPostsPerMonth < 0 || sponsoredPostsPerMonth > 100) {
    return res.status(400).json({ success: false, message: 'Sponsored posts per month must be between 0 and 100' });
  }
  if (!Array.isArray(enabledPackages) || enabledPackages.some((code) => !TIKTOK_PACKAGES.some((item) => item.code === code))) {
    return res.status(400).json({ success: false, message: 'Choose valid TikTok packages to enable' });
  }

  const profile = { postsPerWeek, sponsoredPostsPerMonth, enabledPackages: [...new Set(enabledPackages)] };
  try {
    // Merge, so saving capacity/packages never wipes the creator's prices.
    const result = await query(
      `UPDATE social_connections SET tiktok_profile = COALESCE(tiktok_profile, '{}'::jsonb) || $1::jsonb
       WHERE creator_id = $2 AND provider = 'tiktok' RETURNING tiktok_profile`,
      [JSON.stringify(profile), creatorId],
    );
    if (!result.rowCount) return res.status(404).json({ success: false, message: 'TikTok is not connected' });
    return res.json({ success: true, data: result.rows[0].tiktok_profile });
  } catch (err) {
    console.error('[creators] updateTikTokProfile error:', err);
    return res.status(500).json({ success: false, message: 'Failed to save TikTok profile' });
  }
};

// GET /api/creators/public — public, no auth. Powers the marketing homepage:
// every creator with a connected YouTube channel, plus their most recent videos.
async function getCreatorPostingFrequency(creatorId) {
  const postsRes = await query(
    `SELECT posted_at
     FROM ad_video_posts
     WHERE creator_id = $1 AND provider = 'youtube'
       AND posted_at >= NOW() - INTERVAL '90 days'
     ORDER BY posted_at ASC`,
    [creatorId],
  );

  const timestamps = (postsRes.rows || [])
    .map((row) => new Date(row.posted_at).getTime())
    .filter((value) => Number.isFinite(value));

  if (timestamps.length >= 5) {
    const gaps = [];
    for (let i = 1; i < timestamps.length; i += 1) {
      const gapDays = (timestamps[i] - timestamps[i - 1]) / 86_400_000;
      if (gapDays > 0) gaps.push(gapDays);
    }
    if (gaps.length) {
      const averageDaysBetweenPosts = gaps.reduce((sum, value) => sum + value, 0) / gaps.length;
      const rounded = Number((Math.round(averageDaysBetweenPosts * 10) / 10).toFixed(1));
      return {
        count: timestamps.length,
        averageDaysBetweenPosts: rounded,
        label: rounded <= 1.2 ? 'Posts daily' : `Posts roughly every ${rounded} days`,
        isEstimated: false,
        hasHistory: true,
      };
    }
  }

  const creatorRes = await query(
    `SELECT posting_pace_days FROM creators WHERE id = $1`,
    [creatorId],
  );
  const selfReported = Number(creatorRes.rows[0]?.posting_pace_days || 0);
  if (selfReported > 0) {
    const safeValue = Number(Math.max(1, selfReported).toFixed(1));
    return {
      count: timestamps.length,
      averageDaysBetweenPosts: safeValue,
      label: `Posts roughly every ${safeValue} days (estimated)`,
      isEstimated: true,
      hasHistory: false,
    };
  }

  return {
    count: timestamps.length,
    averageDaysBetweenPosts: 30,
    label: 'Not enough posting history yet',
    isEstimated: true,
    hasHistory: false,
  };
}

exports.setPostingPace = async (req, res) => {
  const creatorId = getCreatorId(req);
  if (!creatorId) return res.status(401).json({ success: false, message: 'Log in to set posting pace' });

  const pace = String(req.body?.postingPace || '').trim();
  const valid = ['daily', 'every_few_days', 'weekly', 'irregular'].includes(pace);
  if (!valid) return res.status(400).json({ success: false, message: 'Invalid posting pace' });

  try {
    await query(
      `UPDATE social_connections
       SET posting_pace = $1
       WHERE creator_id = $2 AND provider = 'youtube'`,
      [pace, creatorId],
    );

    return res.json({ success: true, postingPace: pace });
  } catch (err) {
    console.error('[creators] setPostingPace error:', err);
    return res.status(500).json({ success: false, message: 'Failed to save posting pace' });
  }
};

exports.createAdCampaign = async (req, res) => {
  const advertiserId = getSessionUserId(req);
  if (!advertiserId) return res.status(401).json({ success: false, message: 'Log in to start a campaign' });

  const { creatorId } = req.params;
  const rawPackageMonths = Number(req.body?.package_months ?? req.body?.packageMonths ?? req.body?.packageLength ?? 3);
  const requestedTotalInsertions = Number(req.body?.total_insertions ?? req.body?.totalInsertions ?? 0);
  const { slotType, adSize } = req.body;

  if (!SLOT_TYPES.includes(slotType)) return res.status(400).json({ success: false, message: 'Invalid slot type' });
  if (!req.file) return res.status(400).json({ success: false, message: 'No ad image uploaded' });
  if (![1, 3, 6].includes(rawPackageMonths)) return res.status(400).json({ success: false, message: 'Invalid package length' });

  try {
    const postingEstimate = await getPostingEstimate(creatorId);
    const packageMonths = rawPackageMonths;
    const packageDays = packageMonths * 30;
    const baseEstimate = postingEstimate.estimates
      ? Number(postingEstimate.estimates[packageDays] ?? Math.floor(packageDays / Math.max(postingEstimate.avgDaysBetweenPosts || 1, 1)))
      : packageMonths;

    const subsRes = await query(
      `SELECT followers_count, tiktok_profile FROM social_connections WHERE creator_id = $1 AND provider = 'youtube' LIMIT 1`,
      [creatorId],
    );
    const subscribers = Number(subsRes.rows[0]?.followers_count || 0);
    const pricingConfig = await getActiveCreatorPricingConfig();
    const performance = await getCreatorPerformance(creatorId, 'youtube', subscribers, pricingConfig);
    const channelCampaignPricing = getYoutubeChannelCampaignPricing(
      subscribers, packageMonths, pricingConfig, performance.multiplier, subsRes.rows[0]?.tiktok_profile,
    );
    if (!channelCampaignPricing) {
      return res.status(400).json({ success: false, message: 'Invalid YouTube package' });
    }
    const totalInsertions = Number.isFinite(requestedTotalInsertions) && requestedTotalInsertions > 0
      ? Math.max(1, Math.round(requestedTotalInsertions))
      : baseEstimate;
    if (!totalInsertions || totalInsertions < 1) {
      return res.status(400).json({ success: false, message: 'Posting estimate is too low to create a campaign' });
    }
    const totalCost = channelCampaignPricing.totalCost;
    const advertiser = await Creator.findById(advertiserId);
    const wallet = await Wallet.findByOwner(String(advertiserId), 'advertiser');
    const walletBalance = wallet ? parseFloat(wallet.balance) : 0;
    const walletToUse = Math.min(walletBalance, totalCost);
    const remainingAmount = totalCost - walletToUse;
    const creatorShare = resolveCreatorShare({
      creatorId,
      sourceCreatorId: req.body?.source_creator_id,
      creatorShare: pricingConfig.creatorShare,
      ownLinkCreatorShare: pricingConfig.ownLinkCreatorShare,
    });
    const creatorEarnings = Math.round(totalCost * creatorShare);
    const yepperCut = totalCost - creatorEarnings;
    const imageUrl = await uploadCreativeToCloudinary(req.file);
    const adType = 'squeezeback';
    const durationBand = '30 seconds';
    const amountPerInsertion = totalCost / totalInsertions;
    const packageCode = `month_${packageMonths}`;
    const tx_ref = generateUniqueTransactionRef('yt_campaign_flw', advertiserId, `${creatorId}_${slotType}_${packageMonths}`);
    const expiresAt = new Date(Date.now() + (packageDays * 24 * 60 * 60 * 1000));

    const client = await getClient();
    let campaignId = null;
    let claimId = null;
    try {
      await client.query('BEGIN');

      const campaignRes = await client.query(
        `INSERT INTO ad_campaigns (
           creator_id, advertiser_id, slot_type, total_insertions, fulfilled_insertions,
           amount_total, amount_per_insertion, currency, status, expires_at,
           tx_ref, payment_status, business_categories, business_category_other
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'active',$9,$10,'pending','[]'::jsonb,NULL)
         RETURNING id`,
        [creatorId, String(advertiserId), slotType, totalInsertions, 0, totalCost, amountPerInsertion, 'RWF', expiresAt.toISOString(), tx_ref],
      );
      campaignId = campaignRes.rows[0].id;

      const claimColumns = `creator_id, advertiser_id, slot_type, image_url, ad_type, ad_size,
         duration_band, tier, amount, creator_earnings, yepper_cut, currency,
         business_categories, business_category_other, tx_ref, campaign_id`;
      const claimRes = await client.query(
        `INSERT INTO youtube_ad_claims (${claimColumns}, payment_status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'pending') RETURNING id`,
        [creatorId, String(advertiserId), slotType, imageUrl, adType, AD_SIZES.includes(adSize) ? adSize : 'medium', durationBand, channelCampaignPricing.tier, totalCost, creatorEarnings, yepperCut, 'RWF', JSON.stringify([]), null, tx_ref, campaignId],
      );
      claimId = claimRes.rows[0].id;

      if (remainingAmount <= 0.01) {
        if (walletToUse > 0) {
          await client.query(
            `UPDATE wallets SET balance = balance - $1, total_spent = total_spent + $1, last_updated = NOW() WHERE id = $2`,
            [walletToUse, wallet.id],
          );
        }
        if (creatorEarnings > 0) {
          await upsertWallet(client, String(creatorId), 'webOwner', null, creatorEarnings, creatorEarnings, 0);
        }
        await client.query(`UPDATE ad_campaigns SET payment_status = 'paid', updated_at = NOW() WHERE id = $1`, [campaignId]);
        await client.query(`UPDATE youtube_ad_claims SET payment_status = 'paid' WHERE id = $1`, [claimId]);
        await client.query('COMMIT');

        await Payment.create({
          paymentId: tx_ref, tx_ref, advertiserId: String(advertiserId), webOwnerId: String(creatorId),
          amount: totalCost, currency: 'RWF', status: 'successful',
          walletApplied: walletToUse, amountPaid: 0,
          paymentMethod: 'wallet_only',
          metadata: { kind: 'youtube_campaign', claimId, campaignId, creatorId, slotType, adSize, durationBand, adType, tier: channelCampaignPricing.tier, creatorEarnings, yepperCut, totalInsertions, packageMonths, packageCode, source: postingEstimate.source },
          paidAt: new Date(),
        });

        return res.status(200).json({ success: true, allPaid: true, tier: channelCampaignPricing.tier, totalCost, walletApplied: walletToUse, totalInsertions, packageMonths, data: { slotType, imageUrl, adType, adSize, campaignId, expiresAt: expiresAt.toISOString() } });
      }

      await client.query('COMMIT');
      const paymentUrl = await generateFlutterwavePaymentUrl({
        tx_ref, amount: remainingAmount,
        redirectPath: '/youtube-payment-callback',
        customer: { email: advertiser?.email, name: advertiser?.full_name || 'Advertiser' },
        customizations: { description: `YouTube Squeezeback campaign — ${slotType} (${packageMonths} months)` },
      });

      await Payment.create({
        paymentId: tx_ref, tx_ref, advertiserId: String(advertiserId), webOwnerId: String(creatorId),
        amount: totalCost, currency: 'RWF', status: 'pending',
        flutterwaveData: { paymentUrl }, walletApplied: walletToUse,
        amountPaid: remainingAmount,
        paymentMethod: walletToUse > 0 ? 'wallet_hybrid' : 'flutterwave',
        metadata: { kind: 'youtube_campaign', claimId, campaignId, creatorId, slotType, adSize, durationBand, adType, tier: channelCampaignPricing.tier, creatorEarnings, yepperCut, totalInsertions, packageMonths, packageCode, source: postingEstimate.source },
      });

      return res.status(200).json({ success: true, allPaid: false, tier: channelCampaignPricing.tier, totalCost, walletApplied: walletToUse, amountPaid: remainingAmount, paymentUrl, tx_ref, totalInsertions, packageMonths, data: { slotType, imageUrl, adType, adSize, campaignId, expiresAt: expiresAt.toISOString() } });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ success: false, message: 'That ad space was just claimed by someone else' });
    console.error('[creatorController] createAdCampaign error:', err);
    return res.status(500).json({ success: false, message: 'Failed to start campaign' });
  }
};

exports.getPublicCreators = async (req, res) => {
  try {
    const pricingConfig = await getActiveCreatorPricingConfig();
    const result = await query(
      `SELECT
         c.id, c.username AS profile_username, c.full_name AS creator_name, c.avatar AS creator_avatar,
         c.what_they_do, c.is_mock, c.accepts_payments,
         sc.provider, sc.username AS channel_name, sc.profile_url AS channel_url,
         sc.avatar_url AS platform_avatar, sc.followers_count AS subscribers, sc.is_admin_profile,
         sc.tiktok_profile, sc.last_public_video_refresh_at,
         COALESCE(sc.total_views, 0) AS total_views,
         COALESCE(v.videos, '[]'::json) AS videos
       FROM creators c
       JOIN social_connections sc ON sc.creator_id = c.id
         AND sc.provider IN ('youtube', 'tiktok', 'instagram')
         AND (sc.provider <> 'instagram' OR c.public_profile_enabled = TRUE)
       LEFT JOIN LATERAL (
         SELECT json_agg(t ORDER BY t.published_at DESC NULLS LAST) AS videos FROM (
           SELECT * FROM (
             SELECT DISTINCT ON (COALESCE(video_url, title))
               title, views, likes, published_at,
               thumbnail_url AS thumbnail, video_url AS url, embed_url AS "embedUrl"
             FROM social_video_stats
             WHERE creator_id = c.id AND provider = sc.provider
             ORDER BY COALESCE(video_url, title), published_at DESC NULLS LAST, id DESC
           ) deduped
           ORDER BY published_at DESC NULLS LAST
           LIMIT 12
         ) t
       ) v ON true
       ORDER BY sc.followers_count DESC NULLS LAST, c.created_at DESC
       LIMIT 60`,
    );

    let refreshedVideoCount = 0;
    const data = await Promise.all(result.rows.map(async (r) => {
      const followers = normalizeSocialFollowerCount(r.subscribers);
      const tiktokProfile = normalizeTikTokMediaKit(r.tiktok_profile);
      const platformName = String(r.channel_name || '').trim();
      let videos = Array.isArray(r.videos) ? r.videos : [];
      const lastRefreshAt = r.last_public_video_refresh_at ? new Date(r.last_public_video_refresh_at).getTime() : 0;
      const isCacheStale = !lastRefreshAt || lastRefreshAt < Date.now() - 6 * 60 * 60 * 1000;

      if (!r.is_mock && refreshedVideoCount < 12 && isCacheStale && (r.provider === 'youtube' || r.provider === 'tiktok')) {
        refreshedVideoCount += 1;
        try {
          const latest = r.provider === 'tiktok'
            ? await fetchLatestTikTokVideo(String(r.id))
            : await fetchLatestYoutubeVideo(String(r.id));
          if (latest?.url) {
            await query(
              `INSERT INTO social_video_stats
                 (creator_id, provider, title, views, likes, published_at, thumbnail_url, video_url, embed_url)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
               ON CONFLICT (creator_id, provider, video_url) WHERE video_url IS NOT NULL DO UPDATE SET
                 title=EXCLUDED.title, views=EXCLUDED.views, likes=EXCLUDED.likes,
                 published_at=EXCLUDED.published_at, thumbnail_url=EXCLUDED.thumbnail_url,
                 embed_url=EXCLUDED.embed_url, fetched_at=NOW()`,
              [r.id, r.provider, latest.title || '', latest.views || 0, latest.likes || 0,
                latest.published_at ? new Date(latest.published_at) : null, latest.thumbnail || null,
                latest.url, latest.embedUrl || null],
            );
            videos = [
              latest,
              ...videos.filter((video) => video.url !== latest.url),
            ].slice(0, 12);
          }
        } catch (err) {
          console.error(`[creators] Latest ${r.provider} video refresh failed (non-fatal):`, err?.message);
        } finally {
          await query(
            `UPDATE social_connections SET last_public_video_refresh_at = NOW()
             WHERE creator_id = $1 AND provider = $2`,
            [r.id, r.provider],
          ).catch((err) => console.error(`[creators] ${r.provider} video refresh timestamp failed:`, err?.message));
        }
      }

      const publicVideos = videos.slice(0, 6).map((video) => ({
        title: video.title || '',
        views: Number(video.views || 0),
        likes: Number(video.likes || 0),
        published_at: video.published_at || null,
        thumbnail: video.thumbnail || null,
        url: video.url || null,
        embedUrl: video.embedUrl || null,
      }));
      const performanceVideos = videos.map((video) => ({
        ...video,
        publishedAt: video.publishedAt || video.published_at,
      }));
      const performance = evaluatePerformance(performanceVideos, followers, r.provider, pricingConfig);
      const channelHandle = platformName.replace(/^@+/, '');
      const startingPrice = r.provider === 'youtube'
        ? calculateSocialItemPrice({
          platform: 'youtube',
          audienceCount: followers,
          packageCode: 'youtube_video',
          performanceMultiplier: performance.multiplier,
          pricingConfig,
          youtubeProfile: r.tiktok_profile,
        }).monthlyPrice
        : r.provider === 'tiktok'
        ? Math.min(...(tiktokProfile?.enabledPackages?.length ? tiktokProfile.enabledPackages : TIKTOK_PACKAGES.map((item) => item.code))
          .map((code) => calculateSocialItemPrice({
            platform: 'tiktok',
            audienceCount: followers,
            packageCode: code,
            performanceMultiplier: performance.multiplier,
            pricingConfig,
            tiktokProfile: r.tiktok_profile,
          }).monthlyPrice))
        : Math.min(...INSTAGRAM_PACKAGES.map((item) => calculateSocialItemPrice({
          platform: 'instagram',
          audienceCount: followers,
          packageCode: item.code,
          performanceMultiplier: performance.multiplier,
          pricingConfig,
          tiktokProfile: r.tiktok_profile,
        }).monthlyPrice));
      return {
        id:          String(r.id),
        profileUsername: hasEligiblePublicProfileConnection(r.is_mock, [r])
          ? r.profile_username || String(r.id)
          : null,
        creatorName: r.creator_name || null,
        creatorAvatar: r.creator_avatar || null,
        provider:    r.provider || 'youtube',
        isPartnerChannel: r.provider === 'youtube' && Boolean(r.is_mock),
        acceptsPayments: !r.is_mock || Boolean(r.accepts_payments),
        username:    channelHandle,
        name:        channelHandle || (r.provider === 'youtube' ? 'YouTube channel' : r.provider === 'tiktok' ? 'TikTok profile' : 'Instagram profile'),
        avatar:      r.platform_avatar || null,
        whatTheyDo:  r.what_they_do || null,
        channelName: channelHandle,
        channelUrl:  r.channel_url || null,
        tiktokProfile: r.provider === 'tiktok' ? tiktokProfile : null,
        subscribers: followers,
        followers,
        startingPrice,
        totalViews:  Number(r.total_views || 0),
        performance: {
          level: performance.level,
          multiplier: performance.multiplier,
          medianViews: performance.medianViews,
          medianViewsToAudience: performance.medianViewsToFollowers,
          eligibleVideoCount: performance.eligibleVideoCount,
          evaluable: performance.evaluable,
        },
        videos:      publicVideos,
      };
    }));

    return res.json({ success: true, data });
  } catch (err) {
    console.error('[creators] /api/creators/public error:', err);
    return res.status(500).json({ success: false, message: 'Failed to fetch creators' });
  }
};

exports.disconnectSocial = async (req, res) => {
  const session = getCreatorId(req);
  if (!session) return res.status(401).json({ success: false });
  try {
    await query(`DELETE FROM social_connections WHERE creator_id=$1 AND provider=$2`, [session, req.params.provider]);
    return res.json({ success: true });
  } catch (err) {
    console.error('[creators] disconnect error:', err);
    return res.status(500).json({ success: false });
  }
};

exports.refreshSocialStats = async (req, res) => {
  const session = getCreatorId(req);
  if (!session) return res.status(401).json({ success: false });
  const { provider } = req.params;

  if (!['youtube', 'tiktok'].includes(provider)) return res.json({ success: false, message: 'Unsupported provider' });

  try {
    const conn = await query(
      `SELECT access_token, refresh_token, access_token_expires_at
       FROM social_connections WHERE creator_id=$1 AND provider=$2 LIMIT 1`,
      [session, provider],
    );
    if (!conn.rowCount) return res.json({ success: false, message: 'Not connected' });

    let { access_token: token, refresh_token: refreshToken } = conn.rows[0];

    if (provider === 'tiktok') {
      if (!token) return res.json({ success: false, message: 'TikTok is not connected with OAuth' });
      const savedExpiry = conn.rows[0].access_token_expires_at;
      if (refreshToken && (!savedExpiry || new Date(savedExpiry).getTime() <= Date.now() + 60_000)) {
        const refreshRes = await fetch(TIKTOK_TOKEN_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_key: TIKTOK_CLIENT_KEY,
            client_secret: TIKTOK_CLIENT_SECRET,
            grant_type: 'refresh_token',
            refresh_token: refreshToken,
          }),
        });
        const refreshData = await refreshRes.json().catch(() => null);
        if (refreshRes.ok && refreshData?.access_token) {
          token = refreshData.access_token;
          refreshToken = refreshData.refresh_token || refreshToken;
          await query(
            `UPDATE social_connections
             SET access_token = $1, refresh_token = $2,
                 access_token_expires_at = CASE WHEN $3::numeric > 0 THEN NOW() + ($3::text || ' seconds')::interval ELSE NULL END
             WHERE creator_id = $4 AND provider = 'tiktok'`,
            [token, refreshToken, Number(refreshData.expires_in || 0), session],
          );
        }
      }

      const profileRes = await fetch(
        'https://open.tiktokapis.com/v2/user/info/?fields=open_id,username,display_name,avatar_url,avatar_url_100,avatar_large_url,profile_deep_link,follower_count,video_count',
        { headers: { Authorization: `Bearer ${token}` } },
      );
      const profileData = await profileRes.json().catch(() => null);
      const tiktokUser = profileData?.data?.user || profileData?.data || null;
      if (!profileRes.ok || !tiktokUser || profileData?.error?.code !== 'ok') {
        console.error('[creators] TikTok profile refresh failed:', profileData?.error?.message || profileRes.status);
        return res.status(502).json({ success: false, message: 'Could not refresh TikTok profile data' });
      }

      const profileDeepLink = String(tiktokUser.profile_deep_link || '');
      const linkedUsername = profileDeepLink.match(/\/@([^/?]+)/)?.[1];
      const username = String(tiktokUser.username || linkedUsername || tiktokUser.display_name || '').trim().replace(/^@+/, '');
      const avatar = tiktokUser.avatar_large_url || tiktokUser.avatar_url || tiktokUser.avatar_url_100 || null;
      const followerValue = tiktokUser.follower_count;
      const followers = followerValue === undefined || followerValue === null
        ? null
        : normalizeSocialFollowerCount(followerValue);
      const postsValue = tiktokUser.video_count;
      const totalPosts = postsValue === undefined || postsValue === null
        ? null
        : normalizeSocialFollowerCount(postsValue);
      const profileUrl = profileDeepLink || (username ? `https://www.tiktok.com/@${encodeURIComponent(username)}` : null);
      await query(
        `UPDATE social_connections
         SET username = COALESCE(NULLIF($1, ''), username),
             followers_count = COALESCE($2, followers_count),
             avatar_url = COALESCE(NULLIF($3, ''), avatar_url),
             profile_url = COALESCE(NULLIF($4, ''), profile_url),
             total_posts = COALESCE($5, total_posts)
         WHERE creator_id = $6 AND provider = 'tiktok'`,
        [username, followers, avatar, profileUrl, totalPosts, session],
      );
      return res.json({ success: true });
    }

    const fetchChannel = async (t) => {
      try {
        const r = await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&mine=true', {
          headers: { Authorization: `Bearer ${t}` },
        });
        if (r.status !== 200) return null;
        return r.json().catch(() => null);
      } catch { return null; }
    };

    let channelData = await fetchChannel(token);

    // Access token expired — try to refresh
    if (!channelData?.items?.[0] && refreshToken) {
      const clientId     = process.env.YOUTUBE_CLIENT_ID;
      const clientSecret = process.env.YOUTUBE_CLIENT_SECRET;
      if (clientId && clientSecret) {
        const refreshRes  = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refreshToken, client_id: clientId, client_secret: clientSecret }),
        });
        const refreshData = await refreshRes.json().catch(() => null);
        if (refreshData?.access_token) {
          token = refreshData.access_token;
          await query(`UPDATE social_connections SET access_token=$1 WHERE creator_id=$2 AND provider=$3`, [token, session, provider]);
          channelData = await fetchChannel(token);
        }
      }
    }

    const channel = channelData?.items?.[0];
    if (!channel) return res.json({ success: false, message: 'Could not refresh channel data' });

    await query(
      `UPDATE social_connections SET followers_count=$1, total_views=$2, total_posts=$3, username=$4 WHERE creator_id=$5 AND provider=$6`,
      [Number(channel.statistics?.subscriberCount || 0), Number(channel.statistics?.viewCount || 0),
       Number(channel.statistics?.videoCount || 0), channel.snippet?.title || '', session, provider],
    );

    // Refresh last 5 videos — read the channel's uploads playlist directly rather than
    // search.list, which can lag behind for just-published videos (search indexing delay).
    try {
      const uploadsPlaylistId = channel.contentDetails?.relatedPlaylists?.uploads;
      const playlistRes  = uploadsPlaylistId
        ? await fetch(`https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&playlistId=${uploadsPlaylistId}&maxResults=5`, { headers: { Authorization: `Bearer ${token}` } })
        : null;
      const playlistData = playlistRes ? await playlistRes.json().catch(() => null) : null;
      const videoIds   = (playlistData?.items || []).map((it) => it.contentDetails?.videoId).filter(Boolean);
      if (videoIds.length) {
        const vidsRes  = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${videoIds.join(',')}`, { headers: { Authorization: `Bearer ${token}` } });
        const vidsData = await vidsRes.json().catch(() => null);
        if (Array.isArray(vidsData?.items)) {
          for (const v of vidsData.items) {
            await query(
              `INSERT INTO social_video_stats (creator_id, provider, title, views, likes, published_at, thumbnail_url, video_url)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
               ON CONFLICT (creator_id, provider, video_url) WHERE video_url IS NOT NULL DO UPDATE SET
                 title=EXCLUDED.title, views=EXCLUDED.views, likes=EXCLUDED.likes,
                 published_at=EXCLUDED.published_at, thumbnail_url=EXCLUDED.thumbnail_url, fetched_at=NOW()`,
              [session, 'youtube', v.snippet?.title || '', Number(v.statistics?.viewCount || 0),
               Number(v.statistics?.likeCount || 0),
               v.snippet?.publishedAt ? new Date(v.snippet.publishedAt) : null,
               v.snippet?.thumbnails?.default?.url || '', `https://youtu.be/${v.id}`],
            );
          }
          // Keep only the 5 most recent videos per creator/provider
          await query(
            `DELETE FROM social_video_stats WHERE creator_id=$1 AND provider=$2
             AND id NOT IN (SELECT id FROM social_video_stats WHERE creator_id=$1 AND provider=$2 ORDER BY published_at DESC NULLS LAST, id DESC LIMIT 5)`,
            [session, 'youtube'],
          );
        }
      }
    } catch (err) {
      console.error('[creators] Video refresh error (non-fatal):', err);
    }

    return res.json({ success: true });
  } catch (err) {
    console.error('[creators] refreshSocialStats error:', err);
    return res.status(500).json({ success: false });
  }
};

// ─── Notifications ────────────────────────────────────────────────────────────

exports.getNotifications = async (req, res) => {
  const session = getCreatorId(req);
  if (!session) return res.status(401).json({ success: false, message: 'Not authenticated' });
  try {
    const limit  = Math.min(parseInt(req.query.limit)  || 20, 100);
    const offset = Math.max(parseInt(req.query.offset) || 0,  0);
    const [result, countResult] = await Promise.all([
      query(
        `SELECT id, type, title, body, meta, is_read, created_at
         FROM notifications WHERE creator_id = $1
         ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
        [session, limit, offset],
      ),
      query(
        `SELECT COUNT(*)::int AS unread FROM notifications WHERE creator_id = $1 AND is_read = false`,
        [session],
      ),
    ]);
    return res.json({ success: true, data: result.rows, meta: { unread: countResult.rows[0]?.unread ?? 0 } });
  } catch (err) {
    console.error('[creators] /api/notifications error:', err);
    return res.status(500).json({ success: false, message: 'Failed to fetch notifications' });
  }
};

exports.markNotificationsRead = async (req, res) => {
  const session = getCreatorId(req);
  if (!session) return res.status(401).json({ success: false, message: 'Not authenticated' });
  try {
    const { id } = req.body;
    if (id) {
      await query(`UPDATE notifications SET is_read=true WHERE id=$1 AND creator_id=$2`, [id, session]);
    } else {
      await query(`UPDATE notifications SET is_read=true WHERE creator_id=$1 AND is_read=false`, [session]);
    }
    broadcastUnreadCount(session).catch(() => {});
    return res.json({ success: true });
  } catch (err) {
    console.error('[creators] mark-read error:', err);
    return res.status(500).json({ success: false });
  }
};

exports.deleteNotification = async (req, res) => {
  const session = getCreatorId(req);
  if (!session) return res.status(401).json({ success: false, message: 'Not authenticated' });
  try {
    await query(`DELETE FROM notifications WHERE id=$1 AND creator_id=$2`, [req.params.id, session]);
    broadcastUnreadCount(session).catch(() => {});
    return res.json({ success: true });
  } catch (err) {
    console.error('[creators] delete notification error:', err);
    return res.status(500).json({ success: false });
  }
};

exports.notificationsStream = (req, res) => {
  const session = getCreatorId(req);
  if (!session) return res.status(401).end();

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const creatorId = session;
  addSseClient(creatorId, res);
  broadcastUnreadCount(creatorId);
  req.on('close', () => removeSseClient(creatorId, res));
};

// ─── Website ─────────────────────────────────────────────────────────────────

exports.getWebsite = async (req, res) => {
  const session = getCreatorId(req);
  if (!session) return res.status(401).json({ success: false, message: 'Not authenticated' });
  try {
    const data = await Creator.getWebsite(session);
    if (!data) return res.status(404).json({ success: false, message: 'Creator not found' });
    return res.json({ success: true, data });
  } catch (err) {
    console.error('[creators] GET /api/website error:', err);
    return res.status(500).json({ success: false });
  }
};

exports.startWebsite = async (req, res) => {
  const session = getCreatorId(req);
  if (!session) return res.status(401).json({ success: false, message: 'Not authenticated' });

  const { websiteUrl, websiteName } = req.body;
  const normalized = normalizeWebsiteUrl(websiteUrl);
  if (!normalized) return res.status(400).json({ success: false, message: 'Invalid website URL' });

  try {
    const token   = crypto.randomBytes(32).toString('hex');
    const records = websiteVerificationRecords(normalized.domain, token);

    await query(
      `UPDATE creators SET
         website_url=$2, website_domain=$3, website_name=$4,
         website_status='pending', website_verification_token=$5,
         website_verification_method=$6, website_verification_host=$7,
         website_verification_value=$8, updated_at=NOW()
       WHERE id=$1`,
      [session, normalized.url, normalized.domain, websiteName || normalized.domain,
       token, records.method, records.txtHost, records.txtValue],
    );
    return res.json({ success: true, data: { ...records, token } });
  } catch (err) {
    console.error('[creators] POST /api/website/start error:', err);
    return res.status(500).json({ success: false });
  }
};

exports.verifyWebsite = async (req, res) => {
  const session = getCreatorId(req);
  if (!session) return res.status(401).json({ success: false, message: 'Not authenticated' });
  try {
    const result = await query(
      `SELECT website_domain, website_verification_token FROM creators WHERE id=$1 LIMIT 1`,
      [session],
    );
    if (result.rowCount === 0) return res.status(404).json({ success: false });

    const { website_domain: domain, website_verification_token: token } = result.rows[0];
    if (!domain || !token) return res.status(400).json({ success: false, message: 'No verification pending' });

    const check = await checkDnsOwnership(domain, token);
    if (!check.verified) return res.json({ success: false, verified: false, message: 'DNS TXT record not found yet' });

    const trackingToken   = crypto.randomBytes(16).toString('hex');
    const trackingStartedAt = new Date();
    const actualStatsAt   = new Date(trackingStartedAt.getTime() + 30 * 24 * 60 * 60 * 1000);

    await query(
      `UPDATE creators SET
         website_status='verified', website_verification_method=$2,
         website_tracking_token=$3, website_tracking_started_at=$4,
         website_actual_stats_available_at=$5, website_verified_at=NOW(), updated_at=NOW()
       WHERE id=$1`,
      [session, check.method, trackingToken, trackingStartedAt, actualStatsAt],
    );
    return res.json({ success: true, verified: true });
  } catch (err) {
    console.error('[creators] POST /api/website/verify error:', err);
    return res.status(500).json({ success: false });
  }
};

exports.refreshTraffic = async (req, res) => {
  const session = getCreatorId(req);
  if (!session) return res.status(401).json({ success: false, message: 'Not authenticated' });
  try {
    const result = await query(
      `SELECT website_domain, website_status, website_traffic, website_actual_stats_available_at
       FROM creators WHERE id=$1 LIMIT 1`,
      [session],
    );
    if (result.rowCount === 0) return res.status(404).json({ success: false });

    const creator  = result.rows[0];
    const snapshot = await buildWebsiteTrafficSnapshot({
      creatorId:              session,
      domain:                 creator.website_domain,
      websiteStatus:          creator.website_status,
      websiteTraffic:         creator.website_traffic,
      actualStatsAvailableAt: creator.website_actual_stats_available_at,
      forceActual:            true,
    });
    await query(`UPDATE creators SET website_traffic=$2, updated_at=NOW() WHERE id=$1`, [session, JSON.stringify(snapshot)]);
    return res.json({ success: true, data: snapshot });
  } catch (err) {
    console.error('[creators] traffic refresh error:', err);
    return res.status(500).json({ success: false });
  }
};

exports.deleteWebsite = async (req, res) => {
  const session = getCreatorId(req);
  if (!session) return res.status(401).json({ success: false, message: 'Not authenticated' });
  try {
    await Creator.clearWebsite(session);
    return res.json({ success: true });
  } catch (err) {
    console.error('[creators] DELETE /api/website error:', err);
    return res.status(500).json({ success: false });
  }
};

exports.connectWebsite = async (req, res) => {
  const session = getCreatorId(req);
  if (!session) return res.status(401).json({ success: false, message: 'Not authenticated' });

  const { websiteUrl, websiteName } = req.body;
  const normalized = normalizeWebsiteUrl(websiteUrl);
  if (!normalized) return res.status(400).json({ success: false, message: 'Invalid URL' });

  try {
    await query(
      `UPDATE creators SET website_url=$2, website_domain=$3, website_name=$4,
         website_status='pending', updated_at=NOW() WHERE id=$1`,
      [session, normalized.url, normalized.domain, websiteName || normalized.domain],
    );
    return res.json({ success: true, data: { url: normalized.url, domain: normalized.domain } });
  } catch (err) {
    console.error('[creators] /api/website/connect error:', err);
    return res.status(500).json({ success: false });
  }
};

// ─── Adsense bridge ───────────────────────────────────────────────────────────

exports.getHandoffData = async (req, res) => {
  const { token } = req.params;
  try {
    const result = await query(
      `SELECT ah.*, c.website_domain, c.website_url, c.full_name, c.email
       FROM adsense_handoffs ah
       JOIN creators c ON c.id = ah.creator_id
       WHERE ah.handoff_token = $1 AND ah.status = 'active' LIMIT 1`,
      [token],
    );
    if (result.rowCount === 0) return res.status(404).json({ success: false, message: 'Handoff not found or expired' });
    return res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    console.error('[creators] handoff data error:', err);
    return res.status(500).json({ success: false });
  }
};

exports.adsenseProceed = async (req, res) => {
  const session = getCreatorId(req);
  if (!session) return res.status(401).json({ success: false, message: 'Not authenticated' });
  try {
    const creatorResult = await query(`SELECT website_domain FROM creators WHERE id=$1 LIMIT 1`, [session]);
    if (creatorResult.rowCount === 0) return res.status(404).json({ success: false });

    const handoffToken = crypto.randomBytes(32).toString('hex');
    await query(
      `INSERT INTO adsense_handoffs (creator_id, website_domain, handoff_token) VALUES ($1,$2,$3)`,
      [session, creatorResult.rows[0].website_domain, handoffToken],
    );

    const ADSENSE_FRONTEND = process.env.THIRD_PARTY_WEBSITE_URL || `${FRONTEND_URL}/adsense`;
    return res.json({ success: true, redirect: `${ADSENSE_FRONTEND}?handoff=${handoffToken}` });
  } catch (err) {
    console.error('[creators] adsense proceed error:', err);
    return res.status(500).json({ success: false });
  }
};

exports.redeemHandoff = async (req, res) => {
  const { token } = req.params;
  try {
    const result = await query(
      `UPDATE adsense_handoffs SET status='used', used_at=NOW()
       WHERE handoff_token=$1 AND status='active' RETURNING *`,
      [token],
    );
    if (result.rowCount === 0) return res.status(404).json({ success: false, message: 'Invalid or expired handoff token' });
    return res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    console.error('[creators] adsense handoff redeem error:', err);
    return res.status(500).json({ success: false });
  }
};

// ─── Social OAuth ─────────────────────────────────────────────────────────────

exports.socialConnect = (req, res) => {
  const { provider }  = req.params;
  const { user_uuid } = req.query;
  const backendUrl    = process.env.BACKEND_URL || `${req.protocol}://${req.get('host')}`;

  if (provider === 'youtube') {
    const clientId    = process.env.YOUTUBE_CLIENT_ID;
    const redirectUri = `${backendUrl}/api/connect/youtube/callback`;
    if (!clientId) return res.status(500).json({ error: 'YouTube client ID not configured' });

    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.searchParams.set('client_id',     clientId);
    authUrl.searchParams.set('redirect_uri',  redirectUri);
    authUrl.searchParams.set('response_type', 'code');
    // Read-only: Yepper never posts/manages videos on a creator's channel.
    // They publish the ad-injected video themselves and confirm it back to
    // us (see postAdVideo/confirmAdVideoPost) — this scope only powers the
    // optional "connect YouTube" channel stats shown on their profile.
    authUrl.searchParams.set('scope',         'https://www.googleapis.com/auth/youtube.readonly');
    authUrl.searchParams.set('access_type',   'offline');
    // Google only issues a refresh_token on a user's first consent for this app+scope —
    // without forcing the consent screen again, a reconnect can silently come back with
    // no refresh_token, leaving the connection stuck once the access token expires.
    authUrl.searchParams.set('prompt',        'consent');
    authUrl.searchParams.set('state',         user_uuid || '');
    return res.redirect(authUrl.toString());
  }

  if (provider === 'tiktok') {
    const clientId    = TIKTOK_CLIENT_KEY;
    const redirectUri = process.env.TIKTOK_CALLBACK_URL || `${backendUrl}/api/connect/tiktok/callback`;
    if (!clientId || !TIKTOK_CLIENT_SECRET) {
      const message = 'TikTok connection is not configured on this server.';
      return res.status(503).json({ success: false, error: message, message });
    }

    const authUrl = new URL(TIKTOK_AUTH_URL);
    authUrl.searchParams.set('client_key', clientId);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('scope', 'user.info.basic,user.info.profile,user.info.stats,video.list');
    authUrl.searchParams.set('state', user_uuid || '');
    return res.redirect(authUrl.toString());
  }

  return res.status(400).json({ error: `Unsupported provider: ${provider}` });
};

exports.socialConnectCallback = async (req, res) => {
  const { provider }    = req.params;
  const { code, state } = req.query;
  // Prefer state (set by the proxy), but fall back to server-side session cookie if present.
  const userUuidFromState = state;
  const userUuid = userUuidFromState || getCreatorId(req) || null;
  const backendUrl      = process.env.BACKEND_URL || `${req.protocol}://${req.get('host')}`;

  if (provider === 'youtube') {
    const clientId     = process.env.YOUTUBE_CLIENT_ID;
    const clientSecret = process.env.YOUTUBE_CLIENT_SECRET;
    const redirectUri  = `${backendUrl}/api/connect/youtube/callback`;

    if (!clientId || !clientSecret) {
      return res.redirect(`${FRONTEND_URL}/oauth-callback?error=config_missing`);
    }

    // Validate userUuid is a usable integer ID before any DB work
    const parsedId = parseInt(userUuid, 10);
    if (!userUuid || isNaN(parsedId)) {
      console.error('[creators] YouTube callback: invalid or missing creator ID in state', { userUuid });
      return res.redirect(`${FRONTEND_URL}/oauth-callback?error=session_missing`);
    }
    const creatorId = String(parsedId);

    try {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: 'authorization_code' }),
      });
      const tokenData = await tokenRes.json().catch(() => null);
      if (!tokenData || !tokenData.access_token) {
        console.error('[creators] YouTube token exchange failed', { tokenData });
        return res.redirect(`${FRONTEND_URL}/oauth-callback?error=token_error`);
      }

      const channelRes  = await fetch(`https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&mine=true`, { headers: { Authorization: `Bearer ${tokenData.access_token}` } });
      const channelData = await channelRes.json().catch(() => null);
      const channel     = channelData?.items?.[0];

      if (!channel) {
        console.error('[creators] YouTube channel fetch failed', { channelData });
        return res.redirect(`${FRONTEND_URL}/oauth-callback?error=channel_missing`);
      }

      const avatarUrl = channel.snippet?.thumbnails?.high?.url || channel.snippet?.thumbnails?.default?.url || '';

      await query(
        `INSERT INTO social_connections (creator_id, provider, username, followers_count, profile_url, avatar_url, access_token, refresh_token, total_views, total_posts, platform_user_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         ON CONFLICT (creator_id, provider) DO UPDATE SET
           username=EXCLUDED.username, followers_count=EXCLUDED.followers_count,
           profile_url=EXCLUDED.profile_url, avatar_url=EXCLUDED.avatar_url,
           access_token=EXCLUDED.access_token, refresh_token=EXCLUDED.refresh_token,
           platform_user_id=EXCLUDED.platform_user_id,
           total_views=EXCLUDED.total_views, total_posts=EXCLUDED.total_posts,
           connected_at=NOW(), is_admin_profile=FALSE`,
        [creatorId, 'youtube', channel.snippet?.title || '', Number(channel.statistics?.subscriberCount || 0),
         `https://youtube.com/channel/${channel.id}`, avatarUrl, tokenData.access_token, tokenData.refresh_token || null,
         Number(channel.statistics?.viewCount || 0), Number(channel.statistics?.videoCount || 0), channel.id],
      );

      const channelName = channel.snippet?.title || 'your channel';
      const subscribers = Number(channel.statistics?.subscriberCount || 0).toLocaleString();
      createNotification(creatorId, 'social_connected', 'YouTube Connected',
        `${channelName} connected successfully — ${subscribers} subscribers`,
        { provider: 'youtube', channel_id: channel.id, channel_name: channelName }
      ).catch(() => {});

      // Fetch latest 5 videos and store basic stats so frontend can show estimates immediately.
      // Reads the channel's uploads playlist directly rather than search.list, which can lag
      // behind for just-published videos (search indexing delay) — common right after connect.
      try {
        const uploadsPlaylistId = channel.contentDetails?.relatedPlaylists?.uploads;
        const playlistRes = uploadsPlaylistId
          ? await fetch(`https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&playlistId=${uploadsPlaylistId}&maxResults=5`, {
              headers: { Authorization: `Bearer ${tokenData.access_token}` },
            })
          : null;
        const playlistData = playlistRes ? await playlistRes.json().catch(() => null) : null;
        const videoIds = (playlistData?.items || []).map((it) => it.contentDetails?.videoId).filter(Boolean);
        if (videoIds.length) {
          const vidsRes = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${videoIds.join(',')}`, {
            headers: { Authorization: `Bearer ${tokenData.access_token}` },
          });
          const vidsData = await vidsRes.json().catch(() => null);
          if (Array.isArray(vidsData?.items)) {
            for (const v of vidsData.items) {
              await query(
                `INSERT INTO social_video_stats (creator_id, provider, title, views, likes, published_at, thumbnail_url, video_url)
                 VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
                 ON CONFLICT (creator_id, provider, video_url) DO UPDATE SET
                   title=EXCLUDED.title, views=EXCLUDED.views, likes=EXCLUDED.likes,
                   published_at=EXCLUDED.published_at, thumbnail_url=EXCLUDED.thumbnail_url, fetched_at=NOW()`,
                [creatorId, 'youtube', v.snippet?.title || '', Number(v.statistics?.viewCount || 0),
                 Number(v.statistics?.likeCount || 0),
                 v.snippet?.publishedAt ? new Date(v.snippet.publishedAt) : null,
                 v.snippet?.thumbnails?.default?.url || '', `https://youtu.be/${v.id}`],
              );
            }
            // Keep only the 5 most recent videos per creator/provider
            await query(
              `DELETE FROM social_video_stats WHERE creator_id=$1 AND provider=$2
               AND id NOT IN (SELECT id FROM social_video_stats WHERE creator_id=$1 AND provider=$2 ORDER BY published_at DESC NULLS LAST, id DESC LIMIT 5)`,
              [creatorId, 'youtube'],
            );
          }
        }
      } catch (err) {
        console.error('[creators] Failed to fetch/store youtube videos (non-fatal):', err);
      }

      return res.redirect(`${FRONTEND_URL}/oauth-callback?success=youtube`);
    } catch (err) {
      console.error('[creators] YouTube callback error:', err && err.stack ? err.stack : err);
      return res.redirect(`${FRONTEND_URL}/oauth-callback?error=server_error`);
    }
  }

  if (provider === 'tiktok') {
    const clientId     = TIKTOK_CLIENT_KEY;
    const clientSecret = TIKTOK_CLIENT_SECRET;
    const redirectUri  = process.env.TIKTOK_CALLBACK_URL || `${backendUrl}/api/connect/tiktok/callback`;

    if (!clientId || !clientSecret) {
      return res.redirect(`${FRONTEND_URL}/oauth-callback?error=config_missing`);
    }

    const parsedId = parseInt(userUuid, 10);
    if (!userUuid || isNaN(parsedId)) {
      console.error('[creators] TikTok callback: invalid or missing creator ID in state', { userUuid });
      return res.redirect(`${FRONTEND_URL}/oauth-callback?error=session_missing`);
    }
    const creatorId = String(parsedId);

    try {
      const form = new URLSearchParams({
        client_key: clientId,
        client_secret: clientSecret,
        code: String(code || ''),
        grant_type: 'authorization_code',
        redirect_uri: redirectUri,
      });
      if (req.query.code_verifier) form.set('code_verifier', String(req.query.code_verifier));

      const tokenRes = await fetch(TIKTOK_TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form,
      });
      const tokenData = await tokenRes.json().catch(() => null);
      if (!tokenData || !tokenData.access_token) {
        console.error('[creators] TikTok token exchange failed', {
          status: tokenRes.status,
          redirectUri,
          tokenData,
          gaveClientKey: !!clientId,
          gaveClientSecret: !!clientSecret,
        });
        return res.redirect(`${FRONTEND_URL}/oauth-callback?error=token_error`);
      }

      const userRes = await fetch('https://open.tiktokapis.com/v2/user/info/?fields=open_id,union_id,username,display_name,avatar_url,avatar_url_100,avatar_large_url,profile_deep_link,follower_count,following_count,likes_count,video_count', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const userData = await userRes.json().catch(() => null);
      const tiktokUser = userData?.data?.user || userData?.data || null;
      const profileDeepLink = String(tiktokUser?.profile_deep_link || '');
      const linkedUsername = profileDeepLink.match(/\/@([^/?]+)/)?.[1];
      const username = String(tiktokUser?.username || linkedUsername || tiktokUser?.display_name || tiktokUser?.nickname || `creator-${creatorId}`).trim().replace(/^@+/, '');
      const profileUrl = tiktokUser?.profile_url || profileDeepLink || `https://www.tiktok.com/@${encodeURIComponent(username)}`;
      const avatarUrl = tiktokUser?.avatar_large_url || tiktokUser?.avatar_url || tiktokUser?.avatar_url_100 || '';
      const followers = normalizeSocialFollowerCount(
        tiktokUser?.follower_count ??
        tiktokUser?.followers_count ??
        tiktokUser?.followerCount ??
        tiktokUser?.stats?.follower_count ??
        tiktokUser?.stats?.followers_count ??
        tiktokUser?.stats?.followerCount ??
        0,
      );

      await query(
        `INSERT INTO social_connections (creator_id, provider, username, followers_count, profile_url, avatar_url, access_token, refresh_token, total_views, total_posts, access_token_expires_at, platform_user_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,CASE WHEN $11::numeric > 0 THEN NOW() + ($11::text || ' seconds')::interval ELSE NULL END,$12)
         ON CONFLICT (creator_id, provider) DO UPDATE SET
           username=EXCLUDED.username, followers_count=EXCLUDED.followers_count,
           profile_url=EXCLUDED.profile_url, avatar_url=EXCLUDED.avatar_url,
           access_token=EXCLUDED.access_token, refresh_token=EXCLUDED.refresh_token,
           access_token_expires_at=EXCLUDED.access_token_expires_at,
           platform_user_id=EXCLUDED.platform_user_id,
           total_views=EXCLUDED.total_views, total_posts=EXCLUDED.total_posts,
           connected_at=NOW(), is_admin_profile=FALSE`,
        [creatorId, 'tiktok', String(username).trim(), followers, profileUrl, avatarUrl, tokenData.access_token || null, tokenData.refresh_token || null, 0, 0, Number(tokenData.expires_in || 0), tiktokUser?.open_id || tiktokUser?.union_id || null],
      );
      await seedTikTokPackagePrices(creatorId).catch((err) => console.error('[creators] TikTok price seeding failed:', err?.message));

      try {
        const videosUrl = new URL('https://open.tiktokapis.com/v2/video/list/');
        videosUrl.searchParams.set('fields', 'id,title,video_description,create_time,cover_image_url,share_url,embed_link,view_count,like_count,comment_count');
        const videosRes = await fetch(videosUrl, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${tokenData.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ max_count: 1 }),
        });
        const videosData = await videosRes.json().catch(() => null);
        const latestVideo = videosData?.data?.videos?.[0];
        if (videosRes.ok && videosData?.error?.code === 'ok' && latestVideo?.id) {
          const videoUrl = latestVideo.share_url || `https://www.tiktok.com/@${encodeURIComponent(String(username).replace(/^@/, ''))}/video/${latestVideo.id}`;
          await query(
            `INSERT INTO social_video_stats (creator_id, provider, title, views, likes, published_at, thumbnail_url, video_url, embed_url)
             VALUES ($1,'tiktok',$2,$3,$4,$5,$6,$7,$8)
             ON CONFLICT (creator_id, provider, video_url) WHERE video_url IS NOT NULL DO UPDATE SET
               title=EXCLUDED.title, views=EXCLUDED.views, likes=EXCLUDED.likes,
               published_at=EXCLUDED.published_at, thumbnail_url=EXCLUDED.thumbnail_url,
               embed_url=EXCLUDED.embed_url, fetched_at=NOW()`,
            [creatorId, latestVideo.title || latestVideo.video_description || '', Number(latestVideo.view_count || 0), Number(latestVideo.like_count || 0),
              latestVideo.create_time ? new Date(Number(latestVideo.create_time) * 1000) : null,
              latestVideo.cover_image_url || '', videoUrl, latestVideo.embed_link || null],
          );
        } else if (!videosRes.ok || videosData?.error?.code !== 'ok') {
          console.warn('[creators] TikTok video.list did not return a current video:', videosData?.error?.message || videosRes.status);
        }
      } catch (err) {
        console.error('[creators] TikTok current video fetch failed (non-fatal):', err?.message);
      }

      createNotification(creatorId, 'social_connected', 'TikTok Connected',
        `${String(username).trim()} connected successfully`,
        { provider: 'tiktok', channel_name: String(username).trim(), profile_url: profileUrl }
      ).catch(() => {});

      return res.redirect(`${FRONTEND_URL}/oauth-callback?success=tiktok`);
    } catch (err) {
      console.error('[creators] TikTok callback error:', err && err.stack ? err.stack : err);
      return res.redirect(`${FRONTEND_URL}/oauth-callback?error=server_error`);
    }
  }

  return res.redirect(`${FRONTEND_URL}/oauth-callback?error=unsupported_provider`);
};

// ─── Ad Video Posts ───────────────────────────────────────────────────────────

const fs = require('fs');
const os = require('os');
const path = require('path');
const https = require('https');
const { memLog } = require('../utils/adOverlay');
const { renderVideoWithCloudinary } = require('../utils/videoCloudinary');

const TRACKING_PREFIXES = { youtube: 'YT', instagram: 'IG', facebook: 'FB', tiktok: 'TT' };

function trackingCode(provider, num) {
  const prefix = TRACKING_PREFIXES[provider] || provider.toUpperCase().slice(0, 2);
  return `#YPR-${prefix}-${String(num).padStart(3, '0')}`;
}

function escapeEmailHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

async function sendAdVideoJobEmail(job, outcome) {
  const ready = outcome === 'ready';
  const sentColumn = ready ? 'ready_email_sent_at' : 'failure_email_sent_at';
  const claimedColumn = ready ? 'ready_email_claimed_at' : 'failure_email_claimed_at';
  const status = ready ? 'done' : 'error';
  const claim = await query(
    `UPDATE ad_video_jobs
     SET ${claimedColumn}=NOW()
     WHERE id=$1 AND status=$2 AND ${sentColumn} IS NULL
       AND (${claimedColumn} IS NULL OR ${claimedColumn} < NOW() - INTERVAL '5 minutes')
     RETURNING id`,
    [job.id, status],
  );
  if (!claim.rowCount) return;

  try {
    const creatorResult = await query(
      `SELECT email, full_name FROM creators WHERE id=$1`,
      [job.creator_id],
    );
    const creator = creatorResult.rows[0];
    if (!creator?.email) {
      console.error(`[creators] adVideoJob#${job.id} email notification skipped: creator email is unavailable`);
      return;
    }

    const dashboardUrl = new URL('/connect-accounts', FRONTEND_URL).toString();
    const name = escapeEmailHtml(creator.full_name || 'creator');
    const readyEmail = ready
      ? `<p>Your processed video is ready to download from your Yepper dashboard. Add the tracking code <strong>${escapeEmailHtml(job.result?.trackingCode || '')}</strong> to the video description when you publish.</p>`
      : '<p>We could not finish processing your video. Open the video job in Yepper to see the status and next steps.</p>';
    const sent = await sendEmail(
      creator.email,
      ready ? 'Your Yepper video is ready' : 'Your Yepper video could not be processed',
      `<p>Hi ${name},</p>${readyEmail}<p><a href="${escapeEmailHtml(dashboardUrl)}">Open your Yepper dashboard</a></p>`,
    );
    if (sent) {
      await query(
        `UPDATE ad_video_jobs
         SET ${sentColumn}=NOW(), ${claimedColumn}=NULL
         WHERE id=$1`,
        [job.id],
      );
    }
  } catch (err) {
    console.error(`[creators] adVideoJob#${job.id} email notification failed:`, err?.message || err);
  }
}

// Serializes every ad-video job's platform upload onto a single chain so
// uploads landing at once never compete for the same Render instance's
// CPU/RAM at the same time. Jobs sit at status='queued' until their turn.
let adVideoJobQueueTail = Promise.resolve();
function enqueueAdVideoJob(jobId, params) {
  adVideoJobQueueTail = adVideoJobQueueTail
    .then(() => runAdVideoJob(jobId, params))
    .catch((err) => console.error(`[creators] adVideoJob#${jobId} crashed:`, err?.stack || err));
}

async function updateAdVideoJob(jobId, fields) {
  const updates = { ...fields };
  if (updates.status === 'error' && !Object.prototype.hasOwnProperty.call(updates, 'processing_completed_at')) {
    updates.processing_completed_at = new Date();
  }
  const cols = Object.keys(updates);
  const sets = cols.map((c, i) => `${c} = $${i + 1}`);
  const values = cols.map((c) => updates[c]);
  await query(
    `UPDATE ad_video_jobs SET ${sets.join(', ')}, updated_at = NOW() WHERE id = $${cols.length + 1}`,
    [...values, jobId],
  );
}

// Extracts a YouTube video ID from any of the URL shapes users paste
// (watch?v=, youtu.be/, shorts/), or a bare 11-char ID.
function extractYoutubeVideoId(input) {
  if (!input) return null;
  const str = String(input).trim();
  try {
    const parsed = new URL(str);
    if (parsed.hostname === 'youtube.com' || parsed.hostname.endsWith('.youtube.com')) {
      const queryId = parsed.searchParams.get('v');
      if (queryId && /^[A-Za-z0-9_-]{11}$/.test(queryId)) return queryId;
    }
    if (parsed.hostname === 'youtu.be' || parsed.hostname.endsWith('.youtu.be')) {
      const pathId = parsed.pathname.split('/').filter(Boolean)[0];
      if (pathId && /^[A-Za-z0-9_-]{11}$/.test(pathId)) return pathId;
    }
  } catch {}
  const patterns = [
    /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/,
  ];
  for (const re of patterns) {
    const m = str.match(re);
    if (m) return m[1];
  }
  return /^[A-Za-z0-9_-]{11}$/.test(str) ? str : null;
}

function extractEmbeddedJsonString(html, key) {
  const marker = `"${key}":"`;
  const markerIndex = html.indexOf(marker);
  if (markerIndex < 0) return null;
  const start = markerIndex + marker.length;
  let escaped = false;
  for (let index = start; index < html.length; index += 1) {
    const character = html[index];
    if (escaped) {
      escaped = false;
    } else if (character === '\\') {
      escaped = true;
    } else if (character === '"') {
      try {
        return JSON.parse(`"${html.slice(start, index)}"`);
      } catch {
        return null;
      }
    }
  }
  return null;
}

async function fetchPublicYoutubeVideo(videoId, creatorId) {
  const apiItems = await fetchYoutubeVideos([videoId], creatorId, 'snippet,status,statistics');
  if (apiItems?.[0]) return apiItems[0];

  try {
    const watchResponse = await fetch(`https://www.youtube.com/watch?v=${videoId}`, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });
    const html = await watchResponse.text();
    const description = extractEmbeddedJsonString(html, 'shortDescription');
    const title = extractEmbeddedJsonString(html, 'title');
    const viewCount = extractEmbeddedJsonString(html, 'viewCount');
    if (description !== null) {
      return {
        snippet: {
          title: title || 'YouTube Ad Video',
          description,
          thumbnails: {},
        },
        status: { privacyStatus: 'public' },
        statistics: { viewCount: viewCount || '0' },
        _watchPageFallback: true,
      };
    }
  } catch (err) {
    console.error('[creators] YouTube watch-page fallback failed:', err?.message);
  }

  // oEmbed validates public/unlisted video IDs without an API key. It does not
  // expose the description, so callers can save the valid link but must be
  // told that the tracking ID itself could not be server-verified.
  const oembedResponse = await fetch(
    `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`,
  );
  if (!oembedResponse.ok) return null;
  const oembed = await oembedResponse.json().catch(() => null);
  if (!oembed?.title) return null;
  return {
    snippet: {
      title: oembed.title,
      author_name: oembed.author_name,
      description: '',
      thumbnails: { default: { url: oembed.thumbnail_url } },
    },
    status: { privacyStatus: 'public' },
    statistics: {},
    _oembedOnly: true,
  };
}

// The creator uploads their raw video here (no ad burned in yet). Yepper
// injects the claimed creative(s) server-side (see runAdVideoJob /
// videoAdInjector or the AWS MediaConvert path), and the creator downloads
// the processed file and publishes it themselves — no YouTube upload scope is
// needed. The AWS output is H.264 MP4 at 1080p maximum.
const MAX_AWS_VIDEO_SIZE_BYTES = Number(process.env.MAX_AWS_AD_VIDEO_SIZE_GB || 100) * 1024 * 1024 * 1024;
const MAX_AWS_VIDEO_DURATION_SEC = Number(process.env.MAX_LONG_VIDEO_MINUTES || 150) * 60;

function getAdVideoPriorityFeeRwf() {
  const rawFee = process.env.AD_VIDEO_PRIORITY_FEE_RWF;
  if (!rawFee) return 0;
  const fee = Number(rawFee);
  if (!Number.isFinite(fee) || fee < 0) {
    throw new Error('AD_VIDEO_PRIORITY_FEE_RWF must be a non-negative number');
  }
  return fee === 0 ? 0 : Math.ceil(fee);
}

exports.getAdVideoPriorityOffer = async (req, res) => {
  const creatorId = getCreatorId(req);
  if (!creatorId) return res.status(401).json({ success: false });
  try {
    const feeRwf = getAdVideoPriorityFeeRwf();
    const wallet = await Wallet.findByOwner(String(creatorId), 'webOwner');
    const balanceRwf = Number(wallet?.balance || 0);
    return res.json({
      success: true,
      data: {
        enabled: feeRwf > 0,
        feeRwf,
        balanceRwf,
        eligible: feeRwf > 0 && balanceRwf >= feeRwf,
      },
    });
  } catch (err) {
    console.error('[creators] ad-video priority offer lookup failed:', err);
    return res.status(500).json({ success: false, message: 'Could not load priority processing options.' });
  }
};

async function chargeAdVideoPriorityFee({ creatorId, jobId, amount }) {
  const transactionHash = `ad-video-priority-${jobId}`;
  const client = await getClient();
  try {
    await client.query('BEGIN');
    const existing = await client.query(
      `SELECT id FROM wallet_transactions WHERE transaction_hash=$1 AND type='debit'`,
      [transactionHash],
    );
    if (existing.rowCount) {
      await client.query('COMMIT');
      return { charged: true, transactionId: existing.rows[0].id };
    }

    const walletResult = await client.query(
      `SELECT id, balance FROM wallets
       WHERE owner_id=$1 AND owner_type='webOwner'
       FOR UPDATE`,
      [String(creatorId)],
    );
    const wallet = walletResult.rows[0];
    if (!wallet || Number(wallet.balance) < amount) {
      await client.query('ROLLBACK');
      return { charged: false, transactionId: null };
    }
    await client.query(
      `UPDATE wallets
       SET balance=balance-$1, total_spent=total_spent+$1,
           last_updated=NOW(), updated_at=NOW()
       WHERE id=$2`,
      [amount, wallet.id],
    );
    const transaction = await client.query(
      `INSERT INTO wallet_transactions
         (wallet_id, amount, type, description, status, transaction_hash)
       VALUES ($1,$2,'debit',$3,'completed',$4)
       RETURNING id`,
      [wallet.id, amount, `Priority processing for ad video job ${jobId}`, transactionHash],
    );
    await client.query('COMMIT');
    return { charged: true, transactionId: transaction.rows[0].id };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

async function refundAdVideoPriorityFee({ creatorId, jobId, transactionId, refundType = 'priority' }) {
  const client = await getClient();
  try {
    await client.query('BEGIN');
    const originalResult = await client.query(
      `SELECT id, wallet_id, amount
       FROM wallet_transactions
       WHERE id=$1 AND wallet_id IN (
         SELECT id FROM wallets WHERE owner_id=$2 AND owner_type='webOwner'
       )
       FOR UPDATE`,
      [transactionId, String(creatorId)],
    );
    if (!originalResult.rowCount) {
      await client.query('COMMIT');
      return;
    }
    const original = originalResult.rows[0];
    const refundHash = `ad-video-${refundType}-refund-${jobId}`;
    const existingRefund = await client.query(
      `SELECT id FROM wallet_transactions WHERE transaction_hash=$1`,
      [refundHash],
    );
    if (existingRefund.rowCount) {
      await client.query('COMMIT');
      return;
    }
    await client.query(
      `UPDATE wallets
       SET balance=balance+$1, total_spent=GREATEST(0,total_spent-$1),
           total_refunded=total_refunded+$1, last_updated=NOW(), updated_at=NOW()
       WHERE id=$2`,
      [original.amount, original.wallet_id],
    );
    await client.query(
      `INSERT INTO wallet_transactions
         (wallet_id, related_transaction_id, amount, type, description, status, transaction_hash)
       VALUES ($1,$2,$3,'refund_credit',$4,'completed',$5)`,
      [original.wallet_id, original.id, original.amount, `Refund for failed ${refundType} video job ${jobId}`, refundHash],
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

function parseAdClaimSlotTypes(value) {
  let slotTypes = [];
  try {
    slotTypes = Array.isArray(value) ? value : JSON.parse(value || '[]');
  } catch {
    slotTypes = [];
  }
  return [...new Set(slotTypes.filter((slot) => SLOT_TYPES.includes(slot)))];
}

async function getPaidAdClaimsForVideo(session, slotTypes) {
  if (!slotTypes.length) return [];
  const claimsRes = await query(
    `SELECT claim.id, claim.advertiser_id, claim.slot_type, claim.image_url, claim.ad_type, claim.ad_size,
            claim.campaign_id
     FROM youtube_ad_claims AS claim
     WHERE claim.creator_id=$1 AND claim.payment_status='paid' AND claim.status='pending'
       AND claim.slot_type = ANY($2)`,
    [session, slotTypes],
  );
  return claimsRes.rows.map((row) => ({
    id: row.id,
    advertiserId: row.advertiser_id,
    slotType: row.slot_type,
    imageUrl: row.image_url,
    adType: row.ad_type,
    adSize: row.ad_size,
    campaignId: row.campaign_id,
  }));
}

exports.startAwsAdVideoUpload = async (req, res) => {
  const session = getCreatorId(req);
  if (!session) return res.status(401).json({ success: false });

  const { provider } = req.params;
  if (!['youtube', 'tiktok'].includes(provider)) {
    return res.status(400).json({ success: false, message: 'Unsupported provider' });
  }

  const { filename, contentType, fileSize, duration, width, height } = req.body;
  const priorityRequested = req.body.priorityRequested === true;
  const expectedSize = Number(fileSize);
  const videoDuration = Number(duration);
  const videoWidth = Number(width);
  const videoHeight = Number(height);
  if (!Number.isSafeInteger(expectedSize) || expectedSize < 1 || expectedSize > MAX_AWS_VIDEO_SIZE_BYTES) {
    return res.status(413).json({
      success: false,
      message: `Video must be smaller than ${Math.floor(MAX_AWS_VIDEO_SIZE_BYTES / (1024 ** 3))} GB.`,
    });
  }
  if (!Number.isFinite(videoDuration) || videoDuration <= 0 || videoDuration > MAX_AWS_VIDEO_DURATION_SEC) {
    return res.status(400).json({
      success: false,
      code: 'TOO_LONG',
      message: `Video duration must be no longer than ${Math.floor(MAX_AWS_VIDEO_DURATION_SEC / 60)} minutes.`,
    });
  }
  if (!Number.isInteger(videoWidth) || !Number.isInteger(videoHeight)
    || videoWidth < 1 || videoHeight < 1 || videoWidth > 3840 || videoHeight > 2160) {
    return res.status(400).json({ success: false, message: 'Video resolution must be 4K or lower.' });
  }
  if (typeof filename !== 'string' || !/\.(mp4|mov|m4v|mkv|webm)$/i.test(filename)) {
    return res.status(400).json({ success: false, message: 'Choose a supported video file (MP4, MOV, M4V, MKV, or WebM).' });
  }
  const cloudinaryLimitBytes = Number(process.env.MAX_AD_VIDEO_SIZE_MB || 100) * 1024 * 1024;
  if (shouldBypassProcessingBudget({ fileSizeBytes: expectedSize, cloudinaryLimitBytes })) {
    return res.status(400).json({
      success: false,
      message: 'This video fits the existing Cloudinary upload path; use the standard video upload.',
    });
  }

  const claimedSlotTypes = parseAdClaimSlotTypes(req.body.claimedSlotTypes);
  let claims;
  try {
    claims = await getPaidAdClaimsForVideo(session, claimedSlotTypes);
  } catch (err) {
    console.error('[creators] startAwsAdVideoUpload claim lookup error:', err.message);
    return res.status(500).json({ success: false, message: 'Could not verify the paid ad claims for this video.' });
  }
  if (!claims.length) {
    return res.status(400).json({ success: false, message: 'No paid ad claims are available for the selected video slots.' });
  }
  const availableSlots = new Set(getAdSlots(videoDuration).map((slot) => slot.key));
  if (claims.some((claim) => !availableSlots.has(claim.slotType))) {
    return res.status(400).json({ success: false, message: 'A selected ad slot does not fit this video duration.' });
  }

  const config = getVideoStudioConfig();
  const fingerprint = makeVideoFingerprint({
    filename,
    fileSize: expectedSize,
    duration: videoDuration,
    claimedSlotTypes,
  });
  let eligibility;
  try {
    eligibility = await evaluateCreatorVideoRequest({
      creatorId: session,
      durationSeconds: videoDuration,
      fileSizeBytes: expectedSize,
      fingerprint,
    });
  } catch (err) {
    console.error('[creators] long-video eligibility check failed:', err.message);
    return res.status(503).json({
      success: false,
      code: 'VIDEO_STUDIO_UNAVAILABLE',
      message: 'Long-video processing is temporarily unavailable. Please try again later.',
    });
  }
  if (eligibility.error) {
    return res.status(404).json({
      success: false,
      code: eligibility.error.code,
      message: eligibility.error.message,
    });
  }
  if (!eligibility.decision.allowed) {
    const statusCode = eligibility.decision.code === 'NOT_VERIFIED' ? 403
      : eligibility.decision.code === 'PLAN_REQUIRED' || eligibility.decision.code === 'CAP_REACHED' ? 402
        : eligibility.decision.code === 'KILL_SWITCH' ? 503 : 409;
    return res.status(statusCode).json({
      success: false,
      code: eligibility.decision.code,
      message: eligibility.decision.message,
      data: { estimatedCostUsd: eligibility.estimateUsd },
    });
  }
  try {
    getAwsVideoConfig();
  } catch (err) {
    console.error('[creators] AWS video service configuration error:', err.message);
    await writeVideoProcessingAudit({
      creatorId: session,
      action: 'upload_preflight',
      decision: 'blocked',
      reasonCode: 'VIDEO_STUDIO_UNAVAILABLE',
      estimatedCostUsd: eligibility.estimateUsd,
      details: { message: 'AWS processing configuration is unavailable.' },
      actor: `creator:${session}`,
    }).catch((auditError) => console.error('[creators] Video Studio audit write failed:', auditError.message));
    return res.status(503).json({
      success: false,
      code: 'VIDEO_STUDIO_UNAVAILABLE',
      message: 'Long-video processing is temporarily unavailable. Please try again later.',
    });
  }

  let jobId;
  let multipart;
  try {
    const jobRes = await query(
      `INSERT INTO ad_video_jobs
         (creator_id, provider, status, stage_message, progress, duration_seconds, file_size_bytes, video_fingerprint)
       VALUES ($1,$2,'uploading','Preparing secure upload',0,$3,$4,$5)
       RETURNING id`,
      [session, provider, Math.round(videoDuration), expectedSize, fingerprint],
    );
    jobId = jobRes.rows[0].id;
    const campaignAllocations = new Map();
    for (const claim of claims) {
      if (claim.campaignId) {
        campaignAllocations.set(claim.campaignId, (campaignAllocations.get(claim.campaignId) || 0) + 1);
      }
    }
    for (const [campaignId, claimCount] of campaignAllocations) {
      await query(
        `INSERT INTO video_processing_job_campaigns
           (job_id, campaign_id, creator_id, allocation_ratio)
         VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`,
        [jobId, campaignId, session, claimCount / claims.length],
      );
    }
    await writeVideoProcessingAudit({
      creatorId: session,
      jobId,
      action: 'upload_started',
      decision: 'allowed',
      estimatedCostUsd: eligibility.estimateUsd,
      details: {
        durationSeconds: videoDuration,
        fileSizeBytes: expectedSize,
        allowanceType: eligibility.decision.allowanceType,
      },
      actor: `creator:${session}`,
    });
    multipart = await createVideoMultipartUpload({
      creatorId: session,
      jobId,
      filename,
      contentType: typeof contentType === 'string' && contentType.startsWith('video/')
        ? contentType
        : 'video/mp4',
    });
    const result = {
      pipeline: 'aws',
      bucket: multipart.bucket,
      inputKey: multipart.key,
      uploadId: multipart.uploadId,
      fileSize: expectedSize,
      duration: videoDuration,
      width: videoWidth,
      height: videoHeight,
      filename: path.basename(filename),
      title: String(req.body.title || '').slice(0, 500),
      description: String(req.body.description || '').slice(0, 5000),
      claimedSlotTypes,
      priorityRequested,
      estimatedCostUsd: eligibility.estimateUsd,
      estimatedCostRwf: Math.ceil(eligibility.estimateUsd * config.usdRwfRate),
      allowanceEstimate: {
        type: eligibility.decision.allowanceType,
        hours: eligibility.decision.reservedHours,
        extraHours: eligibility.decision.extraHours,
        extraChargeRwf: eligibility.decision.extraChargeRwf,
      },
    };
    await query(
      `UPDATE ad_video_jobs SET result=$1::jsonb, updated_at=NOW() WHERE id=$2 AND creator_id=$3`,
      [JSON.stringify(result), jobId, session],
    );
    return res.json({
      success: true,
      data: {
        jobId,
        partSize: MULTIPART_PART_SIZE,
        totalParts: getMultipartPartCount(expectedSize),
      },
    });
  } catch (err) {
    if (multipart) {
      await abortVideoMultipartUpload(multipart).catch((abortError) => {
        console.error(`[creators] adVideoJob#${jobId} S3 multipart cleanup failed:`, abortError.message);
      });
    }
    if (jobId) {
      await query(
        `UPDATE ad_video_jobs SET status='error', error_message=$1, updated_at=NOW() WHERE id=$2`,
        [err.message, jobId],
      ).catch((dbError) => console.error(`[creators] adVideoJob#${jobId} cleanup update failed:`, dbError.message));
      await writeVideoProcessingAudit({
        creatorId: session,
        jobId,
        action: 'upload_start',
        decision: 'blocked',
        reasonCode: 'UPLOAD_START_FAILED',
        details: { message: err.message },
        actor: `creator:${session}`,
      }).catch((auditError) => console.error(`[creators] adVideoJob#${jobId} audit write failed:`, auditError.message));
    }
    console.error('[creators] startAwsAdVideoUpload error:', err.message);
    return res.status(500).json({ success: false, message: err.message || 'Could not start the AWS video upload.' });
  }
};

exports.getAwsAdVideoPartUrl = async (req, res) => {
  const session = getCreatorId(req);
  if (!session) return res.status(401).json({ success: false });

  let jobRes;
  try {
    jobRes = await query(
      `SELECT status, result FROM ad_video_jobs WHERE id=$1 AND creator_id=$2`,
      [req.params.id, session],
    );
  } catch (err) {
    console.error(`[creators] adVideoJob#${req.params.id} upload-part lookup failed:`, err);
    return res.status(500).json({ success: false, message: 'Could not verify the video upload.' });
  }
  if (!jobRes.rowCount) return res.status(404).json({ success: false, message: 'Job not found' });
  const job = jobRes.rows[0];
  const upload = job.result;
  if (job.status !== 'uploading' || upload?.pipeline !== 'aws' || !upload.uploadId) {
    return res.status(409).json({ success: false, message: 'This video upload is no longer active.' });
  }

  const partNumber = Number(req.body.partNumber);
  const totalParts = getMultipartPartCount(Number(upload.fileSize));
  if (!Number.isInteger(partNumber) || partNumber < 1 || partNumber > totalParts) {
    return res.status(400).json({ success: false, message: 'Invalid multipart upload part number.' });
  }
  try {
    const url = await createPartUploadUrl({
      bucket: upload.bucket,
      key: upload.inputKey,
      uploadId: upload.uploadId,
      partNumber,
    });
    return res.json({ success: true, data: { url } });
  } catch (err) {
    console.error(`[creators] adVideoJob#${req.params.id} part URL error:`, err);
    return res.status(500).json({ success: false, message: 'Could not authorize this upload part.' });
  }
};

function escapeEmailHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

async function createVideoApprovalDecisionLinks(jobId) {
  const links = {};
  for (const decision of ['approve', 'reject']) {
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    await query(
      `INSERT INTO video_processing_approvals (job_id, token_hash, decision, expires_at)
       VALUES ($1,$2,$3,NOW() + INTERVAL '7 days')`,
      [jobId, tokenHash, decision],
    );
    const url = new URL('/admin/video-studio/review', FRONTEND_URL);
    url.searchParams.set('jobId', String(jobId));
    url.searchParams.set('decision', decision);
    url.searchParams.set('token', token);
    links[decision] = url.toString();
  }
  return links;
}

async function emailVideoApprovalRequest(jobId, creatorId, upload) {
  const recipient = process.env.ADMIN_NOTIFY_EMAIL;
  if (!process.env.RESEND_API_KEY || !recipient) {
    console.warn('[creators] Video approval email skipped because Resend or ADMIN_NOTIFY_EMAIL is not configured.');
    return;
  }
  try {
    const creatorResult = await query(
      `SELECT full_name, email FROM creators WHERE id=$1`,
      [creatorId],
    );
    const creator = creatorResult.rows[0] || {};
    const estimatedCostUsd = Number(upload.estimatedCostUsd || 0);
    const config = getVideoStudioConfig();
    const spendResult = await query(
      `SELECT COALESCE(SUM(CASE WHEN status='completed'
           THEN COALESCE(actual_cost_usd,estimated_cost_usd) ELSE 0 END),0) AS spent_usd,
         COALESCE(SUM(CASE WHEN status='reserved' THEN estimated_cost_usd ELSE 0 END),0) AS reserved_usd
       FROM video_processing_costs
       WHERE month_start=date_trunc('month', NOW())::date`,
    );
    const spend = spendResult.rows[0] || {};
    const remainingBudgetUsd = Math.max(
      0,
      config.globalMonthlyCapUsd - Number(spend.spent_usd || 0)
        - Number(spend.reserved_usd || 0) - estimatedCostUsd,
    );
    const links = await createVideoApprovalDecisionLinks(jobId);
    const content = [
      ['Creator', `${creator.full_name || 'Creator'} (${creator.email || creatorId})`],
      ['Video title', upload.title || upload.filename || 'Untitled video'],
      ['Duration', `${(Number(upload.duration) / 60).toFixed(1)} minutes`],
      ['File size', `${(Number(upload.fileSize) / 1024 ** 3).toFixed(2)} GB`],
      ['Estimated processing cost', `$${estimatedCostUsd.toFixed(2)} USD`],
      ['Remaining monthly processing budget after this estimate', `$${remainingBudgetUsd.toFixed(2)} USD`],
    ].map(([label, value]) => `<p><strong>${label}:</strong> ${escapeEmailHtml(value)}</p>`).join('');
    await sendEmail(
      recipient,
      `Video processing approval required: ${upload.title || upload.filename || `Job ${jobId}`}`,
      `<div style="font-family:Arial,sans-serif;max-width:640px;margin:auto;color:#15242b">
        <h2>Long video awaiting review</h2>${content}
        <p>This message contains no video attachment. Review the job before approving.</p>
        <p><a href="${escapeEmailHtml(links.approve)}" style="background:#17694f;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none">Approve</a>
        &nbsp; <a href="${escapeEmailHtml(links.reject)}" style="background:#8c3131;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none">Reject</a></p>
      </div>`,
    );
  } catch (err) {
    console.error(`[creators] adVideoJob#${jobId} approval email failed:`, err.message);
  }
}

exports.completeAwsAdVideoUpload = async (req, res) => {
  const session = getCreatorId(req);
  if (!session) return res.status(401).json({ success: false });

  let jobRes;
  try {
    jobRes = await query(
      `SELECT id, provider, status, result FROM ad_video_jobs WHERE id=$1 AND creator_id=$2`,
      [req.params.id, session],
    );
  } catch (err) {
    console.error(`[creators] adVideoJob#${req.params.id} upload-completion lookup failed:`, err);
    return res.status(500).json({ success: false, message: 'Could not verify the video upload.' });
  }
  if (!jobRes.rowCount) return res.status(404).json({ success: false, message: 'Job not found' });
  const job = jobRes.rows[0];
  const upload = job.result;
  if (job.status !== 'uploading' || upload?.pipeline !== 'aws' || !upload.uploadId) {
    return res.status(409).json({ success: false, message: 'This video upload is no longer active.' });
  }

  try {
    const parts = req.body.parts;
    const expectedPartCount = getMultipartPartCount(Number(upload.fileSize));
    if (!Array.isArray(parts) || parts.length !== expectedPartCount) {
      return res.status(400).json({ success: false, message: 'The uploaded video is missing one or more parts.' });
    }
    const completionClaim = await query(
      `UPDATE ad_video_jobs
       SET status='submitting', stage_message='Verifying upload and preparing render…', updated_at=NOW()
       WHERE id=$1 AND creator_id=$2 AND status='uploading'
       RETURNING id`,
      [job.id, session],
    );
    if (!completionClaim.rowCount) {
      return res.status(409).json({ success: false, message: 'This video upload is already being completed.' });
    }
    await completeVideoMultipartUpload({
      bucket: upload.bucket,
      key: upload.inputKey,
      uploadId: upload.uploadId,
      parts,
    });
    const completedSize = await getCompletedVideoSize({ bucket: upload.bucket, key: upload.inputKey });
    if (completedSize !== Number(upload.fileSize)) {
      throw new Error('The uploaded video size did not match the original file.');
    }
    const result = { ...upload, uploadedAt: Date.now() };
    await query(
      `UPDATE ad_video_jobs
       SET status='pending_approval', stage_message='Uploaded and awaiting Yepper review', progress=0,
           reviewed_by=NULL, reviewed_at=NULL,
           result=$1::jsonb, updated_at=NOW()
       WHERE id=$2 AND creator_id=$3 AND status='submitting'`,
      [JSON.stringify(result), job.id, session],
    );
    await writeVideoProcessingAudit({
      creatorId: session,
      jobId: job.id,
      action: 'approval_requested',
      decision: 'pending',
      estimatedCostUsd: upload.estimatedCostUsd,
      actor: `creator:${session}`,
    });
    await emailVideoApprovalRequest(job.id, session, upload);
    return res.json({
      success: true,
      message: 'Your video is uploaded and waiting for Yepper review. We will notify you when it is approved.',
      data: { jobId: job.id, status: 'pending_approval' },
    });
  } catch (err) {
    console.error(`[creators] adVideoJob#${job.id} upload completion failed:`, err.message);
    await query(
      `UPDATE ad_video_jobs SET status='error', error_message=$1, processing_completed_at=NOW(), updated_at=NOW()
       WHERE id=$2 AND creator_id=$3 AND status='submitting'`,
      [err.message || 'Could not complete the video upload.', job.id, session],
    ).catch((dbError) => console.error(`[creators] adVideoJob#${job.id} error update failed:`, dbError.message));
    return res.status(500).json({ success: false, message: err.message || 'Could not complete the video upload.' });
  }
};

exports.abortAwsAdVideoUpload = async (req, res) => {
  const session = getCreatorId(req);
  if (!session) return res.status(401).json({ success: false });
  let jobRes;
  try {
    jobRes = await query(
      `SELECT status, result FROM ad_video_jobs WHERE id=$1 AND creator_id=$2`,
      [req.params.id, session],
    );
  } catch (err) {
    console.error(`[creators] adVideoJob#${req.params.id} upload-abort lookup failed:`, err);
    return res.status(500).json({ success: false, message: 'Could not verify the video upload.' });
  }
  if (!jobRes.rowCount) return res.status(404).json({ success: false, message: 'Job not found' });
  const { status, result: upload } = jobRes.rows[0];
  if (status !== 'uploading' || upload?.pipeline !== 'aws' || !upload.uploadId) {
    return res.status(409).json({ success: false, message: 'This video upload is no longer active.' });
  }
  try {
    await abortVideoMultipartUpload({
      bucket: upload.bucket,
      key: upload.inputKey,
      uploadId: upload.uploadId,
    });
    await query(
      `UPDATE ad_video_jobs SET status='error', error_message='Upload cancelled', updated_at=NOW()
       WHERE id=$1 AND creator_id=$2 AND status='uploading'`,
      [req.params.id, session],
    );
    return res.json({ success: true });
  } catch (err) {
    console.error(`[creators] adVideoJob#${req.params.id} AWS upload abort error:`, err);
    return res.status(500).json({ success: false, message: 'Could not cancel the video upload.' });
  }
};

exports.approveAwsAdVideoJob = async (jobId, actor) => {
  const reservation = await reserveVideoJobForApproval(jobId, actor);
  const job = reservation.job;
  const upload = reservation.upload;
  let mediaConvertJobId = null;
  let priorityTransactionId = null;
  try {
    const claims = await getPaidAdClaimsForVideo(job.creator_id, upload.claimedSlotTypes || []);
    if (!claims.length) {
      const error = new Error('The paid ad claims for this video are no longer available.');
      error.code = 'CLAIMS_UNAVAILABLE';
      throw error;
    }
    const { overlays, placements } = await buildMediaConvertInsertableImages({
      claims,
      duration: Number(upload.duration),
      width: Number(upload.width),
      height: Number(upload.height),
      bucket: upload.bucket,
      creatorId: job.creator_id,
      jobId: job.id,
    });
    const outputPrefix = `yepper/ad-video-outputs/${job.creator_id}/${job.id}`;
    const settings = buildMediaConvertSettings({
      bucket: upload.bucket,
      inputKey: upload.inputKey,
      outputPrefix,
      overlays,
    });
    const { roleArn } = getAwsVideoConfig();
    const controlResult = await query(
      `SELECT processing_enabled FROM video_processing_controls WHERE id=1`,
    );
    if (!getVideoStudioConfig().processingEnabled || !controlResult.rows[0]?.processing_enabled) {
      const error = new Error('Long-video processing is paused. No new AWS job was started.');
      error.code = 'KILL_SWITCH';
      throw error;
    }
    let priorityApplied = false;
    let priorityFeeRwf = 0;
    if (upload.priorityRequested) {
      priorityFeeRwf = getAdVideoPriorityFeeRwf();
      if (priorityFeeRwf > 0) {
        const charge = await chargeAdVideoPriorityFee({
          creatorId: job.creator_id,
          jobId: job.id,
          amount: priorityFeeRwf,
        });
        priorityApplied = charge.charged;
        priorityTransactionId = charge.transactionId;
      }
    }
    mediaConvertJobId = await submitMediaConvertJob({
      roleArn,
      settings,
      jobId: job.id,
      priority: priorityApplied ? 10 : 0,
    });
    const result = {
      ...upload,
      mediaConvertJobId,
      priorityApplied,
      priorityFeeRwf: priorityApplied ? priorityFeeRwf : 0,
      priorityTransactionId,
      processingStartedAt: Date.now(),
      adPlacements: placements,
    };
    const update = await query(
      `UPDATE ad_video_jobs
       SET status='processing', stage_message='AWS is rendering the video', progress=1,
           processing_started_at=NOW(), result=$1::jsonb, updated_at=NOW()
       WHERE id=$2 AND status='approved'`,
      [JSON.stringify(result), job.id],
    );
    if (!update.rowCount) throw new Error('Approved video job changed state before processing began.');
    await writeVideoProcessingAudit({
      creatorId: job.creator_id,
      jobId: job.id,
      action: 'aws_submitted',
      decision: 'allowed',
      estimatedCostUsd: reservation.context.estimateUsd,
      details: { priorityApplied },
      actor,
    });
    return { jobId: job.id, status: 'processing', priorityApplied };
  } catch (err) {
    if (!mediaConvertJobId) {
      const costReservation = await releaseVideoJobReservation(job.id).catch((releaseError) => {
        console.error(`[creators] adVideoJob#${job.id} reservation release failed:`, releaseError.message);
        return null;
      });
      if (costReservation?.extra_charge_rwf > 0) {
        const transactionResult = await query(
          `SELECT id FROM wallet_transactions
           WHERE transaction_hash=$1 AND type='debit'`,
          [`video-processing-${job.id}`],
        );
        if (transactionResult.rowCount) {
          await refundAdVideoPriorityFee({
            creatorId: job.creator_id,
            jobId: job.id,
            transactionId: transactionResult.rows[0].id,
            refundType: 'processing',
          });
        }
      }
      if (priorityTransactionId) {
        await refundAdVideoPriorityFee({
          creatorId: job.creator_id,
          jobId: job.id,
          transactionId: priorityTransactionId,
        });
      }
    }
    await query(
      `UPDATE ad_video_jobs
       SET status='error', stage_message='Could not start video processing',
           error_code=$1, error_message=$2, processing_completed_at=NOW(), updated_at=NOW()
       WHERE id=$3 AND status IN ('approved','processing')`,
      [err.code || 'PROCESSING_START_FAILED', err.message || 'Could not start video processing.', job.id],
    );
    await writeVideoProcessingAudit({
      creatorId: job.creator_id,
      jobId: job.id,
      action: 'approval_start',
      decision: 'blocked',
      reasonCode: err.code || 'PROCESSING_START_FAILED',
      estimatedCostUsd: reservation.context.estimateUsd,
      details: { message: err.message },
      actor,
    });
    throw err;
  }
};

exports.postAdVideo = async (req, res) => {
  const session = getCreatorId(req);
  if (!session) return res.status(401).json({ success: false });

  const { provider } = req.params;
  const { title = '', description = '', privacy = 'public' } = req.body;
  const videoFile = req.files?.video?.[0];

  if (!['youtube', 'tiktok'].includes(provider)) {
    const label = provider.charAt(0).toUpperCase() + provider.slice(1);
    return res.status(400).json({ success: false, message: `${label} isn't supported yet` });
  }
  if (!videoFile) return res.status(400).json({ success: false, message: 'Video file is required' });

  let claimedSlotTypes = [];
  try { claimedSlotTypes = Array.isArray(req.body.claimedSlotTypes) ? req.body.claimedSlotTypes : JSON.parse(req.body.claimedSlotTypes || '[]'); } catch { claimedSlotTypes = []; }

  try {
    const jobRes = await query(
      `INSERT INTO ad_video_jobs (creator_id, provider, status, stage_message, progress)
       VALUES ($1,$2,'queued','Queued…',0) RETURNING id`,
      [session, provider],
    );
    const jobId = jobRes.rows[0].id;

    enqueueAdVideoJob(jobId, { session, provider, title, description, privacy, videoFile, claimedSlotTypes });

    return res.json({ success: true, data: { jobId } });
  } catch (err) {
    console.error('[creators] postAdVideo error:', err);
    try { fs.unlinkSync(videoFile.path); } catch {}
    return res.status(500).json({ success: false, message: 'Failed to queue video for processing' });
  }
};

// The creator publishes the ad-injected video on their own channel (with the
// tracking code pasted into the description), then pastes the link back
// here. Verified entirely through the public YouTube Data API with a plain
// API key — no OAuth, no access to the creator's account required.
exports.confirmAdVideoPost = async (req, res) => {
  const session = getCreatorId(req);
  if (!session) return res.status(401).json({ success: false });

  const { provider, id } = req.params;
  const { videoUrl, claimedSlotTypes } = req.body;

  if (provider === 'tiktok') {
    const postRes = await query(
      `SELECT id, tracking_code FROM ad_video_posts WHERE id=$1 AND creator_id=$2 AND status='pending_publish'`,
      [id, session],
    );
    if (!postRes.rowCount) return res.status(404).json({ success: false, message: 'No pending post found — request a new tracking code' });
    const { tracking_code: code } = postRes.rows[0];

    await query(
      `UPDATE ad_video_posts
       SET video_url=$1, status='live', posted_at=NOW(), last_stats_at=NOW()
       WHERE id=$2`,
      [String(videoUrl || '').trim() || null, id],
    );

    return res.json({ success: true, data: { trackingCode: code, videoUrl: String(videoUrl || '').trim() || null } });
  }

  if (provider !== 'youtube') return res.status(400).json({ success: false, message: 'Unsupported provider' });

  const videoId = extractYoutubeVideoId(videoUrl);
  if (!videoId) return res.status(400).json({ success: false, message: "That doesn't look like a valid YouTube video link" });

  let slotTypes = [];
  try { slotTypes = Array.isArray(claimedSlotTypes) ? claimedSlotTypes : JSON.parse(claimedSlotTypes || '[]'); } catch { slotTypes = []; }
  slotTypes = [...new Set(slotTypes.filter((slot) => SLOT_TYPES.includes(slot)))];
  const postRes = await query(
    `SELECT p.id, p.tracking_code, p.status
     FROM ad_video_posts p
     WHERE p.id=$1 AND p.creator_id=$2 AND p.provider='youtube'
       AND (
         p.status='pending_publish'
         OR (
           p.status='live'
           AND EXISTS (
             SELECT 1
             FROM youtube_ad_video_claims video_claim
             JOIN youtube_ad_claims claim ON claim.id = video_claim.claim_id
             LEFT JOIN ad_campaigns campaign ON campaign.id = claim.campaign_id
             WHERE video_claim.ad_video_post_id = p.id
               AND claim.creator_id = $2
               AND claim.slot_type = ANY($3)
               AND claim.payment_status = 'paid'
               AND claim.status <> 'cancelled'
               AND (
                 (claim.campaign_id IS NULL AND claim.status IN ('pending', 'used'))
                 OR (
                   campaign.status = 'active'
                   AND campaign.payment_status = 'paid'
                   AND campaign.expires_at > NOW()
                 )
               )
           )
         )
       )`,
    [id, session, slotTypes],
  );
  if (!postRes.rowCount) return res.status(404).json({ success: false, message: 'No pending post found — request a new tracking code' });
  const { tracking_code: code } = postRes.rows[0];

  try {
    const item = await fetchPublicYoutubeVideo(videoId, session);

    if (!item) return res.status(422).json({ success: false, message: 'YouTube could not validate that video. Check that the link is correct and the video is public or unlisted.' });
    if (!['public', 'unlisted'].includes(item.status?.privacyStatus)) {
      return res.status(422).json({ success: false, message: 'That video needs to be Public or Unlisted (not private) for us to verify and track it' });
    }
    const trackingCodeVerified = !item._oembedOnly && (item.snippet?.description || '').includes(code);
    const stats     = item.statistics || {};
    const thumbUrl  = item.snippet?.thumbnails?.default?.url || null;
    const videoLink = `https://youtube.com/watch?v=${videoId}`;

    await query(
      `UPDATE ad_video_posts
       SET platform_video_id=$1, video_url=$2, thumbnail_url=$3, status='live', posted_at=NOW(),
           title=$4, views=$5, likes=$6, comments=$7, last_stats_at=NOW(), tracking_code_verified=$8
         WHERE id=$9`,
        [videoId, videoLink, thumbUrl, item.snippet?.title || 'YouTube Ad Video', Number(stats.viewCount || 0), Number(stats.likeCount || 0), Number(stats.commentCount || 0), trackingCodeVerified, id],
    );

    if (slotTypes.length && postRes.rows[0].status === 'pending_publish') {
      await query(
        `INSERT INTO youtube_ad_video_claims (ad_video_post_id, claim_id, advertiser_id)
         SELECT $1, id, advertiser_id FROM youtube_ad_claims
         WHERE creator_id = $2 AND status = 'pending' AND payment_status = 'paid'
           AND slot_type = ANY($3)
         ON CONFLICT DO NOTHING`,
        [id, session, slotTypes],
      );
      await query(
        `UPDATE youtube_ad_claims SET status='used', used_at=NOW()
         WHERE creator_id=$1 AND status='pending' AND payment_status='paid' AND slot_type = ANY($2)`,
        [session, slotTypes],
      );
    }

    createNotification(session, 'ad_video_posted', 'Ad video confirmed', `Your video is confirmed live on YouTube with tracking code ${code}.`, { videoUrl: videoLink }).catch(() => {});
    return res.json({ success: true, data: { trackingCode: code, videoUrl: videoLink, trackingCodeVerified } });
  } catch (err) {
    console.error('[creators] confirmAdVideoPost error:', err);
    return res.status(500).json({ success: false, message: 'Verification failed, please try again' });
  }
};

async function runAdVideoJob(jobId, { session, provider, title, description, videoFile, claimedSlotTypes }) {
  // Continuous sampler — before/after checkpoints only catch the net change
  // between steps, not a peak that happens mid-call.
  let peakRss = process.memoryUsage().rss;
  const memSampler = setInterval(() => {
    const rss = process.memoryUsage().rss;
    if (rss > peakRss) peakRss = rss;
    console.log(`[memlog] adVideoJob#${jobId}:tick RSS=${(rss / 1024 / 1024).toFixed(1)}MB`);
  }, 1000);

  const videoPath = videoFile.path;
  let lastSavedProgress = -1;
  let lastProgressMessage = '';
  let progressWrites = Promise.resolve();
  const cleanup = () => { try { fs.unlinkSync(videoPath); } catch {} };

  try {
    await updateAdVideoJob(jobId, { status: 'processing', stage_message: 'Starting…', progress: 1 });

    let claims = [];
    if (Array.isArray(claimedSlotTypes) && claimedSlotTypes.length) {
      const claimsRes = await query(
        `SELECT claim.id, claim.advertiser_id, claim.slot_type, claim.image_url, claim.ad_type, claim.ad_size
         FROM youtube_ad_claims AS claim
         WHERE claim.creator_id=$1 AND claim.payment_status='paid' AND claim.slot_type = ANY($2)
           AND (
             claim.status='pending'
             OR (
               claim.status='used'
               AND EXISTS (
                 SELECT 1
                 FROM youtube_ad_video_claims AS video_claim
                 JOIN ad_video_posts AS post ON post.id=video_claim.ad_video_post_id
                 WHERE video_claim.claim_id=claim.id AND post.status='pending_publish'
               )
             )
           )`,
        [session, claimedSlotTypes],
      );
      claims = claimsRes.rows.map((r) => ({
        id: r.id,
        advertiserId: r.advertiser_id,
        slotType: r.slot_type,
        imageUrl: r.image_url,
        adType: r.ad_type,
        adSize: r.ad_size,
      }));
    }
    if (!claims.length) {
      throw new Error('No paid ad claims are available for the selected video slots. Refresh the ad list and try again.');
    }

    memLog(`adVideoJob#${jobId}:before-cloudinary-render`);
    const renderResult = await renderVideoWithCloudinary({
      srcPath: videoPath,
      jobId,
      claims,
      onProgress: (pct, message) => {
        if (pct - lastSavedProgress < 1 && message === lastProgressMessage) return;
        lastSavedProgress = pct;
        lastProgressMessage = message;
        progressWrites = progressWrites
          .then(() => updateAdVideoJob(jobId, { progress: pct, stage_message: message }))
          .catch((err) => console.error(`[creators] adVideoJob#${jobId} progress update failed:`, err));
      },
    });
    await progressWrites;
    memLog(`adVideoJob#${jobId}:after-cloudinary-render`);
    cleanup();

    if (claims.length) {
      await query(
        `UPDATE youtube_ad_claims SET status='used', used_at=NOW() WHERE creator_id=$1 AND status='pending' AND slot_type = ANY($2)`,
        [session, claims.map((c) => c.slotType)],
      );
    }

    // Issue the tracking code now — the creator pastes it into the
    // description when they publish the processed file themselves, then
    // confirms the link back via confirmAdVideoPost.
    const seqRes = await query(
      `INSERT INTO ad_tracking_sequences (provider, last_id) VALUES ($1, 1)
       ON CONFLICT (provider) DO UPDATE SET last_id = ad_tracking_sequences.last_id + 1
       RETURNING last_id`,
      [provider],
    );
    const trackingNum     = seqRes.rows[0].last_id;
    const code            = trackingCode(provider, trackingNum);
    const fullDescription = description ? `${description}\n\n${code}` : code;

    const postRes = await query(
      `INSERT INTO ad_video_posts (creator_id, provider, tracking_code, tracking_num, title, description, status)
       VALUES ($1,$2,$3,$4,$5,$6,'pending_publish') RETURNING id`,
      [session, provider, code, trackingNum, title || 'Ad Video', fullDescription],
    );
    for (const claim of claims) {
      await query(
        `INSERT INTO youtube_ad_video_claims (ad_video_post_id, claim_id, advertiser_id)
         VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
        [postRes.rows[0].id, claim.id, claim.advertiserId],
      );
    }

    await updateAdVideoJob(jobId, {
      status: 'done',
      stage_message: 'Done',
      progress: 100,
      output_path: renderResult.outputUrl,
      result: JSON.stringify({
        postId: postRes.rows[0].id,
        trackingCode: code,
        description: fullDescription,
        adPlacements: renderResult.placements,
      }),
    });
    createNotification(session, 'ad_video_ready', 'Ad video ready', `Your video is processed with tracking code ${code} — download it and publish it on YouTube.`, {}).catch(() => {});
  } catch (err) {
    cleanup();
    console.error(`[creators] adVideoJob#${jobId} error:`, err?.stack || err);
    await updateAdVideoJob(jobId, {
      status: 'error',
      error_message: err?.message || 'Processing failed unexpectedly',
    }).catch(() => {});
  } finally {
    clearInterval(memSampler);
    console.log(`[memlog] adVideoJob#${jobId}:PEAK RSS = ${(peakRss / 1024 / 1024).toFixed(1)}MB`);
  }
}

async function finalizeAwsAdVideoJob(jobId, creatorId, awsResult) {
  const client = await getClient();
  let notification;
  try {
    await client.query('BEGIN');
    const jobRes = await client.query(
      `SELECT status, provider FROM ad_video_jobs WHERE id=$1 AND creator_id=$2 FOR UPDATE`,
      [jobId, creatorId],
    );
    if (!jobRes.rowCount) throw new Error('Video job no longer exists.');
    if (jobRes.rows[0].status === 'done') {
      await client.query('COMMIT');
      return;
    }
    if (jobRes.rows[0].status !== 'processing') {
      throw new Error('Video job is not in a renderable state.');
    }

    const claimsRes = await client.query(
      `SELECT claim.id, claim.advertiser_id, claim.slot_type
       FROM youtube_ad_claims AS claim
       WHERE claim.creator_id=$1 AND claim.payment_status='paid' AND claim.status='pending'
         AND claim.slot_type = ANY($2)
       FOR UPDATE`,
      [creatorId, awsResult.claimedSlotTypes],
    );
    if (!claimsRes.rowCount) throw new Error('The paid ad claims for this video are no longer available.');

    await client.query(
      `UPDATE youtube_ad_claims SET status='used', used_at=NOW()
       WHERE creator_id=$1 AND status='pending' AND id = ANY($2)`,
      [creatorId, claimsRes.rows.map((claim) => claim.id)],
    );
    const sequenceRes = await client.query(
      `INSERT INTO ad_tracking_sequences (provider, last_id) VALUES ($1, 1)
       ON CONFLICT (provider) DO UPDATE SET last_id = ad_tracking_sequences.last_id + 1
       RETURNING last_id`,
      [jobRes.rows[0].provider],
    );
    const trackingNum = sequenceRes.rows[0].last_id;
    const code = trackingCode(jobRes.rows[0].provider, trackingNum);
    const fullDescription = awsResult.description ? `${awsResult.description}\n\n${code}` : code;
    const postRes = await client.query(
      `INSERT INTO ad_video_posts (creator_id, provider, tracking_code, tracking_num, title, description, status)
       VALUES ($1,$2,$3,$4,$5,$6,'pending_publish') RETURNING id`,
      [creatorId, jobRes.rows[0].provider, code, trackingNum, awsResult.title || 'Ad Video', fullDescription],
    );
    for (const claim of claimsRes.rows) {
      await client.query(
        `INSERT INTO youtube_ad_video_claims (ad_video_post_id, claim_id, advertiser_id)
         VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
        [postRes.rows[0].id, claim.id, claim.advertiser_id],
      );
    }

    const result = {
      pipeline: 'aws',
      postId: postRes.rows[0].id,
      trackingCode: code,
      description: fullDescription,
      adPlacements: awsResult.adPlacements,
    };
    await client.query(
      `UPDATE ad_video_jobs
       SET status='done', stage_message='Done', progress=100, output_path=$1,
           result=$2::jsonb, processing_completed_at=NOW(), updated_at=NOW()
       WHERE id=$3 AND creator_id=$4`,
      [`s3://${awsResult.bucket}/${awsResult.outputKey}`, JSON.stringify(result), jobId, creatorId],
    );
    const reservationResult = await client.query(
      `SELECT subscription_id, reserved_hours, estimated_cost_usd, status
       FROM video_processing_costs WHERE job_id=$1 FOR UPDATE`,
      [jobId],
    );
    if (!reservationResult.rowCount || reservationResult.rows[0].status !== 'reserved') {
      throw new Error('The processing allowance reservation is missing or already settled.');
    }
    const reservation = reservationResult.rows[0];
    if (reservation.subscription_id) {
      await client.query(
        `UPDATE video_creator_subscriptions
         SET hours_used=hours_used+$1, updated_at=NOW()
         WHERE id=$2`,
        [reservation.reserved_hours, reservation.subscription_id],
      );
    }
    await client.query(
      `UPDATE video_processing_trial_channels
       SET status='completed'
       WHERE job_id=$1 AND status='reserved'`,
      [jobId],
    );
    await client.query(
      `UPDATE video_processing_costs
       SET actual_cost_usd=NULL, status='completed', updated_at=NOW()
       WHERE job_id=$1 AND status='reserved'`,
      [jobId],
    );
    await client.query(
      `INSERT INTO video_processing_audit
         (creator_id, job_id, action, decision, estimated_cost_usd, details, actor)
       VALUES ($1,$2,'job_complete','allowed',$3,$4::jsonb,'worker')`,
      [creatorId, jobId, reservation.estimated_cost_usd, JSON.stringify({ allowanceSettled: true })],
    );
    await client.query('COMMIT');
    notification = {
      creatorId,
      trackingCode: code,
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  if (notification) {
    createNotification(
      notification.creatorId,
      'ad_video_ready',
      'Ad video ready',
      `Your video is processed with tracking code ${notification.trackingCode} — download it and publish it on YouTube.`,
      {},
    ).catch((err) => console.error(`[creators] adVideoJob#${jobId} notification failed:`, err));
  }
}

async function failAwsAdVideoJob(job, message, errorCode = 'PROCESSING_FAILED') {
  await updateAdVideoJob(job.id, {
    status: 'error',
    stage_message: 'Video processing failed',
    error_message: message,
    error_code: errorCode,
    processing_completed_at: new Date().toISOString(),
  });
  const reservation = await releaseVideoJobReservation(job.id);
  if (reservation?.extra_charge_rwf > 0) {
    const transactionResult = await query(
      `SELECT id FROM wallet_transactions
       WHERE transaction_hash=$1 AND type='debit'`,
      [`video-processing-${job.id}`],
    );
    if (transactionResult.rowCount) {
      await refundAdVideoPriorityFee({
        creatorId: reservation.creator_id,
        jobId: job.id,
        transactionId: transactionResult.rows[0].id,
        refundType: 'processing',
      });
    }
  }
  await writeVideoProcessingAudit({
    creatorId: job.creator_id,
    jobId: job.id,
    action: 'job_failed',
    decision: 'refunded',
    reasonCode: errorCode,
    estimatedCostUsd: reservation?.estimated_cost_usd || null,
    details: { message },
    actor: 'worker',
  });
}

async function refreshAwsAdVideoJob(job) {
  const awsResult = job.result;
  if (!awsResult?.mediaConvertJobId) return;
  const mediaJob = await getMediaConvertJob(awsResult.mediaConvertJobId);
  if (mediaJob.Status === 'COMPLETE') {
    const outputPath = mediaJob.OutputGroupDetails
      ?.flatMap((group) => group.OutputDetails || [])
      .flatMap((output) => output.OutputFilePaths || [])
      .find((filePath) => typeof filePath === 'string' && filePath.startsWith(`s3://${awsResult.bucket}/`));
    if (!outputPath) {
      await failAwsAdVideoJob(job, 'AWS MediaConvert completed without reporting an S3 output file.', 'OUTPUT_MISSING');
      return;
    }
    const outputUrl = new URL(outputPath);
    if (outputUrl.hostname !== awsResult.bucket || !outputUrl.pathname.slice(1)) {
      await failAwsAdVideoJob(job, 'AWS MediaConvert returned an invalid S3 output location.', 'OUTPUT_INVALID');
      return;
    }
    const completedResult = {
      ...awsResult,
      outputKey: decodeURIComponent(outputUrl.pathname.slice(1)),
    };
    const outputSize = await getCompletedVideoSize({
      bucket: awsResult.bucket,
      key: completedResult.outputKey,
    });
    if (!Number.isFinite(Number(outputSize)) || Number(outputSize) <= 0) {
      throw new Error('AWS completed the render but the output file is empty or unavailable.');
    }
    await finalizeAwsAdVideoJob(job.id, job.creator_id, completedResult);
    return;
  }
  if (mediaJob.Status === 'ERROR' || mediaJob.Status === 'CANCELED') {
    const reason = mediaJob.ErrorMessage || mediaJob.Status;
    await failAwsAdVideoJob(job, `AWS MediaConvert: ${reason}`, mediaJob.ErrorCode ? String(mediaJob.ErrorCode) : 'AWS_RENDER_FAILED');
    return;
  }

  const progress = Math.max(1, Math.min(99, Number(mediaJob.JobPercentComplete) || 1));
  await updateAdVideoJob(job.id, {
    progress,
    stage_message: mediaJob.Status === 'SUBMITTED'
      ? 'Waiting in the AWS processing queue…'
      : mediaJob.CurrentPhase
        ? `AWS rendering: ${mediaJob.CurrentPhase}`
        : 'AWS is rendering the video…',
  });
}

exports.monitorAwsAdVideoJobs = async () => {
  const jobsResult = await query(
    `SELECT id, creator_id, status, result, error_message
     FROM ad_video_jobs
     WHERE result->>'pipeline'='aws'
       AND (
         status='processing'
         OR (status='done' AND ready_email_sent_at IS NULL)
         OR (status='error' AND failure_email_sent_at IS NULL)
       )
     ORDER BY updated_at ASC
     LIMIT 100`,
  );

  for (const job of jobsResult.rows) {
    if (job.status === 'processing') {
      const lastCheck = Number(job.result?.lastMediaConvertCheckAt || 0);
      if (Date.now() - lastCheck < 15_000) continue;
      try {
        const nextResult = { ...job.result, lastMediaConvertCheckAt: Date.now() };
        await updateAdVideoJob(job.id, { result: JSON.stringify(nextResult) });
        await refreshAwsAdVideoJob({ ...job, result: nextResult });
      } catch (err) {
        console.error(`[creators] adVideoJob#${job.id} background status check failed:`, err?.message || err);
      }
      continue;
    }
    await sendAdVideoJobEmail(job, job.status === 'done' ? 'ready' : 'failed');
  }
};

exports.getAdVideoJobStatus = async (req, res) => {
  const session = getCreatorId(req);
  if (!session) return res.status(401).json({ success: false });

  let jobRes;
  try {
    jobRes = await query(
      `SELECT job.id, job.creator_id, job.status, job.stage_message, job.progress, job.result,
              job.error_message, job.error_code, job.processing_started_at,
              CASE WHEN job.status IN ('queued', 'processing') THEN (
                SELECT COUNT(*) FROM ad_video_jobs AS waiting
                WHERE waiting.status IN ('queued', 'processing')
                  AND (waiting.created_at < job.created_at
                    OR (waiting.created_at = job.created_at AND waiting.id <= job.id))
              ) ELSE 0 END AS queue_position
       FROM ad_video_jobs AS job WHERE job.id=$1 AND job.creator_id=$2`,
      [req.params.id, session],
    );
  } catch (err) {
    console.error(`[creators] adVideoJob#${req.params.id} status lookup failed:`, err);
    return res.status(500).json({ success: false, message: 'Could not retrieve video processing status.' });
  }
  if (!jobRes.rowCount) return res.status(404).json({ success: false, message: 'Job not found' });
  let job = jobRes.rows[0];
  const statusCheckIntervalMs = 15_000;
  const lastAwsStatusCheck = Number(job.result?.lastMediaConvertCheckAt || 0);
  if (job.status === 'processing' && job.result?.pipeline === 'aws'
    && Date.now() - lastAwsStatusCheck >= statusCheckIntervalMs) {
    try {
      const nextResult = { ...job.result, lastMediaConvertCheckAt: Date.now() };
      await updateAdVideoJob(job.id, { result: JSON.stringify(nextResult) });
      job.result = nextResult;
      await refreshAwsAdVideoJob(job);
    } catch (err) {
      console.error(`[creators] adVideoJob#${job.id} AWS status check failed:`, err);
      return res.status(502).json({ success: false, message: 'Could not retrieve AWS video-render status. Please retry.' });
    }
    try {
      jobRes = await query(
        `SELECT job.id, job.status, job.stage_message, job.progress, job.result,
                job.error_message, job.error_code, job.processing_started_at,
                0 AS queue_position
         FROM ad_video_jobs AS job WHERE job.id=$1 AND job.creator_id=$2`,
        [req.params.id, session],
      );
    } catch (err) {
      console.error(`[creators] adVideoJob#${job.id} refreshed status lookup failed:`, err);
      return res.status(500).json({ success: false, message: 'Could not retrieve video processing status.' });
    }
    job = jobRes.rows[0];
  }
  return res.json({
    success: true,
    data: {
      ...job,
      pipeline: job.result?.pipeline || null,
      estimated_remaining_seconds: job.status === 'processing'
        && job.processing_started_at
        && Number(job.progress) >= 5
        ? Math.max(0, Math.round(
          ((Date.now() - new Date(job.processing_started_at).getTime()) / 1000)
          * (100 - Number(job.progress)) / Number(job.progress),
        ))
        : null,
      result: job.status === 'done' ? job.result : null,
    },
  });
};

// Streams short Cloudinary results locally and redirects long AWS results to
// a short-lived signed URL, keeping large video bytes off the Render worker.
exports.downloadAdVideoJob = async (req, res) => {
  const session = getCreatorId(req);
  if (!session) return res.status(401).json({ success: false });

  const jobRes = await query(
    `SELECT status, output_path FROM ad_video_jobs WHERE id=$1 AND creator_id=$2`,
    [req.params.id, session],
  );
  if (!jobRes.rowCount) return res.status(404).json({ success: false, message: 'Job not found' });
  const { status, output_path: outputPath } = jobRes.rows[0];
  if (status !== 'done' || !outputPath) return res.status(409).json({ success: false, message: 'Video is not ready yet' });

  if (outputPath.startsWith('https://res.cloudinary.com/')) {
    const upstream = https.get(outputPath, (cloudinaryResponse) => {
      if (cloudinaryResponse.statusCode !== 200) {
        cloudinaryResponse.resume();
        if (!res.headersSent) {
          return res.status(502).json({
            success: false,
            message: `Cloudinary could not prepare the processed video (HTTP ${cloudinaryResponse.statusCode})`,
          });
        }
        return res.destroy(new Error(`Cloudinary video download failed: ${cloudinaryResponse.statusCode}`));
      }

      res.setHeader('Content-Type', cloudinaryResponse.headers['content-type'] || 'video/mp4');
      res.setHeader('Content-Disposition', 'attachment; filename="yepper-ad-video.mp4"');
      if (cloudinaryResponse.headers['content-length']) {
        res.setHeader('Content-Length', cloudinaryResponse.headers['content-length']);
      }
      cloudinaryResponse.pipe(res);
    });
    upstream.on('error', (err) => {
      console.error(`[creators] adVideoJob#${req.params.id} Cloudinary download failed:`, err.message);
      if (!res.headersSent) {
        res.status(502).json({ success: false, message: 'Could not retrieve the processed video from Cloudinary' });
      } else {
        res.destroy(err);
      }
    });
    return;
  }

  if (outputPath.startsWith('s3://')) {
    try {
      const url = new URL(outputPath);
      const { bucket } = getAwsVideoConfig();
      if (url.hostname !== bucket || !url.pathname.slice(1)) {
        return res.status(500).json({ success: false, message: 'The processed video storage reference is invalid.' });
      }
      const downloadUrl = await createOutputDownloadUrl({
        bucket,
        key: decodeURIComponent(url.pathname.slice(1)),
      });
      if (req.query.direct === '1') {
        return res.json({ success: true, data: { url: downloadUrl } });
      }
      return res.redirect(302, downloadUrl);
    } catch (err) {
      console.error(`[creators] adVideoJob#${req.params.id} S3 download URL error:`, err);
      return res.status(502).json({ success: false, message: 'Could not create a secure download link for the processed video.' });
    }
  }

  if (!fs.existsSync(outputPath)) return res.status(410).json({ success: false, message: 'This file has expired, please process the video again' });

  const ext = path.extname(outputPath) || '.mp4';
  res.download(outputPath, `yepper-ad-video${ext}`);
};

exports.getAdPosts = async (req, res) => {
  const userUuid = req.query.user_uuid;
  const provider = req.query.provider;
  if (!userUuid) return res.status(400).json({ success: false, message: 'user_uuid required' });
  try {
    const result = await query(
      `SELECT id, provider, tracking_code, tracking_num, platform_video_id, video_url,
              title, description, thumbnail_url, status, posted_at, views, likes, comments
       FROM ad_video_posts
       WHERE creator_id = $1 ${provider ? 'AND provider = $2' : ''}
       ORDER BY posted_at DESC LIMIT 30`,
      provider ? [userUuid, provider] : [userUuid],
    );

    const posts = result.rows;

    // Prefer live YouTube stats while retaining the last saved values on lookup failures.
    const ytPosts = posts.filter(p => p.provider === 'youtube' && p.platform_video_id);
    if (ytPosts.length) {
      try {
        const ytItems = await fetchYoutubeVideos(
          ytPosts.map((post) => post.platform_video_id),
          userUuid,
          'statistics,snippet',
        );
        const statsMap = new Map((ytItems || []).map((item) => [item.id, item]));
        for (const post of ytPosts) {
          const live = statsMap.get(post.platform_video_id);
          if (!live) continue;
          post.views = Number(live.statistics?.viewCount || 0);
          post.likes = Number(live.statistics?.likeCount || 0);
          post.comments = Number(live.statistics?.commentCount || 0);
          post.thumbnail_url = live.snippet?.thumbnails?.medium?.url
            || live.snippet?.thumbnails?.default?.url
            || post.thumbnail_url;
        }
      } catch (err) {
        console.error('[creators] getAdPosts live-stats error (non-fatal):', err?.message);
      }
    }

    return res.json({ success: true, data: posts });
  } catch (err) {
    console.error('[creators] getAdPosts error:', err);
    return res.status(500).json({ success: false });
  }
};

exports.refreshAllAdPostStats = async () => {
  try {
    const posts = await query(
      `SELECT id, creator_id, provider, platform_video_id
       FROM ad_video_posts
       WHERE status = 'live' AND platform_video_id IS NOT NULL
         AND (last_stats_at IS NULL OR last_stats_at < NOW() - INTERVAL '30 minutes')
       ORDER BY last_stats_at ASC NULLS FIRST
       LIMIT 100`,
    );
    for (const post of posts.rows) {
      try {
        if (post.provider === 'youtube') {
          const items = await fetchYoutubeVideos([post.platform_video_id], post.creator_id, 'statistics');
          const stats = items?.[0]?.statistics;
          if (stats) {
            await query(
              `UPDATE ad_video_posts SET views=$1, likes=$2, comments=$3, last_stats_at=NOW() WHERE id=$4`,
              [Number(stats.viewCount || 0), Number(stats.likeCount || 0), Number(stats.commentCount || 0), post.id],
            );
          }
        }
      } catch (err) {
        console.error(`[cron] Ad post ${post.id} stats refresh error:`, err?.message);
      }
    }
  } catch (err) {
    console.error('[cron] refreshAllAdPostStats error:', err?.message);
  }
};

// ─── Wallet ──────────────────────────────────────────────────────────────────

// Earnings land in a 'webOwner' wallet (publisher payouts) or 'advertiser' wallet
// (refund credits); 'creator' is not a wallet owner_type this schema uses.
// Prefer webOwner (actual earnings) over advertiser (spend/refund tracking only)
// when a user has both, same precedence as AdPromoter/WalletController.getWallet.
const WALLET_OWNER_TYPE_PRIORITY = `CASE owner_type WHEN 'webOwner' THEN 0 ELSE 1 END`;

exports.getWallet = async (req, res) => {
  const session = getCreatorId(req);
  if (!session) return res.status(401).json({ success: false, message: 'Not authenticated' });
  try {
    const result = await query(
      `SELECT * FROM wallets WHERE owner_id = $1 AND owner_type IN ('webOwner', 'advertiser')
       ORDER BY ${WALLET_OWNER_TYPE_PRIORITY} LIMIT 1`,
      [String(session)],
    );
    if (result.rowCount === 0) {
      // No wallet yet — return zero balance
      return res.json({ success: true, data: { balance: 0, currency: 'RWF', canWithdraw: false, nextWithdrawalAt: null } });
    }
    const w = result.rows[0];
    // Only the webOwner (earnings) wallet is withdrawable — the advertiser
    // wallet only tracks spend/refunds, same rule as AdPromoter/WalletController.
    const withdrawable = w.owner_type === 'webOwner';
    let canWithdraw = false;
    let nextWithdrawalAt = null;
    if (withdrawable) {
      const [cooldown, hold] = await Promise.all([
        getWithdrawalCooldown(w.id),
        getEarningsHold(w.id),
      ]);
      canWithdraw = cooldown.canWithdraw && hold.maturedBalance > 0;
      nextWithdrawalAt = !cooldown.canWithdraw
        ? cooldown.nextWithdrawalAt
        : (hold.maturedBalance <= 0 ? hold.availableAt : null);
    }
    return res.json({
      success: true,
      data: {
        balance: Number(w.balance || 0),
        currency: 'RWF',
        canWithdraw,
        nextWithdrawalAt,
      },
    });
  } catch (err) {
    console.error('[creators] GET /api/wallet error:', err);
    return res.status(500).json({ success: false, message: 'Failed to fetch wallet' });
  }
};

exports.getWalletTransactions = async (req, res) => {
  const session = getCreatorId(req);
  if (!session) return res.status(401).json({ success: false, message: 'Not authenticated' });
  try {
    const walletRes = await query(
      `SELECT id FROM wallets WHERE owner_id = $1 AND owner_type IN ('webOwner', 'advertiser')
       ORDER BY ${WALLET_OWNER_TYPE_PRIORITY} LIMIT 1`,
      [String(session)],
    );
    if (walletRes.rowCount === 0) return res.json({ success: true, data: [] });

    const walletId = walletRes.rows[0].id;
    const txRes = await query(
      `SELECT id, amount, type, description AS note, created_at
       FROM wallet_transactions WHERE wallet_id = $1 ORDER BY created_at DESC LIMIT 50`,
      [walletId],
    );
    const data = txRes.rows.map((r) => ({ ...r, direction: r.type === 'debit' ? 'out' : 'in' }));
    return res.json({ success: true, data });
  } catch (err) {
    console.error('[creators] GET /api/wallet/transactions error:', err);
    return res.status(500).json({ success: false, message: 'Failed to fetch transactions' });
  }
};

exports.createWalletWithdrawal = async (req, res) => {
  const session = getCreatorId(req);
  if (!session) return res.status(401).json({ success: false, message: 'Not authenticated' });

  const { amount, bankName, accountNumber, accountName, country, routingNumber, swiftCode } = req.body || {};
  if (!amount || amount <= 0)
    return res.status(400).json({ success: false, message: 'Invalid withdrawal amount' });
  if (!bankName || !accountNumber || !accountName || !country)
    return res.status(400).json({ success: false, message: 'All required bank details must be provided' });

  const client = await getClient();
  try {
    await client.query('BEGIN');

    // Withdrawals only come out of the webOwner (earnings) wallet.
    const { rows: [wallet] } = await client.query(
      `SELECT * FROM wallets WHERE owner_id = $1 AND owner_type = 'webOwner' LIMIT 1`,
      [String(session)],
    );
    if (!wallet) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Wallet not found' });
    }
    if (Number(wallet.balance) < Number(amount)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: 'Insufficient balance' });
    }

    const { canWithdraw, nextWithdrawalAt } = await getWithdrawalCooldown(wallet.id);
    if (!canWithdraw) {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: 'Withdrawal cooldown in effect', nextWithdrawalAt });
    }

    // Earnings only become withdrawable EARNINGS_HOLD_DAYS after they were
    // credited — a raw balance check above isn't enough, since it doesn't
    // know how recently that money actually landed in the wallet.
    const { maturedBalance, availableAt } = await getEarningsHold(wallet.id);
    if (Number(amount) > maturedBalance) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: 'Recent earnings are still in their 14-day holding period',
        maturedBalance,
        nextWithdrawalAt: availableAt,
      });
    }

    const { rows: existing } = await client.query(
      `SELECT id FROM withdrawal_requests WHERE wallet_id = $1 AND status = 'pending'`,
      [wallet.id],
    );
    if (existing.length) {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: 'You already have a pending withdrawal request.' });
    }

    const creator = await Creator.findById(session);
    const withdrawalRequest = await WithdrawalRequest.create({
      walletId: wallet.id,
      userId: String(session),
      userEmail: creator?.email || '',
      ownerType: 'webOwner',
      amount: parseFloat(amount),
      bankDetails: { bankName, accountNumber, accountName, country, routingNumber: routingNumber || '', swiftCode: swiftCode || '' },
      walletBalanceAtRequest: wallet.balance,
    });

    await client.query('COMMIT');
    return res.status(201).json({
      success: true,
      message: 'Withdrawal request submitted successfully',
      data: { id: withdrawalRequest.id, amount: withdrawalRequest.amount, status: withdrawalRequest.status, createdAt: withdrawalRequest.created_at },
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[creators] POST /api/wallet/withdrawal-request error:', err);
    return res.status(500).json({ success: false, message: 'Failed to create withdrawal request' });
  } finally {
    client.release();
  }
};

exports.getWalletWithdrawals = async (req, res) => {
  const session = getCreatorId(req);
  if (!session) return res.status(401).json({ success: false, message: 'Not authenticated' });
  try {
    const { rows } = await query(
      `SELECT * FROM withdrawal_requests WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
      [String(session)],
    );
    const data = rows.map((r) => ({
      id: r.id,
      amount: parseFloat(r.amount),
      status: r.status,
      bankDetails: r.bank_details,
      rejectionReason: r.rejection_reason,
      processedAt: r.processed_at,
      createdAt: r.created_at,
    }));
    return res.json({ success: true, data });
  } catch (err) {
    console.error('[creators] GET /api/wallet/withdrawal-requests error:', err);
    return res.status(500).json({ success: false, message: 'Failed to fetch withdrawal requests' });
  }
};

exports.cancelWalletWithdrawal = async (req, res) => {
  const session = getCreatorId(req);
  if (!session) return res.status(401).json({ success: false, message: 'Not authenticated' });
  try {
    const { requestId } = req.params;
    const { rows: [wr] } = await query(
      `SELECT * FROM withdrawal_requests WHERE id = $1 AND user_id = $2`,
      [requestId, String(session)],
    );
    if (!wr) return res.status(404).json({ success: false, message: 'Withdrawal request not found' });
    if (wr.status !== 'pending') return res.status(400).json({ success: false, message: 'Only pending requests can be cancelled' });

    await WithdrawalRequest.update(requestId, { status: 'cancelled' });
    return res.json({ success: true, message: 'Withdrawal request cancelled successfully' });
  } catch (err) {
    console.error('[creators] PATCH /api/wallet/withdrawal-request/:id/cancel error:', err);
    return res.status(500).json({ success: false, message: 'Failed to cancel withdrawal request' });
  }
};

// ─── Webhook verification ─────────────────────────────────────────────────────

exports.instagramWebhook = (req, res) => {
  const mode      = req.query['hub.mode'];
  const token     = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const VERIFY_TOKEN = 'yepper_secret_token_2026';

  if (mode && token) {
    if (mode === 'subscribe' && token === VERIFY_TOKEN) {
      console.log('[creators] WEBHOOK_VERIFIED');
      return res.status(200).send(challenge);
    }
    return res.sendStatus(403);
  }
};


// 'use strict';

// const crypto    = require('crypto');
// const dns       = require('dns/promises');
// const jwt       = require('jsonwebtoken');

// const { query, getClient } = require('../../config/db');
// const Creator   = require('../models/Creator');
// const { addSseClient, removeSseClient, broadcastUnreadCount, createNotification } = require('../utils/notificationUtils');
// const sendEmailNotification = require('../../controllers/emailService');
// const WithdrawalRequest = require('../../AdPromoter/models/WithdrawalModel');
// const { getWithdrawalCooldown, getEarningsHold } = require('../../AdPromoter/utils/withdrawalCooldown');

// // ─── JWT helpers ──────────────────────────────────────────────────────────────

// const JWT_SECRET = () => {
//   if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET environment variable is not set');
//   return process.env.JWT_SECRET;
// };

// function generateCreatorToken(creator) {
//   const payload = {
//     userId:     String(creator.id),
//     email:      creator.email      || undefined,
//     name:       creator.full_name  || undefined,
//     username:   creator.username   || undefined,
//     whatTheyDo: creator.what_they_do || undefined,
//   };
//   Object.keys(payload).forEach(k => payload[k] === undefined && delete payload[k]);
//   return jwt.sign(payload, JWT_SECRET(), { expiresIn: '7d' });
// }

// function getCreatorId(req) {
//   // The main login (app/api/auth/google/callback/route.ts) sets yepper_session
//   // as SameSite=Lax, scoped to the frontend's own domain — browsers never send
//   // that cross-site to this backend's domain. Direct cross-origin requests
//   // (video/image uploads, which can't go through the size-limited Vercel
//   // proxy) instead carry the same JWT as an Authorization: Bearer header,
//   // sourced from the non-httpOnly yepper_token cookie readable by frontend JS.
//   const authHeader = req.headers?.authorization;
//   const val = (authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null) || req.cookies?.yepper_session;
//   if (!val) return null;
//   if (val.split('.').length === 3) {
//     try {
//       const decoded = jwt.verify(val, JWT_SECRET());
//       return decoded.userId || decoded.id || null;
//     } catch {
//       return null;
//     }
//   }
//   return val; // legacy: raw integer stored as string
// }

// // ─── SMTP (creators-specific mailer) ─────────────────────────────────────────

// const FRONTEND_URL = process.env.FRONTEND_URL || process.env.FRONTEND_ORIGIN || 'http://localhost:3000';

// async function sendEmail(to, subject, html) {
//   try {
//     const result = await sendEmailNotification(to, subject, html);
//     if (result && result.skipped) {
//       console.log(`[creators] Skipping email to ${to}: ${result.reason}.`);
//       return false;
//     }
//     return true;
//   } catch (err) {
//     console.error('[creators] Failed to send email:', err);
//     return false;
//   }
// }

// // ─── Website helpers ──────────────────────────────────────────────────────────

// function normalizeWebsiteUrl(input) {
//   const raw = String(input || '').trim();
//   if (!raw) return null;
//   const withProtocol = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
//   try {
//     const url = new URL(withProtocol);
//     url.hash = '';
//     url.search = '';
//     const domain = url.hostname.replace(/^www\./i, '').toLowerCase();
//     if (!domain || !domain.includes('.')) return null;
//     return { url: url.toString().replace(/\/$/, ''), domain };
//   } catch {
//     return null;
//   }
// }

// function websiteVerificationRecords(domain, token) {
//   return {
//     method: 'TXT',
//     txtHost: '_yepper',
//     txtLookupHost: `_yepper.${domain}`,
//     txtValue: `yepper-site-verification=${token}`,
//   };
// }

// async function checkWebsiteExists(url) {
//   try {
//     let response = await fetch(url, { method: 'HEAD', redirect: 'follow' });
//     if (response.ok) return true;
//     response = await fetch(url, { method: 'GET', redirect: 'follow' });
//     return response.ok;
//   } catch {
//     return false;
//   }
// }

// async function checkDnsOwnership(domain, token) {
//   const records = websiteVerificationRecords(domain, token);
//   try {
//     const txtRecords = await dns.resolveTxt(records.txtLookupHost);
//     const flattened  = txtRecords.map((parts) => parts.join(''));
//     if (flattened.includes(records.txtValue)) return { verified: true, method: 'TXT' };
//   } catch {}
//   return { verified: false, method: null };
// }

// function secondsToDuration(seconds) {
//   if (seconds === null || seconds === undefined || Number.isNaN(Number(seconds))) return null;
//   const totalSeconds = Math.max(0, Math.floor(Number(seconds)));
//   const hours   = String(Math.floor(totalSeconds / 3600)).padStart(2, '0');
//   const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
//   const secs    = String(totalSeconds % 60).padStart(2, '0');
//   return `${hours}:${minutes}:${secs}`;
// }

// function emptyFirstPartyTraffic(domain) {
//   return { monthly_visits: 0, pageviews: 0, unique_visitors: 0, bounce_rate: 0, avg_duration: null, top_country: null, domain };
// }

// async function estimateWebsiteTraffic(domain) {
//   return { ...emptyFirstPartyTraffic(domain), mode: 'estimated' };
// }

// function formatCountdown(targetDate) {
//   const target = new Date(targetDate);
//   if (Number.isNaN(target.getTime())) return null;
//   const diff = target.getTime() - Date.now();
//   if (diff <= 0) return '00d 00h 00m';
//   const totalMinutes = Math.floor(diff / 60000);
//   const days    = Math.floor(totalMinutes / (60 * 24));
//   const hours   = Math.floor((totalMinutes % (60 * 24)) / 60);
//   const minutes = totalMinutes % 60;
//   return `${String(days).padStart(2, '0')}d ${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m`;
// }

// async function summarizeWebsiteTraffic(creatorId, domain) {
//   const result = await query(
//     `WITH events AS (
//        SELECT * FROM website_traffic_events
//        WHERE creator_id = $1 AND created_at >= NOW() - INTERVAL '30 days'
//      ),
//      sessions AS (
//        SELECT session_id,
//          COUNT(*) FILTER (WHERE event_type = 'pageview') AS pageviews,
//          MAX(duration_seconds) AS duration_seconds,
//          MAX(country) FILTER (WHERE country IS NOT NULL AND country != '') AS country
//        FROM events GROUP BY session_id
//      ),
//      top_country AS (
//        SELECT country FROM sessions WHERE country IS NOT NULL AND country != ''
//        GROUP BY country ORDER BY COUNT(*) DESC LIMIT 1
//      )
//      SELECT
//        COUNT(*)::int AS monthly_visits,
//        COALESCE(SUM(pageviews), 0)::int AS pageviews,
//        COUNT(*) FILTER (WHERE pageviews = 1)::int AS bounced_visits,
//        COALESCE(AVG(NULLIF(duration_seconds, 0)), 0)::float AS avg_duration_seconds,
//        (SELECT country FROM top_country) AS top_country,
//        (SELECT COUNT(DISTINCT visitor_hash)::int FROM events WHERE visitor_hash IS NOT NULL) AS unique_visitors
//      FROM sessions;`,
//     [creatorId],
//   );
//   const row = result.rows[0] || {};
//   const monthlyVisits      = Number(row.monthly_visits      || 0);
//   const pageviews          = Number(row.pageviews           || 0);
//   const bouncedVisits      = Number(row.bounced_visits      || 0);
//   const avgDurationSeconds = Number(row.avg_duration_seconds || 0);
//   return {
//     monthly_visits:  monthlyVisits,
//     pageviews,
//     unique_visitors: Number(row.unique_visitors || 0),
//     bounce_rate:     monthlyVisits > 0 ? Math.round((bouncedVisits / monthlyVisits) * 100) : 0,
//     avg_duration:    avgDurationSeconds > 0 ? secondsToDuration(avgDurationSeconds) : null,
//     top_country:     row.top_country || null,
//     domain,
//   };
// }

// async function buildWebsiteTrafficSnapshot({ creatorId, domain, websiteStatus, websiteTraffic, actualStatsAvailableAt, forceActual = false }) {
//   const actualReady    = actualStatsAvailableAt && new Date(actualStatsAvailableAt).getTime() <= Date.now();
//   const shouldUseActual = forceActual || actualReady;

//   if (websiteStatus !== 'verified') {
//     return websiteTraffic?.mode === 'actual'
//       ? websiteTraffic
//       : { ...emptyFirstPartyTraffic(domain), mode: 'estimated', next_update_at: actualStatsAvailableAt || null, countdown: actualStatsAvailableAt ? formatCountdown(actualStatsAvailableAt) : null };
//   }
//   if (!shouldUseActual) {
//     const estimate = websiteTraffic?.mode === 'estimated' ? websiteTraffic : await estimateWebsiteTraffic(domain);
//     return { ...estimate, mode: 'estimated', next_update_at: actualStatsAvailableAt || null, countdown: actualStatsAvailableAt ? formatCountdown(actualStatsAvailableAt) : null };
//   }
//   const actual = await summarizeWebsiteTraffic(creatorId, domain);
//   return { ...actual, mode: 'actual', next_update_at: actualStatsAvailableAt || null, countdown: actualStatsAvailableAt ? formatCountdown(actualStatsAvailableAt) : null };
// }

// // ─── SSE helpers ──────────────────────────────────────────────────────────────

// // SSE clients and notification helpers are in ../utils/notificationUtils.js

// // ─── Auth ─────────────────────────────────────────────────────────────────────

// exports.googleInitiate = (req, res) => {
//   const clientId     = process.env.GOOGLE_CLIENT_ID;
//   const redirectUri  = `${req.protocol}://${req.get('host')}/auth/creator/google/callback`;
//   if (!clientId) return res.status(500).json({ success: false, message: 'Google OAuth client ID not configured.' });

//   const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
//   authUrl.searchParams.set('client_id',     clientId);
//   authUrl.searchParams.set('redirect_uri',  redirectUri);
//   authUrl.searchParams.set('response_type', 'code');
//   authUrl.searchParams.set('scope',         'openid email profile');
//   authUrl.searchParams.set('access_type',   'online');
//   authUrl.searchParams.set('prompt',        'select_account');
//   res.redirect(authUrl.toString());
// };

// exports.googleCallback = async (req, res) => {
//   const { code } = req.query;
//   if (!code) return res.redirect(`${FRONTEND_URL}/login?error=missing_code`);

//   const clientId     = process.env.GOOGLE_CLIENT_ID;
//   const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
//   if (!clientId || !clientSecret) return res.redirect(`${FRONTEND_URL}/login?error=google_config_missing`);

//   const redirectUri = `${req.protocol}://${req.get('host')}/auth/creator/google/callback`;

//   try {
//     const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
//       method: 'POST',
//       headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
//       body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: 'authorization_code' }),
//     });
//     const tokenData = await tokenResponse.json().catch(() => null);
//     if (!tokenData) return res.redirect(`${FRONTEND_URL}/login?error=invalid_token_response`);

//     const accessToken = tokenData.access_token;
//     if (!accessToken) return res.redirect(`${FRONTEND_URL}/login?error=missing_access_token`);

//     const userInfoRes = await fetch(`https://www.googleapis.com/oauth2/v3/userinfo?access_token=${encodeURIComponent(accessToken)}`);
//     const userInfo    = await userInfoRes.json().catch(() => null);
//     if (!userInfo?.sub) return res.redirect(`${FRONTEND_URL}/login?error=invalid_user_info`);

//     const { id: creatorId, isNew } = await Creator.upsertFromGoogle({
//       googleId: userInfo.sub,
//       email:    userInfo.email    || '',
//       fullName: userInfo.name     || '',
//       avatar:   userInfo.picture  || '',
//     });

//     const creator = await Creator.findById(creatorId);
//     const token   = generateCreatorToken(creator || { id: creatorId });

//     if (isNew) {
//       const displayName = userInfo.name || userInfo.email || 'there';
//       createNotification(creatorId, 'welcome', 'Welcome to Yepper!',
//         `Hey ${displayName.split(' ')[0]}, your creator account is ready. Connect your social accounts and add your website to get started.`,
//         { icon: '🎉' }
//       ).catch(() => {});
//       sendEmail(
//         userInfo.email,
//         'Welcome to Yepper!',
//         `<div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:32px">
//           <h2 style="margin:0 0 8px">Welcome to Yepper, ${displayName.split(' ')[0]}!</h2>
//           <p style="color:#6b7280">Your creator account is ready. Here's how to get started:</p>
//           <ul style="color:#374151;padding-left:20px">
//             <li style="margin-bottom:8px">Connect your social media accounts (YouTube, Instagram, etc.)</li>
//             <li style="margin-bottom:8px">Add your website to start earning from ad placements</li>
//             <li style="margin-bottom:8px">Track your analytics and earnings from the dashboard</li>
//           </ul>
//           <a href="${FRONTEND_URL}/explore" style="display:inline-block;margin-top:16px;padding:12px 24px;background:#000;color:#fff;text-decoration:none;border-radius:8px;font-weight:600">Go to Dashboard →</a>
//         </div>`
//       ).catch(() => {});
//     }

//     // Video/image uploads now go straight from the browser to this backend
//     // (a different site than the Vercel frontend), so the cookie has to be
//     // SameSite=None+Secure to survive that cross-site request — gating this
//     // on NODE_ENV is fragile (depends on Render actually having it set);
//     // req.secure (via `trust proxy`) reflects the real scheme reliably.
//     res.cookie('yepper_session', token, {
//       httpOnly: true,
//       secure:   req.secure,
//       sameSite: req.secure ? 'none' : 'lax',
//       maxAge:   7 * 24 * 60 * 60 * 1000,
//       path:     '/',
//     });

//     if (!creator?.username || !creator?.what_they_do) {
//       return res.redirect(`${FRONTEND_URL}/choose-role`);
//     }
//     return res.redirect(`${FRONTEND_URL}/explore`);
//   } catch (err) {
//     console.error('[creators] Google OAuth callback error:', err);
//     return res.redirect(`${FRONTEND_URL}/login?error=server_error`);
//   }
// };

// exports.getSession = async (req, res) => {
//   const creatorId = getCreatorId(req);
//   if (!creatorId) return res.json({ success: false, message: 'No session.' });

//   const result = await query(
//     `SELECT id, google_id, email, full_name, avatar, username, what_they_do,
//             website_name, website_url, website_domain, website_status,
//             website_icon, website_traffic, website_tracking_started_at,
//             website_actual_stats_available_at, website_verified_at
//      FROM creators WHERE id = $1 LIMIT 1;`,
//     [creatorId],
//   );
//   if (result.rowCount === 0) return res.json({ success: false, message: 'Session not found.' });

//   const user = result.rows[0];
//   return res.json({
//     success: true,
//     data: {
//       user: {
//         user_uuid:    String(user.id),
//         id:           String(user.id),
//         google_id:    user.google_id,
//         fullname:     user.full_name ?? '',
//         email:        user.email,
//         username:     user.username ?? undefined,
//         what_they_do: user.what_they_do ?? undefined,
//         website: {
//           name:                     user.website_name   ?? undefined,
//           url:                      user.website_url    ?? undefined,
//           domain:                   user.website_domain ?? undefined,
//           status:                   user.website_status ?? 'not_connected',
//           icon:                     user.website_icon   ?? undefined,
//           traffic:                  user.website_traffic ?? {},
//           tracking_started_at:      user.website_tracking_started_at ?? undefined,
//           actual_stats_available_at:user.website_actual_stats_available_at ?? undefined,
//           verified_at:              user.website_verified_at ?? undefined,
//         },
//         avatar: user.avatar ?? undefined,
//         status: 'verified',
//         role:   'creator',
//       },
//     },
//   });
// };

// exports.checkUsername = async (req, res) => {
//   const raw = String(req.query.username ?? '').trim().toLowerCase();
//   if (!raw)              return res.json({ available: false, reason: 'Username is required.' });
//   if (raw.length < 3)   return res.json({ available: false, reason: 'Must be at least 3 characters.' });
//   if (raw.length > 50)  return res.json({ available: false, reason: 'Must be 50 characters or fewer.' });
//   if (!/^[a-z0-9_\.]+$/.test(raw)) return res.json({ available: false, reason: 'Only letters, numbers, _ and . allowed.' });
//   if (/^[_\.]/.test(raw) || /[_\.]$/.test(raw)) return res.json({ available: false, reason: 'Cannot start or end with _ or .' });

//   const available = await Creator.isUsernameAvailable(raw);
//   return res.json({ available, reason: available ? '' : 'Username is already taken.' });
// };

// exports.logout = (req, res) => {
//   res.clearCookie('yepper_session', { path: '/' });
//   return res.json({ success: true, message: 'Logged out.' });
// };

// // ─── Social stats ─────────────────────────────────────────────────────────────

// exports.getSocialStats = async (req, res) => {
//   const userUuid = req.query.user_uuid;
//   if (!userUuid) return res.status(400).json({ success: false, message: 'user_uuid required' });
//   try {
//     const result = await query(
//       `SELECT provider, username, followers_count, profile_url, connected_at,
//               COALESCE(total_views, 0) AS total_views, COALESCE(total_posts, 0) AS total_posts
//        FROM social_connections WHERE creator_id = $1 ORDER BY connected_at DESC`,
//       [userUuid],
//     );
//     const data = result.rows.map(r => ({
//       provider:  r.provider,
//       username:  r.username || '',
//       followers: Number(r.followers_count || 0),
//       avatar:    r.profile_url || '',
//       analysis: {
//         total_views:      Number(r.total_views  || 0),
//         total_posts:      Number(r.total_posts  || 0),
//         engagement_score: '0',
//         predicted_reach:  0,
//         predicted_likes:  0,
//         recommendation:   '',
//         ai_review:        '',
//         growth_trend:     'steady',
//       },
//     }));
//     return res.json({ success: true, data });
//   } catch (err) {
//     console.error('[creators] /api/social/stats error:', err);
//     return res.status(500).json({ success: false, message: 'Failed to fetch social stats' });
//   }
// };

// exports.getSocialVideoStats = async (req, res) => {
//   const { provider, user_uuid } = req.query;
//   if (!provider || !user_uuid) return res.status(400).json({ success: false, message: 'provider and user_uuid required' });
//   try {
//     const result = await query(
//       `SELECT * FROM (
//          SELECT DISTINCT ON (COALESCE(video_url, title))
//            title,
//            views,
//            likes,
//            0 AS comments,
//            published_at,
//            thumbnail_url AS thumbnail,
//            video_url     AS url
//          FROM social_video_stats
//          WHERE creator_id = $1 AND provider = $2
//          ORDER BY COALESCE(video_url, title), published_at DESC NULLS LAST, id DESC
//        ) deduped
//        ORDER BY published_at DESC NULLS LAST
//        LIMIT 5`,
//       [user_uuid, provider],
//     );
//     return res.json({ success: true, data: result.rows });
//   } catch (err) {
//     console.error('[creators] /api/social/video-stats error:', err);
//     return res.status(500).json({ success: false, message: 'Failed to fetch video stats' });
//   }
// };

// // GET /api/creators/public — public, no auth. Powers the marketing homepage:
// // every creator with a connected YouTube channel, plus their most recent videos.
// exports.getPublicCreators = async (req, res) => {
//   try {
//     const result = await query(
//       `SELECT
//          c.id, c.username, c.full_name, c.avatar, c.what_they_do,
//          sc.username    AS channel_name,
//          sc.profile_url AS channel_url,
//          sc.followers_count AS subscribers,
//          COALESCE(sc.total_views, 0) AS total_views,
//          COALESCE(v.videos, '[]'::json) AS videos
//        FROM creators c
//        JOIN social_connections sc ON sc.creator_id = c.id AND sc.provider = 'youtube'
//        LEFT JOIN LATERAL (
//          SELECT json_agg(t) AS videos FROM (
//            SELECT DISTINCT ON (COALESCE(video_url, title))
//              title, views, likes, published_at,
//              thumbnail_url AS thumbnail, video_url AS url
//            FROM social_video_stats
//            WHERE creator_id = c.id AND provider = 'youtube'
//            ORDER BY COALESCE(video_url, title), published_at DESC NULLS LAST, id DESC
//            LIMIT 4
//          ) t
//        ) v ON true
//        ORDER BY sc.followers_count DESC NULLS LAST, c.created_at DESC
//        LIMIT 60`,
//     );

//     const data = result.rows.map(r => ({
//       id:          String(r.id),
//       username:    r.username ?? '',
//       name:        r.full_name || r.username || 'Creator',
//       avatar:      r.avatar || null,
//       whatTheyDo:  r.what_they_do || null,
//       channelName: r.channel_name || r.full_name || '',
//       channelUrl:  r.channel_url || null,
//       subscribers: Number(r.subscribers || 0),
//       totalViews:  Number(r.total_views || 0),
//       videos:      r.videos || [],
//     }));

//     return res.json({ success: true, data });
//   } catch (err) {
//     console.error('[creators] /api/creators/public error:', err);
//     return res.status(500).json({ success: false, message: 'Failed to fetch creators' });
//   }
// };

// exports.disconnectSocial = async (req, res) => {
//   const session = getCreatorId(req);
//   if (!session) return res.status(401).json({ success: false });
//   try {
//     await query(`DELETE FROM social_connections WHERE creator_id=$1 AND provider=$2`, [session, req.params.provider]);
//     return res.json({ success: true });
//   } catch (err) {
//     console.error('[creators] disconnect error:', err);
//     return res.status(500).json({ success: false });
//   }
// };

// exports.refreshSocialStats = async (req, res) => {
//   const session = getCreatorId(req);
//   if (!session) return res.status(401).json({ success: false });
//   const { provider } = req.params;

//   if (provider !== 'youtube') return res.json({ success: false, message: 'Unsupported provider' });

//   try {
//     const conn = await query(
//       `SELECT access_token, refresh_token FROM social_connections WHERE creator_id=$1 AND provider=$2 LIMIT 1`,
//       [session, provider],
//     );
//     if (!conn.rowCount) return res.json({ success: false, message: 'Not connected' });

//     let { access_token: token, refresh_token: refreshToken } = conn.rows[0];

//     const fetchChannel = async (t) => {
//       try {
//         const r = await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&mine=true', {
//           headers: { Authorization: `Bearer ${t}` },
//         });
//         if (r.status !== 200) return null;
//         return r.json().catch(() => null);
//       } catch { return null; }
//     };

//     let channelData = await fetchChannel(token);

//     // Access token expired — try to refresh
//     if (!channelData?.items?.[0] && refreshToken) {
//       const clientId     = process.env.YOUTUBE_CLIENT_ID;
//       const clientSecret = process.env.YOUTUBE_CLIENT_SECRET;
//       if (clientId && clientSecret) {
//         const refreshRes  = await fetch('https://oauth2.googleapis.com/token', {
//           method: 'POST',
//           headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
//           body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refreshToken, client_id: clientId, client_secret: clientSecret }),
//         });
//         const refreshData = await refreshRes.json().catch(() => null);
//         if (refreshData?.access_token) {
//           token = refreshData.access_token;
//           await query(`UPDATE social_connections SET access_token=$1 WHERE creator_id=$2 AND provider=$3`, [token, session, provider]);
//           channelData = await fetchChannel(token);
//         }
//       }
//     }

//     const channel = channelData?.items?.[0];
//     if (!channel) return res.json({ success: false, message: 'Could not refresh channel data' });

//     await query(
//       `UPDATE social_connections SET followers_count=$1, total_views=$2, total_posts=$3, username=$4 WHERE creator_id=$5 AND provider=$6`,
//       [Number(channel.statistics?.subscriberCount || 0), Number(channel.statistics?.viewCount || 0),
//        Number(channel.statistics?.videoCount || 0), channel.snippet?.title || '', session, provider],
//     );

//     // Refresh last 5 videos — read the channel's uploads playlist directly rather than
//     // search.list, which can lag behind for just-published videos (search indexing delay).
//     try {
//       const uploadsPlaylistId = channel.contentDetails?.relatedPlaylists?.uploads;
//       const playlistRes  = uploadsPlaylistId
//         ? await fetch(`https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&playlistId=${uploadsPlaylistId}&maxResults=5`, { headers: { Authorization: `Bearer ${token}` } })
//         : null;
//       const playlistData = playlistRes ? await playlistRes.json().catch(() => null) : null;
//       const videoIds   = (playlistData?.items || []).map((it) => it.contentDetails?.videoId).filter(Boolean);
//       if (videoIds.length) {
//         const vidsRes  = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${videoIds.join(',')}`, { headers: { Authorization: `Bearer ${token}` } });
//         const vidsData = await vidsRes.json().catch(() => null);
//         if (Array.isArray(vidsData?.items)) {
//           for (const v of vidsData.items) {
//             await query(
//               `INSERT INTO social_video_stats (creator_id, provider, title, views, likes, published_at, thumbnail_url, video_url)
//                VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
//                ON CONFLICT (creator_id, provider, video_url) WHERE video_url IS NOT NULL DO UPDATE SET
//                  title=EXCLUDED.title, views=EXCLUDED.views, likes=EXCLUDED.likes,
//                  published_at=EXCLUDED.published_at, thumbnail_url=EXCLUDED.thumbnail_url, fetched_at=NOW()`,
//               [session, 'youtube', v.snippet?.title || '', Number(v.statistics?.viewCount || 0),
//                Number(v.statistics?.likeCount || 0),
//                v.snippet?.publishedAt ? new Date(v.snippet.publishedAt) : null,
//                v.snippet?.thumbnails?.default?.url || '', `https://youtu.be/${v.id}`],
//             );
//           }
//           // Keep only the 5 most recent videos per creator/provider
//           await query(
//             `DELETE FROM social_video_stats WHERE creator_id=$1 AND provider=$2
//              AND id NOT IN (SELECT id FROM social_video_stats WHERE creator_id=$1 AND provider=$2 ORDER BY published_at DESC NULLS LAST, id DESC LIMIT 5)`,
//             [session, 'youtube'],
//           );
//         }
//       }
//     } catch (err) {
//       console.error('[creators] Video refresh error (non-fatal):', err);
//     }

//     return res.json({ success: true });
//   } catch (err) {
//     console.error('[creators] refreshSocialStats error:', err);
//     return res.status(500).json({ success: false });
//   }
// };

// // ─── Notifications ────────────────────────────────────────────────────────────

// exports.getNotifications = async (req, res) => {
//   const session = getCreatorId(req);
//   if (!session) return res.status(401).json({ success: false, message: 'Not authenticated' });
//   try {
//     const limit  = Math.min(parseInt(req.query.limit)  || 20, 100);
//     const offset = Math.max(parseInt(req.query.offset) || 0,  0);
//     const [result, countResult] = await Promise.all([
//       query(
//         `SELECT id, type, title, body, meta, is_read, created_at
//          FROM notifications WHERE creator_id = $1
//          ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
//         [session, limit, offset],
//       ),
//       query(
//         `SELECT COUNT(*)::int AS unread FROM notifications WHERE creator_id = $1 AND is_read = false`,
//         [session],
//       ),
//     ]);
//     return res.json({ success: true, data: result.rows, meta: { unread: countResult.rows[0]?.unread ?? 0 } });
//   } catch (err) {
//     console.error('[creators] /api/notifications error:', err);
//     return res.status(500).json({ success: false, message: 'Failed to fetch notifications' });
//   }
// };

// exports.markNotificationsRead = async (req, res) => {
//   const session = getCreatorId(req);
//   if (!session) return res.status(401).json({ success: false, message: 'Not authenticated' });
//   try {
//     const { id } = req.body;
//     if (id) {
//       await query(`UPDATE notifications SET is_read=true WHERE id=$1 AND creator_id=$2`, [id, session]);
//     } else {
//       await query(`UPDATE notifications SET is_read=true WHERE creator_id=$1 AND is_read=false`, [session]);
//     }
//     broadcastUnreadCount(session).catch(() => {});
//     return res.json({ success: true });
//   } catch (err) {
//     console.error('[creators] mark-read error:', err);
//     return res.status(500).json({ success: false });
//   }
// };

// exports.deleteNotification = async (req, res) => {
//   const session = getCreatorId(req);
//   if (!session) return res.status(401).json({ success: false, message: 'Not authenticated' });
//   try {
//     await query(`DELETE FROM notifications WHERE id=$1 AND creator_id=$2`, [req.params.id, session]);
//     broadcastUnreadCount(session).catch(() => {});
//     return res.json({ success: true });
//   } catch (err) {
//     console.error('[creators] delete notification error:', err);
//     return res.status(500).json({ success: false });
//   }
// };

// exports.notificationsStream = (req, res) => {
//   const session = getCreatorId(req);
//   if (!session) return res.status(401).end();

//   res.setHeader('Content-Type', 'text/event-stream');
//   res.setHeader('Cache-Control', 'no-cache');
//   res.setHeader('Connection', 'keep-alive');
//   res.flushHeaders();

//   const creatorId = session;
//   addSseClient(creatorId, res);
//   broadcastUnreadCount(creatorId);
//   req.on('close', () => removeSseClient(creatorId, res));
// };

// // ─── Website ─────────────────────────────────────────────────────────────────

// exports.getWebsite = async (req, res) => {
//   const session = getCreatorId(req);
//   if (!session) return res.status(401).json({ success: false, message: 'Not authenticated' });
//   try {
//     const data = await Creator.getWebsite(session);
//     if (!data) return res.status(404).json({ success: false, message: 'Creator not found' });
//     return res.json({ success: true, data });
//   } catch (err) {
//     console.error('[creators] GET /api/website error:', err);
//     return res.status(500).json({ success: false });
//   }
// };

// exports.startWebsite = async (req, res) => {
//   const session = getCreatorId(req);
//   if (!session) return res.status(401).json({ success: false, message: 'Not authenticated' });

//   const { websiteUrl, websiteName } = req.body;
//   const normalized = normalizeWebsiteUrl(websiteUrl);
//   if (!normalized) return res.status(400).json({ success: false, message: 'Invalid website URL' });

//   try {
//     const token   = crypto.randomBytes(32).toString('hex');
//     const records = websiteVerificationRecords(normalized.domain, token);

//     await query(
//       `UPDATE creators SET
//          website_url=$2, website_domain=$3, website_name=$4,
//          website_status='pending', website_verification_token=$5,
//          website_verification_method=$6, website_verification_host=$7,
//          website_verification_value=$8, updated_at=NOW()
//        WHERE id=$1`,
//       [session, normalized.url, normalized.domain, websiteName || normalized.domain,
//        token, records.method, records.txtHost, records.txtValue],
//     );
//     return res.json({ success: true, data: { ...records, token } });
//   } catch (err) {
//     console.error('[creators] POST /api/website/start error:', err);
//     return res.status(500).json({ success: false });
//   }
// };

// exports.verifyWebsite = async (req, res) => {
//   const session = getCreatorId(req);
//   if (!session) return res.status(401).json({ success: false, message: 'Not authenticated' });
//   try {
//     const result = await query(
//       `SELECT website_domain, website_verification_token FROM creators WHERE id=$1 LIMIT 1`,
//       [session],
//     );
//     if (result.rowCount === 0) return res.status(404).json({ success: false });

//     const { website_domain: domain, website_verification_token: token } = result.rows[0];
//     if (!domain || !token) return res.status(400).json({ success: false, message: 'No verification pending' });

//     const check = await checkDnsOwnership(domain, token);
//     if (!check.verified) return res.json({ success: false, verified: false, message: 'DNS TXT record not found yet' });

//     const trackingToken   = crypto.randomBytes(16).toString('hex');
//     const trackingStartedAt = new Date();
//     const actualStatsAt   = new Date(trackingStartedAt.getTime() + 30 * 24 * 60 * 60 * 1000);

//     await query(
//       `UPDATE creators SET
//          website_status='verified', website_verification_method=$2,
//          website_tracking_token=$3, website_tracking_started_at=$4,
//          website_actual_stats_available_at=$5, website_verified_at=NOW(), updated_at=NOW()
//        WHERE id=$1`,
//       [session, check.method, trackingToken, trackingStartedAt, actualStatsAt],
//     );
//     return res.json({ success: true, verified: true });
//   } catch (err) {
//     console.error('[creators] POST /api/website/verify error:', err);
//     return res.status(500).json({ success: false });
//   }
// };

// exports.refreshTraffic = async (req, res) => {
//   const session = getCreatorId(req);
//   if (!session) return res.status(401).json({ success: false, message: 'Not authenticated' });
//   try {
//     const result = await query(
//       `SELECT website_domain, website_status, website_traffic, website_actual_stats_available_at
//        FROM creators WHERE id=$1 LIMIT 1`,
//       [session],
//     );
//     if (result.rowCount === 0) return res.status(404).json({ success: false });

//     const creator  = result.rows[0];
//     const snapshot = await buildWebsiteTrafficSnapshot({
//       creatorId:              session,
//       domain:                 creator.website_domain,
//       websiteStatus:          creator.website_status,
//       websiteTraffic:         creator.website_traffic,
//       actualStatsAvailableAt: creator.website_actual_stats_available_at,
//       forceActual:            true,
//     });
//     await query(`UPDATE creators SET website_traffic=$2, updated_at=NOW() WHERE id=$1`, [session, JSON.stringify(snapshot)]);
//     return res.json({ success: true, data: snapshot });
//   } catch (err) {
//     console.error('[creators] traffic refresh error:', err);
//     return res.status(500).json({ success: false });
//   }
// };

// exports.deleteWebsite = async (req, res) => {
//   const session = getCreatorId(req);
//   if (!session) return res.status(401).json({ success: false, message: 'Not authenticated' });
//   try {
//     await Creator.clearWebsite(session);
//     return res.json({ success: true });
//   } catch (err) {
//     console.error('[creators] DELETE /api/website error:', err);
//     return res.status(500).json({ success: false });
//   }
// };

// exports.connectWebsite = async (req, res) => {
//   const session = getCreatorId(req);
//   if (!session) return res.status(401).json({ success: false, message: 'Not authenticated' });

//   const { websiteUrl, websiteName } = req.body;
//   const normalized = normalizeWebsiteUrl(websiteUrl);
//   if (!normalized) return res.status(400).json({ success: false, message: 'Invalid URL' });

//   try {
//     await query(
//       `UPDATE creators SET website_url=$2, website_domain=$3, website_name=$4,
//          website_status='pending', updated_at=NOW() WHERE id=$1`,
//       [session, normalized.url, normalized.domain, websiteName || normalized.domain],
//     );
//     return res.json({ success: true, data: { url: normalized.url, domain: normalized.domain } });
//   } catch (err) {
//     console.error('[creators] /api/website/connect error:', err);
//     return res.status(500).json({ success: false });
//   }
// };

// // ─── Adsense bridge ───────────────────────────────────────────────────────────

// exports.getHandoffData = async (req, res) => {
//   const { token } = req.params;
//   try {
//     const result = await query(
//       `SELECT ah.*, c.website_domain, c.website_url, c.full_name, c.email
//        FROM adsense_handoffs ah
//        JOIN creators c ON c.id = ah.creator_id
//        WHERE ah.handoff_token = $1 AND ah.status = 'active' LIMIT 1`,
//       [token],
//     );
//     if (result.rowCount === 0) return res.status(404).json({ success: false, message: 'Handoff not found or expired' });
//     return res.json({ success: true, data: result.rows[0] });
//   } catch (err) {
//     console.error('[creators] handoff data error:', err);
//     return res.status(500).json({ success: false });
//   }
// };

// exports.adsenseProceed = async (req, res) => {
//   const session = getCreatorId(req);
//   if (!session) return res.status(401).json({ success: false, message: 'Not authenticated' });
//   try {
//     const creatorResult = await query(`SELECT website_domain FROM creators WHERE id=$1 LIMIT 1`, [session]);
//     if (creatorResult.rowCount === 0) return res.status(404).json({ success: false });

//     const handoffToken = crypto.randomBytes(32).toString('hex');
//     await query(
//       `INSERT INTO adsense_handoffs (creator_id, website_domain, handoff_token) VALUES ($1,$2,$3)`,
//       [session, creatorResult.rows[0].website_domain, handoffToken],
//     );

//     const ADSENSE_FRONTEND = process.env.THIRD_PARTY_WEBSITE_URL || `${FRONTEND_URL}/adsense`;
//     return res.json({ success: true, redirect: `${ADSENSE_FRONTEND}?handoff=${handoffToken}` });
//   } catch (err) {
//     console.error('[creators] adsense proceed error:', err);
//     return res.status(500).json({ success: false });
//   }
// };

// exports.redeemHandoff = async (req, res) => {
//   const { token } = req.params;
//   try {
//     const result = await query(
//       `UPDATE adsense_handoffs SET status='used', used_at=NOW()
//        WHERE handoff_token=$1 AND status='active' RETURNING *`,
//       [token],
//     );
//     if (result.rowCount === 0) return res.status(404).json({ success: false, message: 'Invalid or expired handoff token' });
//     return res.json({ success: true, data: result.rows[0] });
//   } catch (err) {
//     console.error('[creators] adsense handoff redeem error:', err);
//     return res.status(500).json({ success: false });
//   }
// };

// // ─── Social OAuth ─────────────────────────────────────────────────────────────

// exports.socialConnect = (req, res) => {
//   const { provider }  = req.params;
//   const { user_uuid } = req.query;
//   const backendUrl    = process.env.BACKEND_URL || `${req.protocol}://${req.get('host')}`;

//   if (provider === 'youtube') {
//     const clientId    = process.env.YOUTUBE_CLIENT_ID;
//     const redirectUri = `${backendUrl}/api/connect/youtube/callback`;
//     if (!clientId) return res.status(500).json({ error: 'YouTube client ID not configured' });

//     const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
//     authUrl.searchParams.set('client_id',     clientId);
//     authUrl.searchParams.set('redirect_uri',  redirectUri);
//     authUrl.searchParams.set('response_type', 'code');
//     authUrl.searchParams.set('scope',         'https://www.googleapis.com/auth/youtube https://www.googleapis.com/auth/youtube.upload');
//     authUrl.searchParams.set('access_type',   'offline');
//     // Google only issues a refresh_token on a user's first consent for this app+scope —
//     // without forcing the consent screen again, a reconnect can silently come back with
//     // no refresh_token, leaving the connection stuck once the access token expires.
//     authUrl.searchParams.set('prompt',        'consent');
//     authUrl.searchParams.set('state',         user_uuid || '');
//     return res.redirect(authUrl.toString());
//   }
//   return res.status(400).json({ error: `Unsupported provider: ${provider}` });
// };

// exports.socialConnectCallback = async (req, res) => {
//   const { provider }    = req.params;
//   const { code, state } = req.query;
//   // Prefer state (set by the proxy), but fall back to server-side session cookie if present.
//   const userUuidFromState = state;
//   const userUuid = userUuidFromState || getCreatorId(req) || null;
//   const backendUrl      = process.env.BACKEND_URL || `${req.protocol}://${req.get('host')}`;

//   if (provider === 'youtube') {
//     const clientId     = process.env.YOUTUBE_CLIENT_ID;
//     const clientSecret = process.env.YOUTUBE_CLIENT_SECRET;
//     const redirectUri  = `${backendUrl}/api/connect/youtube/callback`;

//     if (!clientId || !clientSecret) {
//       return res.redirect(`${FRONTEND_URL}/oauth-callback?error=config_missing`);
//     }

//     // Validate userUuid is a usable integer ID before any DB work
//     const parsedId = parseInt(userUuid, 10);
//     if (!userUuid || isNaN(parsedId)) {
//       console.error('[creators] YouTube callback: invalid or missing creator ID in state', { userUuid });
//       return res.redirect(`${FRONTEND_URL}/oauth-callback?error=session_missing`);
//     }
//     const creatorId = String(parsedId);

//     try {
//       const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
//         method: 'POST',
//         headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
//         body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: 'authorization_code' }),
//       });
//       const tokenData = await tokenRes.json().catch(() => null);
//       if (!tokenData || !tokenData.access_token) {
//         console.error('[creators] YouTube token exchange failed', { tokenData });
//         return res.redirect(`${FRONTEND_URL}/oauth-callback?error=token_error`);
//       }

//       const channelRes  = await fetch(`https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&mine=true`, { headers: { Authorization: `Bearer ${tokenData.access_token}` } });
//       const channelData = await channelRes.json().catch(() => null);
//       const channel     = channelData?.items?.[0];

//       if (!channel) {
//         console.error('[creators] YouTube channel fetch failed', { channelData });
//         return res.redirect(`${FRONTEND_URL}/oauth-callback?error=channel_missing`);
//       }

//       await query(
//         `INSERT INTO social_connections (creator_id, provider, username, followers_count, profile_url, access_token, refresh_token, total_views, total_posts)
//          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
//          ON CONFLICT (creator_id, provider) DO UPDATE SET
//            username=EXCLUDED.username, followers_count=EXCLUDED.followers_count,
//            access_token=EXCLUDED.access_token, refresh_token=EXCLUDED.refresh_token,
//            total_views=EXCLUDED.total_views, total_posts=EXCLUDED.total_posts,
//            connected_at=NOW()`,
//         [creatorId, 'youtube', channel.snippet?.title || '', Number(channel.statistics?.subscriberCount || 0),
//          `https://youtube.com/channel/${channel.id}`, tokenData.access_token, tokenData.refresh_token || null,
//          Number(channel.statistics?.viewCount || 0), Number(channel.statistics?.videoCount || 0)],
//       );

//       const channelName = channel.snippet?.title || 'your channel';
//       const subscribers = Number(channel.statistics?.subscriberCount || 0).toLocaleString();
//       createNotification(creatorId, 'social_connected', 'YouTube Connected',
//         `${channelName} connected successfully — ${subscribers} subscribers`,
//         { provider: 'youtube', channel_id: channel.id, channel_name: channelName }
//       ).catch(() => {});

//       // Fetch latest 5 videos and store basic stats so frontend can show estimates immediately.
//       // Reads the channel's uploads playlist directly rather than search.list, which can lag
//       // behind for just-published videos (search indexing delay) — common right after connect.
//       try {
//         const uploadsPlaylistId = channel.contentDetails?.relatedPlaylists?.uploads;
//         const playlistRes = uploadsPlaylistId
//           ? await fetch(`https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&playlistId=${uploadsPlaylistId}&maxResults=5`, {
//               headers: { Authorization: `Bearer ${tokenData.access_token}` },
//             })
//           : null;
//         const playlistData = playlistRes ? await playlistRes.json().catch(() => null) : null;
//         const videoIds = (playlistData?.items || []).map((it) => it.contentDetails?.videoId).filter(Boolean);
//         if (videoIds.length) {
//           const vidsRes = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${videoIds.join(',')}`, {
//             headers: { Authorization: `Bearer ${tokenData.access_token}` },
//           });
//           const vidsData = await vidsRes.json().catch(() => null);
//           if (Array.isArray(vidsData?.items)) {
//             for (const v of vidsData.items) {
//               await query(
//                 `INSERT INTO social_video_stats (creator_id, provider, title, views, likes, published_at, thumbnail_url, video_url)
//                  VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
//                  ON CONFLICT (creator_id, provider, video_url) DO UPDATE SET
//                    title=EXCLUDED.title, views=EXCLUDED.views, likes=EXCLUDED.likes,
//                    published_at=EXCLUDED.published_at, thumbnail_url=EXCLUDED.thumbnail_url, fetched_at=NOW()`,
//                 [creatorId, 'youtube', v.snippet?.title || '', Number(v.statistics?.viewCount || 0),
//                  Number(v.statistics?.likeCount || 0),
//                  v.snippet?.publishedAt ? new Date(v.snippet.publishedAt) : null,
//                  v.snippet?.thumbnails?.default?.url || '', `https://youtu.be/${v.id}`],
//               );
//             }
//             // Keep only the 5 most recent videos per creator/provider
//             await query(
//               `DELETE FROM social_video_stats WHERE creator_id=$1 AND provider=$2
//                AND id NOT IN (SELECT id FROM social_video_stats WHERE creator_id=$1 AND provider=$2 ORDER BY published_at DESC NULLS LAST, id DESC LIMIT 5)`,
//               [creatorId, 'youtube'],
//             );
//           }
//         }
//       } catch (err) {
//         console.error('[creators] Failed to fetch/store youtube videos (non-fatal):', err);
//       }

//       return res.redirect(`${FRONTEND_URL}/oauth-callback?success=youtube`);
//     } catch (err) {
//       console.error('[creators] YouTube callback error:', err && err.stack ? err.stack : err);
//       return res.redirect(`${FRONTEND_URL}/oauth-callback?error=server_error`);
//     }
//   }
//   return res.redirect(`${FRONTEND_URL}/oauth-callback?error=unsupported_provider`);
// };

// // ─── Ad Video Posts ───────────────────────────────────────────────────────────

// const fs = require('fs');
// const https = require('https');
// const { memLog } = require('../utils/adOverlay');

// const TRACKING_PREFIXES = { youtube: 'YT', instagram: 'IG', facebook: 'FB' };

// function trackingCode(provider, num) {
//   const prefix = TRACKING_PREFIXES[provider] || provider.toUpperCase().slice(0, 2);
//   return `#YPR-${prefix}-${String(num).padStart(3, '0')}`;
// }

// // Serializes every ad-video job's platform upload onto a single chain so
// // uploads landing at once never compete for the same Render instance's
// // CPU/RAM at the same time. Jobs sit at status='queued' until their turn.
// let adVideoJobQueueTail = Promise.resolve();
// function enqueueAdVideoJob(jobId, params) {
//   adVideoJobQueueTail = adVideoJobQueueTail
//     .then(() => runAdVideoJob(jobId, params))
//     .catch((err) => console.error(`[creators] adVideoJob#${jobId} crashed:`, err?.stack || err));
// }

// async function updateAdVideoJob(jobId, fields) {
//   const cols = Object.keys(fields);
//   const sets = cols.map((c, i) => `${c} = $${i + 1}`);
//   const values = cols.map((c) => fields[c]);
//   await query(
//     `UPDATE ad_video_jobs SET ${sets.join(', ')}, updated_at = NOW() WHERE id = $${cols.length + 1}`,
//     [...values, jobId],
//   );
// }

// exports.postAdVideo = async (req, res) => {
//   const session = getCreatorId(req);
//   if (!session) return res.status(401).json({ success: false });

//   const { provider } = req.params;
//   const { title = '', description = '', privacy = 'public' } = req.body;

//   const videoFile = req.files?.video?.[0];
//   if (!videoFile) return res.status(400).json({ success: false, message: 'No video file uploaded' });

//   memLog(`postAdVideo:after-multer-upload (${(videoFile.size / 1024 / 1024).toFixed(1)}MB)`);

//   // The creator has already edited the ad creative into this video file
//   // themselves (downloaded from their pending claims, see getPendingClaims) —
//   // this just relays the finished file to YouTube. claimedSlotTypes marks
//   // which advertiser claims that covers, so they get marked "used".
//   let claimedSlotTypes = [];
//   try { claimedSlotTypes = JSON.parse(req.body.claimedSlotTypes || '[]'); } catch { claimedSlotTypes = []; }

//   const jobRes = await query(
//     `INSERT INTO ad_video_jobs (creator_id, provider, status, stage_message) VALUES ($1,$2,'queued','Queued') RETURNING id`,
//     [session, provider],
//   );
//   const jobId = jobRes.rows[0].id;

//   // Respond now — the platform upload runs in the background. The video is
//   // already fully received at this point (multer wrote it to disk before
//   // this handler even ran), so this response is fast regardless of video
//   // length, and never sits in a held-open request for Render's reverse-proxy
//   // timeout to kill.
//   res.json({ success: true, data: { jobId } });

//   enqueueAdVideoJob(jobId, { session, provider, title, description, privacy, videoFile, claimedSlotTypes });
// };

// async function runAdVideoJob(jobId, { session, provider, title, description, privacy, videoFile, claimedSlotTypes }) {
//   // Continuous sampler — before/after checkpoints only catch the net change
//   // between steps, not a peak that happens mid-call.
//   let peakRss = process.memoryUsage().rss;
//   const memSampler = setInterval(() => {
//     const rss = process.memoryUsage().rss;
//     if (rss > peakRss) peakRss = rss;
//     console.log(`[memlog] adVideoJob#${jobId}:tick RSS=${(rss / 1024 / 1024).toFixed(1)}MB`);
//   }, 1000);

//   const videoPath = videoFile.path;
//   const videoMime = videoFile.mimetype || 'video/mp4';
//   const videoSize = videoFile.size;

//   const cleanup = () => {
//     try { fs.unlinkSync(videoFile.path); } catch {}
//   };

//   try {
//     // The creator has already burned the ad creative into this video file
//     // themselves before uploading — this just relays it to YouTube.
//     await updateAdVideoJob(jobId, { status: 'uploading', stage_message: 'Uploading to YouTube…' });

//     const conn = await query(
//       `SELECT access_token FROM social_connections WHERE creator_id=$1 AND provider=$2 LIMIT 1`,
//       [session, provider],
//     );
//     if (!conn.rowCount) {
//       cleanup();
//       await updateAdVideoJob(jobId, { status: 'error', error_message: `Not connected to ${provider}` });
//       return;
//     }
//     const { access_token } = conn.rows[0];

//     // Atomically get next tracking number
//     const seqRes = await query(
//       `INSERT INTO ad_tracking_sequences (provider, last_id) VALUES ($1, 1)
//        ON CONFLICT (provider) DO UPDATE SET last_id = ad_tracking_sequences.last_id + 1
//        RETURNING last_id`,
//       [provider],
//     );
//     const trackingNum = seqRes.rows[0].last_id;
//     const code = trackingCode(provider, trackingNum);

//     const fullDescription = description ? `${description}\n\n${code}` : code;

//     if (provider === 'youtube') {
//       // 1. Initiate resumable upload session
//       const initRes = await fetch(
//         'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
//         {
//           method: 'POST',
//           headers: {
//             Authorization: `Bearer ${access_token}`,
//             'Content-Type': 'application/json; charset=UTF-8',
//             'X-Upload-Content-Type': videoMime,
//             'X-Upload-Content-Length': String(videoSize),
//           },
//           body: JSON.stringify({
//             snippet: { title: title || 'Ad Video', description: fullDescription, categoryId: '22' },
//             status:  { privacyStatus: privacy },
//           }),
//         },
//       );

//       if (!initRes.ok) {
//         cleanup();
//         if (initRes.status === 401 || initRes.status === 403) {
//           await updateAdVideoJob(jobId, { status: 'error', error_code: 'reconnect_required', error_message: 'YouTube upload not authorized. Please reconnect your YouTube account to grant upload permissions.' });
//         } else {
//           await updateAdVideoJob(jobId, { status: 'error', error_message: 'Failed to start YouTube upload' });
//         }
//         return;
//       }

//       const uploadUrl = initRes.headers.get('location');
//       if (!uploadUrl) {
//         cleanup();
//         await updateAdVideoJob(jobId, { status: 'error', error_message: 'YouTube did not return upload URL' });
//         return;
//       }

//       // 2. Stream the file to YouTube via a raw https.request + pipe() —
//       // fetch()/undici's handling of a Node Readable body as a streaming
//       // request is version-dependent and can silently buffer the whole file
//       // internally despite duplex:'half', which is indistinguishable from
//       // the outside but still OOMs a memory-limited instance. pipe() over
//       // a plain http.ClientRequest has well-defined backpressure and never
//       // holds more than a small chunk of the file in memory at once.
//       memLog(`adVideoJob#${jobId}:before-youtube-upload (${(videoSize / 1024 / 1024).toFixed(1)}MB)`);
//       let uploadResult;
//       try {
//         uploadResult = await new Promise((resolve, reject) => {
//           const target = new URL(uploadUrl);
//           const putReq = https.request({
//             hostname: target.hostname,
//             path: target.pathname + (target.search || ''),
//             method: 'PUT',
//             headers: { 'Content-Type': videoMime, 'Content-Length': String(videoSize) },
//           }, (putRes) => {
//             const chunks = [];
//             putRes.on('data', (c) => chunks.push(c));
//             putRes.on('end', () => resolve({ statusCode: putRes.statusCode, body: Buffer.concat(chunks).toString('utf8') }));
//           });
//           putReq.on('error', reject);
//           const fileStream = fs.createReadStream(videoPath);
//           fileStream.on('error', reject);
//           fileStream.pipe(putReq);
//         });
//       } finally {
//         cleanup();
//       }
//       memLog(`adVideoJob#${jobId}:after-youtube-upload`);

//       if (uploadResult.statusCode < 200 || uploadResult.statusCode >= 300) {
//         console.error('[creators] YouTube video upload failed:', uploadResult.statusCode, uploadResult.body);
//         await updateAdVideoJob(jobId, { status: 'error', error_message: 'Video upload to YouTube failed' });
//         return;
//       }

//       const videoData  = JSON.parse(uploadResult.body || 'null');
//       const videoId    = videoData?.id;
//       const videoUrl   = videoId ? `https://youtube.com/watch?v=${videoId}` : null;
//       const thumbUrl   = videoData?.snippet?.thumbnails?.default?.url || null;

//       await query(
//         `INSERT INTO ad_video_posts
//            (creator_id, provider, tracking_code, tracking_num, platform_video_id, video_url, title, description, thumbnail_url, status, posted_at)
//          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'live',NOW())`,
//         [session, provider, code, trackingNum, videoId, videoUrl, title || 'Ad Video', fullDescription, thumbUrl],
//       );

//       if (Array.isArray(claimedSlotTypes) && claimedSlotTypes.length) {
//         await query(
//           `UPDATE youtube_ad_claims SET status='used', used_at=NOW() WHERE creator_id=$1 AND status='pending' AND slot_type = ANY($2)`,
//           [session, claimedSlotTypes],
//         );
//       }

//       await updateAdVideoJob(jobId, {
//         status: 'done',
//         stage_message: 'Done',
//         result: JSON.stringify({ trackingCode: code, videoUrl, platformVideoId: videoId }),
//       });
//       createNotification(session, 'ad_video_posted', 'Ad video posted', `Your video is live on YouTube with tracking code ${code}.`, { videoUrl }).catch(() => {});
//       return;
//     }

//     // Instagram / Facebook — not yet supported
//     cleanup();
//     const platformLabel = provider.charAt(0).toUpperCase() + provider.slice(1);
//     await updateAdVideoJob(jobId, { status: 'error', error_message: `${platformLabel} video upload is coming soon` });

//   } catch (err) {
//     cleanup();
//     console.error(`[creators] adVideoJob#${jobId} error:`, err?.stack || err);
//     await updateAdVideoJob(jobId, { status: 'error', error_message: 'Upload failed unexpectedly' }).catch(() => {});
//   } finally {
//     clearInterval(memSampler);
//     console.log(`[memlog] adVideoJob#${jobId}:PEAK RSS = ${(peakRss / 1024 / 1024).toFixed(1)}MB`);
//   }
// }

// exports.getAdVideoJobStatus = async (req, res) => {
//   const session = getCreatorId(req);
//   if (!session) return res.status(401).json({ success: false });

//   const jobRes = await query(
//     `SELECT id, status, stage_message, progress, result, error_message, error_code FROM ad_video_jobs WHERE id=$1 AND creator_id=$2`,
//     [req.params.id, session],
//   );
//   if (!jobRes.rowCount) return res.status(404).json({ success: false, message: 'Job not found' });
//   return res.json({ success: true, data: jobRes.rows[0] });
// };

// exports.getAdPosts = async (req, res) => {
//   const userUuid = req.query.user_uuid;
//   const provider = req.query.provider;
//   if (!userUuid) return res.status(400).json({ success: false, message: 'user_uuid required' });
//   try {
//     const result = await query(
//       `SELECT id, provider, tracking_code, tracking_num, platform_video_id, video_url,
//               title, description, thumbnail_url, status, posted_at
//        FROM ad_video_posts
//        WHERE creator_id = $1 ${provider ? 'AND provider = $2' : ''}
//        ORDER BY posted_at DESC LIMIT 30`,
//       provider ? [userUuid, provider] : [userUuid],
//     );

//     const posts = result.rows.map(r => ({ ...r, views: 0, likes: 0, comments: 0 }));

//     // Fetch live stats directly from YouTube — never read from DB
//     const ytPosts = posts.filter(p => p.provider === 'youtube' && p.platform_video_id);
//     if (ytPosts.length) {
//       const connRes = await query(
//         `SELECT access_token FROM social_connections WHERE creator_id=$1 AND provider='youtube' LIMIT 1`,
//         [userUuid],
//       );
//       if (connRes.rowCount) {
//         const { access_token } = connRes.rows[0];
//         const ids = ytPosts.map(p => p.platform_video_id).join(',');
//         try {
//           const ytRes    = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=statistics,snippet&id=${ids}`, {
//             headers: { Authorization: `Bearer ${access_token}` },
//           });
//           const ytData   = await ytRes.json().catch(() => null);
//           const statsMap = {};
//           for (const item of ytData?.items ?? []) {
//             statsMap[item.id] = {
//               views:     Number(item.statistics?.viewCount    || 0),
//               likes:     Number(item.statistics?.likeCount    || 0),
//               comments:  Number(item.statistics?.commentCount || 0),
//               thumbnail: item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url || null,
//             };
//           }

//           // Any YouTube post not returned by the API has been deleted on YouTube — remove it
//           const deletedIds = ytPosts
//             .filter(p => !statsMap[p.platform_video_id])
//             .map(p => p.id);

//           if (deletedIds.length) {
//             await query(
//               `DELETE FROM ad_video_posts WHERE id = ANY($1::int[])`,
//               [deletedIds],
//             ).catch(e => console.error('[creators] getAdPosts delete orphan error:', e?.message));
//           }

//           for (const post of posts) {
//             const live = statsMap[post.platform_video_id];
//             if (live) {
//               post.views    = live.views;
//               post.likes    = live.likes;
//               post.comments = live.comments;
//               if (live.thumbnail) post.thumbnail_url = live.thumbnail;
//             }
//           }

//           // Remove deleted entries from the response
//           posts.splice(0, posts.length, ...posts.filter(p =>
//             p.provider !== 'youtube' || !p.platform_video_id || statsMap[p.platform_video_id]
//           ));
//         } catch (err) {
//           console.error('[creators] getAdPosts live-stats error (non-fatal):', err?.message);
//         }
//       }
//     }

//     return res.json({ success: true, data: posts });
//   } catch (err) {
//     console.error('[creators] getAdPosts error:', err);
//     return res.status(500).json({ success: false });
//   }
// };

// exports.refreshAllAdPostStats = async () => {
//   try {
//     const posts = await query(
//       `SELECT avp.id, avp.provider, avp.platform_video_id, sc.access_token
//        FROM ad_video_posts avp
//        JOIN social_connections sc ON sc.creator_id = avp.creator_id AND sc.provider = avp.provider
//        WHERE avp.status = 'live' AND avp.platform_video_id IS NOT NULL
//          AND (avp.last_stats_at IS NULL OR avp.last_stats_at < NOW() - INTERVAL '30 minutes')
//        LIMIT 100`,
//     );
//     for (const post of posts.rows) {
//       try {
//         if (post.provider === 'youtube') {
//           const r = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${post.platform_video_id}`, {
//             headers: { Authorization: `Bearer ${post.access_token}` },
//           });
//           const data = await r.json().catch(() => null);
//           const stats = data?.items?.[0]?.statistics;
//           if (stats) {
//             await query(
//               `UPDATE ad_video_posts SET views=$1, likes=$2, comments=$3, last_stats_at=NOW() WHERE id=$4`,
//               [Number(stats.viewCount || 0), Number(stats.likeCount || 0), Number(stats.commentCount || 0), post.id],
//             );
//           }
//         }
//       } catch (err) {
//         console.error(`[cron] Ad post ${post.id} stats refresh error:`, err?.message);
//       }
//     }
//   } catch (err) {
//     console.error('[cron] refreshAllAdPostStats error:', err?.message);
//   }
// };

// // ─── Wallet ──────────────────────────────────────────────────────────────────

// // Earnings land in a 'webOwner' wallet (publisher payouts) or 'advertiser' wallet
// // (refund credits); 'creator' is not a wallet owner_type this schema uses.
// // Prefer webOwner (actual earnings) over advertiser (spend/refund tracking only)
// // when a user has both, same precedence as AdPromoter/WalletController.getWallet.
// const WALLET_OWNER_TYPE_PRIORITY = `CASE owner_type WHEN 'webOwner' THEN 0 ELSE 1 END`;

// exports.getWallet = async (req, res) => {
//   const session = getCreatorId(req);
//   if (!session) return res.status(401).json({ success: false, message: 'Not authenticated' });
//   try {
//     const result = await query(
//       `SELECT * FROM wallets WHERE owner_id = $1 AND owner_type IN ('webOwner', 'advertiser')
//        ORDER BY ${WALLET_OWNER_TYPE_PRIORITY} LIMIT 1`,
//       [String(session)],
//     );
//     if (result.rowCount === 0) {
//       // No wallet yet — return zero balance
//       return res.json({ success: true, data: { balance: 0, currency: 'RWF', canWithdraw: false, nextWithdrawalAt: null } });
//     }
//     const w = result.rows[0];
//     // Only the webOwner (earnings) wallet is withdrawable — the advertiser
//     // wallet only tracks spend/refunds, same rule as AdPromoter/WalletController.
//     const withdrawable = w.owner_type === 'webOwner';
//     let canWithdraw = false;
//     let nextWithdrawalAt = null;
//     if (withdrawable) {
//       const [cooldown, hold] = await Promise.all([
//         getWithdrawalCooldown(w.id),
//         getEarningsHold(w.id),
//       ]);
//       canWithdraw = cooldown.canWithdraw && hold.maturedBalance > 0;
//       nextWithdrawalAt = !cooldown.canWithdraw
//         ? cooldown.nextWithdrawalAt
//         : (hold.maturedBalance <= 0 ? hold.availableAt : null);
//     }
//     return res.json({
//       success: true,
//       data: {
//         balance: Number(w.balance || 0),
//         currency: 'RWF',
//         canWithdraw,
//         nextWithdrawalAt,
//       },
//     });
//   } catch (err) {
//     console.error('[creators] GET /api/wallet error:', err);
//     return res.status(500).json({ success: false, message: 'Failed to fetch wallet' });
//   }
// };

// exports.getWalletTransactions = async (req, res) => {
//   const session = getCreatorId(req);
//   if (!session) return res.status(401).json({ success: false, message: 'Not authenticated' });
//   try {
//     const walletRes = await query(
//       `SELECT id FROM wallets WHERE owner_id = $1 AND owner_type IN ('webOwner', 'advertiser')
//        ORDER BY ${WALLET_OWNER_TYPE_PRIORITY} LIMIT 1`,
//       [String(session)],
//     );
//     if (walletRes.rowCount === 0) return res.json({ success: true, data: [] });

//     const walletId = walletRes.rows[0].id;
//     const txRes = await query(
//       `SELECT id, amount, type, description AS note, created_at
//        FROM wallet_transactions WHERE wallet_id = $1 ORDER BY created_at DESC LIMIT 50`,
//       [walletId],
//     );
//     const data = txRes.rows.map((r) => ({ ...r, direction: r.type === 'debit' ? 'out' : 'in' }));
//     return res.json({ success: true, data });
//   } catch (err) {
//     console.error('[creators] GET /api/wallet/transactions error:', err);
//     return res.status(500).json({ success: false, message: 'Failed to fetch transactions' });
//   }
// };

// exports.createWalletWithdrawal = async (req, res) => {
//   const session = getCreatorId(req);
//   if (!session) return res.status(401).json({ success: false, message: 'Not authenticated' });

//   const { amount, bankName, accountNumber, accountName, country, routingNumber, swiftCode } = req.body || {};
//   if (!amount || amount <= 0)
//     return res.status(400).json({ success: false, message: 'Invalid withdrawal amount' });
//   if (!bankName || !accountNumber || !accountName || !country)
//     return res.status(400).json({ success: false, message: 'All required bank details must be provided' });

//   const client = await getClient();
//   try {
//     await client.query('BEGIN');

//     // Withdrawals only come out of the webOwner (earnings) wallet.
//     const { rows: [wallet] } = await client.query(
//       `SELECT * FROM wallets WHERE owner_id = $1 AND owner_type = 'webOwner' LIMIT 1`,
//       [String(session)],
//     );
//     if (!wallet) {
//       await client.query('ROLLBACK');
//       return res.status(404).json({ success: false, message: 'Wallet not found' });
//     }
//     if (Number(wallet.balance) < Number(amount)) {
//       await client.query('ROLLBACK');
//       return res.status(400).json({ success: false, message: 'Insufficient balance' });
//     }

//     const { canWithdraw, nextWithdrawalAt } = await getWithdrawalCooldown(wallet.id);
//     if (!canWithdraw) {
//       await client.query('ROLLBACK');
//       return res.status(400).json({ success: false, message: 'Withdrawal cooldown in effect', nextWithdrawalAt });
//     }

//     // Earnings only become withdrawable EARNINGS_HOLD_DAYS after they were
//     // credited — a raw balance check above isn't enough, since it doesn't
//     // know how recently that money actually landed in the wallet.
//     const { maturedBalance, availableAt } = await getEarningsHold(wallet.id);
//     if (Number(amount) > maturedBalance) {
//       await client.query('ROLLBACK');
//       return res.status(400).json({
//         success: false,
//         message: 'Recent earnings are still in their 14-day holding period',
//         maturedBalance,
//         nextWithdrawalAt: availableAt,
//       });
//     }

//     const { rows: existing } = await client.query(
//       `SELECT id FROM withdrawal_requests WHERE wallet_id = $1 AND status = 'pending'`,
//       [wallet.id],
//     );
//     if (existing.length) {
//       await client.query('ROLLBACK');
//       return res.status(400).json({ success: false, message: 'You already have a pending withdrawal request.' });
//     }

//     const creator = await Creator.findById(session);
//     const withdrawalRequest = await WithdrawalRequest.create({
//       walletId: wallet.id,
//       userId: String(session),
//       userEmail: creator?.email || '',
//       ownerType: 'webOwner',
//       amount: parseFloat(amount),
//       bankDetails: { bankName, accountNumber, accountName, country, routingNumber: routingNumber || '', swiftCode: swiftCode || '' },
//       walletBalanceAtRequest: wallet.balance,
//     });

//     await client.query('COMMIT');
//     return res.status(201).json({
//       success: true,
//       message: 'Withdrawal request submitted successfully',
//       data: { id: withdrawalRequest.id, amount: withdrawalRequest.amount, status: withdrawalRequest.status, createdAt: withdrawalRequest.created_at },
//     });
//   } catch (err) {
//     await client.query('ROLLBACK');
//     console.error('[creators] POST /api/wallet/withdrawal-request error:', err);
//     return res.status(500).json({ success: false, message: 'Failed to create withdrawal request' });
//   } finally {
//     client.release();
//   }
// };

// exports.getWalletWithdrawals = async (req, res) => {
//   const session = getCreatorId(req);
//   if (!session) return res.status(401).json({ success: false, message: 'Not authenticated' });
//   try {
//     const { rows } = await query(
//       `SELECT * FROM withdrawal_requests WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
//       [String(session)],
//     );
//     const data = rows.map((r) => ({
//       id: r.id,
//       amount: parseFloat(r.amount),
//       status: r.status,
//       bankDetails: r.bank_details,
//       rejectionReason: r.rejection_reason,
//       processedAt: r.processed_at,
//       createdAt: r.created_at,
//     }));
//     return res.json({ success: true, data });
//   } catch (err) {
//     console.error('[creators] GET /api/wallet/withdrawal-requests error:', err);
//     return res.status(500).json({ success: false, message: 'Failed to fetch withdrawal requests' });
//   }
// };

// exports.cancelWalletWithdrawal = async (req, res) => {
//   const session = getCreatorId(req);
//   if (!session) return res.status(401).json({ success: false, message: 'Not authenticated' });
//   try {
//     const { requestId } = req.params;
//     const { rows: [wr] } = await query(
//       `SELECT * FROM withdrawal_requests WHERE id = $1 AND user_id = $2`,
//       [requestId, String(session)],
//     );
//     if (!wr) return res.status(404).json({ success: false, message: 'Withdrawal request not found' });
//     if (wr.status !== 'pending') return res.status(400).json({ success: false, message: 'Only pending requests can be cancelled' });

//     await WithdrawalRequest.update(requestId, { status: 'cancelled' });
//     return res.json({ success: true, message: 'Withdrawal request cancelled successfully' });
//   } catch (err) {
//     console.error('[creators] PATCH /api/wallet/withdrawal-request/:id/cancel error:', err);
//     return res.status(500).json({ success: false, message: 'Failed to cancel withdrawal request' });
//   }
// };

// // ─── Webhook verification ─────────────────────────────────────────────────────

// exports.instagramWebhook = (req, res) => {
//   const mode      = req.query['hub.mode'];
//   const token     = req.query['hub.verify_token'];
//   const challenge = req.query['hub.challenge'];
//   const VERIFY_TOKEN = 'yepper_secret_token_2026';

//   if (mode && token) {
//     if (mode === 'subscribe' && token === VERIFY_TOKEN) {
//       console.log('[creators] WEBHOOK_VERIFIED');
//       return res.status(200).send(challenge);
//     }
//     return res.sendStatus(403);
//   }
// };
