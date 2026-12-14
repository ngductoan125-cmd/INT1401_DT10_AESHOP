const express = require('express');
const session = require('express-session');
const request = require('supertest');
const { csrfAgent, csrfRequest } = require('./csrfHelper');
const bcrypt = require('bcrypt');
const { getDb, closeDb } = require('../src/config/db');
const authRoutes = require('../src/routes/authRoutes');
const productRoutes = require('../src/routes/productRoutes');
const { loginWithOtp } = require('./otpHelper');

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
  app.use('/api/auth', authRoutes);
  app.use('/api', productRoutes);
  return app;
}

describe('Products & Admin Stock API (US02, US03, US06)', () => {
  let app;

  beforeAll(async () => {
    await closeDb();
    const db = await getDb(':memory:');
    app = createTestApp();

    const customerHash = await bcrypt.hash('Customer123!', 10);
    const adminHash = await bcrypt.hash('Admin123!', 10);

    await db.run(
      `INSERT INTO users (email, username, password_hash, fullname, role) VALUES (?, ?, ?, ?, ?)`,
      ['cust@test.com', 'cust1', customerHash, 'Customer One', 'customer']
    );
    await db.run(
      `INSERT INTO users (email, username, password_hash, fullname, role) VALUES (?, ?, ?, ?, ?)`,
      ['admin@test.com', 'admin1', adminHash, 'Admin One', 'admin']
    );

    // Seed products
    await db.run(
      `INSERT INTO products (id, name, brand, price, discount, final_price, image, description, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ['p1', 'Nike Air Force 1', 'NIKE', 1000000, 10, 900000, '/img/nike1.jpg', 'Classic AF1', 1]
    );
    await db.run(
      `INSERT INTO products (id, name, brand, price, discount, final_price, image, description, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ['p2', 'Adidas Ultraboost', 'ADIDAS', 1500000, 0, 1500000, '/img/adi1.jpg', 'Running shoe', 1]
    );
    await db.run(
      `INSERT INTO products (id, name, brand, price, discount, final_price, image, description, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ['p3', 'Hidden Puma Suede', 'PUMA', 700000, 0, 700000, '/img/puma1.jpg', 'Hidden item', 0]
    );

    await db.run(
      `INSERT INTO product_variants (product_id, size, color, stock) VALUES (?, ?, ?, ?)`,
      ['p1', 41, 'White', 5]
    );
    await db.run(
      `INSERT INTO product_variants (product_id, size, color, stock) VALUES (?, ?, ?, ?)`,
      ['p1', 42, 'Black', 3]
    );
    await db.run(
      `INSERT INTO product_variants (product_id, size, color, stock) VALUES (?, ?, ?, ?)`,
      ['p2', 42, 'White', 4]
    );
    await db.run(
      `INSERT INTO product_variants (product_id, size, color, stock) VALUES (?, ?, ?, ?)`,
      ['p3', 40, 'Red', 2]
    );
  });

  afterAll(async () => {
    await closeDb();
  });

  test('GET /api/products returns active products with sizes, colors, and totalStock', async () => {
    const res = await csrfRequest(app).get('/api/products');
    expect(res.statusCode).toBe(200);
    expect(res.body.products).toHaveLength(2);

    const p1 = res.body.products.find((p) => p.id === 'p1');
    expect(p1.sizes).toEqual([41, 42]);
    expect(p1.colors).toEqual(['Black', 'White']);
    expect(p1.totalStock).toBe(8);
  });

  test('GET /api/products supports brand, size, minPrice, maxPrice, and q filters', async () => {
    const byBrand = await csrfRequest(app).get('/api/products?brand=nike');
    expect(byBrand.statusCode).toBe(200);
    expect(byBrand.body.products.map((p) => p.id)).toEqual(['p1']);

    const bySize = await csrfRequest(app).get('/api/products?size=41');
    expect(bySize.statusCode).toBe(200);
    expect(bySize.body.products.map((p) => p.id)).toEqual(['p1']);

    const byPrice = await csrfRequest(app).get('/api/products?minPrice=1000000&maxPrice=1600000');
    expect(byPrice.statusCode).toBe(200);
    expect(byPrice.body.products.map((p) => p.id)).toEqual(['p2']);

    const bySearch = await csrfRequest(app).get('/api/products?q=Ultraboost');
    expect(bySearch.statusCode).toBe(200);
    expect(bySearch.body.products.map((p) => p.id)).toEqual(['p2']);
  });

  test('GET /api/products?includeInactive=true is ignored for non-admin and honored for admin', async () => {
    const anonRes = await csrfRequest(app).get('/api/products?includeInactive=true');
    expect(anonRes.statusCode).toBe(200);
    expect(anonRes.body.products).toHaveLength(2);

    const adminAgent = csrfAgent(app);
    await loginWithOtp(adminAgent, {
      username: 'admin1',
      password: 'Admin123!',
    });

    const adminRes = await adminAgent.get('/api/products?includeInactive=true');
    expect(adminRes.statusCode).toBe(200);
    expect(adminRes.body.products).toHaveLength(3);
  });

  test('GET /api/products/:id returns product details + variants, and hides inactive products from non-admins', async () => {
    const res = await csrfRequest(app).get('/api/products/p1');
    expect(res.statusCode).toBe(200);
    expect(res.body.product.id).toBe('p1');
    expect(res.body.product.variants).toHaveLength(2);
    expect(res.body.product.variants[0]).toEqual(
      expect.objectContaining({
        id: expect.any(Number),
        size: expect.any(Number),
        color: expect.any(String),
        stock: expect.any(Number),
      })
    );

    const hiddenRes = await csrfRequest(app).get('/api/products/p3');
    expect(hiddenRes.statusCode).toBe(404);

    const notFound = await csrfRequest(app).get('/api/products/does-not-exist');
    expect(notFound.statusCode).toBe(404);
  });

  test('Admin endpoints reject unauthenticated (401) and non-admin (403) requests', async () => {
    const anonRes = await csrfRequest(app).post('/api/admin/products').send({
      name: 'New Shoe',
      brand: 'NIKE',
      price: 500000,
    });
    expect(anonRes.statusCode).toBe(401);

    const custAgent = csrfAgent(app);
    await loginWithOtp(custAgent, {
      username: 'cust1',
      password: 'Customer123!',
    });
    const custRes = await custAgent.post('/api/admin/products').send({
      name: 'New Shoe',
      brand: 'NIKE',
      price: 500000,
    });
    expect(custRes.statusCode).toBe(403);
  });

  test('Admin can create, update, toggle product, upsert variants, and update variant stock (US06)', async () => {
    const adminAgent = csrfAgent(app);
    await loginWithOtp(adminAgent, {
      username: 'admin1',
      password: 'Admin123!',
    });

    // 1. Create product with initial variants
    const createRes = await adminAgent.post('/api/admin/products').send({
      id: 'p_new',
      name: 'Vans Old Skool',
      brand: 'VANS',
      price: 1000000,
      discount: 20,
      image: '/img/vans.jpg',
      description: 'Skate shoe',
      variants: [
        { size: 40, color: 'Black', stock: 10 },
        { size: 41, color: 'White', stock: 5 },
      ],
    });
    expect(createRes.statusCode).toBe(201);
    expect(createRes.body.product.id).toBe('p_new');
    expect(createRes.body.product.finalPrice).toBe(800000);
    expect(createRes.body.product.variants).toHaveLength(2);

    // 2. Update product fields
    const updateRes = await adminAgent.put('/api/admin/products/p_new').send({
      name: 'Vans Old Skool Pro',
      price: 1200000,
      discount: 10,
    });
    expect(updateRes.statusCode).toBe(200);
    expect(updateRes.body.product.name).toBe('Vans Old Skool Pro');
    expect(updateRes.body.product.finalPrice).toBe(1080000);

    // 3. Toggle is_active (true -> false -> true)
    const toggleOff = await adminAgent.patch('/api/admin/products/p_new/toggle');
    expect(toggleOff.statusCode).toBe(200);
    expect(toggleOff.body.product.isActive).toBe(false);

    const publicAfterHide = await csrfRequest(app).get('/api/products/p_new');
    expect(publicAfterHide.statusCode).toBe(404);

    const toggleOn = await adminAgent.patch('/api/admin/products/p_new/toggle');
    expect(toggleOn.statusCode).toBe(200);
    expect(toggleOn.body.product.isActive).toBe(true);

    // 4. Add & upsert variant
    const addVariant = await adminAgent.post('/api/admin/products/p_new/variants').send({
      size: 42,
      color: 'Navy',
      stock: 7,
    });
    expect(addVariant.statusCode).toBe(200);
    expect(addVariant.body.variant.stock).toBe(7);

    const upsertVariant = await adminAgent.post('/api/admin/products/p_new/variants').send({
      size: 42,
      color: 'Navy',
      stock: 15,
    });
    expect(upsertVariant.statusCode).toBe(200);
    expect(upsertVariant.body.variant.id).toBe(addVariant.body.variant.id);
    expect(upsertVariant.body.variant.stock).toBe(15);

    // 5. Update variant stock (valid & invalid)
    const badStock = await adminAgent
      .put(`/api/admin/variants/${addVariant.body.variant.id}/stock`)
      .send({ stock: -5 });
    expect(badStock.statusCode).toBe(400);

    const goodStock = await adminAgent
      .put(`/api/admin/variants/${addVariant.body.variant.id}/stock`)
      .send({ stock: 0 });
    expect(goodStock.statusCode).toBe(200);
    expect(goodStock.body.variant.stock).toBe(0);
  });
});
