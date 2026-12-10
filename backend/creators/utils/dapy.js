'use strict';

const crypto = require('crypto');
const { TIKTOK_PACKAGES } = require('./socialCampaignPricing');
const { MIN_PACKAGE_PRICE, MAX_PACKAGE_PRICE, parseWholePrice } = require('./tiktokPackagePrices');

// dapY: a deal the creator negotiated with a client directly. Yepper keeps
// 3% of the agreed total; it's charged out of the total, not added on top.
const DAPY_FEE_RATE = 0.03;

// The packages a dapY can include (the TikTok package catalogue).
const DAPY_PACKAGES = TIKTOK_PACKAGES.map(({ code, name }) => ({ code, name }));

const CODE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

function generateDapyCode(length = 8) {
  const bytes = crypto.randomBytes(length);
  return Array.from(bytes, (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join('');
}

/** Splits an agreed total into Yepper's 3% and what the creator receives. */
function dapyTotals(total) {
  const yepperFee = Math.round(total * DAPY_FEE_RATE);
  return { total, feeRate: DAPY_FEE_RATE, yepperFee, creatorAmount: total - yepperFee };
}

/**
 * Validates a dapY sent by a creator. Returns { name, items, ...totals } or
 * { error }. items: [{ code, price }] for the packages they agreed on.
 */
function sanitizeDapy(input) {
  const name = typeof input?.name === 'string' ? input.name.trim() : '';
  if (!name || name.length > 120) return { error: 'Give this dapY a name (120 characters max)' };
  if (!Array.isArray(input?.items) || input.items.length === 0) {
    return { error: 'Choose at least one package and enter its agreed price' };
  }
  const seen = new Set();
  const items = [];
  for (const raw of input.items) {
    const pkg = DAPY_PACKAGES.find((item) => item.code === raw?.code);
    if (!pkg || seen.has(pkg.code)) return { error: 'Choose each package only once' };
    const price = parseWholePrice(raw.price);
    if (!Number.isInteger(price) || price < MIN_PACKAGE_PRICE || price > MAX_PACKAGE_PRICE) {
      return { error: `Each price must be a whole number between RWF ${MIN_PACKAGE_PRICE.toLocaleString('en-US')} and RWF ${MAX_PACKAGE_PRICE.toLocaleString('en-US')}` };
    }
    seen.add(pkg.code);
    items.push({ code: pkg.code, name: pkg.name, price });
  }
  const total = items.reduce((sum, item) => sum + item.price, 0);
  return { name, items, ...dapyTotals(total) };
}

module.exports = { DAPY_FEE_RATE, DAPY_PACKAGES, generateDapyCode, dapyTotals, sanitizeDapy };
