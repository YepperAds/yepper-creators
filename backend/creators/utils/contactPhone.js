'use strict';

const { parsePhoneNumberFromString } = require('libphonenumber-js');

function normalizeContactPhone(value) {
  if (typeof value !== 'string') return null;
  const input = value.trim();
  if (!/^\+[1-9]\d{7,14}$/.test(input)) return null;
  const parsed = parsePhoneNumberFromString(input);
  return parsed?.isValid() && parsed.number === input ? parsed.number : null;
}

module.exports = { normalizeContactPhone };
