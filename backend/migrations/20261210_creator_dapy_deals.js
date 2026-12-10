'use strict';

// dapY: deals a creator negotiated with a client themselves. The creator
// names the deal, picks packages and enters the agreed prices; the client
// pays the agreed total through a shareable link, and Yepper keeps 3% of it
// (taken out of the total, never added on top).

const { query } = require('../config/db');

async function up() {
  await query(`
    CREATE TABLE IF NOT EXISTS creator_dapy_deals (
      id BIGSERIAL PRIMARY KEY,
      code VARCHAR(16) NOT NULL UNIQUE,
      creator_id INTEGER NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
      name VARCHAR(120) NOT NULL,
      items JSONB NOT NULL,
      total NUMERIC(14,2) NOT NULL CHECK (total > 0),
      fee_rate NUMERIC(5,4) NOT NULL,
      yepper_fee NUMERIC(14,2) NOT NULL,
      creator_amount NUMERIC(14,2) NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'paid', 'cancelled')),
      advertiser_id TEXT,
      payment_tx_ref VARCHAR(255) UNIQUE,
      paid_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS creator_dapy_deals_creator_idx ON creator_dapy_deals (creator_id, created_at DESC)`);
}

if (require.main === module) {
  up().then(() => process.exit(0)).catch((error) => {
    console.error('Creator dapY deals migration failed:', error);
    process.exit(1);
  });
}

module.exports = { up };
