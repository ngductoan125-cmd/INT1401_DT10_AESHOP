class ProductVariant {
  constructor({ id, product_id, productId, size, color, stock = 0 }) {
    this.id = id;
    this.productId = productId || product_id;
    this.size = Number(size);
    this.color = color;
    this.stock = Number(stock);
  }

  toJSON() {
    return {
      id: this.id,
      productId: this.productId,
      size: this.size,
      color: this.color,
      stock: this.stock,
    };
  }
}

module.exports = ProductVariant;
