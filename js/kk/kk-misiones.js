/* kk-comun · MISIONES POR PERIODO (sin DOM): diarias, semanales, mensuales o cada N días, que se renuevan solas.
   Origen: Monster vs Aliens 0.5 (generaliza kk-diario: además de diarias, semanales que empiezan el lunes 00:00 local, etc.).
   Cada periodo elige (con semilla = clave del periodo, repetible) «cuantas» misiones de su catálogo; al cambiar de periodo se reinician
   progreso y reclamadas. Las misiones avanzan por «evento» (como kk-logros): registrar(evento, n) suma; si la misión tiene acumula:'max',
   guarda el máximo (p. ej. «llega a la oleada 10»).
   Catálogo: [{ id, nombre?, evento, objetivo, premio, acumula?: 'suma'|'max' }]. premio es opaco para el juego.
   Guardado (JSON plano): { clave, progreso: { id: n }, reclamadas: [id] }.
   KKMisiones.clave(periodo, fecha) · .fin(periodo, fecha) (Date en que cambia) · .elegir(catalogo, periodo, fecha, cuantas)
     · .asegurar(guardado, periodo, fecha) · .estado(guardado, catalogo, periodo, fecha, cuantas)
     · .registrar(guardado, catalogo, periodo, evento, n, fecha, cuantas) → ids completadas ahora
     · .reclamar(guardado, id, catalogo, periodo, fecha, cuantas)
   periodo: 'diaria' (AAAA-MM-DD) · 'semanal' (lunes; id del lunes) · 'mensual' (AAAA-MM) · número de días (usa KKTemporada). Hora local. */
(function (g) {
  'use strict';
  const dos = n => (n < 10 ? '0' : '') + n;
  const T = () => g.KKTemporada || (typeof require === 'function' ? require('./kk-temporada.js') : null);
  const semillaDe = t => (g.KKAzar && g.KKAzar.semillaDeTexto) ? g.KKAzar.semillaDeTexto(t) : [...String(t)].reduce((s, c) => (Math.imul(s, 33) + c.charCodeAt(0)) >>> 0, 5381);
  function clave(periodo = 'diaria', fecha = new Date()) {
    const f = new Date(fecha);
    if (periodo === 'diaria') return f.getFullYear() + '-' + dos(f.getMonth() + 1) + '-' + dos(f.getDate());
    return T().actual(periodo === 'semanal' ? 'semanal' : periodo === 'mensual' ? 'mensual' : periodo, f).id;
  }
  function fin(periodo = 'diaria', fecha = new Date()) {
    const f = new Date(fecha);
    if (periodo === 'diaria') return new Date(f.getFullYear(), f.getMonth(), f.getDate() + 1);
    return T().actual(periodo === 'semanal' ? 'semanal' : periodo === 'mensual' ? 'mensual' : periodo, f).fin;
  }
  // barajado propio (mulberry32) para no depender de KKAzar
  function barajar(lista, semilla) {
    let a = semilla >>> 0; const r = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const l = lista.slice(); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l;
  }
  function elegir(catalogo, periodo = 'diaria', fecha = new Date(), cuantas = 0) {
    const lista = (catalogo || []).slice(), n = cuantas > 0 ? Math.min(lista.length, cuantas | 0) : lista.length;
    if (n >= lista.length) return lista;
    const ids = new Set(barajar(lista, semillaDe('misiones:' + periodo + ':' + clave(periodo, fecha))).slice(0, n).map(m => m.id));
    return lista.filter(m => ids.has(m.id));   // mantiene el orden del catálogo
  }
  function asegurar(guardado, periodo = 'diaria', fecha = new Date()) {
    const o = guardado && typeof guardado === 'object' ? guardado : {}, k = clave(periodo, fecha);
    if (o.clave !== k) { o.clave = k; o.progreso = {}; o.reclamadas = []; }
    if (!o.progreso || typeof o.progreso !== 'object') o.progreso = {};
    if (!Array.isArray(o.reclamadas)) o.reclamadas = [];
    return o;
  }
  function estado(guardado, catalogo, periodo = 'diaria', fecha = new Date(), cuantas = 0) {
    const o = asegurar(guardado, periodo, fecha);
    const misiones = elegir(catalogo, periodo, fecha, cuantas).map(m => {
      const objetivo = Math.max(1, +m.objetivo || 1), progreso = Math.min(objetivo, Math.max(0, +(o.progreso[m.id] || 0)));
      const completada = progreso >= objetivo, reclamada = o.reclamadas.includes(m.id);
      return Object.assign({}, m, { objetivo, progreso, completada, reclamada, disponible: completada && !reclamada });
    });
    return { periodo, clave: o.clave, fin: fin(periodo, fecha), misiones, pendientes: misiones.filter(x => x.disponible).length, hechas: misiones.filter(x => x.completada).length };
  }
  function registrar(guardado, catalogo, periodo, evento, n = 1, fecha = new Date(), cuantas = 0) {
    const o = asegurar(guardado, periodo, fecha), nuevas = [];
    for (const m of elegir(catalogo, periodo, fecha, cuantas)) {
      if (m.evento !== evento) continue;
      const objetivo = Math.max(1, +m.objetivo || 1), antes = +(o.progreso[m.id] || 0), v = +n || 0;
      const ahora = Math.min(objetivo, m.acumula === 'max' ? Math.max(antes, v) : antes + v);
      o.progreso[m.id] = Math.max(0, ahora);
      if (antes < objetivo && ahora >= objetivo) nuevas.push(m.id);
    }
    return nuevas;
  }
  function reclamar(guardado, id, catalogo, periodo = 'diaria', fecha = new Date(), cuantas = 0) {
    const e = estado(guardado, catalogo, periodo, fecha, cuantas), m = e.misiones.find(x => x.id === id);
    if (!m) return { ok: false, motivo: 'no_toca' };
    if (!m.completada) return { ok: false, motivo: 'incompleta' };
    if (m.reclamada) return { ok: false, motivo: 'reclamada' };
    asegurar(guardado, periodo, fecha).reclamadas.push(id);
    return { ok: true, premio: m.premio, mision: m };
  }
  g.KKMisiones = { clave, fin, elegir, asegurar, estado, registrar, reclamar };
  if (typeof module !== 'undefined' && module.exports) module.exports = g.KKMisiones;
})(typeof window !== 'undefined' ? window : globalThis);
