/* ================================================================
   CART.JS — Carrito, historial y checkout
   ================================================================ */

const CartModule = (() => {
  const BARCODE_PREFIX = '779';   // <-- CAMBIA AQUÍ EL PREFIJO

  const STORAGE_KEY = 'todochango_cart';
  const HISTORY_KEY = 'todochango_history';
  let items = [];
  let history = [];
  let currentCajera = null;

  /* ---------- Carga y guardado ---------- */
  function load() {
    try {
      const s = localStorage.getItem(STORAGE_KEY);
      if (s) items = JSON.parse(s);
    } catch (e) { items = []; }
  }
  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(items)); } catch (e) {}
  }
  function loadHistory() {
    try {
      const s = localStorage.getItem(HISTORY_KEY);
      if (s) history = JSON.parse(s);
    } catch (e) { history = []; }
  }
  function saveHistory() {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(history)); } catch (e) {}
  }

  /* ---------- Utilidades ---------- */
  function getTotalItems() { return items.reduce((s, i) => s + i.qty, 0); }

  function calculateTotals() {
    let totalUnit = 0, totalWithTiers = 0;
    items.forEach(item => {
      const p = findProductById(item.productId);
      if (!p) return;
      totalUnit += p.price * item.qty;
      totalWithTiers += getBestPrice(p, item.qty) * item.qty;
    });
    return { totalUnit, totalWithTiers, savings: totalUnit - totalWithTiers };
  }

  function calculateTotalsFromItems(list) {
    let totalUnit = 0, totalWithTiers = 0;
    list.forEach(item => {
      if (item.price !== undefined) {
        const price = item.price;
        totalUnit += price * item.qty;
        totalWithTiers += price * item.qty;
      } else {
        const p = findProductById(item.productId);
        if (!p) return;
        const price = getBestPrice(p, item.qty);
        totalUnit += p.price * item.qty;
        totalWithTiers += price * item.qty;
      }
    });
    return { totalUnit, totalWithTiers, savings: totalUnit - totalWithTiers };
  }

  /* ---------- Badge ---------- */
  function updateBadge() {
    const count = getTotalItems();
    document.querySelectorAll('#cartBadge, #fabCartBadge').forEach(b => {
      b.textContent = count;
      b.setAttribute('data-count', count);
      if (count > 0) {
        b.classList.remove('pop');
        void b.offsetWidth;
        b.classList.add('pop');
      }
    });
    const fab = document.getElementById('fabCart');
    if (fab) fab.classList.toggle('has-items', count > 0);
  }

  /* ---------- Carrito ---------- */
  function addItem(productId, qty = 1) {
    if (!AppModule.isUserRegistered()) {
      AppModule.setPendingAction(() => { addItem(productId, qty); });
      AppModule.showRegisterModal();
      return;
    }
    const ex = items.find(i => i.productId === productId);
    if (ex) ex.qty += qty;
    else items.push({ productId, qty });
    save();
    updateBadge();
    renderCart();
    const p = findProductById(productId);
    if (p) AppModule.showToast(`${p.name} agregado al carrito`, 'success');
  }

  function updateQty(productId, delta) {
    const item = items.find(i => i.productId === productId);
    if (!item) return;
    item.qty += delta;
    if (item.qty <= 0) { removeItem(productId); return; }
    save();
    renderCart();
  }

  function removeItem(productId) {
    items = items.filter(i => i.productId !== productId);
    save();
    updateBadge();
    renderCart();
  }

  function clearCart() {
    items = [];
    save();
    updateBadge();
    renderCart();
    AppModule.showToast('Carrito vaciado', 'info');
  }

  /* ---------- Historial ---------- */
  function addToHistory(compra) { history.push(compra); saveHistory(); }

  function deleteHistoryItem(index) {
    if (index >= 0 && index < history.length) {
      history.splice(index, 1);
      saveHistory();
      renderHistory();
      AppModule.showToast('Compra eliminada del historial', 'info');
    }
  }

  /* ---------- Código de barras ---------- */
  function getBarcodeData(total) {
    const totalStr = Math.round(total).toString().padStart(13, '0');
    return BARCODE_PREFIX + totalStr;
  }

  const CODE128_B = [
    '212222','222122','222221','121223','121322','131222','122213','122312','132212','221213',
    '221312','231212','112232','122132','122231','113222','123122','123221','223211','221132',
    '221231','213212','223112','312131','311222','321122','321221','312212','322112','322211',
    '212123','212321','232121','111323','131123','131321','112313','132113','132311','211313',
    '231113','231311','112133','112331','132131','113123','113321','133121','313121','211331',
    '231131','213113','213311','213131','311123','311321','331121','312113','312311','332111',
    '314111','221411','431111','111224','111422','121124','121421','141122','141221','112214',
    '112412','122114','122411','142112','142211','241211','221114','413111','241112','134111',
    '111242','121142','121241','114212','124112','124211','411212','421112','421211','212141',
    '214121','412121','111143','111341','131141','114113','114311','411113','411311','113141',
    '114131','311141','411131','211412','211214','211232','2331112'
  ];

  function code128Checksum(code) {
    let sum = 104;
    for (let i = 0; i < code.length; i++) {
      sum += (code.charCodeAt(i) - 32) * (i + 1);
    }
    return sum % 103;
  }

  function buildCode128SVG(code, options = {}) {
    const height   = options.height   || 90;
    const padX     = options.padX     || 16;
    const barWidth = options.barWidth || 2;

    const startPattern = CODE128_B[104];
    const stopPattern  = CODE128_B[106];
    const check        = code128Checksum(code);

    const patterns = [startPattern];
    for (const ch of code) patterns.push(CODE128_B[ch.charCodeAt(0) - 32]);
    patterns.push(CODE128_B[check]);
    patterns.push(stopPattern);

    const encoded    = patterns.join('');
    const totalUnits = encoded.length;
    const svgWidth   = totalUnits * barWidth + padX * 2;

    let x = padX, bars = '';
    for (let i = 0; i < encoded.length; i += 2) {
      const black = parseInt(encoded[i], 10) * barWidth;
      const white = parseInt(encoded[i + 1], 10) * barWidth;
      bars += `<rect x="${x}" y="0" width="${black}" height="${height}" fill="#1D1D1F"/>`;
      x += black + white;
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgWidth} ${height + 26}" width="100%" preserveAspectRatio="xMidYMid meet">
      <rect x="0" y="0" width="${svgWidth}" height="${height + 26}" fill="#FFFFFF"/>
      <g>${bars}</g>
      <text x="${svgWidth / 2}" y="${height + 18}" text-anchor="middle" font-family="Inter, monospace" font-size="14" font-weight="600" fill="#1D1D1F">${code}</text>
    </svg>`;
  }

  /* ---------- Recibo ---------- */
  function buildReceiptHTML(itemsOverride = null, showSavings = true) {
    const list = itemsOverride || items;
    const tot  = calculateTotalsFromItems(list);

    const rows = list.map(item => {
      let name = item.name || '';
      let price = item.price;
      let qty = item.qty;

      if (!name || price === undefined) {
        const p = findProductById(item.productId);
        if (p) {
          name = p.name;
          if (price === undefined) price = getBestPrice(p, qty);
        } else {
          name = `[${item.productId}]`;
          price = 0;
        }
      }
      const sub = price * qty;
      return `
        <div class="receipt__row">
          <span class="receipt__qty">x${qty}</span>
          <span class="receipt__name" title="${name}">${name}</span>
          <span class="receipt__sub">${formatPrice(sub)}</span>
        </div>`;
    }).join('');

    const itemsHtml = rows || `<div class="receipt__empty">No hay productos en esta compra</div>`;

    return `
      <div class="receipt__header">
        <div class="receipt__brand">Zuma</div>
        <div class="receipt__date">${new Date().toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })}</div>
      </div>
      <div class="receipt__items">${itemsHtml}</div>
      <div class="receipt__totals">
        <div class="receipt__line"><span>Productos</span><span>${list.reduce((s, i) => s + i.qty, 0)} un.</span></div>
        <div class="receipt__line"><span>Subtotal</span><span>${formatPrice(tot.totalUnit)}</span></div>
        ${showSavings && tot.savings > 0 ? `<div class="receipt__line receipt__line--savings"><span>Ahorro mayorista</span><span>-${formatPrice(tot.savings)}</span></div>` : ''}
        <div class="receipt__line receipt__line--total"><span>Total</span><span>${formatPrice(tot.totalWithTiers)}</span></div>
      </div>`;
  }

  /* ---------- Render carrito ---------- */
  function renderCart() {
    const container = document.getElementById('cartItems');
    const footer    = document.getElementById('cartFooter');

    if (items.length === 0) {
      container.innerHTML = `
        <div class="cart__empty">
          <div class="cart__empty-icon"><i class="fa-solid fa-cart-shopping"></i></div>
          <h3>Tu carrito está vacío</h3>
          <p>Escaneá un producto para empezar a comprar</p>
          <button class="btn btn--primary" style="margin-top:20px;" onclick="Nav.back(); Nav.go('scanner');">
            <i class="fa-solid fa-qrcode"></i> Escanear producto
          </button>
        </div>`;
      footer.style.display = 'none';
      return;
    }

    footer.style.display = 'block';

    container.innerHTML = items.map(item => {
      const p = findProductById(item.productId);
      if (!p) return '';
      const bp  = getBestPrice(p, item.qty);
      const isW = bp < p.price;
      const sub = bp * item.qty;
      const imgSrc = getProductImage(p);

      let priceLabel = isW
        ? `${formatPrice(bp)} c/u <small>(mayorista)</small>`
        : `${formatPrice(p.price)} c/u`;
      let labelCls = isW ? 'wholesale' : '';

      let tierHint = '';
      if (p.tiers && p.tiers.length > 0) {
        const next = p.tiers.find(t => item.qty < t.qty);
        if (next) {
          tierHint = `<div class="cart-item__tier-hint"><i class="fa-solid fa-tag"></i> Sumá ${next.qty - item.qty} más para ${formatPrice(next.price)} c/u</div>`;
        } else if (isW) {
          tierHint = `<div class="cart-item__tier-hint cart-item__tier-hint--ok"><i class="fa-solid fa-circle-check"></i> Mejor precio aplicado</div>`;
        }
      }

      return `
        <div class="cart-item">
          <div class="cart-item__img">
            <img src="${imgSrc}" alt="${p.name}" loading="lazy"
                 onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">
            <div class="cart-item__icon" style="display:none"><i class="fa-solid fa-box"></i></div>
          </div>
          <div class="cart-item__info">
            <div class="cart-item__name">${p.name}</div>
            <div class="cart-item__price-label ${labelCls}">${priceLabel}</div>
            ${tierHint}
            <div class="cart-item__controls">
              <button class="cart-item__qty-btn ${item.qty <= 1 ? 'cart-item__qty-btn--remove' : ''}" onclick="CartModule.updateQty('${p.id}', -1)">
                <i class="fa-solid ${item.qty <= 1 ? 'fa-trash-can' : 'fa-minus'}"></i>
              </button>
              <span class="cart-item__qty">${item.qty}</span>
              <button class="cart-item__qty-btn" onclick="CartModule.updateQty('${p.id}', 1)"><i class="fa-solid fa-plus"></i></button>
            </div>
          </div>
          <div class="cart-item__subtotal">${formatPrice(sub)}</div>
        </div>`;
    }).join('');

    const tot = calculateTotals();
    footer.innerHTML = `
      <div class="cart__summary">
        <div class="cart__summary-row"><span><i class="fa-solid fa-box-open"></i> Productos</span><span>${getTotalItems()} un.</span></div>
        <div class="cart__summary-row"><span>Precio unitario</span><span>${formatPrice(tot.totalUnit)}</span></div>
        ${tot.savings > 0 ? `<div class="cart__summary-row cart__summary-row--savings"><span><i class="fa-solid fa-piggy-bank"></i> Ahorro mayorista</span><span>-${formatPrice(tot.savings)}</span></div>` : ''}
        <div class="cart__summary-row cart__summary-row--total"><span>Total estimado</span><span>${formatPrice(tot.totalWithTiers)}</span></div>
      </div>
      <p class="cart__disclaimer">* Los precios son referenciales. El mayorista se aplica al alcanzar la cantidad mínima.</p>
      <div class="cart__actions">
        <button class="cart__edit-btn" onclick="Nav.back()"><i class="fa-solid fa-pen-to-square"></i> Seguir comprando</button>
        <button class="cart__checkout-btn" onclick="CartModule.goToCheckoutDetail()"><i class="fa-solid fa-barcode"></i> Pagar</button>
        <button class="cart__clear-btn" onclick="CartModule.clearCart()"><i class="fa-solid fa-trash-can"></i> Vaciar</button>
      </div>
    `;
  }

  /* ---------- Checkout ---------- */
  function showView(viewId) {
    document.querySelectorAll('.view.active').forEach(v => v.classList.remove('active'));
    const el = document.getElementById(viewId);
    if (el) {
      el.classList.add('active');
      document.body.classList.add('no-scroll');
      el.scrollTop = 0;
    }
    history.pushState({ view: viewId }, '');
  }

  function goToCheckoutDetail() {
    if (items.length === 0) { AppModule.showToast('El carrito está vacío', 'info'); return; }
    if (!AppModule.isUserRegistered()) {
      AppModule.showToast('Debes registrarte para continuar', 'error');
      AppModule.showRegisterModal();
      return;
    }
    renderCheckoutDetail();
    showView('view-checkout-detail');
  }

  function renderCheckoutDetail() {
    const container = document.getElementById('checkoutDetailContent');
    if (!container) return;
    container.innerHTML = `
      <div class="checkout-detail">
        <div class="checkout-detail__receipt">${buildReceiptHTML(null, false)}</div>
        <div class="checkout-detail__actions">
          <button class="checkout-detail__btn checkout-detail__btn--secondary" onclick="CartModule.goBackToCart()"><i class="fa-solid fa-arrow-left"></i> Seguir comprando</button>
          <button class="checkout-detail__btn checkout-detail__btn--primary" onclick="CartModule.goToPayment()"><i class="fa-solid fa-barcode"></i> Pagar</button>
        </div>
      </div>
    `;
  }

  function goBackToCart() { showView('view-cart'); }

  function goToPayment() {
    currentCajera = null;
    renderPaymentView();
    showView('view-checkout-payment');
  }

  function renderPaymentView() {
    const container = document.getElementById('checkoutPaymentContent');
    if (!container) return;
    if (currentCajera) { showBarcode(container); return; }

    container.innerHTML = `
      <div class="payment-pin">
        <div class="payment-pin__message">
          <i class="fa-solid fa-lock"></i> La cajera debe ingresar su <strong>PIN privado</strong> para generar el código de barras
        </div>
        <div class="payment-pin__submessage">No compartas tu PIN con nadie.</div>
        <div class="payment-pin__group">
          <input type="password" class="payment-pin__input" id="pinInput" placeholder="PIN de 4 dígitos" maxlength="6" autocomplete="off" inputmode="numeric">
          <button class="payment-pin__btn" id="pinValidateBtn"><i class="fa-solid fa-check"></i> Validar PIN</button>
        </div>
        <div id="pinError" class="payment-pin__error" style="display:none">PIN incorrecto. Intentá de nuevo.</div>
        <button class="payment-pin__cancel" onclick="CartModule.goBackToCheckoutDetail()"><i class="fa-solid fa-xmark"></i> Cancelar</button>
      </div>
    `;

    const pinInput = document.getElementById('pinInput');
    const pinBtn   = document.getElementById('pinValidateBtn');
    const pinError = document.getElementById('pinError');

    function validatePin() {
      const pin = pinInput.value.trim();
      if (!pin) { pinError.textContent = 'Ingresá un PIN.'; pinError.style.display = 'block'; return; }
      if (typeof CAJERAS === 'undefined' || !CAJERAS.length) {
        pinError.textContent = 'Error: no se encontraron datos de cajeras.';
        pinError.style.display = 'block';
        return;
      }
      const cajera = CAJERAS.find(c => c.pin === pin);
      if (cajera) {
        currentCajera = cajera;
        pinError.style.display = 'none';
        AppModule.showToast(`Cajera: ${cajera.nombre}`, 'success');
        renderPaymentView();
      } else {
        pinError.textContent = 'PIN incorrecto. Intentá de nuevo.';
        pinError.style.display = 'block';
        pinInput.value = '';
        pinInput.focus();
      }
    }

    pinBtn.addEventListener('click', validatePin);
    pinInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') validatePin(); });
    pinInput.focus();
  }

  function showBarcode(container) {
    const tot = calculateTotals();
    const barcodeData = getBarcodeData(tot.totalWithTiers);
    const barcodeSvg  = buildCode128SVG(barcodeData, { height: 80, barWidth: 2 });

    container.innerHTML = `
      <div class="payment-view">
        <div class="payment-view__message">
          <i class="fa-solid fa-circle-info"></i> Mostrá este código a la cajera para pagar
        </div>
        <div class="payment-view__barcode">
          <div class="payment-view__barcode-title"><i class="fa-solid fa-barcode"></i> Código de control</div>
          <div class="payment-view__barcode-svg">${barcodeSvg}</div>
        </div>
        <div class="payment-view__actions">
          <button class="payment-view__btn payment-view__btn--secondary" onclick="CartModule.goBackToCheckoutDetail()"><i class="fa-solid fa-xmark"></i> Cancelar</button>
          <button class="payment-view__btn payment-view__btn--primary" onclick="CartModule.finishPurchase()"><i class="fa-solid fa-check"></i> Finalizar compra</button>
        </div>
        <div class="payment-view__note">
          <i class="fa-solid fa-shield-halved"></i> La cajera no debe compartir su PIN con nadie.
        </div>
      </div>
    `;
  }

  function goBackToCheckoutDetail() {
    currentCajera = null;
    showView('view-checkout-detail');
  }

  /* ---------- Finalizar compra ---------- */
  function finishPurchase() {
    if (items.length === 0) { AppModule.showToast('El carrito está vacío', 'info'); return; }
    if (!currentCajera)    { AppModule.showToast('Primero validá el PIN de la cajera', 'error'); return; }

    const user = AppModule.getUser();
    if (!user) { AppModule.showToast('No hay usuario registrado', 'error'); return; }

    const tot = calculateTotals();
    const barcodeData = getBarcodeData(tot.totalWithTiers);

    const itemsToSave = items.map(item => {
      const p = findProductById(item.productId);
      if (!p) return null;
      const price = getBestPrice(p, item.qty);
      return { productId: p.id, qty: item.qty, name: p.name, price };
    }).filter(item => item !== null);

    const compra = {
      fecha: new Date().toISOString(),
      items: itemsToSave,
      total: tot.totalWithTiers,
      barcode: barcodeData,
      cajera: currentCajera.nombre,
      cliente: user,
    };
    addToHistory(compra);
    sendEmail(compra, user, currentCajera);

    clearCart();
    currentCajera = null;
    showCompleteView(compra);
  }

  function showCompleteView(compra) {
    const container = document.getElementById('checkoutCompleteContent');
    if (!container) return;

    const itemsList = compra.items.map(item =>
      `<li><span>${item.name}</span> <span>x${item.qty}</span> <span>${formatPrice(item.price * item.qty)}</span></li>`
    ).join('');

    container.innerHTML = `
      <div class="complete-view">
        <div class="complete-view__icon">
          <i class="fa-solid fa-circle-check"></i>
        </div>
        <h2 class="complete-view__title">¡Compra realizada con éxito!</h2>
        <p class="complete-view__subtitle">Tu compra ha sido registrada en el historial.</p>

        <div class="complete-view__summary">
          <div class="complete-view__row"><span>N° de orden:</span><strong>${compra.barcode}</strong></div>
          <div class="complete-view__row"><span>Fecha:</span><strong>${new Date(compra.fecha).toLocaleString('es-AR', { dateStyle: 'long', timeStyle: 'short' })}</strong></div>
          <div class="complete-view__row"><span>Atendido por:</span><strong>${compra.cajera}</strong></div>
          <div class="complete-view__row"><span>Total:</span><strong class="complete-view__total">${formatPrice(compra.total)}</strong></div>
        </div>

        <div class="complete-view__products">
          <h4>Productos</h4>
          <ul>${itemsList}</ul>
        </div>

        <div class="complete-view__history-note">
          <i class="fa-solid fa-clock-rotate-left"></i>
          <p>Podés ver todas tus compras en el <strong>Historial</strong> (ícono de reloj).</p>
        </div>

        <button class="complete-view__exit-btn" onclick="window.location.reload()">
          <i class="fa-solid fa-right-from-bracket"></i> Salir
        </button>
      </div>
    `;

    document.querySelectorAll('.view.active').forEach(v => v.classList.remove('active'));
    document.body.classList.remove('no-scroll');
    const completeView = document.getElementById('view-checkout-complete');
    if (completeView) {
      completeView.classList.add('active');
      document.body.classList.add('no-scroll');
      Nav.stack = ['checkout-complete'];
      history.replaceState({ view: 'checkout-complete' }, '');
    }
  }

  /* ---------- EmailJS ---------- */
  function sendEmail(compra, user, cajera) {
    if (typeof emailjs === 'undefined') {
      console.warn('EmailJS no disponible.');
      return;
    }
    const orderId = 'TC-' + Date.now().toString().slice(-8) + Math.floor(Math.random() * 1000).toString().padStart(3, '0');

    const items = compra.items.map(item => {
      const p = findProductById(item.productId);
      const precioUnitario = p ? p.price : 0;
      const precioAplicado = item.price;
      const ahorroPorUnidad = precioUnitario - precioAplicado;
      const ahorroTotal = ahorroPorUnidad * item.qty;
      return {
        nombre: item.name,
        cantidad: item.qty,
        precio_unitario: formatPrice(precioAplicado),
        subtotal: formatPrice(precioAplicado * item.qty),
        ahorro: ahorroTotal > 0 ? formatPrice(ahorroTotal) : '$0',
      };
    });

    const totalProductos = compra.items.length;
    const totalUnidades  = compra.items.reduce((sum, i) => sum + i.qty, 0);
    const subtotal       = compra.items.reduce((sum, i) => sum + (i.price * i.qty), 0);
    let ahorroTotal = 0;
    compra.items.forEach(item => {
      const p = findProductById(item.productId);
      if (p) ahorroTotal += (p.price - item.price) * item.qty;
    });

    const templateParams = {
      order_id: orderId,
      fecha: new Date(compra.fecha).toLocaleString('es-AR', { dateStyle: 'long', timeStyle: 'short' }),
      cliente_nombre: user.nombre,
      cliente_apellido: user.apellido,
      cliente_dni: user.dni,
      cliente_celular: user.celular,
      cliente_email: user.email || 'No especificado',
      cajera_nombre: cajera.nombre,
      items,
      total_productos: totalProductos,
      total_unidades: totalUnidades,
      subtotal: formatPrice(subtotal),
      ahorro_total: formatPrice(ahorroTotal),
      total: formatPrice(compra.total),
    };

    const serviceID  = 'service_8x47gic';
    const templateID = 'template_3n2yb8d';

    emailjs.send(serviceID, templateID, templateParams)
      .then(() => AppModule.showToast('Email de compra enviado', 'success'))
      .catch((err) => {
        console.error('Error enviando email:', err);
        AppModule.showToast('Error al enviar email: ' + (err.text || err.message), 'error');
      });
  }

  /* ---------- Historial vista ---------- */
  function renderHistory() {
    const container = document.getElementById('historyContent');
    loadHistory();

    if (history.length === 0) {
      container.innerHTML = `
        <div class="cart__empty">
          <div class="cart__empty-icon"><i class="fa-solid fa-clock-rotate-left"></i></div>
          <h3>No hay compras registradas</h3>
          <p>Las compras que finalices aparecerán acá</p>
        </div>`;
      return;
    }

    container.innerHTML = history.map((compra, index) => {
      const fecha = new Date(compra.fecha).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' });
      const total = formatPrice(compra.total);
      const cantItems = compra.items.reduce((s, i) => s + i.qty, 0);
      return `
        <div class="history-item" onclick="CartModule.showHistoryDetail(${index})">
          <div class="history-item__info">
            <div class="history-item__date"><i class="fa-regular fa-calendar"></i> ${fecha}</div>
            <div class="history-item__summary">${cantItems} productos · Total ${total}</div>
          </div>
          <button class="history-item__delete" onclick="event.stopPropagation(); CartModule.deleteHistoryItem(${index})" title="Eliminar">
            <i class="fa-solid fa-trash-can"></i>
          </button>
        </div>`;
    }).join('');
  }

  /* ---------- Detalle de compra (modal) ---------- */
  function showHistoryDetail(index) {
    loadHistory();
    const compra = history[index];
    if (!compra) return;

    let itemsForReceipt = compra.items;
    if (itemsForReceipt && itemsForReceipt.length > 0 && !itemsForReceipt[0].name) {
      itemsForReceipt = itemsForReceipt.map(item => {
        const p = findProductById(item.productId);
        if (p) return { ...item, name: p.name, price: getBestPrice(p, item.qty) };
        return { ...item, name: `[${item.productId}]`, price: 0 };
      });
    }

    const tot = calculateTotalsFromItems(itemsForReceipt);
    const barcodeData = compra.barcode || getBarcodeData(tot.totalWithTiers);
    const barcodeSvg  = buildCode128SVG(barcodeData, { height: 80, barWidth: 2 });

    const existingModal = document.getElementById('historyDetailModal');
    if (existingModal) existingModal.remove();

    const modal = document.createElement('div');
    modal.id = 'historyDetailModal';
    modal.className = 'checkout-modal';
    modal.innerHTML = `
      <div class="checkout-modal__overlay" onclick="CartModule.closeHistoryDetail()"></div>
      <div class="checkout-modal__card">
        <button class="checkout-modal__close" onclick="CartModule.closeHistoryDetail()" aria-label="Cerrar"><i class="fa-solid fa-xmark"></i></button>
        <div class="checkout-modal__body">
          <div class="checkout-modal__title"><i class="fa-solid fa-clock-rotate-left"></i> Detalle de compra</div>
          <div class="checkout-modal__receipt">${buildReceiptHTML(itemsForReceipt, true)}</div>
          <div class="checkout-modal__barcode">
            <div class="checkout-modal__barcode-title"><i class="fa-solid fa-barcode"></i> Código de control</div>
            <div class="checkout-modal__barcode-svg">${barcodeSvg}</div>
          </div>
        </div>
        <div class="checkout-modal__footer">
          <button class="checkout-modal__btn checkout-modal__btn--secondary" onclick="CartModule.closeHistoryDetail()">Cerrar</button>
        </div>
      </div>`;

    document.body.appendChild(modal);
    void modal.offsetWidth;
    modal.classList.add('active');
    document.body.classList.add('no-scroll');
  }

  function closeHistoryDetail() {
    const modal = document.getElementById('historyDetailModal');
    if (modal) {
      modal.classList.remove('active');
      setTimeout(() => {
        modal.remove();
        document.body.classList.remove('no-scroll');
      }, 400);
    }
  }

  function init() {
    load();
    loadHistory();
    updateBadge();
    renderCart();
  }

  return {
    init, addItem, updateQty, removeItem, clearCart,
    renderCart, renderHistory, showHistoryDetail, closeHistoryDetail,
    deleteHistoryItem, updateBadge,
    goToCheckoutDetail, goToPayment, goBackToCart,
    goBackToCheckoutDetail, finishPurchase,
  };
})();

window.CartModule = CartModule;