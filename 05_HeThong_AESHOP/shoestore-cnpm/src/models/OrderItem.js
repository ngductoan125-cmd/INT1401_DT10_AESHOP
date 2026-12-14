class OrderItem {
  /**
   * @param {Object} data
   */
  constructor(data = {}) {
    this.id = data.id ?? null;
    this.orderId = data.orderId ?? data.order_id ?? null;
    this.productId = data.productId ?? data.product_id ?? null;
    this.variantId = data.variantId ?? data.variant_id ?? null;
    this.productName = data.productName ?? data.product_name ?? '';
    this.size = data.size !== undefined ? Number(data.size) : null;
    this.color = data.color ?? '';
    this.unitPrice = Number(data.unitPrice ?? data.unit_price ?? 0);
    this.quantity = Number(data.quantity ?? 0);
  }

  get lineTotal() {
    return this.unitPrice * this.quantity;
  }
}

module.exports = OrderItem;
