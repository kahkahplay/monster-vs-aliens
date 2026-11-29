/* Monster vs Aliens · DESPLAZAMIENTO con arrastre, inercia y centrado (sin DOM; lo usan la pista del pase y el mapa de niveles).
   Unidades: px y segundos. pos = desplazamiento actual (0 = principio). La app llama a paso(dt) en cada fotograma. */
(function (g) {
  'use strict';
  const DEF = { friccion: 4.5, velMin: 20, velMax: 4000, resistenciaBorde: 0.35, centradoT: 0.45, muestraT: 0.1 };
  const suave = t => 1 - Math.pow(1 - t, 3);   // ease-out cúbico

  function crear(op = {}) {
    const o = Object.assign({}, DEF, op);
    const D = { min: o.min || 0, max: Math.max(o.min || 0, o.max || 0), pos: o.pos || 0, vel: 0, arrastrando: false, muestras: [], anim: null, inicio: 0, x0: 0, movido: 0 };
    const limitar = p => Math.max(D.min, Math.min(D.max, p));
    D.limites = (min, max) => { D.min = min; D.max = Math.max(min, max); D.pos = limitar(D.pos); return D; };
    D.empezar = (x, t) => { D.arrastrando = true; D.anim = null; D.vel = 0; D.x0 = x; D.inicio = D.pos; D.movido = 0; D.muestras = [{ x, t }]; };
    D.mover = (x, t) => {
      if (!D.arrastrando) return D.pos;
      let p = D.inicio - (x - D.x0); D.movido = Math.max(D.movido, Math.abs(x - D.x0));
      if (p < D.min) p = D.min - (D.min - p) * o.resistenciaBorde;   // se puede estirar un poco más allá del borde
      if (p > D.max) p = D.max + (p - D.max) * o.resistenciaBorde;
      D.pos = p; D.muestras.push({ x, t }); while (D.muestras.length > 2 && t - D.muestras[0].t > o.muestraT) D.muestras.shift();
      return D.pos;
    };
    D.soltar = t => {
      if (!D.arrastrando) return 0; D.arrastrando = false;
      const a = D.muestras[0], b = D.muestras[D.muestras.length - 1], dt = (b.t - a.t);
      D.vel = dt > 0 && (t === undefined || t - b.t < o.muestraT) ? Math.max(-o.velMax, Math.min(o.velMax, -(b.x - a.x) / dt)) : 0;
      if (D.pos < D.min || D.pos > D.max) { D.vel = 0; D.irA(limitar(D.pos), 0.25); }
      return D.vel;
    };
    // Lleva pos a «destino» con una animación suave (centrado automático)
    D.irA = (destino, dur = o.centradoT) => { D.vel = 0; D.anim = { de: D.pos, a: limitar(destino), t: 0, dur: Math.max(0.001, dur) }; return D.anim.a; };
    D.centrar = (centroElemento, anchoVista, dur) => D.irA(centroElemento - anchoVista / 2, dur);
    D.paso = dt => {
      if (D.arrastrando) return D.pos;
      if (D.anim) { const A = D.anim; A.t += dt; const k = Math.min(1, A.t / A.dur); D.pos = A.de + (A.a - A.de) * suave(k); if (k >= 1) D.anim = null; return D.pos; }
      if (Math.abs(D.vel) > o.velMin) {
        D.pos += D.vel * dt; D.vel *= Math.exp(-o.friccion * dt);
        if (D.pos < D.min || D.pos > D.max) { D.pos = limitar(D.pos); D.vel = 0; }
      } else D.vel = 0;
      return D.pos;
    };
    D.quieto = () => !D.arrastrando && !D.anim && D.vel === 0;
    D.fueArrastre = (umbral = 8) => D.movido > umbral;   // para no tomar un arrastre por un toque
    return D;
  }
  g.MVADesplazamiento = { crear, DEF };
  if (typeof module !== 'undefined' && module.exports) module.exports = g.MVADesplazamiento;
})(typeof window !== 'undefined' ? window : globalThis);
