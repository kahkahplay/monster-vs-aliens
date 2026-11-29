/* kk-comun · PAUSA DEL AUDIO (y del juego) cuando la app pasa a segundo plano. Origen: Monster vs Aliens 0.5.
   Escucha visibilitychange, pagehide/pageshow, freeze/resume y, en el APK, los eventos pause/resume y appStateChange de @capacitor/app
   (si el plugin está). Llama a alPausar() una sola vez al irse y a alVolver() una sola vez al volver (sin duplicados aunque lleguen varios avisos).
   const v = KKAudioFondo.vigilar({ alPausar, alVolver, doc?, win?, app? }) → { enFondo(), parar(), forzar(enFondo) }   (forzar: para pruebas) */
(function (g) {
  'use strict';
  function vigilar(op = {}) {
    const doc = op.doc || g.document, win = op.win || g, oyentes = [];
    let fondo = false;
    const cambiar = si => { si = !!si; if (si === fondo) return; fondo = si; try { (si ? op.alPausar : op.alVolver) && (si ? op.alPausar : op.alVolver)(); } catch (_) { } };
    const on = (obj, ev, fn) => { if (obj && obj.addEventListener) { obj.addEventListener(ev, fn); oyentes.push(() => obj.removeEventListener(ev, fn)); } };
    on(doc, 'visibilitychange', () => cambiar(doc.visibilityState === 'hidden' || doc.hidden));
    on(win, 'pagehide', () => cambiar(true)); on(win, 'pageshow', () => cambiar(false));
    on(doc, 'freeze', () => cambiar(true)); on(doc, 'resume', () => { if (!(doc.hidden)) cambiar(false); });
    // Capacitor: @capacitor/app (pause/resume y appStateChange). Sin el plugin no pasa nada.
    const App = op.app || (g.Capacitor && g.Capacitor.Plugins && g.Capacitor.Plugins.App);
    if (App && App.addListener) {
      try {
        const h = [App.addListener('pause', () => cambiar(true)), App.addListener('resume', () => cambiar(false)), App.addListener('appStateChange', s => cambiar(!(s && s.isActive)))];
        oyentes.push(() => h.forEach(p => Promise.resolve(p).then(x => x && x.remove && x.remove()).catch(() => { })));
      } catch (_) { }
    }
    return { enFondo: () => fondo, forzar: cambiar, parar() { oyentes.splice(0).forEach(f => f()); } };
  }
  g.KKAudioFondo = { vigilar };
  if (typeof module !== 'undefined' && module.exports) module.exports = g.KKAudioFondo;
})(typeof window !== 'undefined' ? window : globalThis);
