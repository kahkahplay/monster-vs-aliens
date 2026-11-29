/* kk-comun · MISIONES y LOGROS (sin DOM).
   Catálogo: [{ id, nombre?, meta, premio, evento?, tipo? }]. «meta» es el umbral; «evento» agrupa avances (p. ej. 'victoria').
   El objeto guardado es JSON plano: { progreso: { id: n }, conseguidos: [id], reclamados: [id] }.
   KKLogros.asegurar(guardado) · .estado(guardado, catalogo) · .sumar(guardado, catalogo, idOEvento, n)
     · .registrar(guardado, catalogo, evento, n) · .reclamar(guardado, id, catalogo) · .poner(guardado, catalogo, id, valor) */
(function (g) {
  'use strict';
  function asegurar(guardado) {
    const o = guardado || {};
    if (!o.progreso || typeof o.progreso !== 'object') o.progreso = {};
    if (!Array.isArray(o.conseguidos)) o.conseguidos = [];
    if (!Array.isArray(o.reclamados)) o.reclamados = [];
    return o;
  }
  function item(catalogo, id) { return (catalogo || []).find(x => x.id === id); }
  function deEvento(catalogo, evento) { return (catalogo || []).filter(x => x.evento === evento || x.id === evento); }
  function aplicar(o, catalogo, m, valor) {
    const meta = Math.max(1, +m.meta || 1);
    const prev = Math.max(0, +(o.progreso[m.id] || 0));
    const n = Math.max(prev, Math.min(meta, valor));
    o.progreso[m.id] = n;
    let nuevo = false;
    if (n >= meta && o.conseguidos.indexOf(m.id) < 0) { o.conseguidos.push(m.id); nuevo = true; }
    return { id: m.id, progreso: n, meta, nuevo };
  }
  function estado(guardado, catalogo) {
    const o = asegurar(guardado);
    const lista = (catalogo || []).map(m => {
      const meta = Math.max(1, +m.meta || 1);
      const progreso = Math.min(meta, Math.max(0, +(o.progreso[m.id] || 0)));
      const conseguido = o.conseguidos.indexOf(m.id) >= 0 || progreso >= meta;
      const reclamado = o.reclamados.indexOf(m.id) >= 0;
      return Object.assign({}, m, { progreso, meta, conseguido, reclamado, disponible: conseguido && !reclamado });
    });
    return { lista, pendientes: lista.filter(x => x.disponible).length, conseguidos: lista.filter(x => x.conseguido).length, total: lista.length };
  }
  function sumar(guardado, catalogo, idOEvento, n) {
    const o = asegurar(guardado), delta = n === undefined ? 1 : +n || 0;
    const dest = deEvento(catalogo, idOEvento);
    const cambios = [];
    for (const m of dest) {
      const prev = Math.max(0, +(o.progreso[m.id] || 0));
      cambios.push(aplicar(o, catalogo, m, prev + delta));
    }
    return { ok: dest.length > 0, nuevos: cambios.filter(x => x.nuevo).map(x => x.id), cambios };
  }
  const registrar = sumar;
  function poner(guardado, catalogo, id, valor) {
    const o = asegurar(guardado), m = item(catalogo, id);
    if (!m) return { ok: false, motivo: 'desconocido' };
    return Object.assign({ ok: true }, aplicar(o, catalogo, m, Math.max(0, +valor || 0)));
  }
  function reclamar(guardado, id, catalogo) {
    const o = asegurar(guardado), e = estado(o, catalogo), m = e.lista.find(x => x.id === id);
    if (!m) return { ok: false, motivo: 'desconocido' };
    if (!m.conseguido) return { ok: false, motivo: 'incompleto' };
    if (m.reclamado) return { ok: false, motivo: 'reclamado' };
    o.reclamados.push(id);
    return { ok: true, premio: m.premio, logro: m };
  }
  g.KKLogros = { asegurar, estado, sumar, registrar, poner, reclamar };
  if (typeof module !== 'undefined' && module.exports) module.exports = g.KKLogros;
})(typeof window !== 'undefined' ? window : globalThis);
