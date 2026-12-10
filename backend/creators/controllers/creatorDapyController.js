'use strict';

// dapY: deals a creator negotiated with a client themselves.
//   Creator:  create / list / cancel their dapYs.
//   Client:   open the shared link (public), pay the agreed total.
// Yepper keeps 3% of the total (see utils/dapy.js); the creator's wallet is
// credited the remaining 97% once the payment is verified.

const { query, getClient } = require('../../config/db');
const Creator = require('../models/Creator');
const { getSessionUserId } = require('./adSpaceController');
const { createNotification } = require('../utils/notificationUtils');
const { sanitizeDapy, generateDapyCode, DAPY_FEE_RATE, DAPY_PACKAGES } = require('../utils/dapy');
const Payment = require('../../AdOwner/models/PaymentModel');
const {
  generateFlutterwavePaymentUrl,
  verifyFlutterwaveTransaction,
  upsertWallet,
  generateUniqueTransactionRef,
} = require('../../AdOwner/controllers/PaymentController');

function serializeDeal(row) {
  return {
    id: String(row.id),
    code: row.code,
    name: row.name,
    items: typeof row.items === 'string' ? JSON.parse(row.items) : row.items,
    total: Number(row.total),
    feeRate: Number(row.fee_rate),
    yepperFee: Number(row.yepper_fee),
    creatorAmount: Number(row.creator_amount),
    status: row.status,
    paidAt: row.paid_at,
    createdAt: row.created_at,
  };
}

function parseMetadata(payment) {
  return payment?.metadata && typeof payment.metadata === 'string'
    ? JSON.parse(payment.metadata) : payment?.metadata || {};
}

// GET /api/social/dapy/packages: what a dapY can include, and the fee.
exports.getOptions = (_req, res) => res.json({ success: true, data: { packages: DAPY_PACKAGES, feeRate: DAPY_FEE_RATE } });

// POST /api/social/dapy
exports.createDeal = async (req, res) => {
  const creatorId = getSessionUserId(req);
  if (!creatorId) return res.status(401).json({ success: false, message: 'Log in to create a dapY' });
  const deal = sanitizeDapy(req.body);
  if (deal.error) return res.status(400).json({ success: false, message: deal.error });
  try {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const created = await query(
          `INSERT INTO creator_dapy_deals (code, creator_id, name, items, total, fee_rate, yepper_fee, creator_amount)
           VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7,$8) RETURNING *`,
          [generateDapyCode(), creatorId, deal.name, JSON.stringify(deal.items), deal.total, deal.feeRate, deal.yepperFee, deal.creatorAmount],
        );
        return res.status(201).json({ success: true, data: serializeDeal(created.rows[0]) });
      } catch (error) {
        if (error.code !== '23505') throw error; // retry only on a code collision
      }
    }
    return res.status(500).json({ success: false, message: 'Could not create a unique dapY link, please retry' });
  } catch (error) {
    console.error('[dapy] createDeal error:', error);
    return res.status(500).json({ success: false, message: 'Could not create this dapY' });
  }
};

// GET /api/social/dapy
exports.listDeals = async (req, res) => {
  const creatorId = getSessionUserId(req);
  if (!creatorId) return res.status(401).json({ success: false, message: 'Log in to see your dapYs' });
  try {
    const result = await query(
      `SELECT * FROM creator_dapy_deals WHERE creator_id = $1 ORDER BY created_at DESC LIMIT 200`,
      [creatorId],
    );
    return res.json({ success: true, data: result.rows.map(serializeDeal) });
  } catch (error) {
    console.error('[dapy] listDeals error:', error);
    return res.status(500).json({ success: false, message: 'Could not load your dapYs' });
  }
};

// DELETE /api/social/dapy/:id: cancels an unpaid dapY (its link stops working).
exports.cancelDeal = async (req, res) => {
  const creatorId = getSessionUserId(req);
  if (!creatorId) return res.status(401).json({ success: false, message: 'Log in to cancel a dapY' });
  try {
    const result = await query(
      `UPDATE creator_dapy_deals SET status = 'cancelled', updated_at = NOW()
       WHERE id = $1 AND creator_id = $2 AND status = 'open' RETURNING *`,
      [req.params.id, creatorId],
    );
    if (!result.rowCount) return res.status(409).json({ success: false, message: 'Only an unpaid dapY can be cancelled' });
    return res.json({ success: true, data: serializeDeal(result.rows[0]) });
  } catch (error) {
    console.error('[dapy] cancelDeal error:', error);
    return res.status(500).json({ success: false, message: 'Could not cancel this dapY' });
  }
};

