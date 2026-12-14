const request = require('supertest');
const { csrfAgent, csrfRequest } = require('./csrfHelper');
const app = require('../src/app');
const { getDb, closeDb } = require('../src/config/db');
const { seedDatabase, DEMO_USERS } = require('../src/config/seed');
const { loginWithOtp, getLastDevOtp } = require('./otpHelper');

describe('Audit v6 regressions', () => {
  let db;
  let variant;
  let customerAgent;
  let adminAgent;
  const customer = DEMO_USERS.find((u) => u.email === 'customer@shoestore.vn');
  const admin = DEMO_USERS.find((u) => u.role === 'admin');
  const ship = {
    shippingName: 'Nguyễn Văn An',
    shippingPhone: '0901234567',
    shippingAddress: '123 Lê Trọng Tấn, Hà Nội',
  };

  beforeAll(async () => {
    db = await getDb(':memory:');
    await seedDatabase(db);
    variant = await db.get('SELECT * FROM product_variants WHERE stock > 0 ORDER BY id ASC LIMIT 1');
    await db.run('UPDATE product_variants SET stock = 50 WHERE id = ?', [variant.id]);
    customerAgent = csrfAgent(app);
    expect((await loginWithOtp(customerAgent, { email: customer.email, password: customer.password })).statusCode).toBe(200);
    adminAgent = csrfAgent(app);
    expect((await loginWithOtp(adminAgent, { email: admin.email, password: admin.password })).statusCode).toBe(200);
  });

  afterAll(async () => {
    await closeDb();
  });

  async function placeOrder(agent, extra = {}) {
    await agent.delete('/api/cart');
    await agent.post('/api/cart/items').send({ variantId: variant.id, quantity: 1 });
    return agent.post('/api/orders').send({ ...ship, ...extra });
  }

  test('fullname with </script> cannot break out of the header script (XSS)', async () => {
    const agent = csrfAgent(app);
    const payload = '</script><script>window.__xss=1</script>';
    const reg = await agent.post('/api/auth/register').send({
      fullname: payload, username: 'xssuser6', email: 'xss6@example.com',
      phone: '0906666666', password: 'secret1',
    });
    expect(reg.statusCode).toBe(201);
    const verify = await agent.post('/api/auth/otp/verify').send({
      email: 'xss6@example.com', purpose: 'register', code: getLastDevOtp('xss6@example.com', 'register'),
    });
    expect(verify.statusCode).toBe(200);
    const home = await agent.get('/');
    expect(home.text).not.toContain(payload);
    expect(home.text).toContain('\\u003c/script\\u003e');
  });

  test('register rejects impossible date of birth and overlong fields', async () => {
    const badDob = await csrfRequest(app).post('/api/auth/register').send({
      fullname: 'A', username: 'dobuser6', email: 'dob6@example.com',
      phone: '0907777777', password: 'secret1', dob: '2026-02-31',
    });
    expect(badDob.statusCode).toBe(400);
    const huge = await csrfRequest(app).post('/api/auth/register').send({
      fullname: 'A'.repeat(101), username: 'hugeuser6', email: 'huge6@example.com',
      phone: '0908888888', password: 'secret1',
    });
    expect(huge.statusCode).toBe(400);
  });

  test('unverified email can re-register after its OTP expires (anti-squat)', async () => {
    const first = await csrfRequest(app).post('/api/auth/register').send({
      fullname: 'Squatter', username: 'squat6', email: 'victim6@example.com',
      phone: '0909999999', password: 'secret1',
    });
    expect(first.statusCode).toBe(201);
    const immediate = await csrfRequest(app).post('/api/auth/register').send({
      fullname: 'Real Owner', username: 'owner6', email: 'victim6@example.com',
      phone: '0905555555', password: 'secret2',
    });
    expect(immediate.statusCode).toBe(409);
    await db.run(
      "UPDATE otp_codes SET expires_at = datetime('now', '-1 minute') WHERE email = 'victim6@example.com' AND purpose = 'register'"
    );
    const agent = csrfAgent(app);
    const retry = await agent.post('/api/auth/register').send({
      fullname: 'Real Owner', username: 'owner6', email: 'victim6@example.com',
      phone: '0905555555', password: 'secret2',
    });
    expect(retry.statusCode).toBe(201);
    const verify = await agent.post('/api/auth/otp/verify').send({
      email: 'victim6@example.com', purpose: 'register',
      code: getLastDevOtp('victim6@example.com', 'register'),
    });
    expect(verify.statusCode).toBe(200);
    expect(verify.body.user.fullname).toBe('Real Owner');
    expect(verify.body.user.phone).toBe('0905555555');
  });

  test('forgot-password never leaks whether the email exists; resend issues nothing for unknown email', async () => {
    const agent = csrfAgent(app);
    const first = await agent.post('/api/auth/forgot-password').send({ email: customer.email });
    expect(first.statusCode).toBe(200);
    const second = await agent.post('/api/auth/forgot-password').send({ email: customer.email });
    expect(second.statusCode).toBe(200); // cooldown must not leak existence
    const ghost = csrfAgent(app);
    const ghostRes = await ghost.post('/api/auth/forgot-password').send({ email: 'ghost6@example.com' });
    expect(ghostRes.statusCode).toBe(200);
    expect(ghostRes.body.message).toBe(first.body.message);
    const resend = await ghost.post('/api/auth/otp/resend').send({ email: 'ghost6@example.com', purpose: 'reset' });
    expect(resend.statusCode).toBe(200);
    expect(getLastDevOtp('ghost6@example.com', 'reset')).toBeNull();
  });

  test('OTP can be consumed only once under parallel verifies and attempts are capped', async () => {
    const agent = csrfAgent(app);
    const other = DEMO_USERS.find((u) => u.email === 'khach2@shoestore.local');
    await agent.post('/api/auth/login').send({ email: other.email, password: other.password });
    const code = getLastDevOtp(other.email, 'login');
    const results = await Promise.all([0, 1, 2].map(() =>
      agent.post('/api/auth/otp/verify').send({ email: other.email, purpose: 'login', code })
    ));
    expect(results.filter((r) => r.statusCode === 200)).toHaveLength(1);

    const agent2 = csrfAgent(app);
    await agent2.post('/api/auth/login').send({ email: other.email, password: other.password });
    const good = getLastDevOtp(other.email, 'login');
    const wrong = good === '000000' ? '111111' : '000000';
    await Promise.all(Array.from({ length: 10 }, () =>
      agent2.post('/api/auth/otp/verify').send({ email: other.email, purpose: 'login', code: wrong })
    ));
    const row = await db.get(
      "SELECT attempts FROM otp_codes WHERE email = ? AND purpose = 'login' ORDER BY id DESC LIMIT 1",
      [other.email]
    );
    expect(row.attempts).toBeLessThanOrEqual(5);
    const after = await agent2.post('/api/auth/otp/verify').send({ email: other.email, purpose: 'login', code: good });
    expect(after.statusCode).toBe(429);
  });

  test('parallel place-order and cancel do not 500 and stock moves once', async () => {
    await customerAgent.delete('/api/cart');
    await customerAgent.post('/api/cart/items').send({ variantId: variant.id, quantity: 1 });
    const placed = await Promise.all([0, 1].map(() =>
      customerAgent.post('/api/orders').send({ ...ship, paymentMethod: 'cod' })
    ));
    expect(placed.map((r) => r.statusCode).sort()).toEqual([201, 400]);
    const orderId = placed.find((r) => r.statusCode === 201).body.order.id;
    const stockBefore = (await db.get('SELECT stock FROM product_variants WHERE id = ?', [variant.id])).stock;
    const cancels = await Promise.all([0, 1, 2].map(() =>
      customerAgent.post(`/api/orders/${orderId}/cancel`)
    ));
    expect(cancels.filter((r) => r.statusCode === 200)).toHaveLength(1);
    expect(cancels.some((r) => r.statusCode >= 500)).toBe(false);
    const stockAfter = (await db.get('SELECT stock FROM product_variants WHERE id = ?', [variant.id])).stock;
    expect(stockAfter).toBe(stockBefore + 1);
  });

  test('unpaid non-COD order cannot ship; card retry only for card orders; payment transitions are constrained', async () => {
    const bank = await placeOrder(customerAgent, { paymentMethod: 'bank_transfer' });
    expect(bank.statusCode).toBe(201);
    const bankId = bank.body.order.id;
    const shipRes = await adminAgent.patch(`/api/admin/orders/${bankId}/status`).send({ status: 'shipping' });
    expect(shipRes.statusCode).toBe(400);
    const badTransition = await adminAgent.patch(`/api/admin/orders/${bankId}/payment`).send({ paymentStatus: 'refunded' });
    expect(badTransition.statusCode).toBe(400);
    const confirm = await customerAgent.post(`/api/orders/${bankId}/payment/confirm`);
    expect(confirm.body.order.paymentStatus).toBe('pending');
    const paid = await adminAgent.patch(`/api/admin/orders/${bankId}/payment`).send({ paymentStatus: 'paid' });
    expect(paid.body.order.paymentStatus).toBe('paid');
    const paidToUnpaid = await adminAgent.patch(`/api/admin/orders/${bankId}/payment`).send({ paymentStatus: 'unpaid' });
    expect(paidToUnpaid.statusCode).toBe(400);
    const shipOk = await adminAgent.patch(`/api/admin/orders/${bankId}/status`).send({ status: 'shipping' });
    expect(shipOk.statusCode).toBe(200);

    const cod = await placeOrder(customerAgent, { paymentMethod: 'cod' });
    const cardOnCod = await customerAgent.post(`/api/orders/${cod.body.order.id}/payment/card`).send({
      card: { number: '4242424242424242', holder: 'A', expiry: '12/30', cvv: '123' },
    });
    expect(cardOnCod.statusCode).toBe(400);
  });

  test('malformed JSON returns JSON 400, not an HTML stack page', async () => {
    const res = await customerAgent
      .post('/api/cart/items')
      .set('Content-Type', 'application/json')
      .send('{bad json');
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toMatch(/JSON/);
    expect(res.text).not.toContain('<!DOCTYPE html>');
  });

  test('admin product validation rejects float price, javascript: image, absurd variant', async () => {
    const bad = await adminAgent.post('/api/admin/products').send({
      id: 'bad6', name: 'X', brand: 'NIKE', price: 1000.5, discount: 10,
      image: 'javascript:alert(1)', variants: [{ size: 999, color: 'Red', stock: 5 }],
    });
    expect(bad.statusCode).toBe(400);
    const search = await csrfRequest(app).get('/api/products?q=%25');
    expect(search.body.products).toHaveLength(0); // % is literal, not a wildcard
  });

  test('phone uniqueness is enforced by a DB index', async () => {
    const idx = await db.get(
      "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'idx_users_phone_unique'"
    );
    expect(idx).toBeTruthy();
  });
});
