'use strict';

const { query, getClient } = require('../../config/db');
const Creator = require('../models/Creator');
const { getSessionUserId } = require('./adSpaceController');
const { createNotification } = require('../utils/notificationUtils');
const { getActiveCreatorPricingConfig } = require('../utils/creatorPricingConfig');
const { calculateSocialItemPrice, INSTAGRAM_PACKAGES } = require('../utils/socialCampaignPricing');
const { getCreatorPerformance } = require('../utils/creatorPerformance');
const { resolveCreatorShare } = require('../utils/creatorShare');
const { calculateCustomQuoteTotals } = require('../utils/customQuotePricing');
const { recordCreatorPageEvent, normalizeCampaignSource } = require('../utils/creatorPageAttribution');
const { normalizeContactPhone } = require('../utils/contactPhone');
const Payment = require('../../AdOwner/models/PaymentModel');
const {
  generateFlutterwavePaymentUrl,
  verifyFlutterwaveTransaction,
  upsertWallet,
  generateUniqueTransactionRef,
} = require('../../AdOwner/controllers/PaymentController');

const SERVICE_TYPES = new Set([
  'brand_visit', 'business_location_filming', 'professional_production',
  'multi_location_shoot', 'prepared_product_demo', 'event_coverage', 'custom_campaign',
]);
const PLATFORMS = new Set(['youtube', 'tiktok', 'instagram']);
const STATUSES = new Set(['requested', 'quoted', 'accepted', 'paid', 'posted', 'completed', 'declined', 'expired']);
function safeUrl(value) {
  if (!value) return null;
  try {
    const url = new URL(String(value).trim());
    return ['http:', 'https:'].includes(url.protocol) ? url.toString() : null;
  } catch {
    return null;
  }
}

function positiveAmount(value, field, optional = false) {
  if (optional && (value === undefined || value === null || value === '')) return 0;
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0 || amount > 100_000_000) {
    const error = new Error(`${field} must be a non-negative amount`);
    error.status = 400;
    throw error;
  }
  return Math.round(amount * 100) / 100;
}

function expireQuotes() {
  return query(
    `UPDATE creator_custom_quotes SET status = 'expired', updated_at = NOW()
     WHERE status IN ('requested', 'quoted') AND expires_at <= NOW()`,
  );
}

function statusConflict(res) {
  return res.status(409).json({ success: false, message: 'This quote is no longer available for that action' });
}

exports.getSettings = async (req, res) => {
  const creatorId = getSessionUserId(req);
  if (!creatorId) return res.status(401).json({ success: false, message: 'Log in to manage custom quote services' });
  try {
    const result = await query(
      `SELECT base_production_fee, cameraman_included, transportation_included,
              editing_included, geographic_coverage, out_of_coverage_fee
       FROM creator_custom_quote_settings WHERE creator_id = $1`,
      [creatorId],
    );
    return res.json({
      success: true,
      data: result.rows[0] || {
        base_production_fee: 0, cameraman_included: false,
        transportation_included: false, editing_included: true,
        geographic_coverage: [], out_of_coverage_fee: 0,
      },
    });
  } catch (error) {
    console.error('[customQuotes] getSettings error:', error);
    return res.status(500).json({ success: false, message: 'Could not load custom quote settings' });
  }
};

