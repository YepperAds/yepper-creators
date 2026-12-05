'use strict';

const { query } = require('../../config/db');
const { getTikTokPerformance } = require('./socialCampaignPricing');
const { DEFAULT_PERFORMANCE_MULTIPLIERS } = require('./creatorPricingConfig');

function evaluatePerformance(videos, audienceCount, platform, pricingConfig) {
  const multipliers = pricingConfig.performanceMultipliers?.[platform] || DEFAULT_PERFORMANCE_MULTIPLIERS;
  return getTikTokPerformance(videos, audienceCount, new Date(), multipliers);
}

async function getCreatorPerformance(creatorId, platform, audienceCount, pricingConfig) {
  const { rows } = await query(
    `WITH deduped AS (
       SELECT DISTINCT ON (COALESCE(video_url, title))
         views, published_at, id
       FROM social_video_stats
       WHERE creator_id = $1 AND provider = $2
         AND published_at >= NOW() - INTERVAL '90 days'
       ORDER BY COALESCE(video_url, title), published_at DESC NULLS LAST, id DESC
     )
     SELECT views, published_at AS "publishedAt"
     FROM deduped
     ORDER BY published_at DESC NULLS LAST
     LIMIT 12`,
    [creatorId, platform],
  );
  return evaluatePerformance(rows, audienceCount, platform, pricingConfig);
}

async function getCreatorPerformanceMap(selections, pricingConfig) {
  const creatorIds = [...new Set(selections.map((selection) => Number(selection.creatorId)))];
  const providers = [...new Set(selections.map((selection) => selection.platform))];
  const { rows } = await query(
    `WITH deduped AS (
       SELECT DISTINCT ON (creator_id, provider, COALESCE(video_url, title))
         creator_id::text AS creator_id, provider, views, published_at, id
       FROM social_video_stats
       WHERE creator_id = ANY($1::int[]) AND provider = ANY($2::text[])
         AND published_at >= NOW() - INTERVAL '90 days'
       ORDER BY creator_id, provider, COALESCE(video_url, title), published_at DESC NULLS LAST, id DESC
     ), ranked AS (
       SELECT creator_id, provider, views, published_at,
         ROW_NUMBER() OVER (PARTITION BY creator_id, provider ORDER BY published_at DESC NULLS LAST) AS rank
       FROM deduped
     )
     SELECT creator_id, provider, views, published_at AS "publishedAt"
     FROM ranked WHERE rank <= 12
     ORDER BY creator_id, provider, published_at DESC NULLS LAST`,
    [creatorIds, providers],
  );
  const videosByKey = new Map();
  for (const row of rows) {
    const key = `${row.creator_id}:${row.provider}`;
    if (!videosByKey.has(key)) videosByKey.set(key, []);
    videosByKey.get(key).push(row);
  }
  const results = new Map();
  for (const selection of selections) {
    const key = `${selection.creatorId}:${selection.platform}`;
    if (!results.has(key)) {
      results.set(key, evaluatePerformance(
        videosByKey.get(key) || [],
        selection.audienceCount,
        selection.platform,
        pricingConfig,
      ));
    }
  }
  return results;
}

module.exports = {
  evaluatePerformance,
  getCreatorPerformance,
  getCreatorPerformanceMap,
};
