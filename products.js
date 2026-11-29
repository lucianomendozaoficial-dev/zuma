/* ================================================================
   PRODUCTS.JS — Vista detalle (resultado del escaneo) + vista QR
   ================================================================ */

const ProductsModule = (() => {
  let modalQty = 1;
  let currentProductId = null;

  function qrUrl(code, size) {
    return `https://api.qrserver.com/v1/create-qr-code/?data=${encodeURIComponent(code)}&size=${size}x${size}&color=DC2626&bgcolor=FFFFFF&margin=1`;
  }

  /* --------------------------------------------------
     VISTA DETALLE (resultado del escaneo)
     -------------------------------------------------- */
  function openDetail(productId) {
    const p = findProductById(productId);
    if (!p) return;

    currentProductId = productId;
    modalQty = 1;

    const imgSrc = getProductImage(p);
    const content = document.getElementById('detailContent');
    if (!content) return;

    /* Tiers */
    let tiersHTML = '';
    if (p.tiers && p.tiers.length > 0) {
      const rows = p.tiers.map(t => {
        const save = Math.round(((p.price - t.price) / p.price) * 100);
        return `
          <div class="tier-row">
            <div class="tier-row__qty"><strong>${t.qty}+</strong> <span>un.</span></div>
            <div class="tier-row__price">${formatPrice(t.price)}<small> c/u</small></div>
            <div class="tier-row__save">-${save}%</div>
          </div>`;
      }).join('');

      tiersHTML = `
        <div class="detail-card">
          <div class="detail-card__title"><i class="fa-solid fa-tags"></i> Precios por cantidad</div>
          <div class="tiers-list">${rows}</div>
        </div>`;
    }

    /* Ahorro máximo */
    let savingsHTML = '';
    if (p.tiers && p.tiers.length > 0) {
      const best = p.tiers[p.tiers.length - 1];
      const save = p.price - best.price;
      const pct = Math.round((save / p.price) * 100);
      savingsHTML = `
        <div class="detail-savings">
          <i class="fa-solid fa-piggy-bank"></i>
          <span>Ahorrás hasta <strong>${formatPrice(save)}</strong> por unidad (-${pct}%)</span>
        </div>`;
    }

    /* Primer tier (para chip mayorista) */
    const firstTier = p.tiers && p.tiers.length > 0 ? p.tiers[0] : null;

    content.innerHTML = `
      <div class="product-result">

        <div class="product-result__img">
          <img src="${imgSrc}" alt="${p.name}" loading="lazy"
               onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">
          <div class="img-placeholder" style="display:none"><i class="fa-solid fa-image"></i></div>
        </div>

        <div class="product-result__header">
          <div class="product-result__name">${p.name}</div>
          <div class="product-result__code">
            <i class="fa-solid fa-barcode"></i> ${p.id}
          </div>
        </div>

        <div class="detail-card detail-card--price">
          <div class="price-main">
            <div class="price-main__label">Precio unitario</div>
            <div class="price-main__value">${formatPrice(p.price)}</div>
          </div>
          ${firstTier ? `
            <div class="price-promo">
              <div class="price-promo__label"><i class="fa-solid fa-tags"></i> Precio mayorista</div>
              <div class="price-promo__value">
                ${formatPrice(firstTier.price)}<small> c/u desde ${firstTier.qty} un.</small>
              </div>
            </div>` : ''}
        </div>

        ${tiersHTML}
        ${savingsHTML}

        <div class="detail-card">
          <div class="detail-card__title"><i class="fa-solid fa-calculator"></i> Cantidad</div>
          <div class="qty-selector">
            <button class="qty-selector__btn" onclick="ProductsModule.changeQty(-1)" aria-label="Restar">
              <i class="fa-solid fa-minus"></i>
            </button>
            <span class="qty-selector__val" id="modalQty">1</span>
            <button class="qty-selector__btn" onclick="ProductsModule.changeQty(1)" aria-label="Sumar">
              <i class="fa-solid fa-plus"></i>
            </button>
          </div>
        </div>

        <div class="product-result__actions">
          <button class="action-btn action-btn--ghost" onclick="ProductsModule.cancelDetail()">
            <i class="fa-solid fa-xmark"></i> Cancelar
          </button>
          <button class="action-btn action-btn--primary" onclick="ProductsModule.addFromDetail('${p.id}')">
            <i class="fa-solid fa-cart-plus"></i> Agregar al carrito
          </button>
        </div>

      </div>
    `;

    Nav.go('detail');
  }

  /* --------------------------------------------------
     VISTA QR
     -------------------------------------------------- */
  function openQR(productId) {
    const p = findProductById(productId);
    if (!p) return;

    document.getElementById('qrContent').innerHTML = `
      <div class="qr-page">
        <div class="qr-page__card">
          <img src="logotipo.png" alt="Zuma" class="qr-page__logo-img"
               onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">
          <div class="qr-page__logo-fallback" style="display:none">Z</div>
          <div class="qr-page__name">${p.name}</div>
          <div class="qr-page__code">${p.id}</div>
          <div class="qr-page__qr-wrap">
            <img src="${qrUrl(p.id, 300)}" alt="QR ${p.id}" width="220" height="220">
          </div>
          <div class="qr-page__brand">Zuma</div>
          <div class="qr-page__hint"><i class="fa-solid fa-camera"></i> Escaneá este código para ver el producto</div>
        </div>
      </div>
    `;

    Nav.go('qr');
  }

  /* --------------------------------------------------
     CANTIDAD Y ACCIONES
     -------------------------------------------------- */
  function changeQty(delta) {
    modalQty = Math.max(1, modalQty + delta);
    const el = document.getElementById('modalQty');
    if (el) {
      el.textContent = modalQty;
      el.style.transform = 'scale(1.25)';
      setTimeout(() => el.style.transform = 'scale(1)', 150);
    }
  }

  function addFromDetail(productId) {
    const qty = modalQty;
    modalQty = 1;
    CartModule.addItem(productId, qty);
    Nav.back();
  }

  function cancelDetail() {
    modalQty = 1;
    Nav.back();
  }

  function init() { /* no-op: ya no hay grilla */ }

  return { init, openDetail, openQR, changeQty, addFromDetail, cancelDetail };
})();