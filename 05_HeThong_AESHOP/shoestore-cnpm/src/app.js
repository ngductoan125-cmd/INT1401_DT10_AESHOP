require('./config/env');
const crypto = require('crypto');
const path = require('path');
const express = require('express');
const session = require('express-session');

const authRoutes = require('./routes/authRoutes');
const productRoutes = require('./routes/productRoutes');
const cartRoutes = require('./routes/cartRoutes');
const orderRoutes = require('./routes/orderRoutes');
const shopRoutes = require('./routes/shopRoutes');
const viewRoutes = require('./routes/viewRoutes');
const { csrfProtection } = require('./middleware/csrf');

const app = express();
const isProduction = process.env.NODE_ENV === 'production';

if (isProduction && !process.env.SESSION_SECRET) {
  throw new Error('SESSION_SECRET is required in production');
}
// Never fall back to a known secret: a per-boot random secret only means
// local sessions do not survive a restart.
const sessionSecret = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
process.env.SESSION_SECRET = sessionSecret;

if (isProduction) app.set('trust proxy', 1);
app.disable('x-powered-by');

// View engine setup
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Basic security headers (CSP allows the inline header script/styles and
// data: QR images this app uses, but blocks framing and foreign scripts).
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; " +
      "img-src 'self' data: https:; font-src 'self' data:; connect-src 'self'; " +
      "object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'"
  );
  next();
});

// Body parsers & static files
app.use(express.urlencoded({ extended: true, limit: '100kb' }));
app.use(express.json({ limit: '100kb' }));
// Cache static assets for 7 days so repeat visits (and Railway deploys)
// do not re-download images/CSS/JS on every page load.
app.use(express.static(path.join(__dirname, '..', 'public'), { maxAge: '7d' }));

// Session configuration (30-minute timeout per SRS)
app.use(
  session({
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      maxAge: 30 * 60 * 1000,
      httpOnly: true,
      sameSite: 'lax',
      secure: isProduction,
    },
  })
);

// CSRF double-submit cookie check for state-changing API requests
app.use(csrfProtection);

// Expose current user to templates
app.use((req, res, next) => {
  res.locals.currentUser = (req.session && req.session.user) || null;
  next();
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', app: 'AESHOP' });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api', productRoutes);
app.use(cartRoutes);
app.use(orderRoutes);
app.use(shopRoutes);

// Web View Routes (EJS)
app.use(viewRoutes);

app.use((req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ message: 'Không tìm thấy API' });
  }
  return res.status(404).render('info', {
    title: 'Không tìm thấy trang - AESHOP',
    heading: 'Không tìm thấy trang',
    body: 'Trang bạn tìm không tồn tại hoặc đã được chuyển đi.',
  });
});

// Error handler: body-parser failures and unexpected errors must not leak
// stack traces / HTML error pages to API clients.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const status = err.statusCode || err.status || 500;
  if (status >= 500) console.error(err);
  const message =
    status === 413
      ? 'Dữ liệu gửi lên quá lớn'
      : status === 400 && err.type && err.type.startsWith('entity.')
        ? 'Dữ liệu gửi lên không đúng định dạng JSON'
        : status >= 500
          ? 'Lỗi máy chủ, vui lòng thử lại sau'
          : err.message;
  if (req.path.startsWith('/api/')) {
    return res.status(status).json({ error: message, message });
  }
  return res.status(status).render('info', {
    title: 'Đã xảy ra lỗi - AESHOP',
    heading: 'Đã xảy ra lỗi',
    body: message,
  });
});

module.exports = app;
