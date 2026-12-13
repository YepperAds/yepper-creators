'use strict';

const { query, getClient } = require('../../config/db');
const {
  calculateSocialItemPrice,
  TIKTOK_PACKAGES,
  INSTAGRAM_PACKAGES,
} = require('../utils/socialCampaignPricing');
const { getActiveCreatorPricingConfig } = require('../utils/creatorPricingConfig');
const { getCreatorPerformance } = require('../utils/creatorPerformance');
const { recordCreatorPageEvent, normalizeCampaignSource } = require('../utils/creatorPageAttribution');
const { uploadCreativeToCloudinary, getSessionUserId } = require('./adSpaceController');
const {
  hashInviteToken,
  parseInviteToken,
} = require('../utils/creatorProfileInvites');
const {
  DEFAULT_PUBLIC_PAGE_SETTINGS,
  normalizePublicPageSettings,
  validatePublicPageSettings,
} = require('../utils/creatorPublicPageSettings');
const { hasEligiblePublicProfileConnection } = require('../utils/publicProfileVisibility');
const { transferMockCreatorProfile } = require('../utils/mockCreatorProfileTransfer');

async function findCreator(slug) {
  const { rows } = await query(
    `SELECT id, username, full_name, avatar, what_they_do, public_page_bio, is_mock, accepts_payments,
            public_profile_enabled,
            profile_invite_required, profile_invite_accepted_at, public_page_settings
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
    const connections = await query(
      `SELECT provider, username, followers_count, profile_url, avatar_url, is_admin_profile,
              (access_token IS NOT NULL OR refresh_token IS NOT NULL) AS has_oauth_connection,
              COALESCE(total_views, 0) AS total_views, COALESCE(total_posts, 0) AS total_posts,
              tiktok_profile
       FROM social_connections
       WHERE creator_id = $1 AND provider IN ('youtube', 'tiktok', 'instagram')
       ORDER BY connected_at ASC`,
      [creator.id],
    );
    if (!hasEligiblePublicProfileConnection(creator.is_mock, connections.rows)) {
      return res.status(404).json({ success: false, message: 'Creator page not found' });
    }

    const [summary, campaigns, pricingConfig] = await Promise.all([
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
            youtubeProfile: connection.tiktok_profile,
          }).monthlyPrice,
        }]
        : platform === 'tiktok'
          // Only the packages the creator offers, at the prices they set.
          ? TIKTOK_PACKAGES
            .filter((item) => !Array.isArray(connection.tiktok_profile?.enabledPackages)
              || connection.tiktok_profile.enabledPackages.includes(item.code))
            .map((item) => ({
              code: item.code,
              name: item.name,
              description: item.description,
              monthlyPrice: calculateSocialItemPrice({
                platform, audienceCount, packageCode: item.code,
                performanceMultiplier: performance.multiplier, pricingConfig,
                tiktokProfile: connection.tiktok_profile,
              }).monthlyPrice,
            }))
          : platform === 'instagram'
            ? INSTAGRAM_PACKAGES.map((item) => ({
              code: item.code,
              name: item.name,
              description: item.description,
              monthlyPrice: calculateSocialItemPrice({
                platform,
                audienceCount,
                packageCode: item.code,
                performanceMultiplier: performance.multiplier,
                pricingConfig,
                tiktokProfile: connection.tiktok_profile,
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
    const hasConnectedAccount = connections.rows.some((connection) => connection.has_oauth_connection);
    const acceptsPayments = hasConnectedAccount || (creator.profile_invite_required
      ? Boolean(creator.profile_invite_accepted_at)
      : (!creator.is_mock || Boolean(creator.accepts_payments)));

    return res.json({
      success: true,
      data: {
        id: String(creator.id),
        slug: creator.username || String(creator.id),
        name: creator.full_name || creator.username || 'Yepper creator',
        username: creator.username || null,
        acceptsPayments,
        canRequest: true,
        profileInviteRequired: Boolean(creator.profile_invite_required),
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

exports.getProfileInvite = async (req, res) => {
  const parsed = parseInviteToken(req.params.token);
  if (!parsed) return res.status(404).json({ success: false, message: 'This creator invite link is invalid' });
  try {
    const result = await query(
      `SELECT c.full_name, c.username, c.profile_invite_required,
              c.profile_invite_accepted_at, i.claimed_at, i.claimed_by_creator_id
       FROM creator_profile_invites i
       JOIN creators c ON c.id = i.creator_id
       WHERE i.creator_id = $1 AND i.invite_nonce = $2 AND i.token_hash = $3
       LIMIT 1`,
      [parsed.creatorId, parsed.nonce, hashInviteToken(req.params.token)],
    );
    const invite = result.rows[0];
    if (!invite || !invite.profile_invite_required) {
      return res.status(404).json({ success: false, message: 'This creator invite link is invalid' });
    }
    const currentUserId = getSessionUserId(req);
    if (invite.claimed_at && String(invite.claimed_by_creator_id) !== String(currentUserId || '')) {
      return res.status(410).json({ success: false, message: 'This creator invite link has already been used' });
    }
    return res.json({
      success: true,
      data: {
        creatorName: invite.full_name || invite.username || 'Creator',
        alreadyClaimed: Boolean(invite.claimed_at),
        claimedByCurrentUser: Boolean(invite.claimed_at && String(invite.claimed_by_creator_id) === String(currentUserId || '')),
      },
    });
  } catch (error) {
    console.error('[creatorPublicPage] getProfileInvite error:', error);
    return res.status(500).json({ success: false, message: 'Could not load this creator invite' });
  }
};

exports.claimProfileInvite = async (req, res) => {
  const creatorId = getSessionUserId(req);
  if (!creatorId) return res.status(401).json({ success: false, message: 'Log in to claim this creator profile' });
  const parsed = parseInviteToken(req.params.token);
  if (!parsed) return res.status(404).json({ success: false, message: 'This creator invite link is invalid' });

  const client = await getClient();
  try {
    await client.query('BEGIN');
    const inviteResult = await client.query(
      `SELECT i.claimed_at, i.claimed_by_creator_id,
              c.id, c.full_name, c.username, c.avatar, c.public_page_bio, c.what_they_do,
              c.public_page_settings, c.is_mock, c.profile_invite_required
       FROM creator_profile_invites i
       JOIN creators c ON c.id = i.creator_id
       WHERE i.creator_id = $1 AND i.invite_nonce = $2 AND i.token_hash = $3
       FOR UPDATE OF i, c`,
      [parsed.creatorId, parsed.nonce, hashInviteToken(req.params.token)],
    );
    const invite = inviteResult.rows[0];
    if (!invite || !invite.profile_invite_required) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'This creator invite link is invalid' });
    }
    if (invite.claimed_at) {
      await client.query('ROLLBACK');
      if (String(invite.claimed_by_creator_id) === String(creatorId)) {
        return res.json({ success: true, alreadyClaimed: true });
      }
      return res.status(410).json({ success: false, message: 'This creator invite link has already been used' });
    }

    const transferringMockProfile = String(creatorId) !== String(parsed.creatorId);
    if (transferringMockProfile) {
      const ownerResult = await client.query(
        `SELECT id, is_mock FROM creators WHERE id = $1 FOR UPDATE`,
        [creatorId],
      );
      if (!invite.is_mock || !ownerResult.rowCount || ownerResult.rows[0].is_mock) {
        await client.query('ROLLBACK');
        return res.status(403).json({ success: false, message: 'Log in with the Yepper account this profile was created for' });
      }

      await transferMockCreatorProfile(client, invite, creatorId);
    } else {
      await client.query(
        `UPDATE creators
         SET profile_invite_accepted_at = COALESCE(profile_invite_accepted_at, NOW()),
             accepts_payments = TRUE, updated_at = NOW()
         WHERE id = $1`,
        [parsed.creatorId],
      );
    }

    await client.query(
      `UPDATE creator_profile_invites SET claimed_by_creator_id = $2, claimed_at = NOW()
       WHERE creator_id = $1 AND invite_nonce = $3 AND claimed_at IS NULL`,
      [parsed.creatorId, creatorId, parsed.nonce],
    );
    await client.query('COMMIT');
    return res.json({ success: true, alreadyClaimed: false });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('[creatorPublicPage] claimProfileInvite error:', error);
    return res.status(500).json({ success: false, message: 'Could not activate this creator profile' });
  } finally {
    client.release();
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
      campaignSource: req.body?.src || req.body?.campaign_source,
      visitorId: req.body?.visitor_id,
      userAgent: req.get('user-agent'),
      headers: req.headers,
    });
    return res.status(202).json({ success: true });
  } catch (error) {
    console.error('[creatorPublicPage] recordProfileView error:', error);
    return res.status(500).json({ success: false, message: 'Could not record creator page view' });
  }
};

exports.recordPackageOpen = async (req, res) => {
  try {
    const creator = await findCreator(req.params.slug);
    if (!creator) return res.status(404).json({ success: false, message: 'Creator page not found' });
    const platform = String(req.body?.platform || '');
    if (!['youtube', 'tiktok', 'instagram'].includes(platform)) {
      return res.status(400).json({ success: false, message: 'Choose a supported platform' });
    }
    await recordCreatorPageEvent({
      creatorId: creator.id,
      eventType: 'package_open',
      campaignSource: req.body?.src || req.body?.campaign_source,
      platform,
      serviceType: String(req.body?.package_code || '').slice(0, 100),
      visitorId: req.body?.visitor_id,
      userAgent: req.get('user-agent'),
      headers: req.headers,
    });
    return res.status(202).json({ success: true });
  } catch (error) {
    console.error('[creatorPublicPage] recordPackageOpen error:', error);
    return res.status(500).json({ success: false, message: 'Could not record package view' });
  }
};

exports.getCreatorOverview = async (req, res) => {
  const creatorId = getSessionUserId(req);
  if (!creatorId) return res.status(401).json({ success: false, message: 'Log in to view your creator overview' });

  try {
    const creatorResult = await query(
      `SELECT id FROM creators WHERE id::text = $1 LIMIT 1`,
      [String(creatorId)],
    );
    if (!creatorResult.rows[0]) {
      return res.status(404).json({ success: false, message: 'Creator account not found' });
    }
    const id = creatorResult.rows[0].id;
    const [totals, chart, wallet, actionCounts] = await Promise.all([
      query(
        `SELECT
           COALESCE((
             SELECT SUM(COALESCE(creator_amount, 0) + COALESCE(transport_amount, 0))
             FROM creator_custom_quotes
             WHERE creator_id = $1
               AND status IN ('paid', 'posted', 'completed')
               AND updated_at >= NOW() - INTERVAL '30 days'
           ), 0)::bigint AS earnings,
           COALESCE((
             SELECT COUNT(*) FROM creator_page_events
             WHERE creator_id = $1 AND event_type = 'profile_view'
               AND created_at >= NOW() - INTERVAL '30 days'
           ), 0)::int AS visits,
           COALESCE((
             SELECT COUNT(*) FROM creator_page_events
             WHERE creator_id = $1 AND event_type = 'quote_requested'
               AND created_at >= NOW() - INTERVAL '30 days'
           ), 0)::int AS requests,
           COALESCE((
             SELECT COUNT(*) FROM creator_custom_quotes
             WHERE creator_id = $1 AND status IN ('paid', 'posted', 'completed')
               AND updated_at >= NOW() - INTERVAL '30 days'
           ), 0)::int AS paid_campaigns,
           COALESCE((
             SELECT SUM(COALESCE(creator_amount, 0) + COALESCE(transport_amount, 0))
             FROM creator_custom_quotes
             WHERE creator_id = $1
               AND status IN ('paid', 'posted', 'completed')
               AND updated_at >= NOW() - INTERVAL '60 days'
               AND updated_at < NOW() - INTERVAL '30 days'
           ), 0)::bigint AS previous_earnings,
           COALESCE((
             SELECT COUNT(*) FROM creator_page_events
             WHERE creator_id = $1 AND event_type = 'profile_view'
               AND created_at >= NOW() - INTERVAL '60 days'
               AND created_at < NOW() - INTERVAL '30 days'
           ), 0)::int AS previous_visits,
           COALESCE((
             SELECT COUNT(*) FROM creator_page_events
             WHERE creator_id = $1 AND event_type = 'quote_requested'
               AND created_at >= NOW() - INTERVAL '60 days'
               AND created_at < NOW() - INTERVAL '30 days'
           ), 0)::int AS previous_requests,
           COALESCE((
             SELECT COUNT(*) FROM creator_custom_quotes
             WHERE creator_id = $1 AND status IN ('paid', 'posted', 'completed')
               AND updated_at >= NOW() - INTERVAL '60 days'
               AND updated_at < NOW() - INTERVAL '30 days'
           ), 0)::int AS previous_paid_campaigns`,
        [id],
      ),
      query(
        `WITH days AS (
           SELECT generate_series(
             (CURRENT_DATE - INTERVAL '29 days')::date,
             CURRENT_DATE,
             INTERVAL '1 day'
           )::date AS day
         )
         SELECT days.day,
           COALESCE((
             SELECT COUNT(*) FROM creator_page_events profile
             WHERE profile.creator_id = $1
               AND profile.event_type = 'profile_view'
               AND profile.created_at::date = days.day
           ), 0)::int AS visits,
           COALESCE((
             SELECT COUNT(*) FROM creator_page_events request
             WHERE request.creator_id = $1
               AND request.event_type = 'quote_requested'
               AND request.created_at::date = days.day
           ), 0)::int AS requests
         FROM days
         ORDER BY days.day`,
        [id],
      ),
      query(
        `SELECT COALESCE(balance, 0)::bigint AS balance
         FROM wallets
         WHERE owner_id = $1 AND owner_type = 'webOwner'
         LIMIT 1`,
        [String(id)],
      ),
      query(
        `SELECT
           (SELECT COUNT(*) FROM creator_custom_quotes
             WHERE creator_id = $1 AND status = 'requested')::int AS new_requests,
           (SELECT COUNT(*) FROM youtube_ad_claims
             WHERE creator_id = $1 AND payment_status = 'paid'
               AND status = 'pending')::int AS ads_to_publish,
           (SELECT COUNT(*) FROM creator_custom_quotes
             WHERE creator_id = $1 AND status = 'posted'
               AND destination_url IS NULL)::int AS missing_proof,
           (SELECT COUNT(*) FROM wallet_transactions wt
             JOIN wallets w ON w.id = wt.wallet_id
             WHERE w.owner_id = $2 AND w.owner_type = 'webOwner'
               AND wt.status = 'completed')::int AS payout_activity`,
        [id, String(id)],
      ),
    ]);

    const row = totals.rows[0] || {};
    const payoutAvailable = wallet.rows[0]?.balance || 0;
    const actions = actionCounts.rows[0] || {};
    return res.json({
      success: true,
      data: {
        earningsThisMonth: Number(row.earnings || 0),
        previousEarnings: Number(row.previous_earnings || 0),
        linkVisits: Number(row.visits || 0),
        previousLinkVisits: Number(row.previous_visits || 0),
        bookingRequests: Number(row.requests || 0),
        previousBookingRequests: Number(row.previous_requests || 0),
        paidCampaigns: Number(row.paid_campaigns || 0),
        previousPaidCampaigns: Number(row.previous_paid_campaigns || 0),
        payoutAvailable: Number(payoutAvailable),
        chart: chart.rows.map((item) => ({
          date: item.day,
          visits: Number(item.visits || 0),
          requests: Number(item.requests || 0),
        })),
        actions: {
          newRequests: Number(actions.new_requests || 0),
          adsToPublish: Number(actions.ads_to_publish || 0),
          missingProof: Number(actions.missing_proof || 0),
          payoutAvailable: payoutAvailable > 0,
        },
      },
    });
  } catch (error) {
    console.error('[creatorPublicPage] getCreatorOverview error:', error);
    return res.status(500).json({ success: false, message: 'Could not load your creator overview' });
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
      visitorId: req.body?.visitor_id,
      userAgent: req.get('user-agent'),
      headers: req.headers,
    });
    return res.status(202).json({ success: true });
  } catch (error) {
    console.error('[creatorPublicPage] recordBookingIntent error:', error);
    return res.status(500).json({ success: false, message: 'Could not record booking attribution' });
  }
};

exports.getCreatorCampaignWorkspace = async (req, res) => {
  const creatorId = getSessionUserId(req);
  if (!creatorId) return res.status(401).json({ success: false, message: 'Log in to view creator campaigns' });

  try {
    const creatorResult = await query(
      `SELECT id FROM creators WHERE id::text = $1 LIMIT 1`,
      [String(creatorId)],
    );
    if (!creatorResult.rows[0]) {
      return res.status(404).json({ success: false, message: 'Creator account not found' });
    }
    const id = creatorResult.rows[0].id;
    const [claims, customQuotes, tiktok] = await Promise.all([
      query(
        `SELECT claim.id, claim.slot_type, claim.image_url, claim.status, claim.created_at,
                claim.payment_status,
                campaign.expires_at AS campaign_until,
                post.id AS post_id, post.tracking_code AS post_tracking_code,
                post.video_url, post.status AS post_status
         FROM youtube_ad_claims claim
         LEFT JOIN ad_campaigns campaign ON campaign.id = claim.campaign_id
         LEFT JOIN LATERAL (
           SELECT p.id, p.tracking_code, p.video_url, p.status
           FROM youtube_ad_video_claims video_claim
           JOIN ad_video_posts p ON p.id = video_claim.ad_video_post_id
           WHERE video_claim.claim_id = claim.id
           ORDER BY p.id DESC LIMIT 1
         ) post ON true
         WHERE claim.creator_id = $1
           AND claim.payment_status = 'paid'
         ORDER BY claim.created_at DESC LIMIT 50`,
        [id],
      ),
      query(
        `SELECT id, advertiser_id, platform, service_type, status, created_at, updated_at,
                destination_url, brief, advertiser_total
         FROM creator_custom_quotes
         WHERE creator_id = $1
           AND status IN ('paid', 'posted', 'completed')
         ORDER BY created_at DESC LIMIT 50`,
        [id],
      ),
      query(
        `SELECT id, brand_name, campaign_brief, creative_image_url, tracking_token,
                status, video_url, destination_url, amount, created_at, posted_at
         FROM tiktok_sponsorships
         WHERE creator_id = $1 AND payment_status = 'paid' AND status <> 'cancelled'
         ORDER BY created_at DESC LIMIT 50`,
        [id],
      ),
    ]);

    const youtube = claims.rows.map((row) => ({
      id: `youtube-${row.id}`,
      brand: 'Paid brand campaign',
      platform: 'YouTube',
      brief: `${row.ad_type || 'YouTube'} ad · ${row.slot_type || 'Video slot'}`,
      status: row.post_status === 'live' || row.video_url ? 'proof_submitted'
        : row.status === 'used' ? 'published'
          : 'paid',
      trackingId: row.post_tracking_code || null,
      assets: row.image_url ? [row.image_url] : [],
      publishedUrl: row.video_url || null,
      postId: row.post_id || null,
      campaignUntil: row.campaign_until,
      createdAt: row.created_at,
    }));
    const quoteCampaigns = customQuotes.rows.map((row) => ({
      id: `quote-${row.id}`,
      brand: 'Advertiser',
      platform: row.platform,
      brief: row.brief,
      status: row.status === 'completed' ? 'completed'
        : row.status === 'posted' ? 'proof_submitted'
          : row.destination_url ? 'proof_submitted'
            : 'paid',
      trackingId: `QUOTE-${row.id}`,
      assets: [],
      publishedUrl: row.destination_url || null,
      createdAt: row.created_at,
    }));
    const tiktokCampaigns = tiktok.rows.map((row) => ({
      id: `tiktok-${row.id}`,
      brand: row.brand_name,
      platform: 'TikTok',
      brief: row.campaign_brief,
      status: row.status === 'completed' ? 'completed'
        : row.status === 'submitted' ? 'proof_submitted'
          : row.status === 'pending_post' ? 'approved'
            : 'paid',
      trackingId: row.tracking_token,
      assets: row.creative_image_url ? [row.creative_image_url] : [],
      publishedUrl: row.video_url || null,
      createdAt: row.created_at,
    }));

    return res.json({
      success: true,
      data: [...youtube, ...quoteCampaigns, ...tiktokCampaigns].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      ),
    });
  } catch (error) {
    console.error('[creatorPublicPage] getCreatorCampaignWorkspace error:', error);
    return res.status(500).json({ success: false, message: 'Could not load creator campaigns' });
  }
};

exports.getCreatorEarnings = async (req, res) => {
  const creatorId = getSessionUserId(req);
  if (!creatorId) return res.status(401).json({ success: false, message: 'Log in to view earnings' });

  try {
    const creatorResult = await query(
      `SELECT id FROM creators WHERE id::text = $1 LIMIT 1`,
      [String(creatorId)],
    );
    if (!creatorResult.rows[0]) {
      return res.status(404).json({ success: false, message: 'Creator account not found' });
    }
    const id = creatorResult.rows[0].id;
    const [wallet, quotes, claims, transactions, withdrawals] = await Promise.all([
      query(
        `SELECT COALESCE(balance, 0)::bigint AS balance
         FROM wallets WHERE owner_id = $1 AND owner_type = 'webOwner' LIMIT 1`,
        [String(id)],
      ),
      query(
        `SELECT id, advertiser_id, advertiser_total, creator_amount, transport_amount,
                yepper_earnings, status, updated_at, created_at, platform, service_type
         FROM creator_custom_quotes
         WHERE creator_id = $1
           AND status IN ('paid', 'posted', 'completed', 'accepted', 'quoted')
         ORDER BY created_at DESC LIMIT 100`,
        [id],
      ),
      query(
        `SELECT claim.id, claim.created_at, claim.updated_at, claim.payment_status,
                claim.status, claim.slot_type, campaign.amount_per_insertion
         FROM youtube_ad_claims claim
         LEFT JOIN ad_campaigns campaign ON campaign.id = claim.campaign_id
         WHERE claim.creator_id = $1 AND claim.payment_status = 'paid'
         ORDER BY claim.created_at DESC LIMIT 100`,
        [id],
      ),
      query(
        `SELECT wt.id, wt.amount, wt.type, wt.description, wt.status, wt.created_at
         FROM wallet_transactions wt
         JOIN wallets w ON w.id = wt.wallet_id
         WHERE w.owner_id = $1 AND w.owner_type = 'webOwner'
         ORDER BY wt.created_at DESC LIMIT 100`,
        [String(id)],
      ),
      query(
        `SELECT wr.id, wr.amount, wr.status, wr.created_at, wr.processed_at
         FROM withdrawal_requests wr
         JOIN wallets w ON w.id = wr.wallet_id
         WHERE w.owner_id = $1 AND w.owner_type = 'webOwner'
         ORDER BY wr.created_at DESC LIMIT 50`,
        [String(id)],
      ),
    ]);

    const quoteRows = quotes.rows.map((row) => {
      const gross = Number(row.advertiser_total || row.creator_amount || 0);
      const fee = Number(row.yepper_earnings || 0);
      const net = Number(row.creator_amount || 0) + Number(row.transport_amount || 0);
      return {
        id: `quote-${row.id}`,
        date: row.updated_at || row.created_at,
        brand: 'Advertiser',
        campaign: `${row.platform} · ${row.service_type.replaceAll('_', ' ')}`,
        gross,
        fee,
        net,
        status: row.status === 'paid' || row.status === 'posted' || row.status === 'completed'
          ? 'Available'
          : 'Held',
      };
    });
    const claimRows = claims.rows.map((row) => {
      const gross = Number(row.amount_per_insertion || 0);
      const fee = gross * 0.1;
      return {
        id: `claim-${row.id}`,
        date: row.updated_at || row.created_at,
        brand: 'Paid brand campaign',
        campaign: `YouTube · ${row.slot_type || 'Ad slot'}`,
        gross,
        fee,
        net: gross - fee,
        status: row.status === 'used' ? 'Available' : 'Held',
      };
    });
    const ledger = [...quoteRows, ...claimRows].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    );
    const available = Number(wallet.rows[0]?.balance || 0);
    const pending = ledger.filter((row) => row.status === 'Held').reduce((sum, row) => sum + row.net, 0);
    const paidOut = ledger
      .filter((row) => row.status === 'Paid out')
      .reduce((sum, row) => sum + row.net, 0);
    return res.json({
      success: true,
      data: {
        available,
        pending,
        paidOut,
        ledger,
        transactions: transactions.rows,
        payouts: withdrawals.rows.map((row) => ({
          id: row.id,
          amount: Number(row.amount),
          status: row.status,
          createdAt: row.created_at,
          processedAt: row.processed_at,
        })),
      },
    });
  } catch (error) {
    console.error('[creatorPublicPage] getCreatorEarnings error:', error);
    return res.status(500).json({ success: false, message: 'Could not load earnings' });
  }
};

exports.getVisitorAnalytics = async (req, res) => {
  const creatorId = getSessionUserId(req);
  if (!creatorId) return res.status(401).json({ success: false, message: 'Log in to view visitor analytics' });
  const days = [7, 30, 90].includes(Number(req.query.days)) ? Number(req.query.days) : 30;

  try {
    const creatorResult = await query(
      `SELECT id FROM creators WHERE id::text = $1 LIMIT 1`,
      [String(creatorId)],
    );
    if (!creatorResult.rows[0]) {
      return res.status(404).json({ success: false, message: 'Creator account not found' });
    }
    const id = creatorResult.rows[0].id;
    const [totals, sources, locations, devices, hours, funnel] = await Promise.all([
      query(
        `SELECT
           COUNT(*) FILTER (WHERE event_type = 'profile_view')::int AS clicks,
           (COUNT(DISTINCT visitor_hash) FILTER (WHERE event_type = 'profile_view')
             + COUNT(*) FILTER (WHERE event_type = 'profile_view' AND visitor_hash IS NULL))::int AS unique_visitors,
           MAX(created_at) AS last_updated
         FROM creator_page_events
         WHERE creator_id = $1 AND created_at >= NOW() - ($2::int * INTERVAL '1 day')`,
        [id, days],
      ),
      query(
        `SELECT campaign_source AS source, COUNT(*)::int AS clicks
         FROM creator_page_events
         WHERE creator_id = $1 AND event_type = 'profile_view'
           AND created_at >= NOW() - ($2::int * INTERVAL '1 day')
         GROUP BY campaign_source ORDER BY clicks DESC`,
        [id, days],
      ),
      query(
        `SELECT COALESCE(city, country_code, 'Unknown') AS label, country_code, city,
                COUNT(DISTINCT COALESCE(visitor_hash, 'event:' || id::text))::int AS visitors
         FROM creator_page_events
         WHERE creator_id = $1 AND event_type = 'profile_view'
           AND created_at >= NOW() - ($2::int * INTERVAL '1 day')
           AND (city IS NOT NULL OR country_code IS NOT NULL)
         GROUP BY city, country_code ORDER BY visitors DESC LIMIT 10`,
        [id, days],
      ),
      query(
        `SELECT device_type AS device,
                COUNT(DISTINCT COALESCE(visitor_hash, 'event:' || id::text))::int AS visitors
         FROM creator_page_events
         WHERE creator_id = $1 AND event_type = 'profile_view'
           AND created_at >= NOW() - ($2::int * INTERVAL '1 day')
         GROUP BY device_type ORDER BY visitors DESC`,
        [id, days],
      ),
      query(
        `SELECT EXTRACT(HOUR FROM created_at)::int AS hour, COUNT(*)::int AS clicks
         FROM creator_page_events
         WHERE creator_id = $1 AND event_type = 'profile_view'
           AND created_at >= NOW() - ($2::int * INTERVAL '1 day')
         GROUP BY hour ORDER BY hour`,
        [id, days],
      ),
      query(
        `SELECT event_type,
                COUNT(DISTINCT COALESCE(visitor_hash, 'event:' || id::text))::int AS visitors
         FROM creator_page_events
         WHERE creator_id = $1
           AND event_type IN ('profile_view', 'package_open', 'booking_intent', 'quote_requested', 'campaign_paid')
           AND created_at >= NOW() - ($2::int * INTERVAL '1 day')
         GROUP BY event_type`,
        [id, days],
      ),
    ]);

    const funnelCounts = Object.fromEntries(funnel.rows.map((row) => [row.event_type, row.visitors]));
    return res.json({
      success: true,
      data: {
        days,
        clicks: totals.rows[0]?.clicks || 0,
        uniqueVisitors: totals.rows[0]?.unique_visitors || 0,
        lastUpdated: totals.rows[0]?.last_updated || null,
        sources: sources.rows,
        locations: locations.rows,
        devices: devices.rows.map((row) => ({ device: row.device || 'unknown', visitors: row.visitors })),
        busiestHours: hours.rows,
        funnel: {
          visited: funnelCounts.profile_view || 0,
          openedPackage: funnelCounts.package_open || 0,
          startedRequest: funnelCounts.booking_intent || 0,
          sentRequest: funnelCounts.quote_requested || 0,
          paid: funnelCounts.campaign_paid || 0,
        },
      },
    });
  } catch (error) {
    console.error('[creatorPublicPage] getVisitorAnalytics error:', error);
    return res.status(500).json({ success: false, message: 'Could not load visitor analytics' });
  }
};
