const request = require('supertest');
const { csrfAgent, csrfRequest } = require('./csrfHelper');
const app = require('../src/app');
const { getDb, closeDb } = require('../src/config/db');
const { seedDatabase } = require('../src/config/seed');

describe('CSRF protection and per-IP rate limiting', () => {
  beforeAll(async () => {
    const db = await getDb(':memory:');
    await seedDatabase(db);
  });

  afterAll(async () => {
    await closeDb();
  });

  test('GET response sets a csrfToken cookie for the frontend', async () => {
    const res = await request(app).get('/health');
    const cookies = res.headers['set-cookie'] || [];
    expect(cookies.some((c) => c.startsWith('csrfToken='))).toBe(true);
  });

  test('state-changing request without CSRF token is rejected with 403', async () => {
    const res = await request(app)
      .post('/api/cart/items')
      .send({ variantId: 1, quantity: 1 });
    expect(res.statusCode).toBe(403);
  });

  test('state-changing request with a wrong CSRF token is rejected with 403', async () => {
    const res = await request(app)
      .post('/api/cart/items')
      .set('Cookie', 'csrfToken=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')
      .set('x-csrf-token', 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb')
      .send({ variantId: 1, quantity: 1 });
    expect(res.statusCode).toBe(403);
  });

  test('state-changing request with matching CSRF token passes the check', async () => {
    const agent = csrfAgent(app);
    const res = await agent.post('/api/cart/items').send({ variantId: 1, quantity: 1 });
    expect(res.statusCode).not.toBe(403);
  });

  test('registration is rate limited per IP after 10 attempts in 15 minutes', async () => {
    let last;
    for (let i = 0; i < 11; i++) {
      last = await csrfRequest(app)
        .post('/api/auth/register')
        .send({ email: 'khong-hop-le', password: 'x' });
      if (i < 10) expect(last.statusCode).not.toBe(429);
    }
    expect(last.statusCode).toBe(429);
    expect(last.headers['retry-after']).toBeDefined();
  });

  test('forgot-password is rate limited per IP after 10 attempts in 15 minutes', async () => {
    let last;
    for (let i = 0; i < 11; i++) {
      last = await csrfRequest(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'khong-ton-tai@example.com' });
      if (i < 10) expect(last.statusCode).not.toBe(429);
    }
    expect(last.statusCode).toBe(429);
  });
});
