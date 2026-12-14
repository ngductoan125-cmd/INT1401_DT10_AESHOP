const bcrypt = require('bcrypt');
const userRepository = require('../repositories/UserRepository');
const otpService = require('./OtpService');
const { EMAIL_REGEX, isValidPhone, phoneError } = require('../utils/validate');

const SALT_ROUNDS = 10;
const GENDERS = ['', 'male', 'female', 'other'];

function createError(message, statusCode) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function clean(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function validateDob(dob) {
  if (!dob) return true;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  // Reject overflow dates such as 2026-02-31 (which Date rolls into March).
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return false;
  }
  return date <= new Date() && year >= 1900;
}

const USERNAME_REGEX = /^[a-zA-Z0-9_.-]{3,30}$/;

function validateProfileFields(input) {
  const limits = { fullname: 100, address: 255, province: 100, district: 100, ward: 100 };
  for (const [field, max] of Object.entries(limits)) {
    if (clean(input[field]).length > max) {
      throw createError(`Trường ${field} tối đa ${max} ký tự`, 400);
    }
  }
}

function validatePassword(password, label = 'Mật khẩu') {
  // bcrypt only uses the first 72 bytes; cap length to avoid silent truncation.
  if (password.length < 6 || password.length > 72) {
    throw createError(`${label} phải gồm 6-72 ký tự`, 400);
  }
}

// Simple in-memory throttle for password guessing: 10 failures per
// identifier within 15 minutes. (Single-instance demo app; a multi-instance
// deployment would move this to a shared store.)
const loginFailures = new Map();
const LOGIN_MAX_FAILURES = 10;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

function checkLoginThrottle(identifier) {
  const now = Date.now();
  const recent = (loginFailures.get(identifier) || []).filter((t) => now - t < LOGIN_WINDOW_MS);
  loginFailures.set(identifier, recent);
  if (recent.length >= LOGIN_MAX_FAILURES) {
    throw createError('Đăng nhập sai quá nhiều lần, vui lòng thử lại sau 15 phút', 429);
  }
}

function recordLoginFailure(identifier) {
  const recent = loginFailures.get(identifier) || [];
  recent.push(Date.now());
  loginFailures.set(identifier, recent);
}

