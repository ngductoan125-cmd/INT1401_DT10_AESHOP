// wishlist.js - heart buttons on product cards/detail + header badge (US10)
(function () {
  'use strict';
  let wishlistedIds = new Set();
  let loaded = false;

  function paint() {
    // Only touch the DOM when something actually changes: paint() is called
    // from a MutationObserver, and unconditional writes would retrigger it
    // in an endless loop.
    document.querySelectorAll('[data-wishlist-id]').forEach((btn) => {
      const active = wishlistedIds.has(btn.dataset.wishlistId);
      if (btn.classList.contains('active') !== active) btn.classList.toggle('active', active);
      const pressed = active ? 'true' : 'false';
      if (btn.getAttribute('aria-pressed') !== pressed) btn.setAttribute('aria-pressed', pressed);
      const label = btn.querySelector('.wishlist-label');
      if (label) {
        const text = active ? 'Đã yêu thích' : 'Yêu thích';
        if (label.textContent !== text) label.textContent = text;
      }
    });
    const badge = document.getElementById('wishlistBadge');
    if (badge) {
      const count = String(wishlistedIds.size);
      if (badge.textContent !== count) badge.textContent = count;
      const display = wishlistedIds.size > 0 ? 'flex' : 'none';
      if (badge.style.display !== display) badge.style.display = display;
    }
  }

  async function refresh() {
    if (!window.__CURRENT_USER__) { paint(); return; }
    try {
      const data = await window.ShoeApi.get('/api/wishlist');
      wishlistedIds = new Set((data.items || []).map((i) => i.id));
      loaded = true;
    } catch (err) {
      wishlistedIds = new Set();
    }
    paint();
  }

  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-wishlist-id]');
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    if (!window.__CURRENT_USER__) {
      window.location.href = '/login';
      return;
    }
    const productId = btn.dataset.wishlistId;
    btn.disabled = true;
    try {
      const data = await window.ShoeApi.post(
        `/api/wishlist/${encodeURIComponent(productId)}/toggle`
      );
      if (data.wishlisted) wishlistedIds.add(productId);
      else wishlistedIds.delete(productId);
      paint();
      document.dispatchEvent(
        new CustomEvent('wishlist-changed', { detail: { productId, wishlisted: data.wishlisted } })
      );
    } catch (err) {
      if (err.status === 401) window.location.href = '/login';
    } finally {
      btn.disabled = false;
    }
  });

  // Product grids render after DOMContentLoaded; repaint hearts as cards appear.
  let paintQueued = false;
  const observer = new MutationObserver((mutations) => {
    if (!loaded && window.__CURRENT_USER__) return;
    const relevant = mutations.some(
      (m) => !(m.target.closest && m.target.closest('[data-wishlist-id], #wishlistBadge'))
    );
    if (!relevant || paintQueued) return;
    paintQueued = true;
    requestAnimationFrame(() => { paintQueued = false; paint(); });
  });
  document.addEventListener('DOMContentLoaded', () => {
    refresh();
    observer.observe(document.body, { childList: true, subtree: true });
    setTimeout(() => observer.disconnect(), 8000);
  });

  window.refreshWishlist = refresh;
  window.paintWishlist = paint;
})();
