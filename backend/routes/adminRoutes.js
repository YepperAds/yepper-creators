// routes/adminRoutes.js
const express = require('express');
const router  = express.Router();
const adminAuth      = require('../middleware/adminAuth');
const authMiddleware = require('../middleware/authmiddleware');
const ctrl = require('../controllers/adminController');
const pricing = require('../controllers/pricingController');
const creatorPricing = require('../creators/controllers/creatorPricingController');
const hotDeals = require('../controllers/hotDealsController');
const prospects = require('../controllers/prospectController');
const videoStudio = require('../creators/controllers/videoStudioController');
const youtubeChannelRequest = require('../creators/controllers/youtubeChannelRequestController');
const tiktokSponsorship = require('../creators/controllers/tiktokSponsorshipController');
const { adminLoginLimiter } = require('../middleware/rateLimiters');
const { imageUpload } = require('../creators/controllers/adSpaceController');

// ── Public: credential verification — this is the login endpoint ─────────────
// Accepts { ref, token } in body and validates against ADMIN_NAME / ADMIN_SECRET
router.post('/init', adminLoginLimiter, (req, res) => {
  const { ref, token } = req.body || {};

  const validRef   = process.env.ADMIN_NAME;
  const validToken = process.env.ADMIN_SECRET;

  if (
    !ref || !token || !validRef || !validToken ||
    ref !== validRef || token !== validToken
  ) {
    // Intentionally generic — reveals nothing about which field failed
    return res.status(403).json({ success: false, code: 'ERR_NODE_AUTH' });
  }

  res.json({ success: true });
});

// ── Protected admin routes (require x-node-ref + x-node-key headers) ─────────
router.get('/users',                           adminAuth, ctrl.getUsers);
router.get('/users/mock-link-targets',         adminAuth, ctrl.getMockLinkTargets);
router.post('/users/mocks',                    adminAuth, ctrl.createMockCreator);
router.post('/mock-accounts/:creatorId/link',  adminAuth, ctrl.linkMockAccountToUser);
router.get('/youtubers',                       adminAuth, ctrl.getYoutubers);
router.post('/youtubers/mocks',                adminAuth, ctrl.createMockYoutuber);
router.delete('/youtubers/mocks/:creatorId',   adminAuth, ctrl.deleteMockYoutuber);
router.put('/youtubers/mocks/:creatorId/price', adminAuth, ctrl.updateMockYoutuberPrice);
router.put('/mock-accounts/:creatorId/payment-mode', adminAuth, ctrl.setMockAccountPaymentMode);
router.get('/tiktoks',                         adminAuth, ctrl.getTiktokers);
router.post('/tiktoks/manual',                  adminAuth, ctrl.createManualTiktoker);
router.delete('/tiktoks/manual/:creatorId',     adminAuth, ctrl.deleteManualTiktoker);
router.put('/tiktoks/manual/:creatorId/package-prices', adminAuth, ctrl.updateManualTiktokerPrices);
router.get('/instagrams',                       adminAuth, ctrl.getInstagramers);
router.post('/instagrams/manual',               adminAuth, ctrl.createManualInstagramer);
router.get('/users/:userId/profile',            adminAuth, ctrl.getUserCreatorProfile);
router.put('/users/:userId/profile',            adminAuth, ctrl.saveUserCreatorProfile);
router.get('/users/:userId',                   adminAuth, ctrl.getUserDetail);
router.delete('/users/:userId',                adminAuth, ctrl.deleteUserAccount);
router.get('/grants',                          adminAuth, ctrl.getGrants);
router.get('/stats',                           adminAuth, ctrl.getStats);
router.post('/reset-database',                 adminAuth, ctrl.resetDatabase);
router.post('/grants',                         adminAuth, ctrl.createGrant);
router.delete('/grants/:grantId',              adminAuth, ctrl.revokeGrant);
router.post('/grants/:grantId/resend-email',   adminAuth, ctrl.resendGrantEmail);

// ── Public token-validation endpoints (no admin auth — anyone with the token) ─
router.get('/grant-check',  ctrl.checkGrantToken);
router.post('/grant-apply', ctrl.applyGrant);

