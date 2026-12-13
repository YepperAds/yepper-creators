'use strict';

const { query } = require('../config/db');

async function up() {
  await query(
    `ALTER TABLE creators
       ADD COLUMN IF NOT EXISTS public_profile_enabled BOOLEAN NOT NULL DEFAULT FALSE,
       ADD COLUMN IF NOT EXISTS profile_invite_required BOOLEAN NOT NULL DEFAULT FALSE,
       ADD COLUMN IF NOT EXISTS profile_invite_accepted_at TIMESTAMPTZ`,
  );
  await query(
    `ALTER TABLE social_connections
       ADD COLUMN IF NOT EXISTS is_admin_profile BOOLEAN NOT NULL DEFAULT FALSE`,
  );
  await query(
    `CREATE TABLE IF NOT EXISTS creator_profile_invites (
       creator_id INTEGER PRIMARY KEY REFERENCES creators(id) ON DELETE CASCADE,
       invite_nonce UUID NOT NULL UNIQUE,
       token_hash TEXT NOT NULL UNIQUE,
       claimed_by_creator_id INTEGER REFERENCES creators(id) ON DELETE SET NULL,
       claimed_at TIMESTAMPTZ,
       created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
     )`,
  );
  console.log('Migration 20261211_creator_profile_invites applied.');
}

if (require.main === module) {
  up().then(() => process.exit(0)).catch((error) => {
    console.error('Migration 20261211_creator_profile_invites failed:', error);
    process.exit(1);
  });
}

module.exports = { up };
