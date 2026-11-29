/* kk-comun · kk-azar.js — azar con semilla (repetible) y sorteos ponderados (kk digital studio)
   Origen: Monster vs Aliens 0.1 (sobres y oleadas). Sin DOM: sirve en navegador y en Node.
   KKAzar.crear(semilla) → { semilla(), siguiente() [0,1), entero(min, max) (ambos incluidos), elegir(lista), ponderado({clave: peso} | [{peso, …}]),
                             barajar(lista) (copia), estado(), restaurar(estado) }
   Misma semilla ⇒ misma secuencia (mulberry32). Sin semilla usa Math.random para sembrar. */
(function (g) {
  'use strict';
  function semillaDeTexto(t) { let h = 2166136261 >>> 0; for (const c of String(t)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
  function crear(semilla) {
    let s = semilla === undefined || semilla === null ? (Math.random() * 4294967296) >>> 0 : (typeof semilla === 'number' ? semilla >>> 0 : semillaDeTexto(semilla));
    const inicial = s;
    function siguiente() { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
    const entero = (min, max) => { if (max < min) [min, max] = [max, min]; return min + Math.floor(siguiente() * (Math.floor(max) - Math.ceil(min) + 1)); };
    const elegir = lista => (lista && lista.length ? lista[Math.floor(siguiente() * lista.length)] : undefined);
    function ponderado(pesos) {
      const items = Array.isArray(pesos) ? pesos.map(x => [x, +x.peso || 0]) : Object.entries(pesos || {}).map(([k, v]) => [k, +v || 0]);
      const total = items.reduce((a, [, p]) => a + Math.max(0, p), 0);
      if (!(total > 0)) return undefined;
      let r = siguiente() * total;
      for (const [k, p] of items) { if (p <= 0) continue; if ((r -= p) < 0) return k; }
      return items.filter(([, p]) => p > 0).pop()[0];
    }
    function barajar(lista) { const a = [...(lista || [])]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(siguiente() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
    return { semilla: () => inicial, siguiente, entero, elegir, ponderado, barajar, estado: () => s, restaurar: e => { s = e >>> 0; } };
  }
  g.KKAzar = { crear, semillaDeTexto };
  if (typeof module !== 'undefined' && module.exports) module.exports = g.KKAzar;
})(typeof window !== 'undefined' ? window : globalThis);
