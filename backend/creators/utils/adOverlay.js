'use strict';

// Creators edit the advertiser's creative into their video themselves before
// uploading. This catalog defines the single supported YouTube format.

// The supported YouTube placement format. Sizes are expressed as ratios of
// the video's own width/height so they scale to any resolution.
const AD_FORMATS = {
  squeezeback: {
    label: 'Squeezeback',
    description: 'A branded banner across the left edge and bottom of the video.',
    sizes: {
      small:  { vRatio: 0.06, hRatio: 0.10 },
      medium: { vRatio: 0.08, hRatio: 0.14 },
      large:  { vRatio: 0.11, hRatio: 0.18 },
    },
  },
};
const AD_TYPES = Object.keys(AD_FORMATS);
const AD_SIZES = ['small', 'medium', 'large'];

function memLog(label) {
  const mb = (process.memoryUsage().rss / 1024 / 1024).toFixed(1);
  console.log(`[memlog] ${label}: RSS=${mb}MB`);
}

module.exports = { AD_FORMATS, AD_TYPES, AD_SIZES, memLog };
