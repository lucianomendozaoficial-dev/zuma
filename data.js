/* ================================================================
   DATA.JS — Carga de productos desde JSON alojado en GitHub
   Zuma · Supermercado Mayorista y Minorista
   ================================================================
   
   FORMATO DEL JSON (array o { products: [...] }):
   ──────────────────────────────────────────────
   {
     "id": "7790150006351",       // o "codigo" / "code"  (obligatorio)
     "name": "Coca-Cola 2.25L",   // o "nombre" / "title" (obligatorio)
     "price": 2100,               // o "precio" / "precio_unitario" (obligatorio)
     "image": "https://...",      // o "imageUrl" / "imagen" (opcional)
     "tiers": [                   // opcional (precios por cantidad)
       { "qty": 3, "price": 1950 },
       { "qty": 6, "price": 1850 }
     ]
   }
   
   También se acepta el formato plano:
     "precio_1": 1950, "cantidad_1": 3,
     "precio_2": 1850, "cantidad_2": 6, ...
   ================================================================ */

/* ---------------------------------------------------------------
   CONFIGURACIÓN — Cambiá estos valores con los tuyos
   --------------------------------------------------------------- */
const API_CONFIG = {
  /* URL RAW de tu archivo productos.json en GitHub.
     Ej: https://raw.githubusercontent.com/USUARIO/REPO/main/productos.json */
  productsUrl: 'https://raw.githubusercontent.com/luicanomendozaoficial-dev/mendozapay/main/productos.json',

  /* Token de GitHub (solo si tu repo es privado).
     - Si el repo es público, deja la cadena vacía: ''
     - Si es privado, pega acá tu Personal Access Token.
     ⚠️ Este token queda visible en el cliente. Usalo solo para
     pruebas / repos con baja sensibilidad. */
  apiToken: '',

  /* Carpeta local donde están las imágenes (dentro de la raíz del sitio) */
  imageFolder: 'productos',

  /* Extensión por defecto (si usas solo .png o .jpg) */
  imageExtension: '.png',
};

/* ---------------------------------------------------------------
   VARIABLES GLOBALES
   --------------------------------------------------------------- */
let PRODUCTS    = [];
let DATA_LOADED = false;
let DATA_SOURCE = 'demo';

/* ---------------------------------------------------------------
   NORMALIZACIÓN DE PRODUCTO
   Acepta varias formas del mismo campo para que sea flexible.
   --------------------------------------------------------------- */
