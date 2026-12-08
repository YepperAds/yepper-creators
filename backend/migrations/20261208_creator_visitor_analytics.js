'use strict';

const { query } = require('../config/db');

async function up() {
  await query(`
    ALTER TABLE creator_page_events
      ADD COLUMN IF NOT EXISTS visitor_hash TEXT,
      ADD COLUMN IF NOT EXISTS device_type TEXT,
      ADD COLUMN IF NOT EXISTS country_code CHAR(2),
      ADD COLUMN IF NOT EXISTS city TEXT
  `);
  await query(`
    ALTER TABLE creator_page_events
      DROP CONSTRAINT IF EXISTS creator_page_events_event_type_check
  `);
  await query(`
    ALTER TABLE creator_page_events
      ADD CONSTRAINT creator_page_events_event_type_check
      CHECK (event_type IN (
        'profile_view', 'package_open', 'booking_intent', 'quote_requested', 'campaign_paid'
      ))
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS creator_page_events_creator_created_idx
    ON creator_page_events (creator_id, created_at DESC)
  `);
}

if (require.main === module) {
  up().then(() => process.exit(0)).catch((error) => {
    console.error('Creator visitor analytics migration failed:', error);
    process.exit(1);
  });
}

module.exports = { up };
