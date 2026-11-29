/* kk-comun · kk-partida-archivo · guardar una partida (u otro objeto) en un ARCHIVO .json y volver a cargarla, para pasarla entre el APK y la web (PWA).
   Origen: Civili'k 0.10 («Guardar partida» en el menú y «Cargar partida» en el inicio); 0.10.1: en Android guarda en Descargas. Requiere kk-nativo.js.
   Uso:
     const PA = KKPartidaArchivo.crear({ app: 'civilik', nombreApp: "Civili'k", formato: 1, prefijo: 'civilik-partida',
                                          validar: datos => null | 'motivo', version: () => '0.10.1' });
     await PA.exportar(partida, { modo })  → { estado: 'GUARDADO' | 'DESCARGADO' | 'COMPARTIDO' | 'CANCELADO', nombre, carpeta }
     const f = await PA.elegir()  → File (o { name, size, text() } en Android) | null
     const r = await PA.leer(f | texto) → { ok: true, datos, info: { app, formato, fecha, versionApp } } | { ok: false, motivo }
   Archivo: { kk: 'partida-archivo', app, formato, versionApp, fecha (ISO), crc32 (de JSON.stringify(datos)), datos }.
   Android (Capacitor), sin permisos:
     modo 'auto' / 'descargas' → plugin KKNativo.guardarDescargas (carpeta pública Descargas con MediaStore, Android 10+);
                                  si no se puede (Android 9 o menos, error) → «Guardar como» del sistema (SAF).
     modo 'carpeta'            → KKNativo.guardarComo (SAF, ACTION_CREATE_DOCUMENT: el usuario elige carpeta y nombre).
     modo 'compartir'          → @capacitor/filesystem (CACHE) + @capacitor/share (menú de compartir: WhatsApp, Drive…).
     elegir()                  → KKNativo.abrirArchivo (SAF, ACTION_OPEN_DOCUMENT, cualquier tipo); si falta el plugin, <input type=file>.
   Web: iPhone/iPad → Web Share con archivo si se puede (si no, descarga); Android/PC → descarga del blob. Modos 'auto' | 'compartir' | 'descargar'. */
