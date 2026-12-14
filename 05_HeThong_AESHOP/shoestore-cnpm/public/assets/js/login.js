// login.js - password step, then redirect to OTP page
(function () {
  'use strict';
  document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('loginForm');
    const alertBox = document.getElementById('loginAlert');
    const toggleBtn = document.getElementById('togglePasswordBtn');
    const passwordInput = document.getElementById('password');

    if (toggleBtn && passwordInput) {
      toggleBtn.addEventListener('click', () => {
        passwordInput.type = passwordInput.type === 'password' ? 'text' : 'password';
      });
    }
    if (!form) return;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      alertBox.className = 'alert';
      const email = document.getElementById('email').value.trim();
      const btn = document.getElementById('loginSubmitBtn');
      btn.disabled = true; btn.textContent = 'Đang gửi mã OTP...';
      try {
        const data = await window.ShoeApi.post('/api/auth/login', {
          email, username: email, password: passwordInput.value,
        });
        sessionStorage.setItem('pendingOtp', JSON.stringify({ email: data.email, purpose: 'login' }));
        window.location.href = '/otp';
      } catch (err) {
        alertBox.textContent = err.message || 'Đăng nhập thất bại';
        alertBox.className = 'alert error';
        btn.disabled = false; btn.textContent = 'Đăng nhập & nhận OTP';
      }
    });
  });
})();
