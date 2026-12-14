const CartItem = require('./CartItem');

class Cart {
  /**
   * @param {Object} data
   */
  constructor(data = {}) {
    this.id = data.id ?? null;
    this.userId = data.userId ?? data.user_id ?? null;
    this.createdAt = data.createdAt ?? data.created_at ?? null;
    this.updatedAt = data.updatedAt ?? data.updated_at ?? null;
    this.items = Array.isArray(data.items)
      ? data.items.map((item) => (item instanceof CartItem ? item : new CartItem(item)))
      : [];
  }

  get subtotal() {
    return this.items.reduce((sum, item) => sum + item.lineTotal, 0);
  }

  get totalQuantity() {
    return this.items.reduce((sum, item) => sum + item.quantity, 0);
  }
}

module.exports = Cart;
