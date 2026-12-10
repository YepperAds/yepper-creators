'use strict';

const PACKAGE_CODES = [
  'brand_visit_video',
  'story',
  'advertiser_image_post',
  'creator_captured_photo',
  'creator_location_video',
  'youtube_video',
];

const ADD_ON_DEFAULTS = {
  promoCode: { enabled: false, customerDiscountPercent: null, creatorCommissionPercent: null, description: '' },
  popupAppearance: { enabled: false, hoursPerEvent: null, eventsPerMonth: null, description: '', price: null },
  inStoreAppearance: { enabled: false, hours: null, description: '', price: null },
  storyAddOn: { enabled: false, description: '', price: null },
};

const DEFAULT_CREATOR_PREFERENCES = {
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
};

const DEFAULT_PUBLIC_PAGE_SETTINGS = {
  coverImage: null,
  categories: [],
  city: '',
  packageSettings: {},
  monthlyPlans: [],
  addOns: ADD_ON_DEFAULTS,
  audienceDetails: {
    ageRange: '',
    genderSplit: '',
    topCountries: [],
    rwandanAudiencePercent: null,
    monthlyReach: null,
  },
  creatorPreferences: DEFAULT_CREATOR_PREFERENCES,
};

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validText(value, maxLength) {
  return typeof value === 'string' && value.trim().length <= maxLength;
}

function validOptionalNumber(value, min, max) {
  return value === null || value === '' || (
    typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
  );
}

function normalizePublicPageSettings(raw) {
  const source = isRecord(raw) ? raw : {};
  const sourcePreferences = isRecord(source.creatorPreferences) ? source.creatorPreferences : {};
  const sourcePayout = isRecord(sourcePreferences.payout) ? sourcePreferences.payout : {};
  const sourceNotifications = isRecord(sourcePreferences.notifications) ? sourcePreferences.notifications : {};
  const creatorPreferences = {
    payout: {
      method: sourcePayout.method === 'bank' ? 'bank' : 'momo',
      accountName: validText(sourcePayout.accountName, 160) ? String(sourcePayout.accountName).trim() : '',
      phoneNumber: validText(sourcePayout.phoneNumber, 30) ? String(sourcePayout.phoneNumber).trim() : '',
      bankName: validText(sourcePayout.bankName, 120) ? String(sourcePayout.bankName).trim() : '',
      accountNumber: validText(sourcePayout.accountNumber, 80) ? String(sourcePayout.accountNumber).trim() : '',
    },
    notifications: {
      quoteRequests: sourceNotifications.quoteRequests !== false,
      campaignUpdates: sourceNotifications.campaignUpdates !== false,
      payoutUpdates: sourceNotifications.payoutUpdates !== false,
    },
    pauseBookings: sourcePreferences.pauseBookings === true,
  };
  const packageSettings = {};
  const sourcePackages = isRecord(source.packageSettings) ? source.packageSettings : {};
  for (const code of PACKAGE_CODES) {
    const item = isRecord(sourcePackages[code]) ? sourcePackages[code] : {};
    packageSettings[code] = {
      visible: item.visible !== false,
      leadTimeDays: Number.isInteger(item.leadTimeDays) && item.leadTimeDays >= 0 && item.leadTimeDays <= 365
        ? item.leadTimeDays
        : 7,
    };
  }

  const sourceAddOns = isRecord(source.addOns) ? source.addOns : {};
  const addOns = {};
  for (const [key, defaults] of Object.entries(ADD_ON_DEFAULTS)) {
    const item = isRecord(sourceAddOns[key]) ? sourceAddOns[key] : {};
    addOns[key] = { ...defaults, ...item };
  }

  const audience = isRecord(source.audienceDetails) ? source.audienceDetails : {};
  const monthlyPlans = Array.isArray(source.monthlyPlans)
    ? source.monthlyPlans.filter(isRecord).slice(0, 10).map((plan, index) => ({
      id: validText(plan.id, 80) && plan.id ? plan.id : `plan-${index + 1}`,
      name: validText(plan.name, 80) ? plan.name : '',
      includedItems: Array.isArray(plan.includedItems)
        ? plan.includedItems.filter((item) => validText(item, 120)).slice(0, 20)
        : [],
      monthlyPrice: Number.isFinite(Number(plan.monthlyPrice)) ? Number(plan.monthlyPrice) : 0,
    }))
    : [];

  return {
    coverImage: typeof source.coverImage === 'string' && source.coverImage ? source.coverImage : null,
    categories: Array.isArray(source.categories)
      ? [...new Set(source.categories.filter((item) => validText(item, 40)).map((item) => item.trim()).filter(Boolean))].slice(0, 10)
      : [],
    city: validText(source.city, 100) ? source.city.trim() : '',
    packageSettings,
    monthlyPlans,
    addOns,
    audienceDetails: {
      ageRange: validText(audience.ageRange, 60) ? audience.ageRange.trim() : '',
      genderSplit: validText(audience.genderSplit, 120) ? audience.genderSplit.trim() : '',
      topCountries: Array.isArray(audience.topCountries)
        ? audience.topCountries.filter((item) => validText(item, 60)).map((item) => item.trim()).filter(Boolean).slice(0, 3)
        : [],
      rwandanAudiencePercent: Number.isFinite(Number(audience.rwandanAudiencePercent))
        && audience.rwandanAudiencePercent !== null
        && audience.rwandanAudiencePercent !== ''
        ? Number(audience.rwandanAudiencePercent)
        : null,
      monthlyReach: Number.isFinite(Number(audience.monthlyReach))
        && audience.monthlyReach !== null
        && audience.monthlyReach !== ''
        ? Number(audience.monthlyReach)
        : null,
    },
    creatorPreferences,
  };
}

