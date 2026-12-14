// forgot-password.js - OTP reset flow
(function () {
  'use strict';
  const alertBox = document.getElementById('forgotAlert');
  let email = '';
  let timer = null;

  function showAlert(msg, type = 'error') {
    alertBox.textContent = msg;
    alertBox.className = `alert ${type}`;
  }

  function startCooldown(seconds = 60) {
    const btn = document.getElementById('resendResetBtn');
    const el = document.getElementById('resetCountdown');
    let left = seconds;
    btn.disabled = true;
    clearInterval(timer);
    const tick = () => {
      el.textContent = left > 0 ? `Gửi lại mã sau ${left} giây` : 'Bạn có thể gửi lại mã';
      if (left <= 0) { btn.disabled = false; clearInterval(timer); }
      left -= 1;
    };
    tick();
    timer = setInterval(tick, 1000);
  }

  document.addEventListener('DOMContentLoaded', () => {
    const codeInput = document.getElementById('resetCode');
    codeInput.addEventListener('input', () => { codeInput.value = codeInput.value.replace(/\D/g, '').slice(0, 6); });

    document.getElementById('forgotForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      email = document.getElementById('forgotEmail').value.trim();
      const btn = document.getElementById('forgotSubmitBtn');
      btn.disabled = true;
      try {
        const data = await window.ShoeApi.post('/api/auth/forgot-password', { email });
        showAlert(data.message, 'success');
        document.getElementById('resetForm').hidden = false;
        codeInput.focus();
        startCooldown(60);
      } catch (err) {
        showAlert(err.message || 'Không gửi được mã OTP');
      } finally { btn.disabled = false; }
    });

    document.getElementById('resendResetBtn').addEventListener('click', async () => {
      try {
        await window.ShoeApi.post('/api/auth/otp/resend', { email, purpose: 'reset' });
        showAlert('Đã gửi lại mã OTP.', 'success');
        startCooldown(60);
      } catch (err) {
        showAlert(err.message || 'Không gửi lại được mã');
        if (err.data && err.data.retryAfterSeconds) startCooldown(err.data.retryAfterSeconds);
      }
    });

    document.getElementById('resetForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const newPassword = document.getElementById('newPassword').value;
      if (newPassword !== document.getElementById('confirmNewPassword').value) {
        showAlert('Mật khẩu nhập lại không khớp.');
        return;
      }
      try {
        await window.ShoeApi.post('/api/auth/reset-password', {
          email, code: codeInput.value.trim(), newPassword,
        });
        showAlert('Đặt lại mật khẩu thành công! Đang chuyển đến đăng nhập...', 'success');
        setTimeout(() => { window.location.href = '/login'; }, 1000);
      } catch (err) {
        showAlert(err.message || 'Đặt lại mật khẩu thất bại');
      }
    });
  });
})();
