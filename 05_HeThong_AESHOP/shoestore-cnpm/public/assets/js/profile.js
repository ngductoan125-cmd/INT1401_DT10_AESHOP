// profile.js - detailed profile, edit, change password, orders + payment actions
(function () {
  'use strict';
  const STATUS_LABELS = { pending: 'Chờ xác nhận', shipping: 'Đang giao', delivered: 'Hoàn thành', cancelled: 'Đã hủy' };
  const PAYMENT_LABELS = {
    cod: 'COD', bank_transfer: 'Chuyển khoản / QR', card: 'Thẻ ngân hàng',
    momo: 'Ví MoMo', zalopay: 'Ví ZaloPay', vnpay: 'VNPay',
  };
  const PAYMENT_STATUS_LABELS = {
    unpaid: 'Chưa thanh toán', pending: 'Chờ xác nhận tiền', paid: 'Đã thanh toán',
    failed: 'Thanh toán thất bại', refunded: 'Đã hoàn tiền',
  };
  const GENDER_LABELS = { male: 'Nam', female: 'Nữ', other: 'Khác' };

  function showAlert(msg, type = 'success') {
    const el = document.getElementById('profileAlert');
    el.textContent = msg;
    el.className = `alert ${type}`;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function fmtDate(value) {
    if (!value) return '-';
    const d = new Date(String(value).replace(' ', 'T'));
    return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString('vi-VN');
  }

  function renderUser(user, stats) {
    const { formatPrice } = window.ShoeApi;
    document.getElementById('userName').textContent = user.fullname || user.username;
    document.getElementById('userAvatar').textContent = (user.fullname || user.username || '?').trim().charAt(0).toUpperCase();
    document.getElementById('userEmail').textContent = user.email || '-';
    document.getElementById('userUsername').textContent = user.username || '-';
    document.getElementById('userPhone').textContent = user.phone || '-';
    document.getElementById('userDob').textContent = user.dob ? fmtDate(user.dob) : '-';
    document.getElementById('userGender').textContent = GENDER_LABELS[user.gender] || '-';
    document.getElementById('userCreatedAt').textContent = fmtDate(user.createdAt);
    document.getElementById('userAddress').textContent = user.fullAddress || user.address || '-';
    document.getElementById('userRoleBadge').textContent = user.role === 'admin' ? 'Quản trị viên' : 'Khách hàng';
    document.getElementById('userVerifiedBadge').hidden = !user.emailVerified;
    document.getElementById('adminLink').hidden = user.role !== 'admin';

    document.getElementById('pfFullname').value = user.fullname || '';
    document.getElementById('pfPhone').value = user.phone || '';
    document.getElementById('pfDob').value = user.dob || '';
    document.getElementById('pfGender').value = user.gender || '';
    document.getElementById('pfAddress').value = user.address || '';
    document.getElementById('pfWard').value = user.ward || '';
    document.getElementById('pfDistrict').value = user.district || '';
    document.getElementById('pfProvince').value = user.province || '';

    if (stats) {
      document.getElementById('statOrders').textContent = stats.totalOrders || 0;
      document.getElementById('statSpent').textContent = formatPrice(stats.totalSpent || 0);
      document.getElementById('statDelivered').textContent = stats.deliveredOrders || 0;
      document.getElementById('statPending').textContent = stats.pendingOrders || 0;
    }
  }

  function timeline(order) {
    if (order.status === 'cancelled') return '<p style="color:var(--err);font-weight:600;margin:12px 0 0">Đơn đã hủy</p>';
    const steps = ['pending', 'shipping', 'delivered'];
    const idx = steps.indexOf(order.status);
    return `<div class="timeline">${steps.map((s, i) =>
      `<div class="step ${i <= idx ? 'done' : ''}">${STATUS_LABELS[s]}</div>`).join('')}</div>`;
  }

  async function loadOrders() {
    const container = document.getElementById('ordersContainer');
    const { escapeHtml, formatPrice } = window.ShoeApi;
    try {
      const data = await window.ShoeApi.get('/api/orders/my');
      const orders = data.orders || [];
      if (!orders.length) {
        container.innerHTML = '<p style="color:var(--muted)">Bạn chưa có đơn hàng nào. <a href="/products">Mua sắm ngay</a></p>';
        return;
      }
      container.innerHTML = orders.map((order) => {
        const items = (order.items || []).map((it) =>
          `<div style="font-size:13.5px;color:#3c4a5a;margin:4px 0">• ${escapeHtml(it.productName)} (Size ${escapeHtml(it.size)}, ${escapeHtml(it.color)}) × ${it.quantity} — ${formatPrice(it.unitPrice)}${order.status === 'delivered' ? ` · <a href="/products/${encodeURIComponent(it.productId)}#reviews" style="color:var(--accent-dark);font-weight:700">Đánh giá sản phẩm</a>` : ''}</div>`
        ).join('');
        const couponLine = order.discountAmount > 0
          ? `<div style="font-size:13.5px;color:var(--ok);font-weight:700;margin-top:8px">Mã giảm giá ${escapeHtml(order.couponCode || '')}: -${formatPrice(order.discountAmount)}${order.subtotalAmount ? ` (tạm tính ${formatPrice(order.subtotalAmount)}${order.shippingFee ? `, phí giao ${formatPrice(order.shippingFee)}` : ''})` : ''}</div>`
          : '';
        const canConfirm = ['bank_transfer', 'momo', 'zalopay', 'vnpay'].includes(order.paymentMethod)
          && ['unpaid', 'failed'].includes(order.paymentStatus) && order.status !== 'cancelled';
        const canRetryCard = order.paymentMethod === 'card'
          && ['unpaid', 'failed'].includes(order.paymentStatus) && order.status !== 'cancelled';
        return `<article class="order-item">
          <div class="order-header">
            <div><strong>Đơn hàng #${order.id}</strong>
              <div style="font-size:12.5px;color:var(--muted)">${fmtDate(order.createdAt)} · Giao tới: ${escapeHtml(order.shippingName)} - ${escapeHtml(order.shippingPhone)}</div>
              <div style="font-size:12.5px;color:var(--muted)">${escapeHtml(order.shippingAddress)}</div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <span class="badge ${escapeHtml(order.status)}">${STATUS_LABELS[order.status] || escapeHtml(order.status)}</span>
              <span class="badge ${escapeHtml(order.paymentStatus)}">${PAYMENT_STATUS_LABELS[order.paymentStatus] || escapeHtml(order.paymentStatus)}</span>
            </div>
          </div>
          ${timeline(order)}
          <div style="margin-top:10px">${items}</div>
          ${couponLine}
          <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-top:12px;padding-top:12px;border-top:1px solid var(--line)">
            <span>${PAYMENT_LABELS[order.paymentMethod] || escapeHtml(order.paymentMethod)}${order.paymentDetail ? ` · ${escapeHtml(order.paymentDetail)}` : ''}</span>
            <strong>Tổng: <span style="color:var(--accent-dark)">${formatPrice(order.totalAmount)}</span></strong>
          </div>
          <div class="order-actions">
            ${canConfirm ? `<button type="button" class="btn btn-primary btn-sm btn-confirm-pay" data-id="${order.id}">${order.paymentMethod === 'bank_transfer' ? 'Tôi đã chuyển khoản' : 'Xác nhận thanh toán ví (thử nghiệm)'}</button>` : ''}
            ${canRetryCard ? `<button type="button" class="btn btn-primary btn-sm btn-retry-card" data-id="${order.id}">Thanh toán lại bằng thẻ</button>` : ''}
            ${order.status === 'pending' ? `<button type="button" class="btn btn-danger btn-sm btn-cancel-order" data-id="${order.id}">Hủy đơn</button>` : ''}
          </div>
          <div class="card-retry-box" id="cardRetry-${order.id}" hidden style="margin-top:14px">
            <p class="form-hint">Thông tin thẻ không được lưu trên hệ thống. Thanh toán thẻ đang ở chế độ thử nghiệm.</p>
            <div class="form-row" style="margin-top:10px">
              <div class="form-group"><label>Số thẻ</label><input type="text" class="retry-number" inputmode="numeric" maxlength="23" placeholder="•••• •••• •••• ••••"></div>
              <div class="form-group"><label>Tên chủ thẻ</label><input type="text" class="retry-holder" placeholder="NGUYEN VAN A"></div>
            </div>
            <div class="form-row">
              <div class="form-group"><label>Hạn (MM/YY)</label><input type="text" class="retry-expiry" maxlength="5" placeholder="12/28"></div>
              <div class="form-group"><label>CVV</label><input type="password" class="retry-cvv" maxlength="4" placeholder="123"></div>
            </div>
            <button type="button" class="btn btn-accent btn-sm btn-submit-retry" data-id="${order.id}">Thanh toán</button>
          </div>
        </article>`;
      }).join('');

      container.querySelectorAll('.btn-cancel-order').forEach((btn) => btn.addEventListener('click', async () => {
        if (!confirm(`Hủy đơn hàng #${btn.dataset.id}?`)) return;
        try {
          await window.ShoeApi.post(`/api/orders/${btn.dataset.id}/cancel`);
          showAlert(`Đã hủy đơn #${btn.dataset.id}. Đơn đã thanh toán sẽ được ghi nhận hoàn tiền.`);
          await refresh();
        } catch (err) { showAlert(err.message, 'error'); }
      }));
      container.querySelectorAll('.btn-confirm-pay').forEach((btn) => btn.addEventListener('click', async () => {
        btn.disabled = true;
        try {
          const data = await window.ShoeApi.post(`/api/orders/${btn.dataset.id}/payment/confirm`);
          showAlert(data.message);
          await refresh();
        } catch (err) { showAlert(err.message, 'error'); btn.disabled = false; }
      }));
      container.querySelectorAll('.btn-retry-card').forEach((btn) => btn.addEventListener('click', () => {
        document.getElementById(`cardRetry-${btn.dataset.id}`).hidden = false;
      }));
      container.querySelectorAll('.btn-submit-retry').forEach((btn) => btn.addEventListener('click', async () => {
        const box = document.getElementById(`cardRetry-${btn.dataset.id}`);
        btn.disabled = true;
        try {
          const data = await window.ShoeApi.post(`/api/orders/${btn.dataset.id}/payment/card`, {
            card: {
              number: box.querySelector('.retry-number').value,
              holder: box.querySelector('.retry-holder').value.trim(),
              expiry: box.querySelector('.retry-expiry').value.trim(),
              cvv: box.querySelector('.retry-cvv').value.trim(),
            },
          });
          showAlert(data.message, data.order.paymentStatus === 'paid' ? 'success' : 'error');
          await refresh();
        } catch (err) { showAlert(err.message, 'error'); btn.disabled = false; }
      }));
    } catch (err) {
      container.innerHTML = `<p style="color:var(--err)">${escapeHtml(err.message)}</p>`;
    }
  }

  async function loadWishlist() {
    const container = document.getElementById('wishlistContainer');
    if (!container) return;
    try {
      const data = await window.ShoeApi.get('/api/wishlist');
      const items = data.items || [];
      if (!items.length) {
        container.innerHTML = '<p style="color:var(--muted)">Bạn chưa yêu thích sản phẩm nào. Bấm biểu tượng trái tim trên sản phẩm để lưu lại. <a href="/products">Khám phá ngay</a></p>';
        return;
      }
      container.innerHTML = `<div class="wishlist-grid">${items.map((item) => `
        <div class="product-card">
          ${item.discount ? `<span class="discount-badge">SALE -${item.discount}%</span>` : ''}
          <button type="button" class="wishlist-btn active" data-wishlist-id="${window.ShoeApi.escapeHtml(item.id)}" aria-label="Bỏ khỏi danh sách yêu thích" aria-pressed="true"><i class="ti-heart" aria-hidden="true"></i></button>
          <a class="product-card-link" href="/products/${encodeURIComponent(item.id)}">
            <span class="product-thumb"><img class="product-img" src="${window.ShoeApi.escapeHtml(item.image || '/assets/img/hero-sneaker.jpg')}" alt="${window.ShoeApi.escapeHtml(item.name)}" loading="lazy"></span>
            <span class="product-meta">
              <span class="product-brand">${window.ShoeApi.escapeHtml(item.brand || '')}</span>
              <span class="product-name">${window.ShoeApi.escapeHtml(item.name)}</span>
              ${window.ShoeApi.ratingLine(item)}
              <span class="product-prices"><span class="price-new">${window.ShoeApi.formatPrice(item.finalPrice)}</span></span>
              <span style="font-size:13px;color:${item.totalStock > 0 ? 'var(--ok)' : 'var(--err)'};font-weight:700">${item.isActive ? (item.totalStock > 0 ? 'Còn hàng' : 'Hết hàng') : 'Ngừng bán'}</span>
            </span>
          </a>
        </div>`).join('')}</div>`;
      if (window.paintWishlist) window.paintWishlist();
    } catch (err) {
      container.innerHTML = `<p style="color:var(--err)">${window.ShoeApi.escapeHtml(err.message)}</p>`;
    }
  }

  async function refresh() {
    const me = await window.ShoeApi.get('/api/auth/me');
    renderUser(me.user, me.stats);
    await Promise.all([loadOrders(), loadWishlist()]);
  }

  document.addEventListener('wishlist-changed', () => loadWishlist());

  document.addEventListener('DOMContentLoaded', async () => {
    const phone = document.getElementById('pfPhone');
    phone.addEventListener('input', () => { phone.value = phone.value.replace(/\D/g, '').slice(0, 10); });

    try { await refresh(); } catch (err) {
      if (err.status === 401) window.location.href = '/login';
    }

    document.getElementById('profileForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const val = (id) => document.getElementById(id).value.trim();
      if (!/^0\d{9}$/.test(val('pfPhone'))) {
        showAlert('Số điện thoại phải gồm đúng 10 chữ số và bắt đầu bằng 0.', 'error');
        return;
      }
      const btn = document.getElementById('saveProfileBtn');
      btn.disabled = true;
      try {
        const data = await window.ShoeApi.put('/api/auth/profile', {
          fullname: val('pfFullname'), phone: val('pfPhone'), dob: val('pfDob'),
          gender: val('pfGender'), address: val('pfAddress'), ward: val('pfWard'),
          district: val('pfDistrict'), province: val('pfProvince'),
        });
        showAlert(data.message || 'Đã cập nhật hồ sơ');
        await refresh();
      } catch (err) { showAlert(err.message, 'error'); } finally { btn.disabled = false; }
    });

  });
})();