exports.updateSettings = async (req, res) => {
  const creatorId = getSessionUserId(req);
  if (!creatorId) return res.status(401).json({ success: false, message: 'Log in to manage custom quote services' });
  try {
    const coverage = req.body?.geographic_coverage;
    if (!Array.isArray(coverage) || coverage.length > 50
      || coverage.some((area) => typeof area !== 'string' || !area.trim() || area.trim().length > 100)) {
      return res.status(400).json({ success: false, message: 'Add up to 50 valid coverage areas' });
    }
    const fee = positiveAmount(req.body?.base_production_fee, 'Base production fee');
    const outsideFee = positiveAmount(req.body?.out_of_coverage_fee, 'Out-of-area fee');
    const values = [
      creatorId, fee, Boolean(req.body?.cameraman_included),
      Boolean(req.body?.transportation_included), Boolean(req.body?.editing_included),
      [...new Set(coverage.map((area) => area.trim()))], outsideFee,
    ];
    const result = await query(
      `INSERT INTO creator_custom_quote_settings
         (creator_id, base_production_fee, cameraman_included, transportation_included,
          editing_included, geographic_coverage, out_of_coverage_fee, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,NOW())
       ON CONFLICT (creator_id) DO UPDATE SET
         base_production_fee = EXCLUDED.base_production_fee,
         cameraman_included = EXCLUDED.cameraman_included,
         transportation_included = EXCLUDED.transportation_included,
         editing_included = EXCLUDED.editing_included,
         geographic_coverage = EXCLUDED.geographic_coverage,
         out_of_coverage_fee = EXCLUDED.out_of_coverage_fee,
         updated_at = NOW()
       RETURNING base_production_fee, cameraman_included, transportation_included,
                 editing_included, geographic_coverage, out_of_coverage_fee`,
      values,
    );
    return res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    if (error.status === 400) return res.status(400).json({ success: false, message: error.message });
    console.error('[customQuotes] updateSettings error:', error);
    return res.status(500).json({ success: false, message: 'Could not save custom quote settings' });
  }
};

exports.createRequest = async (req, res) => {
  const advertiserId = getSessionUserId(req);
  if (!advertiserId) return res.status(401).json({ success: false, message: 'Log in to request a custom quote' });
  const creatorId = String(req.body?.creator_id || '').trim();
  const platform = String(req.body?.platform || '').trim().toLowerCase();
  const serviceType = String(req.body?.service_type || '').trim();
  const location = String(req.body?.business_location || '').trim();
  const contactPhone = normalizeContactPhone(req.body?.contact_phone);
  // Dates and brief are optional: the public creator page only asks for the
  // service and location; the creator agrees the details when quoting.
  const dates = String(req.body?.preferred_dates || '').trim() || 'Flexible';
  const brief = String(req.body?.brief || '').trim();
  const destinationUrl = safeUrl(req.body?.destination_url);
  const googleMapsLink = safeUrl(req.body?.google_maps_link);
  const sourceCreatorId = req.body?.source_creator_id == null ? null : String(req.body.source_creator_id).trim();
  const rawLat = req.body?.location_latitude;
  const rawLng = req.body?.location_longitude;
  const latitude = rawLat === '' || rawLat == null ? null : Number(rawLat);
  const longitude = rawLng === '' || rawLng == null ? null : Number(rawLng);

  if (!creatorId || !PLATFORMS.has(platform) || !SERVICE_TYPES.has(serviceType)
    || !location || location.length > 500 || dates.length > 300
    || brief.length > 3000) {
    return res.status(400).json({ success: false, message: 'Choose a platform and add your business location' });
  }
  if (!contactPhone) {
    return res.status(400).json({ success: false, message: 'Enter a valid phone number in international format' });
  }
  if (req.body?.destination_url && !destinationUrl) {
    return res.status(400).json({ success: false, message: 'Enter a valid http or https destination link' });
  }
  if (req.body?.google_maps_link && !googleMapsLink) {
    return res.status(400).json({ success: false, message: 'Enter a valid http or https Google Maps link' });
  }
  if ((latitude === null) !== (longitude === null)
    || (latitude !== null && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90
      || !Number.isFinite(longitude) || longitude < -180 || longitude > 180))) {
    return res.status(400).json({ success: false, message: 'Map coordinates must include a valid latitude and longitude' });
  }
  if (String(advertiserId) === creatorId) return res.status(400).json({ success: false, message: 'You cannot request a quote from your own account' });

  try {
    const creator = await query(
      `SELECT c.id, c.public_page_settings, c.profile_invite_required, c.profile_invite_accepted_at FROM creators c
       JOIN social_connections sc ON sc.creator_id = c.id AND sc.provider = $2
       WHERE c.id = $1 LIMIT 1`,
      [creatorId, platform],
    );
    if (!creator.rowCount) return res.status(404).json({ success: false, message: 'Creator does not have that connected platform' });
    const creatorSettings = typeof creator.rows[0].public_page_settings === 'string'
      ? JSON.parse(creator.rows[0].public_page_settings)
      : creator.rows[0].public_page_settings || {};
    if (creatorSettings?.creatorPreferences?.pauseBookings === true) {
      return res.status(409).json({ success: false, message: 'Bookings are paused right now. Please check back when the creator resumes requests.' });
    }
    const inserted = await query(
      `INSERT INTO creator_custom_quotes
         (creator_id, advertiser_id, platform, service_type, business_name, business_location, contact_phone,
          location_latitude, location_longitude, google_maps_link, preferred_dates, brief, destination_url, expires_at, campaign_source, source_creator_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,NOW() + INTERVAL '7 days',$14,$15)
       RETURNING id`,
      [creatorId, String(advertiserId), platform, serviceType,
        String(req.body?.business_name || '').trim().slice(0, 160) || null, location, contactPhone,
        latitude, longitude, googleMapsLink, dates, brief, destinationUrl,
        req.body?.campaign_source ? normalizeCampaignSource(req.body.campaign_source) : null,
        sourceCreatorId],
    );
    if (req.body?.campaign_source) {
      await recordCreatorPageEvent({
        creatorId,
        eventType: 'quote_requested',
        campaignSource: req.body.campaign_source,
        platform,
        serviceType,
        referenceId: inserted.rows[0].id,
      });
    }
    const advertiser = await Creator.findById(advertiserId);
    await createNotification(creatorId, 'custom_quote_request', 'New custom quote request',
      `${advertiser?.full_name || 'An advertiser'} requested a quote for ${serviceType.replaceAll('_', ' ')}.`,
      { quoteId: inserted.rows[0].id });
    return res.status(201).json({ success: true, data: { id: inserted.rows[0].id } });
  } catch (error) {
    console.error('[customQuotes] createRequest error:', error);
    return res.status(500).json({ success: false, message: 'Could not send this custom quote request' });
  }
};

