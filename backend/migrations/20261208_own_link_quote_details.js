'use strict';

const { query } = require('../config/db');

async function up() {
  await query(`ALTER TABLE creator_custom_quotes ADD COLUMN IF NOT EXISTS google_maps_link TEXT`);
  await query(`ALTER TABLE creator_custom_quotes ADD COLUMN IF NOT EXISTS source_creator_id INTEGER`);
  await query(`ALTER TABLE creator_custom_quotes ADD COLUMN IF NOT EXISTS cameraman_included BOOLEAN`);
  await query(`ALTER TABLE creator_custom_quotes ADD COLUMN IF NOT EXISTS editing_included BOOLEAN`);
  await query(`ALTER TABLE tiktok_sponsorship_requests ADD COLUMN IF NOT EXISTS source_creator_id INTEGER`);
  await query(`CREATE INDEX IF NOT EXISTS creator_custom_quotes_source_creator_idx ON creator_custom_quotes (source_creator_id)`);
}

if (require.main === module) {
  up().then(() => process.exit(0)).catch((error) => {
    console.error('Own-link and quote-details migration failed:', error);
    process.exit(1);
  });
}

module.exports = { up };
