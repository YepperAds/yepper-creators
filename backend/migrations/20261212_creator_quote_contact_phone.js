'use strict';

const { query } = require('../config/db');

async function up() {
  await query(`
    ALTER TABLE creator_custom_quotes
    ADD COLUMN IF NOT EXISTS contact_phone VARCHAR(16)
  `);
}

if (require.main === module) {
  up().then(() => process.exit(0)).catch((error) => {
    console.error('Creator quote contact phone migration failed:', error);
    process.exit(1);
  });
}

module.exports = { up };
