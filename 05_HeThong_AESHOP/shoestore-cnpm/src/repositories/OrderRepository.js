const { getDb } = require('../config/db');
const Order = require('../models/Order');
const OrderItem = require('../models/OrderItem');

class OrderRepository {
  async _db(dbConn) {
    return dbConn || getDb();
  }

  async createOrder(orderData, dbConn) {
    const db = await this._db(dbConn);
    const res = await db.run(
      `INSERT INTO orders (
        user_id, status, shipping_name, shipping_phone, shipping_address,
        shipping_method, payment_method, payment_status, payment_detail, payment_note, paid_at,
        shipping_fee, subtotal_amount, coupon_code, discount_amount, total_amount, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        orderData.userId,
        orderData.status || Order.STATUS.PENDING,
        orderData.shippingName,
        orderData.shippingPhone,
        orderData.shippingAddress,
        orderData.shippingMethod || 'standard',
        orderData.paymentMethod || 'cod',
        orderData.paymentStatus || 'unpaid',
        orderData.paymentDetail || '',
        orderData.paymentNote || '',
        orderData.paidAt || null,
        orderData.shippingFee || 0,
        orderData.subtotalAmount || 0,
        orderData.couponCode || '',
        orderData.discountAmount || 0,
        orderData.totalAmount,
        orderData.notes || '',
      ]
    );
    return res.lastInsertRowid;
  }

  async createOrderItem(itemData, dbConn) {
    const db = await this._db(dbConn);
    const res = await db.run(
      `INSERT INTO order_items (
        order_id, product_id, variant_id, product_name, size, color, unit_price, quantity
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        itemData.orderId,
        itemData.productId,
        itemData.variantId,
        itemData.productName,
        itemData.size,
        itemData.color,
        itemData.unitPrice,
        itemData.quantity,
      ]
    );
    return res.lastInsertRowid;
  }

  async decrementVariantStock(variantId, quantity, dbConn) {
    const db = await this._db(dbConn);
    const res = await db.run(
      'UPDATE product_variants SET stock = stock - ? WHERE id = ? AND stock >= ?',
      [quantity, variantId, quantity]
    );
    return res.changes;
  }

  async restoreVariantStock(variantId, quantity, dbConn) {
    const db = await this._db(dbConn);
    const res = await db.run(
      'UPDATE product_variants SET stock = stock + ? WHERE id = ?',
      [quantity, variantId]
    );
    return res.changes;
  }

  async findOrderItemsByOrderIds(orderIds, dbConn) {
    if (!orderIds || orderIds.length === 0) return new Map();
    const db = await this._db(dbConn);
    const placeholders = orderIds.map(() => '?').join(',');
    const rows = await db.all(
      `SELECT * FROM order_items WHERE order_id IN (${placeholders}) ORDER BY id ASC`,
      orderIds
    );
    const map = new Map();
    for (const row of rows) {
      const item = new OrderItem(row);
      if (!map.has(item.orderId)) {
        map.set(item.orderId, []);
      }
      map.get(item.orderId).push(item);
    }
    return map;
  }

  async findOrderById(orderId, dbConn) {
    const db = await this._db(dbConn);
    const row = await db.get('SELECT * FROM orders WHERE id = ?', [orderId]);
    if (!row) return null;
    const itemRows = await db.all('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC', [
      orderId,
    ]);
    return new Order({ ...row, items: itemRows });
  }

  async findOrdersByUserId(userId, dbConn) {
    const db = await this._db(dbConn);
    const rows = await db.all(
      'SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC, id DESC',
      [userId]
    );
    const itemMap = await this.findOrderItemsByOrderIds(
      rows.map((r) => r.id),
      db
    );
    return rows.map((r) => new Order({ ...r, items: itemMap.get(r.id) || [] }));
  }

