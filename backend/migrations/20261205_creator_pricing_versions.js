'use strict';

const { query } = require('../config/db');
const { DEFAULT_CREATOR_PRICING } = require('../creators/utils/creatorPricingConfig');

async function up() {
  await query(`
    CREATE TABLE IF NOT EXISTS creator_pricing_versions (
      version INTEGER PRIMARY KEY,
      config JSONB NOT NULL,
      is_active BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      created_by TEXT
    )
  `);
  await query(`
    CREATE UNIQUE INDEX IF NOT EXISTS creator_pricing_one_active
    ON creator_pricing_versions (is_active) WHERE is_active = TRUE
  `);
  await query(
    `INSERT INTO creator_pricing_versions (version, config, is_active)
     SELECT 1, $1::jsonb, TRUE
     WHERE NOT EXISTS (SELECT 1 FROM creator_pricing_versions)
     ON CONFLICT DO NOTHING`,
    [JSON.stringify(DEFAULT_CREATOR_PRICING)],
  );
}

if (require.main === module) {
  up().then(() => process.exit(0)).catch((error) => {
    console.error('Creator pricing migration failed:', error);
    process.exit(1);
  });
}

module.exports = { up };
