'use strict';

const { query } = require('../../config/db');
const { calculateSocialItemPrice, TIKTOK_PACKAGES } = require('../utils/socialCampaignPricing');
const { getActiveCreatorPricingConfig } = require('../utils/creatorPricingConfig');
const { getCreatorPerformance } = require('../utils/creatorPerformance');
const { recordCreatorPageEvent, normalizeCampaignSource } = require('../utils/creatorPageAttribution');
const { uploadCreativeToCloudinary, getSessionUserId } = require('./adSpaceController');
const {
  DEFAULT_PUBLIC_PAGE_SETTINGS,
  normalizePublicPageSettings,
  validatePublicPageSettings,
} = require('../utils/creatorPublicPageSettings');

async function findCreator(slug) {
  const { rows } = await query(
    `SELECT id, username, full_name, avatar, what_they_do, public_page_bio, is_mock, accepts_payments,
            public_page_settings
     FROM creators
     WHERE LOWER(username) = LOWER($1) OR id::text = $1
     ORDER BY CASE WHEN LOWER(username) = LOWER($1) THEN 0 ELSE 1 END
     LIMIT 1`,
    [String(slug || '').trim()],
  );
  return rows[0] || null;
}

exports.getPublicProfile = async (req, res) => {
  try {
    const creator = await findCreator(req.params.slug);
    if (!creator) return res.status(404).json({ success: false, message: 'Creator page not found' });
    const [connections, summary, campaigns, pricingConfig] = await Promise.all([
      query(
        `SELECT provider, username, followers_count, profile_url, avatar_url,
                COALESCE(total_views, 0) AS total_views, COALESCE(total_posts, 0) AS total_posts,
                tiktok_profile
         FROM social_connections
         WHERE creator_id = $1 AND provider IN ('youtube', 'tiktok', 'instagram')
         ORDER BY connected_at ASC`,
        [creator.id],
      ),
      query(
        `SELECT
           COUNT(*) FILTER (WHERE event_type = 'profile_view')::int AS profile_views,
           COUNT(*) FILTER (WHERE event_type = 'booking_intent')::int AS booking_intents,
           COUNT(*) FILTER (WHERE event_type = 'quote_requested')::int AS quote_requests
         FROM creator_page_events WHERE creator_id = $1`,
        [creator.id],
      ),
      query(
        `SELECT campaign_source,
           COUNT(*) FILTER (WHERE event_type = 'profile_view')::int AS profile_views,
           COUNT(*) FILTER (WHERE event_type = 'booking_intent')::int AS booking_intents,
           COUNT(*) FILTER (WHERE event_type = 'quote_requested')::int AS quote_requests
         FROM creator_page_events WHERE creator_id = $1
         GROUP BY campaign_source ORDER BY profile_views DESC, booking_intents DESC
         LIMIT 10`,
        [creator.id],
      ),
      getActiveCreatorPricingConfig(),
    ]);

    const platforms = await Promise.all(connections.rows.map(async (connection) => {
      const platform = connection.provider;
      const audienceCount = Math.max(0, Number(connection.followers_count || 0));
      const performance = await getCreatorPerformance(creator.id, platform, audienceCount, pricingConfig);
      const videos = await query(
        `SELECT title, views, likes, published_at, thumbnail_url AS thumbnail,
                video_url AS url, embed_url AS "embedUrl"
         FROM (
           SELECT DISTINCT ON (COALESCE(video_url, title))
             title, views, likes, published_at, thumbnail_url, video_url, embed_url, id
           FROM social_video_stats
           WHERE creator_id = $1 AND provider = $2
           ORDER BY COALESCE(video_url, title), published_at DESC NULLS LAST, id DESC
         ) recent
         ORDER BY published_at DESC NULLS LAST, id DESC
         LIMIT 12`,
        [creator.id, platform],
      );
      const items = videos.rows.sort((a, b) => (
        new Date(b.published_at || 0).getTime() - new Date(a.published_at || 0).getTime()
      ));
      const packages = platform === 'youtube'
        ? [{
          code: 'youtube_video',
          name: 'YouTube creator campaign',
          monthlyPrice: calculateSocialItemPrice({
            platform, audienceCount, packageCode: 'youtube_video',
            performanceMultiplier: performance.multiplier, pricingConfig,
          }).monthlyPrice,
        }]
        : platform === 'tiktok' && audienceCount >= 1_000
          ? TIKTOK_PACKAGES.map((item) => ({
            code: item.code,
            name: item.name,
            description: item.description,
            monthlyPrice: calculateSocialItemPrice({
              platform, audienceCount, packageCode: item.code,
              performanceMultiplier: performance.multiplier, pricingConfig,
            }).monthlyPrice,
          }))
          : [];
      return {
        platform,
        username: String(connection.username || '').replace(/^@+/, ''),
        profileUrl: connection.profile_url || null,
        avatar: connection.avatar_url || null,
        audienceCount,
        totalViews: Number(connection.total_views || 0),
        totalPosts: Number(connection.total_posts || 0),
        performance: {
          level: performance.level,
          multiplier: performance.multiplier,
          medianViews: performance.medianViews,
          medianViewsToAudience: performance.medianViewsToFollowers,
          eligibleVideoCount: performance.eligibleVideoCount,
          evaluable: performance.evaluable,
        },
        packages,
        videos: items.map((video) => ({
          title: video.title || '',
          views: Number(video.views || 0),
          likes: Number(video.likes || 0),
          publishedAt: video.published_at || null,
          thumbnail: video.thumbnail || null,
          url: video.url || null,
          embedUrl: video.embedUrl || null,
        })),
        tiktokProfile: platform === 'tiktok' ? connection.tiktok_profile || null : null,
      };
    }));

    return res.json({
      success: true,
      data: {
        id: String(creator.id),
        slug: creator.username || String(creator.id),
        name: creator.full_name || creator.username || 'Yepper creator',
        username: creator.username || null,
        acceptsPayments: !creator.is_mock || Boolean(creator.accepts_payments),
        avatar: creator.avatar || platforms.find((item) => item.avatar)?.avatar || null,
        bio: creator.public_page_bio || creator.what_they_do || null,
        ...normalizePublicPageSettings(creator.public_page_settings || DEFAULT_PUBLIC_PAGE_SETTINGS),
        platforms,
        campaignSummary: summary.rows[0] || { profile_views: 0, booking_intents: 0, quote_requests: 0 },
        campaigns: campaigns.rows,
      },
    });
  } catch (error) {
    console.error('[creatorPublicPage] getPublicProfile error:', error);
    return res.status(500).json({ success: false, message: 'Could not load creator page' });
  }
};

