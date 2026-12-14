const express = require('express');
const CartController = require('../controllers/CartController');

const router = express.Router();
const cartController = new CartController();

function requireAuth(req, res, next) {
  if (!(req.session && req.session.user)) {
    return res.status(401).json({ message: 'Vui lòng đăng nhập' });
  }
  return next();
}

router.get('/api/cart', requireAuth, cartController.getCart);
router.post('/api/cart/items', requireAuth, cartController.addItem);
router.put('/api/cart/items/:itemId', requireAuth, cartController.updateItem);
router.delete('/api/cart/items/:itemId', requireAuth, cartController.removeItem);
router.delete('/api/cart', requireAuth, cartController.clearCart);

module.exports = router;
