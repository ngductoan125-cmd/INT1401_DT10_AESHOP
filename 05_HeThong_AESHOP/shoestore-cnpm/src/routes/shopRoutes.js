const express = require('express');
const controller = require('../controllers/ShopFeaturesController');
const { requireAuth, requireAdmin } = require('../middleware/authMiddleware');

const router = express.Router();

// Wishlist (US10)
router.get('/api/wishlist', requireAuth, (req, res) => controller.listWishlist(req, res));
router.post('/api/wishlist/:productId/toggle', requireAuth, (req, res) =>
  controller.toggleWishlist(req, res)
);
router.post('/api/wishlist/:productId', requireAuth, (req, res) =>
  controller.addWishlist(req, res)
);
router.delete('/api/wishlist/:productId', requireAuth, (req, res) =>
  controller.removeWishlist(req, res)
);

// Product reviews — verified purchase (US11)
router.get('/api/products/:id/reviews', (req, res) => controller.listReviews(req, res));
router.post('/api/products/:id/reviews', requireAuth, (req, res) =>
  controller.upsertReview(req, res)
);
router.delete('/api/products/:id/reviews/me', requireAuth, (req, res) =>
  controller.deleteMyReview(req, res)
);
router.delete('/api/admin/reviews/:id', requireAuth, requireAdmin, (req, res) =>
  controller.deleteReviewAdmin(req, res)
);

// Coupons (US12)
router.get('/api/coupons', (req, res) => controller.listCoupons(req, res));
router.post('/api/coupons/validate', requireAuth, (req, res) =>
  controller.validateCoupon(req, res)
);
router.get('/api/admin/coupons', requireAuth, requireAdmin, (req, res) =>
  controller.adminListCoupons(req, res)
);
router.post('/api/admin/coupons', requireAuth, requireAdmin, (req, res) =>
  controller.adminCreateCoupon(req, res)
);
router.put('/api/admin/coupons/:id', requireAuth, requireAdmin, (req, res) =>
  controller.adminUpdateCoupon(req, res)
);
router.patch('/api/admin/coupons/:id/toggle', requireAuth, requireAdmin, (req, res) =>
  controller.adminToggleCoupon(req, res)
);

module.exports = router;
