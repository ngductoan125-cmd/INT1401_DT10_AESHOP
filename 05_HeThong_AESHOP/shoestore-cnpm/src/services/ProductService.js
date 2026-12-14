const crypto = require('crypto');
const productRepository = require('../repositories/ProductRepository');

function createError(message, statusCode) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function validateImage(image) {
  // Only local assets or https URLs; blocks javascript:/data: image values.
  if (!/^\/(?!\/)[\w./-]+$/.test(image) && !/^https:\/\/[^\s]+$/.test(image)) {
    throw createError('image must be a local path or an https URL', 400);
  }
  if (image.length > 500) throw createError('image URL is too long', 400);
  return image;
}

function validatePriceFields(price, discount, finalPrice) {
  if (!Number.isInteger(price) || price <= 0 || price > 1000000000) {
    throw createError('price must be a positive integer (VND)', 400);
  }
  if (!Number.isInteger(discount) || discount < 0 || discount > 100) {
    throw createError('discount must be an integer between 0 and 100', 400);
  }
  if (finalPrice !== undefined) {
    const numericFinal = Number(finalPrice);
    if (!Number.isInteger(numericFinal) || numericFinal < 0 || numericFinal > price) {
      throw createError('finalPrice must be an integer between 0 and price', 400);
    }
  }
}

class ProductService {
  async listProducts(filters = {}, currentUser = null) {
    const isAdmin = Boolean(currentUser && currentUser.role === 'admin');
    const includeInactive =
      isAdmin && (filters.includeInactive === true || filters.includeInactive === 'true');

    if (filters.minPrice !== undefined && filters.minPrice !== '') {
      const min = Number(filters.minPrice);
      if (Number.isNaN(min) || min < 0) {
        throw createError('minPrice must be a non-negative number', 400);
      }
    }

    if (filters.maxPrice !== undefined && filters.maxPrice !== '') {
      const max = Number(filters.maxPrice);
      if (Number.isNaN(max) || max < 0) {
        throw createError('maxPrice must be a non-negative number', 400);
      }
    }

    if (filters.minPrice !== undefined && filters.minPrice !== '' &&
        filters.maxPrice !== undefined && filters.maxPrice !== '' &&
        Number(filters.minPrice) > Number(filters.maxPrice)) {
      throw createError('minPrice must not exceed maxPrice', 400);
    }
    if (filters.sort !== undefined && filters.sort !== '' &&
        !['price-asc', 'price-desc', 'newest'].includes(filters.sort)) {
      throw createError('sort must be price-asc, price-desc, or newest', 400);
    }

    if (filters.size !== undefined && filters.size !== '') {
      const sz = Number(filters.size);
      if (!Number.isInteger(sz) || sz <= 0) {
        throw createError('size must be a positive integer', 400);
      }
    }

    if ((filters.q && String(filters.q).length > 100) || (filters.brand && String(filters.brand).length > 50)) {
      throw createError('search keyword is too long', 400);
    }
    const products = await productRepository.findAll({
      brand: filters.brand,
      size: filters.size,
      minPrice: filters.minPrice,
      maxPrice: filters.maxPrice,
      q: filters.q || filters.search,
      sort: filters.sort,
      includeInactive,
    });

    return products.map((p) => p.toJSON());
  }

  async getProductById(id, currentUser = null) {
    const product = await productRepository.findById(id);
    if (!product) {
      throw createError('Product not found', 404);
    }

    const isAdmin = Boolean(currentUser && currentUser.role === 'admin');
    if (!product.isActive && !isAdmin) {
      throw createError('Product not found', 404);
    }

    return product.toJSON();
  }

  validateVariantInput({ size, color, stock }) {
    const numericSize = Number(size);
    if (!Number.isInteger(numericSize) || numericSize < 30 || numericSize > 50) {
      throw createError('Variant size must be an integer between 30 and 50', 400);
    }
    const cleanColor = typeof color === 'string' ? color.trim() : '';
    if (!cleanColor || cleanColor.length > 50) {
      throw createError('Variant color is required (max 50 characters)', 400);
    }
    const numericStock = stock !== undefined ? Number(stock) : 0;
    if (!Number.isInteger(numericStock) || numericStock < 0 || numericStock > 100000) {
      throw createError('Variant stock must be an integer between 0 and 100000', 400);
    }
    return { size: numericSize, color: cleanColor, stock: numericStock };
  }

