const path = require('path');
const sqlite3 = require('sqlite3');

const DEFAULT_DB_PATH = path.join(__dirname, '..', '..', 'shoestore.sqlite');

let dbWrapper = null;

/**
 * Wrap sqlite3.Database with Promise-based helper methods.
 */
class DatabaseWrapper {
  constructor(rawDb) {
    this.raw = rawDb;
    this._txQueue = Promise.resolve();
  }

  exec(sql) {
    return new Promise((resolve, reject) => {
      this.raw.exec(sql, (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }

  run(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.raw.run(sql, params, function (err) {
        if (err) reject(err);
        else resolve({ lastInsertRowid: this.lastID, changes: this.changes });
      });
    });
  }

  get(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.raw.get(sql, params, (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
  }

  all(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.raw.all(sql, params, (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  }

  // All queries share one SQLite connection, so transactions must be
  // serialized in-process; otherwise parallel requests interleave inside
  // one transaction or fail with "cannot start a transaction within a
  // transaction". Note: fn must not start a nested withTransaction.
  withTransaction(fn) {
    const run = async () => {
      await this.exec('BEGIN IMMEDIATE TRANSACTION');
      try {
        const result = await fn(this);
        await this.exec('COMMIT');
        return result;
      } catch (err) {
        try { await this.exec('ROLLBACK'); } catch (e) { /* already rolled back */ }
        throw err;
      }
    };
    const result = this._txQueue.then(run, run);
    this._txQueue = result.catch(() => {});
    return result;
  }

  close() {
    return new Promise((resolve, reject) => {
      this.raw.close((err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }
}

/**
 * Initialize database schema if tables do not exist.
 * @param {DatabaseWrapper} db
 */
async function initSchema(db) {
  await db.exec('PRAGMA foreign_keys = ON;');
  await db.exec('PRAGMA busy_timeout = 5000;');

  await db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      fullname TEXT NOT NULL,
      phone TEXT DEFAULT '',
      address TEXT DEFAULT '',
      province TEXT DEFAULT '',
      district TEXT DEFAULT '',
      ward TEXT DEFAULT '',
      dob TEXT DEFAULT '',
      gender TEXT DEFAULT '',
      email_verified INTEGER NOT NULL DEFAULT 0,
      role TEXT NOT NULL DEFAULT 'customer' CHECK(role IN ('customer', 'admin')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      brand TEXT NOT NULL,
      price INTEGER NOT NULL,
      discount INTEGER NOT NULL DEFAULT 0,
      final_price INTEGER NOT NULL,
      image TEXT NOT NULL,
      description TEXT DEFAULT '',
      rating REAL NOT NULL DEFAULT 4.5,
      reviews INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS product_variants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      size INTEGER NOT NULL,
      color TEXT NOT NULL,
      stock INTEGER NOT NULL DEFAULT 0 CHECK(stock >= 0),
      UNIQUE(product_id, size, color)
    );

    CREATE TABLE IF NOT EXISTS carts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS cart_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cart_id INTEGER NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
      variant_id INTEGER NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
      quantity INTEGER NOT NULL CHECK(quantity > 0),
      UNIQUE(cart_id, variant_id)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'shipping', 'delivered', 'cancelled')),
      shipping_name TEXT NOT NULL,
      shipping_phone TEXT NOT NULL,
      shipping_address TEXT NOT NULL,
      shipping_method TEXT NOT NULL DEFAULT 'standard',
      payment_method TEXT NOT NULL DEFAULT 'cod',
      payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK(payment_status IN ('unpaid','pending','paid','failed','refunded')),
      payment_detail TEXT DEFAULT '',
      payment_note TEXT DEFAULT '',
      paid_at TEXT,
      shipping_fee INTEGER NOT NULL DEFAULT 0,
      subtotal_amount INTEGER NOT NULL DEFAULT 0,
      coupon_code TEXT DEFAULT '',
      discount_amount INTEGER NOT NULL DEFAULT 0,
      total_amount INTEGER NOT NULL,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id),
      variant_id INTEGER REFERENCES product_variants(id),
      product_name TEXT NOT NULL,
      size INTEGER NOT NULL,
      color TEXT NOT NULL,
      unit_price INTEGER NOT NULL,
      quantity INTEGER NOT NULL CHECK(quantity > 0)
    );

    CREATE TABLE IF NOT EXISTS otp_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL,
      purpose TEXT NOT NULL CHECK(purpose IN ('register','login','reset')),
      code_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      consumed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_otp_email_purpose ON otp_codes(email, purpose, id);

    CREATE TABLE IF NOT EXISTS wishlist_items (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, product_id)
    );

    CREATE TABLE IF NOT EXISTS product_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
      rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
      comment TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, product_id)
    );
    CREATE INDEX IF NOT EXISTS idx_reviews_product ON product_reviews(product_id, id);

    CREATE TABLE IF NOT EXISTS coupons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      discount_type TEXT NOT NULL DEFAULT 'percent' CHECK(discount_type IN ('percent','fixed')),
      discount_value INTEGER NOT NULL CHECK(discount_value > 0),
      min_subtotal INTEGER NOT NULL DEFAULT 0 CHECK(min_subtotal >= 0),
      max_discount INTEGER NOT NULL DEFAULT 0 CHECK(max_discount >= 0),
      usage_limit INTEGER NOT NULL DEFAULT 0 CHECK(usage_limit >= 0),
      used_count INTEGER NOT NULL DEFAULT 0 CHECK(used_count >= 0),
      per_user_limit INTEGER NOT NULL DEFAULT 1 CHECK(per_user_limit >= 1),
      starts_at TEXT,
      expires_at TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS coupon_redemptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      coupon_id INTEGER NOT NULL REFERENCES coupons(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      order_id INTEGER UNIQUE NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      discount_amount INTEGER NOT NULL CHECK(discount_amount > 0),
      status TEXT NOT NULL DEFAULT 'used' CHECK(status IN ('used','released')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_redemptions_coupon_user
      ON coupon_redemptions(coupon_id, user_id, status);
  `);

  // Safe migrations for databases created by older versions: add missing
  // columns without touching existing data.
  const migrations = {
    users: [
      ['province', "TEXT DEFAULT ''"],
      ['district', "TEXT DEFAULT ''"],
      ['ward', "TEXT DEFAULT ''"],
      ['dob', "TEXT DEFAULT ''"],
      ['gender', "TEXT DEFAULT ''"],
      ['email_verified', 'INTEGER NOT NULL DEFAULT 0'],
      ['updated_at', "TEXT DEFAULT ''"], // SQLite forbids non-constant defaults in ALTER TABLE
    ],
    orders: [
      ['payment_status', "TEXT NOT NULL DEFAULT 'unpaid'"],
      ['payment_detail', "TEXT DEFAULT ''"],
      ['payment_note', "TEXT DEFAULT ''"],
      ['paid_at', 'TEXT'],
      ['subtotal_amount', 'INTEGER NOT NULL DEFAULT 0'],
      ['coupon_code', "TEXT DEFAULT ''"],
      ['discount_amount', 'INTEGER NOT NULL DEFAULT 0'],
    ],
  };
  for (const [table, columns] of Object.entries(migrations)) {
    const existing = await db.all(`PRAGMA table_info(${table})`);
    const names = new Set(existing.map((c) => c.name));
    for (const [name, definition] of columns) {
      if (!names.has(name)) {
        await db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
      }
    }
  }

  // Phone numbers must be unique (app-level checks alone race). Legacy DBs
  // that already contain duplicates keep working: warn instead of crashing.
  try {
    await db.exec(
      "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone_unique ON users(phone) WHERE phone <> ''"
    );
  } catch (err) {
    console.warn('Could not create unique phone index (duplicate phones in legacy DB?):', err.message);
  }
}

/**
 * Get singleton SQLite database connection (initialized with schema).
 * @param {string} [customPath]
 * @returns {Promise<DatabaseWrapper>}
 */
async function getDb(customPath) {
  if (dbWrapper) {
    return dbWrapper;
  }
  const dbPath = customPath || process.env.DB_PATH || DEFAULT_DB_PATH;
  const rawDb = await new Promise((resolve, reject) => {
    const instance = new sqlite3.Database(dbPath, (err) => {
      if (err) reject(err);
      else resolve(instance);
    });
  });
  dbWrapper = new DatabaseWrapper(rawDb);
  await initSchema(dbWrapper);
  return dbWrapper;
}

/**
 * Close the singleton database connection.
 */
async function closeDb() {
  if (dbWrapper) {
    await dbWrapper.close();
    dbWrapper = null;
  }
}

module.exports = {
  getDb,
  initSchema,
  closeDb,
  DatabaseWrapper,
  DEFAULT_DB_PATH,
};
