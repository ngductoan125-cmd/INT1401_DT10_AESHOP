// admin.js - Admin Dashboard (Stats, Products & ProductVariant Stock, Orders)
(function () {
  'use strict';

  let currentVariantProductId = null;

  function showAdminAlert(msg, isError = false) {
    const el = document.getElementById('adminAlert');
    if (!el) return;
    el.textContent = msg;
    el.style.display = 'block';
    el.style.background = isError ? '#f8d7da' : '#d4edda';
    el.style.color = isError ? '#721c24' : '#155724';
  }

  async function loadStats() {
    const { formatPrice, escapeHtml } = window.ShoeApi;
    try {
      const stats = await window.ShoeApi.get('/api/admin/stats');
      document.getElementById('statTotalRevenue').textContent = formatPrice(stats.totalRevenue || 0);
      const counts = stats.statusCounts || stats.orderCountsByStatus || stats.countsByStatus || {};
      document.getElementById('statPending').textContent = counts.pending || 0;
      document.getElementById('statShipping').textContent = counts.shipping || 0;
      document.getElementById('statDelivered').textContent = counts.delivered || 0;
      document.getElementById('statPaidRevenue').textContent = formatPrice(stats.paidRevenue || 0);
      document.getElementById('statPendingPayments').textContent = stats.pendingPayments || 0;
      document.getElementById('statProducts').textContent = stats.totalProducts || 0;
      document.getElementById('statCustomers').textContent = stats.totalCustomers || 0;

      const topBody = document.getElementById('topProductsBody');
      const top = stats.topSellingProducts || stats.topProducts || [];
      if (top.length === 0) {
        topBody.innerHTML = '<tr><td colspan="4">Chưa có dữ liệu bán hàng</td></tr>';
      } else {
        topBody.innerHTML = top
          .map(
            (p) => `
            <tr>
              <td>${escapeHtml(p.productId ?? p.product_id ?? p.id)}</td>
              <td>${escapeHtml(p.productName ?? p.product_name ?? p.name)}</td>
              <td>${p.totalSold ?? p.total_quantity ?? p.quantity ?? 0}</td>
              <td>${formatPrice(p.revenue ?? p.total_revenue ?? 0)}</td>
            </tr>`
          )
          .join('');
      }
    } catch (err) {
      showAdminAlert(err.message, true);
    }
  }

  async function loadProducts() {
    const { formatPrice, escapeHtml } = window.ShoeApi;
    const body = document.getElementById('adminProductsBody');
    try {
      const data = await window.ShoeApi.get('/api/products?includeInactive=true');
      const products = Array.isArray(data) ? data : (data.products || []);
      body.innerHTML = products
        .map((p) => {
          const rawActive = p.isActive ?? p.is_active;
          const active = rawActive !== 0 && rawActive !== false;
          return `
            <tr>
              <td>${escapeHtml(p.id)}</td>
              <td>${escapeHtml(p.name)}</td>
              <td>${escapeHtml(p.brand)}</td>
              <td>${formatPrice(p.final_price ?? p.finalPrice ?? p.price)}</td>
              <td>${active ? '<span style="color:#27ae60;font-weight:600;">Đang bán</span>' : '<span style="color:#999;">Đã ẩn</span>'}</td>
              <td>
                <button type="button" class="btn btn-primary btn-variants" data-id="${escapeHtml(p.id)}" data-name="${escapeHtml(p.name)}">Tồn kho</button>
                <button type="button" class="btn btn-success btn-edit-product" data-id="${escapeHtml(p.id)}">Sửa</button>
                <button type="button" class="btn btn-warning btn-toggle" data-id="${escapeHtml(p.id)}">${active ? 'Ẩn' : 'Hiện'}</button>
              </td>
            </tr>`;
        })
        .join('');

      body.querySelectorAll('.btn-toggle').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            await window.ShoeApi.patch(`/api/admin/products/${encodeURIComponent(btn.dataset.id)}/toggle`);
            showAdminAlert('Đã cập nhật trạng thái sản phẩm.', false);
            await loadProducts();
          } catch (err) {
            showAdminAlert(err.message, true);
          }
        });
      });

      body.querySelectorAll('.btn-variants').forEach((btn) => {
        btn.addEventListener('click', () => openVariantModal(btn.dataset.id, btn.dataset.name));
      });

      body.querySelectorAll('.btn-edit-product').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            const data = await window.ShoeApi.get(`/api/products/${encodeURIComponent(btn.dataset.id)}`);
            const prod = (data && data.product) || data;
            document.getElementById('prodEditMode').value = 'edit';
            document.getElementById('productModalTitle').textContent = 'Sửa sản phẩm';
            const idInput = document.getElementById('prodId');
            idInput.value = prod.id;
            idInput.readOnly = true;
            document.getElementById('prodName').value = prod.name || '';
            document.getElementById('prodBrand').value = prod.brand || 'NIKE';
            document.getElementById('prodPrice').value = prod.price ?? '';
            document.getElementById('prodDiscount').value = prod.discount ?? 0;
            document.getElementById('prodImage').value = prod.image || '';
            document.getElementById('prodDesc').value = prod.description || '';
            document.getElementById('productModal').classList.add('active');
          } catch (err) {
            showAdminAlert(err.message, true);
          }
        });
      });
    } catch (err) {
      body.innerHTML = `<tr><td colspan="6" style="color:#e74c3c;">${escapeHtml(err.message)}</td></tr>`;
    }
  }

  async function openVariantModal(productId, productName) {
    currentVariantProductId = productId;
    document.getElementById('variantModalTitle').textContent = `Tồn kho: ${productName}`;
    document.getElementById('variantModal').classList.add('active');
    await loadVariants(productId);
  }

  async function loadVariants(productId) {
    const container = document.getElementById('variantListContainer');
    const { escapeHtml } = window.ShoeApi;
    try {
      const data = await window.ShoeApi.get(`/api/products/${encodeURIComponent(productId)}`);
      const product = (data && data.product) || data;
      const variants = product.variants || [];
      if (variants.length === 0) {
        container.innerHTML = '<p style="color:#666;">Chưa có biến thể nào.</p>';
        return;
      }
      container.innerHTML = `
        <table>
          <thead><tr><th>Size</th><th>Màu</th><th>Tồn kho</th><th>Lưu</th></tr></thead>
          <tbody>
            ${variants
              .map(
                (v) => `
                <tr>
                  <td>${v.size}</td>
                  <td>${escapeHtml(v.color)}</td>
                  <td><input type="number" min="0" value="${v.stock}" id="stockInput-${v.id}" style="width:70px;padding:4px;"></td>
                  <td><button type="button" class="btn btn-primary btn-save-stock" data-variant-id="${v.id}">Cập nhật</button></td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      `;
      container.querySelectorAll('.btn-save-stock').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const vid = btn.dataset.variantId;
          const stock = parseInt(document.getElementById(`stockInput-${vid}`).value, 10);
          try {
            await window.ShoeApi.put(`/api/admin/variants/${vid}/stock`, { stock });
            showAdminAlert('Đã cập nhật tồn kho.', false);
          } catch (err) {
            showAdminAlert(err.message, true);
          }
        });
      });
    } catch (err) {
      container.innerHTML = `<p style="color:#e74c3c;">${escapeHtml(err.message)}</p>`;
    }
  }

  const PAYMENT_LABELS = {
    cod: 'COD', bank_transfer: 'Chuyển khoản/QR', card: 'Thẻ',
    momo: 'MoMo', zalopay: 'ZaloPay', vnpay: 'VNPay',
  };
  const PAYMENT_STATUS_LABELS = {
    unpaid: 'Chưa thanh toán', pending: 'Chờ xác nhận tiền', paid: 'Đã thanh toán',
    failed: 'Thất bại', refunded: 'Đã hoàn tiền',
  };
  const STATUS_LABELS = { pending: 'Chờ xác nhận', shipping: 'Đang giao', delivered: 'Hoàn thành', cancelled: 'Đã hủy' };

  async function loadOrders() {
    const { formatPrice, escapeHtml } = window.ShoeApi;
    const body = document.getElementById('adminOrdersBody');
    try {
      const data = await window.ShoeApi.get('/api/admin/orders');
      const orders = Array.isArray(data) ? data : (data.orders || []);
      if (!orders.length) {
        body.innerHTML = '<tr><td colspan="6">Chưa có đơn hàng nào</td></tr>';
        return;
      }
      body.innerHTML = orders.map((o) => {
        let transitions = { pending: ['shipping', 'cancelled'], shipping: ['delivered'], delivered: [], cancelled: [] }[o.status] || [];
        if (o.paymentMethod !== 'cod' && o.paymentStatus !== 'paid') {
          transitions = transitions.filter((st) => st === 'cancelled');
        }
        const payActions = [];
        if (['pending', 'unpaid', 'failed'].includes(o.paymentStatus) && o.status !== 'cancelled') {
          payActions.push(`<button type="button" class="btn btn-success btn-sm btn-pay-confirm" data-order-id="${o.id}">Xác nhận đã nhận tiền</button>`);
        }
        if (o.paymentStatus === 'pending') {
          payActions.push(`<button type="button" class="btn btn-secondary btn-sm btn-pay-fail" data-order-id="${o.id}">Chưa nhận được</button>`);
        }
        if (o.paymentStatus === 'paid') {
          payActions.push(`<button type="button" class="btn btn-secondary btn-sm btn-pay-refund" data-order-id="${o.id}">Hoàn tiền</button>`);
        }
        return `<tr>
          <td><strong>#${o.id}</strong><div style="font-size:12px;color:var(--muted)">${escapeHtml(String(o.createdAt || '').slice(0, 16))}</div></td>
          <td>${escapeHtml(o.customerName || o.shippingName || '')}
            <div style="font-size:12px;color:var(--muted)">${escapeHtml(o.customerEmail || '')}<br>${escapeHtml(o.shippingPhone || '')}</div></td>
          <td><strong>${formatPrice(o.totalAmount || 0)}</strong></td>
          <td>${PAYMENT_LABELS[o.paymentMethod] || escapeHtml(o.paymentMethod)}
            <div style="margin:5px 0"><span class="badge ${escapeHtml(o.paymentStatus)}">${PAYMENT_STATUS_LABELS[o.paymentStatus] || escapeHtml(o.paymentStatus)}</span></div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">${payActions.join('')}</div></td>
          <td><span class="badge ${escapeHtml(o.status)}">${STATUS_LABELS[o.status] || escapeHtml(o.status)}</span></td>
          <td>
            <select id="orderStatus-${o.id}" style="padding:8px;border-radius:8px;border:1px solid var(--line)" ${transitions.length ? '' : 'disabled'}>
              ${[o.status, ...transitions].map((st) => `<option value="${st}" ${st === o.status ? 'selected' : ''}>${STATUS_LABELS[st] || st}</option>`).join('')}
            </select>
            <button type="button" class="btn btn-primary btn-sm btn-update-order" data-order-id="${o.id}" ${transitions.length ? '' : 'disabled'}>Lưu</button>
          </td>
        </tr>`;
      }).join('');

      const bindPayment = (selector, status, label) => {
        body.querySelectorAll(selector).forEach((btn) => btn.addEventListener('click', async () => {
          btn.disabled = true;
          try {
            await window.ShoeApi.patch(`/api/admin/orders/${btn.dataset.orderId}/payment`, { paymentStatus: status });
            showAdminAlert(`Đơn #${btn.dataset.orderId}: ${label}.`, false);
            await loadOrders(); await loadStats();
          } catch (err) { showAdminAlert(err.message, true); btn.disabled = false; }
        }));
      };
      bindPayment('.btn-pay-confirm', 'paid', 'đã xác nhận nhận tiền');
      bindPayment('.btn-pay-fail', 'failed', 'đã đánh dấu chưa nhận được tiền');
      bindPayment('.btn-pay-refund', 'refunded', 'đã ghi nhận hoàn tiền');

      body.querySelectorAll('.btn-update-order').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const oid = btn.dataset.orderId;
          const nextStatus = document.getElementById(`orderStatus-${oid}`).value;
          try {
            await window.ShoeApi.patch(`/api/admin/orders/${oid}/status`, { status: nextStatus });
            showAdminAlert(`Đã cập nhật đơn #${oid} sang ${STATUS_LABELS[nextStatus] || nextStatus}.`, false);
            await loadOrders(); await loadStats();
          } catch (err) { showAdminAlert(err.message, true); }
        });
      });
    } catch (err) {
      body.innerHTML = `<tr><td colspan="6" style="color:var(--err)">${escapeHtml(err.message)}</td></tr>`;
    }
  }

  async function loadCustomers() {
    const { formatPrice, escapeHtml } = window.ShoeApi;
    const body = document.getElementById('adminCustomersBody');
    if (!body) return;
    try {
      const data = await window.ShoeApi.get('/api/auth/admin/customers');
      const customers = data.customers || [];
      body.innerHTML = customers.map((c) => `<tr>
        <td><strong>${escapeHtml(c.fullname)}</strong>
          <div style="font-size:12px;color:var(--muted)">@${escapeHtml(c.username)} · từ ${escapeHtml(String(c.createdAt || '').slice(0, 10))}</div></td>
        <td>${escapeHtml(c.email)}<div style="font-size:12px;color:var(--muted)">${escapeHtml(c.phone || '-')}</div>
          ${c.emailVerified ? '<span class="badge paid">Email đã xác thực</span>' : '<span class="badge unpaid">Chưa xác thực</span>'}</td>
        <td>${escapeHtml(c.fullAddress || c.address || '-')}</td>
        <td>${c.role === 'admin' ? '<span class="badge shipping">Admin</span>' : 'Khách'}</td>
        <td>${c.orderCount || 0}</td>
        <td><strong>${formatPrice(c.totalSpent || 0)}</strong></td>
      </tr>`).join('') || '<tr><td colspan="6">Chưa có khách hàng</td></tr>';
    } catch (err) {
      body.innerHTML = `<tr><td colspan="6" style="color:var(--err)">${escapeHtml(err.message)}</td></tr>`;
    }
  }


  let adminCoupons = [];

  function couponOffer(c) {
    const { formatPrice } = window.ShoeApi;
    return c.discountType === 'percent'
      ? `Giảm ${c.discountValue}%${c.maxDiscount ? ` (tối đa ${formatPrice(c.maxDiscount)})` : ''}`
      : `Giảm ${formatPrice(c.discountValue)}`;
  }

  async function loadCoupons() {
    const { formatPrice, escapeHtml } = window.ShoeApi;
    const body = document.getElementById('adminCouponsBody');
    if (!body) return;
    try {
      const data = await window.ShoeApi.get('/api/admin/coupons');
      adminCoupons = data.coupons || [];
      body.innerHTML = adminCoupons.map((c) => `<tr>
        <td><strong>${escapeHtml(c.code)}</strong>
          <div style="font-size:12px;color:var(--muted)">${escapeHtml(c.description || '')}</div></td>
        <td>${escapeHtml(couponOffer(c))}</td>
        <td>Đơn từ ${formatPrice(c.minSubtotal)}<div style="font-size:12px;color:var(--muted)">${c.perUserLimit} lượt/khách</div></td>
        <td>${c.usedCount}${c.usageLimit ? ` / ${c.usageLimit}` : ''}</td>
        <td>${c.expiresAt ? escapeHtml(String(c.expiresAt).slice(0, 10)) : 'Không hết hạn'}</td>
        <td>${c.isActive ? '<span class="badge paid">Đang bật</span>' : '<span class="badge cancelled">Đã tắt</span>'}</td>
        <td><div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-ghost btn-sm btn-edit-coupon" data-id="${c.id}">Sửa</button>
          <button type="button" class="btn btn-ghost btn-sm btn-toggle-coupon" data-id="${c.id}">${c.isActive ? 'Tắt' : 'Bật'}</button>
        </div></td>
      </tr>`).join('') || '<tr><td colspan="7">Chưa có mã giảm giá</td></tr>';
      body.querySelectorAll('.btn-toggle-coupon').forEach((btn) =>
        btn.addEventListener('click', async () => {
          try {
            const data2 = await window.ShoeApi.patch(`/api/admin/coupons/${btn.dataset.id}/toggle`);
            showAdminAlert(data2.message, false);
            await loadCoupons();
          } catch (err) { showAdminAlert(err.message, true); }
        }));
      body.querySelectorAll('.btn-edit-coupon').forEach((btn) =>
        btn.addEventListener('click', () => {
          const c = adminCoupons.find((x) => String(x.id) === btn.dataset.id);
          if (!c) return;
          document.getElementById('couponEditId').value = c.id;
          document.getElementById('couponCodeInput').value = c.code;
          document.getElementById('couponType').value = c.discountType;
          document.getElementById('couponValue').value = c.discountValue;
          document.getElementById('couponMin').value = c.minSubtotal;
          document.getElementById('couponMax').value = c.maxDiscount;
          document.getElementById('couponUsageLimit').value = c.usageLimit;
          document.getElementById('couponPerUser').value = c.perUserLimit;
          document.getElementById('couponExpires').value = c.expiresAt ? String(c.expiresAt).slice(0, 10) : '';
          document.getElementById('couponDesc').value = c.description || '';
          document.getElementById('couponSubmitBtn').textContent = 'Lưu thay đổi';
          document.getElementById('couponResetBtn').hidden = false;
          document.getElementById('couponForm').scrollIntoView({ behavior: 'smooth' });
        }));
    } catch (err) {
      body.innerHTML = `<tr><td colspan="7" style="color:var(--err)">${escapeHtml(err.message)}</td></tr>`;
    }
  }

  function resetCouponForm() {
    document.getElementById('couponForm').reset();
    document.getElementById('couponEditId').value = '';
    document.getElementById('couponMin').value = 0;
    document.getElementById('couponMax').value = 0;
    document.getElementById('couponUsageLimit').value = 0;
    document.getElementById('couponPerUser').value = 1;
    document.getElementById('couponSubmitBtn').textContent = 'Tạo mã giảm giá';
    document.getElementById('couponResetBtn').hidden = true;
  }

  async function loadAdminLabel() {
    try {
      const me = await window.ShoeApi.get('/api/auth/me');
      const user = me.user || me;
      document.getElementById('adminUserLabel').textContent = `${user.fullname} (${user.email})`;
    } catch (err) { /* ignore */ }
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.sidebar-menu a[data-tab]').forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        document.querySelectorAll('.sidebar-menu a').forEach((a) => a.classList.remove('active'));
        document.querySelectorAll('.tab-section').forEach((s) => s.classList.remove('active'));
        link.classList.add('active');
        document.getElementById(link.dataset.tab)?.classList.add('active');
      });
    });

    document.getElementById('adminLogoutBtn')?.addEventListener('click', async () => {
      await window.ShoeApi.post('/api/auth/logout').catch(() => {});
      window.location.href = '/login';
    });

    document.getElementById('openAddProductBtn')?.addEventListener('click', () => {
      document.getElementById('productForm').reset();
      document.getElementById('prodEditMode').value = 'create';
      document.getElementById('productModalTitle').textContent = 'Thêm sản phẩm';
      document.getElementById('prodId').readOnly = false;
      document.getElementById('prodImage').value = '/assets/img/mau1.jpg';
      document.getElementById('productModal').classList.add('active');
    });
    document.getElementById('closeProductModalBtn')?.addEventListener('click', () => {
      document.getElementById('productModal').classList.remove('active');
    });
    document.getElementById('closeVariantModalBtn')?.addEventListener('click', () => {
      document.getElementById('variantModal').classList.remove('active');
    });

    document.getElementById('productForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        id: document.getElementById('prodId').value.trim(),
        name: document.getElementById('prodName').value.trim(),
        brand: document.getElementById('prodBrand').value,
        price: Number(document.getElementById('prodPrice').value),
        discount: Number(document.getElementById('prodDiscount').value) || 0,
        image: document.getElementById('prodImage').value.trim(),
        description: document.getElementById('prodDesc').value.trim(),
      };
      const isEdit = document.getElementById('prodEditMode').value === 'edit';
      try {
        if (isEdit) {
          await window.ShoeApi.put(`/api/admin/products/${encodeURIComponent(payload.id)}`, payload);
        } else {
          await window.ShoeApi.post('/api/admin/products', payload);
        }
        document.getElementById('productModal').classList.remove('active');
        showAdminAlert(isEdit ? 'Đã cập nhật sản phẩm.' : 'Đã thêm sản phẩm mới. Hãy thêm biến thể size/màu và tồn kho.', false);
        await loadProducts();
        if (!isEdit) await openVariantModal(payload.id, payload.name);
      } catch (err) {
        showAdminAlert(err.message, true);
      }
    });

    document.getElementById('addVariantForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!currentVariantProductId) return;
      try {
        await window.ShoeApi.post(
          `/api/admin/products/${encodeURIComponent(currentVariantProductId)}/variants`,
          {
            size: Number(document.getElementById('varSize').value),
            color: document.getElementById('varColor').value.trim(),
            stock: Number(document.getElementById('varStock').value),
          }
        );
        showAdminAlert('Đã lưu biến thể tồn kho.', false);
        await loadVariants(currentVariantProductId);
      } catch (err) {
        showAdminAlert(err.message, true);
      }
    });

    document.getElementById('couponResetBtn')?.addEventListener('click', resetCouponForm);
    document.getElementById('couponForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const expires = document.getElementById('couponExpires').value;
      const payload = {
        code: document.getElementById('couponCodeInput').value.trim().toUpperCase(),
        discountType: document.getElementById('couponType').value,
        discountValue: Number(document.getElementById('couponValue').value),
        minSubtotal: Number(document.getElementById('couponMin').value) || 0,
        maxDiscount: Number(document.getElementById('couponMax').value) || 0,
        usageLimit: Number(document.getElementById('couponUsageLimit').value) || 0,
        perUserLimit: Number(document.getElementById('couponPerUser').value) || 1,
        expiresAt: expires ? `${expires}T23:59:59` : null,
        description: document.getElementById('couponDesc').value.trim(),
      };
      const editId = document.getElementById('couponEditId').value;
      try {
        const data = editId
          ? await window.ShoeApi.put(`/api/admin/coupons/${editId}`, payload)
          : await window.ShoeApi.post('/api/admin/coupons', payload);
        showAdminAlert(data.message, false);
        resetCouponForm();
        await loadCoupons();
      } catch (err) { showAdminAlert(err.message, true); }
    });

    loadStats();
    loadProducts();
    loadOrders();
    loadCustomers();
    loadCoupons();
    loadAdminLabel();
  });
})();