  async findExpiredUnpaidOrderIds(ttlMinutes, dbConn) {
    const db = await this._db(dbConn);
    const rows = await db.all(
      `SELECT id FROM orders
       WHERE status = 'pending'
         AND payment_method != 'cod'
         AND payment_status IN ('unpaid', 'failed')
         AND created_at <= datetime('now', ?)
       ORDER BY id ASC`,
      [`-${ttlMinutes} minutes`]
    );
    return rows.map((r) => r.id);
  }

  async findAllOrders(filters = {}, dbConn) {
    const db = await this._db(dbConn);
    const params = [];
    let where = '';
    if (filters.status) {
      where = 'WHERE o.status = ?';
      params.push(filters.status);
    }
    const rows = await db.all(
      `SELECT o.*, u.email AS customer_email, u.username AS customer_username, u.fullname AS customer_name
       FROM orders o
       LEFT JOIN users u ON u.id = o.user_id
       ${where}
       ORDER BY o.created_at DESC, o.id DESC`,
      params
    );
    const itemMap = await this.findOrderItemsByOrderIds(
      rows.map((r) => r.id),
      db
    );
    return rows.map((r) => new Order({ ...r, items: itemMap.get(r.id) || [] }));
  }

  async updateOrderStatus(orderId, status, dbConn) {
    const db = await this._db(dbConn);
    const res = await db.run(
      "UPDATE orders SET status = ?, updated_at = datetime('now') WHERE id = ?",
      [status, orderId]
    );
    return res.changes;
  }

  async updatePayment(orderId, { paymentStatus, paymentDetail, paymentNote }, dbConn) {
    const db = await this._db(dbConn);
    const paidAt = paymentStatus === 'paid' ? new Date().toISOString() : null;
    const res = await db.run(
      `UPDATE orders SET payment_status = ?,
         payment_detail = COALESCE(?, payment_detail),
         payment_note = COALESCE(?, payment_note),
         paid_at = CASE WHEN ? = 'paid' THEN ? ELSE paid_at END,
         updated_at = datetime('now')
       WHERE id = ?`,
      [paymentStatus, paymentDetail ?? null, paymentNote ?? null, paymentStatus, paidAt, orderId]
    );
    return res.changes;
  }

  async getStats(dbConn) {
    const db = await this._db(dbConn);
    const revenueRow = await db.get(
      "SELECT COALESCE(SUM(total_amount), 0) AS totalRevenue, COUNT(*) AS activeOrders FROM orders WHERE status != 'cancelled'"
    );
    const statusRows = await db.all(
      'SELECT status, COUNT(*) AS count FROM orders GROUP BY status'
    );
    const topProducts = await db.all(
      `SELECT oi.product_id AS productId,
              oi.product_name AS productName,
              SUM(oi.quantity) AS totalSold,
              SUM(oi.unit_price * oi.quantity) AS revenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE o.status != 'cancelled'
       GROUP BY oi.product_id, oi.product_name
       ORDER BY totalSold DESC
       LIMIT 5`
    );

    const statusCounts = {
      pending: 0,
      shipping: 0,
      delivered: 0,
      cancelled: 0,
    };
    for (const row of statusRows) {
      statusCounts[row.status] = row.count;
    }

    const extra = await db.get(
      `SELECT
         (SELECT COUNT(*) FROM products WHERE is_active = 1) AS totalProducts,
         (SELECT COUNT(*) FROM users WHERE role = 'customer') AS totalCustomers,
         (SELECT COUNT(*) FROM orders WHERE payment_status = 'pending') AS pendingPayments,
         (SELECT COALESCE(SUM(total_amount), 0) FROM orders WHERE payment_status = 'paid') AS paidRevenue`
    );
    return {
      totalRevenue: revenueRow ? revenueRow.totalRevenue : 0,
      totalOrders: Object.values(statusCounts).reduce((a, b) => a + b, 0),
      statusCounts,
      topProducts,
      totalProducts: extra ? extra.totalProducts : 0,
      totalCustomers: extra ? extra.totalCustomers : 0,
      pendingPayments: extra ? extra.pendingPayments : 0,
      paidRevenue: extra ? extra.paidRevenue : 0,
    };
  }
}

module.exports = OrderRepository;
