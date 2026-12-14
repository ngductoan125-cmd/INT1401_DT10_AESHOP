const { csrfAgent } = require('./csrfHelper');
const app = require('../src/app');
const { getDb, closeDb } = require('../src/config/db');
const { seedDatabase, DEMO_USERS } = require('../src/config/seed');
const { loginWithOtp } = require('./otpHelper');

// Regression tests for the three defects found by the INT1401 DT10
// black-box run (TC-07, TC-49, TC-66).
describe('INT1401 regression: BUG-01/02/03', () => {
  let db;
  let customerAgent;
  const customer = DEMO_USERS[0];

  beforeAll(async () => {
    process.env.DB_PATH = ':memory:';
    db = await getDb(':memory:');
    await seedDatabase(db);
    customerAgent = csrfAgent(app);
    expect(
      (await loginWithOtp(customerAgent, { email: customer.email, password: customer.password }))
        .statusCode
    ).toBe(200);
  });

  afterAll(async () => {
    await closeDb();
  });

  test('BUG-01 register rejects a gender outside the catalogue', async () => {
    const res = await csrfAgent(app).post('/api/auth/register').send({
      email: 'bug01@test.local',
      username: 'bug01_user',
      fullname: 'Kiểm Thử',
      phone: '0901112223',
      password: 'Password123',
      gender: 'xyz',
    });
    expect(res.statusCode).toBe(400);
  });

  test('BUG-02 coupon preview rejects a cart with a discontinued product', async () => {
    const variant = await db.get(
      "SELECT * FROM product_variants WHERE product_id = 'prod1' ORDER BY id ASC LIMIT 1"
    );
    await db.run('UPDATE product_variants SET stock = 50 WHERE id = ?', [variant.id]);
    await customerAgent.delete('/api/cart');
    const added = await customerAgent
      .post('/api/cart/items')
      .send({ variantId: variant.id, quantity: 2 });
    expect(added.statusCode).toBe(201);
    await db.run("UPDATE products SET is_active = 0 WHERE id = 'prod1'");
    const res = await customerAgent
      .post('/api/coupons/validate')
      .send({ code: 'WELCOME10' });
    expect(res.statusCode).toBe(400);
    await db.run("UPDATE products SET is_active = 1 WHERE id = 'prod1'");
    await customerAgent.delete('/api/cart');
  });

  test('BUG-03 deleting own review still succeeds after product is deactivated', async () => {
    const user = await db.get('SELECT id FROM users WHERE email = ?', [customer.email]);
    const order = await db.run(
      `INSERT INTO orders (user_id, status, shipping_name, shipping_phone, shipping_address, total_amount)
       VALUES (?, 'delivered', 'A', '0901234567', 'HN', 450000)`,
      [user.id]
    );
    const variant = await db.get(
      "SELECT * FROM product_variants WHERE product_id = 'prod3' ORDER BY id ASC LIMIT 1"
    );
    await db.run(
      `INSERT INTO order_items (order_id, product_id, variant_id, product_name, size, color, unit_price, quantity)
       VALUES (?, 'prod3', ?, 'Giày', 42, 'Black', 550000, 1)`,
      [order.lastInsertRowid, variant.id]
    );
    const created = await customerAgent
      .post('/api/products/prod3/reviews')
      .send({ rating: 5, comment: 'Tốt' });
    expect(created.statusCode).toBe(201);
    await db.run("UPDATE products SET is_active = 0 WHERE id = 'prod3'");
    const deleted = await customerAgent.delete('/api/products/prod3/reviews/me');
    expect(deleted.statusCode).toBe(200);
    await db.run("UPDATE products SET is_active = 1 WHERE id = 'prod3'");
  });
});