(function (g) {
  'use strict';
  const N = () => g.KKNativo;
  const nativo = () => !!(N() && N().esNativo && N().esNativo());
  const TABLA = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(texto) {
    const b = new TextEncoder().encode(texto); let c = 0xFFFFFFFF;
    for (let i = 0; i < b.length; i++) c = TABLA[(c ^ b[i]) & 0xFF] ^ (c >>> 8);
    return ((c ^ 0xFFFFFFFF) >>> 0).toString(16).padStart(8, '0');
  }
  const dos = n => String(n).padStart(2, '0');
  const sello = d => d.getFullYear() + dos(d.getMonth() + 1) + dos(d.getDate()) + '-' + dos(d.getHours()) + dos(d.getMinutes());
  function b64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); }
  const esIOS = () => { const n = g.navigator || {}; return /iPhone|iPad|iPod/i.test(n.userAgent || '') || (n.platform === 'MacIntel' && n.maxTouchPoints > 1); };
  g.__kkPartidaArchivo = g.__kkPartidaArchivo || [];   // registro para las pruebas automáticas

  function crear(o) {
    if (!o || !o.app || !Number.isInteger(o.formato)) throw new Error('kk-partida-archivo: faltan opciones (app, formato)');
    const APP = o.app, NOMBRE = o.nombreApp || o.app, PREF = o.prefijo || (o.app + '-partida');
    const nombreArchivo = (d = new Date()) => PREF + '-' + sello(d) + '.json';
    function empaquetar(datos, d = new Date()) {
      const j = JSON.stringify(datos);
      const sobre = { kk: 'partida-archivo', app: APP, formato: o.formato, versionApp: typeof o.version === 'function' ? o.version() : (o.version || ''), fecha: d.toISOString(), crc32: crc32(j) };
      // los datos van al final y tal cual (el crc se calcula sobre su JSON)
      return { nombre: nombreArchivo(d), texto: JSON.stringify(sobre).slice(0, -1) + ',"datos":' + j + '}' };
    }
    const RES = (estado, nombre, carpeta) => ({ estado, nombre, carpeta: carpeta || '' });
    const cancelado = e => /cancel/i.test(((e && (e.code || '')) + ' ' + ((e && e.message) || '')));
    async function exportar(datos, op = {}) {
      const { nombre, texto } = empaquetar(datos), bytes = new TextEncoder().encode(texto), modo = op.modo || o.modo || 'auto';
      g.__kkPartidaArchivo.push({ nombre, bytes: bytes.length, texto, modo });
      if (nativo()) {
        const K = N().plugin('KKNativo');
        if (modo !== 'compartir' && K && K.guardarDescargas) {
          if (modo !== 'carpeta') {
            try { const r = await K.guardarDescargas({ nombre, texto, mime: 'application/json' }); return RES('GUARDADO', r.nombre || nombre, r.carpeta || 'Descargas'); }
            catch (e) { /* Android 9 o menos, o error: se ofrece «Guardar como» */ }
          }
          try { const r = await K.guardarComo({ nombre, texto, mime: 'application/json' }); return RES('GUARDADO', r.nombre || nombre, r.carpeta || 'la carpeta elegida'); }
          catch (e) { if (cancelado(e)) return RES('CANCELADO', nombre); throw e; }
        }
        const F = N().plugin('Filesystem'), S = N().plugin('Share');
        if (!F || !S) throw new Error('Faltan los plugins Filesystem y Share');
        const { uri } = await F.writeFile({ path: nombre, data: b64(bytes), directory: 'CACHE' });
        try { await S.share({ title: nombre, files: [uri], dialogTitle: op.dialogo || 'Compartir partida' }); }
        catch (e) { if (cancelado(e)) return RES('CANCELADO', nombre); throw e; }
        return RES('COMPARTIDO', nombre);
      }
      const nav = g.navigator || {};
      if (modo === 'compartir' || (modo === 'auto' && esIOS())) {
        try {
          const f = new File([bytes], nombre, { type: 'application/json' });
          if (nav.canShare && nav.share && nav.canShare({ files: [f] })) {
            try { await nav.share({ files: [f], title: NOMBRE + ' · ' + nombre }); return RES('COMPARTIDO', nombre); }
            catch (e) { if (e && e.name === 'AbortError') return RES('CANCELADO', nombre); /* si no deja compartir, se descarga */ }
          }
        } catch (_) { }
      }
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/json' }));
      const a = document.createElement('a'); a.href = url; a.download = nombre; a.rel = 'noopener'; a.style.display = 'none';
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
      return RES('DESCARGADO', nombre, 'Descargas');
    }
    // Abre el selector de archivos del sistema (Android: KKNativo.abrirArchivo, SAF; web: input file; iPhone: Archivos). null si se cancela.
    async function elegir() {
      const K = nativo() && N().plugin('KKNativo');
      if (K && K.abrirArchivo) {
        let r = null, fallo = false;
        try { r = await K.abrirArchivo(); } catch (e) { if (cancelado(e)) return null; fallo = true; }   // si el selector nativo falla, se usa el de la web
        if (!fallo) {
          if (!r || r.cancelado) return null;
          const t = String(r.texto || ''); return { name: r.nombre || 'archivo', size: r.tamano != null ? r.tamano : t.length, text: () => Promise.resolve(t) };
        }
      }
      return new Promise(ok => {
        const i = document.createElement('input'); i.type = 'file'; i.style.display = 'none';
        if (!nativo()) i.accept = '.json,application/json,text/plain';   // en Android cualquier archivo (lo que llega por WhatsApp/Drive puede venir sin tipo)
        let hecho = false; const fin = v => { if (hecho) return; hecho = true; i.remove(); ok(v); };
        i.addEventListener('change', () => fin(i.files && i.files[0] || null));
        i.addEventListener('cancel', () => fin(null));
        document.body.appendChild(i); i.click();
      });
    }
    const textoDe = x => typeof x === 'string' ? Promise.resolve(x) : (x && x.text ? x.text() : new Promise((ok, mal) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => mal(r.error); r.readAsText(x); }));
    async function leer(x) {
      const MAL = m => ({ ok: false, motivo: m });
      if (!x) return MAL('No se ha elegido ningún archivo.');
      if (x.size > (o.maxBytes || 50e6)) return MAL('El archivo es demasiado grande para ser una partida de ' + NOMBRE + '.');
      let t; try { t = await textoDe(x); } catch (_) { return MAL('No se ha podido leer el archivo.'); }
      let s; try { s = JSON.parse(String(t).replace(/^\uFEFF/, '')); } catch (_) { return MAL('El archivo no es una partida de ' + NOMBRE + ' (no es un JSON válido o está incompleto).'); }
      if (!s || typeof s !== 'object' || s.kk !== 'partida-archivo') return MAL('Este archivo no es una partida guardada de ' + NOMBRE + '.');
      if (s.app !== APP) return MAL('Este archivo es de otra app (' + String(s.app).slice(0, 30) + '), no de ' + NOMBRE + '.');
      if (!Number.isInteger(s.formato)) return MAL('El archivo está dañado (sin versión de formato).');
      if (s.formato > o.formato) return MAL('La partida se guardó con una versión más nueva de ' + NOMBRE + ' (' + (s.versionApp || '¿?') + '). Actualiza la app para cargarla.');
      if (!s.datos || typeof s.datos !== 'object') return MAL('El archivo está dañado: no trae la partida.');
      if (s.crc32 && crc32(JSON.stringify(s.datos)) !== s.crc32) return MAL('El archivo está dañado o se ha modificado (la comprobación no coincide).');
      const v = o.validar ? o.validar(s.datos, s) : null; if (v) return MAL(v);
      return { ok: true, datos: s.datos, info: { app: s.app, formato: s.formato, fecha: s.fecha, versionApp: s.versionApp } };
    }
    return { nombreArchivo, empaquetar, exportar, elegir, leer };
  }
  g.KKPartidaArchivo = { crear, crc32, esIOS };
})(typeof window !== 'undefined' ? window : globalThis);
