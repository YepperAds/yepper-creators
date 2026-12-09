'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  DEFAULT_PUBLIC_PAGE_SETTINGS,
  normalizePublicPageSettings,
  validatePublicPageSettings,
} = require('./creatorPublicPageSettings');

test('creator preferences default to MoMo, notifications on, and bookings open', () => {
  assert.deepEqual(DEFAULT_PUBLIC_PAGE_SETTINGS.creatorPreferences, {
    payout: {
      method: 'momo',
      accountName: '',
      phoneNumber: '',
      bankName: '',
      accountNumber: '',
    },
    notifications: {
      quoteRequests: true,
      campaignUpdates: true,
      payoutUpdates: true,
    },
    pauseBookings: false,
  });
});

test('creator preferences normalize and validate payout, notification, and pause settings', () => {
  const settings = normalizePublicPageSettings({
    creatorPreferences: {
      payout: {
        method: 'bank',
        accountName: 'Creator Name',
        phoneNumber: '',
        bankName: 'Example Bank',
        accountNumber: '123456',
      },
      notifications: {
        quoteRequests: true,
        campaignUpdates: false,
        payoutUpdates: true,
      },
      pauseBookings: true,
    },
  });
  assert.equal(settings.creatorPreferences.payout.method, 'bank');
  assert.equal(settings.creatorPreferences.notifications.campaignUpdates, false);
  assert.equal(settings.creatorPreferences.pauseBookings, true);

  const complete = normalizePublicPageSettings({
    categories: [],
    city: '',
    packageSettings: {},
    monthlyPlans: [],
    addOns: {},
    audienceDetails: {},
    creatorPreferences: settings.creatorPreferences,
  });
  assert.equal(validatePublicPageSettings(complete), null);
});
