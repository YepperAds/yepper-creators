'use strict';

// TikTok pricing model from "Yepper Pricing New Model.xlsx": creators set their
// own package prices. This backfills existing TikTok accounts once:
//   • packagePrices: the sheet defaults for the account's follower tier
//     (only where none are saved yet), and
//   • adds the new Brand Visit Video package to accounts that keep an explicit
//     list of enabled packages.
// Each account is marked with pricingModel so a later restart never re-enables
// Brand Visit for a creator who switched it off.

const { query } = require('../config/db');
const { defaultTikTokPackagePrices } = require('../creators/utils/tiktokPackagePrices');

const PRICING_MODEL = '2026-12-creator-priced';

async function up() {
  const { rows } = await query(
    `SELECT creator_id, followers_count, tiktok_profile
     FROM social_connections
     WHERE provider = 'tiktok'
       AND COALESCE(tiktok_profile ->> 'pricingModel', '') <> $1`,
    [PRICING_MODEL],
  );

  for (const row of rows) {
    const profile = row.tiktok_profile && typeof row.tiktok_profile === 'object' ? { ...row.tiktok_profile } : {};
    if (!profile.packagePrices || typeof profile.packagePrices !== 'object') {
      profile.packagePrices = defaultTikTokPackagePrices(row.followers_count);
    }
    if (Array.isArray(profile.enabledPackages) && !profile.enabledPackages.includes('brand_visit_video')) {
      profile.enabledPackages = ['brand_visit_video', ...profile.enabledPackages];
    }
    profile.pricingModel = PRICING_MODEL;
    await query(
      `UPDATE social_connections SET tiktok_profile = $1::jsonb
       WHERE creator_id = $2 AND provider = 'tiktok'`,
      [JSON.stringify(profile), row.creator_id],
    );
  }
  return rows.length;
}

if (require.main === module) {
  up().then((count) => {
    console.log(`TikTok package prices backfilled for ${count} account(s)`);
    process.exit(0);
  }).catch((error) => {
    console.error('TikTok package prices migration failed:', error);
    process.exit(1);
  });
}

module.exports = { up };
