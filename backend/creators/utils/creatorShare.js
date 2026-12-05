'use strict';

function resolveCreatorShare({ creatorId, sourceCreatorId, creatorShare, ownLinkCreatorShare }) {
  const normalShare = Number(creatorShare);
  const ownShare = Number(ownLinkCreatorShare);
  if (!Number.isFinite(normalShare) || normalShare < 0 || normalShare > 1) {
    throw new TypeError('Invalid normal creator share');
  }
  if (!Number.isFinite(ownShare) || ownShare < 0 || ownShare > 1) {
    throw new TypeError('Invalid own-link creator share');
  }
  if (creatorId != null && sourceCreatorId != null
    && String(creatorId) === String(sourceCreatorId)) return ownShare;
  return normalShare;
}

module.exports = { resolveCreatorShare };
