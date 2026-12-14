const crypto = require('crypto');
const { getDb } = require('../config/db');
const mailService = require('./MailService');

const OTP_TTL_MS = 5 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;

function createError(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

// HMAC with the server secret so a leaked otp_codes table cannot be
// brute-forced offline over the 6-digit space.
const OTP_HMAC_KEY =
  process.env.OTP_SECRET || process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

function hashCode(email, purpose, code) {
  return crypto
    .createHmac('sha256', OTP_HMAC_KEY)
    .update(`${String(email).toLowerCase()}:${purpose}:${code}`)
    .digest('hex');
}

class OtpService {
  async issue(email, purpose) {
    const db = await getDb();
    const cleanEmail = String(email).trim().toLowerCase();
    // Cooldown check + invalidating old codes + inserting the new one must
    // be atomic, otherwise parallel requests bypass the cooldown.
    const code = await db.withTransaction(async (tx) => {
      const last = await tx.get(
        'SELECT created_at, expires_at, consumed_at FROM otp_codes WHERE email = ? AND purpose = ? ORDER BY id DESC LIMIT 1',
        [cleanEmail, purpose]
      );
      // Cooldown only while a previously sent code is still usable; after it is
      // consumed/expired a fresh login/register may issue a new code right away.
      if (last && !last.consumed_at && new Date(last.expires_at).getTime() > Date.now()) {
        const elapsed = Date.now() - new Date(`${last.created_at.replace(' ', 'T')}Z`).getTime();
        if (elapsed < RESEND_COOLDOWN_MS) {
          const err = createError(
            `Vui lòng đợi ${Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000)} giây để gửi lại mã`,
            429
          );
          err.retryAfterSeconds = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
          throw err;
        }
      }
      const newCode = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
      const expiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();
      await tx.run(
        'UPDATE otp_codes SET consumed_at = datetime(?) WHERE email = ? AND purpose = ? AND consumed_at IS NULL',
        [new Date().toISOString(), cleanEmail, purpose]
      );
      await tx.run(
        'INSERT INTO otp_codes (email, purpose, code_hash, expires_at) VALUES (?, ?, ?, ?)',
        [cleanEmail, purpose, hashCode(cleanEmail, purpose, newCode), expiresAt]
      );
      return newCode;
    });
    let result;
    try {
      result = await mailService.sendOtpEmail(cleanEmail, code, purpose);
    } catch (err) {
      // The code never reached the user: invalidate it so an immediate
      // retry is not blocked by the resend cooldown.
      await db.run(
        "UPDATE otp_codes SET consumed_at = datetime('now') WHERE email = ? AND purpose = ? AND consumed_at IS NULL",
        [cleanEmail, purpose]
      );
      throw err;
    }
    return { email: cleanEmail, purpose, expiresInSeconds: OTP_TTL_MS / 1000, devMode: result.devMode };
  }

  async hasActiveCode(email, purpose) {
    const db = await getDb();
    const row = await db.get(
      `SELECT expires_at FROM otp_codes WHERE email = ? AND purpose = ? AND consumed_at IS NULL
       ORDER BY id DESC LIMIT 1`,
      [String(email).trim().toLowerCase(), purpose]
    );
    return Boolean(row && new Date(row.expires_at).getTime() > Date.now());
  }

  async verify(email, purpose, code) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanCode = typeof code === 'string' ? code.trim() : String(code || '');
    if (!/^\d{6}$/.test(cleanCode)) {
      throw createError('Mã OTP phải gồm 6 chữ số', 400);
    }
    const db = await getDb();
    const row = await db.get(
      `SELECT * FROM otp_codes WHERE email = ? AND purpose = ? AND consumed_at IS NULL
       ORDER BY id DESC LIMIT 1`,
      [cleanEmail, purpose]
    );
    if (!row) throw createError('Chưa có mã OTP hoặc mã đã được sử dụng, vui lòng gửi lại mã', 400);
    if (new Date(row.expires_at).getTime() < Date.now()) {
      throw createError('Mã OTP đã hết hạn, vui lòng gửi lại mã mới', 400);
    }
    // Atomically claim one attempt before comparing, so parallel guesses
    // cannot exceed MAX_ATTEMPTS.
    const claim = await db.run(
      'UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ? AND consumed_at IS NULL AND attempts < ?',
      [row.id, MAX_ATTEMPTS]
    );
    if (claim.changes === 0) {
      throw createError('Đã nhập sai quá nhiều lần, vui lòng gửi lại mã mới', 429);
    }
    const expected = Buffer.from(row.code_hash);
    const actual = Buffer.from(hashCode(cleanEmail, purpose, cleanCode));
    if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
      const left = MAX_ATTEMPTS - row.attempts - 1;
      throw createError(
        left > 0 ? `Mã OTP không đúng, còn ${left} lần thử` : 'Mã OTP không đúng, vui lòng gửi lại mã mới',
        400
      );
    }
    // Atomically consume: only the first parallel verify may succeed.
    const consumed = await db.run(
      "UPDATE otp_codes SET consumed_at = datetime('now') WHERE id = ? AND consumed_at IS NULL",
      [row.id]
    );
    if (consumed.changes === 0) {
      throw createError('Mã OTP đã được sử dụng, vui lòng đăng nhập lại', 400);
    }
    return true;
  }
}

module.exports = new OtpService();
module.exports.OTP_TTL_MS = OTP_TTL_MS;
module.exports.RESEND_COOLDOWN_MS = RESEND_COOLDOWN_MS;
