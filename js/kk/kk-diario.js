/* kk-comun · RETOS o misiones DIARIAS (sin DOM).
   Elige un conjunto de misiones a partir de un catálogo y de la fecha local (repetible: la elección sale de la fecha).
   El objeto guardado es JSON plano: { dia, progreso: { id: n }, reclamadas: [id] }.
   Catálogo: [{ id, nombre?, objetivo, premio, peso? }]. premio es opaco para el juego.
   KKDiario.clave(fecha) · .elegir(catalogo, fecha, cuantas) · .estado(guardado, catalogo, fecha, cuantas)
     · .sumar(guardado, id, n, catalogo, fecha, cuantas) · .reclamar(guardado, id, catalogo, fecha, cuantas)
     · .cambio(guardado, fecha) · .asegurar(guardado, catalogo, fecha, cuantas) */
(function (g) {
  'use strict';
  const dos = n => (n < 10 ? '0' : '') + n;
  const clave = (fecha = new Date()) => {
    const f = new Date(fecha);
    return f.getFullYear() + '-' + dos(f.getMonth() + 1) + '-' + dos(f.getDate());
  };
  const semillaDe = (texto) => (g.KKAzar && g.KKAzar.semillaDeTexto) ? g.KKAzar.semillaDeTexto(texto) : [...String(texto)].reduce((s, c) => (s * 33 + c.charCodeAt(0)) >>> 0, 0);
  function elegir(catalogo, fecha = new Date(), cuantas = 3) {
    const lista = (catalogo || []).slice();
    const azar = (g.KKAzar && g.KKAzar.crear) ? g.KKAzar.crear(semillaDe('diario:' + clave(fecha))) : null;
    const n = Math.max(0, Math.min(lista.length, cuantas | 0 || 3));
    const mezclada = azar ? azar.barajar(lista) : lista.sort((a, b) => (semillaDe(clave(fecha) + a.id) - semillaDe(clave(fecha) + b.id)));
    return mezclada.slice(0, n);
  }
  function asegurar(guardado, catalogo, fecha = new Date(), cuantas = 3) {
    const gdo = guardado || {}, dia = clave(fecha);
    if (gdo.dia !== dia) { gdo.dia = dia; gdo.progreso = {}; gdo.reclamadas = []; }
    if (!gdo.progreso) gdo.progreso = {};
    if (!Array.isArray(gdo.reclamadas)) gdo.reclamadas = [];
    return gdo;
  }
  function estado(guardado, catalogo, fecha = new Date(), cuantas = 3) {
    const gdo = asegurar(guardado, catalogo, fecha, cuantas);
    const misiones = elegir(catalogo, fecha, cuantas).map(m => {
      const progreso = Math.max(0, +(gdo.progreso[m.id] || 0));
      const objetivo = Math.max(1, +m.objetivo || 1);
      const completada = progreso >= objetivo;
      const reclamada = gdo.reclamadas.indexOf(m.id) >= 0;
      return Object.assign({}, m, { progreso: Math.min(progreso, objetivo), objetivo, completada, reclamada, disponible: completada && !reclamada });
    });
    return { dia: gdo.dia, misiones, pendientes: misiones.filter(x => x.disponible).length };
  }
  function sumar(guardado, id, n, catalogo, fecha = new Date(), cuantas = 3) {
    const gdo = asegurar(guardado, catalogo, fecha, cuantas);
    const mis = elegir(catalogo, fecha, cuantas).find(m => m.id === id);
    if (!mis) return { ok: false, motivo: 'no_hoy' };
    const objetivo = Math.max(1, +mis.objetivo || 1);
    gdo.progreso[id] = Math.min(objetivo, Math.max(0, +(gdo.progreso[id] || 0) + (n === undefined ? 1 : +n || 0)));
    return { ok: true, progreso: gdo.progreso[id], completada: gdo.progreso[id] >= objetivo };
  }
  function reclamar(guardado, id, catalogo, fecha = new Date(), cuantas = 3) {
    const e = estado(guardado, catalogo, fecha, cuantas), m = e.misiones.find(x => x.id === id);
    if (!m) return { ok: false, motivo: 'no_hoy' };
    if (!m.completada) return { ok: false, motivo: 'incompleta' };
    if (m.reclamada) return { ok: false, motivo: 'reclamada' };
    const gdo = asegurar(guardado, catalogo, fecha, cuantas);
    gdo.reclamadas.push(id);
    return { ok: true, premio: m.premio, mision: m };
  }
  const cambio = (guardado, fecha = new Date()) => !guardado || guardado.dia !== clave(fecha);
  g.KKDiario = { clave, elegir, asegurar, estado, sumar, reclamar, cambio };
  if (typeof module !== 'undefined' && module.exports) module.exports = g.KKDiario;
})(typeof window !== 'undefined' ? window : globalThis);
