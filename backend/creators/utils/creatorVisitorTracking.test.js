'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  hashVisitorId,
  getDeviceType,
  getApproximateLocation,
} = require('./creatorVisitorTracking');

test('hashes stable, valid anonymous visitor identifiers', () => {
  const hash = hashVisitorId('visitor-123456', 42);
  assert.match(hash, /^[a-f0-9]{64}$/);
  assert.equal(hashVisitorId('visitor-123456', 42), hash);
  assert.notEqual(hashVisitorId('visitor-123456', 43), hash);
  assert.equal(hashVisitorId('bad/id', 42), null);
});

test('classifies common device types without retaining user-agent details', () => {
  assert.equal(getDeviceType('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)'), 'mobile');
  assert.equal(getDeviceType('Mozilla/5.0 (iPad; CPU OS 17_0)'), 'tablet');
  assert.equal(getDeviceType('Mozilla/5.0 (Windows NT 10.0; Win64; x64)'), 'desktop');
  assert.equal(getDeviceType(''), 'unknown');
});

test('uses approximate country and city headers only when valid', () => {
  assert.deepEqual(getApproximateLocation({
    'cf-ipcountry': 'rw',
    'x-vercel-ip-city': 'Kigali',
  }), { countryCode: 'RW', city: 'Kigali' });
  assert.deepEqual(getApproximateLocation({ 'cf-ipcountry': 'XX', 'x-city': '%E0%A4%A' }), {
    countryCode: null,
    city: '%E0%A4%A',
  });
  assert.deepEqual(getApproximateLocation({}), { countryCode: null, city: null });
});
