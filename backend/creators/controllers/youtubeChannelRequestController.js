'use strict';

const { query } = require('../../config/db');
const { getYoutubeChannelCampaignPricing } = require('../utils/youtubeTierPricing');

const PACKAGE_MONTHS = { month_1: 1, month_3: 3, month_6: 6 };

exports.createInterest = async (req, res) => {
  const advertiserId = String(req.user?.userId || '');
  const { channelId, packageCode } = req.body || {};
  if (!advertiserId) return res.status(401).json({ success: false, message: 'Login required' });
  if (typeof channelId !== 'string') {
    return res.status(400).json({ success: false, message: 'Select a YouTube channel' });
  }
  if (typeof packageCode !== 'string' || !Object.hasOwn(PACKAGE_MONTHS, packageCode)) {
    return res.status(400).json({ success: false, message: 'Select a valid advertising package' });
  }

  try {
    const channelRes = await query(
      `SELECT c.id, sc.username AS name, sc.followers_count AS subscribers
       FROM creators c
       JOIN social_connections sc ON sc.creator_id = c.id AND sc.provider = 'youtube'
       WHERE c.is_mock = TRUE
         AND (c.id::text = $1 OR c.google_id = $2)
       LIMIT 1`,
      [channelId, `mock-youtube:${channelId}`],
    );
    const channel = channelRes.rows[0];
    if (!channel) return res.status(400).json({ success: false, message: 'Selected channel is invalid' });

    const pricing = getYoutubeChannelCampaignPricing(
      Number(channel.subscribers || 0),
      PACKAGE_MONTHS[packageCode],
    );
    if (!pricing) {
      return res.status(400).json({ success: false, message: 'Select a valid YouTube commitment' });
    }
    await query(
      `INSERT INTO youtube_channel_requests
         (channel_id, channel_name, advertiser_id, request_group_id, package_code, package_price_rwf)
       VALUES ($1,$2,$3,gen_random_uuid(),$4,$5)
       ON CONFLICT (channel_id, advertiser_id) DO UPDATE
         SET request_group_id = EXCLUDED.request_group_id,
             package_code = EXCLUDED.package_code,
             package_price_rwf = EXCLUDED.package_price_rwf,
             updated_at = NOW()`,
      [channelId, channel.name, advertiserId, packageCode, pricing.totalCost]
    );
    res.status(201).json({ success: true });
  } catch (error) {
    console.error('Error recording YouTube channel request:', error);
    res.status(500).json({ success: false, message: 'Failed to record channel interest' });
  }
};

exports.listInterests = async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT request.request_group_id AS id,
              STRING_AGG(request.channel_name, ', ' ORDER BY request.channel_name) AS channel_names,
              request.package_code, MAX(request.package_price_rwf) AS package_price_rwf,
              MIN(request.created_at) AS created_at, MAX(request.updated_at) AS updated_at,
              request.advertiser_id, advertiser.full_name, advertiser.email
       FROM youtube_channel_requests request
       LEFT JOIN creators advertiser ON advertiser.id::text = request.advertiser_id
       GROUP BY request.request_group_id, request.package_code, request.advertiser_id, advertiser.full_name, advertiser.email
       ORDER BY MAX(request.updated_at) DESC`
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Error listing YouTube channel requests:', error);
    res.status(500).json({ success: false, message: 'Failed to list channel interests' });
  }
};
