/* kk-comun · kk-copia · copia de seguridad local en un archivo JSON con extensión propia de cada app.
   Origen: Véncelo 1.1 (www/js/copia.js), generalizado: almacenes, metas, formato, extensión y validaciones por opciones.
   Uso: const C = KKCopia.crear({ db, app: 'MiApp', formato: 'miapp', version: 1, extension: 'miapp',
          almacenes: ['cosas'], metas: ['ajustes'], validar: { cosas: x => typeof x.nombre === 'string' } });
   Exportar: C.crearCopia() → objeto; C.aBytes(copia); C.nombreArchivo().  Importar: C.leer(texto) → copia validada; C.importar(copia, 'fusionar'|'sustituir'). */
(function (g) {
  'use strict';
  function crear(o) {
    if (!o || !o.db || !o.formato || !o.app) throw new Error('kk-copia: faltan opciones (db, formato, app)');
    const DB = o.db, FORMATO = o.formato, VERSION = o.version || 1, EXT = o.extension || o.formato;
    const ALM = o.almacenes || [], METAS = o.metas || [], VAL = o.validar || {};
    async function crearCopia() {
      const c = { formato: FORMATO, version: VERSION, app: o.app, creada: new Date().toISOString(), datos: {}, meta: {} };
      for (const s of ALM) c.datos[s] = await DB.todos(s);
      for (const k of METAS) { const v = await DB.getMeta(k); if (v !== undefined) c.meta[k] = v; }
      return c;
    }
    const aBytes = c => new TextEncoder().encode(JSON.stringify(c, null, 1));
    const dos = n => String(n).padStart(2, '0');
    const nombreArchivo = (d = new Date()) => o.formato + '-' + d.getFullYear() + '-' + dos(d.getMonth() + 1) + '-' + dos(d.getDate()) + '.' + EXT;
    function leer(texto) {
      let c; try { c = JSON.parse(texto); } catch (_) { throw new Error('El archivo no es una copia de ' + o.app + ' (no es JSON válido).'); }
      if (!c || c.formato !== FORMATO) throw new Error('El archivo no es una copia de ' + o.app + '.');
      if (!Number.isInteger(c.version) || c.version > VERSION) throw new Error('La copia es de una versión más nueva de ' + o.app + '. Actualiza la app primero.');
      if (!c.datos || typeof c.datos !== 'object') throw new Error('La copia está incompleta o dañada.');
      for (const s of ALM) {
        const l = c.datos[s] === undefined ? [] : c.datos[s];
        if (!Array.isArray(l)) throw new Error('La copia está incompleta o dañada.');
        const ok = x => x && typeof x.id === 'string' && x.id.length > 0 && (!VAL[s] || VAL[s](x));
        if (!l.every(ok)) throw new Error('La copia está dañada: hay datos no válidos (' + s + ').');
        c.datos[s] = l;
      }
      c.meta = c.meta && typeof c.meta === 'object' ? c.meta : {};
      return c;
    }
    const resumen = c => Object.fromEntries(ALM.map(s => [s, (c.datos[s] || []).length]));
    // 'sustituir': borra lo actual y pone la copia. 'fusionar': añade lo nuevo y, si un dato existe en los dos, gana el modificado más reciente.
    async function importar(c, modo) {
      const n = {};
      if (modo === 'sustituir') {
        for (const s of ALM) { await DB.ponerVarios(s, c.datos[s], true); n[s] = c.datos[s].length; }
        for (const k of METAS) if (c.meta[k] !== undefined) await DB.setMeta(k, c.meta[k]);
      } else if (modo === 'fusionar') {
        for (const s of ALM) {
          const act = Object.fromEntries((await DB.todos(s)).map(x => [x.id, x])); const poner = [];
          for (const x of c.datos[s]) if (!act[x.id] || (x.modificado || 0) > (act[x.id].modificado || 0)) poner.push(x);
          await DB.ponerVarios(s, poner, false); n[s] = poner.length;
        }
        for (const k of METAS) if (c.meta[k] !== undefined && (await DB.getMeta(k)) === undefined) await DB.setMeta(k, c.meta[k]);
      } else throw new Error('Modo de importación desconocido');
      return n;
    }
    return { formato: FORMATO, version: VERSION, extension: EXT, crearCopia, aBytes, nombreArchivo, leer, resumen, importar };
  }
  g.KKCopia = { crear };
})(window);
