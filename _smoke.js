/* ================================================================
   Smoke test de Zuma · nueva versión multi-súper
   ----------------------------------------------------------------
   No necesita navegador: revisa que el HTML tenga el flujo nuevo
   (nombre + apellido + DNI, registro sin contraseña, perfil, escáner con botón,
   venta con ID/QR y confirmación en tiempo real) y que el JS no
   tenga errores de sintaxis.

   Correr con:  node _smoke.js
   ================================================================ */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const checks = [];
function check(name, cond, extra) { checks.push({ name, ok: !!cond, extra }); }

/* ---------- 1. Scripts y conexión ---------- */
check('incluye el helper de súpers', /src="tenant\.js/.test(html));
check('funciona sin base global', !/src="global\.js/.test(html) && /zuma_customer_login_passwordless/.test(html));
check('incluye Supabase', /@supabase\/supabase-js@2/.test(html));
check('incluye el lector de QR', /html5-qrcode/.test(html));
check('incluye el instalador PWA', /src="pwa\.js"/.test(html));
check('no ofrece cuenta corriente', !/Cuenta corriente/.test(html));

/* ---------- 2. Login y registro sin contraseña ---------- */
check('login por nombre', /id="loginNombre"/.test(html));
check('login por apellido', /id="loginApellido"/.test(html));
check('login por DNI', /id="loginDni"/.test(html));
check('no pide contraseña al cliente', !/id="loginPassword"/.test(html) && !/id="regPassword"/.test(html) && !/id="recoverModal"/.test(html));
['regNombre', 'regApellido', 'regDni', 'regNacimiento', 'regCelular']
  .forEach(id => check('registro pide ' + id, new RegExp('id="' + id + '"').test(html)));
check('el login manda nombre, apellido y DNI', /zuma_customer_login_passwordless/.test(html) && /p_nombre:\s*nombre/.test(html) && /p_apellido:\s*apellido/.test(html));
check('no queda el login por PIN', !/id="loginPin"/.test(html));

/* ---------- 3. Perfil ---------- */
check('tiene foto de perfil', /id="profileAvatarPreview"/.test(html) && /profileDraftPhoto/.test(html));
check('tiene datos extra del perfil', /localidad|estadoCivil|estado_civil/i.test(html));

/* ---------- 4. Escáner de productos ---------- */
check('tiene botón Escanear en el home', /id="balanceScanBtn"/.test(html));
check('el escáner se arma con un botón', /function arm\(\)/.test(html) && /if \(!armed\) return;/.test(html));
check('suena al escanear', /function sonarEscaneo/.test(html));

/* ---------- 5. Venta nueva: método → resumen → ID/QR ---------- */
check('elige método de pago', /function goToMetodo/.test(html));
check('muestra resumen', /function goToResumen/.test(html));
check('genera el QR de la venta', /zuma_sale_create/.test(html) && /function goToQrVenta/.test(html));
check('muestra la confirmación ilustrada', /id="saleSuccess"/.test(html) && /sale-success__illustration/.test(html) && /La cajera ya la registró/.test(html) && !/ID único de la venta/.test(html));
check('espera la confirmación en tiempo real', /zuma_sale_status/.test(html) && /startSaleWatch/.test(html) && /sale-wait/.test(html));
check('tiene animación/comprobante de salida', /id="saleSuccess"/.test(html) && /confirmSaleAndFinish/.test(html));
check('la venta usa la cuenta global', /zuma_sale_create_global/.test(html));

/* ---------- 6. Sin puntos ---------- */
check('no hay puntos visibles', !/puntos|Puntos/.test(html));

/* ---------- 7. Sintaxis del JS ---------- */
const m = html.match(/<script>\s*\/\* =+\s*CONFIG([\s\S]*?)<\/script>/);
check('se encontró el script principal', !!m);
if (m) {
  const js = m[0].replace(/^<script>/, '').replace(/<\/script>$/, '');
  try { new vm.Script(js); check('el JS no tiene errores de sintaxis', true); }
  catch (e) { check('el JS no tiene errores de sintaxis', false, e.message); }
}

/* ---------- Resultado ---------- */
let ok = 0;
for (const c of checks) {
  console.log((c.ok ? 'OK     ' : 'FALLA  ') + c.name + (c.ok ? '' : '  -> ' + (c.extra || '')));
  if (c.ok) ok++;
}
console.log('\n' + ok + '/' + checks.length + ' comprobaciones OK');
process.exit(ok === checks.length ? 0 : 1);
