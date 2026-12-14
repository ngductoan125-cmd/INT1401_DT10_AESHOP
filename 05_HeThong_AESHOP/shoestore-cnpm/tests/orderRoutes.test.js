const express = require('express');
const session = require('express-session');
const request = require('supertest');
const { csrfAgent, csrfRequest } = require('./csrfHelper');
const { getDb, closeDb } = require('../src/config/db');
const { seedDatabase } = require('../src/config/seed');
const cartRoutes = require('../src/routes/cartRoutes');
const orderRoutes = require('../src/routes/orderRoutes');

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(
    session({
      secret: 'test-secret',
      resave: false,
      saveUninitialized: false,
    })
  );
  // Test-only session helper (avoids dependency on authRoutes/app.js)
  app.post('/__test/login', (req, res) => {
    req.session.user = req.body;
    res.json({ ok: true });
  });
  app.use(cartRoutes);
  app.use(orderRoutes);
  return app;
}

describe('Cart & Order Routes Integration Tests', () => {
  let app;
  let db;
  let customerUser;
  let adminUser;
  let variantA;
  let variantB;

  beforeAll(async () => {
    process.env.DB_PATH = ':memory:';
    db = await getDb(':memory:');
    await seedDatabase(db);

    customerUser = await db.get("SELECT id, email, username, role FROM users WHERE role = 'customer' LIMIT 1");
    adminUser = await db.get("SELECT id, email, username, role FROM users WHERE role = 'admin' LIMIT 1");

    const variants = await db.all('SELECT * FROM product_variants ORDER BY id ASC LIMIT 2');
    variantA = variants[0];
    variantB = variants[1];

    // Set known stock levels for deterministic assertions
    await db.run('UPDATE product_variants SET stock = 3 WHERE id = ?', [variantA.id]);
    await db.run('UPDATE product_variants SET stock = 1 WHERE id = ?', [variantB.id]);

    app = createTestApp();
  });

  afterAll(async () => {
    await closeDb();
  });

  async function loginAs(user) {
    const agent = csrfAgent(app);
    await agent.post('/__test/login').send(user);
    return agent;
  }

  describe('Auth & RBAC guards', () => {
    test('rejects unauthenticated requests with 401', async () => {
      const resCart = await csrfRequest(app).get('/api/cart');
      expect(resCart.statusCode).toBe(401);

      const resOrders = await csrfRequest(app).get('/api/orders/my');
      expect(resOrders.statusCode).toBe(401);

      const resAdmin = await csrfRequest(app).get('/api/admin/orders');
      expect(resAdmin.statusCode).toBe(401);
    });

    test('rejects non-admin user on admin routes with 403', async () => {
      const customer = await loginAs(customerUser);
      const resOrders = await customer.get('/api/admin/orders');
      expect(resOrders.statusCode).toBe(403);

      const resStats = await customer.get('/api/admin/stats');
      expect(resStats.statusCode).toBe(403);
    });
  });

  describe('US04: Cart API', () => {
    test('GET /api/cart returns empty cart initially', async () => {
      const customer = await loginAs(customerUser);
      const res = await customer.get('/api/cart');
      expect(res.statusCode).toBe(200);
      expect(res.body.items).toEqual([]);
      expect(res.body.subtotal).toBe(0);
    });

    test('POST /api/cart/items rejects when requested quantity exceeds stock', async () => {
      const customer = await loginAs(customerUser);
      const res = await customer
        .post('/api/cart/items')
        .send({ variantId: variantB.id, quantity: 2 });

      expect(res.statusCode).toBe(400);
      expect(res.body.message).toBe('Không đủ hàng');
    });

    test('POST, PUT, DELETE /api/cart/items and DELETE /api/cart work end-to-end', async () => {
      const customer = await loginAs(customerUser);

      // Add item
      const addRes = await customer
        .post('/api/cart/items')
        .send({ variantId: variantA.id, quantity: 1 });
      expect(addRes.statusCode).toBe(201);
      expect(addRes.body.items).toHaveLength(1);
      const itemId = addRes.body.items[0].id;

      // Update item quantity
      const putRes = await customer
        .put(`/api/cart/items/${itemId}`)
        .send({ quantity: 2 });
      expect(putRes.statusCode).toBe(200);
      expect(putRes.body.items[0].quantity).toBe(2);

      // Update beyond stock -> 400
      const overRes = await customer
        .put(`/api/cart/items/${itemId}`)
        .send({ quantity: 99 });
      expect(overRes.statusCode).toBe(400);
      expect(overRes.body.message).toBe('Không đủ hàng');

      // Delete item
      const delItemRes = await customer.delete(`/api/cart/items/${itemId}`);
      expect(delItemRes.statusCode).toBe(200);
      expect(delItemRes.body.items).toHaveLength(0);

      // Add again and clear whole cart
      await customer.post('/api/cart/items').send({ variantId: variantA.id, quantity: 1 });
      const clearRes = await customer.delete('/api/cart');
      expect(clearRes.statusCode).toBe(200);
      expect(clearRes.body.items).toHaveLength(0);
    });
  });

  describe('US05 & US08: Place COD Order & Cancel Order', () => {
    test('POST /api/orders rejects empty cart with "Giỏ hàng trống"', async () => {
      const customer = await loginAs(customerUser);
      const res = await customer.post('/api/orders').send({
        shippingName: 'Nguyễn Văn An',
        shippingPhone: '0901234567',
        shippingAddress: '123 Lê Trọng Tấn, Hà Nội',
      });
      expect(res.statusCode).toBe(400);
      expect(res.body.message).toBe('Giỏ hàng trống');
    });

    test('POST /api/orders creates pending COD order, decrements stock, clears cart', async () => {
      const customer = await loginAs(customerUser);
      await customer.post('/api/cart/items').send({ variantId: variantA.id, quantity: 1 });

      const orderRes = await customer.post('/api/orders').send({
        shippingName: 'Nguyễn Văn An',
        shippingPhone: '0901234567',
        shippingAddress: '123 Lê Trọng Tấn, Hà Nội',
        shippingFee: 30000,
      });

      expect(orderRes.statusCode).toBe(201);
      expect(orderRes.body.order.status).toBe('pending');
      expect(orderRes.body.order.paymentMethod).toBe('cod');
      expect(orderRes.body.order.items).toHaveLength(1);

      // Stock decremented from 3 to 2
      const updatedVariant = await db.get('SELECT stock FROM product_variants WHERE id = ?', [
        variantA.id,
      ]);
      expect(updatedVariant.stock).toBe(2);

      // Cart cleared
      const cartRes = await customer.get('/api/cart');
      expect(cartRes.body.items).toHaveLength(0);
    });

    test('POST /api/orders rejects "Không đủ hàng" if stock dropped before checkout', async () => {
      const customer = await loginAs(customerUser);
      await customer.post('/api/cart/items').send({ variantId: variantB.id, quantity: 1 });

      // Simulate concurrent purchase draining variantB stock to 0
      await db.run('UPDATE product_variants SET stock = 0 WHERE id = ?', [variantB.id]);

      const res = await customer.post('/api/orders').send({
        shippingName: 'Nguyễn Văn An',
        shippingPhone: '0901234567',
        shippingAddress: '123 Lê Trọng Tấn, Hà Nội',
      });
      expect(res.statusCode).toBe(400);
      expect(res.body.message).toBe('Không đủ hàng');

      await customer.delete('/api/cart');
      await db.run('UPDATE product_variants SET stock = 1 WHERE id = ?', [variantB.id]);
    });

    test('GET /api/orders/my and POST /api/orders/:id/cancel restore stock', async () => {
      const customer = await loginAs(customerUser);
      const myRes = await customer.get('/api/orders/my');
      expect(myRes.statusCode).toBe(200);
      expect(myRes.body.orders.length).toBeGreaterThanOrEqual(1);

      const pendingOrder = myRes.body.orders[0];
      const cancelRes = await customer.post(`/api/orders/${pendingOrder.id}/cancel`);
      expect(cancelRes.statusCode).toBe(200);
      expect(cancelRes.body.order.status).toBe('cancelled');

      // Stock restored from 2 back to 3
      const restoredVariant = await db.get('SELECT stock FROM product_variants WHERE id = ?', [
        variantA.id,
      ]);
      expect(restoredVariant.stock).toBe(3);
    });
  });

  describe('US07 & US09: Admin Order Management & Stats', () => {
    let activeOrderId;

    beforeAll(async () => {
      const customer = await loginAs(customerUser);
      await customer.post('/api/cart/items').send({ variantId: variantA.id, quantity: 1 });
      const res = await customer.post('/api/orders').send({
        shippingName: 'Nguyễn Văn An',
        shippingPhone: '0901234567',
        shippingAddress: '123 Lê Trọng Tấn, Hà Nội',
      });
      activeOrderId = res.body.order.id;
    });

    test('GET /api/admin/orders lists all orders', async () => {
      const admin = await loginAs(adminUser);
      const res = await admin.get('/api/admin/orders');
      expect(res.statusCode).toBe(200);
      expect(res.body.orders.length).toBeGreaterThanOrEqual(2);
    });

    test('PATCH /api/admin/orders/:id/status transitions pending -> shipping -> delivered and rejects delivered -> pending', async () => {
      const admin = await loginAs(adminUser);

      const shipRes = await admin
        .patch(`/api/admin/orders/${activeOrderId}/status`)
        .send({ status: 'shipping' });
      expect(shipRes.statusCode).toBe(200);
      expect(shipRes.body.order.status).toBe('shipping');

      const delivRes = await admin
        .patch(`/api/admin/orders/${activeOrderId}/status`)
        .send({ status: 'delivered' });
      expect(delivRes.statusCode).toBe(200);
      expect(delivRes.body.order.status).toBe('delivered');

      const invalidRes = await admin
        .patch(`/api/admin/orders/${activeOrderId}/status`)
        .send({ status: 'pending' });
      expect(invalidRes.statusCode).toBe(400);
      expect(invalidRes.body.message).toBe('Chuyển trạng thái không hợp lệ');
    });

    test('GET /api/admin/stats returns revenue of non-cancelled orders, statusCounts, and topProducts', async () => {
      const admin = await loginAs(adminUser);
      const res = await admin.get('/api/admin/stats');

      expect(res.statusCode).toBe(200);
      expect(res.body.totalRevenue).toBeGreaterThan(0);
      expect(res.body.statusCounts).toMatchObject({
        delivered: expect.any(Number),
        cancelled: expect.any(Number),
      });
      expect(Array.isArray(res.body.topProducts)).toBe(true);
      expect(res.body.topProducts.length).toBeGreaterThanOrEqual(1);
    });
  });
});
