const crypto = require('crypto');
const request = require('supertest');

// Test helpers that behave like the real frontend under CSRF double-submit
// protection: they hold a csrfToken cookie and echo it as the
// x-csrf-token header on every state-changing request.
const STATE_CHANGING = ['post', 'put', 'patch', 'delete'];

function csrfAgent(app) {
  const agent = request.agent(app);
  const token = crypto.randomBytes(32).toString('hex');
  // Present the cookie on every request (like a browser that already
  // received it) so the server never issues a second, different token.
  for (const method of ['get', 'head', ...STATE_CHANGING]) {
    const original = agent[method].bind(agent);
    agent[method] = (url) => {
      const test = original(url).set('Cookie', `csrfToken=${token}`);
      return STATE_CHANGING.includes(method)
        ? test.set('x-csrf-token', token)
        : test;
    };
  }
  return agent;
}

function csrfRequest(app) {
  const token = crypto.randomBytes(32).toString('hex');
  const req = request(app);
  for (const method of STATE_CHANGING) {
    const original = req[method].bind(req);
    req[method] = (url) =>
      original(url).set('Cookie', `csrfToken=${token}`).set('x-csrf-token', token);
  }
  return req;
}

module.exports = { csrfAgent, csrfRequest };
