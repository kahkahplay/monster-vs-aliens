/* kk-comun · KKCodigos: códigos de regalo que se canjean UNA vez por partida (sin servidor: el catálogo va en la app).
   Normaliza lo escrito (mayúsculas/minúsculas, espacios, guiones y acentos dan igual), comprueba que exista, que no esté caducado
   ni canjeado ya, y lo apunta en el guardado ({ codigo: fecha }). Dar el premio es cosa de la app. Sin DOM (navegador y Node).
   KKCodigos.crear(catalogo, { textos }) → { normalizar, buscar(texto), canjear(guardado, texto, { fecha, puede(def) }), canjeados(guardado) }
   catalogo: { freepass: { premio: {...}, texto?, desde?: 'AAAA-MM-DD', hasta?: 'AAAA-MM-DD' } }
   Origen: Monster vs Aliens 0.5.1 (botón «Código»). */
(function (g) {
  'use strict';
  const TEXTOS = { vacio: 'Escribe un código', noExiste: 'Ese código no existe', usado: 'Ya canjeaste este código', caducado: 'Ese código ya no es válido', pronto: 'Ese código aún no está activo' };
  function normalizar(t) { return String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[\s\-_.]+/g, '').replace(/[^a-z0-9ñ]/g, '').slice(0, 40); }
  const dia = f => { const d = f instanceof Date ? f : new Date(f == null ? Date.now() : f); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  function crear(catalogo, op = {}) {
    const T = Object.assign({}, TEXTOS, op.textos || {}), cat = {};
    for (const [k, v] of Object.entries(catalogo || {})) cat[normalizar(k)] = v;
    const buscar = texto => { const k = normalizar(texto); return k && cat[k] ? { codigo: k, def: cat[k] } : null; };
    function canjear(guardado, texto, o = {}) {
      const k = normalizar(texto); if (!k) return { ok: false, motivo: T.vacio, error: 'vacio' };
      const def = cat[k]; if (!def) return { ok: false, motivo: T.noExiste, error: 'no_existe' };
      if (!guardado || typeof guardado !== 'object') throw new Error('KKCodigos: falta el guardado');
      if (guardado[k]) return { ok: false, motivo: T.usado, error: 'usado', codigo: k };
      const hoy = dia(o.fecha);
      if (def.desde && hoy < def.desde) return { ok: false, motivo: T.pronto, error: 'pronto', codigo: k };
      if (def.hasta && hoy > def.hasta) return { ok: false, motivo: T.caducado, error: 'caducado', codigo: k };
      if (o.puede) { const m = o.puede(def, k); if (m) { guardado[k] = +(o.fecha instanceof Date ? o.fecha : new Date(o.fecha || Date.now())); return { ok: false, motivo: m, error: 'app', codigo: k }; } }
      guardado[k] = +(o.fecha instanceof Date ? o.fecha : new Date(o.fecha || Date.now()));
      return { ok: true, codigo: k, def, premio: def.premio, texto: def.texto };
    }
    return { normalizar, buscar, canjear, canjeados: gu => Object.keys(gu || {}) };
  }
  g.KKCodigos = { crear, normalizar };
  if (typeof module !== 'undefined' && module.exports) module.exports = g.KKCodigos;
})(typeof window !== 'undefined' ? window : globalThis);
