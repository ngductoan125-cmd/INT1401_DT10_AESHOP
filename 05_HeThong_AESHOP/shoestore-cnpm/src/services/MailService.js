require('../config/env');
const nodemailer = require('nodemailer');

const PURPOSE_LABELS = {
  register: 'xác thực đăng ký',
  login: 'đăng nhập',
  reset: 'đặt lại mật khẩu',
};

// Only populated in non-production when SMTP is not configured, so local
// demo/tests can read the code from the server console. Never exposed via HTTP.
const devOtpStore = new Map();

function isSmtpConfigured() {
  const values = [process.env.SMTP_HOST, process.env.SMTP_USER, process.env.SMTP_PASS];
  if (!values.every((v) => v && v.trim())) return false;
  // Treat copied .env.example placeholders as "not configured" so local
  // demo OTPs are printed instead of failing against a fake SMTP account.
  return !values.some((v) => /your[-_]|example\.com|placeholder|app-password-cua-ban/i.test(v));
}

function getLastDevOtp(email, purpose) {
  return devOtpStore.get(`${String(email).toLowerCase()}:${purpose}`) || null;
}

async function sendOtpEmail(email, code, purpose) {
  const label = PURPOSE_LABELS[purpose] || 'xác thực';
  if (!isSmtpConfigured()) {
    if (process.env.NODE_ENV === 'production') {
      const err = new Error('Máy chủ chưa cấu hình SMTP để gửi mã OTP qua email');
      err.statusCode = 503;
      throw err;
    }
    devOtpStore.set(`${String(email).toLowerCase()}:${purpose}`, code);
    console.log(`[DEV OTP] Mã OTP ${label} cho ${email}: ${code} (hết hạn sau 5 phút)`);
    return { delivered: false, devMode: true };
  }

  const port = Number(process.env.SMTP_PORT || 587);
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });

  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: email,
    subject: `[AESHOP] Mã OTP ${label}: ${code}`,
    text: `Mã OTP ${label} của bạn là ${code}. Mã hết hạn sau 5 phút và chỉ dùng được một lần. Nếu bạn không yêu cầu, hãy bỏ qua email này.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto">
      <h2 style="color:#0b3d91">AESHOP</h2>
      <p>Mã OTP ${label} của bạn là:</p>
      <p style="font-size:32px;font-weight:700;letter-spacing:6px">${code}</p>
      <p>Mã hết hạn sau 5 phút và chỉ dùng được một lần. Nếu bạn không yêu cầu, hãy bỏ qua email này.</p>
    </div>`,
  });
  return { delivered: true, devMode: false };
}

module.exports = { isSmtpConfigured, sendOtpEmail, getLastDevOtp };
