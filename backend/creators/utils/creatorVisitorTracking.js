'use strict';

const crypto = require('crypto');

function hashVisitorId(value, creatorId) {
  const visitorId = String(value || '').trim();
  if (!/^[A-Za-z0-9._:-]{8,128}$/.test(visitorId)) return null;
  return crypto.createHash('sha256').update(`${creatorId}:${visitorId}`).digest('hex');
}

function getDeviceType(userAgent) {
  const value = String(userAgent || '');
  if (/ipad|tablet|kindle|silk/i.test(value)) return 'tablet';
  if (/mobile|iphone|ipod|android/i.test(value)) return 'mobile';
  if (value) return 'desktop';
  return 'unknown';
}

function getApproximateLocation(headers = {}) {
  const country = String(headers['cf-ipcountry'] || headers['x-vercel-ip-country'] || headers['x-country-code'] || '')
    .trim()
    .toUpperCase();
  const encodedCity = String(headers['x-vercel-ip-city'] || headers['x-city'] || '').trim();
  let city = '';
  try {
    city = decodeURIComponent(encodedCity);
  } catch {
    city = encodedCity;
  }
  return {
    countryCode: /^[A-Z]{2}$/.test(country) && country !== 'XX' ? country : null,
    city: city.slice(0, 100) || null,
  };
}

module.exports = { hashVisitorId, getDeviceType, getApproximateLocation };
