/* kk-comun · PASE DE TEMPORADA por niveles (sin DOM). Origen: Monster vs Aliens 0.5 (pase de batalla de 100 niveles, temporada mensual).
   Nivel a partir de la experiencia (PX) con curva lineal (xpBase + xpIncremento·(n−1) por nivel), premios por nivel generados con
   hitos (cada 5, 10, 25…) y reclamos que se reinician al cambiar de temporada (KKTemporada: 'mensual' reinicia el día 1, hora local).
   const P = KKPase.crear({ niveles: 100, xpBase: 100, xpIncremento: 0, duracion: 'mensual', premios: [...] | generar(nivel) })
     P.xpHasta(n) (PX totales para llegar al nivel n) · P.nivelDe(xp) · P.progreso(xp) → { nivel, xpEnNivel, xpNivel, max }
     P.asegurar(guardado, fecha) → { temporada, xp, reclamados: [nivel] } (reinicia si cambió la temporada)
     P.sumar(guardado, xp, fecha) → { antes, despues, subidos: [niveles nuevos] } · P.premio(nivel)
     P.estado(guardado, fecha) → { temporada, nivel, …, lista: [{ nivel, premio, alcanzado, reclamado, disponible }] }
     P.reclamar(guardado, nivel, fecha) → { ok, premio } o { ok:false, motivo: 'bloqueado'|'reclamado'|'no' }
   KKPase.generarPremios(niveles, { base: [premio…] (ciclo), hitos: { cada: premio } }) → lista (el hito mayor que divide al nivel gana). */
(function (g) {
  'use strict';
  const T = () => g.KKTemporada || (typeof require === 'function' ? require('./kk-temporada.js') : null);
  function generarPremios(niveles, reglas = {}) {
    const base = reglas.base && reglas.base.length ? reglas.base : [{}], hitos = Object.entries(reglas.hitos || {}).map(([k, v]) => [+k, v]).sort((a, b) => b[0] - a[0]), out = [];
    for (let n = 1; n <= niveles; n++) {
      const h = hitos.find(([k]) => n % k === 0);
      out.push(JSON.parse(JSON.stringify(h ? h[1] : base[(n - 1) % base.length])));
    }
    return out;
  }
  function crear(op = {}) {
    const N = Math.max(1, op.niveles | 0 || 100), xb = Math.max(1, +op.xpBase || 100), xi = Math.max(0, +op.xpIncremento || 0), dur = op.duracion || 'mensual';
    const lista = Array.isArray(op.premios) ? op.premios : generarPremios(N, op.reglas || {});
    const xpNivel = n => xb + xi * (n - 1);                        // PX para pasar del nivel n−1 al n
    const xpHasta = n => n <= 0 ? 0 : n * xb + xi * n * (n - 1) / 2;
    const xpMax = xpHasta(N);
    function nivelDe(xp) { let lo = 0, hi = N; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (xpHasta(m) <= xp) lo = m; else hi = m - 1; } return lo; }
    function progreso(xp) { const nivel = nivelDe(xp), max = nivel >= N; return { nivel, max, xpEnNivel: max ? xpNivel(N) : xp - xpHasta(nivel), xpNivel: xpNivel(Math.min(N, nivel + 1)), xp, xpMax }; }
    function asegurar(o, fecha = new Date()) {
      const t = T().actual(dur, fecha), x = o && typeof o === 'object' ? o : {};
      if (x.temporada !== t.id) { x.temporada = t.id; x.xp = 0; x.reclamados = []; }
      if (typeof x.xp !== 'number' || !isFinite(x.xp) || x.xp < 0) x.xp = 0;
      if (!Array.isArray(x.reclamados)) x.reclamados = [];
      return x;
    }
    function sumar(o, xp, fecha = new Date()) {
      const x = asegurar(o, fecha), antes = nivelDe(x.xp);
      x.xp = Math.min(xpMax, x.xp + Math.max(0, Math.round(+xp || 0)));
      const despues = nivelDe(x.xp), subidos = []; for (let n = antes + 1; n <= despues; n++) subidos.push(n);
      return { antes, despues, subidos };
    }
    const premio = n => lista[n - 1] || null;
    function estado(o, fecha = new Date()) {
      const x = asegurar(o, fecha), pr = progreso(x.xp), t = T().actual(dur, fecha);
      return Object.assign({ temporada: t, niveles: N }, pr, {
        lista: lista.slice(0, N).map((p, i) => { const nivel = i + 1, alcanzado = pr.nivel >= nivel, reclamado = x.reclamados.includes(nivel); return { nivel, premio: p, alcanzado, reclamado, disponible: alcanzado && !reclamado }; }) });
    }
    function reclamar(o, nivel, fecha = new Date()) {
      const x = asegurar(o, fecha); if (!(nivel >= 1 && nivel <= N)) return { ok: false, motivo: 'no' };
      if (nivelDe(x.xp) < nivel) return { ok: false, motivo: 'bloqueado' };
      if (x.reclamados.includes(nivel)) return { ok: false, motivo: 'reclamado' };
      x.reclamados.push(nivel); return { ok: true, premio: premio(nivel) };
    }
    return { niveles: N, duracion: dur, xpNivel, xpHasta, xpMax, nivelDe, progreso, asegurar, sumar, premio, estado, reclamar, premios: lista };
  }
  g.KKPase = { crear, generarPremios };
  if (typeof module !== 'undefined' && module.exports) module.exports = g.KKPase;
})(typeof window !== 'undefined' ? window : globalThis);
