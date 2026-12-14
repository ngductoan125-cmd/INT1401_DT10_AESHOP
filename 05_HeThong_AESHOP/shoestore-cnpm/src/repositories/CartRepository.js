const { getDb } = require('../config/db');
const Cart = require('../models/Cart');
const CartItem = require('../models/CartItem');

class CartRepository {
  async _db(dbConn) {
    return dbConn || getDb();
  }

  async findOrCreateCartByUserId(userId, dbConn) {
    const db = await this._db(dbConn);
    let row = await db.get('SELECT * FROM carts WHERE user_id = ?', [userId]);
    if (!row) {
      const res = await db.run('INSERT INTO carts (user_id) VALUES (?)', [userId]);
      row = await db.get('SELECT * FROM carts WHERE id = ?', [res.lastInsertRowid]);
    }
    return new Cart(row);
  }

  async getCartWithItems(userId, dbConn) {
    const db = await this._db(dbConn);
    const cart = await this.findOrCreateCartByUserId(userId, db);
    const rows = await db.all(
      `SELECT ci.id, ci.cart_id, ci.variant_id, ci.quantity,
              pv.product_id, pv.size, pv.color, pv.stock,
              p.name AS product_name, p.brand, p.final_price AS unit_price, p.image, p.is_active
       FROM cart_items ci
       JOIN product_variants pv ON pv.id = ci.variant_id
       JOIN products p ON p.id = pv.product_id
       WHERE ci.cart_id = ?
       ORDER BY ci.id ASC`,
      [cart.id]
    );
    cart.items = rows.map((r) => new CartItem(r));
    return cart;
  }

  async findVariantById(variantId, dbConn) {
    const db = await this._db(dbConn);
    return db.get(
      `SELECT pv.id, pv.product_id, pv.size, pv.color, pv.stock,
              p.name AS product_name, p.final_price, p.is_active
       FROM product_variants pv
       JOIN products p ON p.id = pv.product_id
       WHERE pv.id = ?`,
      [variantId]
    );
  }

  async findCartItemById(itemId, dbConn) {
    const db = await this._db(dbConn);
    return db.get(
      `SELECT ci.id, ci.cart_id, ci.variant_id, ci.quantity,
              c.user_id, pv.stock
       FROM cart_items ci
       JOIN carts c ON c.id = ci.cart_id
       JOIN product_variants pv ON pv.id = ci.variant_id
       WHERE ci.id = ?`,
      [itemId]
    );
  }

  async addOrIncrementItem(cartId, variantId, quantity, dbConn) {
    const db = await this._db(dbConn);
    const existing = await db.get(
      'SELECT * FROM cart_items WHERE cart_id = ? AND variant_id = ?',
      [cartId, variantId]
    );
    if (existing) {
      const newQty = existing.quantity + quantity;
      await db.run('UPDATE cart_items SET quantity = ? WHERE id = ?', [newQty, existing.id]);
      await db.run("UPDATE carts SET updated_at = datetime('now') WHERE id = ?", [cartId]);
      return existing.id;
    }
    const res = await db.run(
      'INSERT INTO cart_items (cart_id, variant_id, quantity) VALUES (?, ?, ?)',
      [cartId, variantId, quantity]
    );
    await db.run("UPDATE carts SET updated_at = datetime('now') WHERE id = ?", [cartId]);
    return res.lastInsertRowid;
  }

  async updateItemQuantity(itemId, quantity, dbConn) {
    const db = await this._db(dbConn);
    const res = await db.run('UPDATE cart_items SET quantity = ? WHERE id = ?', [quantity, itemId]);
    return res.changes;
  }

  async removeItem(itemId, dbConn) {
    const db = await this._db(dbConn);
    const res = await db.run('DELETE FROM cart_items WHERE id = ?', [itemId]);
    return res.changes;
  }

  async clearCart(cartId, dbConn) {
    const db = await this._db(dbConn);
    const res = await db.run('DELETE FROM cart_items WHERE cart_id = ?', [cartId]);
    await db.run("UPDATE carts SET updated_at = datetime('now') WHERE id = ?", [cartId]);
    return res.changes;
  }
}

module.exports = CartRepository;
