const authService = require('../services/AuthService');

function fail(res, err) {
  const status = err.statusCode || 500;
  if (status >= 500) console.error(err);
  const message = status >= 500 ? 'Lỗi máy chủ, vui lòng thử lại sau' : err.message;
  const body = { error: message, message };
  if (err.retryAfterSeconds) body.retryAfterSeconds = err.retryAfterSeconds;
  return res.status(status).json(body);
}

// Rotate the session id at privilege changes (pending OTP, authenticated)
// to prevent session fixation.
function regenerateSession(req) {
  return new Promise((resolve, reject) => {
    if (!req.session || typeof req.session.regenerate !== 'function') return resolve();
    return req.session.regenerate((err) => (err ? reject(err) : resolve()));
  });
}

class AuthController {
  async register(req, res) {
    try {
      const result = await authService.register(req.body || {});
      await regenerateSession(req);
      req.session.pendingAuth = { email: result.email, purpose: 'register' };
      return res.status(201).json({
        message: 'Đã gửi mã OTP về email, vui lòng nhập mã để hoàn tất đăng ký',
        requiresOtp: true,
        purpose: 'register',
        email: result.email,
        devMode: result.devMode,
        user: result.user,
      });
    } catch (err) {
      return fail(res, err);
    }
  }

  async login(req, res) {
    try {
      const result = await authService.login(req.body || {});
      await regenerateSession(req);
      req.session.pendingAuth = { email: result.email, purpose: 'login' };
      return res.status(200).json({
        message: 'Đã gửi mã OTP về email, vui lòng nhập mã để đăng nhập',
        requiresOtp: true,
        purpose: 'login',
        email: result.email,
        devMode: result.devMode,
      });
    } catch (err) {
      return fail(res, err);
    }
  }

  async verifyOtp(req, res) {
    try {
      const body = req.body || {};
      const pending = req.session.pendingAuth;
      const email = body.email || (pending && pending.email);
      const purpose = body.purpose || (pending && pending.purpose);
      if (!pending || pending.email !== String(email || '').toLowerCase() || pending.purpose !== purpose) {
        return res.status(400).json({ error: 'Phiên xác thực không hợp lệ, vui lòng đăng nhập/đăng ký lại', message: 'Phiên xác thực không hợp lệ, vui lòng đăng nhập/đăng ký lại' });
      }
      const sessionUser = await authService.verifyOtp({ email, purpose, code: body.code });
      await regenerateSession(req);
      req.session.user = sessionUser;
      return res.status(200).json({ message: 'Xác thực thành công', user: sessionUser });
    } catch (err) {
      return fail(res, err);
    }
  }

  async resendOtp(req, res) {
    try {
      const body = req.body || {};
      const pending = req.session.pendingAuth;
      const email = body.email || (pending && pending.email);
      const purpose = body.purpose || (pending && pending.purpose);
      if (!pending || pending.email !== String(email || '').toLowerCase() || pending.purpose !== purpose) {
        return res.status(400).json({ error: 'Phiên xác thực không hợp lệ', message: 'Phiên xác thực không hợp lệ' });
      }
      const result = await authService.resendOtp({ email, purpose });
      return res.json({ message: 'Đã gửi lại mã OTP', devMode: result.devMode });
    } catch (err) {
      return fail(res, err);
    }
  }

  async forgotPassword(req, res) {
    try {
      const result = await authService.forgotPassword(req.body || {});
      await regenerateSession(req);
      req.session.pendingAuth = { email: result.email, purpose: 'reset' };
      return res.json({
        message: 'Nếu email tồn tại, mã OTP đặt lại mật khẩu đã được gửi về email',
        requiresOtp: true,
        purpose: 'reset',
        email: result.email,
      });
    } catch (err) {
      return fail(res, err);
    }
  }

  async resetPassword(req, res) {
    try {
      const body = req.body || {};
      const pending = req.session.pendingAuth;
      const email = body.email || (pending && pending.email);
      if (!pending || pending.purpose !== 'reset' || pending.email !== String(email || '').toLowerCase()) {
        return res.status(400).json({ error: 'Phiên đặt lại mật khẩu không hợp lệ', message: 'Phiên đặt lại mật khẩu không hợp lệ' });
      }
      await authService.resetPassword({ email, code: body.code, newPassword: body.newPassword });
      delete req.session.pendingAuth;
      return res.json({ message: 'Đặt lại mật khẩu thành công, vui lòng đăng nhập lại' });
    } catch (err) {
      return fail(res, err);
    }
  }

  logout(req, res) {
    if (!req.session) return res.status(200).json({ message: 'Đã đăng xuất' });
    return req.session.destroy((err) => {
      if (err) return res.status(500).json({ error: 'Đăng xuất thất bại' });
      res.clearCookie('connect.sid');
      return res.status(200).json({ message: 'Đã đăng xuất' });
    });
  }

  async me(req, res) {
    if (!req.session || !req.session.user) {
      return res.status(401).json({ error: 'Chưa đăng nhập', message: 'Chưa đăng nhập' });
    }
    try {
      const { user, stats } = await authService.getProfile(req.session.user.id);
      req.session.user = user;
      return res.status(200).json({ user, stats });
    } catch (err) {
      return fail(res, err);
    }
  }

  async updateProfile(req, res) {
    try {
      const user = await authService.updateProfile(req.session.user.id, req.body || {});
      req.session.user = user;
      return res.json({ message: 'Đã cập nhật hồ sơ', user });
    } catch (err) {
      return fail(res, err);
    }
  }


  async listCustomers(req, res) {
    try {
      const customers = await authService.listCustomers();
      return res.json({ customers });
    } catch (err) {
      return fail(res, err);
    }
  }
}

module.exports = new AuthController();
