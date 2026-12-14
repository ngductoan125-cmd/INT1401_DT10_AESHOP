const crypto = require('crypto');

// CSRF protection with the double-submit cookie pattern:
// - The server sets a random `csrfToken` cookie (readable by our own JS,
//   SameSite=Lax). A cross-site page cannot read this cookie and cannot
//   attach custom headers, so it cannot forge a matching request.
// - The frontend reads the cookie and sends it back as the
//   `x-csrf-token` header on every state-changing API call.
// - The server rejects state-changing /api requests whose header does
//   not match the cookie.
const COOKIE_NAME = 'csrfToken';
const HEADER_NAME = 'x-csrf-token';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const cookies = {};
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0) {
      const name = part.slice(0, eq).trim();
      // First occurrence wins if a client sends a cookie name twice.
      if (!(name in cookies)) {
        cookies[name] = decodeURIComponent(part.slice(eq + 1).trim());
      }
    }
  }
  return cookies;
}

function tokensMatch(a, b) {
  if (!a || !b) return false;
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

function csrfProtection(req, res, next) {
  const cookies = parseCookies(req);
  let token = cookies[COOKIE_NAME];
  if (!token) {
    token = crypto.randomBytes(32).toString('hex');
    res.cookie(COOKIE_NAME, token, {
      httpOnly: false, // our frontend JS must read it to echo it back
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 30 * 60 * 1000,
    });
  }

  if (SAFE_METHODS.has(req.method) || !req.path.startsWith('/api/')) {
    return next();
  }

  const sent = req.headers[HEADER_NAME] || (req.body && req.body._csrf);
  if (!tokensMatch(sent, cookies[COOKIE_NAME])) {
    return res.status(403).json({
      error: 'Phiên làm việc đã hết hạn, vui lòng tải lại trang và thử lại',
      message: 'Phiên làm việc đã hết hạn, vui lòng tải lại trang và thử lại',
    });
  }
  return next();
}

module.exports = { csrfProtection, COOKIE_NAME, HEADER_NAME };
