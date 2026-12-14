const fs = require('fs');
const path = require('path');
const request = require('supertest');
const { csrfAgent, csrfRequest } = require('./csrfHelper');
const app = require('../src/app');
const { getDb, closeDb } = require('../src/config/db');
const { seedDatabase, DEMO_USERS } = require('../src/config/seed');
const { loginWithOtp } = require('./otpHelper');

// Regression tests for bugs found in the full UI/API audit.
describe('Audit regression fixes', () => {
  let db;
  let variant;

  beforeAll(async () => {
    process.env.DB_PATH = ':memory:';
    db = await getDb(':memory:');
    await seedDatabase(db);
    variant = await db.get('SELECT * FROM product_variants ORDER BY id ASC LIMIT 1');
    await db.run('UPDATE product_variants SET stock = 5 WHERE id = ?', [variant.id]);
  });

  afterAll(async () => {
    await closeDb();
  });

  test('demo accounts in README match the seed and can log in', async () => {
    const readme = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
    const creds = [...readme.matchAll(/`([^`]+@[^`]+)` \/ `([^`]+)`/g)].map((m) => [m[1], m[2]]);
    expect(creds.length).toBeGreaterThanOrEqual(2);
    for (const [email, password] of creds) {
      expect(DEMO_USERS.some((u) => u.email === email && u.password === password)).toBe(true);
      const agent = csrfAgent(app);
      const res = await loginWithOtp(agent, { email, password });
      expect(res.statusCode).toBe(200);
      expect(res.body.user.phone).toBeTruthy();
    }
  });

  test('products support sort=price-asc / price-desc and reject invalid sort', async () => {
    const asc = await csrfRequest(app).get('/api/products?sort=price-asc');
    expect(asc.statusCode).toBe(200);
    const prices = asc.body.products.map((p) => p.finalPrice);
    expect([...prices].sort((a, b) => a - b)).toEqual(prices);

    const desc = await csrfRequest(app).get('/api/products?sort=price-desc');
    const descPrices = desc.body.products.map((p) => p.finalPrice);
    expect([...descPrices].sort((a, b) => b - a)).toEqual(descPrices);

    const bad = await csrfRequest(app).get('/api/products?sort=random');
    expect(bad.statusCode).toBe(400);
  });

  test('size filter only returns products with stock > 0 for that size', async () => {
    await db.run('UPDATE product_variants SET stock = 0 WHERE size = 44');
    const res = await csrfRequest(app).get('/api/products?size=44');
    expect(res.statusCode).toBe(200);
    // No seeded product should appear if every size-44 variant is out of stock,
    // unless it has another in-stock size-44 variant (none after the update).
    expect(res.body.products).toHaveLength(0);
  });

  test('express shipping fee is charged server-side and client discount is ignored', async () => {
    const customer = DEMO_USERS.find((u) => u.role === 'customer');
    const agent = csrfAgent(app);
    await loginWithOtp(agent, { email: customer.email, password: customer.password });
    await agent.delete('/api/cart');
    await agent.post('/api/cart/items').send({ variantId: variant.id, quantity: 1 });
    const cart = await agent.get('/api/cart');
    const subtotal = cart.body.subtotal;

    const res = await agent.post('/api/orders').send({
      shippingName: 'Test',
      shippingPhone: '0900000000',
      shippingAddress: 'Ha Noi',
      shippingMethod: 'express',
      shippingFee: 0,
      discountPercent: 100,
    });
    expect(res.statusCode).toBe(201);
    expect(res.body.order.shippingFee).toBe(30000);
    expect(res.body.order.totalAmount).toBe(subtotal + 30000);
    await agent.post(`/api/orders/${res.body.order.id}/cancel`);
  });

  test('info pages and unknown routes render instead of dead ends', async () => {
    const info = await csrfRequest(app).get('/info/huong-dan-mua-hang');
    expect(info.statusCode).toBe(200);
    expect(info.text).toContain('Hướng dẫn mua hàng');

    const missing = await csrfRequest(app).get('/trang-khong-ton-tai');
    expect(missing.statusCode).toBe(404);
    expect(missing.text).toContain('Không tìm thấy trang');

    const missingApi = await csrfRequest(app).get('/api/khong-ton-tai');
    expect(missingApi.statusCode).toBe(404);
    expect(missingApi.body.message).toBeTruthy();
  });
});
