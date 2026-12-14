// Shared API wrapper for AESHOP (credentials: 'same-origin')
(function (global) {
  'use strict';

  function csrfToken() {
    const match = document.cookie.match(/(?:^|;\s*)csrfToken=([^;]*)/);
    return match ? decodeURIComponent(match[1]) : '';
  }

  async function apiRequest(url, options = {}) {
    const method = (options.method || 'GET').toUpperCase();
    const config = {
      credentials: 'same-origin',
      ...options,
      headers: {
        'Content-Type': 'application/json',
        // CSRF double-submit: echo the csrfToken cookie as a header
        ...(method !== 'GET' ? { 'x-csrf-token': csrfToken() } : {}),
        ...(options.headers || {}),
      },
    };

    if (config.body && typeof config.body !== 'string') {
      config.body = JSON.stringify(config.body);
    }

    const response = await fetch(url, config);
    let data = null;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      data = await response.json().catch(() => null);
    } else {
      const text = await response.text().catch(() => '');
      data = text ? { message: text } : null;
    }

    if (!response.ok) {
      const message =
        (data && (data.message || data.error)) ||
        `Lỗi máy chủ (${response.status})`;
      const err = new Error(message);
      err.status = response.status;
      err.data = data;
      throw err;
    }

    return data;
  }

  function formatPrice(price) {
    const num = Number(price) || 0;
    return new Intl.NumberFormat('vi-VN', {
      style: 'currency',
      currency: 'VND',
    }).format(num);
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, (s) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[s]));
  }

  function starsHtml(rating) {
    const value = Number(rating) || 0;
    let html = '';
    for (let i = 1; i <= 5; i++) {
      html += `<span class="star${i <= Math.round(value) ? ' filled' : ''}" aria-hidden="true">★</span>`;
    }
    return html;
  }

  function ratingLine(product) {
    const count = Number(product.reviews) || 0;
    if (!count) return '<span class="product-rating muted-rating">Chưa có đánh giá</span>';
    const avg = Number(product.rating) || 0;
    return `<span class="product-rating">${starsHtml(avg)} <strong>${avg.toFixed(1)}</strong> (${count})</span>`;
  }

  // Shared product card with wishlist heart (used by home + catalog).
  function productCard(product, badgeLabel) {
    const card = document.createElement('div');
    card.className = 'product-card';
    const price = product.price || 0;
    const finalPrice = product.final_price ?? product.finalPrice ?? price;
    const badge = product.discount
      ? `<span class="discount-badge">SALE -${product.discount}%</span>`
      : badgeLabel
        ? `<span class="discount-badge badge-soft">${escapeHtml(badgeLabel)}</span>`
        : '';
    card.innerHTML = `
      ${badge}
      <button type="button" class="wishlist-btn" data-wishlist-id="${escapeHtml(product.id)}"
        aria-label="Thêm vào danh sách yêu thích" aria-pressed="false">
        <i class="ti-heart" aria-hidden="true"></i>
      </button>
      <a class="product-card-link" href="/products/${encodeURIComponent(product.id)}">
        <span class="product-thumb"><img class="product-img" src="${escapeHtml(product.image || '/assets/img/hero-sneaker.jpg')}" alt="${escapeHtml(product.name)}" loading="lazy"></span>
        <span class="product-meta">
          <span class="product-brand">${escapeHtml(product.brand || '')}</span>
          <span class="product-name">${escapeHtml(product.name)}</span>
          ${ratingLine(product)}
          <span class="product-prices">
            ${product.discount ? `<span class="price-old">${formatPrice(price)}</span>` : ''}
            <span class="price-new">${formatPrice(finalPrice)}</span>
          </span>
        </span>
      </a>`;
    return card;
  }

  global.ShoeApi = {
    starsHtml,
    ratingLine,
    productCard,
    request: apiRequest,
    get: (url) => apiRequest(url, { method: 'GET' }),
    post: (url, body) => apiRequest(url, { method: 'POST', body }),
    put: (url, body) => apiRequest(url, { method: 'PUT', body }),
    patch: (url, body) => apiRequest(url, { method: 'PATCH', body }),
    del: (url) => apiRequest(url, { method: 'DELETE' }),
    formatPrice,
    escapeHtml,
  };
})(window);
