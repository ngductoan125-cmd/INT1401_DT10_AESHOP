const { getDb } = require('../config/db');
const Product = require('../models/Product');
const ProductVariant = require('../models/ProductVariant');

class ProductRepository {
  async findAll({ brand, size, minPrice, maxPrice, q, sort, includeInactive = false } = {}) {
    const db = await getDb();
    const conditions = [];
    const params = [];

    if (!includeInactive) {
      conditions.push('p.is_active = 1');
    }

    if (brand) {
      conditions.push('LOWER(p.brand) = LOWER(?)');
      params.push(String(brand).trim());
    }

    if (minPrice !== undefined && minPrice !== null && minPrice !== '') {
      conditions.push('p.final_price >= ?');
      params.push(Number(minPrice));
    }

    if (maxPrice !== undefined && maxPrice !== null && maxPrice !== '') {
      conditions.push('p.final_price <= ?');
      params.push(Number(maxPrice));
    }

    if (q) {
      conditions.push(
        "(LOWER(p.name) LIKE LOWER(?) ESCAPE '\\' OR LOWER(p.brand) LIKE LOWER(?) ESCAPE '\\')"
      );
      const escaped = String(q).trim().replace(/[\\%_]/g, '\\$&');
      const pattern = `%${escaped}%`;
      params.push(pattern, pattern);
    }

    if (size !== undefined && size !== null && size !== '') {
      conditions.push(
        'EXISTS (SELECT 1 FROM product_variants pv WHERE pv.product_id = p.id AND pv.size = ? AND pv.stock > 0)'
      );
      params.push(Number(size));
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const orderBy = {
      'price-asc': 'p.final_price ASC, p.id ASC',
      'price-desc': 'p.final_price DESC, p.id ASC',
      newest: 'p.created_at DESC, p.id ASC',
    }[sort] || 'p.created_at DESC, p.id ASC';
    const rows = await db.all(
      `SELECT p.id, p.name, p.brand, p.price, p.discount, p.final_price, p.image, p.description,
              COALESCE((SELECT ROUND(AVG(r.rating), 1) FROM product_reviews r WHERE r.product_id = p.id), 0) AS rating,
              (SELECT COUNT(*) FROM product_reviews r WHERE r.product_id = p.id) AS reviews,
              p.is_active, p.created_at
       FROM products p
       ${whereClause}
       ORDER BY ${orderBy}`,
      params
    );

    if (rows.length === 0) {
      return [];
    }

    const productIds = rows.map((r) => r.id);
    const placeholders = productIds.map(() => '?').join(', ');
    const variantRows = await db.all(
      `SELECT id, product_id, size, color, stock
       FROM product_variants
       WHERE product_id IN (${placeholders})
       ORDER BY size ASC, color ASC`,
      productIds
    );

    const variantsByProduct = new Map();
    for (const vr of variantRows) {
      if (!variantsByProduct.has(vr.product_id)) {
        variantsByProduct.set(vr.product_id, []);
      }
      variantsByProduct.get(vr.product_id).push(new ProductVariant(vr));
    }

    return rows.map((row) => {
      const variants = variantsByProduct.get(row.id) || [];
      const sizes = [...new Set(variants.map((v) => v.size))].sort((a, b) => a - b);
      const colors = [...new Set(variants.map((v) => v.color))].sort();
      const totalStock = variants.reduce((sum, v) => sum + v.stock, 0);
      return new Product({
        ...row,
        sizes,
        colors,
        totalStock,
      });
    });
  }

  async findById(id) {
    const db = await getDb();
    const row = await db.get(
      `SELECT id, name, brand, price, discount, final_price, image, description,
              COALESCE((SELECT ROUND(AVG(r.rating), 1) FROM product_reviews r WHERE r.product_id = products.id), 0) AS rating,
              (SELECT COUNT(*) FROM product_reviews r WHERE r.product_id = products.id) AS reviews,
              is_active, created_at
       FROM products
       WHERE id = ?`,
      [id]
    );
    if (!row) {
      return null;
    }

    const variantRows = await db.all(
      `SELECT id, product_id, size, color, stock
       FROM product_variants
       WHERE product_id = ?
       ORDER BY size ASC, color ASC`,
      [id]
    );

    const variants = variantRows.map((vr) => new ProductVariant(vr));
    const sizes = [...new Set(variants.map((v) => v.size))].sort((a, b) => a - b);
    const colors = [...new Set(variants.map((v) => v.color))].sort();
    const totalStock = variants.reduce((sum, v) => sum + v.stock, 0);

    return new Product({
      ...row,
      variants,
      sizes,
      colors,
      totalStock,
    });
  }

  async createProduct(productData, variants = []) {
    const db = await getDb();
    const {
      id,
      name,
      brand,
      price,
      discount = 0,
      finalPrice,
      image = '/assets/img/hero-sneaker.jpg',
      description = '',
      isActive = true,
    } = productData;

    const computedFinalPrice =
      finalPrice !== undefined
        ? Number(finalPrice)
        : Math.round(Number(price) * (1 - Number(discount || 0) / 100));

    await db.withTransaction(async (tx) => {
      await tx.run(
        `INSERT INTO products (id, name, brand, price, discount, final_price, image, description, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          name,
          brand,
          Number(price),
          Number(discount || 0),
          computedFinalPrice,
          image,
          description,
          isActive ? 1 : 0,
        ]
      );

      for (const v of variants) {
        await tx.run(
          `INSERT INTO product_variants (product_id, size, color, stock)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(product_id, size, color) DO UPDATE SET stock = excluded.stock`,
          [id, Number(v.size), String(v.color).trim(), Number(v.stock || 0)]
        );
      }
    });

    return this.findById(id);
  }

  async updateProduct(id, fields) {
    const db = await getDb();
    const existing = await db.get(
      'SELECT id, name, brand, price, discount, final_price, image, description, is_active FROM products WHERE id = ?',
      [id]
    );
    if (!existing) {
      return null;
    }

    const nextName = fields.name !== undefined ? fields.name : existing.name;
    const nextBrand = fields.brand !== undefined ? fields.brand : existing.brand;
    const nextPrice = fields.price !== undefined ? Number(fields.price) : existing.price;
    const nextDiscount = fields.discount !== undefined ? Number(fields.discount) : existing.discount;
    const nextFinalPrice =
      fields.finalPrice !== undefined
        ? Number(fields.finalPrice)
        : fields.price !== undefined || fields.discount !== undefined
          ? Math.round(nextPrice * (1 - nextDiscount / 100))
          : existing.final_price;
    const nextImage = fields.image !== undefined ? fields.image : existing.image;
    const nextDescription =
      fields.description !== undefined ? fields.description : existing.description;
    const nextIsActive =
      fields.isActive !== undefined ? (fields.isActive ? 1 : 0) : existing.is_active;

    await db.run(
      `UPDATE products
       SET name = ?, brand = ?, price = ?, discount = ?, final_price = ?, image = ?, description = ?, is_active = ?
       WHERE id = ?`,
      [
        nextName,
        nextBrand,
        nextPrice,
        nextDiscount,
        nextFinalPrice,
        nextImage,
        nextDescription,
        nextIsActive,
        id,
      ]
    );

    return this.findById(id);
  }

  async toggleActive(id) {
    const db = await getDb();
    const result = await db.run(
      `UPDATE products
       SET is_active = CASE WHEN is_active = 1 THEN 0 ELSE 1 END
       WHERE id = ?`,
      [id]
    );
    if (result.changes === 0) {
      return null;
    }
    return this.findById(id);
  }

  async upsertVariant(productId, { size, color, stock }) {
    const db = await getDb();
    const normalizedColor = String(color).trim();
    const numericSize = Number(size);
    const numericStock = Number(stock);

    await db.run(
      `INSERT INTO product_variants (product_id, size, color, stock)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(product_id, size, color) DO UPDATE SET stock = excluded.stock`,
      [productId, numericSize, normalizedColor, numericStock]
    );

    const row = await db.get(
      `SELECT id, product_id, size, color, stock
       FROM product_variants
       WHERE product_id = ? AND size = ? AND color = ?`,
      [productId, numericSize, normalizedColor]
    );
    return row ? new ProductVariant(row) : null;
  }

  async findVariantById(variantId) {
    const db = await getDb();
    const row = await db.get(
      'SELECT id, product_id, size, color, stock FROM product_variants WHERE id = ?',
      [variantId]
    );
    return row ? new ProductVariant(row) : null;
  }

  async updateVariantStock(variantId, stock) {
    const db = await getDb();
    const result = await db.run(
      'UPDATE product_variants SET stock = ? WHERE id = ?',
      [Number(stock), variantId]
    );
    if (result.changes === 0) {
      return null;
    }
    return this.findVariantById(variantId);
  }
}

module.exports = new ProductRepository();
