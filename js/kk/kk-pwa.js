/* kk-comun · KKPwa: lado de la página de una PWA (versión web de una app Capacitor). Solo actúa fuera del APK.
   - Marca window.KK_PWA = true (la app puede ocultar el aviso «Actualizar» del APK) y clases kk-pwa / kk-standalone / kk-ios en <html>.
   - Pide almacenamiento persistente (que el navegador no borre la partida de IndexedDB).
   - Registra el service worker (sw.js, rutas relativas: sirve en cualquier subcarpeta, p. ej. GitHub Pages) y avisa
     «Hay una versión nueva» con botón Recargar cuando llega otra versión (mensaje SALTAR_ESPERA al SW en espera).
   Opciones por atributos del <script>: data-nombre="Mi app", data-sw="sw.js". Estado en window.__kkPwa.
   Origen: Civili'k 0.10 (pwa.js) generalizado en Monster vs Aliens 0.5.1. */
(function (g) {
  'use strict';
  const doc = g.document, yo = doc && doc.currentScript;
  const nombre = (yo && yo.dataset.nombre) || doc.title || 'la app', swUrl = (yo && yo.dataset.sw) || 'sw.js';
  const nativo = !!(g.Capacitor && g.Capacitor.isNativePlatform && g.Capacitor.isNativePlatform());
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = () => !!((g.matchMedia && (g.matchMedia('(display-mode: standalone)').matches || g.matchMedia('(display-mode: fullscreen)').matches)) || navigator.standalone === true);
  const estado = g.__kkPwa = { sw: 'no', aviso: false, nativo, ios, standalone: standalone() };
  g.KKPwa = { estado: () => Object.assign({}, estado, { standalone: standalone() }), ios, standalone };
  if (nativo) return;
  g.KK_PWA = true;
  const html = doc.documentElement; html.classList.add('kk-pwa'); if (ios) html.classList.add('kk-ios'); if (estado.standalone) html.classList.add('kk-standalone');
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().then(v => { estado.persistente = v; }).catch(() => { }); } catch (_) { }
  if (!('serviceWorker' in navigator) || !g.isSecureContext || !/^https?:$/.test(location.protocol)) { estado.sw = 'sin soporte'; return; }
  let recargando = false;
  function aviso(reg) {
    if (doc.getElementById('aviso-pwa')) return;
    const caja = doc.createElement('div'); caja.id = 'aviso-pwa'; caja.className = 'aviso-pwa'; caja.setAttribute('role', 'status');
    caja.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);top:calc(8px + env(safe-area-inset-top));z-index:9999;display:flex;gap:10px;align-items:center;padding:10px 14px;border-radius:14px;background:#2A1240;color:#FFF6E5;border:2px solid #FFD63F;font:600 15px system-ui,sans-serif;box-shadow:0 6px 20px #0008';
    const t = doc.createElement('span'); t.textContent = 'Hay una versión nueva de ' + nombre + '.';
    const b = doc.createElement('button'); b.id = 'btn-pwa-recargar'; b.className = 'btn principal'; b.textContent = 'Recargar';
    b.onclick = () => {
      b.disabled = true; b.textContent = 'Recargando…';
      const w = reg.waiting; if (w) w.postMessage({ tipo: 'SALTAR_ESPERA' }); else location.reload();
      setTimeout(() => { if (!recargando) location.reload(); }, 4000);
    };
    caja.append(t, b); doc.body.appendChild(caja); estado.aviso = true;
  }
  function vigilar(reg) {
    if (reg.waiting && navigator.serviceWorker.controller) aviso(reg);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing; if (!w) return;
      w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) aviso(reg); });
    });
  }
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (recargando || !estado.aviso) return; recargando = true; location.reload(); });
  navigator.serviceWorker.addEventListener('message', ev => { const d = ev.data || {}; if (d.tipo === 'PROGRESO') estado.progreso = d; });
  const registrar = () => navigator.serviceWorker.register(swUrl, { scope: './', updateViaCache: 'none' }).then(reg => {
    estado.sw = 'registrado'; vigilar(reg);
    navigator.serviceWorker.ready.then(() => { estado.sw = 'activo'; });
    doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'visible') reg.update().catch(() => { }); });
    setInterval(() => reg.update().catch(() => { }), 3600e3);
    g.__kkPwaReg = reg;
  }).catch(e => { estado.sw = 'error: ' + ((e && e.message) || e); });
  if (doc.readyState === 'complete') registrar(); else g.addEventListener('load', registrar);
})(window);
