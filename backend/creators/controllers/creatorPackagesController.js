'use strict';

const { query } = require('../../config/db');
const { getSessionUserId } = require('./adSpaceController');
const { getCreatorPackages, saveCreatorPackages, getCreatorPackage, toBuyerPrice } = require('../utils/creatorPackages');
const creatorCustomQuotes = require('./creatorCustomQuoteController');

exports.getOwnPackages = async (req, res) => {
  const creatorId = getSessionUserId(req);
  if (!creatorId) return res.status(401).json({ success: false, message: 'Log in to view your packages' });
  try {
    const packages = await getCreatorPackages(creatorId, { includeDisabled: true });
    const connections = await query(
      `SELECT provider FROM social_connections WHERE creator_id = $1`,
      [creatorId],
    );
    return res.json({
      success: true,
      data: {
        packages,
        connectedPlatforms: connections.rows.map((row) => row.provider),
      },
    });
  } catch (error) {
    console.error('[creatorPackages] getOwnPackages error:', error);
    return res.status(500).json({ success: false, message: 'Could not load creator packages' });
  }
};

exports.updateOwnPackages = async (req, res) => {
  const creatorId = getSessionUserId(req);
  if (!creatorId) return res.status(401).json({ success: false, message: 'Log in to update your packages' });
  try {
    const packages = await saveCreatorPackages(creatorId, req.body?.packages);
    return res.json({ success: true, data: { packages } });
  } catch (error) {
    if (error instanceof TypeError) return res.status(400).json({ success: false, message: error.message });
    console.error('[creatorPackages] updateOwnPackages error:', error);
    return res.status(500).json({ success: false, message: 'Could not save creator packages' });
  }
};

exports.bookPackage = async (req, res) => {
  const advertiserId = getSessionUserId(req);
  if (!advertiserId) return res.status(401).json({ success: false, message: 'Log in to book a creator package' });
  const creatorId = String(req.params.creatorId || '');
  const platform = String(req.body?.platform || '').toLowerCase();
  const packageCode = String(req.body?.packageCode || '');
  if (String(advertiserId) === creatorId) {
    return res.status(400).json({ success: false, message: 'You cannot book a package from your own profile' });
  }
  try {
    const creator = await query(
      `SELECT id, profile_enabled, profile_source, profile_claimed_at, public_page_settings
       FROM creators WHERE id = $1 LIMIT 1`,
      [creatorId],
    );
    if (!creator.rowCount || !creator.rows[0].profile_enabled) {
      return res.status(404).json({ success: false, message: 'Creator profile not found' });
    }
    if (creator.rows[0].profile_source === 'manual' && !creator.rows[0].profile_claimed_at) {
      return res.status(409).json({ success: false, message: 'This creator must claim their profile before bookings are available' });
    }
    const settings = typeof creator.rows[0].public_page_settings === 'string'
      ? JSON.parse(creator.rows[0].public_page_settings)
      : creator.rows[0].public_page_settings || {};
    if (settings?.creatorPreferences?.pauseBookings) {
      return res.status(409).json({ success: false, message: 'Bookings are paused right now' });
    }
    const selected = await getCreatorPackage(creatorId, platform, packageCode);
    if (!selected) return res.status(404).json({ success: false, message: 'This package is not available' });
    const creatorPrice = Number(selected.creatorPrice);
    const buyerPrice = toBuyerPrice(creatorPrice);
    const inserted = await query(
      `INSERT INTO creator_custom_quotes
         (creator_id, advertiser_id, platform, service_type, business_name, business_location,
          preferred_dates, brief, creator_amount, transport_included, transport_amount,
          creator_share, advertiser_total, yepper_earnings, status, expires_at,
          package_code, package_platform, package_snapshot, campaign_source)
       VALUES ($1,$2,$3,'custom_campaign',NULL,'Online','Flexible',$4,$5,TRUE,0,1,$6,$7,'accepted',
               NOW() + INTERVAL '7 days',$8,$3,$9,$10)
       RETURNING id`,
      [creatorId, String(advertiserId), platform,
        `Package booking: ${selected.platformName} — ${selected.name}`,
        creatorPrice, buyerPrice, buyerPrice - creatorPrice, packageCode,
        JSON.stringify(selected), req.body?.campaign_source || 'direct'],
    );
    return creatorCustomQuotes.initiatePayment(
      { ...req, params: { id: String(inserted.rows[0].id) } },
      res,
    );
  } catch (error) {
    console.error('[creatorPackages] bookPackage error:', error);
    return res.status(500).json({ success: false, message: 'Could not start package payment' });
  }
};
