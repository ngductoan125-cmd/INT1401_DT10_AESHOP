// products-list.js - Catalog search & filter (brand, size, price range)
(function () {
  'use strict';

  async function loadCatalog() {
    const grid = document.getElementById('catalogGrid');
    const countEl = document.getElementById('productCount');
    if (!grid) return;

    const params = new URLSearchParams();
    const q = document.getElementById('filterQ')?.value.trim();
    const brand = document.getElementById('filterBrand')?.value;
    const size = document.getElementById('filterSize')?.value;
    const minPrice = document.getElementById('filterMinPrice')?.value;
    const maxPrice = document.getElementById('filterMaxPrice')?.value;
    const sort = document.getElementById('filterSort')?.value;

    if (q) params.set('q', q);
    if (brand) params.set('brand', brand);
    if (size) params.set('size', size);
    if (minPrice) params.set('minPrice', minPrice);
    if (maxPrice) params.set('maxPrice', maxPrice);
    if (sort) params.set('sort', sort);

    try {
      const qs = params.toString();
      const data = await window.ShoeApi.get(`/api/products${qs ? '?' + qs : ''}`);
      const products = Array.isArray(data) ? data : (data.products || []);

      if (countEl) countEl.textContent = `${products.length} sản phẩm`;

      if (products.length === 0) {
        grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:40px;color:#666;">Không tìm thấy sản phẩm phù hợp.</div>';
        return;
      }

      grid.innerHTML = '';
      products.forEach((p) => grid.appendChild(window.ShoeApi.productCard(p)));
    } catch (err) {
      grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:40px;color:#e74c3c;">${window.ShoeApi.escapeHtml(err.message)}</div>`;
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('filterForm');
    const resetBtn = document.getElementById('resetFilterBtn');

    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        loadCatalog();
      });
    }

    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        // form.reset() restores values from the URL query, so clear explicitly.
        ['filterQ', 'filterBrand', 'filterSize', 'filterMinPrice', 'filterMaxPrice'].forEach((id) => {
          const el = document.getElementById(id);
          if (el) el.value = '';
        });
        const sortEl = document.getElementById('filterSort');
        if (sortEl) sortEl.value = 'newest';
        window.history.replaceState(null, '', '/products');
        loadCatalog();
      });
    }

    loadCatalog();
  });
})();
