'use strict';

const { query } = require('../../config/db');
const { getActiveCreatorPricingConfig } = require('./creatorPricingConfig');
const { calculateSocialItemPrice } = require('./socialCampaignPricing');
const { defaultTikTokPackagePrices } = require('./tiktokPackagePrices');

const PACKAGE_DEFINITIONS = Object.freeze({
  youtube: Object.freeze([
    { code: 'youtube_video', name: 'YouTube creator campaign', description: 'A sponsored placement in the creator’s YouTube content.' },
  ]),
  tiktok: Object.freeze([
    { code: 'brand_visit_video', name: 'Brand Visit Video', description: 'The creator visits your business and films a video there.' },
    { code: 'creator_location_video', name: 'Creator-Location Video', description: 'The creator promotes your product from their usual filming location.' },
    { code: 'creator_captured_photo', name: 'Creator-Captured Photo', description: 'The creator takes an original photo for your campaign.' },
    { code: 'advertiser_image_post', name: 'Advertiser-Provided Image Post', description: 'The creator publishes an image supplied by your brand.' },
    { code: 'story', name: 'Story', description: 'A TikTok story placement shared with the creator’s audience.' },
  ]),
  instagram: Object.freeze([
    { code: 'creator_location_video', name: 'Creator-Location Video', description: 'The creator promotes your product from their usual filming location.' },
    { code: 'creator_captured_photo', name: 'Creator-Captured Photo', description: 'The creator takes an original photo for your campaign.' },
    { code: 'advertiser_image_post', name: 'Advertiser-Provided Image Post', description: 'The creator publishes an image supplied by your brand.' },
    { code: 'story', name: 'Story', description: 'An Instagram story placement shared with the creator’s audience.' },
  ]),
});

const PLATFORM_NAMES = Object.freeze({
  youtube: 'YouTube',
  tiktok: 'TikTok',
  instagram: 'Instagram',
});

const BUYER_FEE_RATE = 0.05;

function packageDefinition(platform, code) {
  return PACKAGE_DEFINITIONS[platform]?.find((item) => item.code === code) || null;
}

function toBuyerPrice(creatorPrice) {
  return Math.round(Number(creatorPrice) * (1 + BUYER_FEE_RATE));
}

function normalizePackageInput(input) {
  if (!Array.isArray(input) || input.length > 20) {
    throw new TypeError('Provide a list of creator packages');
  }
  const seen = new Set();
  const packages = input.map((item) => {
    const platform = String(item?.platform || '').toLowerCase();
    const code = String(item?.packageCode || item?.code || '');
    const definition = packageDefinition(platform, code);
    const price = Number(item?.creatorPrice ?? item?.price);
    if (!definition) throw new TypeError('Choose a supported platform package');
    if (!Number.isInteger(price) || price < 500 || price > 50_000_000) {
      throw new TypeError('Package prices must be whole numbers between RWF 500 and RWF 50,000,000');
    }
    const key = `${platform}:${code}`;
    if (seen.has(key)) throw new TypeError('A package can only appear once');
    seen.add(key);
    return {
      platform,
      packageCode: code,
      name: definition.name,
      description: definition.description,
      creatorPrice: price,
      enabled: item?.enabled !== false,
    };
  });
  return packages;
}

async function defaultPackagePrices(creatorId, platform, audienceCount) {
  const config = await getActiveCreatorPricingConfig();
  if (platform === 'youtube') {
    return {
      youtube_video: calculateSocialItemPrice({
        platform,
        audienceCount,
        packageCode: 'youtube_video',
        performanceMultiplier: 1,
        pricingConfig: config,
      }).monthlyPrice,
    };
  }
  if (platform === 'tiktok') {
    const tier = config.tiktok.tiers.find((item) => audienceCount >= item.min && (item.max === null || audienceCount <= item.max))
      || config.tiktok.tiers[0];
    return {
      ...defaultTikTokPackagePrices(audienceCount),
      advertiser_image_post: tier.packagePrices.advertiser_image_post,
    };
  }
  const tier = config.instagram.tiers.find((item) => audienceCount >= item.min && (item.max === null || audienceCount <= item.max))
    || config.instagram.tiers[0];
  return Object.fromEntries(
    PACKAGE_DEFINITIONS.instagram.map((item) => [item.code, tier.packagePrices[item.code] || 0]),
  );
}

async function getCreatorPackages(creatorId, { includeDisabled = false } = {}) {
  const [saved, connections] = await Promise.all([
    query(
      `SELECT platform, package_code, name, description, creator_price, enabled
       FROM creator_packages WHERE creator_id = $1
       ${includeDisabled ? '' : 'AND enabled = TRUE'}
       ORDER BY platform, package_code`,
      [creatorId],
    ),
    query(
      `SELECT provider, followers_count, tiktok_profile
       FROM social_connections WHERE creator_id = $1 AND provider IN ('youtube', 'tiktok', 'instagram')`,
      [creatorId],
    ),
  ]);

  if (saved.rowCount) {
    return saved.rows.map((row) => ({
      platform: row.platform,
      platformName: PLATFORM_NAMES[row.platform],
      code: row.package_code,
      name: row.name,
      description: row.description,
      creatorPrice: Number(row.creator_price),
      monthlyPrice: toBuyerPrice(row.creator_price),
      enabled: row.enabled,
    }));
  }

  const audienceByPlatform = new Map(connections.rows.map((row) => [row.provider, Number(row.followers_count || 0)]));
  const platforms = [...new Set([...audienceByPlatform.keys(), 'youtube', 'tiktok', 'instagram'])];
  const packages = [];
  for (const platform of platforms) {
    const audienceCount = audienceByPlatform.get(platform) || 0;
    const defaults = await defaultPackagePrices(creatorId, platform, audienceCount);
    for (const definition of PACKAGE_DEFINITIONS[platform]) {
      const creatorPrice = Number(defaults[definition.code] || 0);
      if (creatorPrice < 500) continue;
      packages.push({
        platform,
        platformName: PLATFORM_NAMES[platform],
        code: definition.code,
        name: definition.name,
        description: definition.description,
        creatorPrice,
        monthlyPrice: toBuyerPrice(creatorPrice),
        enabled: true,
      });
    }
  }
  return packages;
}

async function saveCreatorPackages(creatorId, input) {
  const packages = normalizePackageInput(input);
  await query('DELETE FROM creator_packages WHERE creator_id = $1', [creatorId]);
  for (const item of packages) {
    await query(
      `INSERT INTO creator_packages
         (creator_id, platform, package_code, name, description, creator_price, enabled)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (creator_id, platform, package_code) DO UPDATE SET
         name = EXCLUDED.name, description = EXCLUDED.description,
         creator_price = EXCLUDED.creator_price, enabled = EXCLUDED.enabled, updated_at = NOW()`,
      [creatorId, item.platform, item.packageCode, item.name, item.description, item.creatorPrice, item.enabled],
    );
  }
  return getCreatorPackages(creatorId, { includeDisabled: true });
}

async function getCreatorPackage(creatorId, platform, packageCode) {
  const packages = await getCreatorPackages(creatorId, { includeDisabled: true });
  return packages.find((item) => item.platform === platform && item.code === packageCode && item.enabled) || null;
}

module.exports = {
  PACKAGE_DEFINITIONS,
  BUYER_FEE_RATE,
  toBuyerPrice,
  normalizePackageInput,
  getCreatorPackages,
  saveCreatorPackages,
  getCreatorPackage,
};