class AuthService {
  async register(input = {}) {
    const email = clean(input.email).toLowerCase();
    const username = clean(input.username);
    const fullname = clean(input.fullname);
    const phone = clean(input.phone);
    const password = typeof input.password === 'string' ? input.password : '';

    if (!email || !username || !password || !fullname || !phone) {
      throw createError('Vui lòng nhập đầy đủ họ tên, tên đăng nhập, email, số điện thoại và mật khẩu', 400);
    }
    if (email.length > 254 || !EMAIL_REGEX.test(email)) throw createError('Email không đúng định dạng', 400);
    if (!USERNAME_REGEX.test(username)) {
      throw createError('Tên đăng nhập phải gồm 3-30 ký tự chữ, số, dấu . _ -', 400);
    }
    if (!isValidPhone(phone)) throw createError(phoneError(), 400);
    validatePassword(password);
    validateProfileFields(input);
    if (!validateDob(clean(input.dob))) throw createError('Ngày sinh không hợp lệ', 400);
    // INT1401 BUG-01: reject a gender outside the catalogue instead of
    // silently storing '' (profile update already rejected it).
    if (!GENDERS.includes(clean(input.gender))) throw createError('Giới tính không hợp lệ', 400);

    const existingEmail = await userRepository.findByEmail(email);
    if (existingEmail && existingEmail.user.emailVerified) {
      throw createError('Email đã được đăng ký', 409);
    }
    if (existingEmail && (await otpService.hasActiveCode(email, 'register'))) {
      throw createError(
        'Email đã đăng ký nhưng chưa xác thực. Hãy nhập mã OTP đã gửi, hoặc đăng ký lại sau khi mã hết hạn (5 phút).',
        409
      );
    }
    // An unverified account whose OTP has expired never proved ownership of
    // the email, so a fresh registration replaces it (the new OTP still goes
    // to the mailbox owner). This prevents squatting someone else's email.
    const selfId = existingEmail ? existingEmail.user.id : null;
    const usernameOwner = await userRepository.findByUsername(username);
    if (usernameOwner && usernameOwner.user.id !== selfId) {
      throw createError('Tên đăng nhập đã tồn tại', 409);
    }
    const phoneOwner = await userRepository.findByPhone(phone);
    if (phoneOwner && phoneOwner.user.id !== selfId) {
      throw createError('Số điện thoại đã được sử dụng', 409);
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const userData = {
      email,
      username,
      passwordHash,
      fullname,
      phone,
      address: clean(input.address),
      province: clean(input.province),
      district: clean(input.district),
      ward: clean(input.ward),
      dob: clean(input.dob),
      gender: GENDERS.includes(clean(input.gender)) ? clean(input.gender) : '',
      emailVerified: false,
      role: 'customer',
    };
    let user;
    try {
      user = selfId
        ? await userRepository.replaceUnverifiedRegistration(selfId, userData)
        : await userRepository.create(userData);
    } catch (err) {
      if (err && /UNIQUE constraint failed/.test(err.message || '')) {
        throw createError('Email, tên đăng nhập hoặc số điện thoại đã được sử dụng', 409);
      }
      throw err;
    }

    const otp = await otpService.issue(email, 'register');
    return { user: user.toJSON(), requiresOtp: true, purpose: 'register', email, devMode: otp.devMode };
  }

  /** Step 1 of login: check password, then email an OTP. No session yet. */
  async login(input = {}) {
    const loginId = clean(input.identifier || input.email || input.username);
    const password = typeof input.password === 'string' ? input.password : '';
    if (!loginId || loginId.length > 254 || !password || password.length > 72) {
      throw createError('Vui lòng nhập email/tên đăng nhập và mật khẩu', 400);
    }
    checkLoginThrottle(loginId.toLowerCase());
    const record = await userRepository.findByEmailOrUsername(loginId);
    if (!record || !(await bcrypt.compare(password, record.passwordHash))) {
      recordLoginFailure(loginId.toLowerCase());
      throw createError('Email/tên đăng nhập hoặc mật khẩu không đúng', 401);
    }
    loginFailures.delete(loginId.toLowerCase());
    const otp = await otpService.issue(record.user.email, 'login');
    return {
      requiresOtp: true,
      purpose: 'login',
      email: record.user.email,
      userId: record.user.id,
      devMode: otp.devMode,
    };
  }

  /** Step 2: verify OTP and return the session user. */
  async verifyOtp({ email, purpose, code }) {
    if (!['register', 'login'].includes(purpose)) {
      throw createError('Mục đích xác thực không hợp lệ', 400);
    }
    await otpService.verify(email, purpose, code);
    const record = await userRepository.findByEmail(clean(email).toLowerCase());
    if (!record) throw createError('Không tìm thấy tài khoản', 404);
    await userRepository.markEmailVerified(record.user.id);
    const fresh = await userRepository.findById(record.user.id);
    return fresh.user.toSessionUser();
  }

  async resendOtp({ email, purpose }) {
    if (!['register', 'login', 'reset'].includes(purpose)) {
      throw createError('Mục đích xác thực không hợp lệ', 400);
    }
    const cleanEmail = clean(email).toLowerCase();
    const record = await userRepository.findByEmail(cleanEmail);
    if (!record) {
      // Never issue OTPs to arbitrary addresses; answer like a normal resend.
      return { email: cleanEmail, purpose, devMode: false };
    }
    return otpService.issue(cleanEmail, purpose);
  }

  async forgotPassword({ email }) {
    const cleanEmail = clean(email).toLowerCase();
    if (!EMAIL_REGEX.test(cleanEmail)) throw createError('Email không đúng định dạng', 400);
    const record = await userRepository.findByEmail(cleanEmail);
    // Always answer generically to avoid leaking which emails exist —
    // including when the resend cooldown or SMTP would otherwise error.
    if (record) {
      try {
        await otpService.issue(cleanEmail, 'reset');
      } catch (err) {
        console.error('forgotPassword OTP issue failed:', err.message);
      }
    }
    return { email: cleanEmail, purpose: 'reset' };
  }

  async resetPassword({ email, code, newPassword }) {
    const password = typeof newPassword === 'string' ? newPassword : '';
    validatePassword(password, 'Mật khẩu mới');
    await otpService.verify(email, 'reset', code);
    const record = await userRepository.findByEmail(clean(email).toLowerCase());
    if (!record) throw createError('Không tìm thấy tài khoản', 404);
    await userRepository.updatePassword(record.user.id, await bcrypt.hash(password, SALT_ROUNDS));
    await userRepository.markEmailVerified(record.user.id);
    return true;
  }

  async getProfile(userId) {
    const record = await userRepository.findById(userId);
    if (!record) throw createError('Không tìm thấy tài khoản', 404);
    const stats = await userRepository.getUserOrderStats(userId);
    return { user: record.user.toJSON(), stats };
  }

  async updateProfile(userId, input = {}) {
    const record = await userRepository.findById(userId);
    if (!record) throw createError('Không tìm thấy tài khoản', 404);
    const fullname = clean(input.fullname);
    const phone = clean(input.phone);
    if (!fullname) throw createError('Họ tên không được để trống', 400);
    validateProfileFields(input);
    if (!isValidPhone(phone)) throw createError(phoneError(), 400);
    if (!validateDob(clean(input.dob))) throw createError('Ngày sinh không hợp lệ', 400);
    const gender = clean(input.gender);
    if (!GENDERS.includes(gender)) throw createError('Giới tính không hợp lệ', 400);
    const phoneOwner = await userRepository.findByPhone(phone);
    if (phoneOwner && phoneOwner.user.id !== userId) {
      throw createError('Số điện thoại đã được sử dụng bởi tài khoản khác', 409);
    }
    const user = await userRepository.updateProfile(userId, {
      fullname,
      phone,
      address: clean(input.address),
      province: clean(input.province),
      district: clean(input.district),
      ward: clean(input.ward),
      dob: clean(input.dob),
      gender,
    });
    return user.toJSON();
  }


  async listCustomers() {
    return userRepository.listCustomers();
  }
}

module.exports = new AuthService();
