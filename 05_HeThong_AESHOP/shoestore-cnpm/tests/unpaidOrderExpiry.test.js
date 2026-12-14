const request = require('supertest');
const { csrfAgent, csrfRequest } = require('./csrfHelper');
const app = require('../src/app');
const { getDb, closeDb } = require('../src/config/db');
const { seedDatabase, DEMO_USERS } = require('../src/config/seed');
const { loginWithOtp } = require('./otpHelper');

// Unpaid non-COD orders must not hold stock/coupons forever, and a declined
// test card must not create an order at all.
describe('Unpaid order expiry & declined card', () => {
  let db;
  let variant;
  let customerAgent;
  const customer = DEMO_USERS.find((u) => u.role === 'customer');

  beforeAll(async () => {
    process.env.DB_PATH = ':memory:';
    db = await getDb(':memory:');
    await seedDatabase(db);
    variant = await db.get(
      `SELECT pv.* FROM product_variants pv
       JOIN products p ON p.id = pv.product_id
       WHERE pv.stock > 0 AND p.final_price >= 500000
       ORDER BY pv.id ASC LIMIT 1`
    );
    await db.run('UPDATE product_variants SET stock = 20 WHERE id = ?', [variant.id]);
    customerAgent = csrfAgent(app);
    const login = await loginWithOtp(customerAgent, {
      email: customer.email,
      password: customer.password,
    });
    expect(login.statusCode).toBe(200);
  });

  afterAll(async () => {
    await closeDb();
  });

  async function stock() {
    return (await db.get('SELECT stock FROM product_variants WHERE id = ?', [variant.id])).stock;
  }

  async function placeOrder(extra = {}, quantity = 1) {
    await customerAgent.delete('/api/cart');
    await customerAgent.post('/api/cart/items').send({ variantId: variant.id, quantity });
    return customerAgent.post('/api/orders').send({
      shippingName: 'Nguyễn Văn An',
      shippingPhone: '0901234567',
      shippingAddress: '123 Lê Trọng Tấn, Hà Nội',
      ...extra,
    });
  }

  async function backdate(orderId, minutes) {
    await db.run(
      "UPDATE orders SET created_at = datetime('now', ?) WHERE id = ?",
      [`-${minutes} minutes`, orderId]
    );
  }

  test('wallet order left unpaid past TTL is cancelled, stock and coupon restored', async () => {
    const before = await stock();
    const res = await placeOrder({ paymentMethod: 'momo', couponCode: 'WELCOME10' }, 2);
    expect(res.statusCode).toBe(201);
    expect(res.body.order.paymentStatus).toBe('unpaid');
    expect(await stock()).toBe(before - 2);
    const coupon = await db.get("SELECT used_count FROM coupons WHERE code = 'WELCOME10'");
    expect(coupon.used_count).toBe(1);

    await backdate(res.body.order.id, 31);
    // Any order-related request triggers the lazy expiry sweep.
    const mine = await customerAgent.get('/api/orders/my');
    const expired = mine.body.orders.find((o) => o.id === res.body.order.id);
    expect(expired.status).toBe('cancelled');
    expect(expired.paymentStatus).toBe('failed');
    expect(await stock()).toBe(before);
    const couponAfter = await db.get("SELECT used_count FROM coupons WHERE code = 'WELCOME10'");
    expect(couponAfter.used_count).toBe(0);
    const redemption = await db.get(
      'SELECT status FROM coupon_redemptions WHERE order_id = ?',
      [res.body.order.id]
    );
    expect(redemption.status).toBe('released');

    // Confirming payment after expiry is rejected, stock stays restored.
    const confirm = await customerAgent.post(`/api/orders/${res.body.order.id}/payment/confirm`);
    expect(confirm.statusCode).toBe(400);
    expect(await stock()).toBe(before);
  });

  test('fresh unpaid, old COD and claimed bank transfer are not expired', async () => {
    const fresh = await placeOrder({ paymentMethod: 'zalopay' });
    expect(fresh.statusCode).toBe(201);
    const cod = await placeOrder({ paymentMethod: 'cod' });
    expect(cod.statusCode).toBe(201);
    await backdate(cod.body.order.id, 120);

    const bank = await placeOrder({ paymentMethod: 'bank_transfer' });
    expect(bank.statusCode).toBe(201);
    const claim = await customerAgent.post(`/api/orders/${bank.body.order.id}/payment/confirm`);
    expect(claim.body.order.paymentStatus).toBe('pending');
    await backdate(bank.body.order.id, 120);

    const mine = await customerAgent.get('/api/orders/my');
    const byId = (id) => mine.body.orders.find((o) => o.id === id);
    expect(byId(fresh.body.order.id).status).toBe('pending');
    expect(byId(cod.body.order.id).status).toBe('pending');
    expect(byId(bank.body.order.id).status).toBe('pending');
    expect(byId(bank.body.order.id).paymentStatus).toBe('pending');
  });

  test('declined test card creates no order and keeps cart, stock and coupon', async () => {
    const before = await stock();
    const ordersBefore = (await db.get('SELECT COUNT(*) AS cnt FROM orders')).cnt;
    const declined = await placeOrder({
      paymentMethod: 'card',
      couponCode: 'WELCOME10',
      card: { number: '4000000000000002', holder: 'NGUYEN VAN AN', expiry: '12/30', cvv: '123' },
    });
    expect(declined.statusCode).toBe(402);
    expect((await db.get('SELECT COUNT(*) AS cnt FROM orders')).cnt).toBe(ordersBefore);
    expect(await stock()).toBe(before);
    const cart = await customerAgent.get('/api/cart');
    expect(cart.body.items.length).toBeGreaterThan(0);

    // Same cart + coupon still work with an approved test card.
    const ok = await customerAgent.post('/api/orders').send({
      shippingName: 'Nguyễn Văn An',
      shippingPhone: '0901234567',
      shippingAddress: '123 Lê Trọng Tấn, Hà Nội',
      paymentMethod: 'card',
      couponCode: 'WELCOME10',
      card: { number: '4242424242424242', holder: 'NGUYEN VAN AN', expiry: '12/30', cvv: '123' },
    });
    expect(ok.statusCode).toBe(201);
    expect(ok.body.order.paymentStatus).toBe('paid');
    expect(ok.body.order.discountAmount).toBeGreaterThan(0);
  });
});
