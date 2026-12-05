'use strict';

const { query, getClient } = require('../../config/db');
const {
  isValidCreatorPricingConfig,
  normalizeCreatorPricingConfig,
} = require('../utils/creatorPricingConfig');

exports.getPublicPricing = async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT version, config FROM creator_pricing_versions
       WHERE is_active = TRUE ORDER BY version DESC LIMIT 1`,
    );
    if (!rows[0]) throw new Error('No active creator pricing configuration is available');
    const config = normalizeCreatorPricingConfig(
      typeof rows[0].config === 'string' ? JSON.parse(rows[0].config) : rows[0].config,
    );
    return res.json({ success: true, data: { version: rows[0].version, config } });
  } catch (error) {
    console.error('[creatorPricing] getPublicPricing error:', error);
    return res.status(500).json({ success: false, message: 'Could not load creator pricing' });
  }
};

exports.getAdminPricing = exports.getPublicPricing;

exports.updatePricing = async (req, res) => {
  const config = req.body?.config;
  if (!isValidCreatorPricingConfig(config)) {
    return res.status(400).json({ success: false, message: 'Provide a complete, valid creator pricing configuration' });
  }

  let client;
  try {
    client = await getClient();
    await client.query('BEGIN');
    await client.query('LOCK TABLE creator_pricing_versions IN EXCLUSIVE MODE');
    const { rows } = await client.query(
      `SELECT COALESCE(MAX(version), 0) + 1 AS next_version
       FROM creator_pricing_versions`,
    );
    const nextVersion = Number(rows[0].next_version);
    await client.query(`UPDATE creator_pricing_versions SET is_active = FALSE WHERE is_active = TRUE`);
    await client.query(
      `INSERT INTO creator_pricing_versions (version, config, is_active, created_by)
       VALUES ($1, $2::jsonb, TRUE, $3)`,
      [nextVersion, JSON.stringify(config), String(req.admin?.id || req.user?.userId || 'admin')],
    );
    await client.query('COMMIT');
    return res.json({ success: true, version: nextVersion, config });
  } catch (error) {
    if (client) await client.query('ROLLBACK');
    console.error('[creatorPricing] updatePricing error:', error);
    return res.status(500).json({ success: false, message: 'Could not save creator pricing' });
  } finally {
    if (client) client.release();
  }
};
