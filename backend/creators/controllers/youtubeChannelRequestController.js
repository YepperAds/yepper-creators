'use strict';

const { query } = require('../../config/db');
const Creator = require('../models/Creator');
const Payment = require('../../AdOwner/models/PaymentModel');
const {
  generateFlutterwavePaymentUrl,
  verifyFlutterwaveTransaction,
  generateUniqueTransactionRef,
} = require('../../AdOwner/controllers/PaymentController');
const { getYoutubeChannelCampaignPricing } = require('../utils/youtubeTierPricing');
const { getActiveCreatorPricingConfig } = require('../utils/creatorPricingConfig');
const { getCreatorPerformance } = require('../utils/creatorPerformance');

const PACKAGE_MONTHS = { month_1: 1, month_3: 3, month_6: 6 };

exports.createInterest = async (req, res) => {
  const advertiserId = String(req.user?.userId || '');
  const { channelId, packageCode } = req.body || {};
  if (!advertiserId) return res.status(401).json({ success: false, message: 'Login required' });
  if (typeof channelId !== 'string') {
    return res.status(400).json({ success: false, message: 'Select a YouTube channel' });
  }
  if (typeof packageCode !== 'string' || !Object.hasOwn(PACKAGE_MONTHS, packageCode)) {
    return res.status(400).json({ success: false, message: 'Select a valid advertising package' });
  }

  try {
    const channelRes = await query(
      `SELECT c.id, c.accepts_payments, sc.username AS name, sc.followers_count AS subscribers, sc.tiktok_profile AS profile
       FROM creators c
       JOIN social_connections sc ON sc.creator_id = c.id AND sc.provider = 'youtube'
       WHERE c.is_mock = TRUE
         AND (c.id::text = $1 OR c.google_id = $2)
       LIMIT 1`,
      [channelId, `mock-youtube:${channelId}`],
    );
    const channel = channelRes.rows[0];
    if (!channel) return res.status(400).json({ success: false, message: 'Selected channel is invalid' });

    const pricingConfig = await getActiveCreatorPricingConfig();
    const performance = await getCreatorPerformance(
      channel.id, 'youtube', Number(channel.subscribers || 0), pricingConfig,
    );
    const packageMonths = PACKAGE_MONTHS[packageCode];
    const pricing = getYoutubeChannelCampaignPricing(
      Number(channel.subscribers || 0),
      channel.accepts_payments ? packageMonths : 1,
      pricingConfig,
      performance.multiplier,
      channel.profile,
    );
    if (!pricing) {
      return res.status(400).json({ success: false, message: 'Select a valid YouTube commitment' });
    }
    if (!channel.accepts_payments) {
      await query(
        `INSERT INTO youtube_channel_requests
           (channel_id, channel_name, advertiser_id, request_group_id, package_code, package_price_rwf, status, tx_ref)
         VALUES ($1,$2,$3,gen_random_uuid(),$4,$5,'requested',NULL)
         ON CONFLICT (channel_id, advertiser_id) DO UPDATE
           SET request_group_id = EXCLUDED.request_group_id,
               package_code = EXCLUDED.package_code,
               package_price_rwf = EXCLUDED.package_price_rwf,
               status = 'requested',
               tx_ref = NULL,
               updated_at = NOW()`,
        [channelId, channel.name, advertiserId, packageCode, pricing.totalCost * (channel.accepts_payments ? 1 : packageMonths)],
      );
      return res.status(201).json({ success: true, requestSent: true });
    }

    const advertiser = await Creator.findById(advertiserId);
    if (!advertiser?.email) return res.status(404).json({ success: false, message: 'Advertiser account not found' });
    await query(
      `UPDATE youtube_channel_requests SET status = 'cancelled', updated_at = NOW()
       WHERE channel_id = $1 AND advertiser_id = $2 AND status = 'payment_pending'
         AND updated_at < NOW() - INTERVAL '15 minutes'`,
      [channelId, advertiserId],
    );
    const activePayment = await query(
      `SELECT 1 FROM youtube_channel_requests
       WHERE channel_id = $1 AND advertiser_id = $2 AND status = 'payment_pending'
       LIMIT 1`,
      [channelId, advertiserId],
    );
    if (activePayment.rowCount) {
      return res.status(409).json({ success: false, message: 'A YouTube package payment is already in progress for this channel' });
    }
    const txRef = generateUniqueTransactionRef('yt_channel', advertiserId, channelId);
    await query(
      `INSERT INTO youtube_channel_requests
         (channel_id, channel_name, advertiser_id, request_group_id, package_code, package_price_rwf, status, tx_ref)
       VALUES ($1,$2,$3,gen_random_uuid(),$4,$5,'payment_pending',$6)
       ON CONFLICT (channel_id, advertiser_id) DO UPDATE
         SET request_group_id = EXCLUDED.request_group_id,
             package_code = EXCLUDED.package_code,
             package_price_rwf = EXCLUDED.package_price_rwf,
             status = 'payment_pending',
             tx_ref = EXCLUDED.tx_ref,
             updated_at = NOW()`,
      [channelId, channel.name, advertiserId, packageCode, pricing.totalCost, txRef],
    );
    try {
      const paymentUrl = await generateFlutterwavePaymentUrl({
        tx_ref: txRef,
        amount: pricing.totalCost,
        redirectPath: '/youtube-payment-callback?kind=youtube-package',
        customer: { email: advertiser.email, name: advertiser.full_name || 'Advertiser' },
        customizations: { description: `YouTube channel package — ${channel.name}` },
      });
      await Payment.create({
        paymentId: txRef,
        tx_ref: txRef,
        advertiserId,
        webOwnerId: channel.id,
        amount: pricing.totalCost,
        currency: 'RWF',
        status: 'pending',
        flutterwaveData: { paymentUrl },
        amountPaid: pricing.totalCost,
        paymentMethod: 'flutterwave',
        metadata: { kind: 'youtube_channel_package', channelId, packageCode, packagePriceRwf: pricing.totalCost },
      });
      return res.status(201).json({ success: true, paymentUrl });
    } catch (error) {
      await query(
        `UPDATE youtube_channel_requests SET status = 'cancelled', updated_at = NOW() WHERE tx_ref = $1`,
        [txRef],
      );
      throw error;
    }
  } catch (error) {
    console.error('Error recording YouTube channel request:', error);
    res.status(500).json({ success: false, message: 'Failed to record channel interest' });
  }
};