function validatePublicPageSettings(input) {
  if (!isRecord(input)) return 'Settings must be an object';
  if (!Array.isArray(input.categories) || input.categories.length > 10
    || input.categories.some((item) => !validText(item, 40) || !item.trim())) {
    return 'Add up to 10 valid categories';
  }
  if (!validText(input.city, 100)) return 'City must be 100 characters or fewer';

  if (!isRecord(input.packageSettings)) return 'Package settings must be an object';
  for (const code of PACKAGE_CODES) {
    const item = input.packageSettings[code];
    if (!isRecord(item) || typeof item.visible !== 'boolean'
      || !Number.isInteger(item.leadTimeDays) || item.leadTimeDays < 0 || item.leadTimeDays > 365) {
      return 'Each package needs visibility and a lead time from 0 to 365 days';
    }
  }

  if (!Array.isArray(input.monthlyPlans) || input.monthlyPlans.length > 10) return 'Add up to 10 monthly plans';
  for (const plan of input.monthlyPlans) {
    if (!isRecord(plan) || !validText(plan.name, 80) || !plan.name.trim()
      || !Array.isArray(plan.includedItems) || plan.includedItems.length > 20
      || plan.includedItems.some((item) => !validText(item, 120) || !item.trim())
      || !Number.isFinite(plan.monthlyPrice) || plan.monthlyPrice <= 0 || plan.monthlyPrice > 100_000_000) {
      return 'Monthly plans need a name, included items, and a valid monthly price';
    }
  }

  if (!isRecord(input.addOns)) return 'Add-on settings must be an object';
  for (const [key, defaults] of Object.entries(ADD_ON_DEFAULTS)) {
    const item = input.addOns[key];
    if (!isRecord(item) || typeof item.enabled !== 'boolean' || !validText(item.description, 240)) {
      return `Check the ${key} add-on settings`;
    }
    if (Object.prototype.hasOwnProperty.call(defaults, 'price')
      && !validOptionalNumber(item.price, 0, 100_000_000)) return `Check the ${key} price`;
  }
  const promo = input.addOns.promoCode;
  if (!validOptionalNumber(promo.customerDiscountPercent, 0, 100)
    || !validOptionalNumber(promo.creatorCommissionPercent, 0, 100)) return 'Promo percentages must be between 0 and 100';
  if (!validOptionalNumber(input.addOns.popupAppearance.hoursPerEvent, 0, 24)
    || !validOptionalNumber(input.addOns.popupAppearance.eventsPerMonth, 0, 1000)
    || !validOptionalNumber(input.addOns.inStoreAppearance.hours, 0, 24)) return 'Check the appearance details';

  const audience = input.audienceDetails;
  if (!isRecord(audience) || !validText(audience.ageRange, 60) || !validText(audience.genderSplit, 120)
    || !Array.isArray(audience.topCountries) || audience.topCountries.length > 3
    || audience.topCountries.some((item) => !validText(item, 60) || !item.trim())
    || !validOptionalNumber(audience.rwandanAudiencePercent, 0, 100)
    || !validOptionalNumber(audience.monthlyReach, 0, 1_000_000_000)) {
    return 'Check the audience details';
  }

  if (input.creatorPreferences !== undefined) {
    const preferences = input.creatorPreferences;
    if (!isRecord(preferences) || !isRecord(preferences.payout) || !isRecord(preferences.notifications)
      || typeof preferences.pauseBookings !== 'boolean') {
      return 'Check your payout and notification settings';
    }
    const payout = preferences.payout;
    if (!['momo', 'bank'].includes(payout.method)
      || !validText(payout.accountName, 160)
      || !validText(payout.phoneNumber, 30)
      || !validText(payout.bankName, 120)
      || !validText(payout.accountNumber, 80)) {
      return 'Check your payout details';
    }
    const notifications = preferences.notifications;
    if (typeof notifications.quoteRequests !== 'boolean'
      || typeof notifications.campaignUpdates !== 'boolean'
      || typeof notifications.payoutUpdates !== 'boolean') {
      return 'Check your notification preferences';
    }
  }

  return null;
}

module.exports = {
  DEFAULT_PUBLIC_PAGE_SETTINGS,
  normalizePublicPageSettings,
  validatePublicPageSettings,
};
