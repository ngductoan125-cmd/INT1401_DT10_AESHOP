const { getDb } = require('../config/db');

function createError(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function normalizeCouponCode(code) {
  return typeof code === 'string' ? code.trim().toUpperCase() : '';
}

function couponToJSON(row) {
  if (!row) return null;
  return {
    id: row.id,
    code: row.code,
    description: row.description || '',
    discountType: row.discount_type,
    discountValue: Number(row.discount_value),
    minSubtotal: Number(row.min_subtotal || 0),
    maxDiscount: Number(row.max_discount || 0),
    usageLimit: Number(row.usage_limit || 0),
    usedCount: Number(row.used_count || 0),
    perUserLimit: Number(row.per_user_limit || 1),
    startsAt: row.starts_at || null,
    expiresAt: row.expires_at || null,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at || null,
  };
}

function computeCouponDiscount(coupon, subtotal) {
  const base = Math.max(0, Number(subtotal) || 0);
  let discount =
    coupon.discountType === 'percent'
      ? Math.round((base * Number(coupon.discountValue)) / 100)
      : Number(coupon.discountValue);
  if (coupon.maxDiscount > 0) discount = Math.min(discount, coupon.maxDiscount);
  return Math.max(0, Math.min(discount, base));
}

class ShopFeaturesService {
  async _db(dbConn) {
    return dbConn || getDb();
  }

  // ---------- Wishlist ----------
  async listWishlist(userId, dbConn) {
    const db = await this._db(dbConn);
    const rows = await db.all(
      `SELECT p.id, p.name, p.brand, p.price, p.discount, p.final_price AS finalPrice,
              p.image, p.is_active AS isActive, w.created_at AS wishlistedAt,
              COALESCE((SELECT ROUND(AVG(r.rating), 1) FROM product_reviews r WHERE r.product_id = p.id), 0) AS rating,
              (SELECT COUNT(*) FROM product_reviews r WHERE r.product_id = p.id) AS reviews,
              COALESCE((SELECT SUM(pv.stock) FROM product_variants pv WHERE pv.product_id = p.id), 0) AS totalStock
       FROM wishlist_items w
       JOIN products p ON p.id = w.product_id
       WHERE w.user_id = ?
       ORDER BY w.created_at DESC, p.id ASC`,
      [userId]
    );
    return rows.map((r) => ({ ...r, isActive: Boolean(r.isActive), wishlisted: true }));
  }

  async addToWishlist(userId, productId) {
    const db = await getDb();
    const product = await db.get('SELECT id, is_active FROM products WHERE id = ?', [productId]);
    if (!product || !product.is_active) throw createError('Không tìm thấy sản phẩm', 404);
    const res = await db.run(
      'INSERT OR IGNORE INTO wishlist_items (user_id, product_id) VALUES (?, ?)',
      [userId, productId]
    );
    const count = await this.wishlistCount(userId, db);
    return { wishlisted: true, created: res.changes > 0, count };
  }

  async removeFromWishlist(userId, productId) {
    const db = await getDb();
    await db.run('DELETE FROM wishlist_items WHERE user_id = ? AND product_id = ?', [
      userId,
      productId,
    ]);
    const count = await this.wishlistCount(userId, db);
    return { wishlisted: false, count };
  }

  async toggleWishlist(userId, productId) {
    const db = await getDb();
    const existing = await db.get(
      'SELECT 1 AS x FROM wishlist_items WHERE user_id = ? AND product_id = ?',
      [userId, productId]
    );
    return existing
      ? this.removeFromWishlist(userId, productId)
      : this.addToWishlist(userId, productId);
  }

  async wishlistCount(userId, dbConn) {
    const db = await this._db(dbConn);
    const row = await db.get(
      'SELECT COUNT(*) AS cnt FROM wishlist_items WHERE user_id = ?',
      [userId]
    );
    return row ? row.cnt : 0;
  }

  // ---------- Reviews (verified purchase only) ----------
  async _deliveredOrderFor(userId, productId, db) {
    return db.get(
      `SELECT o.id FROM orders o
       JOIN order_items oi ON oi.order_id = o.id
       WHERE o.user_id = ? AND oi.product_id = ? AND o.status = 'delivered'
       ORDER BY o.id DESC LIMIT 1`,
      [userId, productId]
    );
  }

  async listReviews(productId, currentUser = null) {
    const db = await getDb();
    const product = await db.get('SELECT id, is_active FROM products WHERE id = ?', [productId]);
    if (!product || (!product.is_active && !(currentUser && currentUser.role === 'admin'))) {
      throw createError('Không tìm thấy sản phẩm', 404);
    }
    const rows = await db.all(
      `SELECT r.id, r.user_id AS userId, r.product_id AS productId, r.order_id AS orderId,
              r.rating, r.comment, r.created_at AS createdAt, r.updated_at AS updatedAt,
              u.fullname AS authorName
       FROM product_reviews r JOIN users u ON u.id = r.user_id
       WHERE r.product_id = ?
       ORDER BY r.updated_at DESC, r.id DESC`,
      [productId]
    );
    const count = rows.length;
    const average = count
      ? Math.round((rows.reduce((s, r) => s + Number(r.rating), 0) / count) * 10) / 10
      : 0;
    const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const r of rows) distribution[r.rating] = (distribution[r.rating] || 0) + 1;

    let canReview = false;
    let myReview = null;
    if (currentUser) {
      myReview = rows.find((r) => r.userId === currentUser.id) || null;
      canReview = Boolean(await this._deliveredOrderFor(currentUser.id, productId, db));
    }
    return {
      reviews: rows.map((r) => ({ ...r, verifiedPurchase: true })),
      summary: { average, count, distribution },
      canReview,
      myReview,
    };
  }

  async upsertReview(user, productId, { rating, comment } = {}) {
    const numericRating = Number(rating);
    if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
      throw createError('Số sao đánh giá phải từ 1 đến 5', 400);
    }
    const cleanComment = typeof comment === 'string' ? comment.trim() : '';
    if (cleanComment.length > 1000) {
      throw createError('Nội dung đánh giá tối đa 1000 ký tự', 400);
    }
    const db = await getDb();
    const product = await db.get('SELECT id, is_active FROM products WHERE id = ?', [productId]);
    if (!product || !product.is_active) throw createError('Không tìm thấy sản phẩm', 404);
    const delivered = await this._deliveredOrderFor(user.id, productId, db);
    if (!delivered) {
      throw createError(
        'Bạn chỉ có thể đánh giá sản phẩm sau khi đơn hàng chứa sản phẩm này đã giao thành công',
        403
      );
    }
    const existing = await db.get(
      'SELECT id FROM product_reviews WHERE user_id = ? AND product_id = ?',
      [user.id, productId]
    );
    await db.run(
      `INSERT INTO product_reviews (user_id, product_id, order_id, rating, comment)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id, product_id) DO UPDATE SET
         order_id = excluded.order_id, rating = excluded.rating,
         comment = excluded.comment, updated_at = datetime('now')`,
      [user.id, productId, delivered.id, numericRating, cleanComment]
    );
    const data = await this.listReviews(productId, user);
    return { ...data, created: !existing };
  }

  async deleteMyReview(userId, productId) {
    const db = await getDb();
    const res = await db.run(
      'DELETE FROM product_reviews WHERE user_id = ? AND product_id = ?',
      [userId, productId]
    );
    if (!res.changes) throw createError('Bạn chưa đánh giá sản phẩm này', 404);
    // INT1401 BUG-03: if the product was deactivated after the review was
    // written, listReviews() would 404 even though the delete succeeded.
    const product = await db.get('SELECT is_active FROM products WHERE id = ?', [productId]);
    if (!product || !product.is_active) {
      return {
        reviews: [],
        summary: { average: 0, count: 0, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } },
        canReview: false,
        myReview: null,
        deleted: true,
      };
    }
    return this.listReviews(productId, { id: userId });
  }

  async deleteReviewAsAdmin(reviewId) {
    const db = await getDb();
    const res = await db.run('DELETE FROM product_reviews WHERE id = ?', [reviewId]);
    if (!res.changes) throw createError('Không tìm thấy đánh giá', 404);
    return { deleted: true };
  }

  // ---------- Coupons ----------
  async listPublicCoupons() {
    const db = await getDb();
    const rows = await db.all(
      `SELECT * FROM coupons
       WHERE is_active = 1
         AND (starts_at IS NULL OR starts_at <= datetime('now'))
         AND (expires_at IS NULL OR expires_at >= datetime('now'))
         AND (usage_limit = 0 OR used_count < usage_limit)
       ORDER BY min_subtotal ASC, code ASC`
    );
    return rows.map(couponToJSON);
  }

  async listAllCoupons() {
    const db = await getDb();
    const rows = await db.all('SELECT * FROM coupons ORDER BY created_at DESC, id DESC');
    return rows.map(couponToJSON);
  }

  validateCouponPayload(payload = {}, { partial = false } = {}) {
    const out = {};
    const has = (k) => payload[k] !== undefined;
    if (!partial || has('code')) {
      const code = normalizeCouponCode(payload.code);
      if (!/^[A-Z0-9_-]{3,30}$/.test(code)) {
        throw createError('Mã giảm giá gồm 3-30 ký tự chữ, số, - hoặc _', 400);
      }
      out.code = code;
    }
    if (has('description')) {
      if (typeof payload.description !== 'string' || payload.description.trim().length > 255) {
        throw createError('Mô tả mã giảm giá tối đa 255 ký tự', 400);
      }
      out.description = payload.description.trim();
    } else if (!partial) out.description = '';

    const discountType = has('discountType') ? payload.discountType : partial ? undefined : 'percent';
    if (discountType !== undefined) {
      if (!['percent', 'fixed'].includes(discountType)) {
        throw createError('Loại giảm giá phải là percent hoặc fixed', 400);
      }
      out.discountType = discountType;
    }
    if (!partial || has('discountValue')) {
      const value = Number(payload.discountValue);
      const type = out.discountType || payload.discountType;
      if (!Number.isInteger(value) || value <= 0) {
        throw createError('Giá trị giảm giá phải là số nguyên dương', 400);
      }
      if (type === 'percent' && value > 90) {
        throw createError('Giảm theo phần trăm tối đa 90%', 400);
      }
      if (type === 'fixed' && value > 100000000) {
        throw createError('Giá trị giảm giá quá lớn', 400);
      }
      out.discountValue = value;
    }
    const intFields = [
      ['minSubtotal', 0],
      ['maxDiscount', 0],
      ['usageLimit', 0],
      ['perUserLimit', 1],
    ];
    for (const [field, fallback] of intFields) {
      if (has(field)) {
        const v = Number(payload[field]);
        if (!Number.isInteger(v) || v < 0 || v > 1000000000) {
          throw createError(`${field} không hợp lệ`, 400);
        }
        out[field] = field === 'perUserLimit' && v === 0 ? 1 : v;
      } else if (!partial) out[field] = fallback;
    }
    for (const field of ['startsAt', 'expiresAt']) {
      if (has(field)) {
        const v = payload[field];
        if (v === null || v === '') out[field] = null;
        else if (typeof v === 'string' && !Number.isNaN(Date.parse(v))) {
          out[field] = new Date(v).toISOString().slice(0, 19).replace('T', ' ');
        } else throw createError(`${field} không hợp lệ`, 400);
      } else if (!partial) out[field] = null;
    }
    if (out.startsAt && out.expiresAt && out.startsAt > out.expiresAt) {
      throw createError('Ngày bắt đầu phải trước ngày kết thúc', 400);
    }
    if (has('isActive')) out.isActive = Boolean(payload.isActive);
    else if (!partial) out.isActive = true;
    return out;
  }

  async createCoupon(payload) {
    const data = this.validateCouponPayload(payload);
    const db = await getDb();
    try {
      const res = await db.run(
        `INSERT INTO coupons (code, description, discount_type, discount_value, min_subtotal,
           max_discount, usage_limit, per_user_limit, starts_at, expires_at, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          data.code, data.description, data.discountType, data.discountValue, data.minSubtotal,
          data.maxDiscount, data.usageLimit, data.perUserLimit, data.startsAt, data.expiresAt,
          data.isActive ? 1 : 0,
        ]
      );
      const row = await db.get('SELECT * FROM coupons WHERE id = ?', [res.lastInsertRowid]);
      return couponToJSON(row);
    } catch (err) {
      if (String(err.message).includes('UNIQUE')) throw createError('Mã giảm giá đã tồn tại', 409);
      throw err;
    }
  }

  async updateCoupon(id, payload) {
    const db = await getDb();
    const existing = await db.get('SELECT * FROM coupons WHERE id = ?', [id]);
    if (!existing) throw createError('Không tìm thấy mã giảm giá', 404);
    // Validate percent cap against the effective type after the update.
    const merged = {
      ...couponToJSON(existing),
      ...(payload || {}),
    };
    const data = this.validateCouponPayload(merged);
    try {
      await db.run(
        `UPDATE coupons SET code = ?, description = ?, discount_type = ?, discount_value = ?,
           min_subtotal = ?, max_discount = ?, usage_limit = ?, per_user_limit = ?,
           starts_at = ?, expires_at = ?, is_active = ?, updated_at = datetime('now')
         WHERE id = ?`,
        [
          data.code, data.description, data.discountType, data.discountValue, data.minSubtotal,
          data.maxDiscount, data.usageLimit, data.perUserLimit, data.startsAt, data.expiresAt,
          data.isActive ? 1 : 0, id,
        ]
      );
    } catch (err) {
      if (String(err.message).includes('UNIQUE')) throw createError('Mã giảm giá đã tồn tại', 409);
      throw err;
    }
    return couponToJSON(await db.get('SELECT * FROM coupons WHERE id = ?', [id]));
  }

  async toggleCoupon(id) {
    const db = await getDb();
    const res = await db.run(
      `UPDATE coupons SET is_active = CASE WHEN is_active = 1 THEN 0 ELSE 1 END,
         updated_at = datetime('now') WHERE id = ?`,
      [id]
    );
    if (!res.changes) throw createError('Không tìm thấy mã giảm giá', 404);
    return couponToJSON(await db.get('SELECT * FROM coupons WHERE id = ?', [id]));
  }

  /**
   * Check a coupon against a server-computed subtotal. Throws with a
   * customer-facing message when the coupon cannot be applied.
   */
  async checkCoupon(db, { code, userId, subtotal }) {
    const normalized = normalizeCouponCode(code);
    if (!normalized) return null;
    if (!/^[A-Z0-9_-]{3,30}$/.test(normalized)) {
      throw createError('Mã giảm giá không hợp lệ', 400);
    }
    const row = await db.get('SELECT * FROM coupons WHERE code = ?', [normalized]);
    if (!row) throw createError('Mã giảm giá không tồn tại', 404);
    const coupon = couponToJSON(row);
    if (!coupon.isActive) throw createError('Mã giảm giá đã bị tắt', 400);
    const nowRow = await db.get("SELECT datetime('now') AS now");
    if (coupon.startsAt && coupon.startsAt > nowRow.now) {
      throw createError('Mã giảm giá chưa đến thời gian áp dụng', 400);
    }
    if (coupon.expiresAt && coupon.expiresAt < nowRow.now) {
      throw createError('Mã giảm giá đã hết hạn', 400);
    }
    if (subtotal < coupon.minSubtotal) {
      throw createError(
        `Mã ${coupon.code} áp dụng cho đơn từ ${coupon.minSubtotal.toLocaleString('vi-VN')}₫`,
        400
      );
    }
    if (coupon.usageLimit > 0 && coupon.usedCount >= coupon.usageLimit) {
      throw createError('Mã giảm giá đã hết lượt sử dụng', 400);
    }
    const usedByUser = await db.get(
      `SELECT COUNT(*) AS cnt FROM coupon_redemptions
       WHERE coupon_id = ? AND user_id = ? AND status = 'used'`,
      [coupon.id, userId]
    );
    if (usedByUser && usedByUser.cnt >= coupon.perUserLimit) {
      throw createError('Bạn đã dùng mã giảm giá này rồi', 400);
    }
    const discountAmount = computeCouponDiscount(coupon, subtotal);
    if (discountAmount <= 0) throw createError('Mã giảm giá không áp dụng được cho đơn này', 400);
    return { coupon, discountAmount };
  }

  /** Preview against the customer's current cart (server-side subtotal). */
  async previewCoupon(userId, code) {
    const db = await getDb();
    const row = await db.get(
      `SELECT COALESCE(SUM(p.final_price * ci.quantity), 0) AS subtotal, COUNT(ci.id) AS items,
              COALESCE(SUM(CASE WHEN p.is_active = 0 THEN 1 ELSE 0 END), 0) AS inactiveItems
       FROM carts c
       LEFT JOIN cart_items ci ON ci.cart_id = c.id
       LEFT JOIN product_variants pv ON pv.id = ci.variant_id
       LEFT JOIN products p ON p.id = pv.product_id
       WHERE c.user_id = ?`,
      [userId]
    );
    if (!row || !row.items) throw createError('Giỏ hàng trống, chưa thể áp dụng mã giảm giá', 400);
    // INT1401 BUG-02: do not preview a discount on discontinued products;
    // checkout already rejects them, so the preview must agree.
    if (row.inactiveItems > 0) {
      throw createError('Có sản phẩm trong giỏ đã ngừng bán, vui lòng xóa khỏi giỏ', 400);
    }
    const checked = await this.checkCoupon(db, { code, userId, subtotal: row.subtotal });
    if (!checked) throw createError('Vui lòng nhập mã giảm giá', 400);
    return {
      coupon: checked.coupon,
      subtotal: row.subtotal,
      discountAmount: checked.discountAmount,
      totalAfterDiscount: row.subtotal - checked.discountAmount,
    };
  }

  /** Atomically consume one use inside the order transaction. */
  async redeemCoupon(tx, { coupon, userId, orderId, discountAmount }) {
    const res = await tx.run(
      `UPDATE coupons SET used_count = used_count + 1, updated_at = datetime('now')
       WHERE id = ? AND is_active = 1 AND (usage_limit = 0 OR used_count < usage_limit)`,
      [coupon.id]
    );
    if (!res.changes) throw createError('Mã giảm giá đã hết lượt sử dụng', 400);
    await tx.run(
      `INSERT INTO coupon_redemptions (coupon_id, user_id, order_id, discount_amount, status)
       VALUES (?, ?, ?, ?, 'used')`,
      [coupon.id, userId, orderId, discountAmount]
    );
  }

  /** Give the use back when its order is cancelled (idempotent). */
  async releaseCouponForOrder(tx, orderId) {
    const redemption = await tx.get(
      "SELECT * FROM coupon_redemptions WHERE order_id = ? AND status = 'used'",
      [orderId]
    );
    if (!redemption) return false;
    await tx.run(
      "UPDATE coupon_redemptions SET status = 'released' WHERE id = ? AND status = 'used'",
      [redemption.id]
    );
    await tx.run(
      `UPDATE coupons SET used_count = MAX(used_count - 1, 0), updated_at = datetime('now')
       WHERE id = ?`,
      [redemption.coupon_id]
    );
    return true;
  }
}

module.exports = new ShopFeaturesService();
module.exports.normalizeCouponCode = normalizeCouponCode;
module.exports.computeCouponDiscount = computeCouponDiscount;
module.exports.couponToJSON = couponToJSON;