function normalizeProduct(raw) {
  const num = (v) => {
    if (v === undefined || v === null || v === '') return 0;
    const n = parseFloat(String(v).replace(/[^0-9.,\-]/g, '').replace(',', '.'));
    return isNaN(n) ? 0 : n;
  };
  const str = (v) => (v === undefined || v === null) ? '' : String(v).trim();

  const id    = str(raw.id || raw.codigo || raw.code).toUpperCase();
  const name  = str(raw.name || raw.nombre || raw.title);
  const price = num(raw.price ?? raw.precio ?? raw.precio_unitario);

  /* Tiers */
  let tiers = [];
  if (Array.isArray(raw.tiers)) {
    tiers = raw.tiers
      .map(t => ({
        qty:   num(t.qty ?? t.cantidad),
        price: num(t.price ?? t.precio),
      }))
      .filter(t => t.qty > 0 && t.price > 0);
  } else {
    for (let i = 1; i <= 6; i++) {
      const p = num(raw[`precio_${i}`]);
      const q = num(raw[`cantidad_${i}`]);
      if (p > 0 && q > 0) tiers.push({ qty: q, price: p });
    }
  }
  tiers.sort((a, b) => a.qty - b.qty);

  /* Imagen */
  let imageUrl = str(raw.imageUrl || raw.image || raw.imagen);
  /* Si viene con fórmula =IMAGE("...") la limpiamos */
  if (imageUrl) {
    const m = imageUrl.match(/=IMAGE\(\s*"(.+?)"/i);
    if (m && m[1]) imageUrl = m[1].trim();
  }

  return { name, id, price, tiers, imageUrl };
}

/* ---------------------------------------------------------------
   CARGA DESDE GITHUB (JSON)
   --------------------------------------------------------------- */
async function loadProductsFromJSON() {
  if (!API_CONFIG.productsUrl || API_CONFIG.productsUrl.trim() === '') {
    console.info('[Zuma] Sin URL de JSON configurada. Usando datos demo.');
    PRODUCTS    = getDemoProducts();
    DATA_SOURCE = 'demo';
    DATA_LOADED = true;
    return;
  }

  try {
    const headers = {};
    if (API_CONFIG.apiToken && API_CONFIG.apiToken.trim() !== '') {
      headers['Authorization'] = `Bearer ${API_CONFIG.apiToken.trim()}`;
      headers['Accept']        = 'application/vnd.github.v3.raw';
    }

    const response = await fetch(API_CONFIG.productsUrl, { headers });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const data = await response.json();
    const list = Array.isArray(data) ? data : (data.products || []);

    PRODUCTS = list
      .map(normalizeProduct)
      .filter(p => p.name && p.id && p.price > 0);

    DATA_SOURCE = 'github';
    DATA_LOADED = true;
    console.info(`[Zuma] ${PRODUCTS.length} productos cargados desde GitHub.`);
  } catch (err) {
    console.warn('[Zuma] Error al cargar JSON:', err.message);
    PRODUCTS    = getDemoProducts();
    DATA_SOURCE = 'demo';
    DATA_LOADED = true;
  }
}

/* Alias por compatibilidad */
const loadProductsFromSheet = loadProductsFromJSON;

/* ---------------------------------------------------------------
   BÚSQUEDA Y UTILIDADES
   --------------------------------------------------------------- */
function findProductById(id) {
  if (!id) return null;
  const target = String(id).trim().toUpperCase();
  return PRODUCTS.find(p => p.id.toUpperCase() === target);
}

function searchProducts(query) {
  const q = (query || '').toLowerCase().trim();
  if (!q) return PRODUCTS;
  return PRODUCTS.filter(p =>
    p.name.toLowerCase().includes(q) ||
    p.id.toLowerCase().includes(q)
  );
}

function getProductImage(product) {
  if (product && product.imageUrl && product.imageUrl.trim() !== '') {
    return product.imageUrl;
  }
  if (!product) return '';
  return `${API_CONFIG.imageFolder}/${product.id}${API_CONFIG.imageExtension}`;
}

function formatPrice(amount) {
  return '$' + Math.round(amount).toLocaleString('es-AR');
}

function getBestPrice(product, qty) {
  let bestPrice = product.price;
  if (product.tiers && product.tiers.length > 0) {
    for (const tier of product.tiers) {
      if (qty >= tier.qty) bestPrice = tier.price;
    }
  }
  return bestPrice;
}

function getBestDiscount(product) {
  if (!product.tiers || product.tiers.length === 0) return null;
  const bestTier = product.tiers[product.tiers.length - 1];
  const discount = Math.round(((product.price - bestTier.price) / product.price) * 100);
  return { discount, qty: product.tiers[0].qty, price: product.tiers[0].price };
}

/* ---------------------------------------------------------------
   DATOS DE EJEMPLO (fallback)
   --------------------------------------------------------------- */
function getDemoProducts() {
  return [
    { name: 'Coca-Cola 2.25L',            id: '7790150006351', price: 2100, tiers: [{ qty: 6, price: 1850 }], imageUrl: '' },
    { name: 'Aceite de Girasol 1.5L',     id: '7791324157046', price: 2890, tiers: [{ qty: 3, price: 2650 }, { qty: 6, price: 2400 }], imageUrl: '' },
    { name: 'Yerba Mate x 1kg',           id: '7798022224797', price: 3200, tiers: [{ qty: 2, price: 2900 }, { qty: 6, price: 2650 }], imageUrl: '' },
    { name: 'Harina 000 x 1kg',           id: '7790031001234', price: 890,  tiers: [{ qty: 3, price: 790 }, { qty: 6, price: 710 }, { qty: 12, price: 650 }], imageUrl: '' },
    { name: 'Azúcar x 1kg',               id: '7790031005678', price: 1150, tiers: [{ qty: 6, price: 980 }], imageUrl: '' },
    { name: 'Arroz Largo Fino x 1kg',     id: '7790031009012', price: 1490, tiers: [{ qty: 3, price: 1350 }, { qty: 6, price: 1200 }], imageUrl: '' },
    { name: 'Fideos Tallarín x 500g',     id: '7790031003456', price: 890,  tiers: [{ qty: 6, price: 750 }, { qty: 12, price: 680 }], imageUrl: '' },
    { name: 'Leche Entera 1L',            id: '7790031007890', price: 1350, tiers: [{ qty: 6, price: 1190 }, { qty: 12, price: 1080 }], imageUrl: '' },
    { name: 'Galletitas Oreo x 118g',     id: '7790040001122', price: 950,  tiers: [{ qty: 6, price: 820 }], imageUrl: '' },
    { name: 'Detergente 500ml',           id: '7790040003344', price: 1890, tiers: [{ qty: 3, price: 1700 }, { qty: 6, price: 1550 }], imageUrl: '' },
    { name: 'Papel Higiénico x4',         id: '7790040005566', price: 1650, tiers: [{ qty: 4, price: 1450 }, { qty: 8, price: 1300 }], imageUrl: '' },
    { name: 'Cerveza 1L',                 id: '7790040007788', price: 1790, tiers: [{ qty: 6, price: 1590 }], imageUrl: '' },
    { name: 'Pan Lactal x 500g',          id: '7790040009900', price: 1950, tiers: [], imageUrl: '' },
    { name: 'Manteca x 200g',             id: '7790050001122', price: 1490, tiers: [{ qty: 3, price: 1350 }], imageUrl: '' },
    { name: 'Dulce de Leche x 400g',      id: '7790050003344', price: 2350, tiers: [{ qty: 2, price: 2150 }, { qty: 6, price: 1900 }], imageUrl: '' },
    { name: 'Lavandina 1L',               id: '7790050005566', price: 790,  tiers: [{ qty: 6, price: 650 }, { qty: 12, price: 580 }], imageUrl: '' },
    { name: 'Jabón en Polvo x 800g',      id: '7790050007788', price: 3450, tiers: [{ qty: 3, price: 3100 }], imageUrl: '' },
    { name: 'Agua Mineral 1.5L',          id: '7790060001122', price: 980,  tiers: [{ qty: 6, price: 850 }, { qty: 12, price: 750 }], imageUrl: '' },
    { name: 'Atún en Aceite x 170g',      id: '7790060003344', price: 1290, tiers: [{ qty: 3, price: 1150 }, { qty: 6, price: 1050 }], imageUrl: '' },
    { name: 'Café Instantáneo x 170g',    id: '7790060005566', price: 4290, tiers: [{ qty: 2, price: 3900 }, { qty: 4, price: 3600 }], imageUrl: '' },
  ];
}