// ── User content (websites, ad spaces, ads) ───────────────────────────────────
router.get('/users/:userId/content',                      adminAuth, ctrl.getUserContent);
router.delete('/users/:userId/youtube-claims/:claimId',    adminAuth, ctrl.clearYoutubeClaim);
router.get('/users/:userId/websites/:websiteId/advertiser-check', adminAuth, ctrl.checkWebsiteAdvertisers);
router.get('/users/:userId/ad-spaces/:spaceId/advertiser-check',  adminAuth, ctrl.checkAdSpaceAdvertisers);
router.delete('/users/:userId/websites/:websiteId',       adminAuth, ctrl.deleteWebsite);
router.delete('/users/:userId/ad-spaces/:spaceId',        adminAuth, ctrl.deleteAdSpace);
router.delete('/users/:userId/ads/:adId',                 adminAuth, ctrl.deleteAd);
router.put('/users/:userId/websites/:websiteId/tier',     adminAuth, ctrl.setWebsiteTier);
router.put('/users/:userId/ad-spaces/:spaceId/tier',      adminAuth, ctrl.setAdSpaceTier);

// ── User-facing endpoint (requires user JWT) ──────────────────────────────────
router.get('/user-grant-status', authMiddleware, ctrl.getUserGrantStatus);

router.get('/pricing',            adminAuth, pricing.getPricing);
router.put('/pricing',            adminAuth, pricing.updatePricing);
router.put('/pricing/margin',     adminAuth, pricing.updateMargin);
router.post('/pricing/apply',     adminAuth, pricing.applyPricingToExisting);
router.get('/creator-pricing', adminAuth, creatorPricing.getAdminPricing);
router.put('/creator-pricing', adminAuth, creatorPricing.updatePricing);

router.get('/hot-deals',                       adminAuth, hotDeals.adminListDeals);
router.post('/hot-deals',                      adminAuth, imageUpload.single('flyer'), hotDeals.adminCreateDeal);
router.get('/hot-deals/youtube-price-preview', adminAuth, hotDeals.adminYoutubePricePreview);
router.get('/hot-deals/tiktok-price-preview',  adminAuth, hotDeals.adminTikTokPricePreview);
router.get('/hot-deals/:id',                   adminAuth, hotDeals.adminGetDeal);
router.put('/hot-deals/:id',                   adminAuth, imageUpload.single('flyer'), hotDeals.adminUpdateDeal);
router.delete('/hot-deals/:id',                adminAuth, hotDeals.adminDeleteDeal);
router.post('/hot-deals/:id/send-email',       adminAuth, hotDeals.adminSendDealEmail);

router.get('/prospect-websites/meta',   adminAuth, prospects.getMeta);
router.get('/prospect-websites',        adminAuth, prospects.listProspectWebsites);
router.post('/prospect-websites',       adminAuth, prospects.createProspectWebsite);
router.delete('/prospect-websites/:id', adminAuth, prospects.deleteProspectWebsite);
router.get('/prospect-interests',       adminAuth, prospects.listProspectInterests);
router.post('/prospect-websites/:id/send-invite', adminAuth, prospects.sendProspectInvite);
router.get('/youtube-channel-requests', adminAuth, youtubeChannelRequest.listInterests);
router.put('/prospect-websites/:id/payment-mode', adminAuth, prospects.setProspectPaymentMode);
router.get('/tiktok-requests', adminAuth, tiktokSponsorship.listAdminRequests);

router.get('/video-processing/queue', adminAuth, videoStudio.getReviewQueue);
router.post('/video-processing/jobs/:id/approve', adminAuth, videoStudio.approveJob);
router.post('/video-processing/jobs/:id/reject', adminAuth, videoStudio.rejectJob);
router.get('/video-processing/creators', adminAuth, videoStudio.getCreators);
router.put('/video-processing/creators/:creatorId/verification', adminAuth, videoStudio.setCreatorVerification);
router.post('/video-processing/creators/:creatorId/subscription', adminAuth, videoStudio.setSubscription);
router.get('/video-processing/kill-switch', adminAuth, videoStudio.getKillSwitch);
router.put('/video-processing/kill-switch', adminAuth, videoStudio.setKillSwitch);
router.get('/video-processing/summary', adminAuth, videoStudio.getSummary);
router.get('/video-processing/plans', adminAuth, videoStudio.getPlans);
router.put('/video-processing/plans/:code', adminAuth, videoStudio.updatePlan);
router.post('/video-processing/decision-link', videoStudio.decideFromEmail);

module.exports = router;
