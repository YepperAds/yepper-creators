'use strict';

function calculateCustomQuoteTotals({ creatorAmount, transportIncluded, transportAmount, creatorShare }) {
  if (!Number.isFinite(creatorAmount) || creatorAmount <= 0
    || !Number.isFinite(transportAmount) || transportAmount < 0
    || !Number.isFinite(creatorShare) || creatorShare <= 0 || creatorShare > 1) {
    throw new TypeError('Custom quote pricing inputs are invalid');
  }
  const separateTransport = transportIncluded ? 0 : transportAmount;
  const creatorTotalReceive = creatorAmount + separateTransport;
  const advertiserTotal = Math.ceil(creatorTotalReceive / creatorShare);
  return {
    creatorTotalReceive,
    transportAmount: separateTransport,
    advertiserTotal,
    yepperEarnings: advertiserTotal - creatorTotalReceive,
  };
}

module.exports = { calculateCustomQuoteTotals };
