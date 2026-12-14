const request = require('supertest');
const { csrfAgent, csrfRequest } = require('./csrfHelper');
const app = require('../src/app');
const { getDb, closeDb } = require('../src/config/db');
const { seedDatabase } = require('../src/config/seed');

describe('AESHOP Foundation Smoke Tests', () => {
  beforeAll(async () => {
    process.env.DB_PATH = ':memory:';
    const db = await getDb(':memory:');
    await seedDatabase(db);
  });

  afterAll(async () => {
    await closeDb();
  });

  test('GET /health returns 200 ok', async () => {
    const res = await csrfRequest(app).get('/health');
    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  test('Database seed creates users, products, and variants', async () => {
    const db = await getDb();
    const userCount = (await db.get('SELECT COUNT(*) AS cnt FROM users')).cnt;
    const productCount = (await db.get('SELECT COUNT(*) AS cnt FROM products')).cnt;
    const variantCount = (await db.get('SELECT COUNT(*) AS cnt FROM product_variants')).cnt;
    expect(userCount).toBeGreaterThanOrEqual(2);
    expect(productCount).toBeGreaterThan(0);
    expect(variantCount).toBeGreaterThan(0);
  });
});
