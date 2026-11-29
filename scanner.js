/* ================================================================
   SCANNER.JS — Escáner QR (vista página completa)
   Al detectar un código válido abre la vista detalle directamente.
   ================================================================ */

const ScannerModule = (() => {
  let html5QrCode = null;
  let isScanning = false;

  function startScanning() {
    const readerEl = document.getElementById('qr-reader');
    if (!readerEl) return;

    if (typeof Html5Qrcode === 'undefined') {
      showResult('<i class="fa-solid fa-triangle-exclamation"></i> Librería no disponible. Usá la entrada manual.', 'error');
      return;
    }
    if (isScanning) { stopCamera(); return; }

    html5QrCode = new Html5Qrcode('qr-reader');
    html5QrCode.start(
      { facingMode: 'environment' },
      { fps: 10, qrbox: { width: 240, height: 240 }, aspectRatio: 1.0 },
      onScanSuccess,
      () => {}
    ).then(() => {
      isScanning = true;
      updateBtn(true);
    }).catch(() => {
      showResult('<i class="fa-solid fa-video-slash"></i> No se pudo acceder a la cámara. Da permisos o usá la entrada manual.', 'error');
    });
  }

  function stopCamera() {
    if (html5QrCode && isScanning) {
      html5QrCode.stop().then(() => {
        html5QrCode.clear();
        isScanning = false;
        updateBtn(false);
      }).catch(() => { isScanning = false; });
    }
  }

  function onScanSuccess(decoded) {
    stopCamera();
    let id = decoded.trim().toUpperCase();
    if (id.includes(':')) id = id.split(':').pop().trim();
    lookupProduct(id);
  }

  function manualSearch() {
    const input = document.getElementById('manualCode');
    const code  = (input.value || '').trim().toUpperCase();
    if (!code) {
      showResult('<i class="fa-solid fa-circle-exclamation"></i> Ingresá un código (ej: 7790150006351)', 'error');
      input.focus();
      return;
    }
    lookupProduct(code);
  }

  function lookupProduct(id) {
    const p = findProductById(id);
    if (p) {
      showResult(`<i class="fa-solid fa-circle-check"></i> <strong>${p.name}</strong>`, 'success');
      setTimeout(() => {
        ProductsModule.openDetail(p.id);
      }, 500);
    } else {
      showResult(`<i class="fa-solid fa-circle-xmark"></i> No se encontró producto con código <strong>${id}</strong>.`, 'error');
    }
  }

  function showResult(msg, type) {
    const c = document.getElementById('scannerResult');
    if (c) c.innerHTML = `<div class="scanner__result scanner__result--${type}">${msg}</div>`;
  }

  function updateBtn(scanning) {
    const btn = document.getElementById('scanCameraBtn');
    if (!btn) return;
    btn.innerHTML = scanning
      ? '<i class="fa-solid fa-stop"></i> Detener cámara'
      : '<i class="fa-solid fa-camera"></i> Iniciar escáner';
    btn.classList.toggle('scanning', scanning);
  }

  function init() {
    const input = document.getElementById('manualCode');
    if (input) {
      input.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') manualSearch();
      });
    }
  }

  return { init, startScanning, stopCamera, manualSearch };
})();