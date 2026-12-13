'use strict';

const jwt    = require('jsonwebtoken');
const multer = require('multer');
const { query }  = require('../../config/db');
const cloudinary  = require('../../config/storage');
const { AD_FORMATS, AD_TYPES, AD_SIZES } = require('../utils/adOverlay');
const { getYoutubeTierPricing, getYoutubeChannelPackagePricing } = require('../utils/youtubeTierPricing');
const { isProfileBookingEnabled } = require('../utils/creatorProfileInvites');
const { getActiveCreatorPricingConfig } = require('../utils/creatorPricingConfig');
const { getCreatorPerformance } = require('../utils/creatorPerformance');
const sendEmailNotification = require('../../controllers/emailService');

const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';

const JWT_SECRET = () => {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET environment variable is not set');
  return process.env.JWT_SECRET;
};

// Creators and advertisers share the same yepper_session JWT cookie — this
// just returns whatever userId is in it; callers decide what kind of account
// that id is expected to belong to. Cross-origin requests (e.g. the claim
// image upload, which bypasses the size-limited Vercel proxy) carry the same
// JWT as an Authorization: Bearer header instead, since the SameSite=Lax
// cookie set at login never reaches this backend's own domain.
function getSessionUserId(req) {
  const authHeader = req.headers?.authorization;
  const val = (authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null) || req.cookies?.yepper_session;
  if (!val) return null;
  try {
    const decoded = jwt.verify(val, JWT_SECRET());
    return decoded.userId || decoded.id || null;
  } catch {
    return null;
  }
}
exports.getSessionUserId = getSessionUserId;

const SLOT_TYPES  = ['8pct', '25pct', '45pct', '65pct', '85pct'];
const SLOT_LABELS = {
  '8pct': '8%',
  '25pct': '25%',
  '45pct': '45%',
  '65pct': '65%',
  '85pct': '85%',
};
const DEFAULT_ACTIVE_SLOTS = [...SLOT_TYPES];

function normalizeActiveSlots(input) {
  if (!Array.isArray(input)) return [...DEFAULT_ACTIVE_SLOTS];
  const unique = [...new Set(input.filter((slot) => SLOT_TYPES.includes(slot)))];
  return unique.length ? unique : [...DEFAULT_ACTIVE_SLOTS];
}

function getActiveSlotConfigValue(rawValue) {
  if (!rawValue) return [...DEFAULT_ACTIVE_SLOTS];
  if (typeof rawValue === 'string') {
    try {
      return normalizeActiveSlots(JSON.parse(rawValue));
    } catch {
      return [...DEFAULT_ACTIVE_SLOTS];
    }
  }
  if (Array.isArray(rawValue)) return normalizeActiveSlots(rawValue);
  return [...DEFAULT_ACTIVE_SLOTS];
}

exports.normalizeActiveSlots = normalizeActiveSlots;

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => (file.mimetype.startsWith('image/') ? cb(null, true) : cb(new Error('Only image files allowed'))),
});