exports.verifyPackagePayment = async (req, res) => {
  const identifier = req.body?.transaction_id || req.body?.tx_ref;
  if (!identifier) return res.status(400).json({ success: false, message: 'Transaction reference required' });
  try {
    const payment = req.body?.tx_ref
      ? await Payment.findByTxRef(req.body.tx_ref)
      : await Payment.findByPaymentId(String(req.body.transaction_id));
    if (!payment || payment.metadata?.kind !== 'youtube_channel_package') {
      return res.status(404).json({ success: false, message: 'YouTube package payment not found' });
    }
    if (String(payment.advertiser_id) !== String(req.user?.userId || '')) {
      return res.status(403).json({ success: false, message: 'This payment belongs to another advertiser' });
    }
    if (payment.status === 'successful') return res.json({ success: true, message: 'Payment already processed' });

    const verified = await verifyFlutterwaveTransaction(identifier);
    if (verified.status !== 'success' || verified.data?.status !== 'successful'
      || String(verified.data?.tx_ref) !== String(payment.tx_ref)
      || String(verified.data?.currency).toUpperCase() !== 'RWF'
      || Number(verified.data?.amount) < Number(payment.amount)) {
      await Payment.update(payment.id, { status: 'failed', flutterwaveData: verified.data || {} });
      await query(
        `UPDATE youtube_channel_requests SET status = 'cancelled', updated_at = NOW() WHERE tx_ref = $1`,
        [payment.tx_ref],
      );
      return res.status(400).json({ success: false, message: 'YouTube package payment could not be verified' });
    }
    await query(
      `UPDATE payments SET status = 'successful', paid_at = NOW(), flutterwave_data = $1
       WHERE id = $2`,
      [JSON.stringify(verified.data), payment.id],
    );
    await query(
      `UPDATE youtube_channel_requests SET status = 'paid', updated_at = NOW() WHERE tx_ref = $1`,
      [payment.tx_ref],
    );
    return res.json({ success: true, message: 'YouTube channel package paid successfully' });
  } catch (error) {
    console.error('Error verifying YouTube channel package payment:', error);
    return res.status(500).json({ success: false, message: 'Failed to verify YouTube package payment' });
  }
};

exports.cancelPackagePayment = async (req, res) => {
  const txRef = String(req.body?.tx_ref || '');
  if (!txRef) return res.status(400).json({ success: false, message: 'Transaction reference required' });
  try {
    const payment = await Payment.findByTxRef(txRef);
    if (!payment || payment.metadata?.kind !== 'youtube_channel_package'
      || String(payment.advertiser_id) !== String(req.user?.userId || '')) {
      return res.status(404).json({ success: false, message: 'YouTube package checkout not found' });
    }
    const cancelled = await query(
      `UPDATE youtube_channel_requests
       SET status = 'cancelled', updated_at = NOW()
       WHERE tx_ref = $1 AND advertiser_id = $2 AND status = 'payment_pending'`,
      [txRef, String(req.user?.userId || '')],
    );
    if (cancelled.rowCount && payment.status === 'pending') {
      await Payment.update(payment.id, { status: 'failed' });
    }
    return res.json({ success: true });
  } catch (error) {
    console.error('Error cancelling YouTube channel package payment:', error);
    return res.status(500).json({ success: false, message: 'Failed to cancel YouTube package payment' });
  }
};

exports.listInterests = async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT request.request_group_id AS id,
              STRING_AGG(request.channel_name, ', ' ORDER BY request.channel_name) AS channel_names,
              request.package_code, MAX(request.package_price_rwf) AS package_price_rwf,
              MIN(request.created_at) AS created_at, MAX(request.updated_at) AS updated_at,
              MAX(request.status) AS status,
              request.advertiser_id, advertiser.full_name, advertiser.email
       FROM youtube_channel_requests request
       LEFT JOIN creators advertiser ON advertiser.id::text = request.advertiser_id
       GROUP BY request.request_group_id, request.package_code, request.advertiser_id, advertiser.full_name, advertiser.email
       ORDER BY MAX(request.updated_at) DESC`
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Error listing YouTube channel requests:', error);
    res.status(500).json({ success: false, message: 'Failed to list channel interests' });
  }
};
