const CartRepository = require('../repositories/CartRepository');

class CartController {
  constructor({ cartRepository } = {}) {
    this.cartRepository = cartRepository || new CartRepository();
    this.getCart = this.getCart.bind(this);
    this.addItem = this.addItem.bind(this);
    this.updateItem = this.updateItem.bind(this);
    this.removeItem = this.removeItem.bind(this);
    this.clearCart = this.clearCart.bind(this);
  }

  _formatCartResponse(cart, extra = {}) {
    return {
      ...extra,
      cart,
      items: cart.items,
      subtotal: cart.subtotal,
      totalQuantity: cart.totalQuantity,
    };
  }

  async getCart(req, res) {
    try {
      const userId = req.session.user.id;
      const cart = await this.cartRepository.getCartWithItems(userId);
      return res.json(this._formatCartResponse(cart));
    } catch (err) {
      if (!err.statusCode || err.statusCode >= 500) console.error(err);
      return res.status(err.statusCode || 500).json({
        message: err.statusCode && err.statusCode < 500 ? err.message : 'Lỗi máy chủ, vui lòng thử lại sau',
      });
    }
  }

  async addItem(req, res) {
    try {
      const userId = req.session.user.id;
      const body = req.body || {};
      const variantId = Number(body.variantId ?? body.variant_id);
      const quantity = Number(body.quantity ?? 1);

      if (!Number.isInteger(variantId) || variantId <= 0 || !Number.isInteger(quantity) || quantity <= 0) {
        return res.status(400).json({ message: 'Dữ liệu sản phẩm hoặc số lượng không hợp lệ' });
      }

      const variant = await this.cartRepository.findVariantById(variantId);
      if (!variant || !variant.is_active) {
        return res.status(404).json({ message: 'Không tìm thấy sản phẩm' });
      }

      const cart = await this.cartRepository.getCartWithItems(userId);
      const existingItem = cart.items.find((item) => item.variantId === variantId);
      const nextQuantity = (existingItem ? existingItem.quantity : 0) + quantity;

      if (nextQuantity > variant.stock) {
        return res.status(400).json({ message: 'Không đủ hàng' });
      }

      await this.cartRepository.addOrIncrementItem(cart.id, variantId, quantity);
      const updatedCart = await this.cartRepository.getCartWithItems(userId);
      return res
        .status(201)
        .json(this._formatCartResponse(updatedCart, { message: 'Đã thêm vào giỏ hàng' }));
    } catch (err) {
      if (!err.statusCode || err.statusCode >= 500) console.error(err);
      return res.status(err.statusCode || 500).json({
        message: err.statusCode && err.statusCode < 500 ? err.message : 'Lỗi máy chủ, vui lòng thử lại sau',
      });
    }
  }

  async updateItem(req, res) {
    try {
      const userId = req.session.user.id;
      const itemId = Number(req.params.itemId);
      const quantity = Number((req.body || {}).quantity);

      if (!Number.isInteger(itemId) || itemId <= 0 || !Number.isInteger(quantity) || quantity <= 0) {
        return res.status(400).json({ message: 'Số lượng không hợp lệ' });
      }

      const item = await this.cartRepository.findCartItemById(itemId);
      if (!item || item.user_id !== userId) {
        return res.status(404).json({ message: 'Không tìm thấy sản phẩm trong giỏ hàng' });
      }

      if (quantity > item.stock) {
        return res.status(400).json({ message: 'Không đủ hàng' });
      }

      await this.cartRepository.updateItemQuantity(itemId, quantity);
      const updatedCart = await this.cartRepository.getCartWithItems(userId);
      return res.json(this._formatCartResponse(updatedCart, { message: 'Đã cập nhật giỏ hàng' }));
    } catch (err) {
      if (!err.statusCode || err.statusCode >= 500) console.error(err);
      return res.status(err.statusCode || 500).json({
        message: err.statusCode && err.statusCode < 500 ? err.message : 'Lỗi máy chủ, vui lòng thử lại sau',
      });
    }
  }

  async removeItem(req, res) {
    try {
      const userId = req.session.user.id;
      const itemId = Number(req.params.itemId);

      if (!Number.isInteger(itemId) || itemId <= 0) {
        return res.status(400).json({ message: 'Mã sản phẩm không hợp lệ' });
      }

      const item = await this.cartRepository.findCartItemById(itemId);
      if (!item || item.user_id !== userId) {
        return res.status(404).json({ message: 'Không tìm thấy sản phẩm trong giỏ hàng' });
      }

      await this.cartRepository.removeItem(itemId);
      const updatedCart = await this.cartRepository.getCartWithItems(userId);
      return res.json(
        this._formatCartResponse(updatedCart, { message: 'Đã xóa sản phẩm khỏi giỏ hàng' })
      );
    } catch (err) {
      if (!err.statusCode || err.statusCode >= 500) console.error(err);
      return res.status(err.statusCode || 500).json({
        message: err.statusCode && err.statusCode < 500 ? err.message : 'Lỗi máy chủ, vui lòng thử lại sau',
      });
    }
  }

  async clearCart(req, res) {
    try {
      const userId = req.session.user.id;
      const cart = await this.cartRepository.findOrCreateCartByUserId(userId);
      await this.cartRepository.clearCart(cart.id);
      const updatedCart = await this.cartRepository.getCartWithItems(userId);
      return res.json(
        this._formatCartResponse(updatedCart, { message: 'Đã xóa toàn bộ giỏ hàng' })
      );
    } catch (err) {
      if (!err.statusCode || err.statusCode >= 500) console.error(err);
      return res.status(err.statusCode || 500).json({
        message: err.statusCode && err.statusCode < 500 ? err.message : 'Lỗi máy chủ, vui lòng thử lại sau',
      });
    }
  }
}

module.exports = CartController;
