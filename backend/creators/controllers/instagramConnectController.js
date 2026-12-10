'use strict';

// ⏸ PAUSED: Instagram connect is switched off (its routes are commented out in
// creators/routes/creatorRoutes.js). Kept intact so it can be restored later.

// Instagram connect (local testing first: off unless INSTAGRAM_CONNECT_ENABLED=true).
//
// Flow: Facebook Login for Business with a configuration (config_id) on
// graph.facebook.com. The authorization code is exchanged server-side, the
// creator's Instagram professional account is found, and its token is stored
// encrypted (utils/tokenCrypto.js) in social_connections (provider 'instagram').
//
// Account discovery tries, in order:
//   1. GET /me/assigned_instagram_accounts: assets assigned to a
//      business-integration system-user token (not on Meta's main docs pages,
//      used by Unified Login integrations), then
//   2. GET /me/accounts → {page}.instagram_business_account: the
//      Page-linked path Meta documents for "Instagram API with Facebook Login".
//
// Env: META_APP_ID, META_APP_SECRET, INSTAGRAM_CONFIG_ID, INSTAGRAM_REDIRECT_URI,
//      META_GRAPH_VERSION, SOCIAL_TOKEN_ENCRYPTION_KEY, INSTAGRAM_CONNECT_ENABLED.

const crypto = require('crypto');
const { query } = require('../../config/db');
const { getCreatorId } = require('./creatorController');
const { encryptToken, decryptToken, isTokenEncryptionConfigured } = require('../utils/tokenCrypto');
const { tiktokDefaultTier } = require('../utils/tiktokPackagePrices');

const FRONTEND_URL = process.env.FRONTEND_URL || process.env.FRONTEND_ORIGIN || 'http://localhost:3000';
const STATE_TTL_MS = 10 * 60 * 1000;
const MEDIA_LIMIT = 9;

function config(req) {
  const backendUrl = process.env.BACKEND_URL || `${req.protocol}://${req.get('host')}`;
  return {
    enabled: process.env.INSTAGRAM_CONNECT_ENABLED === 'true',
    appId: process.env.META_APP_ID,
    appSecret: process.env.META_APP_SECRET,
    configId: process.env.INSTAGRAM_CONFIG_ID,
    redirectUri: process.env.INSTAGRAM_REDIRECT_URI || `${backendUrl}/api/connect/instagram/callback`,
    version: process.env.META_GRAPH_VERSION || 'v27.0',
  };
}

// Reports the env var names to set, so the message tells you exactly what to add.
function missingConfig(cfg) {
  const envNames = { appId: 'META_APP_ID', appSecret: 'META_APP_SECRET', configId: 'INSTAGRAM_CONFIG_ID' };
  return Object.keys(envNames).filter((key) => !cfg[key]).map((key) => envNames[key])
    .concat(isTokenEncryptionConfigured() ? [] : ['SOCIAL_TOKEN_ENCRYPTION_KEY']);
}

const toCallback = (params) => `${FRONTEND_URL}/oauth-callback?${new URLSearchParams(params)}`;

// ── Signed, expiring OAuth state: ties the callback to the creator who
//    started it, so nobody can attach their Instagram to someone else.
function signState(creatorId, secret) {
  const payload = Buffer.from(JSON.stringify({ c: String(creatorId), n: crypto.randomBytes(8).toString('hex'), e: Date.now() + STATE_TTL_MS })).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function readState(state, secret) {
  const [payload, sig] = String(state || '').split('.');
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return data.e > Date.now() ? String(data.c) : null;
  } catch {
    return null;
  }
}

class GraphError extends Error {
  constructor(message, { code, subcode, type, status } = {}) {
    super(message);
    this.code = code;
    this.subcode = subcode;
    this.type = type;
    this.status = status;
  }
  get tokenInvalid() { return this.code === 190 || this.code === 102 || this.type === 'OAuthException' && this.code === 10; }
}

async function graph(cfg, path, params = {}) {
  const url = new URL(`https://graph.facebook.com/${cfg.version}/${path.replace(/^\//, '')}`);
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
  if (params.access_token && cfg.appSecret) {
    url.searchParams.set('appsecret_proof', crypto.createHmac('sha256', cfg.appSecret).update(String(params.access_token)).digest('hex'));
  }
  const response = await fetch(url, { cache: 'no-store' });
  const json = await response.json().catch(() => ({}));
  if (!response.ok || json.error) {
    const error = json.error || {};
    throw new GraphError(error.message || `Graph request failed (${response.status})`, {
      code: error.code, subcode: error.error_subcode, type: error.type, status: response.status,
    });
  }
  return json;
}

