const express = require('express');
const productController = require('../controllers/ProductController');
const { requireAuth, requireAdmin } = require('../middleware/authMiddleware');

const router = express.Router();

// Public product routes (US02, US03)
router.get('/products', (req, res) => productController.list(req, res));
router.get('/products/:id', (req, res) => productController.getById(req, res));

// Admin product & variant stock management routes (US06)
router.post('/admin/products', requireAuth, requireAdmin, (req, res) =>
  productController.create(req, res)
);
router.put('/admin/products/:id', requireAuth, requireAdmin, (req, res) =>
  productController.update(req, res)
);
router.patch('/admin/products/:id/toggle', requireAuth, requireAdmin, (req, res) =>
  productController.toggleActive(req, res)
);
router.post('/admin/products/:id/variants', requireAuth, requireAdmin, (req, res) =>
  productController.upsertVariant(req, res)
);
router.put('/admin/variants/:variantId/stock', requireAuth, requireAdmin, (req, res) =>
  productController.updateVariantStock(req, res)
);

module.exports = router;
