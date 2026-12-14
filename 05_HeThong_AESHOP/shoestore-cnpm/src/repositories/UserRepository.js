const { getDb } = require('../config/db');
const User = require('../models/User');

const USER_COLUMNS =
  'id, email, username, password_hash, fullname, phone, address, province, district, ward, dob, gender, email_verified, role, created_at, updated_at';

class UserRepository {
  async _find(where, params) {
    const db = await getDb();
    const row = await db.get(`SELECT ${USER_COLUMNS} FROM users WHERE ${where}`, params);
    return row ? { user: new User(row), passwordHash: row.password_hash } : null;
  }

  findById(id) {
    return this._find('id = ?', [id]);
  }

  findByEmail(email) {
    return this._find('LOWER(email) = LOWER(?)', [email]);
  }

  findByUsername(username) {
    return this._find('LOWER(username) = LOWER(?)', [username]);
  }

  findByPhone(phone) {
    return this._find('phone = ?', [phone]);
  }

  findByEmailOrUsername(identifier) {
    return this._find('LOWER(email) = LOWER(?) OR LOWER(username) = LOWER(?)', [identifier, identifier]);
  }

  async create(data) {
    const db = await getDb();
    const result = await db.run(
      `INSERT INTO users (email, username, password_hash, fullname, phone, address, province, district, ward, dob, gender, email_verified, role)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.email,
        data.username,
        data.passwordHash,
        data.fullname,
        data.phone || '',
        data.address || '',
        data.province || '',
        data.district || '',
        data.ward || '',
        data.dob || '',
        data.gender || '',
        data.emailVerified ? 1 : 0,
        data.role || 'customer',
      ]
    );
    const created = await this.findById(result.lastInsertRowid);
    return created ? created.user : null;
  }

  async replaceUnverifiedRegistration(id, data) {
    const db = await getDb();
    await db.run(
      `UPDATE users SET username = ?, password_hash = ?, fullname = ?, phone = ?, address = ?,
       province = ?, district = ?, ward = ?, dob = ?, gender = ?, email_verified = 0,
       role = 'customer', updated_at = datetime('now')
       WHERE id = ? AND email_verified = 0`,
      [
        data.username, data.passwordHash, data.fullname, data.phone || '', data.address || '',
        data.province || '', data.district || '', data.ward || '', data.dob || '',
        data.gender || '', id,
      ]
    );
    const updated = await this.findById(id);
    return updated ? updated.user : null;
  }

  async updateProfile(id, fields) {
    const db = await getDb();
    await db.run(
      `UPDATE users SET fullname = ?, phone = ?, address = ?, province = ?, district = ?,
       ward = ?, dob = ?, gender = ?, updated_at = datetime('now') WHERE id = ?`,
      [
        fields.fullname,
        fields.phone,
        fields.address || '',
        fields.province || '',
        fields.district || '',
        fields.ward || '',
        fields.dob || '',
        fields.gender || '',
        id,
      ]
    );
    const updated = await this.findById(id);
    return updated ? updated.user : null;
  }

  async updatePassword(id, passwordHash) {
    const db = await getDb();
    await db.run(
      "UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?",
      [passwordHash, id]
    );
  }

  async markEmailVerified(id) {
    const db = await getDb();
    await db.run(
      "UPDATE users SET email_verified = 1, updated_at = datetime('now') WHERE id = ?",
      [id]
    );
  }

  async listCustomers() {
    const db = await getDb();
    const rows = await db.all(
      `SELECT u.id, u.email, u.username, u.fullname, u.phone, u.address, u.province, u.district, u.ward, u.dob, u.gender, u.email_verified, u.role, u.created_at, u.updated_at, COUNT(o.id) AS order_count,
              COALESCE(SUM(CASE WHEN o.status != 'cancelled' THEN o.total_amount ELSE 0 END), 0) AS total_spent
       FROM users u LEFT JOIN orders o ON o.user_id = u.id
       GROUP BY u.id ORDER BY u.role DESC, u.created_at ASC`
    );
    return rows.map((row) => ({
      ...new User(row).toJSON(),
      orderCount: row.order_count,
      totalSpent: row.total_spent,
    }));
  }

  async getUserOrderStats(userId) {
    const db = await getDb();
    const row = await db.get(
      `SELECT COUNT(*) AS total_orders,
              COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total_amount ELSE 0 END), 0) AS total_spent,
              COALESCE(SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END), 0) AS delivered_orders,
              COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pending_orders
       FROM orders WHERE user_id = ?`,
      [userId]
    );
    return {
      totalOrders: row ? row.total_orders : 0,
      totalSpent: row ? row.total_spent : 0,
      deliveredOrders: row ? row.delivered_orders : 0,
      pendingOrders: row ? row.pending_orders : 0,
    };
  }
}

module.exports = new UserRepository();
