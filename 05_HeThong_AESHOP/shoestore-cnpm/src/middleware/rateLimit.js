// Simple in-memory per-IP rate limiter for sensitive auth endpoints
// (registration and forgot-password) to slow down spam / abuse.
// Each limiter instance keeps its own counters keyed by client IP.
function createRateLimiter({ windowMs = 15 * 60 * 1000, max = 10, message } = {}) {
  const hits = new Map(); // ip -> array of timestamps within the window

  return function rateLimiter(req, res, next) {
    const now = Date.now();
    const ip = req.ip || (req.socket && req.socket.remoteAddress) || 'unknown';
    const recent = (hits.get(ip) || []).filter((t) => now - t < windowMs);

    if (recent.length >= max) {
      const retryAfterSec = Math.ceil((windowMs - (now - recent[0])) / 1000);
      res.setHeader('Retry-After', String(retryAfterSec));
      const text =
        message || 'Bạn thao tác quá nhiều lần, vui lòng thử lại sau ít phút';
      return res.status(429).json({ error: text, message: text });
    }

    recent.push(now);
    hits.set(ip, recent);
    return next();
  };
}

module.exports = { createRateLimiter };
