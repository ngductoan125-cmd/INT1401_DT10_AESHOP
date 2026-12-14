// index-products.js - Home page product sections
(function () {
  'use strict';

  function createProductCard(product, badgeLabel) {
    return window.ShoeApi.productCard(product, badgeLabel);
  }

  function renderSection(selector, products) {
    const container = document.querySelector(selector);
    if (!container) return;
    container.innerHTML = '';
    const labels = ['BÁN CHẠY', 'MỚI'];
    products.forEach((p, i) => container.appendChild(createProductCard(p, labels[i])));
  }

  document.addEventListener('DOMContentLoaded', async () => {
    try {
      const data = await window.ShoeApi.get('/api/products');
      const products = Array.isArray(data) ? data : (data.products || []);
      const nike = products.filter((p) => (p.brand || '').toUpperCase() === 'NIKE');
      const adidas = products.filter((p) => (p.brand || '').toUpperCase() === 'ADIDAS');
      const puma = products.filter((p) => (p.brand || '').toUpperCase() === 'PUMA');

      const heroPrice = document.getElementById('heroPrice');
      if (heroPrice && products.length) {
        const minPrice = Math.min(...products.map((p) => p.final_price ?? p.finalPrice ?? p.price ?? Infinity));
        if (Number.isFinite(minPrice)) heroPrice.textContent = window.ShoeApi.formatPrice(minPrice);
      }
      renderSection('.content-3', nike.slice(0, 8));
      renderSection('.content-5', adidas.slice(0, 8));

      const content5 = document.querySelector('.content-5');
      if (content5 && puma.length > 0) {
        const pumaHeader = document.createElement('div');
        pumaHeader.className = 'content-4 center-content section-head';
        pumaHeader.style.marginTop = '60px';
        pumaHeader.innerHTML = `
          <div class="content-4-1"><h2 class="title-1">PUMA NỔI BẬT</h2></div>
          <a class="see-all" href="/products?brand=PUMA">Xem tất cả <span aria-hidden="true">→</span></a>
        `;
        const pumaGrid = document.createElement('div');
        pumaGrid.className = 'content-puma grid-template';
        pumaGrid.style.marginBottom = '40px';
        puma.slice(0, 8).forEach((p, i) => pumaGrid.appendChild(createProductCard(p, i === 0 ? 'BÁN CHẠY' : i === 1 ? 'MỚI' : '')));
        content5.insertAdjacentElement('afterend', pumaGrid);
        pumaGrid.insertAdjacentElement('beforebegin', pumaHeader);
      }
    } catch (err) {
      console.error('[Index] Error loading products:', err);
    }
  });
})();