exports.createInstagramPackageBooking = async (req, res) => {
  const advertiserId = getSessionUserId(req);
  if (!advertiserId) return res.status(401).json({ success: false, message: 'Log in to book an Instagram package' });
  const creatorId = String(req.body?.creator_id || '').trim();
  const packageCode = String(req.body?.package_code || '').trim();
  const location = String(req.body?.business_location || '').trim();
  const contactPhone = normalizeContactPhone(req.body?.contact_phone);
  const brief = String(req.body?.brief || '').trim();
  const businessName = String(req.body?.business_name || '').trim().slice(0, 160) || null;
  const preferredDates = String(req.body?.preferred_dates || '').trim() || 'Flexible';
  const destinationUrl = safeUrl(req.body?.destination_url);
  const googleMapsLink = safeUrl(req.body?.google_maps_link);
  const sourceCreatorId = req.body?.source_creator_id == null ? null : String(req.body.source_creator_id).trim();
  const creatorIdNumber = Number(creatorId);

  if (!Number.isSafeInteger(creatorIdNumber) || creatorIdNumber <= 0 || creatorIdNumber > 2_147_483_647
    || !INSTAGRAM_PACKAGES.some((item) => item.code === packageCode)
    || !location || location.length > 500 || brief.length > 3000 || preferredDates.length > 300) {
    return res.status(400).json({ success: false, message: 'Choose an Instagram package and add your business location' });
  }
  if (!contactPhone) return res.status(400).json({ success: false, message: 'Enter a valid phone number in international format' });
  if (req.body?.destination_url && !destinationUrl) {
    return res.status(400).json({ success: false, message: 'Enter a valid http or https destination link' });
  }
  if (req.body?.google_maps_link && !googleMapsLink) {
    return res.status(400).json({ success: false, message: 'Enter a valid http or https Google Maps link' });
  }
  const sourceCreatorIdNumber = sourceCreatorId === null ? null : Number(sourceCreatorId);
  if (sourceCreatorId !== null && (!Number.isSafeInteger(sourceCreatorIdNumber)
    || sourceCreatorIdNumber <= 0 || sourceCreatorIdNumber > 2_147_483_647)) {
    return res.status(400).json({ success: false, message: 'Invalid referral creator' });
  }
  if (String(advertiserId) === creatorId) {
    return res.status(400).json({ success: false, message: 'You cannot book a package on your own account' });
  }

  try {
    const creatorResult = await query(
      `SELECT c.is_mock, c.accepts_payments, c.profile_invite_required, c.profile_invite_accepted_at,
              c.public_page_settings, sc.followers_count, sc.tiktok_profile
       FROM creators c
       JOIN social_connections sc ON sc.creator_id = c.id AND sc.provider = 'instagram'
       WHERE c.id = $1 LIMIT 1`,
      [creatorId],
    );
    const creator = creatorResult.rows[0];
    if (!creator) return res.status(404).json({ success: false, message: 'Creator does not have a connected Instagram account' });
    if (creator.profile_invite_required && !creator.profile_invite_accepted_at) {
      return res.status(409).json({ success: false, message: 'This creator is finishing their Yepper setup and is not accepting bookings yet' });
    }
    if (creator.is_mock && !creator.accepts_payments) {
      return res.status(409).json({ success: false, message: 'This Instagram creator is currently accepting booking requests only' });
    }
    const settings = typeof creator.public_page_settings === 'string'
      ? JSON.parse(creator.public_page_settings)
      : creator.public_page_settings || {};
    if (settings.creatorPreferences?.pauseBookings === true) {
      return res.status(409).json({ success: false, message: 'Bookings are paused right now. Please check back when the creator resumes requests.' });
    }
    if (settings.packageSettings?.[packageCode]?.visible === false) {
      return res.status(409).json({ success: false, message: 'This Instagram package is not available from the creator' });
    }

    const pricingConfig = await getActiveCreatorPricingConfig();
    const performance = await getCreatorPerformance(
      creatorId, 'instagram', Number(creator.followers_count || 0), pricingConfig,
    );
    const pricing = calculateSocialItemPrice({
      platform: 'instagram',
      creatorId,
      source_creator_id: sourceCreatorId,
      audienceCount: Number(creator.followers_count || 0),
      packageCode,
      performanceMultiplier: performance.multiplier,
      pricingConfig,
      tiktokProfile: creator.tiktok_profile,
    });
    const creatorShare = resolveCreatorShare({
      creatorId,
      sourceCreatorId,
      creatorShare: Number(pricingConfig.creatorShare),
      ownLinkCreatorShare: Number(pricingConfig.ownLinkCreatorShare),
    });
    const packageName = INSTAGRAM_PACKAGES.find((item) => item.code === packageCode)?.name || packageCode;
    const bookingBrief = [`Instagram package: ${packageName} (RWF ${pricing.totalPrice})`, brief].filter(Boolean).join('\n\n');
    const inserted = await query(
      `INSERT INTO creator_custom_quotes
         (creator_id, advertiser_id, platform, service_type, business_name, business_location,
          contact_phone, google_maps_link, preferred_dates, brief, destination_url, creator_amount, transport_included,
          transport_amount, creator_share, advertiser_total, yepper_earnings, status, expires_at,
          campaign_source, source_creator_id)
       VALUES ($1,$2,'instagram','custom_campaign',$3,$4,$5,$6,$7,$8,$9,$10,TRUE,0,$11,$12,$13,
               'accepted',NOW() + INTERVAL '7 days',$14,$15)
       RETURNING id`,
      [
        creatorId, String(advertiserId), businessName, location, contactPhone, googleMapsLink,
        preferredDates, bookingBrief, destinationUrl, pricing.creatorEarnings, creatorShare,
        pricing.totalPrice, pricing.yepperRevenue,
        req.body?.campaign_source ? normalizeCampaignSource(req.body.campaign_source) : null,
        sourceCreatorIdNumber,
      ],
    );
    return res.status(201).json({
      success: true,
      data: {
        id: String(inserted.rows[0].id),
        packageCode,
        totalPrice: pricing.totalPrice,
      },
    });
  } catch (error) {
    if (error.status === 400) return res.status(400).json({ success: false, message: error.message });
    if (error instanceof TypeError) return res.status(400).json({ success: false, message: error.message });
    console.error('[customQuotes] createInstagramPackageBooking error:', error);
    return res.status(500).json({ success: false, message: 'Could not create this Instagram package booking' });
  }
};

