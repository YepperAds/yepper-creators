'use strict';

const { query } = require('../../config/db');
const {
  hashVisitorId,
  getDeviceType,
  getApproximateLocation,
} = require('./creatorVisitorTracking');

function normalizeCampaignSource(value) {
  const source = String(value || 'direct').trim();
  return /^[A-Za-z0-9._-]{1,100}$/.test(source) ? source : 'direct';
}

async function recordCreatorPageEvent({
  creatorId,
  eventType,
  campaignSource,
  platform = null,
  serviceType = null,
  referenceId = null,
  visitorId = null,
  userAgent = '',
  headers = {},
}) {
  try {
    const location = getApproximateLocation(headers);
    await query(
      `INSERT INTO creator_page_events
         (creator_id, event_type, campaign_source, platform, service_type, reference_id,
          visitor_hash, device_type, country_code, city)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (event_type, reference_id) WHERE reference_id IS NOT NULL DO NOTHING`,
      [creatorId, eventType, normalizeCampaignSource(campaignSource), platform, serviceType,
        referenceId == null ? null : String(referenceId), hashVisitorId(visitorId, creatorId),
        getDeviceType(userAgent), location.countryCode, location.city],
    );
    return true;
  } catch (error) {
    console.error('[creatorPageAttribution] Could not record event:', error.message);
    return false;
  }
}

module.exports = { normalizeCampaignSource, recordCreatorPageEvent };
