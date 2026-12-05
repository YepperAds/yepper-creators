'use strict';

const { query } = require('../config/db');

async function up() {
  await query(`
    CREATE TABLE IF NOT EXISTS creator_page_events (
      id BIGSERIAL PRIMARY KEY,
      creator_id INTEGER NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
      event_type TEXT NOT NULL CHECK (event_type IN ('profile_view', 'booking_intent', 'quote_requested')),
      campaign_source VARCHAR(100) NOT NULL DEFAULT 'direct',
      platform TEXT CHECK (platform IN ('youtube', 'tiktok', 'instagram')),
      service_type TEXT,
      reference_id TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`
    CREATE UNIQUE INDEX IF NOT EXISTS creator_page_events_reference_unique
    ON creator_page_events (event_type, reference_id)
    WHERE reference_id IS NOT NULL
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS creator_page_events_creator_campaign_idx
    ON creator_page_events (creator_id, campaign_source, created_at DESC)
  `);
  await query(`ALTER TABLE creator_custom_quotes ADD COLUMN IF NOT EXISTS campaign_source VARCHAR(100)`);
}

if (require.main === module) {
  up().then(() => process.exit(0)).catch((error) => {
    console.error('Creator public pages migration failed:', error);
    process.exit(1);
  });
}

module.exports = { up };
