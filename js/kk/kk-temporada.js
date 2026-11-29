/* kk-comun · kk-temporada.js — temporadas por calendario (pase de batalla, eventos, rankings locales) (kk digital studio)
   Origen: Monster vs Aliens 0.1 (pase de batalla). Sin DOM: sirve en navegador y en Node. Hora local del dispositivo.
   KKTemporada.actual(duracion, fecha=ahora) → { id, numero, inicio: Date, fin: Date (exclusivo), diasRestantes, msRestantes }
     duracion: 'mensual' (id «2026-11») · 'trimestral' (id «2026-T4») · 'semanal' (id «2026-11-16», empieza en lunes) · o un número de días
     contados desde KKTemporada.ORIGEN (1 ene 2026) (id «D30-12»). numero: temporadas transcurridas desde ORIGEN (1, 2, 3…).
   KKTemporada.cambio(idGuardado, duracion, fecha) → true si la temporada guardada ya no es la actual. */
(function (g) {
  'use strict';
  const ORIGEN = new Date(2026, 0, 1);
  const DIA = 864e5;
  const dos = n => String(n).padStart(2, '0');
  function actual(duracion = 'mensual', fecha = new Date()) {
    const f = new Date(fecha), a = f.getFullYear(), m = f.getMonth();
    let inicio, fin, id;
    if (duracion === 'mensual') { inicio = new Date(a, m, 1); fin = new Date(a, m + 1, 1); id = a + '-' + dos(m + 1); }
    else if (duracion === 'trimestral') { const t = Math.floor(m / 3); inicio = new Date(a, t * 3, 1); fin = new Date(a, t * 3 + 3, 1); id = a + '-T' + (t + 1); }
    else if (duracion === 'semanal') { const d = new Date(a, m, f.getDate()); const dl = (d.getDay() + 6) % 7; inicio = new Date(a, m, f.getDate() - dl); fin = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + 7); id = inicio.getFullYear() + '-' + dos(inicio.getMonth() + 1) + '-' + dos(inicio.getDate()); }
    else if (Number.isFinite(+duracion) && +duracion >= 1) {
      const n = Math.floor(+duracion), dias = Math.floor((new Date(a, m, f.getDate()) - ORIGEN) / DIA + 0.5), k = Math.floor(dias / n);
      inicio = new Date(ORIGEN.getFullYear(), ORIGEN.getMonth(), ORIGEN.getDate() + k * n); fin = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + n); id = 'D' + n + '-' + (k + 1);
    } else throw new Error('kk-temporada: duración no válida (' + duracion + ')');
    const ms = Math.max(0, fin - f);
    let numero;
    if (duracion === 'mensual') numero = (a - ORIGEN.getFullYear()) * 12 + m + 1;
    else if (duracion === 'trimestral') numero = (a - ORIGEN.getFullYear()) * 4 + Math.floor(m / 3) + 1;
    else if (duracion === 'semanal') numero = Math.floor((inicio - ORIGEN) / (7 * DIA) + 0.5) + 1;
    else numero = +id.split('-')[1];
    return { id, numero, inicio, fin, msRestantes: ms, diasRestantes: Math.ceil(ms / DIA) };
  }
  const cambio = (idGuardado, duracion, fecha) => idGuardado !== actual(duracion, fecha).id;
  g.KKTemporada = { actual, cambio, ORIGEN };
  if (typeof module !== 'undefined' && module.exports) module.exports = g.KKTemporada;
})(typeof window !== 'undefined' ? window : globalThis);