async function getQuoteList(req, res, isCreator) {
  const userId = getSessionUserId(req);
  if (!userId) return res.status(401).json({ success: false, message: 'Log in to view custom quotes' });
  try {
    await expireQuotes();
    const field = isCreator ? 'creator_id' : 'advertiser_id';
    const { rows } = await query(
      `SELECT q.*, creator.full_name AS creator_name, creator.username AS creator_username,
              advertiser.full_name AS advertiser_name, advertiser.username AS advertiser_username
       FROM creator_custom_quotes q
       JOIN creators creator ON creator.id = q.creator_id
       LEFT JOIN creators advertiser ON advertiser.id::text = q.advertiser_id
       WHERE q.${field} = $1
       ORDER BY q.created_at DESC LIMIT 100`,
      [String(userId)],
    );
    return res.json({ success: true, data: rows.filter((row) => STATUSES.has(row.status)) });
  } catch (error) {
    console.error('[customQuotes] getQuoteList error:', error);
    return res.status(500).json({ success: false, message: 'Could not load custom quotes' });
  }
}

exports.getCreatorQuotes = (req, res) => getQuoteList(req, res, true);
exports.getAdvertiserQuotes = (req, res) => getQuoteList(req, res, false);

exports.submitQuote = async (req, res) => {
  const creatorId = getSessionUserId(req);
  if (!creatorId) return res.status(401).json({ success: false, message: 'Log in to submit a quote' });
  try {
    const creatorAmount = positiveAmount(req.body?.creator_amount, 'Creator amount');
    const transportIncluded = Boolean(req.body?.transport_included);
    const transportAmount = transportIncluded ? 0 : positiveAmount(req.body?.transport_amount, 'Transport amount', true);
    if (creatorAmount <= 0) return res.status(400).json({ success: false, message: 'Creator amount must be greater than zero' });
    const config = await getActiveCreatorPricingConfig();
    const settings = await query(
      `SELECT cameraman_included, transportation_included, editing_included
       FROM creator_custom_quote_settings WHERE creator_id = $1`,
      [creatorId],
    );
    const quoteSettings = settings.rows[0] || {
      cameraman_included: false,
      transportation_included: Boolean(transportIncluded),
      editing_included: true,
    };
    const quoteSource = await query(
      `SELECT source_creator_id FROM creator_custom_quotes WHERE id = $1 AND creator_id = $2`,
      [req.params.id, creatorId],
    );
    const share = resolveCreatorShare({
      creatorId,
      sourceCreatorId: quoteSource.rows[0]?.source_creator_id,
      creatorShare: Number(config.creatorShare),
      ownLinkCreatorShare: Number(config.ownLinkCreatorShare),
    });
    const totals = calculateCustomQuoteTotals({
      creatorAmount, transportIncluded, transportAmount, creatorShare: share,
    });
    const updated = await query(
      `UPDATE creator_custom_quotes
       SET creator_amount = $1, transport_included = $2, transport_amount = $3,
           creator_share = $4, advertiser_total = $5, yepper_earnings = $6,
           cameraman_included = $7, editing_included = $8,
           status = 'quoted', expires_at = NOW() + INTERVAL '7 days', updated_at = NOW()
       WHERE id = $9 AND creator_id = $10 AND status = 'requested' AND expires_at > NOW()
       RETURNING id, advertiser_id`,
      [creatorAmount, transportIncluded, totals.transportAmount, share, totals.advertiserTotal, totals.yepperEarnings,
        Boolean(quoteSettings.cameraman_included), Boolean(quoteSettings.editing_included),
        req.params.id, creatorId],
    );
    if (!updated.rowCount) return statusConflict(res);
    await createNotification(updated.rows[0].advertiser_id, 'custom_quote_received', 'Custom quote received',
      'A creator sent you a custom service quote. Review it in your dashboard.',
      { quoteId: updated.rows[0].id });
    return res.json({
      success: true,
      data: { creator_amount: creatorAmount, transport_included: transportIncluded,
        transport_amount: totals.transportAmount, creator_total_receive: totals.creatorTotalReceive,
        creator_share: share, advertiser_total: totals.advertiserTotal, yepper_earnings: totals.yepperEarnings },
    });
  } catch (error) {
    if (error.status === 400) return res.status(400).json({ success: false, message: error.message });
    console.error('[customQuotes] submitQuote error:', error);
    return res.status(500).json({ success: false, message: 'Could not submit this quote' });
  }
};

