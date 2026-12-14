// otp.js - verify email OTP after login/register, with resend cooldown
(function () {
  'use strict';
  let pending = null;
  try { pending = JSON.parse(sessionStorage.getItem('pendingOtp') || 'null'); } catch (e) { pending = null; }
  const alertBox = document.getElementById('otpAlert');
  const resendBtn = document.getElementById('resendOtpBtn');
  const countdownEl = document.getElementById('otpCountdown');
  let timer = null;

  function showAlert(msg, type = 'error') {
    alertBox.textContent = msg;
    alertBox.className = `alert ${type}`;
  }

  function startCooldown(seconds = 60) {
    let left = seconds;
    resendBtn.disabled = true;
    clearInterval(timer);
    const tick = () => {
      countdownEl.textContent = left > 0 ? `Gửi lại mã sau ${left} giây` : 'Bạn có thể gửi lại mã';
      if (left <= 0) { resendBtn.disabled = false; clearInterval(timer); }
      left -= 1;
    };
    tick();
    timer = setInterval(tick, 1000);
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (pending && pending.email) {
      document.getElementById('otpSubtitle').textContent =
        `Chúng tôi đã gửi mã 6 số về ${pending.email}. Mã hết hạn sau 5 phút.`;
    }
    startCooldown(60);

    const input = document.getElementById('otpCode');
    input.addEventListener('input', () => { input.value = input.value.replace(/\D/g, '').slice(0, 6); });

    document.getElementById('otpForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('otpSubmitBtn');
      btn.disabled = true; btn.textContent = 'Đang xác thực...';
      try {
        const data = await window.ShoeApi.post('/api/auth/otp/verify', {
          email: pending && pending.email,
          purpose: pending && pending.purpose,
          code: input.value.trim(),
        });
        sessionStorage.removeItem('pendingOtp');
        showAlert('Xác thực thành công! Đang chuyển trang...', 'success');
        const user = data.user || {};
        setTimeout(() => { window.location.href = user.role === 'admin' ? '/admin' : '/'; }, 700);
      } catch (err) {
        showAlert(err.message || 'Mã OTP không đúng');
        btn.disabled = false; btn.textContent = 'Xác nhận';
      }
    });

    resendBtn.addEventListener('click', async () => {
      try {
        await window.ShoeApi.post('/api/auth/otp/resend', {
          email: pending && pending.email,
          purpose: pending && pending.purpose,
        });
        showAlert('Đã gửi lại mã OTP về email.', 'success');
        startCooldown(60);
      } catch (err) {
        showAlert(err.message || 'Không gửi lại được mã');
        if (err.data && err.data.retryAfterSeconds) startCooldown(err.data.retryAfterSeconds);
      }
    });
  });
})();