async function findInstagramAccount(cfg, token) {
  // 1. System-user (Unified Login) assets.
  try {
    const assigned = await graph(cfg, 'me/assigned_instagram_accounts', { fields: 'id,username', access_token: token });
    if (Array.isArray(assigned.data) && assigned.data[0]?.id) return { id: assigned.data[0].id, via: 'assigned_instagram_accounts' };
  } catch (error) {
    if (error instanceof GraphError && error.tokenInvalid) throw error;
    console.info('[instagram] /me/assigned_instagram_accounts unavailable, trying Pages:', error.message);
  }
  // 2. Page-linked professional account (Meta's documented path).
  const pages = await graph(cfg, 'me/accounts', { fields: 'id,name,instagram_business_account{id,username}', limit: 50, access_token: token });
  const page = (pages.data || []).find((item) => item.instagram_business_account?.id);
  return page ? { id: page.instagram_business_account.id, via: 'page', pageId: page.id } : null;
}

async function fetchProfile(cfg, igId, token) {
  return graph(cfg, igId, { fields: 'id,username,name,profile_picture_url,followers_count,media_count', access_token: token });
}

async function fetchMedia(cfg, igId, token) {
  const media = await graph(cfg, `${igId}/media`, {
    fields: 'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count',
    limit: MEDIA_LIMIT,
    access_token: token,
  });
  return Array.isArray(media.data) ? media.data : [];
}

async function saveSnapshot(creatorId, profile, media, { encryptedToken, expiresAt } = {}) {
  const username = String(profile.username || '').trim();
  const params = [
    creatorId,
    username,
    Number(profile.followers_count || 0),
    `https://www.instagram.com/${encodeURIComponent(username)}`,
    profile.profile_picture_url || null,
    Number(profile.media_count || 0),
    String(profile.id),
  ];
  if (encryptedToken) {
    await query(
      `INSERT INTO social_connections (creator_id, provider, username, followers_count, profile_url, avatar_url, total_posts, platform_user_id, access_token, access_token_expires_at, total_views, last_public_video_refresh_at)
       VALUES ($1,'instagram',$2,$3,$4,$5,$6,$7,$8,$9,0,NOW())
       ON CONFLICT (creator_id, provider) DO UPDATE SET
         username=EXCLUDED.username, followers_count=EXCLUDED.followers_count, profile_url=EXCLUDED.profile_url,
         avatar_url=EXCLUDED.avatar_url, total_posts=EXCLUDED.total_posts, platform_user_id=EXCLUDED.platform_user_id,
         access_token=EXCLUDED.access_token, access_token_expires_at=EXCLUDED.access_token_expires_at,
         last_public_video_refresh_at=NOW(), connected_at=NOW()`,
      [...params, encryptedToken, expiresAt],
    );
  } else {
    await query(
      `UPDATE social_connections SET username=$2, followers_count=$3, profile_url=$4, avatar_url=$5, total_posts=$6,
         platform_user_id=$7, last_public_video_refresh_at=NOW()
       WHERE creator_id=$1 AND provider='instagram'`,
      params,
    );
  }
  await query(`DELETE FROM social_video_stats WHERE creator_id=$1 AND provider='instagram'`, [creatorId]);
  for (const item of media) {
    await query(
      `INSERT INTO social_video_stats (creator_id, provider, title, views, likes, published_at, thumbnail_url, video_url, fetched_at)
       VALUES ($1,'instagram',$2,0,$3,$4,$5,$6,NOW())`,
      [creatorId, String(item.caption || '').slice(0, 500), Number(item.like_count || 0), item.timestamp || null,
        item.media_type === 'VIDEO' ? item.thumbnail_url || null : item.media_url || item.thumbnail_url || null, item.permalink || null],
    );
  }
}

/** Reconnect needed: keep the cached profile, drop the dead token. */
async function markReconnectNeeded(creatorId) {
  await query(`UPDATE social_connections SET access_token=NULL WHERE creator_id=$1 AND provider='instagram'`, [creatorId]);
}