  async createProduct(payload) {
    const { id, name, brand, price, discount = 0, finalPrice, image, description, isActive, variants } =
      payload || {};

    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanBrand = typeof brand === 'string' ? brand.trim() : '';
    const numericPrice = Number(price);
    const numericDiscount = Number(discount || 0);

    if (!cleanName || cleanName.length > 200 || !cleanBrand || cleanBrand.length > 50 || price === undefined) {
      throw createError('name (max 200), brand (max 50), and a positive price are required', 400);
    }
    validatePriceFields(numericPrice, numericDiscount, finalPrice);
    if (typeof description === 'string' && description.length > 2000) {
      throw createError('description is too long (max 2000 characters)', 400);
    }
    if (id !== undefined && id !== '' && (typeof id !== 'string' || !/^[\w-]{1,64}$/.test(id.trim()))) {
      throw createError('product id must be 1-64 letters, digits, _ or -', 400);
    }

    const validatedVariants = [];
    if (variants !== undefined) {
      if (!Array.isArray(variants)) {
        throw createError('variants must be an array', 400);
      }
      for (const v of variants) {
        validatedVariants.push(this.validateVariantInput(v));
      }
    }

    const productId =
      typeof id === 'string' && id.trim()
        ? id.trim()
        : `prod_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

    const existing = await productRepository.findById(productId);
    if (existing) {
      throw createError('Product ID already exists', 409);
    }

    const created = await productRepository.createProduct(
      {
        id: productId,
        name: cleanName,
        brand: cleanBrand,
        price: numericPrice,
        discount: numericDiscount,
        finalPrice,
        image: validateImage(typeof image === 'string' && image.trim() ? image.trim() : '/assets/img/hero-sneaker.jpg'),
        description: typeof description === 'string' ? description.trim() : '',
        isActive: isActive !== undefined ? Boolean(isActive) : true,
      },
      validatedVariants
    );

    return created.toJSON();
  }

  async updateProduct(id, payload = {}) {
    const existing = await productRepository.findById(id);
    if (!existing) {
      throw createError('Product not found', 404);
    }

    const updates = {};
    if (payload.name !== undefined) {
      const cleanName = typeof payload.name === 'string' ? payload.name.trim() : '';
      if (!cleanName || cleanName.length > 200) throw createError('name cannot be empty (max 200 characters)', 400);
      updates.name = cleanName;
    }
    if (payload.brand !== undefined) {
      const cleanBrand = typeof payload.brand === 'string' ? payload.brand.trim() : '';
      if (!cleanBrand || cleanBrand.length > 50) throw createError('brand cannot be empty (max 50 characters)', 400);
      updates.brand = cleanBrand;
    }
    const nextPrice = payload.price !== undefined ? Number(payload.price) : existing.price;
    const nextDiscount = payload.discount !== undefined ? Number(payload.discount) : existing.discount;
    if (payload.price !== undefined || payload.discount !== undefined || payload.finalPrice !== undefined) {
      validatePriceFields(nextPrice, nextDiscount, payload.finalPrice);
    }
    if (payload.price !== undefined) updates.price = nextPrice;
    if (payload.discount !== undefined) updates.discount = nextDiscount;
    if (payload.finalPrice !== undefined) updates.finalPrice = Number(payload.finalPrice);
    if (payload.image !== undefined) {
      if (typeof payload.image !== 'string' || !payload.image.trim()) {
        throw createError('image must be a non-empty string', 400);
      }
      updates.image = validateImage(payload.image.trim());
    }
    if (payload.description !== undefined) {
      if (typeof payload.description !== 'string' || payload.description.length > 2000) {
        throw createError('description must be a string (max 2000 characters)', 400);
      }
      updates.description = payload.description.trim();
    }
    if (payload.isActive !== undefined) updates.isActive = Boolean(payload.isActive);

    const updated = await productRepository.updateProduct(id, updates);
    return updated.toJSON();
  }

  async toggleProductActive(id) {
    const updated = await productRepository.toggleActive(id);
    if (!updated) {
      throw createError('Product not found', 404);
    }
    return updated.toJSON();
  }

  async upsertVariant(productId, variantData) {
    const product = await productRepository.findById(productId);
    if (!product) {
      throw createError('Product not found', 404);
    }

    const validated = this.validateVariantInput(variantData || {});
    const variant = await productRepository.upsertVariant(productId, validated);
    return variant.toJSON();
  }

  async updateVariantStock(variantId, stock) {
    const numericId = Number(variantId);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      throw createError('Invalid variantId', 400);
    }

    const numericStock = Number(stock);
    if (stock === undefined || stock === null || stock === '' || !Number.isInteger(numericStock) || numericStock < 0) {
      throw createError('stock must be a non-negative integer', 400);
    }

    const updated = await productRepository.updateVariantStock(numericId, numericStock);
    if (!updated) {
      throw createError('Variant not found', 404);
    }

    return updated.toJSON();
  }
}

module.exports = new ProductService();
