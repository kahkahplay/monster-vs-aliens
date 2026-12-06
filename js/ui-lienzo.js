/* Monster vs Aliens · LIENZO de interfaz: pinta en HTML los layouts JSON de Camachin (08_interfaz) sobre un escenario de 1920×1080
   que se escala para caber en la pantalla. Cambiar el diseño = sustituir piezas en img/ui o un layout (scripts/arte-importar.py → js/ui-datos.js).
   Convenciones de los layouts: x,y = esquina superior izquierda en px de 1920×1080; tipos rect · pieza (ui_*, 9-slice opcional) · imagen · texto.
   API: const L = MVALienzo.crear('menu', { fondo }) → L.nodo (div) · L.el(id) · L.texto(id, t) · L.img(id, recurso) · L.pieza(id, nombre)
        L.ancho(id, w) · L.ocultar(prefijo, si) · L.quitar(prefijo) · L.clonar(origen, nuevo, dx, dy) · L.clic(prefijo, fn, idDom) · L.desactivar(prefijo, si)
        L.anadir(def) (elemento nuevo con el mismo formato que el layout) · L.caja(prefijo) → {x,y,w,h} */
(function (g) {
  'use strict';
  const UI = () => g.MVA_UI || { layouts: {}, nueve: {} };
  const ANCHO = 1920, ALTO = 1080;
  const con2x = () => (g.devicePixelRatio || 1) * Math.min(g.innerWidth / ANCHO, g.innerHeight / ALTO) > 0.75;

  // recurso del layout → ruta en www/img (sin extensión si tiene @2x)
  function ruta(recurso) {
    if (!recurso) return null;
    const r = String(recurso), base = r.split(' ')[0], nombre = base.split('/').pop().replace(/\.(png|jpg|svg)$/, '');
    if (/^(05_iconos|iconos)\//.test(base)) return { b: 'img/iconos/' + nombre, x2: true };
    if (/^(torre|cofres)\/iconos\//.test(base)) return { b: 'img/iconos/' + nombre, x2: true };   // 0.7: iconos de premios de la torre y de los cofres
    if (/^cofres\//.test(base)) return { b: 'img/cofres/' + nombre, x2: true };
    if (/^torre_/.test(nombre) && !/\//.test(base.replace(/^piezas\//, ''))) return { b: 'img/ui/' + nombre, x2: true };   // piezas de la pantalla de la torre
    if (/^piezas\//.test(base) || /^ui_/.test(nombre)) return { b: 'img/ui/' + nombre, x2: true };
    if (/^06_sobres\//.test(base)) return { b: 'img/sobres/' + nombre.replace(/_apertura$/, ''), x2: true };
    if (/^01_identidad\//.test(base)) return { b: 'img/identidad/' + nombre, x2: true };
    if (/^arte_personajes\//.test(base)) return { f: 'img/personajes/' + nombre + '.png' };
    if (/^fondos_interfaz\//.test(base)) return { f: 'img/fondos/' + nombre + '.jpg' };
    if (/^0[34]_(monster|aliens)\//.test(base)) { const m = /^(monster|alien)_([a-z]+)_/.exec(nombre); if (m) return { f: 'img/retratos/retrato_' + (m[1] === 'alien' ? 'alien_' : '') + m[2] + '.png' }; }
    if (/^07_pase_batalla\//.test(base) || /^pase_/.test(nombre)) return { b: 'img/pase/' + nombre, x2: true };
    if (/^mundo_[a-z_]+_(desbloqueado|bloqueado|proximamente)$/.test(nombre)) return { b: 'img/mapa/' + nombre, x2: true };   // mapa global (0.5)
    if (/^btn_/.test(nombre)) return { b: 'img/ui/' + nombre, x2: true };
    if (/^(hab_|mision_)/.test(nombre) || /^1\d_iconos/.test(base)) return { b: 'img/iconos/' + nombre, x2: true };
    if (/^sobre_pase_\d$/.test(nombre)) return { b: 'img/pase/' + nombre, x2: true };
    if (/^mapa_mundo1\//.test(base) || /^(mapa_|ovni_nivel_)/.test(nombre)) return /\.jpg$/.test(base) ? { f: 'img/mapa/' + nombre + '.jpg' } : { b: 'img/mapa/' + nombre, x2: true };
    return { f: base };
  }
  function ponerSrc(img, r) {
    if (!r) return; if (r.f) { img.src = r.f; img.removeAttribute('srcset'); return; }
    img.src = r.b + '.png'; if (r.x2) img.srcset = r.b + '.png 1x, ' + r.b + '@2x.png 2x';
  }
  const fuente = f => {
    const s = String(f || 'Fredoka'), peso = /700|Bold/i.test(s) && !/Semi/i.test(s) ? 700 : /600|SemiBold/i.test(s) ? 600 : /500|Medium/i.test(s) ? 500 : 400;
    return /Titan/i.test(s) ? { familia: "'Titan One', 'Fredoka', sans-serif", peso: 400 } : { familia: "'Fredoka', sans-serif", peso };
  };
  function contorno(c) {   // «#1A0A2A 3px» → sombras en 8 direcciones (funciona igual en Chrome y Safari)
    const m = /(#[0-9a-f]{3,8})\s+(\d+(?:\.\d+)?)px/i.exec(c || ''); if (!m) return '';
    const r = +m[2], s = []; for (let a = 0; a < 16; a++) { const t = a / 16 * Math.PI * 2; s.push((Math.cos(t) * r).toFixed(1) + 'px ' + (Math.sin(t) * r).toFixed(1) + 'px 0 ' + m[1]); }
    return s.join(',');
  }
  // 9-slice con border-image (márgenes de piezas_9slice.json, en px @1x)
  function nueveSlice(div, pieza) {
    const mg = UI().nueve[pieza]; const r = ruta(pieza), x2 = con2x() && r.x2, k = x2 ? 2 : 1;
    const src = (r.b || r.f) + (x2 ? '@2x.png' : r.b ? '.png' : '');
    div.style.borderStyle = 'solid'; div.style.borderImageSource = "url('" + src + "')"; div.style.borderImageRepeat = 'stretch';
    if (mg) { div.style.borderImageSlice = [mg.arriba, mg.der, mg.abajo, mg.izq].map(v => v * k).join(' ') + ' fill'; div.style.borderWidth = [mg.arriba, mg.der, mg.abajo, mg.izq].map(v => v + 'px').join(' '); }
    else { div.style.borderImageSlice = '0 fill'; div.style.borderWidth = '0'; }
  }

  function crearNodo(d) {
    let n;
    const st = { left: d.x + 'px', top: d.y + 'px' };
    if (d.tipo === 'texto') {
      n = document.createElement('div'); n.className = 'l-texto'; n.textContent = d.texto == null ? '' : d.texto;
      const f = fuente(d.fuente), al = String(d.alinear || 'centro');
      Object.assign(st, { fontFamily: f.familia, fontWeight: f.peso, fontSize: (d.tam || 24) + 'px', color: d.color || '#FFF6E5', textShadow: contorno(d.contorno), top: (d.y + (d.h || d.tam || 24) / 2) + 'px' });
      if (/izquierda/.test(al)) n.classList.add('al-izq'); else if (/derecha/.test(al)) { n.classList.add('al-der'); st.left = (d.x + (d.w || 0)) + 'px'; } else { n.classList.add('al-centro'); st.left = (d.x + (d.w || 0) / 2) + 'px'; }
      if (d.maxAncho) { st.maxWidth = d.maxAncho + 'px'; st.whiteSpace = 'normal'; }
    } else if (d.tipo === 'rect') {
      n = document.createElement('div'); n.className = 'l-rect';
      Object.assign(st, { width: d.w + 'px', height: d.h + 'px', background: d.color || '#000', opacity: d.opacidad != null ? d.opacidad : (d.id === 'velo' ? 0.55 : d.id.endsWith('_velo') ? 0.55 : 0.5), borderRadius: (d.radio || (d.id.endsWith('_fondo') ? 18 : 0)) + 'px' });
    } else if (d.tipo === 'pieza' && d['9slice']) {
      n = document.createElement('div'); n.className = 'l-pieza l-9'; nueveSlice(n, d.pieza); Object.assign(st, { width: d.w + 'px', height: d.h + 'px' });
    } else {
      n = document.createElement('img'); n.className = d.tipo === 'pieza' ? 'l-pieza' : 'l-img'; n.alt = ''; n.draggable = false;
      ponerSrc(n, ruta(d.tipo === 'pieza' ? d.pieza : d.recurso));
      if (/silueta/.test(d.recurso || '')) n.classList.add('silueta');
      if (/máscara circular|mascara circular/.test(d.recurso || '')) n.classList.add('avatar');
      Object.assign(st, { width: d.w + 'px', height: d.h + 'px' });
    }
    n.dataset.l = d.id; Object.assign(n.style, st);
    return n;
  }

  const lienzos = new Set();
  // 0.5.1 · zonas seguras (notch, bordes redondeados, barra de inicio del iPhone): env(safe-area-inset-*) del navegador o, en el APK,
  // las variables --kk-safe-* que pone MainActivity con los recortes de pantalla de Android. Devuelve px CSS.
  let sonda = null;
  function margenes() {
    if (typeof document === 'undefined' || !document.body) return { l: 0, r: 0, t: 0, b: 0 };
    if (!sonda) { sonda = document.createElement('div'); sonda.id = 'kk-sonda-safe'; sonda.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
      'padding-left:max(env(safe-area-inset-left, 0px), var(--kk-safe-left, 0px));padding-right:max(env(safe-area-inset-right, 0px), var(--kk-safe-right, 0px));' +
      'padding-top:max(env(safe-area-inset-top, 0px), var(--kk-safe-top, 0px));padding-bottom:max(env(safe-area-inset-bottom, 0px), var(--kk-safe-bottom, 0px));'; document.body.append(sonda); }
    const cs = getComputedStyle(sonda), n = v => parseFloat(v) || 0;
    return { l: n(cs.paddingLeft), r: n(cs.paddingRight), t: n(cs.paddingTop), b: n(cs.paddingBottom) };
  }
  // El lienzo de 1920×1080 se escala para caber en la zona segura y se centra; el fondo de la pantalla (l-fondo-ext) ocupa TODA la pantalla: sin bandas negras.
  function ajustar() {
    const m = margenes(), ml = Math.max(m.l, m.r), mt = Math.max(m.t, m.b), aw = Math.max(1, g.innerWidth - 2 * ml), ah = Math.max(1, g.innerHeight - 2 * mt);
    const k = Math.min(aw / ANCHO, ah / ALTO), x = (g.innerWidth - ANCHO * k) / 2, y = (g.innerHeight - ALTO * k) / 2;
    for (const L of lienzos) { if (!L.nodo.isConnected) { lienzos.delete(L); continue; } L.nodo.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + k + ')'; L.escala = k; L.origen = { x, y }; }
  }
  g.addEventListener('resize', ajustar);
  g.addEventListener('orientationchange', () => setTimeout(ajustar, 250));

  function crear(nombre, op = {}) {
    const lay = UI().layouts[nombre] || { elementos: [] };
    const nodo = document.createElement('div'); nodo.className = 'lienzo lienzo-' + nombre;
    if (op.fondo !== false) {
      const f = op.fondo || (lay.fondo && ruta(lay.fondo.split(' ')[0]));
      if (f && f.f && /\.jpg$/.test(f.f)) { const fd = document.createElement('div'); fd.className = 'l-fondo' + (/desenfocado/.test(lay.fondo || '') || op.desenfocar ? ' desenfocado' : ''); fd.style.backgroundImage = "url('" + f.f + "')"; nodo.append(fd); nodo._fondo = fd; }
    }
    const defs = []; const L = { nodo, defs, nombre, layout: lay, escala: 1 };
    const nodos = new Map();   // id → nodo
    const anadir = (d, antesDe) => { const n = crearNodo(d); defs.push(d); nodos.set(d.id, n); antesDe && antesDe.parentNode ? antesDe.parentNode.insertBefore(n, antesDe) : nodo.append(n); return n; };   // 0.5: el de referencia puede estar dentro de una rejilla desplazable
    const omitir = new Set(op.omitir || []);
    const vistos = new Set();
    for (const d0 of lay.elementos) {
      if ([...omitir].some(p => d0.id === p || d0.id.startsWith(p + '_'))) continue;
      const d = Object.assign({}, d0);
      // ids repetidos en un layout (p. ej. carta_x_tipo icono y texto): el texto pasa a <id>_linea
      if (vistos.has(d.id)) d.id = d.id + (d.tipo === 'texto' ? '_linea' : '_2');
      vistos.add(d.id); anadir(d);
    }
    const grupo = p => defs.filter(d => d.id === p || d.id.startsWith(p + '_')).map(d => nodos.get(d.id)).filter(Boolean);
    L.el = id => nodos.get(id) || null;
    L.def = id => defs.find(d => d.id === id) || null;
    L.grupo = grupo;
    L.texto = (id, t) => { const n = nodos.get(id); if (n) n.textContent = t == null ? '' : String(t); return L; };
    L.img = (id, recurso) => { const n = nodos.get(id); if (n && n.tagName === 'IMG') ponerSrc(n, typeof recurso === 'string' ? ruta(recurso) : recurso); return L; };
    L.pieza = (id, pieza) => { const n = nodos.get(id), d = L.def(id); if (!n || !d) return L; d.pieza = pieza;
      if (n.tagName === 'IMG') ponerSrc(n, ruta(pieza)); else nueveSlice(n, pieza); return L; };
    L.ancho = (id, w) => { const n = nodos.get(id); if (n) n.style.width = Math.max(0, w) + 'px'; return L; };
    L.alto = (id, h, desdeAbajo) => { const n = nodos.get(id), d = L.def(id); if (n && d) { n.style.height = Math.max(0, h) + 'px'; if (desdeAbajo) n.style.top = (d.y + d.h - h) + 'px'; } return L; };
    L.ocultar = (p, si = true) => { for (const n of grupo(p)) n.hidden = !!si; return L; };
    L.quitar = p => { for (const d of defs.filter(d => d.id === p || d.id.startsWith(p + '_'))) { const n = nodos.get(d.id); if (n) n.remove(); nodos.delete(d.id); defs.splice(defs.indexOf(d), 1); } return L; };
    L.caja = p => { const ds = defs.filter(d => (d.id === p || d.id.startsWith(p + '_')) && d.w); if (!ds.length) return null;
      const x = Math.min(...ds.map(d => d.x)), y = Math.min(...ds.map(d => d.y)); return { x, y, w: Math.max(...ds.map(d => d.x + d.w)) - x, h: Math.max(...ds.map(d => d.y + (d.h || 0))) - y }; };
    // Duplica un grupo (p. ej. una carta de ejemplo) con otro prefijo y desplazado; se inserta justo después del grupo original
    L.clonar = (origen, nuevo, dx = 0, dy = 0) => {
      const ds = defs.filter(d => d.id === origen || d.id.startsWith(origen + '_')); if (!ds.length) return L;
      const ultimo = grupo(origen).pop(); let ref = ultimo ? ultimo.nextSibling : null;
      for (const d of ds) { const c = Object.assign({}, d, { id: nuevo + d.id.slice(origen.length), x: d.x + dx, y: d.y + dy }); anadir(c, ref); }
      return L;
    };
    L.anadir = (d, antesDeId) => anadir(Object.assign({ x: 0, y: 0 }, d), antesDeId ? nodos.get(antesDeId) : null);
    // Botón: el elemento base recibe el toque (sus hijos _icono, _texto… lo dejan pasar); pieza _normal → _pulsado al pulsar
    L.clic = (p, fn, idDom) => {
      const base = nodos.get(p); if (!base) return L;
      for (const n of grupo(p)) if (n !== base && !n.classList.contains('l-boton')) n.classList.add('l-pasa');   // los botones de dentro (p. ej. «Mejorar» en una carta) siguen siendo tocables
      base.classList.add('l-boton'); if (idDom) base.id = idDom; base.setAttribute('role', 'button');
      const d = L.def(p);
      base.onpointerdown = () => { if (base.getAttribute('aria-disabled') === 'true') return; if (d && /_normal$/.test(d.pieza || '')) { L.pieza(p, d.pieza.replace(/_normal$/, '_pulsado')); d._pulsado = true; } base.classList.add('pulsado'); };
      const soltar = () => { if (d && d._pulsado) { L.pieza(p, d.pieza.replace(/_pulsado$/, '_normal')); d._pulsado = false; } base.classList.remove('pulsado'); };
      base.onpointerup = soltar; base.onpointerleave = soltar; base.onpointercancel = soltar;
      base.onclick = ev => { if (base.getAttribute('aria-disabled') === 'true') return; fn(ev); };
      return L;
    };
    L.desactivar = (p, si = true) => {
      const base = nodos.get(p), d = L.def(p); if (!base) return L;
      base.setAttribute('aria-disabled', si ? 'true' : 'false'); base.classList.toggle('l-desactivado', !!si);
      if (d && d.pieza) { const b = d.pieza.replace(/_(normal|pulsado|deshabilitado)$/, ''); if (b !== d.pieza) L.pieza(p, b + (si ? '_deshabilitado' : '_normal')); }
      return L;
    };
    // De coordenadas del lienzo a la pantalla (para las pruebas y para animaciones que salen del lienzo)
    L.aPantalla = (x, y) => ({ x: L.origen.x + x * L.escala, y: L.origen.y + y * L.escala });
    lienzos.add(L); L.origen = { x: 0, y: 0 };
    // 0.5.1: al montar, el fondo pasa a una capa fija que cubre toda la pantalla (detrás del lienzo), en lugar de quedarse en la caja de 16:9
    L.montar = cont => {
      if (nodo._fondo && !L.fondoExt) { const ext = document.createElement('div'); ext.className = nodo._fondo.className.replace('l-fondo', 'l-fondo-ext'); ext.style.backgroundImage = nodo._fondo.style.backgroundImage;
        cont.append(ext); L.fondoExt = ext; nodo._fondo.classList.add('l-fondo-oculto'); }
      cont.append(nodo); ajustar(); return L; };
    return L;
  }
  g.MVALienzo = { crear, ruta, ajustar, margenes, nodo: crearNodo, ponerSrc, nueveSlice, ANCHO, ALTO };
})(window);