// GET /api/connect/instagram (called through /api/proxy/connect/instagram)
exports.start = (req, res) => {
  const cfg = config(req);
  if (!cfg.enabled) return res.status(404).json({ success: false, message: 'Instagram connect is not enabled on this server' });
  const missing = missingConfig(cfg);
  if (missing.length) {
    const message = `Instagram connect is missing configuration: ${missing.join(', ')}`;
    return res.status(503).json({ success: false, error: message, message });
  }
  const creatorId = getCreatorId(req);
  if (!creatorId) return res.status(401).json({ success: false, message: 'Log in to connect Instagram' });

  const authUrl = new URL(`https://www.facebook.com/${cfg.version}/dialog/oauth`);
  authUrl.searchParams.set('client_id', cfg.appId);
  authUrl.searchParams.set('redirect_uri', cfg.redirectUri);
  authUrl.searchParams.set('config_id', cfg.configId);
  authUrl.searchParams.set('response_type', 'code');
  // Required for business-integration system-user configurations; harmless otherwise.
  authUrl.searchParams.set('override_default_response_type', 'true');
  authUrl.searchParams.set('state', signState(creatorId, cfg.appSecret));
  return res.redirect(authUrl.toString());
};

// GET /api/connect/instagram/callback
exports.callback = async (req, res) => {
  const cfg = config(req);
  if (!cfg.enabled) return res.redirect(toCallback({ error: 'instagram_disabled' }));
  if (req.query.error) {
    // e.g. error=access_denied when the person cancels the dialog.
    return res.redirect(toCallback({ error: req.query.error === 'access_denied' ? 'instagram_cancelled' : 'instagram_denied' }));
  }
  const creatorId = readState(req.query.state, cfg.appSecret || '');
  if (!creatorId) return res.redirect(toCallback({ error: 'instagram_session_expired' }));
  if (!req.query.code) return res.redirect(toCallback({ error: 'instagram_cancelled' }));

  try {
    const exchanged = await graph(cfg, 'oauth/access_token', {
      client_id: cfg.appId,
      client_secret: cfg.appSecret,
      redirect_uri: cfg.redirectUri,
      code: req.query.code,
    });
    let token = exchanged.access_token;
    let expiresIn = Number(exchanged.expires_in || 0);

    // A short-lived user token is swapped for a long-lived (~60 day) one.
    // System-user tokens don't expire by default; the swap is skipped/ignored.
    if (expiresIn > 0 && expiresIn < 7 * 24 * 3600) {
      try {
        const longLived = await graph(cfg, 'oauth/access_token', {
          grant_type: 'fb_exchange_token', client_id: cfg.appId, client_secret: cfg.appSecret, fb_exchange_token: token,
        });
        if (longLived.access_token) {
          token = longLived.access_token;
          expiresIn = Number(longLived.expires_in || 0);
        }
      } catch (error) {
        console.warn('[instagram] long-lived token exchange skipped:', error.message);
      }
    }

    const account = await findInstagramAccount(cfg, token);
    if (!account) return res.redirect(toCallback({ error: 'instagram_not_professional' }));

    const profile = await fetchProfile(cfg, account.id, token);
    const media = await fetchMedia(cfg, account.id, token).catch((error) => {
      console.warn('[instagram] media fetch failed on connect:', error.message);
      return [];
    });
    await saveSnapshot(creatorId, profile, media, {
      encryptedToken: encryptToken(token),
      expiresAt: expiresIn > 0 ? new Date(Date.now() + expiresIn * 1000) : null,
    });
    console.info(`[instagram] creator ${creatorId} connected @${profile.username} via ${account.via}`);
    return res.redirect(toCallback({ success: 'instagram' }));
  } catch (error) {
    console.error('[instagram] callback error:', error.message, error.code ? `(code ${error.code}${error.subcode ? `/${error.subcode}` : ''})` : '');
    return res.redirect(toCallback({ error: error instanceof GraphError && error.tokenInvalid ? 'instagram_token_error' : 'instagram_failed' }));
  }
};

