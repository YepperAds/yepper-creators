'use strict';

const { query } = require('../config/db');

async function up() {
  await query(`
    ALTER TABLE creators
      ADD COLUMN IF NOT EXISTS public_page_bio VARCHAR(160),
      ADD COLUMN IF NOT EXISTS public_page_settings JSONB NOT NULL DEFAULT '{}'
  `);
}

if (require.main === module) {
  up().then(() => process.exit(0)).catch((error) => {
    console.error('Creator public page settings migration failed:', error);
    process.exit(1);
  });
}

module.exports = { up };