exports.acceptQuote = async (req, res) => {
  const advertiserId = getSessionUserId(req);
  if (!advertiserId) return res.status(401).json({ success: false, message: 'Log in to accept a quote' });
  try {
    const updated = await query(
      `UPDATE creator_custom_quotes SET status = 'accepted', updated_at = NOW()
       WHERE id = $1 AND advertiser_id = $2 AND status = 'quoted' AND expires_at > NOW()
       RETURNING id, creator_id`,
      [req.params.id, String(advertiserId)],
    );
    if (!updated.rowCount) return statusConflict(res);
    await createNotification(updated.rows[0].creator_id, 'custom_quote_accepted', 'Custom quote accepted',
      'The advertiser accepted your quote. Payment is now available.',
      { quoteId: updated.rows[0].id });
    return res.json({ success: true });
  } catch (error) {
    console.error('[customQuotes] acceptQuote error:', error);
    return res.status(500).json({ success: false, message: 'Could not accept this quote' });
  }
};

exports.declineQuote = async (req, res) => {
  const userId = getSessionUserId(req);
  if (!userId) return res.status(401).json({ success: false, message: 'Log in to decline a quote' });
  try {
    const updated = await query(
      `UPDATE creator_custom_quotes SET status = 'declined', updated_at = NOW()
       WHERE id = $1 AND (
         (creator_id = $2 AND status = 'requested')
         OR (advertiser_id = $2 AND status IN ('requested', 'quoted'))
       ) AND expires_at > NOW()
       RETURNING id, creator_id, advertiser_id`,
      [req.params.id, String(userId)],
    );
    if (!updated.rowCount) return statusConflict(res);
    const recipient = String(updated.rows[0].creator_id) === String(userId)
      ? updated.rows[0].advertiser_id
      : updated.rows[0].creator_id;
    await createNotification(recipient, 'custom_quote_declined', 'Custom quote request declined',
      'A custom quote request was declined.', { quoteId: updated.rows[0].id });
    return res.json({ success: true });
  } catch (error) {
    console.error('[customQuotes] declineQuote error:', error);
    return res.status(500).json({ success: false, message: 'Could not decline this quote' });
  }
};

