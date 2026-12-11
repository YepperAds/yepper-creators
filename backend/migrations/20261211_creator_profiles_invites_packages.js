'use strict';

const { query } = require('../config/db');
const { TIKTOK_PACKAGES } = require('../creators/utils/socialCampaignPricing');
const { resolveTikTokPackagePrices } = require('../creators/utils/tiktokPackagePrices');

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

  const tikTokConnections = await query(
    `SELECT creator_id, followers_count, tiktok_profile
     FROM social_connections WHERE provider = 'tiktok'`,
  );
  for (const connection of tikTokConnections.rows) {
    const profile = connection.tiktok_profile && typeof connection.tiktok_profile === 'object'
      ? connection.tiktok_profile
      : {};
    const prices = resolveTikTokPackagePrices(profile, connection.followers_count);
    const enabled = Array.isArray(profile.enabledPackages)
      ? new Set(profile.enabledPackages)
      : new Set(TIKTOK_PACKAGES.map((item) => item.code));
    for (const item of TIKTOK_PACKAGES) {
      await query(
        `INSERT INTO creator_packages
           (creator_id, platform, package_code, name, description, creator_price, enabled)
         VALUES ($1,'tiktok',$2,$3,$4,$5,$6)
         ON CONFLICT (creator_id, platform, package_code) DO NOTHING`,
        [connection.creator_id, item.code, item.name, item.description,
          item.creatorPriced ? prices[item.code] : 8_000, enabled.has(item.code)],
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
