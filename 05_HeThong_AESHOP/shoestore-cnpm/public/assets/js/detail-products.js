// detail-products.js - Product detail with ProductVariant (size, color, live stock)
(function () {
  'use strict';

  let currentProduct = null;
  let variants = [];
  let selectedSize = null;
  let selectedColor = null;

  function getProductId() {
    const bodyId = document.body?.dataset?.productId;
    if (bodyId) return bodyId;
    const parts = window.location.pathname.split('/').filter(Boolean);
    return parts[parts.length - 1] || null;
  }

  function getSelectedVariant() {
    return variants.find(
      (v) => String(v.size) === String(selectedSize) && v.color === selectedColor
    );
  }

  function updateVariantStockUI() {
    const stockStatus = document.getElementById('stockStatus');
    const buyBtn = document.getElementById('buy');
    const addCartBtn = document.getElementById('addcart');
    const qtyInput = document.getElementById('qty');
    const variant = getSelectedVariant();

    if (!variant) {
      if (stockStatus) {
        stockStatus.textContent = 'Vui lòng chọn size và màu';
        stockStatus.className = 'stock-status out-of-stock';
      }
      if (buyBtn) buyBtn.disabled = true;
      if (addCartBtn) addCartBtn.disabled = true;
      return;
    }

    const stock = Number(variant.stock) || 0;
    if (stock > 0) {
      stockStatus.textContent = `Còn ${stock} sản phẩm`;
      stockStatus.className = 'stock-status in-stock';
      if (buyBtn) buyBtn.disabled = false;
      if (addCartBtn) addCartBtn.disabled = false;
      if (qtyInput) {
        qtyInput.max = stock;
        if (parseInt(qtyInput.value, 10) > stock) qtyInput.value = stock;
      }
    } else {
      stockStatus.textContent = 'Hết hàng';
      stockStatus.className = 'stock-status out-of-stock';
      if (buyBtn) buyBtn.disabled = true;
      if (addCartBtn) addCartBtn.disabled = true;
    }
  }

  function showDetailMessage(msg, isError = false) {
    const el = document.getElementById('detailMessage');
    if (!el) return;
    el.textContent = msg;
    el.style.color = isError ? '#e74c3c' : '#27ae60';
    el.style.display = 'block';
  }

  function renderProduct(product) {
    const { formatPrice } = window.ShoeApi;
    currentProduct = product;
    variants = Array.isArray(product.variants) ? product.variants : [];

    document.getElementById('p-img').src = product.image || '/assets/img/hero-sneaker.jpg';
    document.getElementById('p-img').alt = product.name;
    document.getElementById('p-name').textContent = product.name;
    document.getElementById('p-price-old').textContent = formatPrice(product.price);
    document.getElementById('p-price-new').textContent = formatPrice(
      product.final_price ?? product.finalPrice ?? product.price
    );
    document.getElementById('p-desc').textContent = product.description || '';

    const discountBadge = document.getElementById('discountBadge');
    const discountPercent = document.getElementById('discountPercent');
    if (product.discount) {
      discountBadge.textContent = `${product.discount}%`;
      discountPercent.textContent = `-${product.discount}%`;
    }

    const ratingStars = document.getElementById('ratingStars');
    const reviewCount = document.getElementById('reviewCount');
    const reviewTotal = Number(product.reviews) || 0;
    if (ratingStars) ratingStars.innerHTML = window.ShoeApi.starsHtml(product.rating);
    if (reviewCount) {
      reviewCount.innerHTML = reviewTotal
        ? `<strong>${(Number(product.rating) || 0).toFixed(1)}/5</strong> · <a href="#reviews">${reviewTotal} đánh giá</a>`
        : 'Chưa có đánh giá';
    }

    const uniqueColors = [...new Set(variants.map((v) => v.color))];
    const uniqueSizes = [...new Set(variants.map((v) => v.size))].sort((a, b) => a - b);
    const initialVariant = variants.find((v) => Number(v.stock) > 0) || variants[0] || null;
    selectedColor = initialVariant ? initialVariant.color : null;
    selectedSize = initialVariant ? initialVariant.size : null;
    if (!initialVariant) showDetailMessage('Sản phẩm chưa có biến thể size/màu nào.', true);

    const colorButtons = document.getElementById('colorButtons');
    colorButtons.innerHTML = '';
    uniqueColors.forEach((color, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'color-option' + (color === selectedColor ? ' active' : '');
      btn.textContent = color;
      btn.addEventListener('click', () => {
        selectedColor = color;
        // If this color has no variant in the selected size, switch to a
        // size that exists for the color (prefer one in stock).
        if (!getSelectedVariant()) {
          const fallback =
            variants.find((v) => v.color === color && Number(v.stock) > 0) ||
            variants.find((v) => v.color === color);
          if (fallback) selectedSize = fallback.size;
        }
        colorButtons.querySelectorAll('.color-option').forEach((b) =>
          b.classList.toggle('active', b.textContent === selectedColor));
        sizeButtons.querySelectorAll('.size-option').forEach((b) =>
          b.classList.toggle('active', String(b.textContent) === String(selectedSize)));
        updateVariantStockUI();
      });
      colorButtons.appendChild(btn);
    });

    const sizeButtons = document.getElementById('sizeButtons');
    sizeButtons.innerHTML = '';
    uniqueSizes.forEach((size, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'size-option' + (String(size) === String(selectedSize) ? ' active' : '');
      btn.textContent = size;
      btn.addEventListener('click', () => {
        selectedSize = size;
        if (!getSelectedVariant()) {
          const fallback =
            variants.find((v) => String(v.size) === String(size) && Number(v.stock) > 0) ||
            variants.find((v) => String(v.size) === String(size));
          if (fallback) selectedColor = fallback.color;
        }
        sizeButtons.querySelectorAll('.size-option').forEach((b) =>
          b.classList.toggle('active', String(b.textContent) === String(selectedSize)));
        colorButtons.querySelectorAll('.color-option').forEach((b) =>
          b.classList.toggle('active', b.textContent === selectedColor));
        updateVariantStockUI();
      });
      sizeButtons.appendChild(btn);
    });

    updateVariantStockUI();
  }

  async function addToCart(redirectToCheckout = false) {
    const variant = getSelectedVariant();
    if (!variant) {
      showDetailMessage('Vui lòng chọn size và màu sắc hợp lệ.', true);
      return;
    }
    const qty = Math.max(1, parseInt(document.getElementById('qty').value, 10) || 1);
    try {
      await window.ShoeApi.post('/api/cart/items', {
        variantId: variant.id,
        quantity: qty,
      });
      if (window.updateCartBadge) window.updateCartBadge();
      if (redirectToCheckout) {
        window.location.href = '/checkout';
      } else {
        showDetailMessage('✓ Đã thêm vào giỏ hàng!', false);
      }
    } catch (err) {
      if (err.status === 401) {
        window.location.href = '/login';
        return;
      }
      showDetailMessage(err.message, true);
    }
  }


  // ---------- Đánh giá thật (chỉ khách đã mua & nhận hàng) ----------
  let selectedStars = 5;

  function fmtReviewDate(value) {
    if (!value) return '';
    const d = new Date(String(value).replace(' ', 'T'));
    return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString('vi-VN');
  }

  function renderReviews(data) {
    const { escapeHtml, starsHtml } = window.ShoeApi;
    const box = document.getElementById('reviewsContainer');
    const formBox = document.getElementById('reviewFormContainer');
    if (!box) return;
    const { reviews, summary, canReview, myReview } = data;
    if (!summary.count) {
      box.innerHTML = '<p style="color:var(--muted)">Chưa có đánh giá nào cho sản phẩm này. Hãy là người đầu tiên chia sẻ trải nghiệm sau khi nhận hàng.</p>';
    } else {
      const dist = [5, 4, 3, 2, 1].map((star) => {
        const n = summary.distribution[star] || 0;
        const pct = Math.round((n / summary.count) * 100);
        return `<div class="dist-row"><span>${star}★</span><span class="dist-bar"><span style="width:${pct}%"></span></span><span>${n}</span></div>`;
      }).join('');
      box.innerHTML = `
        <div class="reviews-head">
          <div class="reviews-score">
            <div class="big">${summary.average.toFixed(1)}</div>
            <div class="stars">${starsHtml(summary.average)}</div>
            <div style="color:var(--muted);font-size:13.5px">${summary.count} đánh giá</div>
          </div>
          <div class="reviews-dist">${dist}</div>
        </div>
        ${reviews.map((r) => `
          <article class="review-item">
            <div class="review-meta">
              <span class="review-author">${escapeHtml(r.authorName || 'Khách hàng')}</span>
              <span class="stars">${starsHtml(r.rating)}</span>
              <span class="verified-tag">✓ Đã mua hàng</span>
              <span class="review-date">${fmtReviewDate(r.updatedAt || r.createdAt)}</span>
            </div>
            ${r.comment ? `<p class="review-comment">${escapeHtml(r.comment)}</p>` : ''}
          </article>`).join('')}`;
    }

    if (!formBox) return;
    if (!window.__CURRENT_USER__) {
      formBox.innerHTML = '<p class="form-hint" style="margin-top:18px"><a href="/login">Đăng nhập</a> và mua sản phẩm để viết đánh giá.</p>';
      return;
    }
    if (!canReview) {
      formBox.innerHTML = '<p class="form-hint" style="margin-top:18px">Bạn có thể đánh giá sản phẩm này sau khi đơn hàng chứa sản phẩm đã giao thành công.</p>';
      return;
    }
    selectedStars = myReview ? myReview.rating : 5;
    formBox.innerHTML = `
      <form class="review-form" id="reviewForm">
        <h3>${myReview ? 'Cập nhật đánh giá của bạn' : 'Viết đánh giá của bạn'}</h3>
        <div class="star-picker" role="radiogroup" aria-label="Chọn số sao">
          ${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-star="${n}" aria-label="${n} sao">★</button>`).join('')}
        </div>
        <div class="form-group">
          <label for="reviewComment">Nhận xét</label>
          <textarea id="reviewComment" rows="3" maxlength="1000" placeholder="Chất lượng, độ êm, form giày, giao hàng...">${escapeHtml(myReview ? myReview.comment : '')}</textarea>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button type="submit" class="btn btn-accent" id="submitReviewBtn">${myReview ? 'Cập nhật đánh giá' : 'Gửi đánh giá'}</button>
          ${myReview ? '<button type="button" class="btn btn-ghost" id="deleteReviewBtn">Xóa đánh giá</button>' : ''}
        </div>
        <p class="coupon-msg" id="reviewMsg" role="alert"></p>
      </form>`;
    const paintStars = () => {
      formBox.querySelectorAll('[data-star]').forEach((b) =>
        b.classList.toggle('filled', Number(b.dataset.star) <= selectedStars));
    };
    paintStars();
    formBox.querySelectorAll('[data-star]').forEach((b) =>
      b.addEventListener('click', () => { selectedStars = Number(b.dataset.star); paintStars(); }));
    const msg = document.getElementById('reviewMsg');
    document.getElementById('reviewForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('submitReviewBtn');
      btn.disabled = true;
      try {
        const data2 = await window.ShoeApi.post(
          `/api/products/${encodeURIComponent(getProductId())}/reviews`,
          { rating: selectedStars, comment: document.getElementById('reviewComment').value.trim() }
        );
        renderReviews(data2);
        const product = await window.ShoeApi.get(`/api/products/${encodeURIComponent(getProductId())}`);
        renderProduct(product.product || product);
        showDetailMessage('✓ Cảm ơn bạn đã đánh giá sản phẩm!');
      } catch (err) {
        msg.textContent = err.message;
        msg.className = 'coupon-msg error';
        btn.disabled = false;
      }
    });
    const delBtn = document.getElementById('deleteReviewBtn');
    if (delBtn) {
      delBtn.addEventListener('click', async () => {
        if (!confirm('Xóa đánh giá của bạn cho sản phẩm này?')) return;
        try {
          const data2 = await window.ShoeApi.del(
            `/api/products/${encodeURIComponent(getProductId())}/reviews/me`
          );
          renderReviews(data2);
        } catch (err) {
          msg.textContent = err.message;
          msg.className = 'coupon-msg error';
        }
      });
    }
  }

  async function loadReviews() {
    try {
      const data = await window.ShoeApi.get(
        `/api/products/${encodeURIComponent(getProductId())}/reviews`
      );
      renderReviews(data);
    } catch (err) {
      const box = document.getElementById('reviewsContainer');
      if (box) box.innerHTML = `<p style="color:var(--err)">${window.ShoeApi.escapeHtml(err.message)}</p>`;
    }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const productId = getProductId();
    if (!productId) return;

    const qtyInput = document.getElementById('qty');
    document.getElementById('minus')?.addEventListener('click', () => {
      const val = parseInt(qtyInput.value, 10) || 1;
      if (val > 1) qtyInput.value = val - 1;
    });
    document.getElementById('plus')?.addEventListener('click', () => {
      const val = parseInt(qtyInput.value, 10) || 1;
      const variant = getSelectedVariant();
      const max = variant ? variant.stock : 99;
      if (val < max) qtyInput.value = val + 1;
    });

    document.getElementById('addcart')?.addEventListener('click', () => addToCart(false));
    document.getElementById('buy')?.addEventListener('click', () => addToCart(true));

    try {
      const data = await window.ShoeApi.get(`/api/products/${encodeURIComponent(productId)}`);
      const product = (data && data.product) || data;
      renderProduct(product);
      loadReviews();
    } catch (err) {
      document.getElementById('p-name').textContent = 'Sản phẩm không tồn tại';
      showDetailMessage(err.message, true);
    }
  });
})();
