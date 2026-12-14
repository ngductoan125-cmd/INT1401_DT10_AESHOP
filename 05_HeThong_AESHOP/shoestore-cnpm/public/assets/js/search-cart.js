// search-cart.js - Header search & session-backed cart drawer
(function () {
  'use strict';

  let searchToggle, searchBox, searchInput, searchResults;
  let cartBtn, cartBadge, cartDrawer = null;

  function debounce(fn, wait = 300) {
    let t;
    return function (...args) {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), wait);
    };
  }

  async function searchProducts(q) {
    if (!searchResults) return;
    if (!q || q.trim().length === 0) {
      searchResults.innerHTML = '';
      return;
    }
    try {
      const data = await window.ShoeApi.get(`/api/products?q=${encodeURIComponent(q.trim())}`);
      const items = Array.isArray(data) ? data : (data.products || []);
      renderSearchResults(items.slice(0, 10));
    } catch (e) {
      console.error('Search error', e);
    }
  }

  function renderSearchResults(items) {
    const { escapeHtml, formatPrice } = window.ShoeApi;
    searchResults.innerHTML = '';
    if (!items || items.length === 0) {
      searchResults.innerHTML = '<div style="padding:10px;color:#666">Không tìm thấy sản phẩm</div>';
      return;
    }
    items.forEach((p) => {
      const a = document.createElement('a');
      a.href = `/products/${encodeURIComponent(p.id)}`;
      a.className = 'search-result-item';
      const price = p.final_price ?? p.finalPrice ?? p.price ?? 0;
      a.innerHTML = `
        <img src="${escapeHtml(p.image || '/assets/img/hero-sneaker.jpg')}" alt="${escapeHtml(p.name || '')}" />
        <div class="meta">
          <div class="name">${escapeHtml(p.name || '')}</div>
          <div class="price">${formatPrice(price)}</div>
        </div>
      `;
      searchResults.appendChild(a);
    });
  }

  function ensureCartDrawer() {
    if (cartDrawer) return cartDrawer;
    cartDrawer = document.createElement('div');
    cartDrawer.className = 'cart-drawer';
    cartDrawer.innerHTML = `
      <div class="drawer-header">
        <strong>Giỏ hàng</strong>
        <div><button id="closeCartBtn" class="icon-btn" aria-label="Đóng">✕</button></div>
      </div>
      <div class="drawer-body" id="drawerBody">
        <div style="color:#666">Đang tải...</div>
      </div>
      <div class="drawer-footer">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <div><strong>Tổng</strong></div>
          <div id="cartTotal">0₫</div>
        </div>
        <button type="button" id="checkoutBtn" class="checkout-btn">Thanh toán</button>
        <button type="button" id="clearCartBtn" class="clear-cart-btn">Xóa giỏ hàng</button>
      </div>
    `;
    document.body.appendChild(cartDrawer);

    document.getElementById('closeCartBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      cartDrawer.classList.remove('open');
    });
    document.getElementById('checkoutBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      window.location.href = '/checkout';
    });
    document.getElementById('clearCartBtn').addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!confirm('Xóa toàn bộ giỏ hàng?')) return;
      try {
        await window.ShoeApi.del('/api/cart');
        await loadCartItems();
      } catch (err) {
        alert(err.message);
      }
    });

    const drawerBody = document.getElementById('drawerBody');
    drawerBody.addEventListener('click', async (e) => {
      e.stopPropagation();
      const itemEl = e.target.closest('.cart-item');
      if (!itemEl) return;
      const itemId = itemEl.dataset.itemId;
      const currentQty = parseInt(itemEl.dataset.qty || '1', 10);

      if (e.target.classList.contains('qty-inc')) {
        await updateCartQuantity(itemId, currentQty + 1);
      } else if (e.target.classList.contains('qty-dec')) {
        if (currentQty > 1) {
          await updateCartQuantity(itemId, currentQty - 1);
        } else {
          await removeCartItem(itemId);
        }
      } else if (e.target.classList.contains('remove-item')) {
        await removeCartItem(itemId);
      }
    });

    return cartDrawer;
  }

  async function updateCartBadge() {
    if (!cartBadge) return;
    try {
      const data = await window.ShoeApi.get('/api/cart');
      const items = (data && data.items) || [];
      const totalQty = items.reduce((sum, i) => sum + (i.quantity || 0), 0);
      if (totalQty > 0) {
        cartBadge.style.display = 'inline-block';
        cartBadge.textContent = totalQty;
      } else {
        cartBadge.style.display = 'none';
      }
    } catch (err) {
      cartBadge.style.display = 'none';
    }
  }

  async function loadCartItems() {
    const body = document.getElementById('drawerBody');
    const totalEl = document.getElementById('cartTotal');
    if (!body) return;
    const { escapeHtml, formatPrice } = window.ShoeApi;

    try {
      const data = await window.ShoeApi.get('/api/cart');
      const items = (data && data.items) || [];

      const checkoutBtn = document.getElementById('checkoutBtn');
      const clearBtn = document.getElementById('clearCartBtn');
      if (checkoutBtn) checkoutBtn.disabled = items.length === 0;
      if (clearBtn) clearBtn.disabled = items.length === 0;
      if (items.length === 0) {
        body.innerHTML = '<div style="padding:16px;color:#666">Giỏ hàng trống. <a href="/products">Mua sắm ngay</a></div>';
        if (totalEl) totalEl.textContent = '0₫';
        updateCartBadge();
        return;
      }

      body.innerHTML = '';
      let total = 0;
      items.forEach((it) => {
        const unitPrice = it.final_price ?? it.finalPrice ?? it.unitPrice ?? it.unit_price ?? it.price ?? 0;
        const name = it.productName || it.product_name || it.name || 'Sản phẩm';
        const img = it.image || '/assets/img/hero-sneaker.jpg';
        const qty = it.quantity || 1;
        total += unitPrice * qty;

        const itemEl = document.createElement('div');
        itemEl.className = 'cart-item';
        itemEl.dataset.itemId = it.id;
        itemEl.dataset.qty = qty;
        itemEl.innerHTML = `
          <img src="${escapeHtml(img)}" alt="${escapeHtml(name)}" />
          <div class="info">
            <div class="title">${escapeHtml(name)}</div>
            <div style="font-size:13px;color:#666">Size: ${escapeHtml(it.size)} - ${escapeHtml(it.color)}</div>
            <div style="margin-top:6px;font-weight:700;color:#e74c3c">${formatPrice(unitPrice)}</div>
          </div>
          <div class="controls">
            <button type="button" class="qty-dec">−</button>
            <div style="min-width:28px;text-align:center;">${qty}</div>
            <button type="button" class="qty-inc">+</button>
            <button type="button" class="remove-item" style="margin-left:6px;color:#e74c3c">🗑</button>
          </div>
        `;
        body.appendChild(itemEl);
      });

      if (totalEl) totalEl.textContent = formatPrice(total);
      updateCartBadge();
    } catch (err) {
      if (err.status === 401) {
        body.innerHTML = '<div style="padding:16px;color:#666">Vui lòng <a href="/login">đăng nhập</a> để xem giỏ hàng.</div>';
      } else {
        body.innerHTML = `<div style="padding:16px;color:#e74c3c">${escapeHtml(err.message)}</div>`;
      }
    }
  }

  async function updateCartQuantity(itemId, quantity) {
    try {
      await window.ShoeApi.put(`/api/cart/items/${itemId}`, { quantity });
      await loadCartItems();
    } catch (err) {
      alert(err.message);
    }
  }

  async function removeCartItem(itemId) {
    try {
      await window.ShoeApi.del(`/api/cart/items/${itemId}`);
      await loadCartItems();
    } catch (err) {
      alert(err.message);
    }
  }

  window.updateCartBadge = updateCartBadge;

  document.addEventListener('DOMContentLoaded', () => {
    searchToggle = document.getElementById('searchToggle');
    searchBox = document.getElementById('searchBox');
    searchInput = document.getElementById('searchInput');
    searchResults = document.getElementById('searchResults');
    cartBtn = document.getElementById('cartBtn');
    cartBadge = document.getElementById('cartBadge');

    if (searchToggle && searchBox && searchInput) {
      searchToggle.addEventListener('click', () => {
        const isHidden = searchBox.style.display === 'none' || !searchBox.style.display;
        searchBox.style.display = isHidden ? 'inline-block' : 'none';
        if (isHidden) searchInput.focus();
        else if (searchResults) searchResults.innerHTML = '';
      });
      searchInput.addEventListener('input', debounce((e) => searchProducts(e.target.value), 300));
      searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && searchInput.value.trim()) {
          window.location.href = `/products?q=${encodeURIComponent(searchInput.value.trim())}`;
        }
      });
      document.addEventListener('click', (e) => {
        if (searchBox && !searchBox.contains(e.target) && !searchToggle.contains(e.target) && searchResults) {
          searchResults.innerHTML = '';
        }
      });
    }

    ensureCartDrawer();
    if (cartBtn) {
      cartBtn.addEventListener('click', () => {
        const drawer = ensureCartDrawer();
        drawer.classList.toggle('open');
        if (drawer.classList.contains('open')) {
          loadCartItems();
        }
      });
    }

    updateCartBadge();
  });
})();
