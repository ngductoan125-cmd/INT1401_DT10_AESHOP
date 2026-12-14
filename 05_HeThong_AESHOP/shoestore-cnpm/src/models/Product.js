class Product {
  constructor({
    id,
    name,
    brand,
    price,
    discount = 0,
    final_price,
    finalPrice,
    image = '',
    description = '',
    rating = 0,
    reviews = 0,
    is_active,
    isActive,
    created_at,
    createdAt,
    variants = undefined,
    sizes = undefined,
    colors = undefined,
    totalStock = undefined,
  }) {
    this.id = id;
    this.name = name;
    this.brand = brand;
    this.price = Number(price);
    this.discount = Number(discount || 0);
    const computedFinal =
      finalPrice !== undefined
        ? Number(finalPrice)
        : final_price !== undefined
          ? Number(final_price)
          : Math.round(this.price * (1 - this.discount / 100));
    this.finalPrice = computedFinal;
    this.image = image;
    this.description = description || '';
    this.rating = Number(rating !== undefined ? rating : 0);
    this.reviews = Number(reviews !== undefined ? reviews : 0);
    this.isActive =
      isActive !== undefined
        ? Boolean(isActive)
        : is_active !== undefined
          ? Boolean(is_active)
          : true;
    this.createdAt = createdAt || created_at || null;

    if (variants !== undefined) this.variants = variants;
    if (sizes !== undefined) this.sizes = sizes;
    if (colors !== undefined) this.colors = colors;
    if (totalStock !== undefined) this.totalStock = totalStock;
  }

  toJSON() {
    const data = {
      id: this.id,
      name: this.name,
      brand: this.brand,
      price: this.price,
      discount: this.discount,
      finalPrice: this.finalPrice,
      image: this.image,
      description: this.description,
      rating: this.rating,
      reviews: this.reviews,
      isActive: this.isActive,
      createdAt: this.createdAt,
    };

    if (this.sizes !== undefined) data.sizes = this.sizes;
    if (this.colors !== undefined) data.colors = this.colors;
    if (this.totalStock !== undefined) data.totalStock = this.totalStock;
    if (this.variants !== undefined) {
      data.variants = this.variants.map((v) =>
        typeof v.toJSON === 'function' ? v.toJSON() : v
      );
    }

    return data;
  }
}

module.exports = Product;