function uploadCreativeToCloudinary(file) {
  const fileName = `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { resource_type: 'image', folder: 'yepper_creator_ads', public_id: fileName },
      (err, result) => (err ? reject(err) : resolve(result.secure_url)),
    );
    stream.end(file.buffer);
  });
}

exports.imageUpload = imageUpload;
exports.uploadCreativeToCloudinary = uploadCreativeToCloudinary;
exports.SLOT_TYPES = SLOT_TYPES;
exports.SLOT_LABELS = SLOT_LABELS;

const POSTING_PACE_TO_DAYS = {
  daily: 1,
  every_few_days: 3,
  weekly: 7,
  irregular: 14,
};

async function getPostingEstimate(creatorId) {
  const [postsRes, statsRes, paceRes] = await Promise.all([
    query(
      `SELECT posted_at FROM ad_video_posts
       WHERE creator_id = $1 AND provider = 'youtube'
         AND posted_at >= NOW() - INTERVAL '90 days'
       ORDER BY posted_at ASC`,
      [creatorId],
    ),
    query(
      `SELECT published_at FROM social_video_stats
       WHERE creator_id = $1 AND provider = 'youtube'
         AND published_at >= NOW() - INTERVAL '90 days'
       ORDER BY published_at ASC`,
      [creatorId],
    ),
    query(
      `SELECT posting_pace FROM social_connections WHERE creator_id = $1 AND provider = 'youtube' LIMIT 1`,
      [creatorId],
    ),
  ]);

  const combined = [...(postsRes.rows || []), ...(statsRes.rows || [])]
    .map((row) => new Date(row.posted_at || row.published_at).getTime())
    .filter((value) => Number.isFinite(value));

  const uniqueSortedTimestamps = [...new Set(combined)].sort((a, b) => a - b);

  if (uniqueSortedTimestamps.length >= 5) {
    const gaps = [];
    for (let i = 1; i < uniqueSortedTimestamps.length; i += 1) {
      const gapDays = (uniqueSortedTimestamps[i] - uniqueSortedTimestamps[i - 1]) / 86_400_000;
      if (gapDays > 0) gaps.push(gapDays);
    }

    if (gaps.length) {
      const avgDaysBetweenPosts = gaps.reduce((sum, value) => sum + value, 0) / gaps.length;
      const rounded = Number((Math.round(avgDaysBetweenPosts * 10) / 10).toFixed(1));
      const estimates = {
        30: Math.floor(30 / Math.max(rounded, 1)),
        90: Math.floor(90 / Math.max(rounded, 1)),
        180: Math.floor(180 / Math.max(rounded, 1)),
      };
      return {
        avgDaysBetweenPosts: rounded,
        source: 'measured',
        estimates,
      };
    }
  }

  const statedPace = paceRes.rows[0]?.posting_pace;
  const statedDays = statedPace ? POSTING_PACE_TO_DAYS[statedPace] : null;
  if (statedDays) {
    const estimates = {
      30: Math.floor(30 / statedDays),
      90: Math.floor(90 / statedDays),
      180: Math.floor(180 / statedDays),
    };
    return {
      avgDaysBetweenPosts: statedDays,
      source: 'stated',
      estimates,
    };
  }

  return {
    avgDaysBetweenPosts: null,
    source: 'none',
    estimates: null,
  };
}
exports.getPostingEstimate = getPostingEstimate;

async function getCreatorPostingFrequency(creatorId) {
  const estimate = await getPostingEstimate(creatorId);
  const count = estimate.source === 'measured'
    ? (await query(
        `SELECT COUNT(*)::int AS total
         FROM (
           SELECT posted_at FROM ad_video_posts WHERE creator_id = $1 AND provider = 'youtube' AND posted_at >= NOW() - INTERVAL '90 days'
           UNION ALL
           SELECT published_at FROM social_video_stats WHERE creator_id = $1 AND provider = 'youtube' AND published_at >= NOW() - INTERVAL '90 days'
         ) t`,
        [creatorId],
      )).rows[0]?.total || 0
    : 0;

  if (estimate.source === 'measured' && estimate.avgDaysBetweenPosts) {
    const rounded = Number((Math.round(estimate.avgDaysBetweenPosts * 10) / 10).toFixed(1));
    return {
      count,
      averageDaysBetweenPosts: rounded,
      label: rounded <= 1.2 ? 'Posts daily' : `Posts roughly every ${rounded} days`,
      isEstimated: false,
      hasHistory: true,
      source: 'measured',
    };
  }

  if (estimate.source === 'stated' && estimate.avgDaysBetweenPosts) {
    return {
      count,
      averageDaysBetweenPosts: Number(estimate.avgDaysBetweenPosts),
      label: `Posts roughly every ${estimate.avgDaysBetweenPosts} days (estimated)`,
      isEstimated: true,
      hasHistory: false,
      source: 'stated',
    };
  }

  return {
    count: 0,
    averageDaysBetweenPosts: 30,
    label: 'Not enough posting history yet',
    isEstimated: true,
    hasHistory: false,
    source: 'none',
  };
}
exports.getCreatorPostingFrequency = getCreatorPostingFrequency;

// GET /api/social/youtube/ad-formats — format/size catalog, with descriptions,
// so the claim UI doesn't have to hardcode any of this.
exports.getAdFormats = (req, res) => {
  const types = AD_TYPES.map((type) => ({
    type,
    label: AD_FORMATS[type].label,
    description: AD_FORMATS[type].description,
    sizes: AD_SIZES.filter((size) => AD_FORMATS[type].sizes[size]),
  }));
  return res.json({ success: true, data: { types } });
};

// GET /api/social/youtube/ad-spaces/:creatorId — public: shows each slot's
// open/claimed status and the single supported Squeezeback format. No other creative
// details leak to advertisers who didn't make the claim.
exports.getAdSpaces = async (req, res) => {
  const { creatorId } = req.params;
  try {
    const creatorRes = await query(`SELECT ad_type_preference, active_ad_slots FROM creators WHERE id = $1`, [creatorId]);
    if (!creatorRes.rowCount) return res.status(404).json({ success: false, message: 'Creator not found' });
    const adType = 'squeezeback';
    const activeSlots = getActiveSlotConfigValue(creatorRes.rows[0].active_ad_slots);
    const activeSet = new Set(activeSlots);

    const claimed = await query(
      `SELECT slot_type FROM youtube_ad_claims
       WHERE creator_id = $1
         AND status <> 'cancelled'
         AND payment_status = 'paid'`,
      [creatorId],
    );
    const claimedSet = new Set(claimed.rows.map((r) => r.slot_type));
    const campaignRes = await query(
      `SELECT slot_type, expires_at
       FROM ad_campaigns
       WHERE creator_id = $1 AND status = 'active' AND expires_at > NOW()`,
      [creatorId],
    );
    const campaignBySlot = Object.fromEntries(
      (campaignRes.rows || []).map((row) => [row.slot_type, row.expires_at]),
    );
    const slots = SLOT_TYPES.filter((slotType) => activeSet.has(slotType)).map((slotType) => {
      const campaignUntil = campaignBySlot[slotType] || null;
      const isClaimed = claimedSet.has(slotType) || !!campaignUntil;
      return {
        slotType,
        label: SLOT_LABELS[slotType],
        status: isClaimed ? 'claimed' : 'open',
        campaignUntil: campaignUntil ? new Date(campaignUntil).toISOString() : null,
        statusText: campaignUntil
          ? `Campaign until ${new Date(campaignUntil).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`
          : null,
      };
    });

    const subsRes = await query(
      `SELECT followers_count, tiktok_profile FROM social_connections WHERE creator_id = $1 AND provider = 'youtube' LIMIT 1`,
      [creatorId],
    );
    const subscribers = Number(subsRes.rows[0]?.followers_count || 0);
    const pricingConfig = await getActiveCreatorPricingConfig();
    const performance = await getCreatorPerformance(creatorId, 'youtube', subscribers, pricingConfig);
    const { tier, rows: pricingRows } = getYoutubeTierPricing(subscribers, pricingConfig, performance.multiplier, subsRes.rows[0]?.tiktok_profile);
    const channelPackagePricing = {
      ...getYoutubeChannelPackagePricing(subscribers, pricingConfig, performance.multiplier, subsRes.rows[0]?.tiktok_profile),
      deliverable_description: pricingConfig.youtube.deliverable_description,
    };
    if (!await isProfileBookingEnabled(creatorId)) {
      return res.status(409).json({ success: false, message: 'This creator is finishing their Yepper setup and is not accepting bookings yet' });
    }
    const postingEstimate = await getPostingEstimate(creatorId);
    const postingFrequency = await getCreatorPostingFrequency(creatorId);

    return res.json({
      success: true,
      data: {
        adType,
        adTypeLabel: AD_FORMATS[adType]?.label,
        adTypeDescription: AD_FORMATS[adType]?.description,
        slots,
        activeSlots,
        tier,
        performance,
        pricingRows,
        channelPackagePricing,
        postingEstimate,
        postingFrequency,
      },
    });
  } catch (err) {
    console.error('[adSpaces] getAdSpaces error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load ad spaces' });
  }
};

// POST /api/social/youtube/ad-spaces/send-invite — the logged-in creator
// emails a chosen recipient a direct link into claiming an ad slot on their
// own channel. Mirrors adminSendDealEmail's link-deep-link pattern: clicking
// it lands the recipient on the dashboard's advertise panel with this
// creator's "Collaborate" modal already open (see AdvertiseBrowser.tsx's
// `creatorId` query param), logging in first via /login?from= if needed.
exports.sendAdSpaceInvite = async (req, res) => {
  const creatorId = getSessionUserId(req);
  if (!creatorId) return res.status(401).json({ success: false, message: 'Log in to send an invite' });

  const { email } = req.body;
  if (!email || !String(email).trim()) {
    return res.status(400).json({ success: false, message: 'Recipient email is required' });
  }

  try {
    const creatorRes = await query(
      `SELECT c.full_name, sc.username AS channel_name
       FROM creators c
       LEFT JOIN social_connections sc ON sc.creator_id = c.id AND sc.provider = 'youtube'
       WHERE c.id = $1`,
      [creatorId],
    );
    if (!creatorRes.rowCount) return res.status(404).json({ success: false, message: 'Creator not found' });
    const channelName = creatorRes.rows[0].channel_name || creatorRes.rows[0].full_name || 'this channel';

    const target = `/?panel=advertise&creatorId=${creatorId}`;
    const link = `${FRONTEND_URL}/login?from=${encodeURIComponent(target)}`;
    const subject = `Advertise on ${channelName}`;
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
      <body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f5f5f5;">
        <table width="100%" cellpadding="0" cellspacing="0" style="padding:30px 0;"><tr><td align="center">
          <table width="600" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:12px;box-shadow:0 2px 20px rgba(0,0,0,0.08);overflow:hidden;">
            <tr><td style="background:#000;padding:28px 40px;"><h1 style="color:#fff;margin:0;font-size:22px;font-weight:700;">Yepper</h1></td></tr>
            <tr><td style="padding:40px;">
              <p style="color:#333;font-size:19px;margin:0 0 16px 0;font-weight:700;">${subject}</p>
              <p style="color:#555;font-size:15px;line-height:1.6;margin:0 0 24px 0;">
                A YouTube ad slot is open on ${channelName}. Claim it to run your ad in one of their videos.
              </p>
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr><td align="center" style="padding:0 0 32px 0;">
                  <a href="${link}" style="display:inline-block;background:#000;color:#fff;padding:16px 36px;text-decoration:none;font-weight:600;font-size:15px;border-radius:8px;">
                    Advertise on ${channelName} →
                  </a>
                </td></tr>
              </table>
              <p style="color:#999;font-size:13px;line-height:1.5;margin:0;">
                Clicking the button takes you straight there — log in (or create an account) and you'll land right back here to claim a slot.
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

    const result = await sendEmailNotification(String(email).trim(), subject, html);
    if (result && result.skipped) {
      return res.status(503).json({ success: false, message: 'Email sending is not configured on this server' });
    }
    return res.json({ success: true, message: 'Email sent' });
  } catch (err) {
    console.error('[adSpaces] sendAdSpaceInvite error:', err);
    return res.status(500).json({ success: false, message: 'Failed to send email' });
  }
};

// GET /api/social/youtube/ad-type-preference — returns the supported format.
exports.getAdTypePreference = async (req, res) => {
  const creatorId = getSessionUserId(req);
  if (!creatorId) return res.status(401).json({ success: false });
  try {
    const result = await query(`SELECT ad_type_preference FROM creators WHERE id = $1`, [creatorId]);
    if (!result.rowCount) return res.status(404).json({ success: false, message: 'Creator not found' });
    return res.json({ success: true, data: { adType: 'squeezeback' } });
  } catch (err) {
    console.error('[adSpaces] getAdTypePreference error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load ad type preference' });
  }
};

// POST /api/social/youtube/ad-type-preference — retained for compatibility;
// only Squeezeback is accepted.
exports.setAdTypePreference = async (req, res) => {
  const creatorId = getSessionUserId(req);
  if (!creatorId) return res.status(401).json({ success: false });
  const { adType } = req.body;
  if (!AD_TYPES.includes(adType)) return res.status(400).json({ success: false, message: 'Invalid ad type' });
  try {
    await query(`UPDATE creators SET ad_type_preference = $1 WHERE id = $2`, [adType, creatorId]);
    return res.json({ success: true, data: { adType } });
  } catch (err) {
    console.error('[adSpaces] setAdTypePreference error:', err);
    return res.status(500).json({ success: false, message: 'Failed to save ad type preference' });
  }
};

exports.getActiveSlots = async (req, res) => {
  const creatorId = getSessionUserId(req);
  if (!creatorId) return res.status(401).json({ success: false, message: 'Log in to manage ad slots' });
  try {
    const result = await query(`SELECT active_ad_slots FROM creators WHERE id = $1`, [creatorId]);
    if (!result.rowCount) return res.status(404).json({ success: false, message: 'Creator not found' });
    const activeSlots = getActiveSlotConfigValue(result.rows[0].active_ad_slots);
    return res.json({ success: true, data: { activeSlots } });
  } catch (err) {
    console.error('[adSpaces] getActiveSlots error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load ad slots' });
  }
};

exports.setActiveSlots = async (req, res) => {
  const creatorId = getSessionUserId(req);
  if (!creatorId) return res.status(401).json({ success: false, message: 'Log in to manage ad slots' });
  const rawSlots = Array.isArray(req.body?.activeSlots) ? req.body.activeSlots : [];
  const activeSlots = normalizeActiveSlots(rawSlots);
  try {
    await query(`UPDATE creators SET active_ad_slots = $1 WHERE id = $2`, [JSON.stringify(activeSlots), creatorId]);
    return res.json({ success: true, data: { activeSlots } });
  } catch (err) {
    console.error('[adSpaces] setActiveSlots error:', err);
    return res.status(500).json({ success: false, message: 'Failed to save ad slots' });
  }
};

// Claiming a slot now requires payment — see
// youtubeClaimPaymentController.initiateClaimPayment (POST .../claim/initiate),
// which prices the claim from the creator's subscriber tier, charges the
// advertiser, and only then inserts the youtube_ad_claims row.

// GET /api/social/ad-claims/pending — the logged-in creator's paid claims,
// including used claims while their campaign remains active. Saved claims
// stay visible so the creator can correct a published video link.
exports.getPendingClaims = async (req, res) => {
  const creatorId = getSessionUserId(req);
  if (!creatorId) return res.status(401).json({ success: false });
  try {
    const result = await query(
      `SELECT claim.id, claim.slot_type, claim.image_url, claim.ad_type, claim.ad_size, claim.status, claim.created_at,
              campaign.expires_at AS campaign_until,
              post.id AS post_id, post.tracking_code, post.description, post.video_url,
              post.status AS post_status, post.tracking_code_verified
       FROM youtube_ad_claims claim
       LEFT JOIN ad_campaigns campaign ON campaign.id = claim.campaign_id
       LEFT JOIN LATERAL (
         SELECT p.id, p.tracking_code, p.description, p.video_url, p.status, p.tracking_code_verified
         FROM youtube_ad_video_claims video_claim
         JOIN ad_video_posts p ON p.id = video_claim.ad_video_post_id
         WHERE video_claim.claim_id = claim.id
         ORDER BY p.id DESC
         LIMIT 1
       ) post ON true
       WHERE claim.creator_id = $1 AND claim.payment_status = 'paid'
         AND (
           (claim.campaign_id IS NULL AND claim.status IN ('pending', 'used'))
           OR (campaign.status = 'active' AND campaign.payment_status = 'paid' AND campaign.expires_at > NOW())
         )
       ORDER BY claim.created_at DESC`,
      [creatorId],
    );
    return res.json({
      success: true,
      data: result.rows.map((r) => ({
        id: r.id, slotType: r.slot_type, imageUrl: r.image_url,
        adType: r.ad_type, adSize: r.ad_size, status: r.status, createdAt: r.created_at,
        campaignUntil: r.campaign_until,
        postId: r.post_id,
        trackingCode: r.tracking_code,
        description: r.description,
        videoUrl: r.video_url,
        saved: r.post_status === 'live',
        trackingCodeVerified: r.tracking_code_verified,
      })),
    });
  } catch (err) {
    console.error('[adSpaces] getPendingClaims error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load pending claims' });
  }
};
