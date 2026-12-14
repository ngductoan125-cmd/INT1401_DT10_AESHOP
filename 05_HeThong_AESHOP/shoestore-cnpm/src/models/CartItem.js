class CartItem {
  /**
   * @param {Object} data
   */
  constructor(data = {}) {
    this.id = data.id ?? null;
    this.cartId = data.cartId ?? data.cart_id ?? null;
    this.variantId = data.variantId ?? data.variant_id ?? null;
    this.quantity = Number(data.quantity ?? 0);
    this.productId = data.productId ?? data.product_id ?? null;
    this.productName = data.productName ?? data.product_name ?? '';
    this.brand = data.brand ?? '';
    this.size = data.size !== undefined ? Number(data.size) : null;
    this.color = data.color ?? '';
    this.unitPrice = Number(
      data.unitPrice ?? data.unit_price ?? data.finalPrice ?? data.final_price ?? data.price ?? 0
    );
    this.stock = data.stock !== undefined ? Number(data.stock) : null;
    this.image = data.image ?? '';
    this.isActive = data.isActive !== undefined ? Boolean(data.isActive) : data.is_active !== undefined ? Boolean(data.is_active) : true;
  }

  get lineTotal() {
    return this.unitPrice * this.quantity;
  }
}

module.exports = CartItem;