exports.initiatePayment = async (req, res) => {
  const advertiserId = getSessionUserId(req);
  if (!advertiserId) return res.status(401).json({ success: false, message: 'Log in to pay for this quote' });
  try {
    const found = await query(
      `SELECT q.*, c.email, c.full_name FROM creator_custom_quotes q
       JOIN creators c ON c.id = q.creator_id
       WHERE q.id = $1 AND q.advertiser_id = $2 AND q.status = 'accepted'
         AND q.expires_at > NOW()`,
      [req.params.id, String(advertiserId)],
    );
    const quote = found.rows[0];
    if (!quote || Number(quote.advertiser_total) <= 0) return statusConflict(res);
    if (quote.payment_tx_ref) {
      const currentPayment = await Payment.findByTxRef(quote.payment_tx_ref);
      const currentPaymentData = currentPayment?.flutterwave_data
        && typeof currentPayment.flutterwave_data === 'string'
        ? JSON.parse(currentPayment.flutterwave_data) : currentPayment?.flutterwave_data || {};
      if (currentPayment?.status === 'pending' && currentPaymentData.paymentUrl) {
        return res.json({ success: true, data: { paymentUrl: currentPaymentData.paymentUrl, tx_ref: quote.payment_tx_ref } });
      }
    }
    const advertiser = await Creator.findById(advertiserId);
    if (!advertiser?.email) return res.status(404).json({ success: false, message: 'Advertiser account not found' });
    const txRef = generateUniqueTransactionRef('custom_quote', advertiserId, quote.id);
    const paymentUrl = await generateFlutterwavePaymentUrl({
      tx_ref: txRef,
      amount: Number(quote.advertiser_total),
      currency: 'RWF',
      customer: { email: advertiser.email, name: advertiser.full_name || advertiser.email },
      customizations: { description: `Yepper custom creator service quote #${quote.id}` },
      redirectPath: '/youtube-payment-callback?kind=creator-quote',
    });
    await Payment.create({
      paymentId: txRef, tx_ref: txRef, advertiserId: String(advertiserId),
      webOwnerId: String(quote.creator_id), amount: Number(quote.advertiser_total),
      currency: 'RWF', status: 'pending', flutterwaveData: { paymentUrl },
      amountPaid: Number(quote.advertiser_total), paymentMethod: 'flutterwave',
      paymentType: 'flutterwave',
      metadata: { kind: 'creator_custom_quote', quoteId: String(quote.id), creatorId: String(quote.creator_id) },
    });
    const assigned = await query(
      `UPDATE creator_custom_quotes SET payment_tx_ref = $1, updated_at = NOW()
       WHERE id = $2 AND advertiser_id = $3 AND status = 'accepted'
         AND (payment_tx_ref IS NULL OR payment_tx_ref = $4)`,
      [txRef, quote.id, String(advertiserId), quote.payment_tx_ref],
    );
    if (!assigned.rowCount) {
      await Payment.update((await Payment.findByTxRef(txRef)).id, { status: 'cancelled' });
      return statusConflict(res);
    }
    return res.json({ success: true, data: { paymentUrl, tx_ref: txRef } });
  } catch (error) {
    console.error('[customQuotes] initiatePayment error:', error);
    return res.status(500).json({ success: false, message: error.message || 'Could not start quote payment' });
  }
};