// GET /api/social/dapy/public/:code: what the client sees on the shared link.
exports.getPublicDeal = async (req, res) => {
  try {
    const result = await query(
      `SELECT d.*, c.full_name, c.username, c.avatar
       FROM creator_dapy_deals d JOIN creators c ON c.id = d.creator_id
       WHERE d.code = $1`,
      [String(req.params.code || '')],
    );
    const row = result.rows[0];
    if (!row || row.status === 'cancelled') return res.status(404).json({ success: false, message: 'This dapY link is no longer available' });
    const deal = serializeDeal(row);
    return res.json({
      success: true,
      data: {
        code: deal.code,
        name: deal.name,
        items: deal.items,
        total: deal.total,
        status: deal.status,
        createdAt: deal.createdAt,
        creator: { name: row.full_name || row.username || 'Creator', username: row.username || null, avatar: row.avatar || null },
      },
    });
  } catch (error) {
    console.error('[dapy] getPublicDeal error:', error);
    return res.status(500).json({ success: false, message: 'Could not load this dapY' });
  }
};

// POST /api/social/dapy/public/:code/pay: the client starts checkout.
exports.initiatePayment = async (req, res) => {
  const advertiserId = getSessionUserId(req);
  if (!advertiserId) return res.status(401).json({ success: false, message: 'Log in to pay for this dapY' });
  try {
    const found = await query(`SELECT * FROM creator_dapy_deals WHERE code = $1`, [String(req.params.code || '')]);
    const deal = found.rows[0];
    if (!deal || deal.status !== 'open') return res.status(409).json({ success: false, message: 'This dapY is not open for payment' });
    if (String(deal.creator_id) === String(advertiserId)) {
      return res.status(400).json({ success: false, message: 'Share this link with your client; you can’t pay your own dapY' });
    }
    if (deal.payment_tx_ref) {
      const current = await Payment.findByTxRef(deal.payment_tx_ref);
      const currentData = current?.flutterwave_data && typeof current.flutterwave_data === 'string'
        ? JSON.parse(current.flutterwave_data) : current?.flutterwave_data || {};
      if (current?.status === 'pending' && currentData.paymentUrl && String(current.advertiser_id) === String(advertiserId)) {
        return res.json({ success: true, data: { paymentUrl: currentData.paymentUrl, tx_ref: deal.payment_tx_ref } });
      }
    }
    const advertiser = await Creator.findById(advertiserId);
    if (!advertiser?.email) return res.status(404).json({ success: false, message: 'Account not found' });
    const total = Number(deal.total);
    const txRef = generateUniqueTransactionRef('dapy', advertiserId, deal.id);
    const paymentUrl = await generateFlutterwavePaymentUrl({
      tx_ref: txRef,
      amount: total,
      currency: 'RWF',
      customer: { email: advertiser.email, name: advertiser.full_name || advertiser.email },
      customizations: { description: `Yepper dapY: ${deal.name}` },
      redirectPath: '/youtube-payment-callback?kind=dapy',
    });
    await Payment.create({
      paymentId: txRef, tx_ref: txRef, advertiserId: String(advertiserId),
      webOwnerId: String(deal.creator_id), amount: total,
      currency: 'RWF', status: 'pending', flutterwaveData: { paymentUrl },
      amountPaid: total, paymentMethod: 'flutterwave', paymentType: 'flutterwave',
      metadata: { kind: 'creator_dapy', dealId: String(deal.id), creatorId: String(deal.creator_id) },
    });
    const assigned = await query(
      `UPDATE creator_dapy_deals SET payment_tx_ref = $1, updated_at = NOW()
       WHERE id = $2 AND status = 'open' AND (payment_tx_ref IS NULL OR payment_tx_ref = $3)`,
      [txRef, deal.id, deal.payment_tx_ref],
    );
    if (!assigned.rowCount) {
      await Payment.update((await Payment.findByTxRef(txRef)).id, { status: 'cancelled' });
      return res.status(409).json({ success: false, message: 'Someone else is paying this dapY right now. Try again in a few minutes.' });
    }
    return res.json({ success: true, data: { paymentUrl, tx_ref: txRef } });
  } catch (error) {
    console.error('[dapy] initiatePayment error:', error);
    return res.status(500).json({ success: false, message: error.message || 'Could not start dapY payment' });
  }
};

