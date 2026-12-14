// checkout.js - COD / bank transfer QR / card / wallets / coupons
(function () {
  'use strict';
  let currentSubtotal = 0;
  let appliedCoupon = null; // { code, discountAmount }
  const WALLET_LABELS = { momo: 'Ví MoMo', zalopay: 'Ví ZaloPay', vnpay: 'VNPay' };

  function showAlert(msg, type = 'error') {
    const el = document.getElementById('checkoutAlert');
    el.textContent = msg;
    el.className = `alert ${type}`;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function selectedPayment() {
    const el = document.querySelector('input[name="payment"]:checked');
    return el ? el.value : 'cod';
  }

  function updateTotals() {
    const { formatPrice } = window.ShoeApi;
    const shippingEl = document.querySelector('input[name="shipping"]:checked');
    const fee = shippingEl && shippingEl.value === 'express' ? 30000 : 0;
    const discount = appliedCoupon ? Math.min(appliedCoupon.discountAmount, currentSubtotal) : 0;
    document.getElementById('subtotal').textContent = formatPrice(currentSubtotal);
    document.getElementById('discountRow').hidden = discount <= 0;
    if (discount > 0) {
      document.getElementById('discountCodeLabel').textContent = ' (' + appliedCoupon.code + ')';
      document.getElementById('discountAmount').textContent = `-${formatPrice(discount)}`;
    }
    document.getElementById('shippingFee').textContent = fee ? formatPrice(fee) : 'Miễn phí';
    document.getElementById('totalAmount').textContent = formatPrice(currentSubtotal - discount + fee);
  }

  function updatePaymentPanels() {
    const method = selectedPayment();
    document.getElementById('bankPanel').hidden = method !== 'bank_transfer';
    document.getElementById('cardPanel').hidden = method !== 'card';
    document.getElementById('walletPanel').hidden = !WALLET_LABELS[method];
    if (WALLET_LABELS[method]) document.getElementById('walletTitle').textContent = WALLET_LABELS[method];
    const btn = document.getElementById('placeOrderBtn');
    btn.textContent = method === 'card' ? 'Thanh toán & đặt hàng' : 'Đặt hàng';
  }

  async function loadPaymentConfig() {
    try {
      const cfg = await window.ShoeApi.get('/api/payment/config');
      const box = document.getElementById('bankConfigInfo');
      if (cfg.bank) {
        box.innerHTML = `Ngân hàng: <strong>${window.ShoeApi.escapeHtml(cfg.bank.bankName || '')}</strong><br>` +
          `Số tài khoản: <strong>${window.ShoeApi.escapeHtml(cfg.bank.accountNumber)}</strong><br>` +
          `Chủ tài khoản: <strong>${window.ShoeApi.escapeHtml(cfg.bank.accountName)}</strong>` +
          (cfg.bank.demo
            ? '<br><span class="form-hint">Chế độ thử nghiệm: chưa cấu hình tài khoản thật, không chuyển tiền thật.</span>'
            : '');
      }
    } catch (err) { /* keep default text */ }
  }

  function copyText(text, btn) {
    const done = () => { btn.textContent = 'Đã chép'; setTimeout(() => { btn.textContent = 'Sao chép'; }, 1500); };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy());
    } else {
      fallbackCopy();
    }
    function fallbackCopy() {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { /* clipboard unavailable */ }
      ta.remove();
    }
  }

  function renderPaymentResult(order, info) {
    const { escapeHtml, formatPrice } = window.ShoeApi;
    const box = document.getElementById('paymentResult');
    box.hidden = false;
    let html = `<h3 style="margin:0 0 8px">Đơn hàng #${order.id} đã được tạo</h3>`;

    if (order.paymentMethod === 'cod') {
      html += `<p>Vui lòng chuẩn bị <strong>${formatPrice(order.totalAmount)}</strong> tiền mặt khi nhận hàng.</p>`;
    } else if (order.paymentMethod === 'card') {
      html += `<p>Thanh toán thẻ thành công (${escapeHtml(order.paymentDetail || '')}).</p>
        <p class="form-hint">Chế độ thử nghiệm: không phát sinh giao dịch thật, chưa tích hợp cổng thanh toán.</p>`;
    } else if (info && info.qrDataUrl) {
      const isBank = order.paymentMethod === 'bank_transfer';
      html += `<div class="qr-box">
        <p>${isBank
          ? (info.bank && info.bank.demo
            ? 'Mã QR chuyển khoản (chế độ thử nghiệm, không chuyển tiền thật)'
            : 'Quét mã VietQR bằng app ngân hàng')
          : `Mã QR ${escapeHtml(info.walletLabel || 'ví')} (chế độ thử nghiệm)`}</p>
        <img src="${info.qrDataUrl}" alt="Mã QR thanh toán đơn ${order.id}">
        <div class="bank-info">`;
      if (isBank && info.bank) {
        html += `
          <div class="row"><span>Ngân hàng</span><strong>${escapeHtml(info.bank.bankName || '')}</strong></div>
          <div class="row"><span>Số tài khoản</span><span><strong>${escapeHtml(info.bank.accountNumber)}</strong>
            <button type="button" class="copy-btn" data-copy="${escapeHtml(info.bank.accountNumber)}">Sao chép</button></span></div>
          <div class="row"><span>Chủ tài khoản</span><strong>${escapeHtml(info.bank.accountName)}</strong></div>`;
      }
      html += `
          <div class="row"><span>Số tiền</span><span><strong>${formatPrice(info.amount)}</strong>
            <button type="button" class="copy-btn" data-copy="${info.amount}">Sao chép</button></span></div>
          <div class="row"><span>Nội dung</span><span><strong>${escapeHtml(info.note)}</strong>
            <button type="button" class="copy-btn" data-copy="${escapeHtml(info.note)}">Sao chép</button></span></div>
        </div>
        <button type="button" class="btn btn-primary" id="confirmPaidBtn">
          ${isBank ? 'Tôi đã chuyển khoản' : 'Xác nhận thanh toán thử nghiệm'}
        </button>
        <p class="form-hint">${isBank
          ? (info.bank && info.bank.demo
            ? 'Tài khoản demo: bấm nút trên để mô phỏng đã chuyển khoản, đơn chuyển sang chờ cửa hàng xác nhận.'
            : 'Sau khi bấm, đơn chuyển sang chờ cửa hàng xác nhận đã nhận tiền.')
          : 'Ví đang ở chế độ thử nghiệm, chưa tích hợp cổng thanh toán thật: mã QR này không quét trả tiền được trên ứng dụng ví. Bấm nút trên chỉ để mô phỏng xác nhận thanh toán.'}</p>
      </div>`;
    }
    html += `<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px">
      <a class="btn btn-ghost" href="/profile">Xem đơn hàng của tôi</a>
      <a class="btn btn-ghost" href="/products">Tiếp tục mua sắm</a></div>`;
    box.innerHTML = html;
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });

    box.querySelectorAll('.copy-btn').forEach((b) =>
      b.addEventListener('click', () => copyText(b.dataset.copy, b)));
    const confirmBtn = document.getElementById('confirmPaidBtn');
    if (confirmBtn) {
      confirmBtn.addEventListener('click', async () => {
        confirmBtn.disabled = true;
        try {
          const data = await window.ShoeApi.post(`/api/orders/${order.id}/payment/confirm`);
          showAlert(data.message, 'success');
          confirmBtn.textContent = data.order.paymentStatus === 'paid' ? 'Đã thanh toán' : 'Đã ghi nhận, chờ xác nhận';
        } catch (err) {
          showAlert(err.message || 'Không xác nhận được thanh toán');
          confirmBtn.disabled = false;
        }
      });
    }
  }

  async function loadCheckoutData() {
    const { escapeHtml, formatPrice } = window.ShoeApi;
    try {
      const me = await window.ShoeApi.get('/api/auth/me');
      const user = me.user || me;
      document.getElementById('shippingName').value = user.fullname || '';
      document.getElementById('shippingPhone').value = user.phone || '';
      document.getElementById('shippingAddress').value = user.fullAddress || user.address || '';
    } catch (err) {
      if (err.status === 401) { window.location.href = '/login'; return; }
    }
    try {
      const data = await window.ShoeApi.get('/api/cart');
      const items = data.items || [];
      const container = document.getElementById('orderItemsContainer');
      document.getElementById('placeOrderBtn').disabled = items.length === 0;
      if (items.length === 0) {
        container.innerHTML = '<p style="color:var(--muted)">Giỏ hàng trống. <a href="/products">Mua sắm ngay</a></p>';
        currentSubtotal = 0; updateTotals(); return;
      }
      currentSubtotal = 0;
      container.innerHTML = items.map((item) => {
        const price = item.final_price ?? item.finalPrice ?? item.unitPrice ?? item.price ?? 0;
        const qty = item.quantity || 1;
        currentSubtotal += price * qty;
        return `<div style="display:flex;gap:12px;padding:10px 0;border-bottom:1px solid var(--line)">
          <img src="${escapeHtml(item.image || '/assets/img/hero-sneaker.jpg')}" alt="" style="width:60px;height:60px;object-fit:cover;border-radius:10px">
          <div style="flex:1">
            <div style="font-weight:600;font-size:14px">${escapeHtml(item.productName || item.name || 'Sản phẩm')}</div>
            <div style="font-size:12.5px;color:var(--muted)">Size ${escapeHtml(item.size)} | ${escapeHtml(item.color)} | SL ${qty}</div>
            <div style="font-weight:700;color:var(--accent-dark)">${formatPrice(price * qty)}</div>
          </div></div>`;
      }).join('');
      updateTotals();
    } catch (err) {
      showAlert(err.message || 'Không thể tải giỏ hàng');
    }
  }

  function setCouponMessage(msg, type) {
    const el = document.getElementById('couponMsg');
    el.textContent = msg || '';
    el.className = `coupon-msg${msg ? ' ' + type : ''}`;
  }

  async function applyCoupon(code) {
    const input = document.getElementById('couponCode');
    const value = (code || input.value || '').trim().toUpperCase();
    if (!value) { setCouponMessage('Vui lòng nhập mã giảm giá.', 'error'); return; }
    input.value = value;
    const btn = document.getElementById('applyCouponBtn');
    btn.disabled = true;
    try {
      const data = await window.ShoeApi.post('/api/coupons/validate', { code: value });
      appliedCoupon = { code: data.coupon.code, discountAmount: data.discountAmount };
      document.getElementById('removeCouponBtn').hidden = false;
      setCouponMessage(
        `${data.message}: giảm ${window.ShoeApi.formatPrice(data.discountAmount)}`,
        'success'
      );
      updateTotals();
    } catch (err) {
      appliedCoupon = null;
      document.getElementById('removeCouponBtn').hidden = true;
      setCouponMessage(err.message || 'Không áp dụng được mã giảm giá.', 'error');
      updateTotals();
    } finally {
      btn.disabled = false;
    }
  }

  async function loadCoupons() {
    try {
      const data = await window.ShoeApi.get('/api/coupons');
      const box = document.getElementById('couponChips');
      const { escapeHtml } = window.ShoeApi;
      box.innerHTML = (data.coupons || []).map((c) =>
        `<button type="button" class="coupon-chip" data-coupon="${escapeHtml(c.code)}">${escapeHtml(c.code)}<small>${escapeHtml(c.description)}</small></button>`
      ).join('');
      box.querySelectorAll('[data-coupon]').forEach((chip) =>
        chip.addEventListener('click', () => applyCoupon(chip.dataset.coupon)));
    } catch (err) { /* coupons are optional */ }
  }

  document.addEventListener('DOMContentLoaded', () => {
    loadCheckoutData();
    loadCoupons();
    document.getElementById('applyCouponBtn').addEventListener('click', () => applyCoupon());
    document.getElementById('couponCode').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); applyCoupon(); }
    });
    document.getElementById('removeCouponBtn').addEventListener('click', () => {
      appliedCoupon = null;
      document.getElementById('couponCode').value = '';
      document.getElementById('removeCouponBtn').hidden = true;
      setCouponMessage('', '');
      updateTotals();
    });
    loadPaymentConfig();
    updatePaymentPanels();
    document.querySelectorAll('input[name="shipping"]').forEach((r) => r.addEventListener('change', updateTotals));
    document.querySelectorAll('input[name="payment"]').forEach((r) => r.addEventListener('change', updatePaymentPanels));

    const phone = document.getElementById('shippingPhone');
    phone.addEventListener('input', () => { phone.value = phone.value.replace(/\D/g, '').slice(0, 10); });
    const cardNumber = document.getElementById('cardNumber');
    cardNumber.addEventListener('input', () => {
      cardNumber.value = cardNumber.value.replace(/\D/g, '').slice(0, 19).replace(/(.{4})/g, '$1 ').trim();
    });
    const expiry = document.getElementById('cardExpiry');
    expiry.addEventListener('input', () => {
      let v = expiry.value.replace(/\D/g, '').slice(0, 4);
      if (v.length > 2) v = `${v.slice(0, 2)}/${v.slice(2)}`;
      expiry.value = v;
    });
    const cvv = document.getElementById('cardCvv');
    cvv.addEventListener('input', () => { cvv.value = cvv.value.replace(/\D/g, '').slice(0, 4); });

    let orderPlaced = false;
    document.getElementById('checkoutForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (orderPlaced) return;
      const btn = document.getElementById('placeOrderBtn');
      const method = selectedPayment();
      const payload = {
        shippingName: document.getElementById('shippingName').value.trim(),
        shippingPhone: phone.value.trim(),
        shippingAddress: document.getElementById('shippingAddress').value.trim(),
        shippingMethod: document.querySelector('input[name="shipping"]:checked').value,
        paymentMethod: method,
        couponCode: appliedCoupon ? appliedCoupon.code : '',
        notes: document.getElementById('notes').value.trim(),
      };
      if (!/^0\d{9}$/.test(payload.shippingPhone)) {
        showAlert('Số điện thoại phải gồm đúng 10 chữ số và bắt đầu bằng 0.');
        phone.focus(); return;
      }
      if (method === 'card') {
        payload.card = {
          number: cardNumber.value,
          holder: document.getElementById('cardHolder').value.trim(),
          expiry: expiry.value.trim(),
          cvv: cvv.value.trim(),
        };
        if (!payload.card.number || !payload.card.holder || !payload.card.expiry || !payload.card.cvv) {
          showAlert('Vui lòng nhập đầy đủ thông tin thẻ.');
          return;
        }
      }
      btn.disabled = true; btn.textContent = 'Đang xử lý...';
      try {
        const data = await window.ShoeApi.post('/api/orders', payload);
        if (window.updateCartBadge) window.updateCartBadge();
        showAlert(data.message, 'success');
        orderPlaced = true;
        renderPaymentResult(data.order, data.paymentInfo);
        btn.textContent = 'Đã đặt hàng';
      } catch (err) {
        showAlert(err.message || 'Đặt hàng thất bại');
        btn.disabled = false; updatePaymentPanels();
      }
    });
  });
})();
