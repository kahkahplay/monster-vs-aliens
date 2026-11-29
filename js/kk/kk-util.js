/* kk-comun · kk-util · utilidades genéricas: ids, fechas en español, base64, nombres de archivo y compartir (Android/navegador).
   Origen: Véncelo 1.1 (www/js/util.js), sin las partes propias de notas. Requiere kk-nativo.js. */
(function (g) {
  'use strict';
  const N = () => g.KKNativo;
  const id = () => (crypto.randomUUID ? crypto.randomUUID() : 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2));
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const dos = n => String(n).padStart(2, '0');
  // Fechas de calendario como texto 'AAAA-MM-DD' (sin husos horarios)
  const aTexto = d => d.getFullYear() + '-' + dos(d.getMonth() + 1) + '-' + dos(d.getDate());
  const deTexto = t => { const [a, m, d] = t.split('-').map(Number); return new Date(a, m - 1, d); };
  const esFechaTexto = t => typeof t === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t) && aTexto(deTexto(t)) === t;
  const sumarDias = (t, n) => { const d = deTexto(t); d.setDate(d.getDate() + n); return aTexto(d); };
  const difDias = (a, b) => Math.round((deTexto(b) - deTexto(a)) / 864e5);
  const fechaLarga = t => { const d = deTexto(t); return DIAS[d.getDay()] + ', ' + d.getDate() + ' de ' + MESES[d.getMonth()] + ' de ' + d.getFullYear(); };
  const fechaMedia = t => { const d = deTexto(t); return d.getDate() + ' ' + MESES_CORTOS[d.getMonth()] + ' ' + d.getFullYear(); };
  function rango(ini, fin) {
    if (!esFechaTexto(ini) || !esFechaTexto(fin)) return 'Fechas pendientes';
    const a = deTexto(ini), b = deTexto(fin);
    if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()) return a.getDate() + '–' + b.getDate() + ' ' + MESES_CORTOS[b.getMonth()] + ' ' + b.getFullYear();
    return a.getDate() + ' ' + MESES_CORTOS[a.getMonth()] + ' – ' + b.getDate() + ' ' + MESES_CORTOS[b.getMonth()] + ' ' + b.getFullYear();
  }
  function abToB64(buf) {
    const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf); let s = '';
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function b64ToAb(b64) { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  function nombreSeguro(t, porDefecto = 'archivo') {
    const base = (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ñ/gi, 'n')
      .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 40);
    return base || porDefecto;
  }
  const normalizar = t => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

  g.__kkCompartido = g.__kkCompartido || [];   // registro para las pruebas automáticas en el navegador
  async function compartirTexto(titulo, texto) {
    g.__kkCompartido.push({ tipo: 'texto', titulo, texto });
    const S = N().plugin('Share');
    if (N().esNativo() && S) {
      try { await S.share({ title: titulo, text: texto, dialogTitle: 'Compartir' }); }
      catch (e) { if (!/cancel/i.test(e && e.message || '')) throw e; return 'CANCELADO'; }
      return 'COMPARTIDO';
    }
    try { await navigator.clipboard.writeText(texto); } catch (_) { }
    return 'COPIADO';
  }
  // Guarda un archivo (Uint8Array) en la caché de la app y abre el menú de compartir; en el navegador lo descarga.
  async function compartirArchivo(nombre, bytes, mime, dialogo) {
    g.__kkCompartido.push({ tipo: 'archivo', nombre, mime, bytes: bytes.length });
    const F = N().plugin('Filesystem'), S = N().plugin('Share');
    if (N().esNativo() && F && S) {
      const { uri } = await F.writeFile({ path: nombre, data: abToB64(bytes), directory: 'CACHE' });
      try { await S.share({ title: nombre, files: [uri], dialogTitle: dialogo || 'Compartir' }); }
      catch (e) { if (!/cancel/i.test(e && e.message || '')) throw e; return 'CANCELADO'; }
      return 'COMPARTIDO';
    }
    const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
    const a = document.createElement('a'); a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    return 'DESCARGADO';
  }
  const leerArchivoTexto = archivo => new Promise((ok, mal) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => mal(r.error); r.readAsText(archivo); });
  g.KKUtil = { id, dos, MESES, MESES_CORTOS, DIAS, aTexto, deTexto, esFechaTexto, sumarDias, difDias, hoyTexto: () => aTexto(new Date()), fechaLarga, fechaMedia, rango,
    abToB64, b64ToAb, nombreSeguro, normalizar, compartirTexto, compartirArchivo, leerArchivoTexto };
})(window);
