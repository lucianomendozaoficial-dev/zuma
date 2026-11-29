/* ================================================================
   APP.JS — Navegación SPA + History API + utilidades
   Zuma · Supermercado Mayorista y Minorista
   ================================================================ */

/* --------------------------------------------------
   NAVEGACIÓN SPA
   -------------------------------------------------- */
const Nav = (() => {
  let stack = ['main'];

  function go(viewName) {
    const prev = stack[stack.length - 1];
    if (prev === viewName) return;

    document.getElementById(`view-${viewName}`)?.classList.add('active');
    document.body.classList.add('no-scroll');

    stack.push(viewName);
    history.pushState({ view: viewName }, '');

    const viewEl = document.getElementById(`view-${viewName}`);
    if (viewEl) viewEl.scrollTop = 0;
  }

  function back() {
    if (stack.length <= 1) return;

    const current = stack.pop();
    const el = document.getElementById(`view-${current}`);
    if (el) el.classList.remove('active');

    if (current === 'scanner') ScannerModule.stopCamera();

    if (stack[stack.length - 1] === 'main') {
      document.body.classList.remove('no-scroll');
    }
  }

  function init() {
    history.replaceState({ view: 'main' }, '');
    window.addEventListener('popstate', () => back());
  }

  return { go, back, init, getStack: () => stack, get stack() { return stack; }, set stack(v) { stack = v; } };
})();


/* --------------------------------------------------
   APP
   -------------------------------------------------- */
