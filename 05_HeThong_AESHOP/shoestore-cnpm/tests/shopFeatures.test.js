const request = require('supertest');
const { csrfAgent, csrfRequest } = require('./csrfHelper');
const app = require('../src/app');
const { getDb, closeDb } = require('../src/config/db');
const { seedDatabase, DEMO_USERS } = require('../src/config/seed');
const { loginWithOtp } = require('./otpHelper');

describe('Wishlist, verified reviews and coupons (v8)', () => {
  let db;
  let variant;
  let customerAgent;
  let secondAgent;
  let adminAgent;
  const customer = DEMO_USERS[0];
  const second = DEMO_USERS[2];
  const admin = DEMO_USERS.find((u) => u.role === 'admin');

  beforeAll(async () => {
    process.env.DB_PATH = ':memory:';
    db = await getDb(':memory:');
    await seedDatabase(db);
    variant = await db.get(
      "SELECT * FROM product_variants WHERE product_id = 'prod1' ORDER BY id ASC LIMIT 1"
    );
    await db.run('UPDATE product_variants SET stock = 50 WHERE id = ?', [variant.id]);

    customerAgent = csrfAgent(app);
    expect(
      (await loginWithOtp(customerAgent, { email: customer.email, password: customer.password }))
        .statusCode
    ).toBe(200);
    secondAgent = csrfAgent(app);
    expect(
      (await loginWithOtp(secondAgent, { email: second.email, password: second.password }))
        .statusCode
    ).toBe(200);
    adminAgent = csrfAgent(app);
    expect(
      (await loginWithOtp(adminAgent, { email: admin.email, password: admin.password })).statusCode
    ).toBe(200);
  });

  afterAll(async () => {
    await closeDb();
  });

  async function fillCart(agent, quantity = 2) {
    await agent.delete('/api/cart');
    const res = await agent
      .post('/api/cart/items')
      .send({ variantId: variant.id, quantity });
    expect(res.statusCode).toBeLessThan(300);
  }

  function orderPayload(extra = {}) {
    return {
      shippingName: 'Nguyễn Văn An',
      shippingPhone: '0901234567',
      shippingAddress: '123 Lê Trọng Tấn, Hà Nội',
      ...extra,
    };
  }

  test('wishlist requires login, toggles and lists products', async () => {
    expect((await csrfRequest(app).get('/api/wishlist')).statusCode).toBe(401);
    expect((await customerAgent.post('/api/wishlist/khong-co/toggle')).statusCode).toBe(404);

    const added = await customerAgent.post('/api/wishlist/prod3/toggle');
    expect(added.statusCode).toBe(200);
    expect(added.body.wishlisted).toBe(true);
    expect(added.body.count).toBe(1);

    const list = await customerAgent.get('/api/wishlist');
    expect(list.body.items.map((i) => i.id)).toContain('prod3');
    expect(list.body.items[0].finalPrice).toBeGreaterThan(0);

    const removed = await customerAgent.post('/api/wishlist/prod3/toggle');
    expect(removed.body.wishlisted).toBe(false);
    expect((await customerAgent.get('/api/wishlist')).body.count).toBe(0);

    // Wishlist is per-user.
    await customerAgent.post('/api/wishlist/prod3');
    expect((await secondAgent.get('/api/wishlist')).body.count).toBe(0);
    await customerAgent.delete('/api/wishlist/prod3');
  });

  test('reviews are seeded, verified-purchase only and drive product rating', async () => {
    const seeded = await csrfRequest(app).get('/api/products/prod1/reviews');
    expect(seeded.statusCode).toBe(200);
    expect(seeded.body.summary.count).toBe(1);
    expect(seeded.body.summary.average).toBe(5);
    expect(seeded.body.reviews[0].verifiedPurchase).toBe(true);
    expect(seeded.body.canReview).toBe(false); // anonymous

    const mine = await customerAgent.get('/api/products/prod1/reviews');
    expect(mine.body.canReview).toBe(true);
    expect(mine.body.myReview.rating).toBe(5);

    // Product rating comes from real reviews, not the old seed numbers.
    const product = await csrfRequest(app).get('/api/products/prod1');
    expect(product.body.product.rating).toBe(5);
    expect(product.body.product.reviews).toBe(1);
    const unreviewed = await csrfRequest(app).get('/api/products/prod4');
    expect(unreviewed.body.product.rating).toBe(0);
    expect(unreviewed.body.product.reviews).toBe(0);

    // Cannot review a product never delivered to this customer.
    const forbidden = await customerAgent
      .post('/api/products/prod4/reviews')
      .send({ rating: 5, comment: 'Chưa mua mà đánh giá' });
    expect(forbidden.statusCode).toBe(403);

    // Invalid rating rejected; valid update replaces the same review.
    expect(
      (await customerAgent.post('/api/products/prod1/reviews').send({ rating: 6 })).statusCode
    ).toBe(400);
    const updated = await customerAgent
      .post('/api/products/prod1/reviews')
      .send({ rating: 4, comment: 'Cập nhật: vẫn tốt, giao hơi chậm.' });
    expect(updated.statusCode).toBe(200);
    expect(updated.body.summary.count).toBe(1);
    expect(updated.body.summary.average).toBe(4);

    const deleted = await customerAgent.delete('/api/products/prod1/reviews/me');
    expect(deleted.body.summary.count).toBe(0);
    const recreated = await customerAgent
      .post('/api/products/prod1/reviews')
      .send({ rating: 5, comment: 'Giày đẹp, form chuẩn, đi êm cả ngày.' });
    expect(recreated.statusCode).toBe(201);
  });

  test('coupon preview uses server cart subtotal and enforces minimum', async () => {
    const publicList = await csrfRequest(app).get('/api/coupons');
    expect(publicList.body.coupons.map((c) => c.code)).toContain('WELCOME10');

    await fillCart(customerAgent, 1); // 450.000 < 500.000 minimum
    const tooSmall = await customerAgent
      .post('/api/coupons/validate')
      .send({ code: 'welcome10' });
    expect(tooSmall.statusCode).toBe(400);

    await fillCart(customerAgent, 2); // 900.000 -> 10% = 90.000
    const ok = await customerAgent.post('/api/coupons/validate').send({ code: 'WELCOME10' });
    expect(ok.statusCode).toBe(200);
    expect(ok.body.subtotal).toBe(900000);
    expect(ok.body.discountAmount).toBe(90000);
    expect(ok.body.totalAfterDiscount).toBe(810000);

    expect(
      (await customerAgent.post('/api/coupons/validate').send({ code: 'KHONGCO' })).statusCode
    ).toBe(404);
    // Client-sent discount fields are ignored: preview is server-computed.
    const forged = await customerAgent
      .post('/api/coupons/validate')
      .send({ code: 'WELCOME10', discountAmount: 900000, subtotal: 1 });
    expect(forged.body.discountAmount).toBe(90000);
  });

  test('placing an order redeems coupon once; cancelling releases it', async () => {
    await fillCart(customerAgent, 2);
    const placed = await customerAgent
      .post('/api/orders')
      .send(orderPayload({ couponCode: 'WELCOME10', shippingMethod: 'express' }));
    expect(placed.statusCode).toBe(201);
    expect(placed.body.order.subtotalAmount).toBe(900000);
    expect(placed.body.order.couponCode).toBe('WELCOME10');
    expect(placed.body.order.discountAmount).toBe(90000);
    expect(placed.body.order.totalAmount).toBe(900000 - 90000 + 30000);

    // Same customer cannot reuse it while the order stands.
    await fillCart(customerAgent, 2);
    const reuse = await customerAgent
      .post('/api/orders')
      .send(orderPayload({ couponCode: 'WELCOME10' }));
    expect(reuse.statusCode).toBe(400);

    // Cancelling releases the use, then it works again.
    const cancelled = await customerAgent.post(`/api/orders/${placed.body.order.id}/cancel`);
    expect(cancelled.statusCode).toBe(200);
    const preview = await customerAgent
      .post('/api/coupons/validate')
      .send({ code: 'WELCOME10' });
    expect(preview.statusCode).toBe(200);

    const row = await db.get("SELECT used_count FROM coupons WHERE code = 'WELCOME10'");
    expect(row.used_count).toBe(0);
  });

  test('admin manages coupons; customers cannot; expired/limited coupons fail', async () => {
    expect(
      (await customerAgent.post('/api/admin/coupons').send({ code: 'HACK10', discountValue: 10 }))
        .statusCode
    ).toBe(403);

    const created = await adminAgent.post('/api/admin/coupons').send({
      code: 'test20',
      description: 'Giảm 20% tối đa 100k',
      discountType: 'percent',
      discountValue: 20,
      minSubtotal: 0,
      maxDiscount: 100000,
      usageLimit: 1,
      perUserLimit: 1,
    });
    expect(created.statusCode).toBe(201);
    expect(created.body.coupon.code).toBe('TEST20');

    expect(
      (
        await adminAgent.post('/api/admin/coupons').send({
          code: 'TEST20',
          discountType: 'percent',
          discountValue: 5,
        })
      ).statusCode
    ).toBe(409);
    expect(
      (
        await adminAgent.post('/api/admin/coupons').send({
          code: 'QUA100',
          discountType: 'percent',
          discountValue: 100,
        })
      ).statusCode
    ).toBe(400);

    // First customer consumes the single use (20% of 900k capped at 100k).
    await fillCart(customerAgent, 2);
    const placed = await customerAgent
      .post('/api/orders')
      .send(orderPayload({ couponCode: 'TEST20' }));
    expect(placed.statusCode).toBe(201);
    expect(placed.body.order.discountAmount).toBe(100000);

    // Second customer hits the global usage limit.
    await fillCart(secondAgent, 2);
    const limited = await secondAgent
      .post('/api/orders')
      .send(orderPayload({ couponCode: 'TEST20' }));
    expect(limited.statusCode).toBe(400);

    // Toggling off hides it from the public list and blocks validation.
    const toggled = await adminAgent.patch(
      `/api/admin/coupons/${created.body.coupon.id}/toggle`
    );
    expect(toggled.body.coupon.isActive).toBe(false);
    const publicList = await csrfRequest(app).get('/api/coupons');
    expect(publicList.body.coupons.map((c) => c.code)).not.toContain('TEST20');

    // Expired coupon cannot be applied.
    await adminAgent.post('/api/admin/coupons').send({
      code: 'HETHAN',
      discountType: 'fixed',
      discountValue: 10000,
      expiresAt: '2020-01-01T00:00:00',
    });
    const expired = await secondAgent.post('/api/coupons/validate').send({ code: 'HETHAN' });
    expect(expired.statusCode).toBe(400);
  });
});
