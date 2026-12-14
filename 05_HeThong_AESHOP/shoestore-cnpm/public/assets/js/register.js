// register.js - register step, then redirect to OTP page
(function () {
  'use strict';
  document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('registerForm');
    const alertBox = document.getElementById('registerAlert');
    const phoneInput = document.getElementById('phone');
    if (!form) return;

    phoneInput.addEventListener('input', () => {
      phoneInput.value = phoneInput.value.replace(/\D/g, '').slice(0, 10);
    });

    function showAlert(msg, type = 'error') {
      alertBox.textContent = msg;
      alertBox.className = `alert ${type}`;
      alertBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const val = (id) => document.getElementById(id).value.trim();
      const phone = val('phone');
      if (!/^0\d{9}$/.test(phone)) {
        showAlert('Số điện thoại phải gồm đúng 10 chữ số và bắt đầu bằng 0.');
        phoneInput.focus();
        return;
      }
      const password = document.getElementById('password').value;
      if (password !== document.getElementById('confirmPassword').value) {
        showAlert('Mật khẩu xác nhận không khớp.');
        return;
      }
      const btn = document.getElementById('registerSubmitBtn');
      btn.disabled = true; btn.textContent = 'Đang gửi mã OTP...';
      try {
        const data = await window.ShoeApi.post('/api/auth/register', {
          fullname: val('fullname'), username: val('username'), email: val('email'),
          phone, address: val('address'), ward: val('ward'), district: val('district'),
          province: val('province'), dob: val('dob'), gender: val('gender'), password,
        });
        sessionStorage.setItem('pendingOtp', JSON.stringify({ email: data.email, purpose: 'register' }));
        window.location.href = '/otp';
      } catch (err) {
        showAlert(err.message || 'Đăng ký thất bại');
        btn.disabled = false; btn.textContent = 'Đăng ký & nhận OTP';
      }
    });
  });
})();
