/* kk-comun · kk-imagen · elegir una imagen de la galería o hacer una foto, comprimirla y devolverla lista para guardar en local.
   Origen: Padelika 1.2 (cartel de los torneos propios). En Android usa el plugin gratuito @capacitor/camera (selector de fotos del
   sistema y app de cámara, sin pedir permisos: no se declara CAMERA en el manifiesto); en el navegador (pruebas) usa <input type=file>.
   Devuelve { datos: 'data:image/jpeg;base64,…', ancho, alto, bytes } o null si el usuario cancela. Nada sale del móvil.
   Necesita en res/xml/kk_file_paths.xml la ruta external-files-path «Pictures/» (foto temporal de la cámara). */
(function (g) {
  'use strict';
  const CANCELADO = /cancel/i;
  const bytesDe = dataUrl => Math.floor((dataUrl.length - dataUrl.indexOf(',') - 1) * 3 / 4);
  function cargar(fuente) {
    return new Promise((ok, mal) => {
      const img = new Image(); let url = null;
      img.onload = () => { if (url) URL.revokeObjectURL(url); ok(img); };
      img.onerror = () => { if (url) URL.revokeObjectURL(url); mal(new Error('No se pudo leer la imagen')); };
      if (typeof fuente === 'string') img.src = fuente; else { url = URL.createObjectURL(fuente); img.src = url; }
    });
  }
  function crear(opc = {}) {
    const maxLado = opc.maxLado || 1280, calidad = opc.calidad || 0.82, maxBytes = opc.maxBytes || 350 * 1024, minCalidad = 0.5;
    // Reduce a maxLado (lado mayor), fondo blanco (para PNG con transparencia) y JPEG; baja calidad y tamaño hasta caber en maxBytes
    async function comprimir(fuente) {
      const img = await cargar(fuente);
      const w0 = img.naturalWidth || img.width, h0 = img.naturalHeight || img.height;
      if (!w0 || !h0) throw new Error('La imagen está vacía');
      let esc = Math.min(1, maxLado / Math.max(w0, h0)), q = calidad, datos, w, h;
      for (let i = 0; i < 12; i++) {
        w = Math.max(1, Math.round(w0 * esc)); h = Math.max(1, Math.round(h0 * esc));
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0, w, h);
        datos = c.toDataURL('image/jpeg', q);
        if (bytesDe(datos) <= maxBytes) break;
        if (q > minCalidad + 0.01) q = Math.max(minCalidad, q - 0.12); else esc *= 0.8;
      }
      return { datos, ancho: w, alto: h, bytes: bytesDe(datos) };
    }
    function elegirArchivo(origen) {
      return new Promise(ok => {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.hidden = true;
        if (origen === 'camara') inp.setAttribute('capture', 'environment');
        inp.className = 'kk-imagen-entrada'; inp.dataset.origen = origen;
        let hecho = false; const fin = v => { if (hecho) return; hecho = true; inp.remove(); ok(v); };
        inp.addEventListener('change', () => fin(inp.files && inp.files[0] || null));
        inp.addEventListener('cancel', () => fin(null));
        document.body.append(inp); inp.click();
      });
    }
    // origen: 'galeria' | 'camara'
    async function elegir(origen) {
      const K = g.KKNativo, cam = K && K.esNativo() ? K.plugin('Camera') : null;
      let fuente;
      if (cam) {
        try {
          const r = await cam.getPhoto({ source: origen === 'camara' ? 'CAMERA' : 'PHOTOS', resultType: 'dataUrl', quality: 90, width: maxLado, height: maxLado,
            correctOrientation: true, saveToGallery: false, allowEditing: false, webUseInput: true });
          fuente = r && r.dataUrl;
        } catch (e) { if (CANCELADO.test(e && e.message || '')) return null; throw e; }
      } else fuente = await elegirArchivo(origen);
      if (!fuente) return null;
      return comprimir(fuente);
    }
    return { elegir, comprimir, maxLado, maxBytes };
  }
  g.KKImagen = { crear, bytesDe };
})(window);
