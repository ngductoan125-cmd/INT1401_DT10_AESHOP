const request = require('supertest');
const { csrfAgent, csrfRequest } = require('./csrfHelper');
const app = require('../src/app');
const { getDb, closeDb } = require('../src/config/db');
const { seedDatabase, DEMO_USERS } = require('../src/config/seed');
const { loginWithOtp, getLastDevOtp } = require('./otpHelper');
const paymentService = require('../src/services/PaymentService');

describe('OTP, phone, profile and payments (v5)', () => {
  let db;
  let variant;
  let customerAgent;
  let adminAgent;
  const customer = DEMO_USERS.find((u) => u.role === 'customer');
  const admin = DEMO_USERS.find((u) => u.role === 'admin');

  beforeAll(async () => {
    process.env.DB_PATH = ':memory:';
    process.env.BANK_BIN = '970436';
    process.env.BANK_NAME = 'Vietcombank';
    process.env.BANK_ACCOUNT = '0123456789';
    process.env.BANK_ACCOUNT_NAME = 'AESHOP';
    db = await getDb(':memory:');
    await seedDatabase(db);
    variant = await db.get('SELECT * FROM product_variants WHERE stock > 0 ORDER BY id ASC LIMIT 1');
    await db.run('UPDATE product_variants SET stock = 50 WHERE id = ?', [variant.id]);

    customerAgent = csrfAgent(app);
    const c = await loginWithOtp(customerAgent, { email: customer.email, password: customer.password });
    expect(c.statusCode).toBe(200);
    adminAgent = csrfAgent(app);
    const a = await loginWithOtp(adminAgent, { email: admin.email, password: admin.password });
    expect(a.statusCode).toBe(200);
    expect(a.body.user.role).toBe('admin');
  });

  afterAll(async () => {
    delete process.env.BANK_BIN;
    delete process.env.BANK_NAME;
    delete process.env.BANK_ACCOUNT;
    delete process.env.BANK_ACCOUNT_NAME;
    await closeDb();
  });

  async function placeOrder(agent, extra = {}) {
    await agent.delete('/api/cart');
    await agent.post('/api/cart/items').send({ variantId: variant.id, quantity: 1 });
    return agent.post('/api/orders').send({
      shippingName: 'Nguyễn Văn An',
      shippingPhone: '0901234567',
      shippingAddress: '123 Lê Trọng Tấn, Hà Nội',
      ...extra,
    });
  }

  test('register enforces exactly 10-digit phone starting with 0', async () => {
    for (const phone of ['090123456', '09012345678', '1901234567', '09012345ab', '']) {
      const res = await csrfRequest(app).post('/api/auth/register').send({
        email: `phone${phone.length}${Math.random()}@example.com`,
        username: `u${Date.now()}${Math.floor(Math.random() * 1e6)}`,
        password: 'Password123!',
        fullname: 'Phone Test',
        phone,
      });
      expect(res.statusCode).toBe(400);
    }
  });

  test('register -> OTP verify activates session; duplicate phone rejected', async () => {
    const agent = csrfAgent(app);
    const res = await agent.post('/api/auth/register').send({
      email: 'newuser@example.com',
      username: 'newuser1',
      password: 'Password123!',
      fullname: 'Người Dùng Mới',
      phone: '0987654321',
      address: '1 Đường A', ward: 'Phường 1', district: 'Quận 1', province: 'TP. Hồ Chí Minh',
      dob: '2001-01-15', gender: 'female',
    });
    expect(res.statusCode).toBe(201);
    expect(res.body.requiresOtp).toBe(true);

    const meBefore = await agent.get('/api/auth/me');
    expect(meBefore.statusCode).toBe(401);

    const verify = await agent.post('/api/auth/otp/verify').send({
      email: 'newuser@example.com', purpose: 'register',
      code: getLastDevOtp('newuser@example.com', 'register'),
    });
    expect(verify.statusCode).toBe(200);
    expect(verify.body.user.emailVerified).toBe(true);
    expect(verify.body.user.fullAddress).toContain('TP. Hồ Chí Minh');

    const dupPhone = await csrfRequest(app).post('/api/auth/register').send({
      email: 'another@example.com', username: 'another1', password: 'Password123!',
      fullname: 'Another', phone: '0987654321',
    });
    expect(dupPhone.statusCode).toBe(409);
  });

  test('expired OTP is rejected and resend issues a working code', async () => {
    const agent = csrfAgent(app);
    await agent.post('/api/auth/register').send({
      email: 'expire@example.com', username: 'expire1', password: 'Password123!',
      fullname: 'Expire Test', phone: '0971112222',
    });
    const oldCode = getLastDevOtp('expire@example.com', 'register');
    await db.run(
      "UPDATE otp_codes SET expires_at = datetime('now', '-1 minute') WHERE email = ? AND purpose = 'register'",
      ['expire@example.com']
    );
    const expired = await agent.post('/api/auth/otp/verify').send({
      email: 'expire@example.com', purpose: 'register', code: oldCode,
    });
    expect(expired.statusCode).toBe(400);
    expect(expired.body.error).toMatch(/hết hạn/);

    const resend = await agent.post('/api/auth/otp/resend').send({
      email: 'expire@example.com', purpose: 'register',
    });
    expect(resend.statusCode).toBe(200);
    const verify = await agent.post('/api/auth/otp/verify').send({
      email: 'expire@example.com', purpose: 'register',
      code: getLastDevOtp('expire@example.com', 'register'),
    });
    expect(verify.statusCode).toBe(200);
  });

  test('profile update validates phone/dob', async () => {
    const badPhone = await customerAgent.put('/api/auth/profile').send({
      fullname: 'Nguyễn Văn An', phone: '12345',
    });
    expect(badPhone.statusCode).toBe(400);

    const badDob = await customerAgent.put('/api/auth/profile').send({
      fullname: 'Nguyễn Văn An', phone: customer.phone, dob: '2999-01-01',
    });
    expect(badDob.statusCode).toBe(400);

    const ok = await customerAgent.put('/api/auth/profile').send({
      fullname: 'Nguyễn Văn An', phone: customer.phone, dob: '1998-05-12', gender: 'male',
      address: '123 Đường Lê Trọng Tấn', ward: 'Đại Kim', district: 'Hoàng Mai', province: 'Hà Nội',
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.body.user.province).toBe('Hà Nội');

  });

  test('admin customers list is admin-only', async () => {
    const forbidden = await customerAgent.get('/api/auth/admin/customers');
    expect(forbidden.statusCode).toBe(403);
    const ok = await adminAgent.get('/api/auth/admin/customers');
    expect(ok.statusCode).toBe(200);
    expect(ok.body.customers.length).toBeGreaterThanOrEqual(3);
    expect(ok.body.customers[0].password_hash).toBeUndefined();
  });

  test('VietQR payload contains amount/note and a valid CRC', () => {
    const payload = paymentService.buildVietQrPayload({
      bankBin: '970436', accountNumber: '0123456789', amount: 450000, note: 'AESHOP99',
    });
    expect(payload).toContain('A000000727');
    expect(payload).toContain('970436');
    expect(payload).toContain('450000');
    expect(payload).toContain('AESHOP99');
    const body = payload.slice(0, -4);
    expect(payload.slice(-4)).toBe(paymentService.crc16Ccitt(body));
    expect(paymentService.luhnValid('4242424242424242')).toBe(true);
    expect(paymentService.luhnValid('4242424242424241')).toBe(false);
  });

  test('bank transfer order: QR info, customer confirms, admin marks paid', async () => {
    const res = await placeOrder(customerAgent, { paymentMethod: 'bank_transfer' });
    expect(res.statusCode).toBe(201);
    expect(res.body.order.paymentStatus).toBe('unpaid');
    expect(res.body.paymentInfo.bank.accountNumber).toBe('0123456789');
    expect(res.body.paymentInfo.note).toBe(`AESHOP${res.body.order.id}`);
    expect(res.body.paymentInfo.qrDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(res.body.paymentInfo.qrPayload).toContain(String(res.body.order.totalAmount));

    const orderId = res.body.order.id;
    const confirm = await customerAgent.post(`/api/orders/${orderId}/payment/confirm`);
    expect(confirm.statusCode).toBe(200);
    expect(confirm.body.order.paymentStatus).toBe('pending');

    const forbidden = await customerAgent.patch(`/api/admin/orders/${orderId}/payment`)
      .send({ paymentStatus: 'paid' });
    expect(forbidden.statusCode).toBe(403);

    const paid = await adminAgent.patch(`/api/admin/orders/${orderId}/payment`)
      .send({ paymentStatus: 'paid' });
    expect(paid.statusCode).toBe(200);
    expect(paid.body.order.paymentStatus).toBe('paid');
    expect(paid.body.order.paidAt).toBeTruthy();
  });

  test('test-mode card: success stores only last4, decline creates no order', async () => {
    const okRes = await placeOrder(customerAgent, {
      paymentMethod: 'card',
      card: { number: '4242 4242 4242 4242', holder: 'NGUYEN VAN AN', expiry: '12/30', cvv: '123' },
    });
    expect(okRes.statusCode).toBe(201);
    expect(okRes.body.order.paymentStatus).toBe('paid');
    expect(okRes.body.order.paymentDetail).toContain('4242');
    const row = await db.get('SELECT * FROM orders WHERE id = ?', [okRes.body.order.id]);
    expect(JSON.stringify(row)).not.toContain('4242424242424242');

    const badCard = await placeOrder(customerAgent, {
      paymentMethod: 'card',
      card: { number: '4242424242424241', holder: 'A', expiry: '12/30', cvv: '123' },
    });
    expect(badCard.statusCode).toBe(400);

    // Declined test card: placement is rejected, no order/stock/coupon used.
    const ordersBefore = (await db.get('SELECT COUNT(*) AS cnt FROM orders')).cnt;
    const declined = await placeOrder(customerAgent, {
      paymentMethod: 'card',
      card: { number: '4000000000000002', holder: 'NGUYEN VAN AN', expiry: '12/30', cvv: '123' },
    });
    expect(declined.statusCode).toBe(402);
    expect((await db.get('SELECT COUNT(*) AS cnt FROM orders')).cnt).toBe(ordersBefore);
  });

  test('demo wallet order confirms to paid; cancelling a paid order refunds', async () => {
    const res = await placeOrder(customerAgent, { paymentMethod: 'momo' });
    expect(res.statusCode).toBe(201);
    expect(res.body.paymentInfo.qrDataUrl).toMatch(/^data:image\/png;base64,/);
    const confirm = await customerAgent.post(`/api/orders/${res.body.order.id}/payment/confirm`);
    expect(confirm.body.order.paymentStatus).toBe('paid');

    const cancel = await customerAgent.post(`/api/orders/${res.body.order.id}/cancel`);
    expect(cancel.statusCode).toBe(200);
    expect(cancel.body.order.status).toBe('cancelled');
    expect(cancel.body.order.paymentStatus).toBe('refunded');
  });

  test('COD order becomes paid when delivered', async () => {
    const res = await placeOrder(customerAgent, { paymentMethod: 'cod' });
    const id = res.body.order.id;
    expect(res.body.order.paymentStatus).toBe('unpaid');
    await adminAgent.patch(`/api/admin/orders/${id}/status`).send({ status: 'shipping' });
    const delivered = await adminAgent.patch(`/api/admin/orders/${id}/status`).send({ status: 'delivered' });
    expect(delivered.body.order.paymentStatus).toBe('paid');
  });

  test('forgot password via OTP resets password', async () => {
    const agent = csrfAgent(app);
    const forgot = await agent.post('/api/auth/forgot-password').send({ email: 'newuser@example.com' });
    expect(forgot.statusCode).toBe(200);
    const reset = await agent.post('/api/auth/reset-password').send({
      email: 'newuser@example.com',
      code: getLastDevOtp('newuser@example.com', 'reset'),
      newPassword: 'ResetPassword123!',
    });
    expect(reset.statusCode).toBe(200);
    const login = await loginWithOtp(agent, { email: 'newuser@example.com', password: 'ResetPassword123!' });
    expect(login.statusCode).toBe(200);
  });

  test('bank transfer without configured account falls back to demo bank so checkout can complete', async () => {
    const saved = { ...process.env };
    delete process.env.BANK_BIN;
    delete process.env.BANK_NAME;
    delete process.env.BANK_ACCOUNT;
    delete process.env.BANK_ACCOUNT_NAME;
    try {
      const info = await paymentService.buildPaymentInfo({
        id: 99, paymentMethod: 'bank_transfer', paymentStatus: 'unpaid',
        totalAmount: 450000, paymentNote: 'AESHOP99',
      });
      expect(info.bank).toBeTruthy();
      expect(info.bank.demo).toBe(true);
      expect(info.qrDataUrl).toMatch(/^data:image\/png/);
      expect(info.qrPayload).toContain('DEMO');
      const cfg = await csrfRequest(app).get('/api/payment/config');
      expect(cfg.body.bank.demo).toBe(true);
    } finally {
      process.env.BANK_BIN = saved.BANK_BIN;
      process.env.BANK_NAME = saved.BANK_NAME;
      process.env.BANK_ACCOUNT = saved.BANK_ACCOUNT;
      process.env.BANK_ACCOUNT_NAME = saved.BANK_ACCOUNT_NAME;
    }
  });
});