async function loadStatus(creatorId) {
  const row = (await query(
    `SELECT username, followers_count, profile_url, avatar_url, total_posts, access_token, access_token_expires_at,
            connected_at, last_public_video_refresh_at
     FROM social_connections WHERE creator_id=$1 AND provider='instagram' LIMIT 1`,
    [creatorId],
  )).rows[0];
  if (!row) return { connected: false };
  const media = (await query(
    `SELECT title, likes, published_at, thumbnail_url, video_url FROM social_video_stats
     WHERE creator_id=$1 AND provider='instagram' ORDER BY published_at DESC NULLS LAST LIMIT $2`,
    [creatorId, MEDIA_LIMIT],
  )).rows;
  const expired = row.access_token_expires_at && new Date(row.access_token_expires_at).getTime() < Date.now();
  const followers = Number(row.followers_count || 0);
  return {
    connected: true,
    needsReconnect: !row.access_token || Boolean(expired),
    username: row.username,
    profileUrl: row.profile_url,
    avatar: row.avatar_url,
    followers,
    mediaCount: Number(row.total_posts || 0),
    // Same tier table as TikTok; display only, prices unchanged.
    tier: tiktokDefaultTier(followers).name,
    connectedAt: row.connected_at,
    refreshedAt: row.last_public_video_refresh_at,
    media: media.map((item) => ({
      caption: item.title || '',
      likes: Number(item.likes || 0),
      publishedAt: item.published_at,
      thumbnail: item.thumbnail_url,
      permalink: item.video_url,
    })),
  };
}

function guard(req, res) {
  if (!config(req).enabled) {
    res.status(404).json({ success: false, message: 'Instagram connect is not enabled on this server' });
    return null;
  }
  const creatorId = getCreatorId(req);
  if (!creatorId) {
    res.status(401).json({ success: false, message: 'Log in to manage Instagram' });
    return null;
  }
  return creatorId;
}

// GET /api/social/instagram/status
exports.status = async (req, res) => {
  const creatorId = guard(req, res);
  if (!creatorId) return undefined;
  try {
    return res.json({ success: true, data: await loadStatus(creatorId) });
  } catch (error) {
    console.error('[instagram] status error:', error.message);
    return res.status(500).json({ success: false, message: 'Could not load Instagram' });
  }
};

// POST /api/social/instagram/refresh
exports.refresh = async (req, res) => {
  const creatorId = guard(req, res);
  if (!creatorId) return undefined;
  const cfg = config(req);
  try {
    const row = (await query(
      `SELECT access_token, platform_user_id FROM social_connections WHERE creator_id=$1 AND provider='instagram' LIMIT 1`,
      [creatorId],
    )).rows[0];
    if (!row) return res.status(404).json({ success: false, message: 'Instagram is not connected' });
    const token = decryptToken(row.access_token);
    if (!token || !row.platform_user_id) {
      await markReconnectNeeded(creatorId);
      return res.status(409).json({ success: false, reconnect: true, message: 'Please reconnect Instagram' });
    }
    try {
      const profile = await fetchProfile(cfg, row.platform_user_id, token);
      const media = await fetchMedia(cfg, row.platform_user_id, token);
      await saveSnapshot(creatorId, profile, media);
    } catch (error) {
      if (error instanceof GraphError && error.tokenInvalid) {
        await markReconnectNeeded(creatorId);
        return res.status(409).json({ success: false, reconnect: true, message: 'Instagram access expired. Please reconnect.' });
      }
      throw error;
    }
    return res.json({ success: true, data: await loadStatus(creatorId) });
  } catch (error) {
    console.error('[instagram] refresh error:', error.message);
    return res.status(502).json({ success: false, message: 'Instagram didn’t respond. Try again in a moment.' });
  }
};

// POST /api/social/instagram/disconnect: removes the token and all cached data.
exports.disconnect = async (req, res) => {
  const creatorId = guard(req, res);
  if (!creatorId) return undefined;
  try {
    await query(`DELETE FROM social_video_stats WHERE creator_id=$1 AND provider='instagram'`, [creatorId]);
    await query(`DELETE FROM social_connections WHERE creator_id=$1 AND provider='instagram'`, [creatorId]);
    return res.json({ success: true, data: { connected: false } });
  } catch (error) {
    console.error('[instagram] disconnect error:', error.message);
    return res.status(500).json({ success: false, message: 'Could not disconnect Instagram' });
  }
};

// Exposed for tests.
exports._internals = { signState, readState };
