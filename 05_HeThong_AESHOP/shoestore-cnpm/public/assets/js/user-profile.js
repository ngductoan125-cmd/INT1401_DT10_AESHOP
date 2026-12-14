// user-profile.js - Session-backed user header UI
(function () {
  'use strict';

  function renderUserUI(user) {
    const userIcon = document.getElementById('userIcon');
    if (!userIcon) return;

    const { escapeHtml } = window.ShoeApi;

    if (user && (user.fullname || user.username)) {
      const displayName = escapeHtml(user.fullname || user.username);
      const email = escapeHtml(user.email || '');
      const adminLink =
        user.role === 'admin'
          ? `<a href="/admin" style="display:block;padding:10px 16px;color:#022c6c;font-weight:600;text-decoration:none;border-bottom:1px solid #f0f0f0;">
                <i class="ti-dashboard"></i> Quản trị (Admin)
             </a>`
          : '';

      userIcon.innerHTML = `
        <div class="user-profile-dropdown">
          <div class="user-profile-btn" style="display:flex;align-items:center;gap:8px;cursor:pointer;">
            <i class="ti-user" style="font-size:24px;"></i>
            <span style="font-size:14px;color:#333;">${displayName}</span>
          </div>
          <div class="user-dropdown-menu" style="display:none;position:absolute;top:100%;right:0;background:white;border:1px solid #ddd;border-radius:6px;box-shadow:0 4px 12px rgba(0,0,0,0.1);min-width:210px;z-index:1000;">
            <div style="padding:12px 16px;border-bottom:1px solid #f0f0f0;">
              <div style="font-weight:600;color:#333;">${displayName}</div>
              <div style="font-size:12px;color:#999;">${email}</div>
            </div>
            ${adminLink}
            <a href="/profile" style="display:block;padding:10px 16px;color:#333;text-decoration:none;border-bottom:1px solid #f0f0f0;">
              <i class="ti-user"></i> Hồ sơ &amp; Đơn hàng
            </a>
            <a href="/profile#wishlist" style="display:block;padding:10px 16px;color:#333;text-decoration:none;border-bottom:1px solid #f0f0f0;">
              <i class="ti-heart"></i> Sản phẩm yêu thích
            </a>
            <button type="button" id="headerLogoutBtn" style="display:block;width:100%;text-align:left;background:none;border:none;cursor:pointer;padding:10px 16px;color:#e74c3c;font:inherit;">
              <i class="ti-power-off"></i> Đăng xuất
            </button>
          </div>
        </div>
      `;

      const profileBtn = userIcon.querySelector('.user-profile-btn');
      const dropdownMenu = userIcon.querySelector('.user-dropdown-menu');
      const logoutBtn = document.getElementById('headerLogoutBtn');

      if (profileBtn && dropdownMenu) {
        profileBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          dropdownMenu.style.display =
            dropdownMenu.style.display === 'none' ? 'block' : 'none';
        });
        document.addEventListener('click', (e) => {
          if (!userIcon.contains(e.target)) {
            dropdownMenu.style.display = 'none';
          }
        });
      }

      if (logoutBtn) {
        logoutBtn.addEventListener('click', async () => {
          try {
            await window.ShoeApi.post('/api/auth/logout');
          } catch (err) {
            // ignore
          }
          window.location.href = '/';
        });
      }
    } else {
      userIcon.innerHTML = `<a href="/login" aria-label="Đăng nhập" style="color:inherit;text-decoration:none;"><i class="ti-user" style="cursor:pointer;font-size:18px;"></i></a>`;
    }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    let user = window.__CURRENT_USER__ || null;
    try {
      const me = await window.ShoeApi.get('/api/auth/me');
      user = (me && me.user) || me;
      window.__CURRENT_USER__ = user;
    } catch (err) {
      user = null;
    }
    renderUserUI(user);
  });
})();
