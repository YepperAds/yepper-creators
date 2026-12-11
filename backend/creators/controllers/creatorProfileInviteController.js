'use strict';

const { getSessionUserId } = require('./adSpaceController');
const { claimInvite } = require('../utils/creatorProfileInvites');

exports.claim = async (req, res) => {
  const creatorId = getSessionUserId(req);
  if (!creatorId) return res.status(401).json({ success: false, message: 'Log in to claim this profile' });
  try {
    const result = await claimInvite({ token: String(req.body?.invite || req.body?.token || ''), creatorId });
    if (result.status !== 200) return res.status(result.status).json({ success: false, message: result.message });
    return res.json({ success: true, data: { creatorId: result.creatorId } });
  } catch (error) {
    console.error('[creatorInvite] claim error:', error);
    return res.status(500).json({ success: false, message: 'Could not claim this profile invite' });
  }
};
