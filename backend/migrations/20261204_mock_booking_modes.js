'use strict';

const { query } = require('../config/db');

async function up() {
  await query(
    `ALTER TABLE creators
       ADD COLUMN IF NOT EXISTS accepts_payments BOOLEAN NOT NULL DEFAULT FALSE`,
  );
  await query(
    `UPDATE creators SET accepts_payments = TRUE
     WHERE is_mock = FALSE AND accepts_payments = FALSE`,
  );
  await query(
    `ALTER TABLE creators ALTER COLUMN accepts_payments SET DEFAULT TRUE`,
  );
  await query(
    `ALTER TABLE websites
       ADD COLUMN IF NOT EXISTS accepts_payments BOOLEAN NOT NULL DEFAULT FALSE`,
  );
  await query(
    `ALTER TABLE youtube_channel_requests
       ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'requested',
       ADD COLUMN IF NOT EXISTS tx_ref TEXT`,
  );
  await query(
    `CREATE TABLE IF NOT EXISTS tiktok_sponsorship_requests (
       id BIGSERIAL PRIMARY KEY,
       creator_id INTEGER NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
       advertiser_id TEXT NOT NULL,
       brand_name VARCHAR(160) NOT NULL,
       campaign_brief TEXT,
       creative_image_url TEXT,
       destination_url TEXT,
       package_code VARCHAR(64) NOT NULL,
       commitment_months INTEGER NOT NULL,
       amount NUMERIC(12,2) NOT NULL,
       pricing_breakdown JSONB NOT NULL DEFAULT '{}',
       created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
     )`,
  );
  await query(
    `CREATE INDEX IF NOT EXISTS tiktok_sponsorship_requests_created_at_idx
       ON tiktok_sponsorship_requests (created_at DESC)`,
  );
  console.log('Migration 20261204_mock_booking_modes applied.');
}

if (require.main === module) {
  up().then(() => process.exit(0)).catch((error) => {
    console.error('Migration 20261204_mock_booking_modes failed:', error);
    process.exit(1);
  });
}

module.exports = { up };