const AppModule = (() => {
  const ANNOUNCEMENTS = [
    { icon: 'fa-qrcode',              text: 'Escaneá el código de barras del producto para ver su precio al instante' },
    { icon: 'fa-tags',                text: 'Mirá el precio unitario y las promos por cantidad en segundos' },
    { icon: 'fa-cart-plus',           text: 'Agregá productos al carrito y calculá tu total antes de ir a la caja' },
    { icon: 'fa-user-lock',           text: 'La cajera usará su PIN privado para generar el código final de tu compra' },
    { icon: 'fa-clock-rotate-left',   text: 'Revisá tu historial de compras en el ícono de reloj' },
  ];

  let pendingAction = null;

  async function init() {
    showLoading(true);
    Nav.init();

    await loadProductsFromJSON();

    ProductsModule.init();
    CartModule.init();
    ScannerModule.init();

    setupHeaderScroll();
    setupEventListeners();
    startAnnouncementRotation();
    setupOfflineDetection();
    setupBackToTop();
    registerServiceWorker();

    if (typeof emailjs !== 'undefined') {
      emailjs.init('liCYlRapLpr3c2Zbj'); // <-- TU PUBLIC KEY
    }

    showLoading(false);
    updateUserUI();
  }

  function showLoading(show) {
    const s = document.getElementById('loadingScreen');
    if (!s) return;
    if (show) s.classList.remove('hidden');
    else setTimeout(() => s.classList.add('hidden'), 400);
  }

  function startAnnouncementRotation() {
    const el = document.getElementById('announcementText');
    if (!el) return;
    let i = 0;
    function next() {
      const a = ANNOUNCEMENTS[i];
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      setTimeout(() => {
        el.innerHTML = `<i class="fa-solid ${a.icon}"></i> ${a.text}`;
        el.style.opacity = '1';
        el.style.transform = 'translateY(0)';
      }, 300);
      i = (i + 1) % ANNOUNCEMENTS.length;
    }
    next();
    setInterval(next, 4000);
  }

  function setupHeaderScroll() {
    const h = document.getElementById('header');
    let t = false;
    window.addEventListener('scroll', () => {
      if (!t) {
        requestAnimationFrame(() => {
          h.classList.toggle('scrolled', scrollY > 10);
          t = false;
        });
        t = true;
      }
    });
  }

  function setupOfflineDetection() {
    const bar = document.getElementById('offlineBar');
    if (!bar) return;
    const up = () => bar.classList.toggle('visible', !navigator.onLine);
    window.addEventListener('online',  () => { up(); showToast('Conexión restaurada', 'success'); });
    window.addEventListener('offline', () => { up(); showToast('Sin conexión', 'error'); });
    up();
  }

  function setupBackToTop() {
    const btn = document.getElementById('fabTop');
    if (!btn) return;
    window.addEventListener('scroll', () => btn.classList.toggle('visible', scrollY > 400));
    btn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  /* --------------------------------------------------
     EVENT LISTENERS
     -------------------------------------------------- */
  function setupEventListeners() {
    const $ = (id) => document.getElementById(id);

    /* Botones del header */
    $('scannerBtn')?.addEventListener('click', () => Nav.go('scanner'));
    $('cartBtn')?.addEventListener('click', () => { CartModule.renderCart(); Nav.go('cart'); });
    $('historyBtn')?.addEventListener('click', () => { CartModule.renderHistory(); Nav.go('history'); });
    $('userBtn')?.addEventListener('click', () => {
      const user = getUser();
      if (user) showUserModal();
      else showRegisterModal();
    });

    /* Hero */
    $('heroScanBtn')?.addEventListener('click', () => Nav.go('scanner'));
    $('heroManualBtn')?.addEventListener('click', () => {
      Nav.go('scanner');
      setTimeout(() => $('manualCode')?.focus(), 400);
    });

    /* FABs */
    $('fabCart')?.addEventListener('click', () => {
      CartModule.renderCart();
      Nav.go('cart');
    });
    $('fabScanner')?.addEventListener('click', () => Nav.go('scanner'));

    /* Scanner */
    $('scanCameraBtn')?.addEventListener('click', ScannerModule.startScanning);
    $('manualSearchBtn')?.addEventListener('click', ScannerModule.manualSearch);

    /* Escape */
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const regModal = document.getElementById('registerModal');
        if (regModal && regModal.classList.contains('active')) { hideRegisterModal(); return; }
        const userModal = document.getElementById('userModal');
        if (userModal && userModal.classList.contains('active')) { hideUserModal(); return; }
        Nav.back();
      }
    });

    /* Logo → volver arriba */
    $('headerLogo')?.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    /* Registro */
    const regForm = document.getElementById('registerForm');
    if (regForm) {
      regForm.addEventListener('submit', (e) => {
        e.preventDefault();
        registerUserFromForm();
      });
    }

    /* Modal usuario */
    $('editUserBtn')?.addEventListener('click', () => {
      hideUserModal();
      const user = getUser();
      if (user) {
        document.getElementById('regNombre').value = user.nombre || '';
        document.getElementById('regApellido').value = user.apellido || '';
        document.getElementById('regNacimiento').value = user.nacimiento || '';
        document.getElementById('regDni').value = user.dni || '';
        document.getElementById('regCelular').value = user.celular || '';
        document.getElementById('regEmail').value = user.email || '';
        const btn = document.querySelector('#registerForm .register-modal__btn');
        if (btn) btn.innerHTML = '<i class="fa-solid fa-check"></i> Actualizar datos';
        const title = document.querySelector('#registerModal h2');
        if (title) title.innerHTML = '<i class="fa-solid fa-pen"></i> Editar mis datos';
        const form = document.getElementById('registerForm');
        form.dataset.mode = 'edit';
        showRegisterModal();
      }
    });

    $('logoutUserBtn')?.addEventListener('click', () => {
      if (confirm('¿Cerrar sesión?')) {
        logoutUser();
        hideUserModal();
      }
    });
  }

  /* --------------------------------------------------
     USUARIO
     -------------------------------------------------- */
  const USER_KEY = 'todoChango_user';

  function getUser() {
    try {
      const data = localStorage.getItem(USER_KEY);
      return data ? JSON.parse(data) : null;
    } catch { return null; }
  }

  function saveUser(user) {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    updateUserUI();
  }

  function logoutUser() {
    localStorage.removeItem(USER_KEY);
    updateUserUI();
    showToast('Sesión cerrada', 'info');
  }

  function updateUserUI() {
    const user = getUser();
    const btn = document.getElementById('userBtn');
    if (!btn) return;
    if (user) {
      btn.innerHTML = `<i class="fa-solid fa-user-check"></i>`;
      btn.title = `${user.nombre} ${user.apellido}`;
    } else {
      btn.innerHTML = `<i class="fa-solid fa-user"></i>`;
      btn.title = 'Iniciar sesión / Registrarse';
    }
  }

  function isUserRegistered() { return !!getUser(); }

  /* --------------------------------------------------
     MODAL REGISTRO
     -------------------------------------------------- */
  function showRegisterModal() {
    const modal = document.getElementById('registerModal');
    if (!modal) return;
    modal.classList.add('active');
    document.body.classList.add('no-scroll');
    const form = document.getElementById('registerForm');
    if (form && form.dataset.mode !== 'edit') {
      form.reset();
      const btn = form.querySelector('.register-modal__btn');
      if (btn) btn.innerHTML = '<i class="fa-solid fa-check"></i> Registrarme';
      const title = document.querySelector('#registerModal h2');
      if (title) title.innerHTML = '<i class="fa-solid fa-user-plus"></i> Registrate para comprar';
      delete form.dataset.mode;
    }
  }

  function hideRegisterModal() {
    const modal = document.getElementById('registerModal');
    if (!modal) return;
    modal.classList.remove('active');
    document.body.classList.remove('no-scroll');
  }

  function registerUserFromForm() {
    const nombre     = document.getElementById('regNombre').value.trim();
    const apellido   = document.getElementById('regApellido').value.trim();
    const nacimiento = document.getElementById('regNacimiento').value;
    const dni        = document.getElementById('regDni').value.trim();
    const celular    = document.getElementById('regCelular').value.trim();
    const email      = document.getElementById('regEmail').value.trim();

    if (!nombre || !apellido || !nacimiento || !dni || !celular) {
      showToast('Completá todos los campos obligatorios (*)', 'error');
      return;
    }

    const user = { nombre, apellido, nacimiento, dni, celular, email };
    saveUser(user);
    hideRegisterModal();
    showToast(`¡Bienvenido, ${nombre}!`, 'success');

    if (pendingAction) { pendingAction(); pendingAction = null; }
    updateUserUI();
  }

  function setPendingAction(action) { pendingAction = action; }

  /* --------------------------------------------------
     MODAL USUARIO
     -------------------------------------------------- */
  function showUserModal() {
    const user = getUser();
    if (!user) return;
    const modal   = document.getElementById('userModal');
    const display = document.getElementById('userDataDisplay');
    if (!modal || !display) return;

    display.innerHTML = `
      <div class="user-data__row"><span>Nombre:</span> <strong>${user.nombre} ${user.apellido}</strong></div>
      <div class="user-data__row"><span>Fecha de nac.:</span> ${user.nacimiento}</div>
      <div class="user-data__row"><span>DNI:</span> ${user.dni}</div>
      <div class="user-data__row"><span>Celular:</span> ${user.celular}</div>
      <div class="user-data__row"><span>Email:</span> ${user.email || 'No especificado'}</div>
    `;
    modal.classList.add('active');
    document.body.classList.add('no-scroll');
  }

  function hideUserModal() {
    const modal = document.getElementById('userModal');
    if (!modal) return;
    modal.classList.remove('active');
    document.body.classList.remove('no-scroll');
  }

  /* --------------------------------------------------
     TOASTS
     -------------------------------------------------- */
  function showToast(msg, type = 'info') {
    const c = document.getElementById('toastContainer');
    if (!c) return;
    const icons = { success: 'fa-circle-check', error: 'fa-circle-xmark', info: 'fa-circle-info' };
    const t = document.createElement('div');
    t.className = `toast toast--${type}`;
    t.innerHTML = `<i class="fa-solid ${icons[type] || icons.info}"></i><span>${msg}</span>`;
    c.appendChild(t);
    setTimeout(() => t.remove(), 3500);
  }

  return {
    init, showToast, getUser, saveUser, logoutUser, isUserRegistered,
    showRegisterModal, hideRegisterModal, showUserModal, hideUserModal,
    setPendingAction, updateUserUI,
  };
})();

document.addEventListener('DOMContentLoaded', AppModule.init);