exports.cancelPayment = async (req, res) => {
  const advertiserId = getSessionUserId(req);
  const txRef = String(req.body?.tx_ref || '');
  if (!advertiserId) return res.status(401).json({ success: false, message: 'Log in to cancel quote payment' });
  if (!txRef) return res.status(400).json({ success: false, message: 'Transaction reference required' });
  try {
    const payment = await Payment.findByTxRef(txRef);
    const metadata = payment?.metadata && typeof payment.metadata === 'string'
      ? JSON.parse(payment.metadata) : payment?.metadata || {};
    if (!payment || metadata.kind !== 'creator_custom_quote' || String(payment.advertiser_id) !== String(advertiserId)) {
      return res.status(404).json({ success: false, message: 'Custom quote payment not found' });
    }
    if (payment.status === 'pending') {
      await Payment.update(payment.id, { status: 'cancelled' });
      await query(
        `UPDATE creator_custom_quotes SET payment_tx_ref = NULL
         WHERE payment_tx_ref = $1 AND status = 'accepted'`,
        [txRef],
      );
    }
    return res.json({ success: true });
  } catch (error) {
    console.error('[customQuotes] cancelPayment error:', error);
    return res.status(500).json({ success: false, message: 'Could not cancel quote payment' });
  }
};

exports.verifyPayment = async (req, res) => {
  const advertiserId = getSessionUserId(req);
  if (!advertiserId) return res.status(401).json({ success: false, message: 'Log in to verify quote payment' });
  const identifier = req.body?.transaction_id || req.body?.tx_ref;
  if (!identifier) return res.status(400).json({ success: false, message: 'Transaction reference required' });
  try {
    const payment = req.body?.tx_ref ? await Payment.findByTxRef(req.body.tx_ref)
      : await Payment.findByPaymentId(String(req.body.transaction_id));
    const metadata = payment?.metadata && typeof payment.metadata === 'string'
      ? JSON.parse(payment.metadata) : payment?.metadata || {};
    if (!payment || metadata.kind !== 'creator_custom_quote'
      || String(payment.advertiser_id) !== String(advertiserId)) {
      return res.status(404).json({ success: false, message: 'Custom quote payment not found' });
    }
    if (payment.status === 'successful') return res.json({ success: true, message: 'Custom quote payment is verified' });
    const verified = await verifyFlutterwaveTransaction(identifier);
    const data = verified?.data;
    if (verified?.status !== 'success' || data?.status !== 'successful'
      || String(data?.tx_ref) !== String(payment.tx_ref)
      || String(data?.currency).toUpperCase() !== 'RWF'
      || Number(data?.amount) < Number(payment.amount)) {
      await Payment.update(payment.id, { status: 'failed' });
      await query(
        `UPDATE creator_custom_quotes SET payment_tx_ref = NULL
         WHERE payment_tx_ref = $1 AND status = 'accepted'`,
        [payment.tx_ref],
      );
      return res.status(400).json({ success: false, message: 'Custom quote payment could not be verified' });
    }
    const client = await getClient();
    try {
      await client.query('BEGIN');
      const marked = await client.query(
        `UPDATE creator_custom_quotes SET status = 'paid', updated_at = NOW()
         WHERE id = $1 AND advertiser_id = $2 AND status = 'accepted' AND payment_tx_ref = $3
         RETURNING creator_id, creator_amount, transport_amount, campaign_source, platform, service_type`,
        [metadata.quoteId, String(advertiserId), payment.tx_ref],
      );
      if (!marked.rowCount) {
        const alreadyPaid = await client.query(
          `SELECT 1 FROM creator_custom_quotes
           WHERE id = $1 AND status IN ('paid','posted','completed') AND payment_tx_ref = $2`,
          [metadata.quoteId, payment.tx_ref],
        );
        if (alreadyPaid.rowCount) {
          await client.query('ROLLBACK');
          await Payment.update(payment.id, { status: 'successful', paidAt: new Date(), flutterwaveData: data });
          return res.json({ success: true, message: 'Custom quote payment is already recorded' });
        }
        await client.query('ROLLBACK');
        return statusConflict(res);
      }
      const earnings = Number(marked.rows[0].creator_amount) + Number(marked.rows[0].transport_amount);
      await client.query(
        `UPDATE payments SET status = 'successful', paid_at = NOW(), flutterwave_data = $1 WHERE id = $2`,
        [JSON.stringify(data), payment.id],
      );
      await upsertWallet(client, String(marked.rows[0].creator_id), 'webOwner', null, earnings, earnings, 0);
      await client.query('COMMIT');
      await recordCreatorPageEvent({
        creatorId: marked.rows[0].creator_id,
        eventType: 'campaign_paid',
        campaignSource: marked.rows[0].campaign_source,
        platform: marked.rows[0].platform,
        serviceType: marked.rows[0].service_type,
        referenceId: metadata.quoteId,
      });
      await createNotification(marked.rows[0].creator_id, 'custom_quote_paid', 'Custom quote paid',
        'The advertiser paid for your custom service. You can now mark it as posted when complete.',
        { quoteId: metadata.quoteId });
      return res.json({ success: true, message: 'Custom quote payment verified' });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('[customQuotes] verifyPayment error:', error);
    return res.status(500).json({ success: false, message: 'Could not verify custom quote payment' });
  }
};

exports.markPosted = async (req, res) => {
  const creatorId = getSessionUserId(req);
  if (!creatorId) return res.status(401).json({ success: false, message: 'Log in to update this quote' });
  try {
    const result = await query(
      `UPDATE creator_custom_quotes SET status = 'posted', updated_at = NOW()
       WHERE id = $1 AND creator_id = $2 AND status = 'paid' RETURNING id, advertiser_id`,
      [req.params.id, creatorId],
    );
    if (!result.rowCount) return statusConflict(res);
    await createNotification(result.rows[0].advertiser_id, 'custom_quote_posted', 'Custom service completed',
      'The creator marked your custom service as posted.', { quoteId: result.rows[0].id });
    return res.json({ success: true });
  } catch (error) {
    console.error('[customQuotes] markPosted error:', error);
    return res.status(500).json({ success: false, message: 'Could not update this quote' });
  }
};

exports.markCompleted = async (req, res) => {
  const advertiserId = getSessionUserId(req);
  if (!advertiserId) return res.status(401).json({ success: false, message: 'Log in to complete this quote' });
  try {
    const result = await query(
      `UPDATE creator_custom_quotes SET status = 'completed', updated_at = NOW()
       WHERE id = $1 AND advertiser_id = $2 AND status = 'posted' RETURNING id, creator_id`,
      [req.params.id, String(advertiserId)],
    );
    if (!result.rowCount) return statusConflict(res);
    await createNotification(result.rows[0].creator_id, 'custom_quote_completed', 'Custom service completed',
      'The advertiser confirmed the custom service is complete.', { quoteId: result.rows[0].id });
    return res.json({ success: true });
  } catch (error) {
    console.error('[customQuotes] markCompleted error:', error);
    return res.status(500).json({ success: false, message: 'Could not complete this quote' });
  }
};