// POST /api/social/dapy/cancel-payment
exports.cancelPayment = async (req, res) => {
  const advertiserId = getSessionUserId(req);
  const txRef = String(req.body?.tx_ref || '');
  if (!advertiserId) return res.status(401).json({ success: false, message: 'Log in to cancel this payment' });
  if (!txRef) return res.status(400).json({ success: false, message: 'Transaction reference required' });
  try {
    const payment = await Payment.findByTxRef(txRef);
    if (!payment || parseMetadata(payment).kind !== 'creator_dapy' || String(payment.advertiser_id) !== String(advertiserId)) {
      return res.status(404).json({ success: false, message: 'dapY payment not found' });
    }
    if (payment.status === 'pending') {
      await Payment.update(payment.id, { status: 'cancelled' });
      await query(`UPDATE creator_dapy_deals SET payment_tx_ref = NULL WHERE payment_tx_ref = $1 AND status = 'open'`, [txRef]);
    }
    return res.json({ success: true });
  } catch (error) {
    console.error('[dapy] cancelPayment error:', error);
    return res.status(500).json({ success: false, message: 'Could not cancel dapY payment' });
  }
};

// POST /api/social/dapy/verify-payment
exports.verifyPayment = async (req, res) => {
  const advertiserId = getSessionUserId(req);
  if (!advertiserId) return res.status(401).json({ success: false, message: 'Log in to verify this payment' });
  const identifier = req.body?.transaction_id || req.body?.tx_ref;
  if (!identifier) return res.status(400).json({ success: false, message: 'Transaction reference required' });
  try {
    const payment = req.body?.tx_ref ? await Payment.findByTxRef(req.body.tx_ref)
      : await Payment.findByPaymentId(String(req.body.transaction_id));
    const metadata = parseMetadata(payment);
    if (!payment || metadata.kind !== 'creator_dapy' || String(payment.advertiser_id) !== String(advertiserId)) {
      return res.status(404).json({ success: false, message: 'dapY payment not found' });
    }
    if (payment.status === 'successful') return res.json({ success: true, message: 'dapY payment is verified' });
    const verified = await verifyFlutterwaveTransaction(identifier);
    const data = verified?.data;
    if (verified?.status !== 'success' || data?.status !== 'successful'
      || String(data?.tx_ref) !== String(payment.tx_ref)
      || String(data?.currency).toUpperCase() !== 'RWF'
      || Number(data?.amount) < Number(payment.amount)) {
      await Payment.update(payment.id, { status: 'failed' });
      await query(`UPDATE creator_dapy_deals SET payment_tx_ref = NULL WHERE payment_tx_ref = $1 AND status = 'open'`, [payment.tx_ref]);
      return res.status(400).json({ success: false, message: 'dapY payment could not be verified' });
    }
    const client = await getClient();
    try {
      await client.query('BEGIN');
      const marked = await client.query(
        `UPDATE creator_dapy_deals
         SET status = 'paid', advertiser_id = $1, paid_at = NOW(), updated_at = NOW()
         WHERE id = $2 AND status = 'open' AND payment_tx_ref = $3
         RETURNING creator_id, creator_amount, name`,
        [String(advertiserId), metadata.dealId, payment.tx_ref],
      );
      if (!marked.rowCount) {
        await client.query('ROLLBACK');
        const alreadyPaid = await query(
          `SELECT 1 FROM creator_dapy_deals WHERE id = $1 AND status = 'paid' AND payment_tx_ref = $2`,
          [metadata.dealId, payment.tx_ref],
        );
        if (alreadyPaid.rowCount) {
          await Payment.update(payment.id, { status: 'successful', paidAt: new Date(), flutterwaveData: data });
          return res.json({ success: true, message: 'dapY payment is already recorded' });
        }
        return res.status(409).json({ success: false, message: 'This dapY is no longer open for payment' });
      }
      const { creator_id: creatorId, creator_amount: creatorAmount, name } = marked.rows[0];
      await client.query(
        `UPDATE payments SET status = 'successful', paid_at = NOW(), flutterwave_data = $1 WHERE id = $2`,
        [JSON.stringify(data), payment.id],
      );
      // The creator receives 97%; Yepper's 3% stays with the platform.
      await upsertWallet(client, String(creatorId), 'webOwner', null, Number(creatorAmount), Number(creatorAmount), 0);
      await client.query('COMMIT');
      await createNotification(creatorId, 'dapy_paid', 'dapY paid', `Your client paid for "${name}".`, { dealId: metadata.dealId })
        .catch(() => {});
      return res.json({ success: true, message: 'dapY payment verified' });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('[dapy] verifyPayment error:', error);
    return res.status(500).json({ success: false, message: 'Could not verify dapY payment' });
  }
};
