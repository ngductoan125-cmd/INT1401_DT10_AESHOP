const express = require('express');
const authController = require('../controllers/AuthController');
const { requireAuth, requireAdmin } = require('../middleware/authMiddleware');
const { createRateLimiter } = require('../middleware/rateLimit');

const router = express.Router();

// Per-IP limits against registration / password-reset spam:
// at most 10 attempts per 15 minutes from one IP address.
const registerLimiter = createRateLimiter({
  max: 10,
  message: 'Bạn đăng ký quá nhiều lần, vui lòng thử lại sau 15 phút',
});
const forgotPasswordLimiter = createRateLimiter({
  max: 10,
  message: 'Bạn yêu cầu đặt lại mật khẩu quá nhiều lần, vui lòng thử lại sau 15 phút',
});

router.post('/register', registerLimiter, (req, res) => authController.register(req, res));
router.post('/login', (req, res) => authController.login(req, res));
router.post('/otp/verify', (req, res) => authController.verifyOtp(req, res));
router.post('/otp/resend', (req, res) => authController.resendOtp(req, res));
router.post('/forgot-password', forgotPasswordLimiter, (req, res) =>
  authController.forgotPassword(req, res)
);
router.post('/reset-password', (req, res) => authController.resetPassword(req, res));
router.post('/logout', (req, res) => authController.logout(req, res));
router.get('/me', (req, res) => authController.me(req, res));
router.put('/profile', requireAuth, (req, res) => authController.updateProfile(req, res));
router.get('/admin/customers', requireAuth, requireAdmin, (req, res) =>
  authController.listCustomers(req, res)
);

module.exports = router;
