'use strict';

const { query, getClient } = require('../config/db');

async function up() {
  await query(`
    CREATE TABLE IF NOT EXISTS creator_custom_quote_settings (
      creator_id INTEGER PRIMARY KEY REFERENCES creators(id) ON DELETE CASCADE,
      base_production_fee NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (base_production_fee >= 0),
      cameraman_included BOOLEAN NOT NULL DEFAULT FALSE,
      transportation_included BOOLEAN NOT NULL DEFAULT FALSE,
      editing_included BOOLEAN NOT NULL DEFAULT TRUE,
      geographic_coverage TEXT[] NOT NULL DEFAULT '{}',
      out_of_coverage_fee NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (out_of_coverage_fee >= 0),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS creator_custom_quotes (
      id BIGSERIAL PRIMARY KEY,
      creator_id INTEGER NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
      advertiser_id TEXT NOT NULL,
      platform TEXT NOT NULL CHECK (platform IN ('youtube', 'tiktok', 'instagram')),
      service_type TEXT NOT NULL CHECK (service_type IN (
        'brand_visit', 'business_location_filming', 'professional_production',
        'multi_location_shoot', 'prepared_product_demo', 'event_coverage', 'custom_campaign'
      )),
      business_name VARCHAR(160),
      business_location TEXT NOT NULL,
      location_latitude NUMERIC(10,7),
      location_longitude NUMERIC(10,7),
      preferred_dates TEXT NOT NULL,
      brief TEXT NOT NULL,
      destination_url TEXT,
      creator_amount NUMERIC(12,2),
      transport_included BOOLEAN,
      transport_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
      creator_share NUMERIC(5,4),
      advertiser_total NUMERIC(12,2),
      yepper_earnings NUMERIC(12,2),
      status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN (
        'requested', 'quoted', 'accepted', 'paid', 'posted', 'completed', 'declined', 'expired'
      )),
      expires_at TIMESTAMPTZ,
      payment_tx_ref VARCHAR(255) UNIQUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS creator_custom_quotes_creator_idx ON creator_custom_quotes (creator_id, status, created_at DESC)`);
  await query(`CREATE INDEX IF NOT EXISTS creator_custom_quotes_advertiser_idx ON creator_custom_quotes (advertiser_id, status, created_at DESC)`);

  const pricingTable = await query(`SELECT to_regclass('public.creator_pricing_versions') AS table_name`);
  if (!pricingTable.rows[0]?.table_name) return;
  const active = await query(
    `SELECT version, config FROM creator_pricing_versions WHERE is_active = TRUE ORDER BY version DESC LIMIT 1`,
  );
  if (active.rows[0]) {
    const config = typeof active.rows[0].config === 'string'
      ? JSON.parse(active.rows[0].config)
      : active.rows[0].config;
    let changed = false;
    for (const platform of ['tiktok', 'instagram']) {
      for (const tier of config[platform]?.tiers || []) {
        if (tier.packagePrices && Object.prototype.hasOwnProperty.call(tier.packagePrices, 'brand_visit_video')) {
          delete tier.packagePrices.brand_visit_video;
          changed = true;
        }
      }
    }
    if (changed) {
      const client = await getClient();
      try {
        await client.query('BEGIN');
        await client.query(`UPDATE creator_pricing_versions SET is_active = FALSE WHERE is_active = TRUE`);
        await client.query(
          `INSERT INTO creator_pricing_versions (version, config, is_active, created_by)
           VALUES ($1, $2::jsonb, TRUE, 'system:custom-quote-migration')`,
          [Number(active.rows[0].version) + 1, JSON.stringify(config)],
        );
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    }
  }
}

if (require.main === module) {
  up().then(() => process.exit(0)).catch((error) => {
    console.error('Creator custom quote migration failed:', error);
    process.exit(1);
  });
}

module.exports = { up };