exports.getSettings = async (req, res) => {
  const creatorId = getSessionUserId(req);
  if (!creatorId) return res.status(401).json({ success: false, message: 'Log in to edit your public page' });
  try {
    const result = await query(
      `SELECT username, public_page_bio, what_they_do, public_page_settings FROM creators WHERE id::text = $1 LIMIT 1`,
      [String(creatorId)],
    );
    if (!result.rows[0]) return res.status(404).json({ success: false, message: 'Creator account not found' });
    return res.json({
      success: true,
      data: {
        bio: result.rows[0].public_page_bio || result.rows[0].what_they_do || '',
        slug: result.rows[0].username,
        ...normalizePublicPageSettings(result.rows[0].public_page_settings || DEFAULT_PUBLIC_PAGE_SETTINGS),
      },
    });
  } catch (error) {
    console.error('[creatorPublicPage] getSettings error:', error);
    return res.status(500).json({ success: false, message: 'Could not load public page settings' });
  }
};

exports.updateSettings = async (req, res) => {
  const creatorId = getSessionUserId(req);
  if (!creatorId) return res.status(401).json({ success: false, message: 'Log in to edit your public page' });
  const bio = req.body?.bio;
  if (typeof bio !== 'string' || bio.trim().length > 160) {
    return res.status(400).json({ success: false, message: 'Bio must be 160 characters or fewer' });
  }
  const validationError = validatePublicPageSettings(req.body?.settings);
  if (validationError) return res.status(400).json({ success: false, message: validationError });

  try {
    const settings = normalizePublicPageSettings(req.body.settings);
    const result = await query(
      `UPDATE creators SET public_page_bio = $2, public_page_settings = $3::jsonb, updated_at = NOW()
       WHERE id::text = $1 RETURNING public_page_bio, public_page_settings`,
      [String(creatorId), bio.trim(), JSON.stringify(settings)],
    );
    if (!result.rows[0]) return res.status(404).json({ success: false, message: 'Creator account not found' });
    return res.json({
      success: true,
      data: {
        bio: result.rows[0].public_page_bio || '',
        ...normalizePublicPageSettings(result.rows[0].public_page_settings),
      },
    });
  } catch (error) {
    console.error('[creatorPublicPage] updateSettings error:', error);
    return res.status(500).json({ success: false, message: 'Could not save public page settings' });
  }
};

exports.uploadCover = async (req, res) => {
  const creatorId = getSessionUserId(req);
  if (!creatorId) return res.status(401).json({ success: false, message: 'Log in to edit your public page' });
  if (!req.file) return res.status(400).json({ success: false, message: 'Choose an image to upload' });

  try {
    const coverImage = await uploadCreativeToCloudinary(req.file);
    const result = await query(
      `UPDATE creators SET
         public_page_settings = COALESCE(public_page_settings, '{}'::jsonb) || jsonb_build_object('coverImage', $2::text),
         updated_at = NOW()
       WHERE id::text = $1
       RETURNING public_page_settings`,
      [String(creatorId), coverImage],
    );
    if (!result.rows[0]) return res.status(404).json({ success: false, message: 'Creator account not found' });
    return res.json({ success: true, data: { coverImage } });
  } catch (error) {
    console.error('[creatorPublicPage] uploadCover error:', error);
    return res.status(500).json({ success: false, message: 'Could not upload cover image' });
  }
};

exports.recordProfileView = async (req, res) => {
  try {
    const creator = await findCreator(req.params.slug);
    if (!creator) return res.status(404).json({ success: false, message: 'Creator page not found' });
    await recordCreatorPageEvent({
      creatorId: creator.id,
      eventType: 'profile_view',
      campaignSource: req.body?.campaign_source,
    });
    return res.status(202).json({ success: true });
  } catch (error) {
    console.error('[creatorPublicPage] recordProfileView error:', error);
    return res.status(500).json({ success: false, message: 'Could not record creator page view' });
  }
};

exports.recordBookingIntent = async (req, res) => {
  try {
    const creator = await findCreator(req.params.slug);
    if (!creator) return res.status(404).json({ success: false, message: 'Creator page not found' });
    const platform = String(req.body?.platform || '');
    if (!['youtube', 'tiktok', 'instagram'].includes(platform)) {
      return res.status(400).json({ success: false, message: 'Choose a supported platform' });
    }
    await recordCreatorPageEvent({
      creatorId: creator.id,
      eventType: 'booking_intent',
      campaignSource: normalizeCampaignSource(req.body?.campaign_source),
      platform,
      serviceType: String(req.body?.service_type || 'package').slice(0, 100),
    });
    return res.status(202).json({ success: true });
  } catch (error) {
    console.error('[creatorPublicPage] recordBookingIntent error:', error);
    return res.status(500).json({ success: false, message: 'Could not record booking attribution' });
  }
};
