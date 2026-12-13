'use strict';

const { query } = require('../config/db');
const { getCreatorPackages } = require('../creators/utils/creatorPackages');
const { resolveTikTokPackagePrices } = require('../creators/utils/tiktokPackagePrices');
const { resolveYoutubeMonthlyPrice } = require('../creators/utils/youtubeCreatorPrice');
const { getActiveCreatorPricingConfig } = require('../creators/utils/creatorPricingConfig');

async function up() {
  await query(`
    ALTER TABLE creators
      ADD COLUMN IF NOT EXISTS profile_enabled BOOLEAN NOT NULL DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS profile_source TEXT NOT NULL DEFAULT 'account',
      ADD COLUMN IF NOT EXISTS profile_claimed_at TIMESTAMPTZ
  `);

  await query(`
    UPDATE creators
    SET profile_enabled = TRUE,
        profile_source = 'account',
        profile_claimed_at = COALESCE(profile_claimed_at, created_at)
    WHERE profile_enabled = FALSE
      AND (
        google_id IS NOT NULL
        OR EXISTS (
          SELECT 1 FROM social_connections
          WHERE social_connections.creator_id = creators.id
        )
      )
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS creator_profile_invites (
      creator_id INTEGER PRIMARY KEY REFERENCES creators(id) ON DELETE CASCADE,
      invite_nonce UUID NOT NULL UNIQUE,
      token_hash TEXT NOT NULL UNIQUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      claimed_at TIMESTAMPTZ,
      claimed_by_creator_id INTEGER REFERENCES creators(id) ON DELETE SET NULL
    )
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS creator_packages (
      id BIGSERIAL PRIMARY KEY,
      creator_id INTEGER NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
      platform TEXT NOT NULL CHECK (platform IN ('youtube', 'tiktok', 'instagram')),
      package_code TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      creator_price NUMERIC(12,2) NOT NULL CHECK (creator_price >= 500 AND creator_price <= 50000000),
      enabled BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (creator_id, platform, package_code)
    )
  `);

  await query(`
    CREATE INDEX IF NOT EXISTS creator_packages_creator_platform_idx
    ON creator_packages (creator_id, platform, enabled)
  `);

  await query(`
    ALTER TABLE creator_custom_quotes
      ADD COLUMN IF NOT EXISTS package_code TEXT,
      ADD COLUMN IF NOT EXISTS package_platform TEXT,
      ADD COLUMN IF NOT EXISTS package_snapshot JSONB
  `);

  await query(`
    ALTER TABLE creator_page_events
      DROP CONSTRAINT IF EXISTS creator_page_events_event_type_check
  `);
  await query(`
    ALTER TABLE creator_page_events
      ADD CONSTRAINT creator_page_events_event_type_check
      CHECK (event_type IN ('profile_view', 'booking_intent', 'quote_requested', 'package_open', 'campaign_paid'))
  `);

  const connections = await query(
    `SELECT creator_id, provider, followers_count, tiktok_profile
     FROM social_connections
     WHERE provider IN ('youtube', 'tiktok', 'instagram')`,
  );
  const pricingConfig = await getActiveCreatorPricingConfig();
  const creatorIds = [...new Set(connections.rows.map((row) => row.creator_id))];
  for (const creatorId of creatorIds) {
    const packages = await getCreatorPackages(creatorId, { includeDisabled: true });
    const byPlatform = new Map(connections.rows
      .filter((row) => row.creator_id === creatorId)
      .map((row) => [row.provider, row]));
    for (const item of packages) {
      let creatorPrice = item.creatorPrice;
      const connection = byPlatform.get(item.platform);
      if (item.platform === 'youtube' && connection) {
        creatorPrice = resolveYoutubeMonthlyPrice(connection.tiktok_profile, connection.followers_count, pricingConfig);
      } else if (item.platform === 'tiktok' && connection) {
        const resolved = resolveTikTokPackagePrices(connection.tiktok_profile, connection.followers_count);
        if (item.code !== 'advertiser_image_post') creatorPrice = resolved[item.code];
      }
      await query(
        `INSERT INTO creator_packages
           (creator_id, platform, package_code, name, description, creator_price, enabled)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (creator_id, platform, package_code) DO NOTHING`,
        [creatorId, item.platform, item.code, item.name, item.description, creatorPrice, item.enabled],
      );
    }
  }
}

if (require.main === module) {
  up().then(() => process.exit(0)).catch((error) => {
    console.error('Creator profiles, invites, and packages migration failed:', error);
    process.exit(1);
  });
}

module.exports = { up };
