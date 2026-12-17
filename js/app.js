/* Monster vs Aliens · app (pantallas; la batalla la pinta escena.js con Phaser). kk digital studio.
   0.3: las pantallas se montan con los layouts de Camachin (08_interfaz → js/ui-datos.js) en un lienzo de 1920×1080 (ui-lienzo.js).
   Pantallas: splash · menú · mapa global (mundos) · mapa de un mundo · pre-batalla · batalla (pausa, victoria, derrota) · colección (+ detalle) · tienda (+ apertura, objetos) · pase · misiones · ajustes · información · acerca de.
   0.5: colección y pre-batalla con TODOS los Monster (rejilla desplazable); dificultad Normal/Difícil y habilidades globales (máx. 3) antes de cada batalla
   (también en el infinito, que ahora pasa por la pre-batalla y tiene «Terminar y cobrar» en la pausa); mapa global con 5 mundos jugables y 5 «próximamente»;
   misiones diarias/semanales/permanentes con pestañas; pase de 100 niveles con apertura de sobre animada; música y sonido en pausa en segundo plano. */
(function (g) {
  'use strict';
  const C = g.MVA_CONFIG, PR = g.MVAProgreso, LZ = g.MVALienzo, { DB, ACT } = g.MVAConfig;
  const $ = s => document.querySelector(s);
  let perfil = null, pantalla = 'inicio', historial = [], batalla = null, ctl = null, nivelActual = null, mazoTemp = null, dialogoAbierto = null, nivelElegido = null, mundoElegido = 1;
  let infoBatalla = {}, pestanaMisiones = 'diaria';
  let limpiezas = [];   // temporizadores / bucles de la pantalla actual
  const ESTADO = { pruebas: /[?&]pruebas=1/.test(location.search), conAviso: /[?&]aviso=1/.test(location.search) };
  { const m = /[?&]semilla=(\d+)/.exec(location.search); if (m) ESTADO.semilla = +m[1]; }

  // ---------- utilidades ----------
  function el(tag, props, ...hijos) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'text') e.textContent = v; else if (k === 'html') e.innerHTML = v; else if (k.startsWith('on')) e[k] = v; else e.setAttribute(k, v === true ? '' : v);
    }
    hijos.flat().forEach(h => h !== null && h !== undefined && h !== false && e.append(h.nodeType ? h : String(h)));
    return e;
  }
  const num = n => Math.round(n).toLocaleString('es-ES', { useGrouping: 'always' });
  const decimal = n => String(Math.round(n * 10) / 10).replace('.', ',');
  const img2 = (ruta, props = {}) => el('img', Object.assign({ src: ruta + '.png', srcset: ruta + '.png 1x, ' + ruta + '@2x.png 2x', alt: '' }, props));
  const icono = (n, cls = 'ico') => img2('img/iconos/' + n, { class: cls });
  const espera = ms => new Promise(r => setTimeout(r, ms));
  let toastT = 0;
  function toast(t, ms = 2600) { const d = $('#toast'); d.textContent = t; d.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { d.hidden = true; }, ms); }
  // Diálogo sencillo en HTML (avisos, guardar/cargar partida…)
  function dialogo({ titulo, texto, contenido, botones = [{ texto: 'Vale', valor: true, tipo: 'principal', id: 'dlg-ok' }], clase = '' }) {
    return new Promise(ok => {
      const capa = $('#dialogo-capa'); capa.innerHTML = ''; capa.className = '';
      const cerrar = v => { capa.hidden = true; capa.innerHTML = ''; dialogoAbierto = null; ok(v); };
      const caja = el('div', { class: 'dialogo ' + clase, role: 'dialog' }, el('h2', { text: titulo }), texto ? el('p', { text: texto }) : null, contenido || null,
        el('div', { class: 'dlg-botones' }, botones.map(b => el('button', { class: 'btn ' + (b.tipo || ''), id: b.id, text: b.texto, disabled: b.desactivado, onclick: () => cerrar(b.valor) }))));
      capa.append(caja); capa.hidden = false; dialogoAbierto = { cerrar: () => cerrar(null) };
    });
  }
  // Capa con un lienzo encima de todo (pausa, victoria, detalle, apertura de sobre, ajustes…). Devuelve { L, cerrar(v), promesa }
  function capaLienzo(L, { alAtras } = {}) {
    const capa = $('#dialogo-capa'); capa.innerHTML = ''; capa.className = 'con-lienzo'; L.montar(capa); capa.hidden = false;
    let fin; const promesa = new Promise(r => { fin = r; });
    const cerrar = v => { if (!capa.contains(L.nodo)) return; capa.hidden = true; capa.innerHTML = ''; capa.className = ''; dialogoAbierto = null; fin(v); };
    dialogoAbierto = { cerrar: () => (alAtras ? alAtras() : cerrar(null)) };
    return { L, cerrar, promesa };
  }
  async function guardar() { perfil.actualizado = Date.now(); await DB.setMeta('perfil', perfil); }
  const totalFragmentos = () => Object.values(perfil.coleccion).reduce((s, m) => s + m.fragmentos, 0);
  const iconoRecurso = r => r.dinero ? '05_iconos/icono_moneda.png' : r.fragmentos ? (r.monster ? 'arte_personajes/monster_' + r.monster + '.png' : '05_iconos/icono_fragmento.png') : r.sobre ? '06_sobres/sobre_' + r.sobre + '.png' : r.monster ? 'arte_personajes/monster_' + r.monster + '.png' : '05_iconos/icono_moneda.png';
  const nombreObjeto = id => ((C.HABILIDADES_GLOBALES || {})[id] || {}).nombre || id;
  const textoCorto = r => r.dinero ? '×' + num(r.dinero) : r.fragmentos ? '×' + r.fragmentos : r.sobre ? C.SOBRES[r.sobre].nombre : r.monster ? C.MONSTER[r.monster].nombre : '';
  const etiquetaRecompensa = r => r.nucleos && !r.dinero && !r.fragmentos && !r.sobre && !r.monster && !r.objeto ? r.nucleos + ' núcleos alien' : r.objeto ? nombreObjeto(r.objeto) + (r.xp ? ' + ' + r.xp + ' PX' : '') : !r.dinero && !r.fragmentos && !r.sobre && !r.monster && r.xp ? r.xp + ' PX del pase' : r.dinero ? num(r.dinero) + ' monedas' : r.fragmentos ? r.fragmentos + ' fragmentos' + (r.monster ? ' de ' + C.MONSTER[r.monster].nombre : '') : r.sobre ? 'Sobre ' + C.SOBRES[r.sobre].nombre : r.monster ? C.MONSTER[r.monster].nombre : '';
  function textoResultado(x) {
    if (!x) return '';
    if (x.tipo === 'dinero') return '+' + num(x.n) + ' monedas';
    if (x.tipo === 'fragmentos') return '+' + x.n + ' fragmentos de ' + C.MONSTER[x.id].nombre;
    if (x.tipo === 'monster') return x.nuevo ? '¡Nuevo Monster: ' + C.MONSTER[x.id].nombre + '!' : C.MONSTER[x.id].nombre + ' repetido → +' + x.fragmentos + ' fragmentos';
    if (x.tipo === 'sobre') return 'Sobre ' + C.SOBRES[x.sobre].nombre + ': ' + x.cartas.map(textoResultado).join(' · ');
    if (x.tipo === 'objeto') return '+' + x.n + ' ' + nombreObjeto(x.id);
    if (x.tipo === 'xp') return '+' + x.n + ' PX del pase';
    if (x.tipo === 'nucleos') return '+' + x.n + ' núcleos alien';
    if (x.tipo === 'premium') return '¡Pase de batalla premium desbloqueado!';
    return '';
  }
  // 0.5.1: los núcleos que vienen junto a otro premio (sobres, misiones semanales)
  const textoResultadoCompleto = x => !x ? '' : textoResultado(x) + (x.nucleos ? ' · +' + x.nucleos + ' núcleos' : '') + (x.nucleosExtra ? ' · +' + x.nucleosExtra + ' núcleos' : '');
  const tiempoTexto = ms => { const m = Math.ceil(ms / 60000), h = Math.floor(m / 60); return h ? h + ' h ' + String(m % 60).padStart(2, '0') + ' min' : m + ' min'; };
  // Contadores de la cabecera (monedas y fragmentos). La energía solo existe en batalla y no se compra nada con dinero real: fuera los «+».
  // 0.5.1: el hueco del contador de energía (que solo existe en batalla) muestra los Núcleos alien
  function contadores(L) {
    for (const c of ['moneda', 'fragmento', 'energia']) L.ocultar('contador_' + c + '_mas');
    L.texto('contador_moneda_valor', num(perfil.dinero)).texto('contador_fragmento_valor', num(totalFragmentos()));
    const a = L.el('contador_moneda_valor'), b = L.el('contador_fragmento_valor'); if (a) a.id = 'chip-dinero'; if (b) b.id = 'chip-fragmentos';
    if (L.el('contador_energia')) {
      L.ocultar('contador_energia', false); L.ocultar('contador_energia_mas'); L.img('contador_energia_icono', 'iconos/icono_nucleo.png').texto('contador_energia_valor', num(perfil.nucleos || 0));
      const c = L.el('contador_energia_valor'); if (c) c.id = 'chip-nucleos';
      const ic = L.el('contador_energia_icono'); if (ic) ic.title = 'Núcleos alien';
    }
  }
  function cabecera(L, titulo) { if (titulo) L.texto('titulo', titulo); L.clic('boton_atras', atras, 'btn-volver'); contadores(L); }

  // ---------- navegación ----------
  function ir(p, arg, sinHistorial) { if (!sinHistorial && pantalla !== p) historial.push(pantalla); pantalla = p; pintar(arg); }
  function atras() { const p = historial.pop() || 'inicio'; pantalla = p; pintar(); }
  function barra(titulo) {   // cabecera HTML para las pantallas de texto (información, acerca de)
    return el('header', { class: 'barra' }, el('button', { class: 'btn volver', id: 'btn-volver', text: '‹ Volver', onclick: atras }), el('h1', { text: titulo }), el('span'));
  }
  function pintar(arg) {
    for (const f of limpiezas) try { f(); } catch (_) { } limpiezas = [];
    const m = $('#pantalla'); m.innerHTML = ''; m.className = 'pantalla-' + pantalla;
    ({ splash, inicio, mundos, mapa, mazo, coleccion, sobres, objetos, nucleos, inventario, comparador, pase, ajustes, info, acerca, misiones, diario, logros, modos, torre, final })[pantalla](m, arg);
    if (g.MVASonido && perfil) { g.MVASonido.volumenes(perfil.ajustes.musica, perfil.ajustes.sonido); if (pantalla !== 'splash') g.MVASonido.tocarMusica('menu'); }
    m.classList.toggle('con-lienzo', !!m.querySelector(':scope > .lienzo'));
    m.scrollTop = 0;
  }

  // ---------- splash (layout_splash) ----------
  async function splash(m) {
    const L = LZ.crear('splash').montar(m), v = g.KK_VERSION || {};
    const consejos = ['Consejo: Chispín genera energía; ¡ponlo al fondo, lejos de los aliens!', 'Consejo: pon a Rocalo delante para frenar a los Blindados.', 'Consejo: el Agua apaga el Fuego; mira la tabla de tipos en Información.', 'Consejo: recoge los orbes de energía que caen del cielo.'];
    L.texto('consejo', consejos[Math.floor(Math.random() * consejos.length)]).texto('version', 'v' + (v.versionName || ''));
    const dr = L.def('barra_carga_relleno'), total = 888, carga = p => { L.ancho('barra_carga_relleno', Math.max(24, total * p)); L.texto('texto_carga', 'Cargando… ' + Math.round(p * 100) + ' %'); };
    carga(0);
    const fuentes = Promise.all([document.fonts.load("32px 'Titan One'"), document.fonts.load("20px 'Fredoka'")]).catch(() => { });
    const imgs = ['img/fondos/fondo_menu.jpg', 'img/fondos/mapa_mundo1.jpg', 'img/identidad/logo_monster_vs_aliens.png'];
    let hechos = 0; const una = () => carga(++hechos / (imgs.length + 1));
    await Promise.all([fuentes.then(una), ...imgs.map(src => new Promise(r => { const i = new Image(); i.onload = i.onerror = r; i.src = src; }).then(una))]);
    carga(1); await espera(ESTADO.pruebas ? 50 : 350);
    if (pantalla === 'splash') { pantalla = 'inicio'; pintar(); }
    void dr;
  }

  // ---------- menú (layout_menu) ----------
  function inicio(m) {
    historial = [];
    const L = LZ.crear('menu').montar(m), e = PR.estadoPase(perfil);
    contadores(L);
    const primero = PR.desbloqueados(perfil)[0] || 'chispin';
    L.img('avatar', 'arte_personajes/monster_' + primero + '.png (recorte de la cabeza, máscara circular)');
    L.texto('jugador_nombre', 'Jugador').texto('jugador_nivel', 'Pase ' + e.nivel + '/' + e.niveles);
    const xpW = L.def('jugador_xp_fondo').w - 8; L.ancho('jugador_xp_relleno', Math.max(14, xpW * (e.nivel >= e.niveles ? 1 : e.xpEnNivel / e.xpPorNivel)));
    const sig = C.NIVELES.find(n => !PR.nivelSuperado(perfil, n.id)) || C.NIVELES[C.NIVELES.length - 1];
    L.texto('jugar_subtitulo', 'Mundo ' + sig.mundo + ' · Nivel ' + sig.id);
    L.texto('boton_jugar_texto', 'JUGAR').texto('boton_coleccion_texto', 'Colección').texto('boton_tienda_texto', 'Tienda').texto('boton_pase_texto', 'Pase');
    L.clic('boton_jugar', () => ir('mundos'), 'btn-jugar').clic('boton_coleccion', () => ir('coleccion'), 'btn-coleccion').clic('boton_tienda', () => ir('sobres'), 'btn-tienda')
      .clic('boton_pase', () => ir('pase'), 'btn-pase').clic('boton_ajustes', () => ir('ajustes'), 'btn-ajustes');
    // Infinito · Retos · Misiones: si el layout de Camachin ya trae los botones (boton_infinito/_retos/_misiones) se usan; si no, se añaden a la izquierda
    const extra = [
      { id: 'btn-infinito', capa: 'boton_infinito', y: 400, txt: 'Infinito', irA: () => empezarInfinito() },
      { id: 'btn-codigo', capa: 'boton_retos', y: 530, txt: 'Código', irA: () => dialogoCodigo() },   // 0.5.1: «Retos» pasa a ser «Código» (los retos siguen en Misiones → Diarias)
      { id: 'btn-logros', capa: 'boton_misiones', y: 660, txt: 'Misiones', irA: () => { pestanaMisiones = ['diaria', 'semanal', 'permanente'].find(x => PR.estadoMisiones(perfil, x).pendientes) || 'diaria'; ir('misiones'); } },
      { id: 'btn-modos', capa: 'boton_modos', y: 790, txt: 'Modos', irA: () => ir('modos') }   // 0.7: «Modos de juego» (torre, infinito y los temporales)
    ];
    if (L.def('boton_misiones') && !L.def('boton_modos')) L.clonar('boton_misiones', 'boton_modos', 0, 170);   // 4.º botón redondo de la columna (y = 840, como en layout_torre_entrada)
    const iconoExtra = { 'btn-infinito': 'iconos/icono_modo_infinito.png', 'btn-codigo': 'iconos/icono_codigo.png', 'btn-logros': 'iconos/icono_misiones.png', 'btn-modos': 'iconos/icono_modos_juego.png' };
    const pendRetos = 0, pendMis = PR.misionesPendientes(perfil);
    extra.forEach(b => {
      let caja = L.def(b.capa);
      if (caja) { if (L.el(b.capa + '_texto')) L.texto(b.capa + '_texto', b.txt); L.clic(b.capa, b.irA, b.id);
        const ic = L.el(b.capa + '_icono'); if (ic && ic.parentNode) { ic.parentNode.appendChild(ic); ic.style.pointerEvents = 'none'; if (iconoExtra[b.id]) LZ.ponerSrc(ic, LZ.ruta(iconoExtra[b.id])); } }   // en el layout el icono va antes que el botón: se sube encima
      else {
        L.anadir({ id: b.id + '_fondo', tipo: 'pieza', pieza: 'ui_boton_secundario_normal', '9slice': true, x: 80, y: b.y, w: 420, h: 100 });
        L.anadir({ id: b.id + '_icono', tipo: 'imagen', recurso: iconoExtra[b.id], x: 100, y: b.y + 18, w: 64, h: 64 });
        L.anadir({ id: b.id + '_txt', tipo: 'texto', texto: b.txt, x: 170, y: b.y + 28, w: 310, h: 44, fuente: 'Titan One', tam: 32, color: '#FFF6E5', contorno: '#1A0A2A 3px', alinear: 'centro' });
        L.clic(b.id + '_fondo', b.irA, b.id); caja = { x: 80, y: b.y, w: 420, h: 100 };
      }
      const n = b.id === 'btn-logros' ? pendMis : 0; void pendRetos;
      if (n) { L.anadir({ id: b.id + '_aviso', tipo: 'pieza', pieza: 'ui_insignia_notificacion', x: caja.x + caja.w - 40, y: caja.y - 20, w: 44, h: 44 }); L.anadir({ id: b.id + '_aviso_n', tipo: 'texto', texto: String(n), x: caja.x + caja.w - 40, y: caja.y - 12, w: 44, h: 28, fuente: 'Titan One', tam: 20, color: '#FFF6E5', alinear: 'centro' }); }
    });
    const rec = perfil.infinito || {}; if (rec.oleadas) L.anadir({ id: 'record_inf', tipo: 'texto', texto: 'Récord: oleada ' + rec.oleadas + ' · ' + num(rec.puntos) + ' pts', x: L.def('boton_infinito') ? 172 : 80, y: L.def('boton_infinito') ? 376 : 368, w: 420, h: 24, fuente: 'Fredoka', tam: 20, color: '#FFD63F', alinear: 'centro' });
    const porReclamar = e.gratis.filter(x => PR.estadoCasilla(x) === 'disponible').length;
    L.ocultar('aviso_pase', !porReclamar).texto('aviso_pase_num', porReclamar);
    L.ocultar('etiqueta_tienda', !PR.sobreGratis(perfil).disponible).texto('etiqueta_tienda_txt', '¡Gratis!');
  }

  // ---------- 0.5.1 · Código: escribe un código (C.CODIGOS, hoja «Códigos Monster vs Aliens») y canjéalo una vez ----------
  async function dialogoCodigo() {
    const entrada = el('input', { type: 'text', id: 'codigo-entrada', class: 'codigo-entrada', maxlength: '32', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', placeholder: 'Escribe el código', 'aria-label': 'Código' });
    const aviso = el('p', { class: 'codigo-aviso', id: 'codigo-aviso', text: 'Casi todos los códigos se canjean una sola vez por partida; alguno se puede repetir.' });
    const caja = el('div', { class: 'codigo-caja' }, el('img', { src: 'img/iconos/icono_codigo@2x.png', alt: '', class: 'codigo-icono' }), entrada, aviso);
    entrada.addEventListener('keydown', ev => { if (ev.key === 'Enter') { const b = document.getElementById('dlg-ok'); if (b) b.click(); } });
    setTimeout(() => entrada.focus(), 60);
    const v = await dialogo({ titulo: 'Canjear código', contenido: caja, clase: 'dialogo-codigo', botones: [{ texto: 'Cancelar', valor: false, id: 'dlg-cancelar' }, { texto: 'Canjear', valor: true, tipo: 'principal', id: 'dlg-ok' }] });
    if (!v) return;
    const r = PR.canjearCodigo(perfil, entrada.value);
    if (!r.ok) { if (g.MVASonido) g.MVASonido.efecto('error'); toast(r.motivo, 3200); await guardar(); return; }
    await guardar(); if (g.MVASonido) g.MVASonido.efecto('ok');
    await dialogo({ titulo: '¡Código canjeado!', texto: r.texto + (r.resultado && r.resultado.tipo === 'dinero' ? '. Ahora tienes ' + num(perfil.dinero) + ' monedas.' : r.resultado && r.resultado.tipo === 'premium' ? '. Ya puedes reclamar también la pista premium del pase.' : r.resultado && r.resultado.tipo === 'nucleos' ? '. Ahora tienes ' + num(perfil.nucleos || 0) + ' núcleos.' : '.') + (r.repetible ? ' Este código lo puedes volver a canjear cuando quieras.' : '') });
    pintar();
  }

  // ---------- mapa global (0.5): 5 mundos jugables (desbloqueado/bloqueado) y 5 «próximamente». Arte: mapa/mapa_global.jpg + mundo_<id>_<estado>.png ----------
  function mundos(m) {
    // Mapa global (0.5): layout_mapa_global de Camachin; cada mundo cambia de imagen según su estado y abre su nivel pendiente
    const MG = g.MVA_UI.mapaGlobal || { mundos: [] }, L = LZ.crear('mapa_global', { fondo: { f: 'img/mapa/' + (MG.fondo || 'mapa_global.jpg') } }).montar(m);
    L.texto('titulo', 'Mapa de mundos'); L.clic('boton_atras', atras, 'btn-volver');
    for (const w of MG.mundos) {
      const mundo = w.mundo ? C.MUNDOS.find(x => x.id === w.mundo) : null, disp = mundo && PR.mundoDisponible(perfil, mundo.id), estado = !mundo ? 'proximamente' : disp ? 'desbloqueado' : 'bloqueado';
      let n = L.el('mundo_' + w.id); const d = L.def('mundo_' + w.id) || { x: w.centro[0] - 180, y: w.centro[1] - 150, w: 360, h: 300 };
      if (!n) n = L.anadir({ id: 'mundo_' + w.id, tipo: 'imagen', recurso: 'mundo_' + w.id + '_' + estado, x: d.x, y: d.y, w: d.w, h: d.h });
      L.img('mundo_' + w.id, 'mundo_' + w.id + '_' + estado);
      n.classList.add('ovni', 'mundo-global'); n.id = 'mundo-global-' + w.id; n.dataset.estado = estado; n.setAttribute('role', 'button');
      if (mundo) { const del = C.NIVELES.filter(nv => nv.mundo === mundo.id), est = del.reduce((s2, nv) => s2 + PR.estrellasNivel(perfil, nv.id), 0), sup = del.filter(nv => PR.nivelSuperado(perfil, nv.id)).length;
        L.anadir({ id: 'mundo_' + w.id + '_info', tipo: 'texto', texto: disp ? sup + '/' + del.length + ' niveles · ' + est + '★' : 'Supera el jefe del mundo ' + (mundo.id - 1), x: d.x - 20, y: d.y + d.h + 24, w: d.w + 40, h: 30, fuente: 'Fredoka 700', tam: 24, color: disp ? '#FFD63F' : '#FFF6E5', contorno: '#1A0A2A 3px', alinear: 'centro' }); }
      n.onclick = () => {
        if (!mundo) return toast((w.nombre || 'Este mundo') + ': ¡próximamente!');
        if (!disp) return toast('Supera el jefe del mundo ' + (mundo.id - 1) + ' para abrir ' + mundo.corto);
        mundoElegido = mundo.id; nivelElegido = PR.nivelPendiente(perfil, mundo.id); ir('mapa');
      };
    }
    contadoresHtml(L);
  }

  function contadoresHtml(L) {
    const Lm = (g.MVA_UI.layouts.mundos || { elementos: [] }).elementos;
    for (const d of Lm) if (/^contador_(moneda|fragmento|energia)(_icono|_valor)?$/.test(d.id)) L.anadir(Object.assign({}, d));
    contadores(L);
  }

  // ---------- mundos: mapa del mundo 1 de Camachin (layout_mundos + mapa_mundo1.json) ----------
  // Mapa de 5760×1080 en 3 trozos que se desplaza en horizontal (arrastre con inercia, rueda y centrado en el nivel actual).
  // Cada nivel es un ovni estrellado (ovni_nivel_NN / _bloqueado), con insignia, estrellas y candado; posiciones del JSON de Camachin.
  // Los elementos de ejemplo del layout (nivel_3…, marcador_actual) sirven de plantilla para las distancias insignia/número/marcador.
  const aliensNivel = N => { const c = {}; for (const o of N.oleadas) for (const [a, n] of Object.entries(o.aliens)) c[a] = (c[a] || 0) + n; if (C.ALIENS.nave && c.nave) c.mini = c.mini || 0; return c; };
  const aliensNuevos = N => { const antes = new Set(C.NIVELES.filter(x => x.id < N.id).flatMap(x => Object.keys(aliensNivel(x)))); return Object.keys(aliensNivel(N)).filter(a => !antes.has(a)); };
  const imagenAlien = a => 'arte_personajes/' + (C.archivoAlien ? C.archivoAlien(a) : 'alien_' + a) + '.png';
  // 0.6 · aliens con arte prestado (Lodoso, Brumoso, Hidra): el mismo color que en batalla con un filtro CSS
  const filtroAlien = (nodo, a) => { if (nodo) nodo.style.filter = ((C.ALIENS[a] || {}).filtro) || ''; };
  // 0.6 · clima: ficha (icono + nombre + efectos) para la Ayuda, la pre-batalla y el aviso al empezar
  const climaDe = N => (C.climaDe ? C.climaDe(N) : null);
  function fichaClima(id, { completa = true } = {}) {
    const k = C.CLIMAS[id], l = C.textosClima(id);
    return el('div', { class: 'ficha-clima clima-' + id, id: 'ficha-clima-' + id },
      el('div', { class: 'ficha-clima-cab' }, icono(k.icono || 'clima_' + id, 'ico-clima'), el('strong', { text: k.nombre, style: 'color:' + (k.color || '#FFF6E5') })),
      el('p', { text: k.resumen }), completa ? el('ul', {}, l.map(t => el('li', { text: t }))) : null);
  }
  async function avisoClimaInicio(N) {
    const id = climaDe(N); if (!id) return true;
    return dialogo({ titulo: 'Clima: ' + C.CLIMAS[id].nombre, contenido: el('div', { id: 'aviso-clima' }, fichaClima(id), el('p', { class: 'nota', text: 'Lo tienes explicado en Ayuda → Climas. Toca la ficha del clima durante la batalla para recordarlo.' })),
      botones: [{ texto: '¡A luchar!', valor: true, tipo: 'principal', id: 'dlg-clima-ok' }], clase: 'dialogo-clima' });
  }
  // Ficha de un alien: vida, velocidad, qué hace y a qué clase de Monster pega más («contra»; 0.5: todos los aliens son neutros de tipo)
  function fichaAlien(clase) {
    const d = C.ALIENS[clase]; if (!d) return;
    const contra = Object.entries(d.contra || {}), cont = el('div', { class: 'ficha-alien', id: 'ficha-alien' },
      el('img', { src: 'img/personajes/' + (C.archivoAlien ? C.archivoAlien(clase) : 'alien_' + clase) + '.png', alt: '', class: 'ficha-alien-img', style: d.filtro ? 'filter:' + d.filtro : null }),
      el('p', { text: d.texto || '' }),
      el('p', { text: 'Vida ' + num(d.pv) + (d.casco ? ' + casco ' + num(d.casco) : '') + (d.escudo ? ' + escudo ' + num(d.escudo) : '') + ' · Velocidad ' + decimal(d.vel * 10) + (d.vuela ? ' · Vuela' : '') + (d.jefe ? ' · JEFE' : '') }),
      el('p', { class: 'ficha-contra', id: 'ficha-contra', text: contra.length ? 'Pega más fuerte a: ' + contra.map(([r, k]) => (C.ROLES[r] || r) + ' (×' + decimal(k) + ')').join(', ') + '.' : 'Neutro: hace el mismo daño a todos los Monster.' }));
    dialogo({ titulo: d.nombre, contenido: cont, clase: 'dialogo-ficha' });
  }
  function mapa(m) {
    if (!mundoElegido) mundoElegido = 1;
    const lay = g.MVA_UI.layouts.mundos || { elementos: [] }, mapas = (g.MVA_UI.mapas || { 1: g.MVA_UI.mapa }), MJ = mapas[mundoElegido] || g.MVA_UI.mapa, desp0 = lay.desplazamiento_x || 0;
    const L = LZ.crear('mundos', { fondo: false, omitir: ['nivel', 'marcador_actual'] }).montar(m);
    const mundo = C.MUNDOS.find(x => x.id === mundoElegido) || C.MUNDOS[0];
    cabecera(L, mundo.nombre);
    L.el('estrellas_total_txt').id = 'estrellas-total';
    const delMundo = C.NIVELES.filter(n => n.mundo === mundoElegido);
    L.texto('estrellas_total_txt', delMundo.reduce((s, n) => s + PR.estrellasNivel(perfil, n.id), 0) + ' / ' + delMundo.length * 3);
    const actual = (delMundo.find(n => PR.nivelDisponible(perfil, n.id) && !PR.nivelSuperado(perfil, n.id)) || delMundo[delMundo.length - 1] || C.NIVELES[C.NIVELES.length - 1]).id;
    const nEleg = C.NIVELES.find(n => n.id === nivelElegido);
    if (!nivelElegido || !nEleg || nEleg.mundo !== mundoElegido || !PR.nivelDisponible(perfil, nivelElegido)) nivelElegido = actual;
    // plantilla: distancias del ejemplo de Camachin (nivel_3 e insignia/número; marcador sobre el nivel 5)
    const E = id => lay.elementos.find(d => d.id === id);
    const ej = E('nivel_3') || { x: 170, y: 640, w: 240, h: 240 }, ejIns = E('nivel_3_insignia') || { x: ej.x - 2, y: ej.y + 27, w: 56, h: 56 }, ejNum = E('nivel_3_numero') || { x: ejIns.x + 16, y: ejIns.y + 16, w: 24, h: 26, tam: 28 };
    const ej5 = E('nivel_5'), ejMk = E('marcador_actual'), mkDy = ej5 && ejMk ? ejMk.y - (ej5.y + ej5.h / 2) : -145;
    const est = (MJ.estrellas || {}), sep = est.separacion || 40;
    // capa del mapa (debajo de la cabecera y el panel)
    const vista = el('div', { class: 'mapa-vista', id: 'mapa-vista' }), interior = el('div', { class: 'mapa-interior', style: 'width:' + MJ.tam_1x[0] + 'px' });
    vista.append(interior); L.nodo.insertBefore(vista, L.nodo.firstChild);
    for (const t of MJ.trozos) { const b = 'img/mapa/' + t.archivo.split('/').pop().replace(/\.jpg$/, ''), im = el('img', { class: 'mapa-trozo', alt: '', draggable: 'false', src: b + '.jpg', style: 'left:' + t.x + 'px;top:' + t.y + 'px;width:' + t.w + 'px;height:' + t.h + 'px' });
      if (!MJ.sin2x) im.srcset = b + '.jpg 1x, ' + b + '@2x.jpg 2x'; interior.append(im); }
    const pon = (d, extra = {}) => { const n = LZ.nodo(Object.assign({ tipo: 'imagen' }, d)); for (const [k, v] of Object.entries(extra)) n.setAttribute(k, v); interior.append(n); return n; };
    const nodos = {};
    for (const N of delMundo) {
      const J = MJ.niveles.find(x => x.nivel === N.id); if (!J) continue;
      const disp = PR.nivelDisponible(perfil, N.id), sup = PR.nivelSuperado(perfil, N.id), ne = PR.estrellasNivel(perfil, N.id), estado = !disp ? 'bloqueado' : sup ? 'completado' : 'actual';
      const [cx, cy] = J.centro, [w, h] = J.tam, x = cx - w / 2, y = cy - h / 2, k = w / ej.w;
      const ovni = pon({ id: 'ovni_' + N.id, recurso: 'mapa_mundo1/ovnis/' + (disp ? J.pieza : J.pieza_bloqueado) + '.png', x, y, w, h });
      if (J.sin2x || MJ.sin2x) ovni.removeAttribute('srcset');
      ovni.classList.add('nivel-nodo', 'ovni', 'nivel-' + estado); ovni.id = 'nivel-' + N.id; ovni.dataset.estado = estado; ovni.dataset.estrellas = ne; ovni.setAttribute('role', 'button');
      ovni.title = 'Nivel ' + N.id + ' · ' + N.nombre + (J.zona ? ' (' + J.zona + ')' : '');
      if (!disp) ovni.setAttribute('aria-disabled', 'true');
      // insignia con el número (misma posición relativa que en el ejemplo, escalada al tamaño del ovni)
      const ix = x + (ejIns.x - ej.x) * k, iy = y + (ejIns.y - ej.y) * k;
      pon({ id: 'insignia_' + N.id, recurso: 'mapa_mundo1/piezas/mapa_insignia_nivel.png', x: ix, y: iy, w: ejIns.w, h: ejIns.h }).classList.add('l-pasa');
      pon({ id: 'numero_' + N.id, tipo: 'texto', texto: String(N.id), x: ix + (ejNum.x - ejIns.x), y: iy + (ejNum.y - ejIns.y), w: ejNum.w, h: ejNum.h, fuente: 'Titan One', tam: ejNum.tam || 28, color: '#FFF6E5', contorno: '#1A0A2A 3px', alinear: 'centro' }).classList.add('l-pasa');
      if (!disp) pon({ id: 'candado_' + N.id, recurso: 'mapa_mundo1/piezas/mapa_candado.png', x: cx - 20, y: cy - 20, w: 40, h: 40 }).classList.add('l-pasa', 'mapa-candado');
      if (sup) { const [ex, ey] = J.estrellas_centro; for (let e = 1; e <= 3; e++) pon({ id: 'estrella_' + N.id + '_' + e, recurso: 'mapa_mundo1/piezas/' + (e <= ne ? 'mapa_estrella_on' : 'mapa_estrella_off') + '.png', x: ex + (e - 2) * sep - 22, y: ey - 22 - (e === 2 ? 8 : 0), w: 44, h: 44 }).classList.add('l-pasa', 'mapa-estrella', e <= ne ? 'on' : 'off'); }
      nodos[N.id] = { ovni, J, disp };
    }
    const mk = pon({ id: 'marcador', recurso: 'mapa_mundo1/piezas/mapa_marcador.png', x: 0, y: 0, w: 84, h: 84 }); mk.classList.add('l-pasa', 'mapa-marcador'); mk.id = 'mapa-marcador';
    // desplazamiento horizontal: arrastre con inercia (logica/desplazamiento.js), rueda, y centrado en el nivel elegido al abrir
    const D = g.MVADesplazamiento.crear({ min: 0, max: MJ.tam_1x[0] - LZ.ANCHO }); D.pos = Math.max(D.min, Math.min(D.max, desp0));
    let ultimo = performance.now(), raf = 0, vivo = true, arrastre = false;
    const pintarPos = () => { interior.style.transform = 'translate3d(' + (-D.pos) + 'px,0,0)'; };
    const bucle = t => { if (!vivo) return; D.paso(Math.min(0.05, (t - ultimo) / 1000)); ultimo = t; pintarPos(); raf = requestAnimationFrame(bucle); };
    raf = requestAnimationFrame(bucle);
    const xL = ev => ev.clientX / (L.escala || 1), tS = ev => ev.timeStamp / 1000;
    vista.addEventListener('pointerdown', ev => { arrastre = true; D.empezar(xL(ev), tS(ev)); });
    const mover = ev => { if (arrastre) { D.mover(xL(ev), tS(ev)); pintarPos(); } };
    const soltar = ev => { if (!arrastre) return; arrastre = false; D.soltar(tS(ev)); };
    g.addEventListener('pointermove', mover); g.addEventListener('pointerup', soltar); g.addEventListener('pointercancel', soltar);
    vista.addEventListener('wheel', ev => { ev.preventDefault(); D.irA(D.pos + (Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.deltaY) * 1.5, 0.25); }, { passive: false });
    limpiezas.push(() => { vivo = false; cancelAnimationFrame(raf); g.removeEventListener('pointermove', mover); g.removeEventListener('pointerup', soltar); g.removeEventListener('pointercancel', soltar); });
    // marcador encima del nivel elegido + panel con su información
    const panel = () => {
      const N = C.NIVELES.find(n => n.id === nivelElegido), nd = nodos[N.id];
      if (nd) { mk.style.left = (nd.J.centro[0] - 42) + 'px'; mk.style.top = (nd.J.centro[1] + mkDy * nd.J.tam[1] / ej.h) + 'px'; }
      const ca = aliensNivel(N), lista = Object.keys(ca).sort((a, b) => ca[b] - ca[a]), nuevos = aliensNuevos(N);
      L.texto('panel_nivel_titulo', 'Nivel ' + N.id + (N.jefe ? ' · Jefe' : ''));
      L.texto('panel_nivel_info', N.oleadas.length + ' oleadas · ' + N.nombre + (climaDe(N) ? ' · ' + C.CLIMAS[climaDe(N)].nombre : ''));
      L.nodo.dataset.clima = climaDe(N) || '';
      for (let k = 1; k <= 3; k++) { const a = lista[k - 1]; L.ocultar('panel_nivel_alien_' + k, !a); if (a) { L.img('panel_nivel_alien_' + k, imagenAlien(a)); filtroAlien(L.el('panel_nivel_alien_' + k), a); L.clic('panel_nivel_alien_' + k, () => fichaAlien(a), 'ficha-alien-' + k); } }
      L.texto('panel_nivel_nuevo', nuevos.length ? 'Nuevo: ' + nuevos.map(a => C.ALIENS[a].nombre.replace(/^Alien /, '')).join(', ') : (PR.nivelSuperado(perfil, N.id) ? 'Estrellas: ' + PR.estrellasNivel(perfil, N.id) + '/3 · repite para ganar más' : ''));
      document.querySelectorAll('.nivel-nodo').forEach(n => n.classList.toggle('elegido', n.id === 'nivel-' + N.id));
    };
    for (const [id, nd] of Object.entries(nodos)) nd.ovni.onclick = () => {
      if (D.fueArrastre()) return;
      if (!nd.disp) return toast('Supera el nivel ' + (id - 1) + ' para llegar a este ovni');
      nivelElegido = +id; panel(); };
    L.clic('panel_nivel_jugar', () => { nivelActual = nivelElegido; mazoTemp = null; ir('mazo', nivelElegido); }, 'btn-jugar-nivel');
    const irMundo = w => { if (!PR.mundoDisponible(perfil, w)) return toast('Supera el jefe del mundo ' + (w - 1) + ' para abrir este mapa'); mundoElegido = w; nivelElegido = PR.nivelPendiente(perfil, w); pintar(); };
    const NM = C.MUNDOS.length;
    L.clic('mundo_siguiente', () => irMundo(Math.min(NM, mundoElegido + 1)), 'btn-mundo-sig');
    L.ocultar('mundo_siguiente', mundoElegido >= NM);
    L.ocultar('mundo_siguiente_candado', mundoElegido >= NM || PR.mundoDisponible(perfil, mundoElegido + 1));
    L.anadir({ id: 'mundo_anterior', tipo: 'pieza', pieza: 'ui_boton_redondo_secundario_normal', x: 30, y: 596, w: 80, h: 88 });
    L.anadir({ id: 'mundo_anterior_icono', tipo: 'imagen', recurso: 'piezas/iconos/ui_icono_flecha_izq.png', x: 46, y: 612, w: 48, h: 48 });
    L.clic('mundo_anterior', () => irMundo(Math.max(1, mundoElegido - 1)), 'btn-mundo-ant');
    L.ocultar('mundo_anterior', mundoElegido <= 1);
    L.nodo.dataset.mundo = mundoElegido;
    panel();
    const cen = nodos[nivelElegido]; if (cen) D.pos = Math.max(D.min, Math.min(D.max, cen.J.centro[0] - LZ.ANCHO / 2));
    pintarPos();
    g.MVA.mapaInfo = () => ({ pos: D.pos, max: D.max, quieto: D.quieto(), centroNivel: id => nodos[id] && nodos[id].J.centro[0], elegido: nivelElegido });
  }

  // ---------- pre-batalla: elegir equipo (layout_prebatalla) ----------
  const ordenMonster = () => Object.keys(C.MONSTER);
  // Monta una carta de Monster a partir de la plantilla del layout (pieza por tipo, recorte del personaje, nivel, tipo)
  function rellenarCarta(L, p, id, { bloqueada } = {}) {
    const d = C.MONSTER[id], c = perfil.coleccion[id], base = L.def(p);
    L.pieza(p, bloqueada ? 'ui_carta_monster_bloqueada' : 'ui_carta_monster_' + d.tipo);
    const arte = L.el(p + '_arte');
    if (arte && base) { L.img(p + '_arte', 'arte_personajes/monster_' + id + '.png'); Object.assign(arte.style, { left: (base.x + base.w * 0.09) + 'px', top: (base.y + base.h * 0.19) + 'px', width: (base.w * 0.82) + 'px', height: (base.h * 0.5) + 'px' }); arte.classList.toggle('silueta', !!bloqueada); }
    L.texto(p + '_nombre', bloqueada ? '???' : d.nombre).img(p + '_tipo', '05_iconos/icono_tipo_' + d.tipo + '.png').texto(p + '_nivel_txt', c.nivel);
    L.ocultar(p + '_nivel', !!bloqueada); L.ocultar(p + '_tipo', false);
    if (L.el(p + '_tipo_linea')) L.texto(p + '_tipo_linea', C.TIPOS[d.tipo].nombre);
    if (L.el(p + '_nivel_linea')) L.texto(p + '_nivel_linea', bloqueada ? 'Bloqueado' : 'Nivel ' + c.nivel);
    if (bloqueada && base && !L.el(p + '_candado')) L.anadir({ id: p + '_candado', tipo: 'pieza', pieza: 'ui_candado', x: base.x + base.w / 2 - 28, y: base.y + base.h * 0.36, w: 56, h: 56 }, p + '_nombre').classList.add('l-pasa');
  }
  // Clona la plantilla de carta para CADA Monster en una rejilla desplazable (0.5: antes solo cabían 8 huecos y se veían 8).
  // Las posiciones de las cartas de ejemplo del layout dan el paso entre columnas y filas; la rejilla ocupa el panel (desplazamiento vertical).
  function repartirCartas(L, prefijoEj, ids, nuevoPrefijo, panelId) {
    const ejemplos = L.layout.elementos.filter(e => e.id.startsWith(prefijoEj) && /^[a-z]+$/.test(e.id.slice(prefijoEj.length)) && e.tipo === 'pieza').map(e => e.id);
    const plantilla = ejemplos[0], b0 = L.def(plantilla), slots = ejemplos.map(id => L.def(id));
    const xs = [...new Set(slots.map(s => s.x))].sort((a, b) => a - b), ys = [...new Set(slots.map(s => s.y))].sort((a, b) => a - b);
    const cols = Math.max(1, xs.length), pasoX = xs.length > 1 ? xs[1] - xs[0] : b0.w + 20, pasoY = ys.length > 1 ? ys[1] - ys[0] : b0.h + 40;
    ids.forEach((id, i) => L.clonar(plantilla, nuevoPrefijo + id, xs[i % cols] - b0.x, ys[0] + Math.floor(i / cols) * pasoY - b0.y));
    for (const e of ejemplos) L.quitar(e);
    const panel = L.def(panelId) || { x: xs[0] - 20, y: ys[0] - 20, w: xs[cols - 1] + b0.w + 40 - xs[0], h: 2 * pasoY + 40 };
    const top = ys[0] - 14, alto = panel.y + panel.h - 16 - top, izq = panel.x + 4, ancho = panel.w - 8;
    const caja = el('div', { class: 'rejilla-scroll', id: 'rejilla-' + nuevoPrefijo.replace(/_$/, ''), style: 'left:' + izq + 'px;top:' + top + 'px;width:' + ancho + 'px;height:' + alto + 'px' });
    // el interior va desplazado (-izq, -top): las cartas conservan sus coordenadas del lienzo (rellenarCarta y los candados siguen funcionando)
    const filas = Math.ceil(ids.length / cols), interior = el('div', { class: 'rejilla-interior', style: 'left:' + (-izq) + 'px;top:' + (-top) + 'px;width:' + (izq + ancho) + 'px;height:' + (ys[0] - b0.y + b0.y + (filas - 1) * pasoY + b0.h + 30) + 'px' });
    caja.append(interior); L.nodo.append(caja);
    for (const id of ids) for (const n of L.grupo(nuevoPrefijo + id)) interior.append(n);
    caja.dataset.cartas = ids.length;
    return ids.map(id => nuevoPrefijo + id);
  }
  const HG = () => C.HABILIDADES_GLOBALES || {};
  // Pre-batalla (también la del modo infinito): equipo, dificultad (Normal/Difícil) y habilidades globales (máx. C.GLOBALES_MAX)
  function mazo(m, idNivel) {
    const inf = (idNivel || nivelActual) === 'infinito', tor = (idNivel || nivelActual) === 'torre', esp = inf || tor;   // 0.7: tor = planta de la torre
    const plantaT = tor ? PR.estadoTorre(perfil).actual : null; if (tor && !plantaT) { pantalla = 'torre'; return pintar(); }
    const N = inf ? nivelInf() : tor ? C.nivelTorre(plantaT, PR.estadoTorre(perfil).semana) : C.NIVELES.find(n => n.id === (idNivel || nivelActual)), t = PR.tamMazo(perfil); nivelActual = inf ? 'infinito' : tor ? 'torre' : N.id;
    if (!mazoTemp) mazoTemp = perfil.mazo.filter(id => perfil.coleccion[id].desbloqueado).slice(0, t.max);
    while (mazoTemp.length < t.min) { const libre = PR.desbloqueados(perfil).find(id => !mazoTemp.includes(id)); if (!libre) break; mazoTemp.push(libre); }
    // 0.8.1 · el evento Monster infinito usa el fondo de destrucción también en la pre-batalla (desenfocado)
    const L = LZ.crear('prebatalla', (inf && N.fondo) ? { fondo: { f: 'img/fondos/' + N.fondo + '.jpg' }, desenfocar: true } : undefined).montar(m);
    cabecera(L, (inf ? (eventoInf ? N.nombre : 'Modo infinito') : tor ? 'Torre · planta ' + plantaT : 'Nivel ' + N.id) + ' · Prepara tu equipo');
    L.texto('panel_coleccion_titulo', 'Tus Monster').texto('panel_coleccion_ayuda', 'Toca para añadir o quitar · máx. ' + t.max);
    const ids = ordenMonster(); repartirCartas(L, 'carta_', ids, 'm_', 'panel_coleccion');
    // enemigos del nivel (los 3 más numerosos) y etiqueta «¡Nuevo!»; tocar un alien abre su ficha
    const ca = aliensNivel(N), lista = Object.keys(ca).sort((a, b) => ca[b] - ca[a]), nuevos = esp ? [] : aliensNuevos(N);
    const huecos = ['enemigo_rapido', 'enemigo_blindado', 'enemigo_volador'];
    huecos.forEach((h, k) => {
      const a = lista[k], f = L.def(h + '_fondo'), im = L.el(h); L.ocultar(h, !a); if (!a) return;
      L.img(h, imagenAlien(a)); filtroAlien(im, a); if (f && im) Object.assign(im.style, { left: (f.x + 14) + 'px', top: (f.y + 16) + 'px', width: (f.w - 28) + 'px', height: '140px' });
      L.texto(h + '_cantidad', inf ? '' : '×' + ca[a]);
      if (L.el(h + '_fondo')) L.clic(h + '_fondo', () => fichaAlien(a), 'enemigo-' + (k + 1));
    });
    if (L.el('panel_enemigos_titulo')) L.texto('panel_enemigos_titulo', inf ? 'Oleadas sin fin' : 'Enemigos');
    const kNuevo = lista.slice(0, 3).findIndex(a => nuevos.includes(a));
    if (kNuevo < 0 || N.id === 1) L.ocultar('nuevo_volador'); else { const f = L.def(huecos[kNuevo] + '_fondo'), dn = L.def('nuevo_volador'), dx = f.x + f.w / 2 - (dn.x + dn.w / 2);
      for (const n of L.grupo('nuevo_volador')) n.style.left = (parseFloat(n.style.left) + dx) + 'px'; }
    L.ocultar('recompensa_fragmento_icono').ocultar('recompensa_fragmento_txt');
    // el layout trae 5 cartas de equipo + un hueco vacío: el 6.º hueco se clona del 5.º (equipo de 6)
    for (let k = 2; k <= 6; k++) if (!L.def('equipo_' + k) && L.def('equipo_' + (k - 1))) { const a = L.def('equipo_' + (k - 1)), b = L.def('equipo_' + k + '_hueco'); L.clonar('equipo_' + (k - 1), 'equipo_' + k, b ? b.x - a.x : 150, 0); if (b) L.quitar('equipo_' + k + '_hueco'); }
    // 0.6 · clima del nivel (arriba a la derecha del panel de enemigos); tocarlo explica sus efectos
    const idClima = esp ? null : climaDe(N);
    if (idClima) {
      const kc = C.CLIMAS[idClima];
      L.anadir({ id: 'clima_icono', tipo: 'imagen', recurso: 'img/iconos/' + (kc.icono || 'clima_' + idClima) + '.png', x: 1560, y: 164, w: 52, h: 52 });
      L.anadir({ id: 'clima_txt', tipo: 'texto', texto: 'Clima: ' + kc.nombre, x: 1618, y: 174, w: 250, h: 36, fuente: 'Fredoka 700', tam: 28, color: kc.color || '#FFF6E5', contorno: '#1A0A2A 3px', alinear: 'izquierda' });
      const ver = () => dialogo({ titulo: 'Clima: ' + kc.nombre, contenido: fichaClima(idClima) });
      L.clic('clima_icono', ver, 'btn-clima').clic('clima_txt', ver, 'btn-clima-txt');
    }
    // Dificultad (no en el infinito: su récord es único)
    let dif = esp ? 'normal' : (perfil.dificultad === 'dificil' ? 'dificil' : 'normal');
    const DF = C.DIFICULTAD;
    if (!esp) {
      L.anadir({ id: 'dif_titulo', tipo: 'texto', texto: 'Dificultad', x: 1270, y: 572, w: 300, h: 34, fuente: 'Titan One', tam: 30, color: '#FFF6E5', contorno: '#1A0A2A 3px', alinear: 'izquierda' });
      L.anadir({ id: 'dif_normal', tipo: 'imagen', recurso: 'img/ui/btn_normal.png', x: 1270, y: 612, w: 280, h: 102 });
      L.anadir({ id: 'dif_dificil', tipo: 'imagen', recurso: 'img/ui/btn_dificil.png', x: 1580, y: 612, w: 280, h: 102 });
      L.anadir({ id: 'dif_info', tipo: 'texto', texto: '', x: 1270, y: 718, w: 600, h: 26, fuente: 'Fredoka 700', tam: 21, color: '#FFD63F', contorno: '#1A0A2A 2px', alinear: 'centro' });
      L.clic('dif_normal', () => { dif = 'normal'; repintar(); }, 'dif-normal').clic('dif_dificil', () => { dif = 'dificil'; repintar(); }, 'dif-dificil');
    }
    // Habilidades globales: 3 huecos; tocar abre la lista
    const yG = esp ? 600 : 752, maxG = C.GLOBALES_MAX || 3;
    L.anadir({ id: 'glob_titulo', tipo: 'texto', texto: 'Habilidades globales', x: 1270, y: yG, w: 340, h: 30, fuente: 'Titan One', tam: 26, color: '#FFF6E5', contorno: '#1A0A2A 3px', alinear: 'izquierda' });
    for (let k = 1; k <= maxG; k++) {
      L.anadir({ id: 'glob_' + k, tipo: 'pieza', pieza: 'ui_hueco_equipo', x: 1270 + (k - 1) * 104, y: yG + 36, w: 92, h: 92 });
      L.anadir({ id: 'glob_' + k + '_icono', tipo: 'imagen', recurso: '', x: 1276 + (k - 1) * 104, y: yG + 42, w: 80, h: 80 });
      L.clic('glob_' + k, elegirGlobales, 'glob-' + k);
    }
    L.anadir({ id: 'glob_elegir', tipo: 'pieza', pieza: 'ui_boton_secundario_normal', '9slice': true, x: 1590, y: yG + 44, w: 270, h: 76 });
    L.anadir({ id: 'glob_elegir_txt', tipo: 'texto', texto: 'Elegir', x: 1590, y: yG + 62, w: 270, h: 40, fuente: 'Titan One', tam: 28, color: '#FFF6E5', contorno: '#1A0A2A 3px', alinear: 'centro' });
    L.clic('glob_elegir', elegirGlobales, 'btn-globales');
    async function elegirGlobales() {
      const est = PR.estadoGlobales(perfil), marc = new Set(perfil.globales);
      const lista = el('div', { class: 'lista-globales', id: 'lista-globales' }, est.map(x => {
        const fila = el('label', { class: 'fila-global' + (x.disponible ? '' : ' bloqueada'), id: 'global-' + x.id },
          el('input', { type: 'checkbox', value: x.id, checked: marc.has(x.id), disabled: !x.disponible }),
          el('img', { src: 'img/iconos/hab_' + x.id + '.png', alt: '' }),
          el('span', {}, el('strong', { text: x.nombre }), el('small', { text: ' ' + x.texto + (x.tienda ? ' · Tienes ' + x.cantidad : '') + (!x.desbloqueada ? ' · Se gana al superar el nivel ' + x.nivelDesbloqueo : x.tienda && !x.disponible ? ' · Cómprala en la Tienda (Objetos)' : '') })));
        const cb = fila.querySelector('input'); cb.onchange = () => { if (cb.checked) { if (marc.size >= maxG) { cb.checked = false; return toast('Como mucho ' + maxG); } marc.add(x.id); } else marc.delete(x.id); };
        return fila; }));
      const v = await dialogo({ titulo: 'Habilidades globales (máx. ' + maxG + ')', contenido: lista, botones: [{ texto: 'Cancelar', valor: false, id: 'dlg-cancelar' }, { texto: 'Listo', valor: true, tipo: 'principal', id: 'dlg-ok' }] });
      if (!v) return; const r = PR.elegirGlobales(perfil, [...marc]); if (!r.ok) return toast(r.motivo); await guardar(); repintar();
    }
    const repintar = () => {
      for (const id of ids) {
        const p = 'm_' + id, bloq = !perfil.coleccion[id].desbloqueado, elegida = mazoTemp.includes(id);
        rellenarCarta(L, p, id, { bloqueada: bloq }); L.texto(p + '_coste_txt', C.MONSTER[id].coste);
        L.ocultar(p + '_coste', bloq); L.ocultar(p + '_elegida_velo', !elegida); L.ocultar(p + '_elegida_check', !elegida);
        L.el(p).classList.toggle('elegida', elegida);
      }
      for (let k = 1; k <= 6; k++) {
        const id = mazoTemp[k - 1], p = 'equipo_' + k, b = L.def(p); if (!b) continue;
        L.pieza(p, id ? 'ui_carta_hud_' + C.MONSTER[id].tipo : 'ui_hueco_equipo'); L.ocultar(p + '_arte', !id); L.ocultar(p + '_coste', !id);
        if (id) { L.img(p + '_arte', 'arte_personajes/monster_' + id + '.png'); Object.assign(L.el(p + '_arte').style, { left: (b.x + 10) + 'px', top: (b.y + 12) + 'px', width: (b.w - 20) + 'px', height: (b.h * 0.6) + 'px' }); L.texto(p + '_coste_txt', C.MONSTER[id].coste); }
      }
      L.texto('equipo_titulo', 'Equipo ' + mazoTemp.length + '/' + t.max);
      L.desactivar('boton_luchar', !!PR.validarMazo(perfil, mazoTemp));
      const D = DF[dif] || DF.normal;
      L.texto('recompensa_moneda_txt', inf ? 'por oleada' : tor ? C.textoPremio(C.TORRE.premios[plantaT], true) + (C.TORRE.premios[plantaT].cofre ? '' : '') : num(Math.round((PR.nivelSuperado(perfil, N.id) ? N.dinero.repetir : N.dinero.primera) * (D.oro || 1))));
      if (!esp) {
        L.img('dif_normal', 'img/ui/btn_normal' + (dif === 'normal' ? '_pulsado' : '') + '.png').img('dif_dificil', 'img/ui/btn_dificil' + (dif === 'dificil' ? '_pulsado' : '') + '.png');
        L.el('dif_normal').classList.toggle('elegido', dif === 'normal'); L.el('dif_dificil').classList.toggle('elegido', dif === 'dificil');
        L.el('dif_normal').dataset.elegido = dif === 'normal'; L.el('dif_dificil').dataset.elegido = dif === 'dificil';
        const est = PR.estrellasNivel(perfil, N.id, dif);
        L.texto('dif_info', dif === 'dificil' ? 'Aliens +' + Math.round((D.vida - 1) * 100) + ' % vida y +' + Math.round((D.danio - 1) * 100) + ' % daño · +' + Math.round((D.oro - 1) * 100) + ' % oro · ' + est + '★' : 'La de siempre · ' + est + '★');
      }
      const elegidas = perfil.globales.filter(id => PR.globalDisponible(perfil, id));
      for (let k = 1; k <= maxG; k++) { const id = elegidas[k - 1], n = L.el('glob_' + k + '_icono'); if (n) { n.hidden = !id; if (id) LZ.ponerSrc(n, { f: 'img/iconos/hab_' + id + '.png' }); n.title = id ? nombreObjeto(id) : ''; } }
      L.texto('glob_elegir_txt', elegidas.length ? 'Cambiar (' + elegidas.length + '/' + maxG + ')' : 'Elegir');
    };
    for (const id of ids) L.clic('m_' + id, () => {
      if (!perfil.coleccion[id].desbloqueado) return toast('Consigue a ' + C.MONSTER[id].nombre + (C.MONSTER[id].exclusivo ? ' en la torre (planta ' + plantaMonsterTorre(id) + ')' : ' en los sobres'));
      const i = mazoTemp.indexOf(id); if (i >= 0) mazoTemp.splice(i, 1); else if (mazoTemp.length < t.max) mazoTemp.push(id); else return toast('Como mucho ' + t.max + ' Monster');
      repintar(); }, 'mazo-' + id);
    for (let k = 1; k <= 6; k++) L.clic('equipo_' + k, () => { const id = mazoTemp[k - 1]; if (id) { mazoTemp.splice(k - 1, 1); repintar(); } }, 'equipo-' + k);
    L.texto('boton_luchar_texto', '¡A luchar!').clic('boton_luchar', async () => {
      const mot = PR.validarMazo(perfil, mazoTemp); if (mot) return toast(mot);
      perfil.mazo = mazoTemp.slice(); if (!esp) perfil.dificultad = dif; await guardar();
      if (!esp && climaDe(N) && !(await avisoClimaInicio(N))) return;   // 0.6 · aviso del clima antes de empezar
      empezarBatalla(inf ? 'infinito' : tor ? 'torre' : N.id);
    }, 'btn-empezar');
    repintar();
  }

  // ---------- batalla ----------
  // 0.8 · evento temporal «Monster infinito»: el infinito de siempre con el jefe de la semana (C.JEFES_EVENTO_INFINITO, cambia cada lunes)
  let eventoInf = false;
  const nivelInf = () => eventoInf ? C.nivelEventoInfinito(PR.semanaLocal()) : C.nivelInfinito();
  function empezarInfinito(evento = false) {
    if (PR.desbloqueados(perfil).length < C.MAZO_MIN) { toast('Completa tu equipo en Colección'); return ir('coleccion'); }
    eventoInf = !!evento; nivelActual = 'infinito'; mazoTemp = null; ir('mazo', 'infinito');
  }
  async function empezarBatalla(idNivel) {
    const inf = idNivel === 'infinito', tor = idNivel === 'torre', N = inf ? nivelInf() : tor ? C.nivelTorre(PR.estadoTorre(perfil).actual || 0, PR.estadoTorre(perfil).semana) : C.NIVELES.find(n => n.id === idNivel); nivelActual = idNivel;
    if (!N) return toast('Nivel no encontrado');
    const ini = PR.empezarBatalla(perfil), dificultad = inf || tor ? 'normal' : perfil.dificultad || 'normal'; await guardar();   // la Doble recompensa se gasta al empezar
    infoBatalla = { doble: ini.doble, dificultad, globales: ini.globales };
    batalla = g.MVABatalla.crear({ nivel: N, mazo: perfil.mazo.slice(), coleccion: perfil.coleccion, semilla: ESTADO.semilla !== undefined ? ESTADO.semilla : Date.now(), dificultad, globales: ini.globales });
    $('#pantalla').hidden = true; const cont = $('#juego'); cont.hidden = false; cont.innerHTML = '';
    if (ctl) ctl.destruir();
    if (g.MVASonido) g.MVASonido.tocarMusica('batalla');
    const mundo = C.MUNDOS.find(x => x.id === N.mundo) || C.MUNDOS[0];
    const archivoFondo = N.fondo || (tor ? C.TORRE.fondo : (mundo.fondo || 'fondo_mundo1'));
    ctl = g.MVAEscena.iniciar({ contenedor: cont, batalla, capturas: ESTADO.pruebas, alTerminar: terminarBatalla, alPausa: menuPausa, vibrar: ms => vibrar(ms), fondo: 'img/fondos/' + archivoFondo + '.jpg',
      alGlobal: async id => { if ((HG()[id] || {}).tienda) { PR.consumirObjeto(perfil, id); await guardar(); } } });
  }
  function vibrar(ms) { if (perfil && perfil.ajustes && perfil.ajustes.vibracion === false) return; try { navigator.vibrate && navigator.vibrate(ms); } catch (_) { } }
  function salirBatalla() { if (ctl) ctl.destruir(); ctl = null; batalla = null; $('#juego').hidden = true; $('#juego').innerHTML = ''; $('#pantalla').hidden = false; if (g.MVASonido) g.MVASonido.tocarMusica('menu'); }
  // Victoria / derrota (layout_victoria · layout_derrota) encima del combate. Infinito: derrota o «Terminar y cobrar» pagan igual por oleadas superadas.
  async function terminarBatalla(res, op = {}) {
    if (res.infinito || nivelActual === 'infinito') {
      const ev = eventoInf ? { semana: PR.semanaLocal(), jefe: C.jefeEventoInfinito(PR.semanaLocal()) } : null;   // 0.8 · el evento guarda su récord aparte (paga igual)
      const r = PR.terminarInfinito(perfil, Object.assign({}, res, { cobrar: !!op.cobrar, doble: infoBatalla.doble, evento: ev })); await guardar();
      const L = LZ.crear('derrota', { fondo: false });
      L.texto('cinta_texto', op.cobrar ? '¡Cobrado!' : 'Fin de la ronda').texto('subtitulo', r.superadas + ' oleadas superadas · ' + num(res.puntos || 0) + ' pts' + (r.recordOleadas || r.recordPuntos ? ' · ¡Récord!' : '') + ' · +' + num(r.dinero) + ' monedas' + (infoBatalla.doble ? ' (×2)' : '') + (r.nucleos ? ' · +' + r.nucleos + ' núcleos' : ''));
      for (let k = 1; k <= 3; k++) L.ocultar('estrella_' + k);
      L.texto('recompensa_1_txt', '×' + num(r.dinero)).texto('recompensa_1_nombre', 'Monedas'); if (L.el('recompensa_1_txt')) L.el('recompensa_1_txt').id = 'res-dinero';
      L.texto('consejo', 'Tu récord: ' + r.rec.oleadas + ' oleadas · ' + num(r.rec.puntos) + ' pts · +' + r.xp + ' PX del pase').texto('boton_reintentar_texto', 'Otra vez');
      const capa = capaLienzo(L, { alAtras: () => capa.cerrar('inicio') }); L.nodo.id = 'res-infinito'; L.nodo.dataset.cobrado = !!op.cobrar; L.nodo.dataset.dinero = r.dinero;
      L.clic('boton_menu', () => capa.cerrar('inicio'), 'res-mapa'); L.clic('boton_reintentar', () => capa.cerrar('repetir'), 'res-repetir');
      const v = await capa.promesa; salirBatalla();
      if (v === 'repetir') return empezarBatalla('infinito');
      pantalla = 'inicio'; historial = []; pintar(); return;
    }
    if (nivelActual === 'torre') return terminarTorre(res);
    const gano = res.estado === 'ganada';
    const r = PR.terminarNivel(perfil, nivelActual, gano, { tiempo: res.tiempo, matados: res.matados, estrellas: res.estrellas, colocados: res.colocados, energiaRecogida: res.energiaRecogida, habilidades: res.habilidades,
      globales: res.globales, cascos: res.cascos, escudos: res.escudos, dificultad: infoBatalla.dificultad || res.dificultad, doble: infoBatalla.doble }); await guardar();
    if (gano && r.siguiente && PR.nivelDisponible(perfil, r.siguiente) && !PR.nivelSuperado(perfil, r.siguiente)) nivelElegido = r.siguiente;   // en el mapa, el marcador pasa al ovni nuevo
    const N = C.NIVELES.find(n => n.id === nivelActual);
    if (r.siguiente) { const sig = C.NIVELES.find(n => n.id === r.siguiente); if (sig && sig.mundo !== N.mundo) mundoElegido = sig.mundo; }
    const L = LZ.crear(gano ? 'victoria' : 'derrota', { fondo: false });
    const premios = [{ icono: '05_iconos/icono_moneda.png', txt: '×' + num(r.dinero) + (r.doble ? ' (×2)' : ''), id: 'res-dinero' }, { icono: 'piezas/iconos/ui_icono_pase.png', txt: '+' + r.xp + ' XP', id: 'res-xp' }];
    if (r.regalo) premios.push({ icono: r.regalo.tipo === 'monster' ? 'arte_personajes/monster_' + r.regalo.id + '.png' : '05_iconos/icono_fragmento.png', txt: r.regalo.tipo === 'monster' ? C.MONSTER[r.regalo.id].nombre : '×' + r.regalo.n, id: 'res-regalo' });
    const huecos = L.defs.filter(d => /^recompensa_\d$/.test(d.id)).map(d => d.id);
    if (huecos.length < premios.length) { const ult = huecos[huecos.length - 1]; for (let k = huecos.length; k < premios.length; k++) { L.clonar(ult, 'recompensa_' + (k + 1), (k - huecos.length + 1) * 174, 0); huecos.push('recompensa_' + (k + 1)); } }
    const usados = huecos.slice(0, premios.length), ancho = 174, x0 = 960 - (usados.length * ancho - 24) / 2;
    huecos.forEach((h, k) => {
      if (k >= premios.length) return L.ocultar(h);
      const dx = x0 + k * ancho - L.def(h).x; for (const n of L.grupo(h)) n.style.left = (parseFloat(n.style.left) + dx) + 'px';
      L.img(h + '_icono', premios[k].icono).texto(h + '_txt', premios[k].txt); L.el(h + '_txt').id = premios[k].id; L.texto(h + '_nombre', { 'res-dinero': 'Monedas', 'res-xp': 'Pase', 'res-regalo': 'Regalo' }[premios[k].id] || '');
    });
    const difTxt = r.dificultad === 'dificil' ? ' · Difícil' : '';
    if (gano) {
      for (let k = 1; k <= 3; k++) { L.pieza('estrella_' + k, k <= r.estrellas ? 'ui_estrella_grande_llena' : 'ui_estrella_grande_vacia'); L.el('estrella_' + k).classList.add('estrella-aparece'); L.el('estrella_' + k).style.animationDelay = (0.25 + k * 0.3) + 's'; }
      L.el('estrella_1').parentNode.dataset.estrellas = r.estrellas;
      L.texto('cinta_texto', '¡Victoria!').texto('subtitulo', 'Nivel ' + N.id + ' superado' + difTxt + (r.primera ? ' · ¡primera vez!' : '')).texto('recompensas_titulo', 'Recompensas');
      L.texto('boton_siguiente_texto', 'Siguiente'); L.ocultar('boton_siguiente', !r.siguiente);
      if (L.el('rayos')) L.el('rayos').classList.add('gira');
    } else {
      const consejos = ['Consejo: pon un muro delante para frenar a los aliens con casco.', 'Consejo: coloca pronto a Chispín para tener más energía.', 'Consejo: mira la ficha de cada alien: algunos pegan más a una clase de Monster.', 'Consejo: sube de nivel a tus Monster con fragmentos.', 'Consejo: usa las habilidades globales (barra de abajo) en el carril más cargado.'];
      L.texto('cinta_texto', 'Derrota').texto('subtitulo', '¡Los aliens han llegado a la base!' + difTxt).texto('consejo', consejos[(nivelActual + res.matados) % consejos.length]).texto('boton_reintentar_texto', 'Reintentar');
    }
    const capa = capaLienzo(L, { alAtras: () => capa.cerrar('mapa') });
    L.nodo.id = gano ? 'res-victoria' : 'res-derrota'; L.nodo.dataset.dificultad = r.dificultad;
    L.clic('boton_menu', () => capa.cerrar('mapa'), 'res-mapa');
    if (gano) { L.clic('boton_repetir', () => capa.cerrar('repetir'), 'res-repetir'); L.clic('boton_siguiente', () => capa.cerrar('siguiente'), 'res-siguiente'); }
    else L.clic('boton_reintentar', () => capa.cerrar('repetir'), 'res-repetir');
    const v = await capa.promesa;
    salirBatalla();
    // 0.9 · al vencer por primera vez al jefe final (nivel 110): pantalla final con créditos; luego se sigue jugando libremente
    if (gano && N && N.final && perfil.final && !perfil.final.visto) { perfil.final = { visto: true, fecha: Date.now() }; await guardar(); pantalla = 'final'; historial = ['inicio']; return pintar({ primeraVez: true }); }
    if (v === 'repetir') return empezarBatalla(nivelActual);
    if (v === 'siguiente') { nivelActual = r.siguiente; nivelElegido = r.siguiente; mazoTemp = null; pantalla = 'mazo'; historial = ['inicio', 'mundos', 'mapa']; return pintar(r.siguiente); }
    pantalla = 'mapa'; historial = ['inicio', 'mundos']; pintar();
  }
  // Pausa (layout_pausa): continuar, reiniciar (en el infinito: «Terminar y cobrar»), vibración y salir.
  async function menuPausa() {
    if (!ctl || dialogoAbierto) return; ctl.pausar(true);
    const inf = nivelActual === 'infinito', L = LZ.crear('pausa', { fondo: false });
    const sup = inf && batalla ? batalla.resumen().oleadasSuperadas : 0, cobro = inf ? (C.pagoInfinito ? C.pagoInfinito(sup) : 0) * (infoBatalla.doble ? 2 : 1) : 0;
    L.texto('panel_titulo', 'Pausa').texto('boton_jugar_texto', 'Continuar').texto('boton_reintentar_texto', inf ? 'Terminar y cobrar' : 'Reiniciar').texto('boton_casa_texto', 'Salir');
    if (inf && L.el('boton_reintentar_texto')) Object.assign(L.el('boton_reintentar_texto').style, { fontSize: '32px', left: '858px', width: '300px', top: '488px' });
    if (inf) L.anadir({ id: 'cobro_txt', tipo: 'texto', texto: sup + ' oleadas superadas · +' + num(cobro) + ' monedas', x: 650, y: 280, w: 620, h: 30, fuente: 'Fredoka 700', tam: 24, color: '#FFD63F', contorno: '#1A0A2A 2px', alinear: 'centro' });
    L.ocultar('rapido_sonido').ocultar('rapido_musica').ocultar('boton_ajustes');
    const vib = () => { const si = !(perfil.ajustes && perfil.ajustes.vibracion === false); L.img('rapido_vibracion_icono', 'piezas/iconos/ui_icono_vibracion.png'); L.el('rapido_vibracion').classList.toggle('apagado', !si); };
    const dv = L.def('rapido_vibracion'); if (dv) for (const n of L.grupo('rapido_vibracion')) n.style.left = (parseFloat(n.style.left) + (960 - dv.w / 2 - dv.x)) + 'px';
    // sin «Ajustes» en la pausa: los botones se reparten en el hueco
    for (const [b, dy] of [['boton_casa', -125]]) for (const n of L.grupo(b)) n.style.top = (parseFloat(n.style.top) + dy) + 'px';
    const capa = capaLienzo(L, { alAtras: () => capa.cerrar('seguir') });
    L.clic('boton_jugar', () => capa.cerrar('seguir'), 'pausa-seguir').clic('boton_reintentar', () => capa.cerrar(inf ? 'cobrar' : 'reiniciar'), inf ? 'pausa-cobrar' : 'pausa-reiniciar').clic('boton_casa', () => capa.cerrar('salir'), 'pausa-salir')
      .clic('rapido_vibracion', async () => { perfil.ajustes = Object.assign({}, perfil.ajustes, { vibracion: perfil.ajustes && perfil.ajustes.vibracion === false }); await guardar(); vib(); vibrar(40); }, 'pausa-vibracion');
    vib();
    const v = await capa.promesa;
    if (v === 'cobrar' && batalla) return terminarBatalla(batalla.resumen(), { cobrar: true });
    if (v === 'salir') { salirBatalla(); if (inf) { pantalla = 'inicio'; historial = []; return pintar(); } if (nivelActual === 'torre') { pantalla = 'torre'; historial = ['inicio', 'modos']; return pintar(); } pantalla = 'mapa'; historial = ['inicio', 'mundos']; return pintar(); }
    if (v === 'reiniciar') return empezarBatalla(nivelActual);
    if (ctl) ctl.pausar(false);
  }

  // ---------- colección (layout_coleccion) y detalle (layout_coleccion_detalle) ----------
  let filtroCol = null;
  function estadoMejora(id) {
    const c = perfil.coleccion[id], coste = PR.costeSubir(perfil, id);
    if (!coste) return { max: true, puede: false };
    const frag = c.fragmentos >= coste.fragmentos, mon = !coste.monedas || perfil.dinero >= coste.monedas;
    return { coste, frag, mon, puede: frag && mon, texto: coste.tipo === 'desbloquear' ? 'Desbloquear' : 'Mejorar' };
  }
  async function mejorarMonster(id) {
    const r = PR.mejorar(perfil, id); if (!r.ok) { toast(r.motivo); return false; }
    await guardar(); toast(r.tipo === 'desbloquear' ? '¡' + C.MONSTER[id].nombre + ' desbloqueado!' : C.MONSTER[id].nombre + ' sube a nivel ' + r.nivel); return true;
  }
  function coleccion(m) {
    const L = LZ.crear('coleccion').montar(m);
    cabecera(L, 'Colección');
    const tipos = [null, 'fuego', 'tierra', 'agua', 'planta', 'electrico'];
    tipos.forEach((t, k) => { const p = 'pestana_' + (k + 1); L.pieza(p, filtroCol === t ? 'ui_pestana_activa' : 'ui_pestana_inactiva'); L.clic(p, () => { filtroCol = t; pintar(); }, 'pestana-' + (t || 'todos')); });
    const ids = ordenMonster().filter(id => !filtroCol || C.MONSTER[id].tipo === filtroCol);
    repartirCartas(L, 'carta_', ids, 'c_', 'panel_rejilla');
    L.texto('contador_coleccion', PR.desbloqueados(perfil).length + ' / ' + ordenMonster().length + ' Monster');
    L.anadir({ id: 'boton_comparar', tipo: 'pieza', pieza: 'ui_boton_dorado_normal', '9slice': true, x: 1290, y: 136, w: 380, h: 70 });
    L.anadir({ id: 'boton_comparar_txt', tipo: 'texto', texto: 'Comparar Monster', x: 1290, y: 153, w: 380, h: 36, fuente: 'Titan One', tam: 30, color: '#FFF6E5', contorno: '#1A0A2A 3px', alinear: 'centro' });
    L.clic('boton_comparar', () => ir('comparador'), 'btn-comparar');
    for (const id of ids) {
      const p = 'c_' + id, c = perfil.coleccion[id], e = estadoMejora(id), bloq = !c.desbloqueado;
      rellenarCarta(L, p, id, { bloqueada: bloq });
      const fd = L.def(p + '_frag_fondo'), need = e.coste ? e.coste.fragmentos : 1;
      L.pieza(p + '_frag_relleno', e.frag ? 'ui_barra_relleno_verde' : 'ui_barra_relleno_morado');
      if (fd) L.ancho(p + '_frag_relleno', e.max ? fd.w - 8 : Math.max(22, (fd.w - 8) * Math.min(1, c.fragmentos / need)));
      L.texto(p + '_frag_txt', e.max ? 'Máx.' : c.fragmentos + '/' + need);
      L.texto(p + '_mejorar_texto', e.max ? 'Máximo' : e.texto); L.desactivar(p + '_mejorar', !e.puede);
      L.clic(p + '_mejorar', async ev => { ev.stopPropagation(); if (!e.puede) return toast(e.max ? 'Nivel máximo' : !e.frag ? 'Faltan ' + (need - c.fragmentos) + ' fragmentos' : 'Faltan ' + (e.coste.monedas - perfil.dinero) + ' monedas'); if (await mejorarMonster(id)) pintar(); }, 'mejorar-' + id);
      L.clic(p, () => detalle(id), 'col-' + id);
    }
  }
  const textoAlcance = d => d.rol === 'apoyo' ? '—' : d.alcance >= 9 ? 'Todo el carril' : Math.round(d.alcance) + (Math.round(d.alcance) === 1 ? ' casilla' : ' casillas');
  async function animarAtlas(cont, base, { fps = 12, bucle = false, evento = null, alEvento, w, h, id } = {}) {
    try {
      const atlas = await (await fetch(base + '.json')).json(), img = new Image(); img.src = base + '.png'; await img.decode();
      const nombres = Object.keys(atlas.frames).sort(), f0 = atlas.frames[nombres[0]].sourceSize || atlas.frames[nombres[0]].frame;
      const cv = el('canvas', { width: f0.w, height: f0.h, class: 'atlas-anim', id }); if (w) Object.assign(cv.style, { width: w + 'px', height: h + 'px' }); cont.append(cv);
      const ctx = cv.getContext('2d');
      for (let i = 0; cv.isConnected || i === 0; i = bucle ? (i + 1) % nombres.length : i + 1) {
        if (!bucle && i >= nombres.length) break;
        const fr = atlas.frames[nombres[i]], f = fr.frame, s = fr.spriteSourceSize || { x: 0, y: 0 };
        ctx.clearRect(0, 0, cv.width, cv.height); ctx.drawImage(img, f.x, f.y, f.w, f.h, s.x, s.y, f.w, f.h);
        if (i === evento && alEvento) alEvento();
        await espera(1000 / fps);
      }
      return cv;
    } catch (_) { return null; }
  }
  async function detalle(id) {
    const d = C.MONSTER[id], c = perfil.coleccion[id], mj = C.MEJORA_POR_NIVEL, n = c.nivel;
    const L = LZ.crear('coleccion_detalle', { fondo: false });
    const k = campo => 1 + (mj[campo] || 0) * (n - 1);
    L.pieza('carta_grande', c.desbloqueado ? 'ui_carta_monster_' + d.tipo : 'ui_carta_monster_bloqueada');
    L.img('arte_grande', 'arte_personajes/monster_' + id + '.png'); L.el('arte_grande').classList.toggle('silueta', !c.desbloqueado);
    L.texto('carta_grande_nombre', d.nombre).texto('nivel_txt', n).img('tipo_icono', '05_iconos/icono_tipo_' + d.tipo + '.png');
    L.texto('nombre', d.nombre).texto('subtitulo', 'Tipo ' + C.TIPOS[d.tipo].nombre + ' · ' + C.ROLES[d.rol] + ' · ' + C.RAREZAS[d.rareza].nombre);
    const frases = d.texto.match(/[^.]+\.?/g) || [d.texto]; L.texto('descripcion_1', (frases[0] || '').trim()).texto('descripcion_2', frases.slice(1).join(' ').trim());
    const todos = Object.values(C.MONSTER), dps = x => x.danio ? x.danio / x.cadencia : 0;
    const stats = [
      { n: 'Vida', v: num(d.pv * k('pv')), f: d.pv / Math.max(...todos.map(x => x.pv)), mas: '+' + num(d.pv * mj.pv) },
      d.genera && !d.danio ? { n: 'Energía', v: Math.round(d.genera * k('otros')) + ' / ' + d.cadaGenera + ' s', f: d.genera / 30, mas: '+' + Math.round(d.genera * mj.otros) }
        : { n: 'Ataque', v: decimal(dps(d) * k('danio')) + ' / s', f: dps(d) / Math.max(...todos.map(dps)), mas: '+' + decimal(dps(d) * mj.danio) },
      { n: 'Alcance', v: textoAlcance(d), f: d.rol === 'apoyo' ? 0 : Math.min(1, d.alcance / 9), mas: '' },
      { n: 'Recarga', v: decimal(d.recarga) + ' s', f: 1 - d.recarga / 25, mas: '' }];
    stats.forEach((s, i) => { const p = 'stat_' + (i + 1), fd = L.def(p + '_fondo'); L.texto(p + '_nombre', s.n).texto(p + '_valor', s.v); if (L.el(p + '_mejora')) L.texto(p + '_mejora', c.desbloqueado && n < C.NIVEL_MAX ? s.mas : ''); else if (s.mas && c.desbloqueado) L.anadir({ id: p + '_mejora', tipo: 'texto', texto: s.mas, x: 1610, y: fd.y + 6, w: 60, h: 22, fuente: 'Fredoka 700', tam: 28, color: '#78E678', alinear: 'izquierda' });
      if (fd) L.ancho(p + '_relleno', Math.max(22, (fd.w - 8) * Math.max(0.05, Math.min(1, s.f)))); });
    L.texto('coste_txt', 'Coste ' + d.coste);
    const pintarMejora = () => {
      const e = estadoMejora(id), need = e.coste ? e.coste.fragmentos : 1, fd = L.def('mejora_frag_fondo');
      L.texto('mejora_titulo', e.max ? 'Nivel máximo' : e.coste.tipo === 'desbloquear' ? 'Desbloquear a ' + d.nombre : 'Mejorar a nivel ' + (c.nivel + 1));
      L.texto('mejora_frag_txt', e.max ? '—' : c.fragmentos + ' / ' + need); if (fd) L.ancho('mejora_frag_relleno', Math.max(22, (fd.w - 8) * (e.max ? 1 : Math.min(1, c.fragmentos / need))));
      L.pieza('mejora_frag_relleno', e.frag || e.max ? 'ui_barra_relleno_verde' : 'ui_barra_relleno_morado');
      const mon = e.coste && e.coste.monedas; L.texto('boton_mejorar_texto', '').texto('boton_mejorar_txt', e.max ? 'Máximo' : e.texto + (mon ? ' · ' + num(mon) : '')); L.ocultar('boton_mejorar_moneda', !mon);
      L.texto('mejora_falta', e.max ? '' : !e.frag ? 'Faltan ' + (need - c.fragmentos) + ' fragmentos' : !e.mon ? 'Faltan ' + num(e.coste.monedas - perfil.dinero) + ' monedas' : '¡Listo para mejorar!');
      L.desactivar('boton_mejorar', !e.puede);
    };
    L.ocultar('vista_1').ocultar('vista_3'); const v2 = L.def('vista_2'), va = L.def('vista_animacion'); L.ocultar('vista_2');
    const capa = capaLienzo(L); L.nodo.id = 'detalle-' + id;
    L.clic('boton_cerrar', () => capa.cerrar(), 'detalle-cerrar');
    L.clic('boton_mejorar', async () => { if (await mejorarMonster(id)) { capa.cerrar(); pintar(); detalle(id); } }, 'detalle-mejorar');
    const ev = PR.costeEvolucionar(perfil, id);
    if (ev && ev.a) {
      const dest = C.MONSTER[ev.a];
      L.anadir({ id: 'boton_evolucionar', tipo: 'pieza', pieza: ev.ok ? 'ui_boton_dorado_normal' : 'ui_boton_secundario_normal', '9slice': true, x: 200, y: 980, w: 520, h: 80 });
      L.anadir({ id: 'boton_evolucionar_txt', tipo: 'texto', texto: ev.ok ? ('Evolucionar a ' + dest.nombre + ' · ' + ev.fragmentos + ' frag.') : ('Evoluciona a ' + dest.nombre + ' (nv. ' + ev.nivelMin + ' y ' + ev.fragmentos + ' frag.)'), x: 200, y: 1000, w: 520, h: 40, fuente: 'Titan One', tam: 26, color: '#FFF6E5', contorno: '#1A0A2A 3px', alinear: 'centro' });
      L.clic('boton_evolucionar', async () => {
        const r = PR.evolucionar(perfil, id); if (!r.ok) return toast(r.motivo === 'nivel' ? ('Sube al nivel ' + ev.nivelMin) : r.motivo === 'fragmentos' ? ('Faltan fragmentos') : 'No se puede evolucionar');
        await guardar(); toast(r.ya ? (dest.nombre + ' recibe fragmentos') : ('¡' + dest.nombre + ' desbloqueado!')); capa.cerrar(); pintar(); detalle(r.a || id);
      }, 'detalle-evolucionar');
    }
    if (d.habilidad) {   // 0.5.1 · habilidad especial bien explicada: botón que cambia las estadísticas por la ficha de la habilidad
      const ficha = fichaHabilidad(id, c.desbloqueado ? n : 1); ficha.hidden = true; L.nodo.append(ficha);
      L.anadir({ id: 'boton_habilidad', tipo: 'pieza', pieza: 'ui_boton_secundario_normal', '9slice': true, x: 1150, y: 700, w: 530, h: 80 });
      L.anadir({ id: 'boton_habilidad_icono', tipo: 'imagen', recurso: 'iconos/icono_habilidad_especial.png', x: 1166, y: 708, w: 64, h: 64 });
      L.anadir({ id: 'boton_habilidad_txt', tipo: 'texto', texto: 'Habilidad: ' + d.habilidad.nombre, x: 1236, y: 722, w: 430, h: 36, fuente: 'Titan One', tam: 28, color: '#FFF6E5', contorno: '#1A0A2A 3px', alinear: 'centro' });
      const ocultables = ['descripcion_1', 'descripcion_2', 'coste_icono', 'coste_txt'].concat(...[1, 2, 3, 4].map(i => ['nombre', 'fondo', 'relleno', 'valor', 'mejora'].map(x => 'stat_' + i + '_' + x)));
      L.clic('boton_habilidad', () => { ficha.hidden = !ficha.hidden; ocultables.forEach(x => { if (L.el(x)) L.el(x).style.visibility = ficha.hidden ? '' : 'hidden'; });
        L.texto('boton_habilidad_txt', ficha.hidden ? 'Habilidad: ' + d.habilidad.nombre : 'Ver estadísticas'); }, 'detalle-habilidad');
    }
    pintarMejora();
    if (va && v2) { const caja = el('div', { class: 'l-anim', style: 'left:' + (va.x + va.w / 2 - 100) + 'px;top:' + (va.y) + 'px;width:200px;height:200px' }); L.nodo.append(caja);
      animarAtlas(caja, 'img/monster/monster_' + id + '_reposo', { bucle: true, w: 200, h: 200, id: 'detalle-anim' }); }
    await capa.promesa; pintar();
  }

  // ---------- 0.5.1 · habilidad especial explicada (icono, qué hace, números por nivel y evolución) ----------
  const pct = f => Math.round(f * 100) + ' %';
  function queHace(h) {
    const fl = h.filas ? (h.filas === 1 ? ' y en los carriles de al lado' : ' y en ' + h.filas + ' carriles a cada lado') : '';
    switch (h.efecto) {
      case 'dano_carril': return 'Daña a todos los aliens de su carril' + fl + '.';
      case 'dano_todos': return 'Daña a todos los aliens del campo, estén donde estén.';
      case 'dano_suelo': return 'Daña a todos los aliens que van por el suelo (no a los voladores).';
      case 'dano_aire': return 'Daña a todos los voladores del campo y a los aliens de su carril.';
      case 'lento_carril': return 'Ralentiza a los aliens de su carril' + fl + ' durante un rato.';
      case 'baba_carril': return 'Daña y ralentiza a los aliens de su carril' + fl + '.';
      case 'parar_carril': return 'Deja quietos a los aliens de su carril' + fl + ' (a los jefes, la mitad de tiempo).';
      case 'cura_todos': return 'Cura a todos tus Monster colocados.';
      case 'cura_zona': return 'Cura a los Monster que tiene alrededor (1 casilla).';
      case 'cura_carril': return 'Cura a los Monster de su carril.';
      case 'dano_mordedores': return 'Daña a todos los aliens que están mordiendo a un Monster.';
      case 'picos': return 'Daña a los aliens que muerden y protege a los Monster de alrededor.';
      case 'escudo': return 'Protege a los Monster de su zona: reciben menos daño durante un rato.';
      case 'energia': return 'Te da energía al momento para colocar más Monster.';
      default: return h.texto || '';
    }
  }
  // Filas de números de una habilidad (ya escalada al nivel)
  function numerosHab(h) {
    const f = [];
    if (h.danio) f.push(['Daño', String(h.danio)]);
    if (h.cura) f.push(['Curación', pct(h.cura) + ' de la vida']);
    if (h.energia) f.push(['Energía', '+' + h.energia]);
    if (h.efecto === 'lento_carril' || h.efecto === 'baba_carril') f.push(['Ralentiza', pct(1 - (h.factor || 0.5))]);
    if (h.efecto === 'escudo' || h.efecto === 'picos') f.push(['Menos daño', pct(1 - (h.factor || 0.4))]);
    if (h.duracion || /lento|baba|parar|escudo|picos/.test(h.efecto)) f.push(['Duración', decimal(h.duracion || (h.efecto === 'parar_carril' ? 2 : h.efecto === 'escudo' || h.efecto === 'picos' ? 5 : 4)) + ' s']);
    f.push(['Recarga', h.carga + ' s']);
    return f;
  }
  function fichaHabilidad(id, nivel) {
    const d = C.MONSTER[id], h = C.habilidadEnNivel(id, nivel), max = C.NIVEL_MAX, sig = Math.min(max, nivel + 1), hs = C.habilidadEnNivel(id, sig), hm = C.habilidadEnNivel(id, max);
    const tabla = el('table', { class: 'hab-tabla' }, el('tr', {}, el('th', { text: '' }), el('th', { text: 'Nivel ' + nivel + ' (ahora)' }), nivel < max ? el('th', { text: 'Nivel ' + sig }) : null, nivel < max - 1 ? el('th', { text: 'Nivel ' + max }) : null),
      ...numerosHab(h).map(([k, v], i) => { const v2 = numerosHab(hs)[i][1], v3 = numerosHab(hm)[i][1];
        return el('tr', {}, el('td', { text: k }), el('td', { text: v }), nivel < max ? el('td', { class: v2 !== v ? 'sube' : '', text: v2 }) : null, nivel < max - 1 ? el('td', { class: v3 !== v ? 'sube' : '', text: v3 }) : null); }));
    const mj = C.MEJORA_POR_NIVEL, mejora = h.danio || h.energia ? 'Cada nivel del Monster sube su ' + (h.danio ? 'daño' : 'energía') + ' un ' + Math.round(mj.habilidad * 100) + ' %.' : h.cura ? 'Cada nivel del Monster sube su curación un ' + Math.round(mj.habilidadCura * 100) + ' %.' : 'Subir de nivel mejora la vida y el ataque del Monster; esta habilidad dura y protege igual.';
    const evo = C.EVOLUCIONES[id], dest = evo && C.MONSTER[evo.a], hd = dest && dest.habilidad && C.habilidadEnNivel(evo.a, 1);
    return el('div', { class: 'hab-ficha', id: 'hab-ficha' },
      el('div', { class: 'hab-cab' }, el('img', { src: 'img/iconos/icono_habilidad_especial.png', alt: '' }), el('div', {}, el('h3', { text: h.nombre }), el('p', { text: 'Se carga sola en ' + h.carga + ' s. Cuando el Monster brille, tócalo para lanzarla.' }))),
      el('p', { class: 'hab-que', text: queHace(h) + (h.texto && queHace(h) !== h.texto ? ' ' + h.texto : '') }),
      tabla, el('p', { class: 'hab-mejora', text: mejora + ' La recarga no cambia.' }),
      hd ? el('p', { class: 'hab-evo', text: 'Al evolucionar a ' + dest.nombre + ' (nivel ' + evo.nivelMin + '): «' + hd.nombre + '» — ' + queHace(hd) + ' ' + numerosHab(hd).map(([k, v]) => k + ' ' + v).join(' · ') + '.' })
        : el('p', { class: 'hab-evo', text: 'Es su forma final: no evoluciona más.' }));
  }

  // ---------- 0.5.1 · comparador de Monster (Colección): dos Monster lado a lado, al nivel que elijas ----------
  const comp = { a: null, b: null, na: 0, nb: 0 };
  const VA_BIEN = { distancia: 'Voladores y aliens lentos (dispara desde lejos)', area: 'Grupos: Enjambre, Mini y Gruñón (daña a varios)', cuerpo: 'Blindado, Casco duro y jefes (mucho daño de cerca)',
    muro: 'Rápido, Saltador y Gruñón (los frena)', control: 'Rápido, Saltador y Saltacarril (los para)', apoyo: 'Todo el equipo (energía o curación)' };
  function statsMonster(id, n) {
    const d = C.MONSTER[id], mj = C.MEJORA_POR_NIVEL, k = c => 1 + (mj[c] || 0) * (n - 1), h = C.habilidadEnNivel(id, n);
    const vuela = (C.ATACAN_VOLADORES || []).includes(d.rol) || (h && h.efecto === 'dano_aire');
    const cuidado = Object.values(C.ALIENS).filter(a => a.contra && a.contra[d.rol]).map(a => a.nombre.replace(/ \(jefe\)/, ''));
    return { d, h, vida: d.pv * k('pv'), dps: d.danio ? d.danio * k('danio') / d.cadencia : 0, golpe: d.danio ? d.danio * k('danio') : 0, genera: d.genera ? d.genera * k('otros') / d.cadaGenera : 0,
      alcance: d.rol === 'apoyo' ? 0 : d.alcance, vel: d.danio ? 1 / d.cadencia : 0, coste: d.coste, recarga: d.recarga,
      bien: (VA_BIEN[d.rol] || '—') + (vuela && d.rol !== 'distancia' ? '; también voladores' : '') + (d.danio && d.danio * k('danio') / d.cadencia >= 22 ? '; jefes' : ''), cuidado: cuidado.length ? cuidado.join(', ') : 'Nadie en especial' };
  }
  async function elegirMonster(lado) {
    let elegido = null;
    const rej = el('div', { class: 'comp-elegir' }, ordenMonster().map(id => { const c = perfil.coleccion[id];
      return el('button', { class: 'comp-op' + (c.desbloqueado ? '' : ' bloq'), id: 'comp-op-' + id, onclick: () => { elegido = id; const b = $('#dlg-cancelar'); if (b) b.click(); } },
        el('img', { src: 'img/personajes/monster_' + id + '.png', alt: '' }), el('span', { text: C.MONSTER[id].nombre })); }));
    await dialogo({ titulo: 'Elige un Monster', contenido: rej, botones: [{ texto: 'Cancelar', valor: null, id: 'dlg-cancelar' }], clase: 'dlg-ancho' });
    if (elegido) { comp[lado] = elegido; comp['n' + lado] = Math.max(1, perfil.coleccion[elegido].nivel || 1); }
    pintar();
  }
  function comparador(m, arg) {
    const L = LZ.crear('coleccion', { omitir: ['carta', 'pestana_1', 'pestana_2', 'pestana_3', 'pestana_4', 'pestana_5', 'pestana_6', 'contador_coleccion'] }).montar(m);
    cabecera(L, 'Comparador');
    const des = ordenMonster().filter(id => perfil.coleccion[id].desbloqueado);
    if (arg && C.MONSTER[arg]) { comp.a = arg; comp.na = Math.max(1, perfil.coleccion[arg].nivel || 1); }
    if (!comp.a) { comp.a = des[0] || 'gotin'; comp.na = Math.max(1, perfil.coleccion[comp.a].nivel || 1); }
    if (!comp.b) { comp.b = des.find(x => x !== comp.a) || 'rocalo'; comp.nb = Math.max(1, perfil.coleccion[comp.b].nivel || 1); }
    const A = statsMonster(comp.a, comp.na), B = statsMonster(comp.b, comp.nb);
    const tarjeta = lado => { const id = comp[lado], d = C.MONSTER[id], n = comp['n' + lado];
      return el('div', { class: 'comp-tarjeta tipo-' + d.tipo, id: 'comp-' + lado },
        el('img', { class: 'comp-arte', src: 'img/personajes/monster_' + id + '.png', alt: '' }),
        el('h3', { text: d.nombre }), el('p', { text: C.TIPOS[d.tipo].nombre + ' · ' + C.RAREZAS[d.rareza].nombre }),
        el('div', { class: 'comp-nivel' }, el('button', { class: 'btn', id: 'comp-' + lado + '-menos', text: '−', disabled: n <= 1, onclick: () => { comp['n' + lado] = n - 1; pintar(); } }),
          el('b', { id: 'comp-' + lado + '-nivel', text: 'Nivel ' + n }), el('button', { class: 'btn', id: 'comp-' + lado + '-mas', text: '+', disabled: n >= C.NIVEL_MAX, onclick: () => { comp['n' + lado] = n + 1; pintar(); } })),
        el('button', { class: 'btn principal', id: 'comp-' + lado + '-cambiar', text: 'Cambiar', onclick: () => elegirMonster(lado) })); };
    // [nombre, valor A, valor B, número A, número B, mayorEsMejor]
    const filas = [
      ['Vida', num(A.vida), num(B.vida), A.vida, B.vida, true],
      ['Daño por segundo', A.dps ? decimal(A.dps) : '—', B.dps ? decimal(B.dps) : '—', A.dps, B.dps, true],
      ['Daño por golpe', A.golpe ? num(A.golpe) : '—', B.golpe ? num(B.golpe) : '—', A.golpe, B.golpe, true],
      ['Alcance', textoAlcance(A.d), textoAlcance(B.d), A.alcance, B.alcance, true],
      ['Velocidad de ataque', A.vel ? decimal(A.vel) + ' golpes/s' : '—', B.vel ? decimal(B.vel) + ' golpes/s' : '—', A.vel, B.vel, true],
      ['Energía que genera', A.genera ? decimal(A.genera * 10) + ' / 10 s' : '—', B.genera ? decimal(B.genera * 10) + ' / 10 s' : '—', A.genera, B.genera, true],
      ['Coste', String(A.coste), String(B.coste), A.coste, B.coste, false],
      ['Recarga', decimal(A.recarga) + ' s', decimal(B.recarga) + ' s', A.recarga, B.recarga, false],
      ['Tipo', C.TIPOS[A.d.tipo].nombre, C.TIPOS[B.d.tipo].nombre],
      ['Rol', C.ROLES[A.d.rol], C.ROLES[B.d.rol]],
      ['Habilidad', A.h ? A.h.nombre + ' (' + numerosHab(A.h)[0].join(' ') + ')' : '—', B.h ? B.h.nombre + ' (' + numerosHab(B.h)[0].join(' ') + ')' : '—'],
      ['Va bien contra', A.bien, B.bien],
      ['Cuidado con', A.cuidado, B.cuidado]];
    const clase = (x, y, mas) => x === undefined || x === y ? '' : (mas ? x > y : x < y) ? 'mejor' : 'peor';
    const tabla = el('table', { class: 'comp-tabla', id: 'comp-tabla' }, ...filas.filter(f => f.length < 4 || f[3] || f[4]).map(f =>
      el('tr', {}, el('td', { class: clase(f[3], f[4], f[5]), text: f[1] }), el('th', { text: f[0] }), el('td', { class: clase(f[4], f[3], f[5]), text: f[2] }))));
    const zona = el('div', { class: 'comparador', id: 'comparador', style: 'left:44px;top:218px;width:1832px;height:836px' }, tarjeta('a'), el('div', { class: 'comp-centro rejilla-scroll' }, tabla,
      el('p', { class: 'comp-leyenda', text: 'Verde = mejor · rojo = peor. Cambia el nivel con − y + para comparar a cualquier nivel.' })), tarjeta('b'));
    L.nodo.append(zona);
  }

  // ---------- tienda (layout_tienda) y apertura (layout_tienda_apertura) ----------
  function sobres(m) {
    const L = LZ.crear('tienda').montar(m);
    cabecera(L, 'Tienda');
    pestanasTienda(L, 'sobres');   // sin ofertas ni monedas de pago: no hay pagos reales
    const dxB = L.def('sobre_bronce_comprar').x - L.def('sobre_plata_comprar').x;
    L.clonar('sobre_plata_moneda', 'sobre_bronce_moneda', dxB, 0).clonar('sobre_plata_precio', 'sobre_bronce_precio', dxB, 0);
    for (const cat of ['bronce', 'plata', 'oro']) if (!L.el('sobre_' + cat + '_falta')) L.clonar('sobre_legendario_falta', 'sobre_' + cat + '_falta', L.def('sobre_' + cat + '_comprar').x - L.def('sobre_legendario_comprar').x, 0);
    const repintar = () => {
      const gr = PR.sobreGratis(perfil);
      for (const [cat, s] of Object.entries(C.SOBRES)) {
        const p = 'sobre_' + cat, gratis = cat === gr.sobre && gr.disponible, falta = s.precio - perfil.dinero;
        L.texto(p + '_nombre', 'Sobre ' + (cat === 'legendario' ? 'legendario' : 'de ' + s.nombre.toLowerCase())).texto(p + '_contenido', s.contenido || s.cartas + ' cartas');
        L.ocultar(p + '_moneda', gratis).ocultar(p + '_precio', gratis).texto(p + '_precio', num(s.precio)).texto(p + '_comprar_texto', gratis ? '¡Gratis!' : '');
        L.pieza(p + '_comprar', gratis ? 'ui_boton_primario_normal' : 'ui_boton_dorado_normal'); L.desactivar(p + '_comprar', !gratis && falta > 0);
        L.texto(p + '_falta', !gratis && falta > 0 ? 'Te faltan ' + num(falta) : '');
        L.el(p + '_comprar').id = gratis ? 'sobre-gratis' : 'comprar-' + cat;
      }
      L.ocultar('sobre_bronce_gratis', !gr.disponible).texto('sobre_bronce_gratis_txt', '1 gratis');
      L.texto('sobre_bronce_tiempo', gr.disponible ? 'Sobre gratis disponible' : 'Gratis en ' + tiempoTexto(gr.faltaMs));
      L.el('sobre_bronce_tiempo').id = 'sobre-gratis-tiempo';
      contadores(L);
    };
    for (const cat of Object.keys(C.SOBRES)) L.clic('sobre_' + cat + '_comprar', () => { const gr = PR.sobreGratis(perfil); comprarSobre(cat, cat === gr.sobre && gr.disponible); });
    repintar();
    const t = setInterval(() => { if (pantalla === 'sobres' && !dialogoAbierto) repintar(); }, 1000); limpiezas.push(() => clearInterval(t));
  }
  // Objetos de la tienda (0.5): habilidades globales que se gastan (Reanimar, Doble recompensa). Solo monedas del juego.
  // 0.5.1 · pestañas de la tienda: Sobres · Objetos · Núcleos · Mi inventario (la 4.ª se añade al layout de Camachin, que trae 3)
  const PESTANAS_TIENDA = [['sobres', 'Sobres'], ['objetos', 'Objetos'], ['nucleos', 'Núcleos'], ['inventario', 'Mi inventario']];
  function pestanasTienda(L, activa) {
    if (!L.el('pestana_4')) { L.anadir({ id: 'pestana_4', tipo: 'pieza', pieza: 'ui_pestana_inactiva', '9slice': true, x: 694, y: 140, w: 260, h: 64 }, 'panel');
      L.anadir({ id: 'pestana_4_txt', tipo: 'texto', texto: '', x: 708, y: 160, w: 232, h: 28, fuente: 'Titan One', tam: 26, color: '#FFF6E5', contorno: '#1A0A2A 3px', alinear: 'centro' }, 'panel'); }
    PESTANAS_TIENDA.forEach(([id, txt], i) => { const p = 'pestana_' + (i + 1); L.ocultar(p, false).texto(p + '_txt', txt).pieza(p, id === activa ? 'ui_pestana_activa' : 'ui_pestana_inactiva');
      L.clic(p, () => { if (pantalla !== id) { pantalla = id; pintar(); } }, 'tab-' + id); });
  }
  // Objetos de la tienda (0.5 + 0.5.1): se gastan al usarlos (Reanimar, Doble recompensa, Muro de emergencia, Refuerzos). Solo monedas del juego.
  function objetos(m) {
    const L = LZ.crear('tienda', { omitir: ['sobre_bronce', 'sobre_plata', 'sobre_oro', 'sobre_legendario'] }).montar(m);
    cabecera(L, 'Tienda'); pestanasTienda(L, 'objetos');
    const lista = PR.estadoGlobales(perfil).filter(x => x.tienda), n = lista.length, gap = 30, W = Math.floor((1760 - gap * (n - 1)) / n), Y = 250;
    lista.forEach((x, k) => {
      const X = 80 + k * (W + gap), p = 'obj_' + x.id, ic = Math.min(220, W - 120);
      L.anadir({ id: p, tipo: 'pieza', pieza: 'ui_panel_claro', '9slice': true, x: X, y: Y, w: W, h: 780 });
      L.anadir({ id: p + '_nombre', tipo: 'texto', texto: x.nombre, x: X + 10, y: Y + 30, w: W - 20, h: 50, fuente: 'Titan One', tam: n > 2 ? 34 : 44, color: '#FFF6E5', contorno: '#1A0A2A 3px', alinear: 'centro' });
      L.anadir({ id: p + '_icono', tipo: 'imagen', recurso: 'img/iconos/hab_' + x.id + '.png', x: X + (W - ic) / 2, y: Y + 100, w: ic, h: ic });
      L.anadir({ id: p + '_texto', tipo: 'texto', texto: x.texto, x: X + 26, y: Y + 350, w: W - 52, h: 150, maxAncho: W - 52, fuente: 'Fredoka 700', tam: n > 2 ? 25 : 28, color: '#FFF6E5', alinear: 'centro' });
      L.anadir({ id: p + '_tienes', tipo: 'texto', texto: 'Tienes ' + x.cantidad, x: X, y: Y + 520, w: W, h: 40, fuente: 'Titan One', tam: 34, color: '#7CD13B', contorno: '#1A0A2A 3px', alinear: 'centro' });
      const bw = Math.min(340, W - 60), bx = X + (W - bw) / 2;
      L.anadir({ id: p + '_comprar', tipo: 'pieza', pieza: 'ui_boton_dorado_normal', '9slice': true, x: bx, y: Y + 600, w: bw, h: 110 });
      L.anadir({ id: p + '_comprar_moneda', tipo: 'imagen', recurso: '05_iconos/icono_moneda.png', x: bx + 26, y: Y + 625, w: 60, h: 60 });
      L.anadir({ id: p + '_comprar_texto', tipo: 'texto', texto: num(x.precio), x: bx + 86, y: Y + 630, w: bw - 110, h: 48, fuente: 'Titan One', tam: 40, color: '#FFF6E5', contorno: '#1A0A2A 3px', alinear: 'centro' });
      L.desactivar(p + '_comprar', perfil.dinero < x.precio);
      L.clic(p + '_comprar', async () => { const r = PR.comprarObjeto(perfil, x.id); if (!r.ok) return toast(r.motivo); await guardar(); toast('¡' + x.nombre + '! Ahora tienes ' + r.cantidad + '. Actívala en la pre-batalla.'); pintar(); }, 'comprar-objeto-' + x.id);
    });
    contadores(L);
  }
  // 0.5.1 · Tienda de Núcleos: fragmentos de 3 Monster que cambian cada día; 1/2/4 núcleos por fragmento (común/raro/épico), máx. 20 por Monster y día
  function nucleos(m) {
    const L = LZ.crear('tienda', { omitir: ['sobre_bronce', 'sobre_plata', 'sobre_oro', 'sobre_legendario'] }).montar(m);
    cabecera(L, 'Tienda'); pestanasTienda(L, 'nucleos');
    const t = PR.tiendaNucleos(perfil), Y = 300, W = 540, gap = 40, x0 = 960 - (t.ofertas.length * W + (t.ofertas.length - 1) * gap) / 2;
    L.anadir({ id: 'nuc_titulo', tipo: 'texto', texto: 'Fragmentos del día · se renuevan en ' + tiempoTexto(t.msRestantes), x: 80, y: 222, w: 1100, h: 44, fuente: 'Titan One', tam: 32, color: '#FFF6E5', contorno: '#1A0A2A 3px', alinear: 'izquierda' });
    L.anadir({ id: 'nuc_saldo_icono', tipo: 'imagen', recurso: 'iconos/icono_nucleo.png', x: 1460, y: 214, w: 60, h: 60 });
    L.anadir({ id: 'nuc_saldo', tipo: 'texto', texto: num(t.nucleos) + ' núcleos', x: 1525, y: 224, w: 320, h: 44, fuente: 'Titan One', tam: 34, color: '#9CFF6A', contorno: '#1A0A2A 3px', alinear: 'izquierda' });
    t.ofertas.forEach((o, k) => {
      const X = x0 + k * (W + gap), p = 'nuc_' + o.id, d = C.MONSTER[o.id], RZ = C.RAREZAS[o.rareza];
      L.anadir({ id: p, tipo: 'pieza', pieza: 'ui_panel_claro', '9slice': true, x: X, y: Y, w: W, h: 720 });
      L.anadir({ id: p + '_carta', tipo: 'pieza', pieza: 'ui_carta_monster_' + d.tipo, '9slice': true, x: X + 150, y: Y + 30, w: 240, h: 290 });
      L.anadir({ id: p + '_arte', tipo: 'imagen', recurso: 'arte_personajes/monster_' + o.id + '.png', x: X + 160, y: Y + 50, w: 220, h: 220 });
      L.anadir({ id: p + '_nombre', tipo: 'texto', texto: d.nombre, x: X, y: Y + 335, w: W, h: 46, fuente: 'Titan One', tam: 38, color: '#FFF6E5', contorno: '#1A0A2A 3px', alinear: 'centro' });
      L.anadir({ id: p + '_rareza', tipo: 'texto', texto: RZ.nombre + ' · ' + o.precio + (o.precio === 1 ? ' núcleo' : ' núcleos') + ' por fragmento', x: X, y: Y + 388, w: W, h: 30, fuente: 'Fredoka 700', tam: 24, color: RZ.color, contorno: '#1A0A2A 2px', alinear: 'centro' });
      L.anadir({ id: p + '_estado', tipo: 'texto', texto: (o.desbloqueado ? 'Nivel ' + o.nivel + ' · ' : 'Bloqueado · ') + 'tienes ' + o.fragmentos + ' fragmentos', x: X, y: Y + 428, w: W, h: 30, fuente: 'Fredoka 700', tam: 24, color: '#FFF6E5', alinear: 'centro' });
      L.anadir({ id: p + '_hoy', tipo: 'texto', texto: 'Hoy: ' + o.comprados + ' / ' + t.max, x: X, y: Y + 468, w: W, h: 34, fuente: 'Titan One', tam: 28, color: o.quedan ? '#FFD63F' : '#FF8A7A', contorno: '#1A0A2A 3px', alinear: 'centro' });
      [[1, 'x1'], [5, 'x5'], [o.quedan, 'max']].forEach(([n, suf], j) => {
        const q = Math.max(1, Math.min(n, o.quedan || 1)), bw = 150, bx = X + 30 + j * (bw + 15), b = p + '_c' + suf;
        L.anadir({ id: b, tipo: 'pieza', pieza: 'ui_boton_dorado_normal', '9slice': true, x: bx, y: Y + 530, w: bw, h: 150 });
        L.anadir({ id: b + '_txt', tipo: 'texto', texto: (suf === 'max' ? 'Máx. ' : '+') + q, x: bx, y: Y + 548, w: bw, h: 40, fuente: 'Titan One', tam: suf === 'max' ? 27 : 32, color: '#FFF6E5', contorno: '#1A0A2A 3px', alinear: 'centro' });
        L.anadir({ id: b + '_icono', tipo: 'imagen', recurso: 'iconos/icono_nucleo.png', x: bx + 22, y: Y + 600, w: 50, h: 50 });
        L.anadir({ id: b + '_precio', tipo: 'texto', texto: String(q * o.precio), x: bx + 72, y: Y + 608, w: 70, h: 36, fuente: 'Titan One', tam: 30, color: '#FFF6E5', contorno: '#1A0A2A 3px', alinear: 'izquierda' });
        const puede = o.quedan > 0 && q <= o.quedan && perfil.nucleos >= q * o.precio && !(suf === 'x5' && o.quedan < 5);
        L.desactivar(b, !puede);
        L.clic(b, async () => { const r = PR.comprarConNucleos(perfil, o.id, q); if (!r.ok) return toast(r.motivo); await guardar(); if (g.MVASonido) g.MVASonido.efecto('ok'); toast('+' + r.n + ' fragmentos de ' + d.nombre + ' · −' + r.coste + ' núcleos'); pintar(); }, 'nucleos-' + o.id + '-' + suf);
      });
    });
    L.anadir({ id: 'nuc_pie', tipo: 'texto', texto: 'Consigue núcleos en el modo infinito, en la torre, en las misiones semanales, en los sobres, en el pase de batalla y con algunos códigos.', x: 80, y: 1030, w: 1760, h: 30, fuente: 'Fredoka 700', tam: 24, color: '#FFF6E5', alinear: 'centro' });
    contadores(L);
    const t2 = setInterval(() => { if (pantalla === 'nucleos' && !dialogoAbierto && PR.diaLocal() !== t.dia) pintar(); }, 30000); limpiezas.push(() => clearInterval(t2));
  }
  // 0.5.1 · Mi inventario: todo lo que tienes (recursos, objetos, habilidades globales, fragmentos por Monster, pase y códigos)
  function inventario(m) {
    const L = LZ.crear('tienda', { omitir: ['sobre_bronce', 'sobre_plata', 'sobre_oro', 'sobre_legendario'] }).montar(m);
    cabecera(L, 'Tienda'); pestanasTienda(L, 'inventario');
    const inv = PR.inventario(perfil);
    const zona = el('div', { class: 'inventario rejilla-scroll', id: 'inventario', style: 'left:60px;top:226px;width:1800px;height:820px' });
    const fila = (ic, nombre, valor, extra) => el('div', { class: 'inv-fila' }, ic ? el('img', { src: ic, alt: '' }) : el('span'), el('b', { text: nombre }), el('span', { class: 'inv-valor', text: valor }), extra ? el('small', { text: extra }) : null);
    const bloque = (titulo, hijos, id) => el('section', { class: 'inv-bloque', id }, el('h3', { text: titulo }), ...hijos);
    zona.append(
      bloque('Recursos', [fila('img/iconos/icono_moneda.png', 'Monedas', num(inv.dinero)), fila('img/iconos/icono_nucleo.png', 'Núcleos alien', num(inv.nucleos), 'Para la tienda de Núcleos'),
        fila('img/iconos/icono_fragmento.png', 'Fragmentos', num(inv.fragmentos), 'Suma de todos tus Monster'), fila('img/ui/ui_icono_alien.png', 'Monster', inv.monster + ' / ' + inv.totalMonster),
        fila('img/mapa/mapa_estrella_on.png', 'Estrellas', inv.estrellas + ' / ' + inv.estrellasMax)], 'inv-recursos'),
      bloque('Objetos (1 uso por partida)', inv.objetos.map(o => fila('img/iconos/hab_' + o.id + '.png', o.nombre, '×' + o.cantidad, o.texto)), 'inv-objetos'),
      bloque('Habilidades globales', inv.globales.map(x => fila('img/iconos/hab_' + x.id + '.png', x.nombre, x.desbloqueada ? 'Desbloqueada' : 'Nivel ' + x.nivel)), 'inv-globales'),
      bloque('Pase y códigos', [fila('img/ui/ui_icono_pase.png', 'Pase premium', inv.premium ? 'Activo' : 'No'), fila('img/iconos/icono_codigo.png', 'Códigos canjeados', inv.codigos.length ? inv.codigos.join(', ') : 'Ninguno'),
        fila('img/sobres/sobre_bronce.png', 'Sobre gratis', inv.sobreGratis.disponible ? '¡Disponible!' : 'En ' + tiempoTexto(inv.sobreGratis.faltaMs))], 'inv-pase'),
      bloque('Fragmentos por Monster', inv.fragmentosPor.length ? inv.fragmentosPor.map(x => fila('img/retratos/retrato_' + x.id + '.png', x.nombre, '×' + x.n)) : [el('p', { text: 'Aún no tienes fragmentos.' })], 'inv-fragmentos'));
    L.nodo.append(zona);
    contadores(L);
  }
  // Monta las cartas de un sobre (plantillas carta_1..3 de layout_tienda_apertura) en el lienzo L
  function cartasSobre(L, cartas) {
    const plantillas = { nuevo: 'carta_1', frag: 'carta_2', repe: 'carta_3' }, defs = {};
    for (const [k, p] of Object.entries(plantillas)) { const b = L.def(p), br = L.def(p + '_brillo'), ox = br ? Math.min(b.x, br.x) : b.x, oy = br ? Math.min(b.y, br.y) : b.y;
      defs[k] = L.defs.filter(d => d.id === p || d.id.startsWith(p + '_')).map(d => Object.assign({}, d, { x: d.x - ox, y: d.y - oy, sufijo: d.id.slice(p.length) })); }
    for (const p of ['carta_1', 'carta_2', 'carta_3', 'carta_4']) L.quitar(p);
    const n = cartas.length, porFila = n <= 5 ? n : Math.ceil(n / 2), filas = Math.ceil(n / porFila), esc = filas > 1 ? 0.62 : 1, celdaW = 300, celdaH = 340;
    const caja = el('div', { class: 'l-cartas', style: 'left:' + (960 - porFila * celdaW * esc / 2) + 'px;top:' + (filas > 1 ? 430 : 470) + 'px;transform:scale(' + esc + ')' }); L.nodo.append(caja);
    cartas.forEach((x, i) => {
      const tipo = x.tipo === 'monster' ? (x.nuevo ? 'nuevo' : 'repe') : 'frag', grupo = el('div', { class: 'carta-sale', id: 'carta-sobre-' + i, 'data-tipo': tipo, style: 'left:' + ((i % porFila) * celdaW) + 'px;top:' + (Math.floor(i / porFila) * celdaH) + 'px;animation-delay:' + (0.6 + i * 0.16) + 's' });
      const id = x.id, d = C.MONSTER[id];
      for (const df of defs[tipo]) {
        const dd = Object.assign({}, df), suf = dd.sufijo;
        if (suf === '' && tipo !== 'frag') dd.pieza = 'ui_carta_monster_' + d.tipo;
        if (/_(arte|retrato)$/.test(suf)) dd.recurso = 'arte_personajes/monster_' + id + '.png';
        if (suf === '_tipo') dd.recurso = '05_iconos/icono_tipo_' + d.tipo + '.png';
        if (suf === '_nombre') dd.texto = d.nombre;
        if (suf === '_nivel_txt') dd.texto = perfil.coleccion[id].nivel;
        if (suf === '_txt' && tipo === 'frag') dd.texto = '×' + x.n;
        if (suf === '_extra') dd.texto = tipo === 'frag' ? 'Fragmentos de ' + d.nombre : '+' + x.fragmentos + ' fragmentos';
        const nodo = LZ.nodo(dd); if (/_(arte|retrato)$/.test(suf)) nodo.classList.add('arte-carta'); grupo.append(nodo);
      }
      caja.append(grupo);
    });
  }
  async function comprarSobre(cat, gratis) {
    const r = gratis ? PR.abrirSobreGratis(perfil) : PR.abrirSobre(perfil, cat); if (!r.ok) return toast(r.motivo);
    await guardar();
    const L = LZ.crear('tienda_apertura', { fondo: false }), s = C.SOBRES[cat];
    L.texto('titulo', '¡Sobre ' + (cat === 'legendario' ? 'legendario' : 'de ' + s.nombre.toLowerCase()) + '!' + (gratis ? ' (gratis)' : '') + (r.nucleos ? ' · +' + r.nucleos + ' núcleos' : ''));
    cartasSobre(L, r.cartas);
    // animación del sobre abriéndose en su hueco (fotograma de evento: se abre y salen las cartas)
    const hueco = L.def('sobre_abierto'); L.ocultar('sobre_abierto');
    const zona = el('div', { class: 'l-anim', style: 'left:' + hueco.x + 'px;top:' + hueco.y + 'px;width:' + hueco.w + 'px;height:' + hueco.h + 'px' }); L.nodo.insertBefore(zona, L.el('titulo'));
    const info = C.ARTE.animaciones['sobre_' + cat + '_apertura'] || {};
    const capa = capaLienzo(L); L.nodo.id = 'apertura';
    const puedeOtro = () => !gratis && perfil.dinero >= s.precio;
    L.texto('boton_otro_texto', 'Abrir otro').texto('boton_continuar_texto', 'Continuar').desactivar('boton_otro', !puedeOtro());
    L.clic('boton_otro', () => capa.cerrar('otro'), 'sobre-otro').clic('boton_continuar', () => capa.cerrar('ok'), 'sobre-ok');
    animarAtlas(zona, 'img/sobres/sobre_' + cat + '_apertura', { fps: info.fps || C.ARTE.fps, evento: info.evento, w: hueco.w, h: hueco.h, id: 'apertura-anim', alEvento: () => L.nodo.classList.add('abierto') })
      .then(() => L.nodo.classList.add('abierto'));
    const v = await capa.promesa; pintar();
    if (v === 'otro') comprarSobre(cat, false);
  }
  // Sobre del pase (0.5): apertura de verdad con sobre_pase_0..3 — se agita (0), se rasga (1-2), queda abierto (3) y salen las cartas.
  // Fases en data-fase del lienzo: agitar → abrir → abierto → cartas. Tocar en cualquier momento salta al final.
  async function mostrarSobrePase(res) {
    const L = LZ.crear('tienda_apertura', { fondo: false }), s = C.SOBRES[res.sobre] || { nombre: res.sobre };
    L.texto('titulo', '¡Sobre ' + (res.sobre === 'legendario' ? 'legendario' : 'de ' + String(s.nombre).toLowerCase()) + ' del pase!' + (res.nucleos ? ' · +' + res.nucleos + ' núcleos' : ''));
    cartasSobre(L, res.cartas || []);
    const hueco = L.def('sobre_abierto'); L.ocultar('sobre_abierto');
    const zona = el('div', { class: 'sobre-pase', id: 'sobre-pase', style: 'left:' + (hueco.x - 20) + 'px;top:' + (hueco.y - 10) + 'px;width:' + (hueco.w + 40) + 'px;height:' + (hueco.h + 40) + 'px' });
    const img = el('img', { alt: '', id: 'sobre-pase-img' }); zona.append(img); L.nodo.insertBefore(zona, L.el('titulo'));
    const capa = capaLienzo(L); L.nodo.id = 'apertura-pase'; L.nodo.classList.add('apertura-pase');
    L.ocultar('boton_otro'); L.texto('boton_continuar_texto', 'Continuar').clic('boton_continuar', () => capa.cerrar('ok'), 'sobre-ok');
    const foto = k => LZ.ponerSrc(img, { b: 'img/pase/sobre_pase_' + k, x2: true });
    const fase = f => { L.nodo.dataset.fase = f; zona.className = 'sobre-pase fase-' + f; };
    let saltar = false; zona.onclick = () => { saltar = true; };
    const pausa = ms => saltar ? Promise.resolve() : espera(ms);
    foto(0); fase('agitar'); await pausa(900);
    fase('abrir'); foto(1); await pausa(220); foto(2); await pausa(260);
    foto(3); fase('abierto'); await pausa(250);
    fase('cartas'); L.nodo.classList.add('abierto');
    await capa.promesa;
  }

  // ---------- pase de batalla v2 (layout_pase_batalla de Camachin, con SUS ids) ----------
  // Columnas de ejemplo g<N>_* (gratis), n<N>_* (nodo de nivel) y p<N>_* (pago): se toman como plantilla (la primera que trae cada sufijo)
  // y se repiten para los 20 niveles dentro de una pista desplazable (arrastre + inercia + centrado del nivel actual en la 2.ª columna).
  // Estados: reclamada (casilla _reclamada + check + premio al 45 %), disponible (brillo que late + «¡Reclamar!»), bloqueada (casilla con candado + premio en gris).
  // Al reclamar: rebote + animación pase_reclamar (8 f, 12 fps); en su fotograma 2 el premio vuela al contador de monedas o fragmentos.
  const PREMIO_PASE = r => r.nucleos && !r.dinero && !r.fragmentos && !r.sobre && !r.objeto ? 'img/iconos/icono_nucleo.png' : r.premium ? 'img/iconos/icono_codigo.png' : r.objeto ? 'img/iconos/hab_' + r.objeto + '.png' : !r.dinero && !r.fragmentos && !r.sobre && !r.monster && r.xp ? 'piezas/iconos/ui_icono_pase.png' : 'premios/pase_premio_' + (r.dinero ? 'moneda' : r.fragmentos ? 'fragmento' : r.sobre ? 'sobre_' + r.sobre : r.monster ? 'fragmento' : 'moneda') + '.png';
  const cantidadPase = r => r.nucleos && !r.dinero && !r.fragmentos && !r.sobre && !r.objeto ? '×' + r.nucleos : r.objeto ? '×' + (r.n || 1) : !r.dinero && !r.fragmentos && !r.sobre && !r.monster && r.xp ? r.xp + ' PX' : r.dinero ? '×' + num(r.dinero) : r.fragmentos ? '×' + r.fragmentos : r.sobre ? '×1' : r.monster ? C.MONSTER[r.monster].nombre : '';
  function pase(m) {
    const lay = g.MVA_UI.layouts.pase_batalla || { elementos: [], pista: {} }, P = lay.pista || {}, PASO = P.paso_columna || 184;
    const L = LZ.crear('pase_batalla', { omitir: [] }).montar(m);
    // plantilla de columna a partir de los ejemplos
    const plant = {}, colX = {};
    for (const d of lay.elementos) { const r = /^([gnp])(\d+)_(.+)$/.exec(d.id); if (!r) continue; if (r[1] === 'g' && r[3] === 'casilla') colX[r[2]] = d.x; }
    for (const d of lay.elementos) { const r = /^([gnp])(\d+)_(.+)$/.exec(d.id); if (!r) continue; const k = r[1] + '_' + r[3]; if (!plant[k] && colX[r[2]] != null) plant[k] = Object.assign({}, d, { dx: d.x - colX[r[2]] }); L.quitar(d.id); }
    const x0 = Math.min(...Object.values(colX)), e = PR.estadoPase(perfil), t = e.temporada;
    // cabecera
    cabecera(L);
    L.texto('titulo', 'PASE DE BATALLA').texto('subtitulo', 'Temporada de ' + (['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][(+String(t.id).slice(5, 7) || 1) - 1]) + ' · ' + e.niveles + ' niveles');
    const hRest = Math.max(0, Math.floor((t.msRestantes % 86400000) / 3600000)), dRest = Math.floor(t.msRestantes / 86400000);
    L.texto('tiempo_texto', 'Termina en ' + dRest + ' d ' + hRest + ' h');
    const bt = L.def('barra_temporada_fondo'), br = L.def('barra_temporada_relleno');
    const pintarIndicador = () => { const x = PR.estadoPase(perfil), max = x.nivel >= x.niveles;
      L.texto('nivel_numero', x.nivel).texto('nivel_texto', 'Nivel ' + x.nivel).texto('nivel_siguiente', max ? 'Nivel máximo' : 'Siguiente: ' + (x.nivel + 1));
      L.texto('barra_temporada_texto', max ? 'MÁX.' : x.xpEnNivel + ' / ' + x.xpPorNivel + ' PX');
      if (bt && br) L.ancho('barra_temporada_relleno', Math.max(24, (bt.w - 8) * (max ? 1 : x.xpEnNivel / x.xpPorNivel))); };
    if (L.el('nivel_numero')) L.el('nivel_numero').id = 'pase-nivel';
    pintarIndicador();
    L.texto('etiqueta_gratis_texto', 'GRATIS').texto('etiqueta_pago_texto', 'PREMIUM').texto('cinta_texto', e.premium ? 'ACTIVO' : 'CON CÓDIGO');
    if (e.premium) { L.ocultar('velo_pago').ocultar('cinta_proximamente').ocultar('cinta_texto'); L.pieza('etiqueta_pago', 'pase_etiqueta_pago_activa'); }   // 0.5.1 · premium (código): la fila de pago se puede reclamar
    L.texto('boton_premium_texto', e.premium ? 'Pase premium · Activo' : 'Pase premium · Usa un código'); L.desactivar('boton_premium', !!e.premium);
    if (!e.premium) L.clic('boton_premium', () => dialogoCodigo(), 'btn-pase-codigo'); if (L.el('boton_premium')) L.el('boton_premium').id = 'btn-pase-pago';
    L.clic('boton_info', () => dialogo({ titulo: 'Pase de batalla', texto: 'Ganas PX al jugar (más al ganar, en Difícil y con las misiones). Hay ' + e.niveles + ' niveles: cada uno pide un poco más de PX que el anterior y trae un premio gratis (monedas, fragmentos, sobres, objetos…). Tócalo para reclamarlo; los sobres se abren al momento. La temporada dura un mes; al acabar empieza otra con el pase a cero. El pase premium llegará más adelante (sin pagos por ahora).' }), 'btn-pase-info');
    // contadores (el layout del pase no los trae: se reutilizan los de layout_mundos, a la izquierda del botón de información)
    const Lm = (g.MVA_UI.layouts.mundos || { elementos: [] }).elementos, DX = -100;
    for (const d of Lm) if (/^contador_(moneda|fragmento|energia)(_icono|_valor)?$/.test(d.id)) L.anadir(Object.assign({}, d, { x: d.x + DX }), 'boton_info');
    contadores(L);
    // pista: zona recortada que abarca las 3 filas (gratis, nodos y pago); velo y cinta del pago quedan fijos encima
    const pf = L.def('pista_fondo') || { x: 250, y: 648, w: 1650, h: 32 }, prl = L.def('pista_relleno') || { x: pf.x + 4, y: pf.y + 4, h: pf.h - 8 };
    const brillo = plant.g_brillo || { dx: -30, y: 346, w: 220, h: 270 };
    const Z = { x: x0 + Math.min(0, brillo.dx), y: Math.min(brillo.y, (plant.g_casilla || {}).y || 376) - 6, w: 0, h: 0 };
    const pc = plant.p_casilla || { y: 712, h: 210 }; Z.h = pc.y + pc.h + 12 - Z.y; Z.w = Math.max(pf.x + pf.w, (L.def('flecha_der') || { x: 1904 }).x + 80) - Z.x; Z.w = Math.min(Z.w, LZ.ANCHO - Z.x - 16);
    const zona = el('div', { class: 'pase-pista', id: 'pase-pista', style: 'left:' + Z.x + 'px;top:' + Z.y + 'px;width:' + Z.w + 'px;height:' + Z.h + 'px' });
    const interior = el('div', { class: 'pase-interior' }); zona.append(interior);
    L.nodo.insertBefore(zona, L.el('velo_pago') || null);
    const cx0 = x0 - Z.x, colIzq = i => cx0 + i * PASO;   // x de la casilla i dentro de la pista
    const anchoTotal = colIzq(e.niveles - 1) + 160 + (cx0 + 10);
    interior.style.width = anchoTotal + 'px';
    const rel = d => Object.assign({}, d, { y: d.y - Z.y });
    const nodoCentro = i => colIzq(i) + (plant.n_nodo ? plant.n_nodo.dx + plant.n_nodo.w / 2 : 80);
    const fondoBarra = LZ.nodo(rel(Object.assign({}, pf, { id: 'pista_fondo_mov', x: colIzq(0) - 12, w: colIzq(e.niveles - 1) + 172 - (colIzq(0) - 12) }))); interior.append(fondoBarra);
    const rellenoBarra = LZ.nodo(rel(Object.assign({}, prl, { id: 'pista_relleno_mov', x: colIzq(0) - 8, w: 24 }))); rellenoBarra.id = 'pase-barra-relleno'; interior.append(rellenoBarra);
    L.quitar('pista_fondo'); L.quitar('pista_relleno');
    const pintarBarra = () => { const x = PR.estadoPase(perfil); rellenoBarra.style.width = Math.max(24, x.nivel ? nodoCentro(Math.min(x.nivel, x.niveles) - 1) - (colIzq(0) - 8) + 4 : 24) + 'px'; };
    pintarBarra();
    const cols = [];
    for (let i = 0; i < e.niveles; i++) {
      const col = el('div', { class: 'pase-col', id: 'pase-col-' + i }), nodos = {};
      for (const [k, d] of Object.entries(plant)) {
        const n = LZ.nodo(rel(Object.assign({}, d, { id: k + '_' + i, x: colIzq(i) + d.dx }))); n.classList.add('pc-' + k.replace(/_/g, '-')); nodos[k] = n; col.append(n);
      }
      if (plant.g_check && plant.g_casilla && plant.p_casilla) { const n = LZ.nodo(rel(Object.assign({}, plant.g_check, { id: 'p_check_' + i, x: colIzq(i) + plant.g_check.dx, y: plant.g_check.y + plant.p_casilla.y - plant.g_casilla.y }))); n.classList.add('pc-p-check'); nodos.p_check = n; col.append(n); }
      if (nodos.g_casilla) nodos.g_casilla.id = 'pase-gratis-' + i; if (nodos.p_casilla) nodos.p_casilla.id = 'pase-pago-' + i; if (nodos.g_boton) nodos.g_boton.id = 'pase-reclamar-' + i;
      if (nodos.n_numero) nodos.n_numero.textContent = i + 1;
      interior.append(col); cols.push({ col, nodos });
    }
    const pieza = (n, nom) => { if (!n) return; if (n.tagName === 'IMG') LZ.ponerSrc(n, LZ.ruta(nom)); else LZ.nueveSlice(n, nom); };
    function aplicarEstado(i) {
      const x = PR.estadoPase(perfil), gr = x.gratis[i], pg = x.pago[i], { col, nodos } = cols[i], est = PR.estadoCasilla(gr), estPago = PR.estadoCasilla(pg, true);
      col.dataset.estado = est; col.dataset.pago = estPago; col.classList.toggle('alcanzado', gr.alcanzado);
      pieza(nodos.g_casilla, 'pase_casilla_gratis_' + ({ recogido: 'reclamada', disponible: 'disponible', bloqueado: 'bloqueada' })[est]);
      pieza(nodos.p_casilla, 'pase_casilla_pago_' + (x.pagoActivo ? ({ recogido: 'reclamada', disponible: 'disponible', bloqueado: 'bloqueada' })[PR.estadoCasilla(pg)] : 'bloqueada'));
      pieza(nodos.n_nodo, x.nivel % 10 === 0 && gr.nivel !== x.nivel ? 'pase_hito_nodo_' + (gr.alcanzado ? 'alcanzado' : 'pendiente') : 'pase_nodo_nivel_' + (gr.nivel === x.nivel ? 'actual' : gr.alcanzado ? 'alcanzado' : 'pendiente'));   // hitos cada 10 niveles (arte 0.5)
      LZ.ponerSrc(nodos.g_premio, LZ.ruta(PREMIO_PASE(gr.recompensa))); nodos.g_cantidad.textContent = cantidadPase(gr.recompensa);
      LZ.ponerSrc(nodos.p_premio, LZ.ruta(PREMIO_PASE(pg.recompensa))); nodos.p_cantidad.textContent = cantidadPase(pg.recompensa);
      nodos.g_casilla.title = etiquetaRecompensa(gr.recompensa) + ' · ' + ({ recogido: 'recogido', disponible: '¡disponible!', bloqueado: 'se desbloquea en el nivel ' + gr.nivel })[est];
      const ep = PR.estadoCasilla(pg);
      nodos.p_casilla.title = etiquetaRecompensa(pg.recompensa) + ' · ' + (x.pagoActivo ? ({ recogido: 'recogido', disponible: '¡disponible!', bloqueado: 'se desbloquea en el nivel ' + pg.nivel })[ep] : 'Pase premium (con código)');
      if (nodos.p_check) nodos.p_check.hidden = !(x.pagoActivo && ep === 'recogido');
      if (nodos.g_check) nodos.g_check.hidden = est !== 'recogido';
      for (const k of ['g_brillo', 'g_boton', 'g_boton_texto']) if (nodos[k]) nodos[k].hidden = est !== 'disponible';
    }
    cols.forEach((_, i) => aplicarEstado(i));
    // desplazamiento: arrastre con inercia y centrado automático (logica/desplazamiento.js)
    const D = g.MVADesplazamiento.crear({ min: 0, max: Math.max(0, anchoTotal - Z.w) });
    let ultimo = performance.now(), raf = 0, vivo = true;
    const pintarPos = () => { interior.style.transform = 'translate3d(' + (-D.pos) + 'px,0,0)'; L.desactivar('flecha_izq', D.pos <= D.min + 1); L.desactivar('flecha_der', D.pos >= D.max - 1); };
    const bucle = ahora => { if (!vivo) return; D.paso(Math.min(0.05, (ahora - ultimo) / 1000)); ultimo = ahora; pintarPos(); raf = requestAnimationFrame(bucle); };
    raf = requestAnimationFrame(bucle);
    const xL = ev => ev.clientX / (L.escala || 1), tS = ev => ev.timeStamp / 1000;
    let arrastre = false;
    zona.addEventListener('pointerdown', ev => { arrastre = true; D.empezar(xL(ev), tS(ev)); });
    const mover = ev => { if (arrastre) { D.mover(xL(ev), tS(ev)); pintarPos(); } };
    const soltar = ev => { if (!arrastre) return; arrastre = false; D.soltar(tS(ev)); };
    g.addEventListener('pointermove', mover); g.addEventListener('pointerup', soltar); g.addEventListener('pointercancel', soltar);
    zona.addEventListener('wheel', ev => { ev.preventDefault(); D.irA(D.pos + (Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.deltaY) * 1.5, 0.25); }, { passive: false });
    L.clic('flecha_izq', () => D.irA(D.pos - PASO * 4), 'pase-izq').clic('flecha_der', () => D.irA(D.pos + PASO * 4), 'pase-der');
    // «el nivel actual se centra en la segunda columna» (layout de Camachin)
    const objetivo = i => colIzq(i) - colIzq(1);
    const centrarEn = (i, s = 0.6) => D.irA(objetivo(i), s);
    limpiezas.push(() => { vivo = false; cancelAnimationFrame(raf); g.removeEventListener('pointermove', mover); g.removeEventListener('pointerup', soltar); g.removeEventListener('pointercancel', soltar); });
    // reclamar: rebote + pase_reclamar; en su fotograma de evento el premio vuela al contador y la casilla pasa a «reclamada»
    const AR = (g.MVA_ARTE.animaciones || {}).pase_reclamar || { fps: 12, evento: 2 };
    async function reclamar(i, pago = false) {
      if (D.fueArrastre()) return;
      const x0e = PR.estadoPase(perfil), item = pago ? x0e.pago[i] : x0e.gratis[i], est = PR.estadoCasilla(item);
      if (pago && !x0e.premium) return dialogoCodigo();
      if (est !== 'disponible') { if (est === 'bloqueado') toast('Se desbloquea en el nivel ' + (i + 1) + ' del pase'); return; }
      const antes = { dinero: perfil.dinero, frag: totalFragmentos() };
      const r = PR.reclamarPase(perfil, i, { pago }); if (!r.ok) return toast(r.motivo);
      await guardar();
      const { col, nodos } = cols[i]; col.classList.add('reclamando');
      const rec = item.recompensa, destino = rec.dinero ? 'contador_moneda_icono' : rec.nucleos && !rec.fragmentos ? 'contador_energia_icono' : 'contador_fragmento_icono';
      let volado = null;
      const lanzar = () => { if (volado) return; volado = volar(pago ? nodos.p_premio : nodos.g_premio, L.el(destino) || L.el('contador_fragmento_icono'), 700).then(() => {
        const cont = L.el(destino.replace('_icono', '')); if (cont) { cont.classList.remove('bote'); void cont.offsetWidth; cont.classList.add('bote'); }
        contarHasta(L.el('contador_moneda_valor'), antes.dinero, perfil.dinero); contarHasta(L.el('contador_fragmento_valor'), antes.frag, totalFragmentos()); const cn = L.el('contador_energia_valor'); if (cn) cn.textContent = num(perfil.nucleos || 0); }); };
      // efecto centrado sobre la casilla (256 dp, ancla en el centro)
      const cs = pago ? nodos.p_casilla : nodos.g_casilla, cxp = parseFloat(cs.style.left) + 80, cyp = parseFloat(cs.style.top) + 105;
      const capa = el('div', { class: 'pase-efecto', style: 'left:' + (cxp - 128) + 'px;top:' + (cyp - 128) + 'px;width:256px;height:256px' }); col.append(capa);
      const anim = animarAtlas(capa, 'img/pase/pase_reclamar', { fps: AR.fps || 12, evento: AR.evento != null ? AR.evento : 2, alEvento: lanzar, w: 256, h: 256 });
      setTimeout(lanzar, 400);   // por si la animación no carga
      await espera(420);
      col.classList.remove('reclamando'); aplicarEstado(i); const chk = pago ? nodos.p_check : nodos.g_check; if (chk) chk.classList.add('aparece');
      pintarIndicador(); pintarBarra();
      anim.then(() => capa.remove());
      const res = r.resultado;
      if (res && res.tipo === 'sobre') { await mostrarSobrePase(res); }
      else if (res && (res.tipo === 'monster' || res.tipo === 'fragmentos' || res.tipo === 'objeto' || res.tipo === 'xp' || res.tipo === 'nucleos' || res.tipo === 'premium' || Array.isArray(res))) toast(Array.isArray(res) ? res.map(textoResultadoCompleto).join(' · ') : textoResultadoCompleto(res), 4000);
      const sig = PR.estadoPase(perfil).gratis.find(x => PR.estadoCasilla(x) === 'disponible'); if (sig) setTimeout(() => vivo && centrarEn(sig.i), 750);
    }
    cols.forEach(({ nodos }, i) => {
      nodos.g_casilla.onclick = () => reclamar(i); if (nodos.g_boton) nodos.g_boton.onclick = () => reclamar(i); if (nodos.g_boton_texto) nodos.g_boton_texto.classList.add('l-pasa');
      nodos.p_casilla.onclick = () => reclamar(i, true); });
    const casillaInicial = PR.casillaCentrar(e);
    g.MVA.paseInfo = () => ({ pos: D.pos, max: D.max, quieto: D.quieto(), vel: D.vel, ancho: Z.w, objetivo, centrar: casillaInicial });
    pintarPos(); setTimeout(() => vivo && centrarEn(casillaInicial), 120);
  }
  // El premio (copia del icono) vuela desde la casilla hasta el contador
  function volar(desde, hasta, ms) {
    return new Promise(fin => {
      if (!desde || !hasta) return fin();
      const a = desde.getBoundingClientRect(), b = hasta.getBoundingClientRect(), c = desde.cloneNode(true);
      c.removeAttribute('id'); c.className = 'premio-vuela'; Object.assign(c.style, { left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px' }); document.body.append(c);
      const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2), k = Math.max(0.3, b.width / Math.max(1, a.width));
      const an = c.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: 'translate(' + dx * 0.35 + 'px,' + (dy * 0.35 - 90) + 'px) scale(1.25)', opacity: 1, offset: 0.35 }, { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + k + ')', opacity: 0.9 }], { duration: ms, easing: 'cubic-bezier(.5,0,.6,1)' });
      an.onfinish = () => { c.remove(); fin(); };
    });
  }
  function contarHasta(nodo, de, a, ms = 450) { if (!nodo || de === a) { if (nodo) nodo.textContent = num(a); return; } const t0 = performance.now(); const paso = ahora => { const k = Math.min(1, (ahora - t0) / ms); nodo.textContent = num(de + (a - de) * k); if (k < 1) requestAnimationFrame(paso); }; requestAnimationFrame(paso); }

  // ---------- ajustes (layout_ajustes). Solo español: sin selector de idioma. Sin sonido todavía: las filas de sonido y música pasan a Guardar/Cargar partida ----------
  function ajustes(m) {
    const L = LZ.crear('ajustes').montar(m), v = g.KK_VERSION || {};
    if (L.def('fila_idioma')) {   // layouts antiguos con idioma: fuera la fila y se sube lo de abajo (el de Camachin ya viene sin ella)
      L.quitar('fila_idioma');
      for (const p of ['boton_creditos', 'boton_ayuda', 'version']) for (const n of L.grupo(p)) n.style.top = (parseFloat(n.style.top) - 130) + 'px';
      L.alto('panel', L.def('panel').h - 130); }
    L.texto('titulo', 'Ajustes').clic('boton_cerrar', atras, 'btn-volver');
    const volDe = (k, def = 80) => { const n = perfil.ajustes && perfil.ajustes[k]; return typeof n === 'number' ? Math.max(0, Math.min(100, n)) : def; };
    const pintarVol = (pref, val) => {
      const pista = L.def(pref + '_pista'), tir = L.def(pref + '_tirador'), relleno = L.def(pref + '_relleno');
      if (!pista || !tir) return;
      const x = pista.x + (pista.w - tir.w) * (val / 100);
      L.el(pref + '_tirador').style.left = x + 'px';
      if (relleno) L.ancho(pref + '_relleno', Math.max(8, (pista.w - 8) * val / 100));
      L.texto(pref + '_valor', String(Math.round(val)));
    };
    const ligarVol = (pref, clave, iconoOn, iconoOff) => {
      L.texto(pref + '_txt', clave === 'sonido' ? 'Sonido' : 'Música').pieza(pref + '_icono', volDe(clave) ? iconoOn : iconoOff);
      pintarVol(pref, volDe(clave));
      const pista = L.el(pref + '_pista') || L.el(pref);
      const set = async ev => {
        const r = L.el(pref + '_pista').getBoundingClientRect(), esc = L.escala || 1;
        const val = Math.max(0, Math.min(100, ((ev.clientX - r.left) / r.width) * 100));
        perfil.ajustes = Object.assign({}, perfil.ajustes, { [clave]: val });
        if (g.MVASonido) g.MVASonido.volumenes(perfil.ajustes.musica, perfil.ajustes.sonido);
        L.pieza(pref + '_icono', val ? iconoOn : iconoOff);
        pintarVol(pref, val); await guardar();
      };
      L.el(pref + '_pista').style.pointerEvents = 'auto';
      L.el(pref + '_tirador').style.pointerEvents = 'auto';
      const arrastre = ev => { if (ev.buttons) set(ev); };
      L.el(pref + '_pista').addEventListener('pointerdown', set);
      L.el(pref + '_tirador').addEventListener('pointerdown', set);
      L.el(pref + '_pista').addEventListener('pointermove', arrastre);
      L.el(pref + '_tirador').addEventListener('pointermove', arrastre);
    };
    ligarVol('fila_sonido', 'sonido', 'ui_icono_sonido', 'ui_icono_sonido_no');
    ligarVol('fila_musica', 'musica', 'ui_icono_musica', 'ui_icono_musica_no');
    const vib = () => L.pieza('fila_vibracion_interruptor', perfil.ajustes && perfil.ajustes.vibracion === false ? 'ui_interruptor_apagado' : 'ui_interruptor_encendido');
    L.texto('fila_vibracion_txt', 'Vibración').clic('fila_vibracion_interruptor', async () => { perfil.ajustes = Object.assign({}, perfil.ajustes, { vibracion: perfil.ajustes && perfil.ajustes.vibracion === false }); await guardar(); vib(); vibrar(40); }, 'ajuste-vibracion');
    vib();
    // Guardar / Cargar (siguen existiendo: la fila de Camachin es de volúmenes)
    L.anadir({ id: 'btn-guardar', tipo: 'pieza', pieza: 'ui_boton_secundario_normal', '9slice': true, x: 520, y: 820, w: 300, h: 80 });
    L.anadir({ id: 'btn-guardar_txt', tipo: 'texto', texto: 'Guardar partida', x: 520, y: 840, w: 300, h: 40, fuente: 'Titan One', tam: 28, color: '#FFF6E5', contorno: '#1A0A2A 3px', alinear: 'centro' });
    L.anadir({ id: 'btn-cargar', tipo: 'pieza', pieza: 'ui_boton_secundario_normal', '9slice': true, x: 900, y: 820, w: 300, h: 80 });
    L.anadir({ id: 'btn-cargar_txt', tipo: 'texto', texto: 'Cargar partida', x: 900, y: 840, w: 300, h: 40, fuente: 'Titan One', tam: 28, color: '#FFF6E5', contorno: '#1A0A2A 3px', alinear: 'centro' });
    L.alto('panel', L.def('panel').h + 120);
    L.clic('btn-guardar', menuGuardar, 'btn-guardar');
    L.clic('btn-cargar', cargarPartidaArchivo, 'btn-cargar');
    L.texto('boton_creditos_texto', 'Acerca de').clic('boton_creditos', () => ir('acerca'), 'btn-acerca');
    L.texto('boton_ayuda_texto', 'Ayuda').clic('boton_ayuda', () => ir('info'), 'btn-info');
    L.texto('version', firmaVersion()); if (L.el('version')) { L.el('version').id = 'ajustes-firma'; L.el('version').title = 'versionCode ' + (v.versionCode || ''); }
  }
  // Norma de KK Digital Studio (kk-comun/normas/norma-version-en-ajustes.md): la firma con la versión sale de la constante de compilación (www/js/version.js ← build.gradle)
  function firmaVersion() { return 'KK Digital Studio · v' + ((g.KK_VERSION || {}).versionName || '?'); }
  g.MVA_firmaVersion = firmaVersion;

  // ---------- 0.9 · final del juego: ilustración, mensaje y créditos; «Seguir jugando» vuelve al mapa de mundos (todo sigue abierto) ----------
  function final(m, arg) {
    const A9 = g.MVA_ARTE09 || {}, img = 'img/' + (A9.final || 'final/final_juego.jpg');
    const creditos = el('div', { class: 'final-creditos', id: 'final-creditos' }, (C.CREDITOS || []).map(b => el('div', { class: 'final-bloque' }, el('h3', { text: b.titulo }), b.lineas.map(l => el('p', { text: l })))));
    const nodo = el('div', { class: 'final-juego', id: 'pantalla-final' },
      el('img', { class: 'final-ilustracion', src: img, alt: 'Los Monster celebran la victoria' }),
      el('div', { class: 'final-velo' }),
      el('div', { class: 'final-caja' },
        el('h1', { class: 'final-titulo', text: '¡Has salvado el planeta!' }),
        el('p', { class: 'final-texto', text: 'El Emperador Nodriza ha caído y la nave se aleja hecha chatarra. Los Monster vuelven a casa como héroes.' }),
        el('div', { class: 'final-rodillo' }, creditos),
        el('div', { class: 'final-botones' },
          el('button', { class: 'btn principal', id: 'final-seguir', text: 'Seguir jugando', onclick: () => { pantalla = 'mundos'; historial = ['inicio']; pintar(); } }),
          el('button', { class: 'btn', id: 'final-otra-vez', text: 'Ver créditos otra vez', onclick: () => { creditos.style.animation = 'none'; void creditos.offsetWidth; creditos.style.animation = ''; } }))),
      A9.final && String(A9.final).includes('final_juego') && (A9.provisional || []).some(p => /ilustración final/.test(p)) ? el('p', { class: 'final-provisional', id: 'final-provisional', text: 'Ilustración provisional' }) : null);
    if (arg && arg.primeraVez) nodo.classList.add('primera-vez');
    m.append(nodo); if (g.MVASonido) g.MVASonido.efecto('victoria');
  }


  function listaPremio(p) {
    if (!p) return '';
    if (p.dinero) return num(p.dinero) + ' monedas';
    if (p.fragmentos) return p.fragmentos + ' fragmentos';
    if (p.sobre) return 'Sobre ' + (C.SOBRES[p.sobre] && C.SOBRES[p.sobre].nombre || p.sobre);
    if (p.monster) return (C.MONSTER[p.monster] && C.MONSTER[p.monster].nombre) || p.monster;
    if (p.objeto) return (p.n || 1) + ' × ' + nombreObjeto(p.objeto) + (p.xp ? ' + ' + p.xp + ' PX' : '');
    if (p.nucleos) return p.nucleos + ' núcleos alien';
    if (p.xp) return p.xp + ' PX del pase';
    return '';
  }
  const conPx = p => listaPremio(p) + (p && p.nucleos && (p.dinero || p.fragmentos || p.sobre || p.monster || p.objeto) ? ' + ' + p.nucleos + ' núcleos' : '') + (p && p.xp && (p.dinero || p.fragmentos || p.sobre || p.monster || p.nucleos) ? ' + ' + p.xp + ' PX' : '');
  // ---------- misiones (0.5): pestañas Diarias (00:00 hora local) · Semanales (lunes) · Permanentes (logros) ----------
  function diario(m) { pestanaMisiones = 'diaria'; return misiones(m); }
  function logros(m) { pestanaMisiones = 'permanente'; return misiones(m); }
  function misiones(m) {
    const PEST = [['diaria', 'Diarias', 'mision_diaria'], ['semanal', 'Semanales', 'mision_semanal'], ['permanente', 'Permanentes', 'mision_permanente']];
    const e = PR.estadoMisiones(perfil, pestanaMisiones);
    m.append(barra('Misiones'));
    const tabs = el('div', { class: 'pestanas-misiones', id: 'pestanas-misiones', role: 'tablist' }, PEST.map(([id, txt, ic]) => {
      const n = PR.estadoMisiones(perfil, id).pendientes;
      const b = el('button', { class: 'pestana-mision' + (id === pestanaMisiones ? ' activa' : ''), id: 'tab-' + id, role: 'tab', 'aria-selected': id === pestanaMisiones ? 'true' : 'false' },
        el('img', { src: 'img/iconos/' + ic + '.png', alt: '' }), el('span', { text: txt }), n ? el('b', { class: 'aviso-n', text: String(n) }) : null);
      b.onclick = () => { pestanaMisiones = id; pintar(); }; return b; }));
    m.append(tabs);
    const caja = el('div', { class: 'texto-largo lista-misiones', id: 'lista-misiones', 'data-periodo': pestanaMisiones });
    if (e.fin) { const ms = Math.max(0, new Date(e.fin) - Date.now()), d = Math.floor(ms / 86400000), h = Math.floor(ms % 86400000 / 3600000), mi = Math.floor(ms % 3600000 / 60000);
      caja.append(el('p', { class: 'mision-reinicio', id: 'mision-reinicio', text: (pestanaMisiones === 'diaria' ? 'Nuevas misiones a las 00:00 (hora local) · faltan ' : 'Nuevas misiones el lunes · faltan ') + (d ? d + ' d ' : '') + h + ' h ' + mi + ' min' })); }
    else caja.append(el('p', { class: 'mision-reinicio', text: 'Misiones para siempre: ' + e.lista.filter(x => x.completada).length + ' / ' + e.lista.length + ' conseguidas' }));
    const orden = x => x.disponible ? 0 : x.reclamada ? 2 : 1;
    e.lista.slice().sort((a, b) => orden(a) - orden(b)).forEach(mi => {
      const pct = Math.round(100 * Math.min(1, mi.progreso / Math.max(1, mi.objetivo)));
      const fila = el('div', { class: 'fila-mision' + (mi.disponible ? ' lista' : mi.reclamada ? ' reclamada' : ''), id: 'mision-' + mi.id },
        el('div', { class: 'mision-cuerpo' }, el('strong', { text: mi.nombre }), mi.texto ? el('small', { text: ' ' + mi.texto }) : null,
          el('div', { class: 'mision-barra' }, el('i', { style: 'width:' + pct + '%' })),
          el('div', { class: 'mision-progreso', text: num(mi.progreso) + ' / ' + num(mi.objetivo) + (mi.premio ? ' · Premio: ' + conPx(mi.premio) : '') })),
        mi.disponible ? el('button', { class: 'btn', id: 'reclamar-mision-' + mi.id, text: 'Reclamar' }) : el('span', { class: 'mision-estado', text: mi.reclamada ? 'Reclamado' : 'En curso' }));
      caja.append(fila);
      const b = fila.querySelector('button'); if (b) b.onclick = async () => {
        const r = PR.reclamarMision(perfil, pestanaMisiones, mi.id); if (!r.ok) return toast(r.motivo === 'incompleta' ? 'Aún no está completa' : 'Ya reclamado'); await guardar();
        if (r.resultado && r.resultado.tipo === 'sobre') { pintar(); await mostrarSobrePase(r.resultado); return pintar(); }
        toast('¡Premio! ' + conPx(r.premio)); pintar(); };
    });
    m.append(caja);
  }

  // ======================= 0.7 · MODOS DE JUEGO Y TORRE DE LOS ALIENS =======================
  // Layout y piezas de la pantalla de la torre (Camachin, torre/): llegan en js/arte-07.js (scripts/arte-importar-0.7.py)
  (function () {
    const A7 = g.MVA_ARTE07 || {}, U = g.MVA_UI;
    if (U && A7.torre) { U.layouts.torre = A7.torre.layout; Object.assign(U.nueve, A7.torre.nueve || {}); }
  })();
  const plantaMonsterTorre = id => { for (let n = 1; n <= C.TORRE.plantas; n++) if ((C.TORRE.premios[n] || {}).monster === id) return n; return '?'; };
  const fechaCorta = f => ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][f.getDay()] + ' ' + f.getDate() + '/' + (f.getMonth() + 1) + ' a las ' + String(f.getHours()).padStart(2, '0') + ':' + String(f.getMinutes()).padStart(2, '0');
  // Qué hace cada modo al tocarlo (C.MODOS). Para añadir un modo: entrada en C.MODOS + su acción aquí.
  const MODOS_ACCION = {
    torre: () => ir('torre'),
    infinito: () => empezarInfinito(),
    monster_infinito: () => empezarInfinito(true)   // 0.8 · evento temporal con el jefe de la semana
  };
  function modos(m) {
    const L = LZ.crear('modos', { fondo: { f: 'img/fondos/fondo_menu.jpg' }, desenfocar: true }).montar(m);
    const lt = (g.MVA_UI.layouts.torre || { elementos: [] }).elementos;
    L.anadir({ id: 'velo', tipo: 'rect', x: 0, y: 0, w: 1920, h: 1080, color: '#140822', opacidad: 0.45 });
    for (const d of lt) if (/^(cabecera|boton_atras|titulo|contador_)/.test(d.id)) L.anadir(Object.assign({}, d));
    if (!L.def('cabecera')) { L.anadir({ id: 'cabecera', tipo: 'pieza', pieza: 'ui_panel_cabecera', '9slice': true, x: -30, y: -40, w: 1980, h: 150 }); L.anadir({ id: 'boton_atras', tipo: 'pieza', pieza: 'ui_boton_redondo_secundario_normal', x: 24, y: 20, w: 80, h: 88 }); L.anadir({ id: 'titulo', tipo: 'texto', texto: '', x: 119, y: 34, w: 585, h: 48, fuente: 'Titan One', tam: 52, color: '#FFF6E5', contorno: '#1A0A2A 5px', alinear: 'izquierda' }); }
    cabecera(L, 'MODOS DE JUEGO');
    const cats = PR.estadoModos(perfil);
    cats.forEach((cat, ci) => {
      const x0 = 80 + ci * 900, y0 = 160, w = 860;
      L.anadir({ id: 'cat_' + cat.id, tipo: 'pieza', pieza: 'ui_panel_principal', '9slice': true, x: x0, y: y0, w, h: 860 });
      L.anadir({ id: 'cat_' + cat.id + '_titulo', tipo: 'texto', texto: cat.nombre, x: x0, y: y0 + 34, w, h: 48, fuente: 'Titan One', tam: 46, color: '#FFD63F', contorno: '#1A0A2A 4px', alinear: 'centro' });
      L.el('cat_' + cat.id).id = 'modos-' + cat.id;
      if (!cat.modos.length) {
        L.anadir({ id: 'cat_' + cat.id + '_vacio_icono', tipo: 'imagen', recurso: 'piezas/iconos/ui_icono_info.png', x: x0 + w / 2 - 60, y: y0 + 260, w: 120, h: 120 });
        L.anadir({ id: 'cat_' + cat.id + '_vacio', tipo: 'texto', texto: 'Próximamente', x: x0, y: y0 + 410, w, h: 60, fuente: 'Titan One', tam: 56, color: '#FFF6E5', contorno: '#1A0A2A 4px', alinear: 'centro' });
        L.anadir({ id: 'cat_' + cat.id + '_vacio_txt', tipo: 'texto', texto: (cat.vacio || '').replace(/^Próximamente:\s*/, ''), x: x0 + 80, y: y0 + 500, w: w - 160, h: 80, fuente: 'Fredoka 600', tam: 28, color: '#DCD2EB', alinear: 'centro', maxAncho: w - 160 });
        L.el('cat_' + cat.id + '_vacio').id = 'modos-proximamente';
      }
      cat.modos.forEach((mo, k) => {
        const p = 'modo_' + mo.id, y = y0 + 120 + k * 230;
        L.anadir({ id: p, tipo: 'pieza', pieza: mo.bloqueado ? 'ui_boton_secundario_deshabilitado' : 'ui_boton_secundario_normal', '9slice': true, x: x0 + 40, y, w: w - 80, h: 200 });
        L.anadir({ id: p + '_icono', tipo: 'imagen', recurso: 'iconos/' + mo.icono + '.png', x: x0 + 70, y: y + 36, w: 128, h: 128 });
        L.anadir({ id: p + '_nombre', tipo: 'texto', texto: mo.nombre, x: x0 + 230, y: y + 34, w: 520, h: 44, fuente: 'Titan One', tam: 40, color: '#FFF6E5', contorno: '#1A0A2A 3px', alinear: 'izquierda' });
        L.anadir({ id: p + '_texto', tipo: 'texto', texto: mo.bloqueado ? '🔒 ' + (mo.desbloqueo.texto || 'Bloqueado') + ' para abrirla.' : mo.texto, x: x0 + 230, y: y + 96, w: 540, h: 70, fuente: 'Fredoka 600', tam: 26, color: mo.bloqueado ? '#FFB0B0' : '#DCD2EB', alinear: 'izquierda', maxAncho: 560 });
        if (mo.bloqueado) L.anadir({ id: p + '_candado', tipo: 'pieza', pieza: 'torre_candado', x: x0 + 150, y: y + 110, w: 64, h: 64 });
        if (mo.id === 'torre' && !mo.bloqueado) { const e = PR.estadoTorre(perfil); L.texto(p + '_texto', e.completa ? '¡Torre completada! Vuelve a empezar el ' + fechaCorta(e.proximoReinicio) + '.' : 'Vas por la planta ' + e.actual + ' de ' + C.TORRE.plantas + '. Se reinicia cada lunes.'); }
        if (mo.id === 'monster_infinito' && !mo.bloqueado) { const j = C.ALIENS[C.jefeEventoInfinito(PR.semanaLocal())], e = perfil.infinitoEvento, sem = PR.semanaLocal();
          L.texto(p + '_texto', 'Jefe de esta semana: ' + j.nombre.replace(/\s*\(jefe\)\s*$/, '') + '. Cada 5 oleadas sale el jefe. Cambia el lunes.' + (e && e.semana === sem && e.oleadas ? ' Récord: oleada ' + e.oleadas + '.' : '')); }
        L.clic(p, () => mo.bloqueado ? toast(mo.nombre + ': ' + (mo.desbloqueo.texto || 'bloqueado') + ' para abrirla', 3200) : (MODOS_ACCION[mo.id] || (() => toast('Próximamente')))(), 'modo-' + mo.id);
        L.el(p).dataset.bloqueado = !!mo.bloqueado;
      });
    });
  }

  // Pantalla de la torre (layout_torre de Camachin): lista de 30 plantas con scroll (la 1 abajo), progreso, grandes premios y «Jugar»
  function premioPlanta(n) {   // texto e icono de la placa de cada planta
    const r = C.TORRE.premios[n] || {}, jefe = C.TORRE.jefes.includes(n);
    if (r.cofre) return { txt: (jefe ? 'JEFE · ' : '') + C.COFRES[r.cofre].nombre, icono: 'cofres/iconos/icono_cofre_' + r.cofre + '.png' };
    return { txt: (jefe ? 'JEFE · ' : '') + num(r.dinero || 0) + ' monedas', icono: r.nucleos ? 'iconos/icono_nucleo.png' : 'torre/iconos/premio_monedas.png', extra: r.nucleos ? '×' + r.nucleos : '' };
  }
  function jugarTorre() {
    const e = PR.estadoTorre(perfil);
    if (!e.disponible) return toast(C.TORRE.desbloqueo.texto, 3200);
    if (e.completa) return toast('¡Ya has llegado a la cima! La torre se reinicia el ' + fechaCorta(e.proximoReinicio), 3600);
    if (PR.desbloqueados(perfil).length < C.MAZO_MIN) { toast('Completa tu equipo en Colección'); return ir('coleccion'); }
    nivelActual = 'torre'; mazoTemp = null; ir('mazo', 'torre');
  }
  function torre(m) {
    const e = PR.estadoTorre(perfil), T = C.TORRE, A7 = (g.MVA_ARTE07 || {}).torre || {}, lay = g.MVA_UI.layouts.torre;
    if (!e.disponible) { toast(T.desbloqueo.texto, 3200); pantalla = 'modos'; return pintar(); }
    if (e.reiniciada) { guardar(); setTimeout(() => toast('¡Nueva semana! La torre ha vuelto a la planta 1', 3200), 50); }
    const L = LZ.crear('torre').montar(m); L.nodo.id = 'pantalla-torre';
    cabecera(L, 'TORRE DE LOS ALIENS');
    L.texto('progreso_planta', e.completa ? '¡Completada!' : 'Planta ' + e.actual + ' / ' + T.plantas);
    const bf = L.def('progreso_barra_relleno'); if (bf) L.ancho('progreso_barra_relleno', Math.max(e.superadas ? 12 : 0, 332 * e.superadas / T.plantas));
    L.texto('progreso_record', 'Récord: planta ' + e.mejor + (e.completas ? ' · ' + e.completas + '× cima' : ''));
    L.texto('progreso_ayuda1', 'Se reinicia el ' + fechaCorta(e.proximoReinicio) + '.').texto('progreso_ayuda2', 'Jefes en ' + T.jefes.slice(0, -1).join(', ') + ' y ' + T.jefes[T.jefes.length - 1] + ' (cambian cada semana).');
    if (L.el('progreso_planta')) L.el('progreso_planta').id = 'torre-planta-actual';
    // reinicio pagando núcleos (debajo del panel de progreso)
    L.anadir({ id: 'reiniciar', tipo: 'pieza', pieza: e.puedeReiniciar ? 'ui_boton_secundario_normal' : 'ui_boton_secundario_deshabilitado', '9slice': true, x: 60, y: 580, w: 420, h: 110 });
    L.anadir({ id: 'reiniciar_icono', tipo: 'imagen', recurso: 'iconos/icono_nucleo.png', x: 84, y: 601, w: 68, h: 68 });
    L.anadir({ id: 'reiniciar_txt', tipo: 'texto', texto: 'Reiniciar (' + T.costeReinicio + ')', x: 156, y: 614, w: 300, h: 40, fuente: 'Titan One', tam: 34, color: '#FFF6E5', contorno: '#1A0A2A 3px', alinear: 'centro' });
    L.anadir({ id: 'reiniciar_nota', tipo: 'texto', texto: 'Vuelve a la planta 1 antes del lunes', x: 60, y: 702, w: 420, h: 26, fuente: 'Fredoka 600', tam: 21, color: '#DCD2EB', contorno: '#1A0A2A 2px', alinear: 'centro' });
    L.clic('reiniciar', async () => {
      const e2 = PR.estadoTorre(perfil);
      if (!e2.superadas) return toast('La torre ya está en la planta 1');
      if ((perfil.nucleos || 0) < T.costeReinicio) return toast('Te faltan ' + (T.costeReinicio - (perfil.nucleos || 0)) + ' núcleos para reiniciar', 3000);
      const v = await dialogo({ titulo: 'Reiniciar la torre', texto: 'Vuelves a la planta 1 y puedes ganar otra vez todos los premios. Cuesta ' + T.costeReinicio + ' núcleos (tienes ' + num(perfil.nucleos || 0) + ').', botones: [{ texto: 'Cancelar', valor: false, id: 'dlg-cancelar' }, { texto: 'Reiniciar', valor: true, tipo: 'principal', id: 'dlg-ok' }] });
      if (!v) return; const r = PR.reiniciarTorre(perfil); if (!r.ok) return toast(r.motivo); await guardar(); toast('Torre reiniciada: ¡a por la planta 1!'); pintar();
    }, 'btn-torre-reiniciar');
    // grandes premios
    const g20 = T.premios[20], g30 = T.premios[30];
    L.texto('premio_grande_15_texto', C.COFRES[T.premios[15].cofre].nombre).texto('premio_grande_20_texto', C.COFRES[g20.cofre].nombre + ' + ' + C.MONSTER[g20.monster].nombre).texto('premio_grande_30_texto', C.COFRES[g30.cofre].nombre);
    L.anadir({ id: 'premio_grande_30_extra', tipo: 'texto', texto: '+ ' + C.MONSTER[g30.monster].nombre + ' y título', x: 1608, y: 676, w: 230, h: 24, fuente: 'Fredoka 700', tam: 21, color: '#FFD63F', contorno: '#1A0A2A 2px', alinear: 'izquierda' });
    for (const n of [15, 20, 30]) if (L.el('premio_grande_' + n + '_cofre')) L.clic('premio_grande_' + n + '_cofre', () => dialogo({ titulo: 'Planta ' + n, texto: C.textoPremio(T.premios[n]) + '.' }), 'torre-premio-' + n);
    L.texto('boton_jugar_texto', e.completa ? '¡CIMA CONQUISTADA!' : '¡JUGAR PLANTA ' + e.actual + '!');
    if (L.el('boton_jugar_texto')) L.el('boton_jugar_texto').id = 'torre-jugar-texto';
    L.clic('boton_jugar', jugarTorre, 'btn-torre-jugar'); if (e.completa) L.desactivar('boton_jugar', true);
    // lista de plantas (coordenadas de contenido de layout_torre.plantas; ventana y = 130…1066)
    const sc = lay.scroll || { ventana: { x: 620, y: 130, w: 680, h: 936 }, contenido: { w: 680, h: 4064 }, paso: 136 }, V = sc.ventana, X0 = V.x - 120;
    const plantas = lay.plantas && lay.plantas.length === T.plantas ? lay.plantas : Array.from({ length: T.plantas }, (_, i) => ({ planta: i + 1, contenido: { x: V.x, y: (T.plantas - 1 - i) * sc.paso + 8, w: 680, h: 120 } }));
    const caja = document.createElement('div'); caja.className = 'torre-lista'; caja.id = 'torre-lista';
    Object.assign(caja.style, { position: 'absolute', left: X0 + 'px', top: V.y + 'px', width: (V.w + 160) + 'px', height: V.h + 'px', overflowY: 'auto', overflowX: 'hidden', scrollbarWidth: 'none', touchAction: 'pan-y' });
    const dentro = document.createElement('div'); Object.assign(dentro.style, { position: 'relative', width: '100%', height: (sc.contenido.h + 16) + 'px' }); caja.append(dentro);
    const riel = L.el('torre_marcador_actual'); if (riel) riel.remove();
    const ref = L.el('torre_scroll_riel'); if (ref) L.nodo.insertBefore(caja, ref); else L.nodo.append(caja);
    const pon = d => { const n = LZ.nodo(d); dentro.append(n); return n; };
    let yActual = 0;
    for (const pl of plantas) {
      const n = pl.planta, est = e.plantas[n - 1], jefe = est.jefe, rx = pl.contenido.x - X0, ry = pl.contenido.y, pr = premioPlanta(n);
      const pieza = est.estado === 'actual' ? 'torre_planta_actual' : jefe ? (est.estado === 'superada' ? 'torre_planta_jefe_superada' : 'torre_planta_jefe') : 'torre_planta_' + est.estado;
      const ins = est.estado === 'actual' ? 'torre_insignia_actual' : jefe ? (est.estado === 'superada' ? 'torre_insignia_jefe_superada' : 'torre_insignia_jefe') : 'torre_insignia_' + est.estado;
      if (est.estado === 'actual') { pon({ id: 'tp_brillo', tipo: 'pieza', pieza: 'torre_planta_actual_brillo', x: rx - 30, y: ry - 30, w: 740, h: 180 }).classList.add('torre-brillo'); yActual = ry; }
      const placa = pon({ id: 'tp_' + n, tipo: 'pieza', pieza, '9slice': true, x: rx, y: ry, w: 680, h: 120 });
      placa.id = 'torre-planta-' + n; placa.dataset.estado = est.estado; placa.dataset.jefe = jefe; if (est.jefeTorre) placa.dataset.jefeNombre = est.jefeTorre.nombre; placa.setAttribute('role', 'button'); placa.classList.add('l-boton');
      placa.onclick = () => est.estado === 'actual' ? jugarTorre() : dialogo({ titulo: 'Planta ' + n + (jefe ? ' · jefe' : ''), texto: (est.jefeTorre ? 'Jefe de esta semana: ' + est.jefeTorre.nombre + ' (' + est.jefeTorre.mundoNombre + '), más fuerte que en su mundo. ' : '') + (est.estado === 'superada' ? 'Superada esta semana. ' : est.estado === 'bloqueada' ? 'Supera antes la planta ' + (n - 1) + '. ' : '') + 'Premio: ' + C.textoPremio(T.premios[n]) + '.' });
      const pasa = d => { const x = pon(d); x.classList.add('l-pasa'); return x; };
      pasa({ id: 'tp_' + n + '_ins', tipo: 'pieza', pieza: ins, x: rx + 22, y: ry + 15, w: 84, h: 84 });
      pasa({ id: 'tp_' + n + '_num', tipo: 'texto', texto: String(n), x: rx + 22, y: ry + 40, w: 84, h: 35, fuente: 'Titan One', tam: 36, color: '#FFF6E5', contorno: '#1A0A2A 4px', alinear: 'centro' });
      pasa({ id: 'tp_' + n + '_tit', tipo: 'texto', texto: 'Planta ' + n, x: rx + 121, y: ry + 25, w: 200, h: 32, fuente: 'Titan One', tam: 32, color: est.estado === 'bloqueada' ? '#C9C2D6' : '#FFF6E5', contorno: '#1A0A2A 3px', alinear: 'izquierda' });
      pasa({ id: 'tp_' + n + '_pre', tipo: 'texto', texto: est.jefeTorre ? 'Jefe: ' + est.jefeTorre.nombre : pr.txt, x: rx + 122, y: ry + 69, w: 220, h: 22, fuente: 'Fredoka 700', tam: 23, color: '#FFECA0', contorno: '#1A0A2A 2px', alinear: 'izquierda' });
      pasa({ id: 'tp_' + n + '_hueco', tipo: 'pieza', pieza: 'torre_premio_hueco', x: rx + 342, y: ry + 11, w: 92, h: 92 });
      pasa({ id: 'tp_' + n + '_icono', tipo: 'imagen', recurso: pr.icono, x: rx + 349, y: ry + 18, w: 78, h: 78 });
      if (pr.extra) pasa({ id: 'tp_' + n + '_extra', tipo: 'texto', texto: pr.extra, x: rx + 380, y: ry + 76, w: 60, h: 26, fuente: 'Titan One', tam: 24, color: '#FFF6E5', contorno: '#1A0A2A 3px', alinear: 'derecha' });
      if (est.estado === 'superada') pasa({ id: 'tp_' + n + '_check', tipo: 'pieza', pieza: 'torre_check', x: rx + 558, y: ry + 28, w: 64, h: 64 });
      else if (est.estado === 'bloqueada') pasa({ id: 'tp_' + n + '_candado', tipo: 'pieza', pieza: 'torre_candado', x: rx + 562, y: ry + 32, w: 56, h: 56 });
      else {
        const b = pon({ id: 'tp_' + n + '_subir', tipo: 'pieza', pieza: 'ui_boton_primario_normal', '9slice': true, x: rx + 474, y: ry + 17, w: 170, h: 86 });
        b.id = 'torre-subir'; b.classList.add('l-boton'); b.onclick = ev => { ev.stopPropagation(); jugarTorre(); };
        pasa({ id: 'tp_' + n + '_subir_txt', tipo: 'texto', texto: '¡Subir!', x: rx + 488, y: ry + 43, w: 142, h: 34, fuente: 'Titan One', tam: 30, color: '#FFF6E5', contorno: '#1A0A2A 3px', alinear: 'centro' });
        pasa({ id: 'tp_marcador', tipo: 'pieza', pieza: 'torre_marcador_actual', x: rx - 98, y: ry + 12, w: 84, h: 84 }).classList.add('torre-marcador');
      }
    }
    // scroll: centrar la planta actual (o la cima) y mover el tirador del riel de Camachin
    const maxS = Math.max(1, dentro.offsetHeight - V.h || (sc.contenido.h + 16 - V.h)), dt = L.def('torre_scroll_tirador'), dr = L.def('torre_scroll_riel');
    const tirador = () => { const t = L.el('torre_scroll_tirador'); if (t && dt && dr) t.style.top = (dr.y + (dr.h - dt.h) * Math.min(1, caja.scrollTop / maxS)) + 'px'; };
    caja.addEventListener('scroll', tirador, { passive: true });
    requestAnimationFrame(() => { caja.scrollTop = Math.max(0, (e.completa ? 0 : yActual) - V.h / 2 + 60); tirador(); });
    if (!document.getElementById('estilo-torre')) document.head.append(el('style', { id: 'estilo-torre', text: '.torre-lista::-webkit-scrollbar{display:none}.torre-brillo{animation:torreLate 1.6s ease-in-out infinite}@keyframes torreLate{0%,100%{opacity:.6}50%{opacity:1}}.torre-marcador{animation:torreBota 1.2s ease-in-out infinite}@keyframes torreBota{0%,100%{transform:translateX(0)}50%{transform:translateX(-8px)}}' }));
  }

  // Cofre (arte de Camachin): animación de apertura @2x; en el fotograma de evento aparece lo que trae
  async function abrirCofre(rz, items) {
    const info = ((g.MVA_ARTE07 || {}).cofres || {})[rz] || {};
    const zona = el('div', { class: 'cofre-zona', id: 'cofre-zona', 'data-rareza': rz, style: 'position:relative;width:min(360px,36vh);height:min(360px,36vh);margin:0 auto' });
    const lista = el('div', { class: 'cofre-premios', id: 'cofre-premios', style: 'opacity:0;transition:opacity .35s;text-align:center;font-weight:700;margin-top:6px;color:#FFECA0;font-size:1.1em' }, items.map(textoItemTorre).map(t => el('div', { text: t })));
    const caja = el('div', { class: 'cofre-caja' }, zona, lista);
    const p = dialogo({ titulo: C.COFRES[rz].nombre, contenido: caja, clase: 'dialogo-cofre', botones: [{ texto: '¡Recoger!', valor: true, tipo: 'principal', id: 'cofre-ok' }] });
    if (g.MVASonido) g.MVASonido.efecto('ok');
    const cv = await animarAtlas(zona, 'img/cofres/cofre_' + rz + '_apertura@2x', { fps: info.fps || 12, evento: info.evento != null ? info.evento : 5, id: 'cofre-anim', alEvento: () => { lista.style.opacity = 1; zona.dataset.abierto = 'true'; } });
    if (!cv) { zona.append(el('img', { src: 'img/cofres/cofre_' + rz + '_abierto@2x.png', alt: '' })); lista.style.opacity = 1; zona.dataset.abierto = 'true'; }
    lista.style.opacity = 1; zona.dataset.abierto = 'true'; zona.dataset.terminado = 'true';
    return p;
  }
  function textoItemTorre(it) {
    if (it.tipo === 'dinero') return '+' + num(it.n) + ' monedas';
    if (it.tipo === 'nucleos') return '+' + it.n + (it.n === 1 ? ' núcleo alien' : ' núcleos alien');
    if (it.tipo === 'objeto') return '+' + it.n + ' ' + nombreObjeto(it.id);
    if (it.tipo === 'monster') return it.nuevo ? '¡Nuevo Monster: ' + C.MONSTER[it.id].nombre + '!' : C.MONSTER[it.id].nombre + ' (repetido): +' + it.fragmentos + ' fragmentos';
    if (it.tipo === 'titulo') return it.nuevo ? 'Título «' + it.nombre + '»' : 'Título «' + it.nombre + '» (ya lo tenías)';
    return it.texto || '';
  }
  const iconoItemTorre = it => it.tipo === 'dinero' ? '05_iconos/icono_moneda.png' : it.tipo === 'nucleos' ? 'iconos/icono_nucleo.png' : it.tipo === 'objeto' ? 'img/iconos/hab_' + it.id + '.png' : it.tipo === 'monster' ? 'arte_personajes/monster_' + it.id + '.png' : 'torre/iconos/premio_corona.png';
  // Final de una planta: premio (con cofre si toca) y victoria/derrota con «Siguiente planta» o «Reintentar»
  async function terminarTorre(res) {
    const gano = res.estado === 'ganada', planta = PR.estadoTorre(perfil).actual;
    const r = PR.terminarTorre(perfil, planta, gano, { matados: res.matados, colocados: res.colocados, habilidades: res.habilidades, globales: res.globales, cascos: res.cascos, escudos: res.escudos, energiaRecogida: res.energiaRecogida });
    await guardar();
    if (!r.ok) { toast(r.motivo); salirBatalla(); pantalla = 'torre'; historial = ['inicio', 'modos']; return pintar(); }
    if (gano && r.cofre) await abrirCofre(r.cofre, r.items);
    const L = LZ.crear(gano ? 'victoria' : 'derrota', { fondo: false });
    const premios = gano ? r.items.filter(it => !(it.tipo === 'titulo' && !it.nuevo)).map((it, k) => ({ icono: iconoItemTorre(it), txt: it.tipo === 'monster' ? C.MONSTER[it.id].nombre : it.tipo === 'titulo' ? 'Título' : '×' + num(it.n), id: 'res-torre-' + k, nombre: it.tipo === 'dinero' ? 'Monedas' : it.tipo === 'nucleos' ? 'Núcleos' : it.tipo === 'objeto' ? nombreObjeto(it.id) : it.tipo === 'monster' ? (it.nuevo ? '¡Nuevo!' : '+' + it.fragmentos + ' frag.') : 'Conquistador' }))
      .concat([{ icono: 'piezas/iconos/ui_icono_pase.png', txt: '+' + r.xp + ' XP', id: 'res-xp', nombre: 'Pase' }]) : [];
    const huecos = L.defs.filter(d => /^recompensa_\d$/.test(d.id)).map(d => d.id);
    if (huecos.length && huecos.length < premios.length) { const ult = huecos[huecos.length - 1]; for (let k = huecos.length; k < premios.length; k++) { L.clonar(ult, 'recompensa_' + (k + 1), (k - huecos.length + 1) * 174, 0); huecos.push('recompensa_' + (k + 1)); } }
    const ancho = 174, x0 = 960 - (Math.min(premios.length, huecos.length) * ancho - 24) / 2;
    huecos.forEach((h, k) => {
      if (k >= premios.length) return L.ocultar(h);
      const dx = x0 + k * ancho - L.def(h).x; for (const n of L.grupo(h)) n.style.left = (parseFloat(n.style.left) + dx) + 'px';
      L.img(h + '_icono', premios[k].icono).texto(h + '_txt', premios[k].txt).texto(h + '_nombre', premios[k].nombre); if (L.el(h + '_txt')) L.el(h + '_txt').id = premios[k].id;
    });
    for (let k = 1; k <= 3; k++) L.ocultar('estrella_' + k);
    if (gano) {
      L.texto('cinta_texto', r.completa ? '¡Cima!' : '¡Planta superada!').texto('subtitulo', 'Torre · planta ' + planta + (r.completa ? ' · ¡Eres Conquistador de la torre!' : '')).texto('recompensas_titulo', 'Premio de la planta');
      L.texto('boton_siguiente_texto', 'Siguiente'); L.ocultar('boton_siguiente', !r.siguiente); L.ocultar('boton_repetir');
      if (L.el('rayos')) L.el('rayos').classList.add('gira');
    } else {
      L.texto('cinta_texto', 'Derrota').texto('subtitulo', 'Torre · planta ' + planta + ': ¡los aliens han llegado a la base!').texto('consejo', 'Puedes reintentar la planta todas las veces que quieras. Sube de nivel a tus Monster o cambia el equipo.').texto('boton_reintentar_texto', 'Reintentar');
    }
    const capa = capaLienzo(L, { alAtras: () => capa.cerrar('torre') });
    L.nodo.id = gano ? 'res-victoria' : 'res-derrota'; L.nodo.dataset.torre = planta;
    if (L.el('boton_menu_texto')) L.texto('boton_menu_texto', 'Torre');
    L.clic('boton_menu', () => capa.cerrar('torre'), 'res-mapa');
    if (gano) L.clic('boton_siguiente', () => capa.cerrar('siguiente'), 'res-siguiente'); else L.clic('boton_reintentar', () => capa.cerrar('repetir'), 'res-repetir');
    const v = await capa.promesa;
    salirBatalla();
    if (v === 'repetir') return empezarBatalla('torre');
    historial = ['inicio', 'modos', 'torre'];
    if (v === 'siguiente') { mazoTemp = null; nivelActual = 'torre'; pantalla = 'mazo'; return pintar('torre'); }
    historial = ['inicio', 'modos']; pantalla = 'torre'; pintar();
  }

  // ---------- información y acerca de (texto) ----------
  function info(m) {
    const tabla = el('table', { class: 'tabla-tipos' }, el('tr', {}, el('th', { text: 'Ataca ↓ · Defiende →' }), Object.keys(C.TIPOS).map(t => el('th', {}, icono('icono_tipo_' + t), ' ' + C.TIPOS[t].nombre))),
      Object.keys(C.TIPOS).map(a => el('tr', {}, el('th', {}, icono('icono_tipo_' + a), ' ' + C.TIPOS[a].nombre), Object.keys(C.TIPOS).map(dd => { const v = C.TABLA_TIPOS[a][dd]; return el('td', { class: v > 1 ? 'fuerte' : v < 1 ? 'debil' : '', text: '×' + String(v).replace('.', ',') }); }))));
    m.append(barra('Ayuda'), el('div', { class: 'texto-largo' },
      el('h2', { text: 'Cómo se juega' }),
      el('p', { text: 'Los aliens entran por la derecha en 5 carriles. Toca una carta de tu equipo (6 Monster) y luego una casilla libre del campo para colocarlo. Cada Monster cuesta energía y tiene un tiempo de recarga. La barra encima de cada Monster es su vida: verde, amarilla y roja cuando está a punto de caer.' }),
      el('p', { text: 'Cuando la barrita dorada de un Monster se llena, tócalo para usar su habilidad especial. Con la pala (arriba) tocas un Monster (o su casilla) para retirarlo y dejar la casilla libre.' }),
      el('p', { text: 'Hay ' + C.MUNDOS.length + ' mundos (' + C.NIVELES.length + ' niveles) en el mapa global, cada nivel en Normal o Difícil (aliens con +' + Math.round((C.DIFICULTAD.dificil.vida - 1) * 100) + ' % de vida y +' + Math.round((C.DIFICULTAD.dificil.danio - 1) * 100) + ' % de daño, +' + Math.round((C.DIFICULTAD.dificil.oro - 1) * 100) + ' % de oro, una oleada extra al final y algo menos de energía al empezar; en el mapa se ven tus mejores estrellas). Al entrar en un mundo se abre el siguiente nivel pendiente. Además: modo infinito (en la pausa, «Terminar y cobrar» te paga por las oleadas superadas), misiones diarias, semanales y permanentes y un pase de ' + C.PASE.niveles + ' niveles que cambia cada mes.' }),
      el('p', { text: 'Los aliens no tienen tipo: algunos pegan más fuerte a una clase de Monster (muro, distancia, cuerpo a cuerpo, área o apoyo). Toca un alien en el mapa o en la pre-batalla para ver su ficha. A veces llega una oleada por un solo carril: se avisa en pantalla.' }),
      el('p', { text: 'Habilidades globales: elige hasta ' + (C.GLOBALES_MAX || 3) + ' antes de la batalla (se ganan al vencer a los jefes o se compran en Tienda → Objetos) y úsalas con la barra de abajo; cada una tiene su tiempo de recarga.' }),
      el('p', { text: 'La energía cae sola del cielo: tócala para recogerla. Además, solo los Monster de tipo Eléctrico generan energía. Si un alien llega a la base (izquierda), pierdes.' }),
      el('p', { text: 'Roles: a distancia (dispara por su carril), muro (frena y recupera vida poco a poco si no le pegan), cuerpo a cuerpo, área (daña a varios) y apoyo (genera energía). Los voladores solo reciben daño de los de distancia y área.' }),
      el('p', { text: 'Estrellas: 3 si no pierdes ningún Monster, 2 si pierdes pocos y 1 si ganas por los pelos.' }),
      el('p', { text: 'Objetos de la tienda (uno de cada por partida): Muro de emergencia (un muro aparece en el carril más peligroso durante ' + C.HABILIDADES_GLOBALES.muro_emergencia.duracion + ' s) y Refuerzos (recarga al momento todas tus cartas y te da +' + C.HABILIDADES_GLOBALES.refuerzos.energia + ' de energía). También Reanimar y Doble recompensa.' }),
      el('p', { text: 'Núcleos alien: se ganan en el modo infinito, en la torre, en las misiones semanales, en los sobres y en el pase. En Tienda → Núcleos compras fragmentos de 3 Monster que cambian cada día (1, 2 o 4 núcleos según rareza, máximo ' + C.NUCLEOS.tienda.maxPorDia + ' por Monster y día). En Tienda → Mi inventario ves todo lo que tienes.' }),
      el('p', { text: 'Códigos: en el menú, «Código» canjea códigos de regalo (casi todos, una vez por partida; alguno, como el de núcleos, se puede repetir). En Colección, «Comparar Monster» pone dos Monster lado a lado a cualquier nivel, y en la ficha de cada Monster, «Habilidad» explica su habilidad especial con números.' }),
      el('h2', { text: 'Tabla de tipos (entre Monster; los aliens son neutros)' }), tabla,
      el('h2', { id: 'ayuda-climas', text: 'Climas' }),
      el('p', { text: 'Desde el Mundo 5 algunos niveles tienen clima. Se ve en el mapa y antes de la batalla, se avisa al empezar y en la batalla hay una ficha abajo a la derecha que lo recuerda. Cada clima cambia la partida así:' }),
      el('div', { class: 'lista-climas', id: 'lista-climas' }, Object.keys(C.CLIMAS).map(id => fichaClima(id))),
      el('p', { text: 'Niveles con clima: ' + Object.keys(C.CLIMAS).map(id => C.CLIMAS[id].nombre + ' (' + C.NIVELES.filter(n => n.clima === id).map(n => n.id).join(', ') + ')').join(' · ') + '. El modo infinito no tiene clima.' }),
      el('p', { text: 'Habilidad global «' + C.HABILIDADES_GLOBALES.claro_sol.nombre + '» (se gana al vencer a la Hidra del Pantano, nivel 60): ' + C.HABILIDADES_GLOBALES.claro_sol.texto }),
      el('p', { text: 'Aliens del Pantano: el Lodoso se cura solo con lluvia o tormenta y el Brumoso esquiva disparos (más con niebla); contra ellos van bien los Monster de área y el cuerpo a cuerpo.' }),
      el('p', { id: 'ayuda-pantano-07', text: 'Más aliens del Pantano: Chupón (rápido, se cura al morder), Mosquitón (vuela bajo: se salta el primer Monster que encuentra) y Setóxico (lento; al morir deja un charco que hace atacar más lento a tus Monster, salvo a Musgón). Monster nuevos: Farolillo (su «Luz del claro» despeja la niebla y la ceniza en 3×3, ahí Brumoso no esquiva y los aliados afinan +15 %), Ranazo (Lengüetazo; con lluvia ataca un 20 % más rápido) y Musgón (tanque inmune al barro; Raíces inmoviliza una fila 2 s). Tienen 3 etapas (como los de la 0.5). Se consiguen al ganar por primera vez los niveles 53, 55 y 58, y después salen en sobres.' }),
      el('p', { id: 'ayuda-volcan', text: 'El Mundo 7, Las Calderas (niveles 61–70), trae la Lluvia de ceniza (tapa el fondo del campo, como la niebla) y la Erupción (caen meteoritos que se avisan en la casilla, como los rayos). Aliens: Magmito (deja fuego en la casilla que pisa y quema a los Monster que haya), Cenizo (escudo de ceniza que el agua rompe enseguida), Fumarolo (lento y con mucha vida; su cortina de humo impide apuntar a distancia a los aliens de su fila: ahí van bien los de área, los muros y el cuerpo a cuerpo) y el jefe Gólem de Magma, que al 50 % de vida se parte en 2 Magmitos grandes. Monster nuevos, con 3 etapas: Brasa (tanque de obsidiana inmune al fuego; Muro de obsidiana bloquea su fila 4 s, nivel 63), Geyserín (agua de área: apaga el fuego y su Chorro de vapor rompe de un golpe el escudo de Cenizo, nivel 66) y Salamandrín (fuego; inmune a las llamas y a la ceniza, y la primera vez que cae renace a los 2 s con media vida, nivel 68). Al vencer al Gólem ganas la habilidad global «' + C.HABILIDADES_GLOBALES.lluvia_lava.nombre + '».' }),
      el('p', { id: 'ayuda-chatarra', text: 'El Mundo 8, Chatarrópolis (niveles 71–80), trae el Apagón (solo se ve cerca de tus Monster y lo eléctrico pega más) y la Tormenta eléctrica (rayos avisados que saltan entre los aliens de metal). Aliens nuevos: Chatarrín (se rearma una vez al caer) y Dron Vigía (marca a un Monster para que reciba más daño). Jefe: Mecha Chatarrero (escudo frontal y lanza coches). Monster nuevo: Tuerca, eléctrico; su Imán quita escudos y repara.' }),
      el('p', { id: 'ayuda-glaciar', text: 'El Mundo 9, Glaciar Prisma (niveles 81–90), trae la Ventisca (aliens más lentos, el fondo del campo tapado; el agua pega más y el fuego menos) y el Hielo (los aliens resbalan más rápido, el fuego pega más y de vez en cuando se congela una de tus defensas, avisada antes). Aliens: Escarchín (congela 2 s al Monster que tiene delante) y Cristalino (el primer disparo que recibe rebota contra quien lo lanzó; dispara cristales). Jefe: la Sierpe de Cristal, que se sumerge bajo el hielo y sale por otro carril. Monster nuevo: Copo (yeti de hielo), cuyo «Aliento helado» frena toda su fila.' }),
      el('p', { id: 'ayuda-luna', text: 'El Mundo 10, La Luna (niveles 91–100), trae la Baja gravedad (aliens más rápidos; la tierra pega menos y lo eléctrico más) y la Lluvia de meteoritos (avisados; los Monster de tierra no reciben daño). Aliens: Selenita (salta por encima del primer Monster) y Meteorín (blindado; al caer deja un cráter que frena al Monster de esa casilla). Jefe: la Reina Lunar, que deja flotando sin poder atacar a los Monster de dos carriles. Monster nuevo: Craterín.' }),
      el('p', { id: 'ayuda-nave', text: 'El Mundo 11, La Nave nodriza (niveles 101–110), es el último: Alarma roja (torretas láser avisadas; los eléctricos no reciben daño) y Apagón. Aliens: Soldado Nodriza (escudo de energía; se teletransporta un poco hacia delante) y Nanodrón (vuela y repara aliens). Jefe final: el Emperador Nodriza, que barre un carril con su láser y, al perder un tercio y dos tercios de vida, levanta un escudo y llama a su escolta. Al vencerlo verás el final y podrás seguir jugando todo. Monster nuevo: Astrín.' }),
      el('h2', { id: 'ayuda-modos', text: 'Modos de juego' }),
      el('p', { text: 'El botón «Modos» del menú abre los modos de juego. Permanentes: la Torre de los Aliens y el modo infinito (que también tiene su botón en el menú). Temporales: eventos de tiempo limitado. «Monster infinito» es el modo infinito con un jefe que cambia cada lunes (Reina Enjambre o Titán Tormenta): cada 5 oleadas sale el jefe, más fuerte cada vez. Se pierde igual: si un alien llega a la base. Paga lo mismo que el infinito y su récord va aparte.' }),
      el('h2', { id: 'ayuda-torre', text: 'La Torre de los Aliens' }),
      el('p', { text: 'Se abre al terminar el Mundo 3 (superar el nivel 30); antes sale con candado. Tiene ' + C.TORRE.plantas + ' plantas, cada una una batalla más difícil que la anterior, y en las plantas ' + C.TORRE.jefes.join(', ') + ' espera un jefe final de la campaña, con su aspecto y sus trucos pero más fuerte: en la 10 el del Mundo 1 o el del 2, en la 20 el de uno de los Mundos 3 a 5 y en la 30 el del 6 o el del 7. Cambian cada semana, y en las plantas normales se cuelan aliens de otros mundos. Se sube en orden: gana la planta que toca para pasar a la siguiente. Si pierdes, puedes reintentarla todas las veces que quieras.' }),
      el('p', { text: 'Cada planta da su premio al superarla: monedas que van subiendo y, desde la planta 6, núcleos alien. Cada 5 plantas hay un cofre: común en la 5, raro en la 10 y la 15, épico en la 20 y la 25 y legendario en la 30, con monedas, núcleos, Muros de emergencia o Refuerzos. En la planta 20 ganas a ' + C.MONSTER.atalayo.nombre + ', un Monster épico exclusivo de la torre, y en la 30 a ' + C.MONSTER.titanor.nombre + ', legendario, y el título «' + C.TITULOS.conquistador_torre.nombre + '». Si ya los tienes, te dan fragmentos.' }),
      el('p', { text: 'La torre vuelve a la planta 1 cada lunes a las 00:00 y puedes subirla otra vez con todos sus premios. Si quieres empezar antes, «Reiniciar» en la pantalla de la torre cuesta ' + C.TORRE.costeReinicio + ' núcleos. En la torre no hay clima ni dificultad Difícil.' }),
      el('h2', { text: 'Tienda: sobres, fragmentos y mejoras' }),
      el('p', { text: 'Los sobres se compran con monedas que ganas jugando (Bronce ' + num(C.SOBRES.bronce.precio) + ', Plata ' + num(C.SOBRES.plata.precio) + ', Oro ' + num(C.SOBRES.oro.precio) + ', Legendario ' + num(C.SOBRES.legendario.precio) + ') y hay un sobre de Bronce gratis cada ' + C.SOBRE_GRATIS.cadaHoras + ' h. Los Monster repetidos se convierten en fragmentos; con fragmentos y monedas los mejoras de nivel o, si siguen la línea del RPG, los evolucionas. No hay pagos reales.' }),
      el('h2', { text: 'Dónde se guarda' }),
      el('p', { text: 'Tu partida se guarda sola en este dispositivo. En Ajustes, «Guardar partida» crea un archivo (en Android va a Descargas, o eliges carpeta) y «Cargar partida» lo abre en otro móvil o en la versión web.' }),
      el('p', { text: 'Si desinstalas la app sin guardar un archivo, se pierde el progreso.' })));
  }
  function acerca(m) {
    const v = g.KK_VERSION || {};
    const estado = el('p', { id: 'estado-actualizacion', class: 'nota' });
    m.append(barra('Acerca de'), el('div', { class: 'texto-largo acerca' },
      el('h2', { text: 'Monster vs Aliens' }), el('p', { id: 'acerca-version', text: 'Versión ' + (v.versionName || '') + ' (' + (v.versionCode || '') + ')' }),
      el('p', { id: 'acerca-estudio', class: 'estudio', text: firmaVersion() }),
      PR.nivelSuperado(perfil, C.ID_NIVEL_FINAL || 110) ? el('button', { class: 'btn', id: 'btn-ver-final', text: 'Ver el final otra vez', onclick: () => ir('final') }) : null,
      el('p', { text: 'Juego sin cuentas, sin anuncios y sin pagos. Datos solo en este dispositivo.' }),
      el('p', { class: 'nota', text: 'Arte: Camachin (kk digital studio). Fuentes Titan One y Fredoka (licencia OFL). Motor: Phaser 3 (licencia MIT).' }),
      el('p', { class: 'nota', id: 'acerca-audio', text: 'Música: Battle Theme A de cynicmusic (CC0). Efectos: Interface Sounds y Short music jingles de Kenney (CC0). Licencias en el proyecto (www/audio/LICENCIAS.md).' }),
      g.KK_PWA ? el('p', { class: 'nota', id: 'acerca-pwa', text: 'Versión web (PWA): se actualiza sola; si hay una versión nueva verás «Recargar».' }) : el('button', { class: 'btn', id: 'btn-buscar-act', text: 'Buscar actualización', onclick: async () => {
        estado.textContent = 'Buscando…'; const r = await ACT.comprobar();
        estado.textContent = r.estado === 'NUEVA' ? 'Hay una versión nueva: ' + r.m.versionName : r.estado === 'AL_DIA' ? 'Tienes la última versión.' : 'No se ha podido comprobar (¿sin conexión?).';
        if (r.estado === 'NUEVA') ACT.pintarAviso($('#aviso-actualizacion'));
      } }), estado));
  }

  // ---------- Guardar / Cargar partida (kk-partida-archivo, como Civili'k 0.10.1) ----------
  const ARCH = g.KKPartidaArchivo.crear({ app: 'monstervsaliens', nombreApp: 'Monster vs Aliens', formato: 1, prefijo: 'monstervsaliens-partida', version: () => (g.KK_VERSION || {}).versionName || '', validar: PR.validar });
  const esApk = () => !!(g.KKNativo && g.KKNativo.esNativo());
  async function menuGuardar() {
    if (!esApk()) return guardarPartidaArchivo('auto');
    const v = await dialogo({ titulo: 'Guardar partida', texto: 'Se guarda un archivo .json con tu progreso.', botones: [{ texto: 'Compartir…', valor: 'compartir', id: 'guardar-compartir' }, { texto: 'Elegir carpeta…', valor: 'carpeta', id: 'guardar-carpeta' }, { texto: 'Guardar en Descargas', valor: 'auto', tipo: 'principal', id: 'guardar-descargas' }] });
    if (v) guardarPartidaArchivo(v);
  }
  async function guardarPartidaArchivo(modo = 'auto') {
    await guardar(); let r;
    try { r = await ARCH.exportar(JSON.parse(JSON.stringify(perfil)), { modo }); }
    catch (err) { return dialogo({ titulo: 'No se ha podido guardar', texto: String((err && err.message) || err).slice(0, 160) }); }
    if (r.estado === 'CANCELADO') return toast('No se ha guardado el archivo');
    if (r.estado === 'GUARDADO') return dialogo({ titulo: 'Partida guardada', texto: 'Archivo: ' + r.nombre + '. Carpeta: ' + (r.carpeta === 'Descargas' ? 'Descargas (Download) de la memoria del móvil' : r.carpeta) + '. Para abrirla: Ajustes > «Cargar partida».' });
    toast(r.estado === 'DESCARGADO' ? 'Partida guardada: ' + r.nombre + ' (Descargas)' : 'Partida lista para compartir: ' + r.nombre, 4000);
  }
  async function cargarPartidaArchivo() {
    const f = await ARCH.elegir(); if (!f) return;
    const r = await ARCH.leer(f);
    if (!r.ok) return dialogo({ titulo: 'No se puede cargar', texto: r.motivo });
    const x = r.datos, sup = Object.values(x.niveles || {}).filter(n => n.ganado > 0).length;
    const ok = await dialogo({ titulo: 'Cargar partida', texto: 'Partida guardada el ' + new Date(r.info.fecha || x.actualizado).toLocaleString('es-ES') + ': ' + num(x.dinero) + ' monedas, ' + sup + ' niveles superados. Sustituye a la partida de este dispositivo. ¿Cargarla?',
      botones: [{ texto: 'Cancelar', valor: false, id: 'dlg-cancelar' }, { texto: 'Cargar', valor: true, tipo: 'principal', id: 'dlg-ok' }] });
    if (!ok) return;
    perfil = PR.migrar(x); const aviso = avisoMigracion(); await guardar(); mazoTemp = null; toast(aviso || 'Partida cargada', aviso ? 7000 : 2600); pantalla = 'inicio'; pintar();
  }

  // Partidas de la 0.1: los Monster retirados pasan a sus equivalentes del plantel de Camachin (ver progreso.js · migrarRetirados)
  function avisoMigracion() {
    const inf = perfil && perfil.migracion02; if (!inf) return null; delete perfil.migracion02;
    const nom = id => (C.MONSTER[id] && C.MONSTER[id].nombre) || ({ guijin: 'Guijín', enredin: 'Enredín', pavesa: 'Pavesa', cobrelo: 'Cobrelo' })[id] || id;
    return 'Monster nuevos: ' + inf.map(x => nom(x.de) + ' → ' + nom(x.a)).join(', ') + '. Conservas sus niveles y fragmentos.';
  }

  // ---------- sistema: Atrás de Android, pausa al salir ----------
  g.MVAAtras = () => {
    if (dialogoAbierto) { dialogoAbierto.cerrar(); if (ctl && ctl.pausado()) ctl.pausar(false); return true; }
    if (ctl) { menuPausa(); return true; }
    if (pantalla !== 'inicio' && pantalla !== 'splash') { atras(); return true; }
    return false;
  };
  g.MVAPausaSistema = si => { if (si && ctl && !ctl.pausado() && !dialogoAbierto) menuPausa(); };
  // Segundo plano (0.5): KKAudioFondo vigila visibilitychange + pause/resume de Capacitor App; la música y los efectos se paran y vuelven al regresar
  const audioFondo = g.KKAudioFondo ? g.KKAudioFondo.vigilar({
    alPausar: () => { if (g.MVASonido && g.MVASonido.pausarTodo) g.MVASonido.pausarTodo(); g.MVAPausaSistema(true); },
    alVolver: () => { if (g.MVASonido && g.MVASonido.reanudar) g.MVASonido.reanudar(); } }) : null;
  if (!audioFondo) document.addEventListener('visibilitychange', () => { if (document.hidden) { if (g.MVASonido && g.MVASonido.pausarTodo) g.MVASonido.pausarTodo(); g.MVAPausaSistema(true); } else if (g.MVASonido && g.MVASonido.reanudar) g.MVASonido.reanudar(); });

  async function arrancar() {
    const guardado = await DB.getMeta('perfil');
    perfil = guardado ? PR.migrar(guardado) : PR.nuevo();
    PR.sincronizarPase(perfil); const aviso = avisoMigracion(); await guardar();
    pantalla = 'splash'; pintar(); if (aviso) toast(aviso, 7000);
    if ((!ESTADO.pruebas || ESTADO.conAviso) && !g.KK_PWA) ACT.montarAviso($('#aviso-actualizacion')).catch(() => { });   // 0.5.1: en la PWA no (se actualiza sola con el service worker)
  }
  // API para las pruebas automáticas (no cambia nada del juego por sí sola)
  g.MVA = { perfil: () => perfil, batalla: () => batalla, escena: () => ctl, ir, pintar: () => pintar(), guardar, empezarBatalla, estado: ESTADO,
    ponerPerfil: async p => { perfil = PR.migrar(p); await guardar(); pantalla = 'inicio'; pintar(); }, ARCH,
    empezarInfinito, jugarTorre: () => jugarTorre(), abrirCofre: (rz, items) => abrirCofre(rz, items), mostrarSobrePase, fichaAlien, audioFondo: () => audioFondo, infoBatalla: () => infoBatalla, mundoElegido: () => mundoElegido, nivelElegido: () => nivelElegido, pantalla: () => pantalla };
  arrancar();
})(window);
