/* Monster vs Aliens · ESCENA DE BATALLA con Phaser 3 (pinta la lógica de logica/batalla.js; no decide nada del juego).
   Arte final de Camachin (0.2), con SUS convenciones (LEEME_monster_vs_aliens.txt):
   - atlas «JSON Hash» nombre.png / nombre@2x.png, una hoja por animación, pivot (0,5; 1) = pies, 12 fps.
     img/monster/monster_<id>_<anim> · img/aliens/alien_<clase>_<anim> · img/proyectiles/proyectil_<tipo> · img/iconos/energia_recogible
   - fondo img/fondos/fondo_mundo1.jpg y su rejilla (C.PANTALLA.celdas: ancla de cada casilla = pies del Monster).
   - fotograma_evento: lo aplica la lógica (retraso evento/fps); aquí solo se lanza la animación cuando llega el evento.
   0.3: arte corregido (personajes al 87–89 % de la celda, sombras sueltas alien_<id>_sombra, muerte de los Monster, golpe y reposo de los aliens):
   ya no hay apaños de escala, altura de vuelo ni desvanecido. HUD montado con layout_hud y las piezas de 08_interfaz (9-slice).
   Barra de vida encima de cada Monster (piezas ui_barra_*; color según C.colorVida). Si falta un archivo, marcador de color para no romper la partida.
   MVAEscena.iniciar({ contenedor, batalla, alTerminar(resumen), alPausa(), alGlobal(id) }) → { pausar, velocidad, destruir, celdaEnPantalla, orbeEnPantalla, cartaEnPantalla, faltan, texturas, … }
   0.5: «Retirar» (pala) funciona tocando el Monster o su casilla y se ve activo (botón pulsado, aviso fijo y casillas ocupadas marcadas);
   sin la cuadrícula verde al elegir carta (solo se marca la carta elegida y la casilla bajo el dedo); barra inferior de habilidades globales con
   enfriamiento; aliens nuevos (archivo C.archivoAlien, variantes sin casco/sin escudo/a punto), insignia de «contra» (a qué clase pegan más),
   avisos de eventos (oleada por un carril), portales, explosiones, siega, excavación y Roquetitán ocupando dos carriles. */
(function (g) {
  'use strict';
  const C = () => g.MVA_CONFIG;
  const PAL = () => (g.MVA_ARTE && g.MVA_ARTE.paleta && g.MVA_ARTE.paleta.colores) || {};
  const hex = s => g.Phaser.Display.Color.HexStringToColor(s).color;

  function iniciar(op) {
    const CF = C(), P = CF.PANTALLA, Q = P.cuadricula, A = CF.ARTE, B = op.batalla, AN = A.animaciones;
    // Las hojas @2x solo se usan si van en el APK (A.con2x) y la pantalla tiene resolución para ello
    const pantallaGrande = (Math.max(1, g.devicePixelRatio || 1) * Math.min(g.innerHeight || 720, (g.innerWidth || 1280) * P.alto / P.ancho)) > 1300;
    const res = A.con2x && pantallaGrande ? 2 : 1, suf = res === 2 ? '@2x' : '';
    const FUENTE_T = "'Titan One', 'Fredoka', sans-serif", FUENTE = "'Fredoka', sans-serif";
    const col = (grupo, n, def) => ((PAL()[grupo] || {})[n]) || def;
    let escena = null, pausado = false, vel = 1, terminado = false, seleccion = null, pala = false, retiradas = 0;
    const sprites = new Map(), faltan = new Set();
    const carpeta = k => k.startsWith('monster_') ? 'monster' : k.startsWith('alien_') ? 'aliens' : k.startsWith('proyectil_') ? 'proyectiles' : k.startsWith('energia_') ? 'iconos' : null;
    const archivoAlien = clase => (CF.archivoAlien ? CF.archivoAlien(clase) : 'alien_' + clase);
    const clasesAlien = (() => { if (B.nivel && B.nivel.infinito) return null; const set = new Set(), pend = B.programa().map(p => p.clase);
      while (pend.length) { const c = pend.pop(); if (set.has(c) || !CF.ALIENS[c]) continue; set.add(c); const d = CF.ALIENS[c];
        for (const x of [].concat(d.invoca || [], d.suelta ? [d.suelta] : [], d.sueltaAlMorir ? [d.sueltaAlMorir.clase] : [])) pend.push(x); }
      return set; })();
    const bases = clasesAlien ? [...clasesAlien].flatMap(c => { const d = CF.ALIENS[c] || {}; return [archivoAlien(c)].concat(d.variante ? [d.variante] : []); }) : null;
    // 0.5.1: también el arte de los objetos que colocan un Monster (Muro de emergencia → Peñascol)
    const MONSTER_ARTE = B.mazo.concat((B.estadoGlobales ? B.estadoGlobales() : []).map(x => ((CF.HABILIDADES_GLOBALES || {})[x.id] || {}).arte).filter(Boolean));
    const necesarias = Object.keys(AN).filter(k => carpeta(k) && (!k.startsWith('monster_') || MONSTER_ARTE.some(id => k.startsWith('monster_' + id + '_')))
      && (!k.startsWith('alien_') || !bases || bases.some(b => k.startsWith(b + '_') && /^(andar|reposo|ataque|golpe|muerte|sombra|salto|explosion)$/.test(k.slice(b.length + 1)))));
    const EFECTOS_05 = ['efecto_baba', 'efecto_cura_zona', 'efecto_pinchos', 'efecto_chicle_charco'];
    const GLOB = (B.estadoGlobales ? B.estadoGlobales() : []).map(x => x.id);
    const dpDe = k => (AN[k] && AN[k].dp) || 128;
    const escala = () => 1 / res;   // 1 dp = 1 px del mundo (1920×1080); la casilla mide 150×130
    const UI = g.MVA_UI || { layouts: {}, nueve: {} }, HUDL = {}; for (const e of ((UI.layouts.hud || {}).elementos || [])) HUDL[e.id] = e;
    const uiRes = pantallaGrande ? 2 : 1, uiSuf = uiRes === 2 ? '@2x' : '';
    const PIEZAS_HUD = ['ui_panel_oscuro', 'ui_panel_claro', 'ui_contador', 'ui_carta_hud_seleccionada', 'ui_carta_hud_sin_energia', 'ui_carta_hud_enfriamiento', 'ui_barra_fondo',
      'ui_barra_relleno_rojo', 'ui_barra_relleno_verde', 'ui_barra_relleno_amarillo', 'ui_barra_bandera_oleada', 'ui_barra_bandera_oleada_pasada', 'ui_boton_redondo_secundario_normal',
      'ui_boton_redondo_secundario_pulsado', 'ui_icono_pausa', 'ui_icono_alien', ...Object.keys(CF.TIPOS).map(t => 'ui_carta_hud_' + t)];
    const ancla = (f, c) => { const k = P.celdas.find(x => x.fila === f && x.columna === c); return k ? { x: k.ancla_x, y: k.ancla_y } : { x: Q.x + (c + 0.5) * Q.ancho, y: Q.y + (f + 1) * Q.alto - 10 }; };
    const xPx = x => Q.x + x * Q.ancho, yPies = f => ancla(f, 0).y;

    class Batalla extends g.Phaser.Scene {
      constructor() { super('batalla'); }
      preload() {
        const L = this.load;
        L.on('loaderror', f => faltan.add(f.key));
        L.image('fondo', op.fondo || 'img/fondos/fondo_mundo' + ((op.batalla && op.batalla.nivel && op.batalla.nivel.mundo) || 1) + '.jpg');
        for (const n of ['icono_energia', 'icono_fragmento']) L.image(n, 'img/iconos/' + n + '@2x.png');
        for (const tipo of Object.keys(CF.TIPOS)) {
          L.image('icono_tipo_' + tipo, 'img/iconos/icono_tipo_' + tipo + '.png');
          L.image('icono_tipo_' + tipo + '_mini', 'img/iconos/icono_tipo_' + tipo + '_mini' + (uiSuf ? uiSuf : '') + '.png');
          L.image('icono_debilidad_' + tipo + '_mini', 'img/iconos/icono_debilidad_' + tipo + '_mini' + (uiSuf ? uiSuf : '') + '.png');
        }
        L.image('ui_alien_insignia', 'img/ui/ui_alien_insignia' + uiSuf + '.png');
        L.image('ui_casilla_libre', 'img/ui/ui_casilla_libre' + uiSuf + '.png');
        L.image('ui_casilla_objetivo', 'img/ui/ui_casilla_objetivo' + uiSuf + '.png');
        L.image('ui_casilla_ocupada', 'img/ui/ui_casilla_ocupada' + uiSuf + '.png');
        L.image('icono_habilidad_especial', 'img/iconos/icono_habilidad_especial' + (uiSuf ? uiSuf : '') + '.png');
        L.atlas('ui_casilla_libre_anim', 'img/ui/ui_casilla_libre_anim' + uiSuf + '.png', 'img/ui/ui_casilla_libre_anim' + uiSuf + '.json');
        L.atlas('ui_carta_seleccionada_anim', 'img/ui/ui_carta_seleccionada_anim' + uiSuf + '.png', 'img/ui/ui_carta_seleccionada_anim' + uiSuf + '.json');
        L.atlas('icono_habilidad_cargada', 'img/iconos/icono_habilidad_cargada' + (uiSuf ? uiSuf : '') + '.png', 'img/iconos/icono_habilidad_cargada' + (uiSuf ? uiSuf : '') + '.json');
        for (const id of B.mazo) L.image('personaje_' + id, 'img/personajes/monster_' + id + '.png');
        for (const k of PIEZAS_HUD) L.image(k, 'img/ui/' + k + uiSuf + '.png');
        for (const k of necesarias) { const c = carpeta(k); L.atlas(k, 'img/' + c + '/' + k + suf + '.png', 'img/' + c + '/' + k + suf + '.json'); }
        for (const t of Object.keys(CF.TIPOS)) L.spritesheet('efecto_' + t, 'img/efectos/1x/efecto_' + t + '.png', { frameWidth: 128, frameHeight: 128 });
        for (const id of GLOB) L.image('hab_' + id, 'img/iconos/hab_' + id + '.png');
        for (const k of EFECTOS_05) L.atlas(k, 'img/efectos/' + k + '.png', 'img/efectos/' + k + '.json');   // arte 0.5 (Camachin), solo @1x
        L.atlas('ui_monster_seleccionado_aura', 'img/ui/ui_monster_seleccionado_aura' + uiSuf + '.png', 'img/ui/ui_monster_seleccionado_aura' + uiSuf + '.json');
        if (bases === null || bases.includes('alien_jefe_agujero')) L.atlas('jefe_agujero_portal', 'img/efectos/jefe_agujero_portal.png', 'img/efectos/jefe_agujero_portal.json');
      }
      create() {
        escena = this;
        for (const k of faltan) if (!this.textures.exists(k) || this.textures.get(k).key === '__MISSING') {
          const gr = this.make.graphics({ add: false }); gr.fillStyle(0xff00ff, 0.8).fillRect(0, 0, 64, 64); gr.generateTexture(k, 64, 64); gr.destroy();
        }
        // Animaciones: una por atlas, con los fotogramas en el orden de sus nombres y los fps/bucle de animaciones.json
        for (const k of necesarias) {
          if (!this.textures.exists(k)) continue;
          const nombres = this.textures.get(k).getFrameNames().sort();
          const frames = nombres.length ? nombres.map(frame => ({ key: k, frame })) : [{ key: k }];
          this.anims.create({ key: k, frames, frameRate: AN[k].fps || A.fps, repeat: AN[k].bucle ? -1 : 0 });
        }
        if (this.textures.exists('jefe_agujero_portal') && !this.anims.exists('jefe_agujero_portal')) this.anims.create({ key: 'jefe_agujero_portal', frames: this.textures.get('jefe_agujero_portal').getFrameNames().sort().map(frame => ({ key: 'jefe_agujero_portal', frame })), frameRate: 12, repeat: 0 });
        for (const t of Object.keys(CF.TIPOS)) if (this.textures.exists('efecto_' + t)) this.anims.create({ key: 'efecto_' + t, frames: this.anims.generateFrameNumbers('efecto_' + t), frameRate: A.fps, repeat: 0 });
        for (const k of EFECTOS_05) if (this.textures.exists(k) && !this.anims.exists(k)) this.anims.create({ key: k, frames: this.textures.get(k).getFrameNames().sort().map(frame => ({ key: k, frame })), frameRate: (AN[k] && AN[k].fps) || 12, repeat: 0 });
        for (const k of ['ui_casilla_libre_anim', 'ui_carta_seleccionada_anim', 'icono_habilidad_cargada', 'ui_monster_seleccionado_aura']) {
          if (!this.textures.exists(k) || this.anims.exists(k)) continue;
          const nombres = this.textures.get(k).getFrameNames().sort();
          if (!nombres.length) continue;
          this.anims.create({ key: k, frames: nombres.map(frame => ({ key: k, frame })), frameRate: 12, repeat: -1 });
        }
        this.add.image(0, 0, 'fondo').setOrigin(0, 0).setDisplaySize(P.ancho, P.alto).setDepth(-10);
        // 0.5.1 · pantalla completa: el fondo se prolonga en espejo por los lados (y arriba/abajo en pantallas más cuadradas) para que no haya bandas
        for (const [x, y, fx, fy] of [[-P.ancho, 0, true, false], [P.ancho, 0, true, false], [0, -P.alto, false, true], [0, P.alto, false, true], [-P.ancho, -P.alto, true, true], [P.ancho, -P.alto, true, true], [-P.ancho, P.alto, true, true], [P.ancho, P.alto, true, true]])
          this.add.image(x, y, 'fondo').setOrigin(0, 0).setDisplaySize(P.ancho, P.alto).setFlip(fx, fy).setDepth(-11);
        ajustarCamara(this);
        this.capaCuadro = this.add.graphics().setDepth(1);
        this.fantasma = this.add.image(0, 0, '__DEFAULT').setVisible(false).setAlpha(0.55).setDepth(2).setOrigin(0.5, 1);
        // 0.5: el Monster seleccionado se marca con el aura de Camachin (sin cuadrícula); el marco rectangular queda solo si falta el arte
        this.aura = this.textures.exists('ui_monster_seleccionado_aura') && !faltan.has('ui_monster_seleccionado_aura') ? this.add.sprite(0, 0, 'ui_monster_seleccionado_aura').setOrigin(0.5, 1).setDepth(1.9).setVisible(false).setScale(1 / uiRes) : null;
        if (this.aura && this.anims.exists('ui_monster_seleccionado_aura')) this.aura.play('ui_monster_seleccionado_aura');
        this.marco = this.add.rectangle(0, 0, Q.ancho - 6, Q.alto - 6).setStrokeStyle(5, 0xffffff, 0.8).setVisible(false).setDepth(2);
        this.marcar = v => { this.marco.setVisible(!!v); if (this.aura) this.aura.setVisible(!!v); };
        this.casillasLibres = this.add.graphics().setDepth(1.5);
        this.capaCasillas = this.add.container(0, 0).setDepth(1.6);
        this.casillaObjetivo = this.add.image(0, 0, 'ui_casilla_objetivo').setVisible(false).setDepth(1.7).setOrigin(0, 0).setDisplaySize(Q.ancho, Q.alto);
        hud(this);
        this.input.on('pointerdown', (pt, sobre) => {
          if (pausado || terminado || (sobre && sobre.length)) return;
          const c = Math.floor((pt.worldX - Q.x) / Q.ancho), f = Math.floor((pt.worldY - Q.y) / Q.alto);
          if (f < 0 || f >= CF.FILAS || c < 0 || c >= CF.COLUMNAS) return;
          if (pala) { if (!retirarEn(f, c)) aviso(this, 'Ahí no hay ningún Monster', col('interfaz', 'texto_claro', '#FFF6E5'), 700); return; }
          if (!seleccion) return;
          const r = B.colocar(seleccion, f, c);
          if (r.ok) { seleccion = null; this.fantasma.setVisible(false); this.marcar(false); if (this.casillaObjetivo) this.casillaObjetivo.setVisible(false); if (g.MVASonido) g.MVASonido.efecto('colocar'); pintarHud(); } else { aviso(this, motivoTexto(r.motivo)); if (g.MVASonido) g.MVASonido.efecto('error'); }
        });
        this.input.on('pointermove', pt => {
          if (!seleccion) { this.marcar(false); if (this.casillaObjetivo) this.casillaObjetivo.setVisible(false); return this.fantasma.setVisible(false); }
          const c = Math.floor((pt.worldX - Q.x) / Q.ancho), f = Math.floor((pt.worldY - Q.y) / Q.alto);
          if (f < 0 || f >= CF.FILAS || c < 0 || c >= CF.COLUMNAS) { this.marcar(false); if (this.casillaObjetivo) this.casillaObjetivo.setVisible(false); return this.fantasma.setVisible(false); }
          const k = 'monster_' + seleccion + '_reposo', p = ancla(f, c), ocupada = !!B.monsterEn(f, c);
          this.fantasma.setTexture(k, primerFrame(this, k)).setScale(escala(A.dp.monster)).setPosition(p.x, p.y).setVisible(true).setTint(ocupada ? 0xff6666 : 0xffffff);
          if (this.aura) { this.marco.setVisible(false); this.aura.setPosition(p.x, p.y + 8).setTint(ocupada ? 0xff6666 : 0xffffff).setVisible(true); }
          else this.marco.setPosition(Q.x + (c + 0.5) * Q.ancho, Q.y + (f + 0.5) * Q.alto).setStrokeStyle(5, ocupada ? 0xff6666 : 0xffffff, 0.8).setVisible(true);
          if (this.casillaObjetivo) {
            const tex = ocupada && this.textures.exists('ui_casilla_ocupada') ? 'ui_casilla_ocupada' : 'ui_casilla_objetivo';
            this.casillaObjetivo.setTexture(tex).setPosition(Q.x + c * Q.ancho, Q.y + f * Q.alto).setDisplaySize(Q.ancho, Q.alto).setVisible(true);
          }
        });
        g.dispatchEvent(new CustomEvent('mva-escena-lista'));
      }
      update(_, dtMs) {
        if (pausado || terminado) return;
        B.paso(Math.min(0.25, dtMs / 1000) * vel);
        for (const e of B.sacarEventos()) evento(this, e);
        sincronizar(this);
        pintarHud();
        if (B.estado !== 'jugando' && !terminado) { terminado = true; this.time.delayedCall(B.estado === 'ganada' ? 900 : 1200, () => op.alTerminar && op.alTerminar(B.resumen())); }
      }
    }

    const motivoTexto = m => ({ energia: 'No tienes energía suficiente', recarga: 'Aún se está recargando', ocupada: 'Esa casilla está ocupada', fuera: 'Fuera de la cuadrícula', dos_carriles: 'Necesita dos carriles libres (esta casilla y la de abajo)' })[m] || 'No se puede';
    // Retirar con la pala: quita el Monster de esa casilla (o de la casilla que tapa, si ocupa dos carriles) y apaga la pala
    function retirarEn(f, c) {
      if (!B.retirar(f, c)) return false;
      retiradas++; pala = false; if (g.MVASonido) g.MVASonido.efecto('retirar'); pintarHud(); return true;
    }
    function aviso(s, t, color = col('interfaz', 'texto_claro', '#FFF6E5'), ms = 1200) {
      if (s.textoAviso) s.textoAviso.destroy();
      s.textoAviso = s.add.text(P.ancho / 2, P.alto / 2, t, { fontFamily: FUENTE_T, fontSize: '68px', color, stroke: col('marca', 'morado_profundo', '#1A0A2A'), strokeThickness: 12 }).setOrigin(0.5).setDepth(5000);
      s.tweens.add({ targets: s.textoAviso, alpha: 0, delay: ms, duration: 400 });
    }


    const vivoM = m => B.monster.includes(m);
    function usarGlobal(s, id) {
      if (pausado || terminado) return;
      const r = B.usarGlobal(id);
      if (!r.ok) { const t = { enfriamiento: 'Aún se está recargando', agotada: 'Ya la has usado', pasiva: 'Activa toda la partida: dobla las monedas', nadie: 'No hay ningún Monster caído que reanimar' }[r.motivo]; if (t) aviso(s, t, col('interfaz', 'texto_claro', '#FFF6E5'), 900); return; }
      if (op.alGlobal) op.alGlobal(id); pintarHud();
    }
    const debilesDe = tipo => Object.keys(CF.TABLA_TIPOS).filter(t => CF.TABLA_TIPOS[t][tipo] === 2);
    function pintarCasillas(s, mostrar) {
      s.capaCasillas = s.capaCasillas || s.add.container(0, 0).setDepth(1.6);
      const capa = s.capaCasillas;
      if (!mostrar) { capa.iterate(ch => ch.setVisible(false)); if (s.casillasLibres) s.casillasLibres.clear(); return; }
      const usaAnim = s.anims.exists('ui_casilla_libre_anim') && s.textures.exists('ui_casilla_libre_anim');
      const tex = usaAnim ? 'ui_casilla_libre_anim' : 'ui_casilla_libre';
      let i = 0;
      for (let f = 0; f < CF.FILAS; f++) for (let c = 0; c < CF.COLUMNAS; c++) {
        if (B.puedeColocar(seleccion, f, c)) continue;
        let sp = capa.list[i];
        if (!sp) { sp = s.add.sprite(0, 0, tex).setOrigin(0, 0).setDisplaySize(Q.ancho, Q.alto); capa.add(sp); }
        else if (sp.texture.key !== tex) sp.setTexture(tex);
        sp.setPosition(Q.x + c * Q.ancho, Q.y + f * Q.alto).setDisplaySize(Q.ancho, Q.alto).setVisible(true).setAlpha(0.9);
        if (usaAnim && sp.anims && !sp.anims.isPlaying) sp.play('ui_casilla_libre_anim');
        i++;
      }
      for (let k = i; k < capa.list.length; k++) { const sp = capa.list[k]; if (sp.anims) sp.anims.stop(); sp.setVisible(false); }
    }

    // ---------- HUD con layout_hud (Camachin): barra de cartas, energía, oleadas con banderas, pausa. «Retirar» va en el hueco entre cartas y oleadas ----------
    let H = null;
    // 9-slice de Phaser con los márgenes de piezas_9slice.json (en px @1x; las texturas pueden ser @2x)
    function nueve(s, x, y, w, h, key, prof) {
      const mg = UI.nueve[key] || { izq: 0, der: 0, arriba: 0, abajo: 0 }, k = uiRes;
      return s.add.nineslice(x, y, key, undefined, w * k, h * k, mg.izq * k, mg.der * k, mg.arriba * k, mg.abajo * k).setOrigin(0, 0).setScale(1 / k).setDepth(prof);
    }
    const pieza = (s, key, d, prof) => s.add.image(d.x, d.y, key).setOrigin(0, 0).setDisplaySize(d.w, d.h).setDepth(prof);
    const txt = (s, d, texto, prof, extra = {}) => {
      const cont = /(#[0-9a-f]{3,8})\s+(\d+)px/i.exec(d.contorno || ''), al = d.alinear || 'centro';
      const t = s.add.text(al === 'izquierda' ? d.x : d.x + (d.w || 0) / 2, d.y + (d.h || 0) / 2, texto, Object.assign({ fontFamily: /Titan/.test(d.fuente) ? FUENTE_T : FUENTE, fontStyle: /700/.test(d.fuente || '') ? 'bold' : '', fontSize: (d.tam || 24) + 'px', color: d.color || '#FFF6E5', stroke: cont ? cont[1] : '#1A0A2A', strokeThickness: (cont ? +cont[2] : 2) * 2 }, extra));
      return t.setOrigin(al === 'izquierda' ? 0 : 0.5, 0.5).setDepth(prof);
    };
    const L0 = (id, def) => HUDL[id] || def;
    // Encoge un texto de Phaser hasta que quepa en ancho × alto (mínimo «min» px)
    function ajustarTexto(t, w, h, min = 11) { let tam = parseInt(t.style.fontSize, 10) || 16; while ((t.width > w || t.height > h) && tam > min) { tam--; t.setFontSize(tam); } return t; }
    function hud(s) {
      H = { cartas: {} };
      const bc = L0('barra_cartas', { x: 16, y: 10, w: 1060, h: 190 }), n = B.mazo.length, c1 = L0('carta_1', { x: 222, y: 26, w: 112, h: 136 }), c2 = L0('carta_2', { x: c1.x + 140 });
      const opx = L0('oleadas_panel', { x: 1196 }).x, kc = Math.min(1, (opx - 120 - c1.x) / (n * (c2.x - c1.x))), paso = (c2.x - c1.x) * kc;   // con más de 6 cartas (solo en pruebas) se encogen
      nueve(s, bc.x, bc.y, Math.max(bc.w, c1.x - bc.x + n * paso + 20), bc.h, 'ui_panel_oscuro', 900);
      const ep = L0('energia_panel', { x: 30, y: 24, w: 170, h: 162 }); nueve(s, ep.x, ep.y, ep.w, ep.h, 'ui_panel_claro', 901);
      const ei = L0('energia_icono', { x: 69, y: 36, w: 92, h: 92 }); s.add.image(ei.x, ei.y, 'icono_energia').setOrigin(0, 0).setDisplaySize(ei.w, ei.h).setDepth(902);
      H.energia = txt(s, L0('energia_valor', { x: 76, y: 132, w: 78, h: 39, tam: 42, fuente: 'Titan One', contorno: '#1A0A2A 4px' }), '0', 902);
      B.mazo.forEach((id, i) => {
        const d = CF.MONSTER[id], x = c1.x + i * paso, y = c1.y, w = c1.w * kc, h = c1.h * kc, prof = 902;
        const brillo = s.add.image(x - 10, y - 10, 'ui_carta_hud_seleccionada').setOrigin(0, 0).setDisplaySize(w + 20, h + 20).setDepth(prof - 1).setVisible(false);
        const brilloAnim = s.textures.exists('ui_carta_seleccionada_anim') ? s.add.sprite(x + w / 2, y + h / 2, 'ui_carta_seleccionada_anim').setDisplaySize(w + 24, h + 24).setDepth(prof - 0.5).setVisible(false) : null;
        const fondo = s.add.image(x, y, 'ui_carta_hud_' + d.tipo).setOrigin(0, 0).setDisplaySize(w, h).setDepth(prof).setInteractive({ useHandCursor: true });
        const img = s.add.image(x + w / 2, y + (12 + 45) * kc, 'personaje_' + id).setDepth(prof + 1); { const f = Math.min(94 * kc / img.width, 88 * kc / img.height); img.setScale(f); }
        nueve(s, x + 4 * kc, y + 120 * kc, 104 * kc, 40 * kc, 'ui_contador', prof + 2);
        s.add.image(x + 14 * kc, y + 123 * kc, 'icono_energia').setOrigin(0, 0).setDisplaySize(34 * kc, 34 * kc).setDepth(prof + 3);
        const coste = txt(s, { x: x + 46 * kc, y: y + 128 * kc, w: 52 * kc, h: 24 * kc, tam: Math.round(22 * kc), fuente: 'Fredoka 700', contorno: '#1A0A2A 2px' }, String(d.coste), prof + 3);
        const sin = s.add.image(x, y, 'ui_carta_hud_sin_energia').setOrigin(0, 0).setDisplaySize(w, h).setDepth(prof + 4).setVisible(false);
        const velo = s.add.image(x, y + h, 'ui_carta_hud_enfriamiento').setOrigin(0, 1).setDisplaySize(w, h).setDepth(prof + 5).setVisible(false);
        const seg = txt(s, { x, y: y + 46 * kc, w, h: 32 * kc, tam: Math.round(30 * kc), fuente: 'Titan One', contorno: '#1A0A2A 3px' }, '', prof + 6);
        fondo.on('pointerdown', () => { if (pausado || terminado) return; pala = false; seleccion = seleccion === id ? null : id; if (!seleccion) { s.fantasma.setVisible(false); s.marcar(false); } pintarHud(); });
        H.cartas[id] = { fondo, img, coste, velo, sin, seg, brillo, brilloAnim, x, y, w, h };
      });
      // Retirar: botón redondo en el hueco entre las cartas y las oleadas
      const xr = c1.x + n * paso + 30 > 1090 ? c1.x + n * paso + 30 : 1088;
      H.pala = s.add.image(xr, 24, 'ui_boton_redondo_secundario_normal').setOrigin(0, 0).setDisplaySize(100, 108).setDepth(901).setInteractive({ useHandCursor: true });
      H.palaTxt = txt(s, { x: xr, y: 52, w: 100, h: 40, tam: 22, fuente: 'Titan One', contorno: '#1A0A2A 3px' }, 'Retirar', 902);
      H.pala.on('pointerdown', () => { if (terminado || pausado) return; seleccion = null; pala = !pala; if (s.fantasma) s.fantasma.setVisible(false); if (s.marco) s.marcar(false); if (s.casillaObjetivo) s.casillaObjetivo.setVisible(false); pintarHud(); });
      H.palaAviso = s.add.text(P.ancho / 2, Q.y - 34, 'Retirar: toca el Monster que quieres quitar', { fontFamily: FUENTE_T, fontSize: '34px', color: '#FFD63F', stroke: '#1A0A2A', strokeThickness: 8 }).setOrigin(0.5).setDepth(1500).setVisible(false);
      H.palaMarcas = s.add.graphics().setDepth(1.65);
      // Habilidades globales: barra inferior (icono + reloj de enfriamiento + usos)
      // 0.5.1: huecos de 176 px y nombre ajustado (hasta 2 líneas, letra que encoge) para que los nombres largos no se monten
      H.globales = {}; const gl = B.estadoGlobales ? B.estadoGlobales() : [], gW = 176, gx0 = P.ancho / 2 - (gl.length * gW) / 2 + (gW - 96) / 2, gy = 940;
      if (gl.length) nueve(s, gx0 - (gW - 96) / 2 - 8, gy - 12, gl.length * gW + 16, 140, 'ui_panel_oscuro', 900);
      gl.forEach((x, i) => {
        const gx = gx0 + i * gW, img = (s.textures.exists('hab_' + x.id) ? s.add.image(gx, gy, 'hab_' + x.id) : s.add.rectangle(gx, gy, 96, 96, 0x6a3fd0)).setOrigin(0, 0).setDisplaySize(96, 96).setDepth(902).setInteractive({ useHandCursor: true });
        const velo = s.add.rectangle(gx, gy + 96, 96, 96, 0x1A0A2A, 0.7).setOrigin(0, 1).setDepth(903).setVisible(false);
        const seg = txt(s, { x: gx, y: gy + 30, w: 96, h: 36, tam: 32, fuente: 'Titan One', contorno: '#1A0A2A 3px' }, '', 904);
        const nom = txt(s, { x: gx - (gW - 96) / 2 + 4, y: gy + 98, w: gW - 8, h: 30, tam: 17, fuente: 'Fredoka 700', contorno: '#1A0A2A 2px' }, x.nombre, 904, { align: 'center', wordWrap: { width: gW - 10 } });
        ajustarTexto(nom, gW - 10, 34, 12); nom.setY(gy + 98 + Math.min(34, nom.height) / 2);
        img.on('pointerdown', () => usarGlobal(s, x.id));
        H.globales[x.id] = { img, velo, seg, nom, x: gx, y: gy };
      });
      // Oleadas: panel, texto, barra con relleno y una bandera por oleada (pasada / pendiente)
      const op = L0('oleadas_panel', { x: 1196, y: 10, w: 590, h: 120 }); nueve(s, op.x, op.y, op.w, op.h, 'ui_panel_oscuro', 900);
      H.oleada = txt(s, L0('oleadas_txt', { x: 1227, y: 36, w: 174, h: 30, tam: 30, fuente: 'Titan One', alinear: 'izquierda', contorno: '#1A0A2A 3px' }), '', 902);
      const oi = L0('oleadas_icono', { x: 1720, y: 30, w: 40, h: 40 }); pieza(s, 'ui_icono_alien', oi, 902);
      const bf = L0('oleadas_barra_fondo', { x: 1230, y: 82, w: 520, h: 30 }); nueve(s, bf.x, bf.y, bf.w, bf.h, 'ui_barra_fondo', 901);
      const brl = L0('oleadas_barra_relleno', { x: 1234, y: 85, w: 245, h: 24 }); H.barraW = bf.w - 8; H.barraOk = nueve(s, brl.x, brl.y, 24, brl.h, 'ui_barra_relleno_rojo', 902);
      // bandera i = fracción de aliens que han salido al terminar la oleada i (la barra avanza con progresoOleadas)
      const prog = B.programa(), tot = Math.max(1, prog.length);
      H.banderas = (B.oleadas || B.nivel.oleadas).map((_, i) => { const f = prog.filter(p => p.oleada <= i).length / tot, x = bf.x + 4 + H.barraW * f - 22;
        return { i, f, img: s.add.image(Math.min(x, bf.x + bf.w - 34), 56, 'ui_barra_bandera_oleada').setOrigin(0, 0).setDisplaySize(44, 44).setDepth(903) }; });
      const bp = L0('boton_pausa', { x: 1804, y: 20, w: 96, h: 104 }); H.pausa = pieza(s, 'ui_boton_redondo_secundario_normal', bp, 901).setInteractive({ useHandCursor: true });
      pieza(s, 'ui_icono_pausa', L0('boton_pausa_icono', { x: 1823, y: 39, w: 58, h: 58 }), 902);
      H.pausa.on('pointerdown', () => { if (terminado) return; op_alPausa(); });
    }
    const op_alPausa = () => op.alPausa && op.alPausa();
    function pintarHud() {
      if (!H) return;
      H.energia.setText(String(Math.floor(B.energia)));
      for (const [id, k] of Object.entries(H.cartas)) {
        const d = CF.MONSTER[id], rec = B.recargas[id] || 0, sin = B.energia < d.coste;
        k.velo.setVisible(rec > 0); if (rec > 0) k.velo.setDisplaySize(k.w, Math.max(1, k.h * rec / d.recarga));
        k.seg.setText(rec > 0 ? String(Math.ceil(rec * 10) / 10).replace('.', ',') : '');
        k.sin.setVisible(!rec && sin); k.brillo.setVisible(seleccion === id);
        if (k.brilloAnim) {
          k.brilloAnim.setVisible(seleccion === id);
          if (seleccion === id && escena.anims.exists('ui_carta_seleccionada_anim') && k.brilloAnim.anims && !k.brilloAnim.anims.isPlaying) k.brilloAnim.play('ui_carta_seleccionada_anim');
          if (seleccion !== id && k.brilloAnim.anims) k.brilloAnim.anims.stop();
        }
        if (seleccion === id) { k.brillo.setAlpha(0.75 + 0.25 * Math.sin((escena && escena.time ? escena.time.now : 0) / 180)); k.brillo.setTint(0xfff4a0); }
        else { k.brillo.setAlpha(1); k.brillo.clearTint(); }
      }
      if (escena) pintarCasillas(escena, false);   // 0.5: sin cuadrícula verde; solo la carta elegida y la casilla bajo el dedo
      H.pala.setTexture(pala ? 'ui_boton_redondo_secundario_pulsado' : 'ui_boton_redondo_secundario_normal').setDisplaySize(100, 108).setTint(pala ? 0xFFD63F : 0xffffff);
      H.palaTxt.setColor(pala ? '#FFD63F' : '#FFF6E5'); H.palaAviso.setVisible(pala);
      H.palaMarcas.clear();
      if (pala) { const t = escena ? escena.time.now : 0, a = 0.55 + 0.3 * Math.sin(t / 160); H.palaMarcas.lineStyle(6, 0xFFD63F, a);
        for (const m of B.monster) H.palaMarcas.strokeRoundedRect(Q.x + m.col * Q.ancho + 6, Q.y + m.fila * Q.alto + 6, Q.ancho - 12, Q.alto * (m.dosCarriles ? 2 : 1) - 12, 16); }
      for (const x of (B.estadoGlobales ? B.estadoGlobales() : [])) { const k = H.globales[x.id]; if (!k) continue;
        const f = x.pasiva ? 0 : x.agotada ? 1 : x.enfriamiento ? Math.min(1, x.cd / x.enfriamiento) : (x.cd > 0 ? 1 : 0);
        k.velo.setVisible(f > 0 || x.agotada).setDisplaySize(96, Math.max(1, 96 * (x.agotada ? 1 : f)));
        k.seg.setText(x.pasiva ? '×2' : x.agotada ? '✓' : x.cd > 0 ? String(Math.ceil(x.cd)) : '');
        k.img.setAlpha(x.lista || x.pasiva ? 1 : 0.75); if (k.img.setTint) { if (x.lista) k.img.clearTint(); else k.img.setTint(0x9a8fb0); } }
      H.barraOk.setSize(Math.max(24, H.barraW * B.progresoOleadas()) * uiRes, H.barraOk.height);
      const pr = B.progresoOleadas(); for (const b of H.banderas) { const pasada = pr >= b.f - 1e-9; if (b.pasada !== pasada) { b.pasada = pasada; b.img.setTexture(pasada ? 'ui_barra_bandera_oleada_pasada' : 'ui_barra_bandera_oleada').setDisplaySize(44, 44); } }
      H.oleada.setText(B.nivel && B.nivel.infinito ? ('Infinito · oleada ' + (B.oleadaInfinita || 1)) : (B.oleadaActual ? 'Oleada ' + B.oleadaActual + '/' + B.totalOleadas : 'Prepárate…'));
    }
    // Barra de vida encima de cada Monster colocado (siempre visible): fondo + relleno verde/amarillo/rojo según C.colorVida
    const BV = { w: 92, h: 18, sobre: 126 };
    function crearBarraVida(s, x, y, prof) {
      const kf = BV.h / 32, kr = (BV.h - 6) / 24;   // las piezas se dibujan a su alto nativo y se escalan
      const fondo = s.add.nineslice(x - BV.w / 2, y, 'ui_barra_fondo', undefined, BV.w / kf * uiRes, 32 * uiRes, 16 * uiRes, 16 * uiRes, 14 * uiRes, 14 * uiRes).setOrigin(0, 0).setScale(kf / uiRes).setDepth(prof);
      const rellenos = {}; for (const c of ['verde', 'amarillo', 'rojo']) rellenos[c] = s.add.nineslice(x - BV.w / 2 + 3, y + 3, 'ui_barra_relleno_' + c, undefined, (BV.w - 6) / kr * uiRes, 24 * uiRes, 12 * uiRes, 12 * uiRes, 10 * uiRes, 10 * uiRes).setOrigin(0, 0).setScale(kr / uiRes).setDepth(prof + 1).setVisible(c === 'verde');
      return { fondo, rellenos, kr, color: 'verde', frac: 1, destruir() { fondo.destroy(); for (const r of Object.values(rellenos)) r.destroy(); } };
    }
    function pintarBarraVida(bv, frac) {
      frac = Math.max(0, Math.min(1, frac)); const color = C().colorVida(frac);
      if (color !== bv.color) { for (const [c, r] of Object.entries(bv.rellenos)) r.setVisible(c === color); bv.color = color; }
      if (Math.abs(frac - bv.frac) > 0.002 || bv.primera !== false) { const r = bv.rellenos[color]; r.setSize(Math.max(24, (BV.w - 6) * frac / bv.kr) * uiRes, r.height); bv.frac = frac; bv.primera = false; }
    }

    // ---------- Entidades ----------
    function primerFrame(s, k) { const n = s.textures.get(k).getFrameNames().sort(); return n[0]; }
    function crearSprite(s, k, x, y, dp, prof) { const sp = s.add.sprite(x, y, k, primerFrame(s, k)).setOrigin(0.5, 1).setScale(escala(dp)).setDepth(prof); if (s.anims.exists(k)) sp.play(k); return sp; }
    const conSombra = clase => s0 => s0.textures.exists('alien_' + clase + '_sombra') && !faltan.has('alien_' + clase + '_sombra');
    // Lanza una animación de una vez y luego vuelve a la de base (reposo / andar)
    function anim(o, an) {
      const sp = o.sp, k = o.base + '_' + an; if (!sp || !sp.scene || !sp.scene.anims.exists(k)) return false;
      sp.play({ key: k, repeat: 0 }, true); o.ocupado = true;
      sp.once('animationcomplete', () => { o.ocupado = false; if (sp.scene && sp.anims.currentAnim && sp.anims.currentAnim.key === k) volverABase(o); });
      return true;
    }
    function volverABase(o) {
      if (o.danoFr != null && (o.estado || 'reposo') === 'reposo' && o.sp.scene && o.sp.scene.textures.exists(o.base + '_dano')) {   // Roquete dañado: 0 leve, 1 medio, 2 grave
        const fr = o.sp.scene.textures.get(o.base + '_dano').getFrameNames().sort(); if (fr.length) { o.sp.stop(); o.sp.setTexture(o.base + '_dano', fr[Math.min(o.danoFr, fr.length - 1)]); return; } }
      const k = o.base + '_' + (o.estado || 'reposo'); if (o.sp.scene && o.sp.scene.anims.exists(k)) o.sp.play({ key: k, repeat: -1 }, true); }
    function efecto05(s, k, x, y, prof = 820) { if (!s.anims.exists(k)) return null; const e = s.add.sprite(x, y, k).setOrigin(0.5, 1).setScale(escala(128)).setDepth(prof); e.play(k); e.once('animationcomplete', () => e.destroy()); return e; }
    function efecto(s, tipo, x, y, esc = 1) { const k = 'efecto_' + tipo; if (!s.anims.exists(k)) return; const e = s.add.sprite(x, y, k).setScale(esc * 0.8).setDepth(800); e.play(k); e.once('animationcomplete', () => e.destroy()); }
    function proyectilVisual(s, tipo, x, y) {
      const k = 'proyectil_' + tipo;
      const sp = s.add.sprite(x, y, k, s.textures.exists(k) ? primerFrame(s, k) : undefined).setOrigin(0.5, 0.5).setScale(escala(A.dp.proyectil) * 1.25).setDepth(700);
      if (s.anims.exists(k)) sp.play(k); return sp;
    }
    const alturaDisparo = 62;   // a media altura del Monster de 128 dp
    function evento(s, e) {
      if (e.tipo === 'coloca') { const m = B.monster.find(x => x.uid === e.uid); if (!m) return; const p = ancla(m.fila + (m.dosCarriles ? 1 : 0), m.col);
        if (e.reanimado) aviso(s, '¡' + CF.MONSTER[m.id].nombre + ' vuelve!', col('marca', 'verde_alien', '#7CFF4F'), 900);
        const o = { sp: crearSprite(s, 'monster_' + m.id + '_reposo', p.x, p.y, A.dp.monster, 10 + (m.fila + (m.dosCarriles ? 1 : 0)) * 10), base: 'monster_' + m.id, tipo: 'monster', estado: 'reposo', pv: m.pv, tGolpe: 0 };
        o.vida = crearBarraVida(s, p.x, p.y - BV.sobre, 880 + m.fila); pintarBarraVida(o.vida, m.pv / m.pvMax);
        o.cargaBarra = s.add.rectangle(p.x - 36, p.y - BV.sobre - 8, 1, 6, 0xF2C230).setOrigin(0, 0.5).setDepth(881 + m.fila);
        o.cargaFondo = s.add.rectangle(p.x - 36, p.y - BV.sobre - 8, 72, 6, 0x1A0A2A, 0.7).setOrigin(0, 0.5).setDepth(880 + m.fila);
        if (m.emergencia) { o.emergencia = true; o.cargaBarra.setVisible(false); o.cargaFondo.setVisible(false); s.tweens.add({ targets: o.sp, scaleY: { from: o.sp.scaleY * 0.2, to: o.sp.scaleY }, duration: 300, ease: 'Back.Out' }); }   // 0.5.1: muro que sale del suelo
        else if (s.textures.exists('icono_habilidad_cargada')) {
          o.cargaIcono = s.add.sprite(p.x + 48, p.y - BV.sobre - 8, 'icono_habilidad_cargada').setDisplaySize(28, 28).setDepth(882 + m.fila).setVisible(false);
        }
        o.sp.setInteractive({ useHandCursor: true });
        o.sp.on('pointerdown', ev => { ev.stopPropagation && ev.stopPropagation(); if (pausado || terminado) return;
          if (pala) { if (vivoM(m)) retirarEn(m.fila, m.col); return; }
          const r = B.activarHabilidad && B.activarHabilidad(m.uid);
          if (r && r.ok) { if (g.MVASonido) g.MVASonido.efecto('habilidad'); aviso(s, (r.hab && r.hab.nombre) || '¡Habilidad!', col('marca', 'amarillo_energia', '#F2C230'), 900); }
          else if (r && r.motivo === 'carga') aviso(s, 'Aún se está cargando', col('interfaz', 'texto_claro', '#FFF6E5'), 700);
        });
        sprites.set(e.uid, o); }
      else if (e.tipo === 'aparece') { const a = B.aliens.find(x => x.uid === e.uid); if (!a) return; const base = archivoAlien(a.clase), k = base + '_andar';
        const o = { sp: crearSprite(s, k, xPx(a.x), yPies(a.fila), dpDe(k), 12 + a.fila * 10 + (a.vuela ? 6 : 0)), base, baseOriginal: base, tipo: 'alien', estado: 'andar', tGolpe: 0 };
        if (conSombra(a.clase)(s)) o.sombra = crearSprite(s, base + '_sombra', xPx(a.x), yPies(a.fila), dpDe(base + '_sombra'), 11 + a.fila * 10);   // sombra suelta en el suelo (volador, nave, nodriza)
        const altoSpr = dpDe(k) * escala(dpDe(k)), yIns = o.sp.y - altoSpr - 4, profI = o.sp.depth + 1;
        // 0.5: los aliens son neutros; la insignia solo sale si pegan más a una clase de Monster («contra»): icono de rol (si Camachin lo entrega) o texto corto
        const contra = Object.keys(a.contra || (CF.ALIENS[a.clase] || {}).contra || {});
        if (contra.length) {
          const etiqueta = contra.map(r => '+' + (CF.ROLES[r] || r).split(' ')[0]).join(' '), wP = Math.max(92, 16 + etiqueta.length * 11);
          const placa = s.textures.exists('ui_alien_insignia') ? s.add.image(o.sp.x, yIns, 'ui_alien_insignia').setOrigin(0.5, 1).setDisplaySize(wP, 32).setDepth(profI) : s.add.rectangle(o.sp.x, yIns, wP, 32, 0x1A0A2A, 0.8).setOrigin(0.5, 1).setDepth(profI);
          const icos = contra.filter(r => s.textures.exists('icono_contra_' + r + '_mini'));
          const t = icos.length ? null : s.add.text(o.sp.x, yIns - 16, etiqueta, { fontFamily: FUENTE, fontStyle: 'bold', fontSize: '18px', color: '#FFD63F', stroke: '#1A0A2A', strokeThickness: 4 }).setOrigin(0.5).setDepth(profI + 1);
          const iconos = icos.map((r, iIco) => s.add.image(o.sp.x - 12 * icos.length + 24 * iIco + 12, yIns - 16, 'icono_contra_' + r + '_mini').setDisplaySize(24, 24).setDepth(profI + 1));
          o.tipoIcono = { seguir() { placa.x = o.sp.x; placa.y = o.sp.y - altoSpr - 4; if (t) { t.x = o.sp.x; t.y = placa.y - 16; } iconos.forEach((ic, iIco) => { ic.x = o.sp.x - 12 * iconos.length + 24 * iIco + 12; ic.y = placa.y - 16; }); },
            destruir() { placa.destroy(); if (t) t.destroy(); iconos.forEach(ic => ic.destroy()); } };
        }
        sprites.set(e.uid, o);
        if (a.jefe) aviso(s, '¡Llega ' + ((CF.ALIENS[a.clase] && CF.ALIENS[a.clase].nombre) || 'el jefe') + '!', col('interfaz', 'peligro', '#E5384A'), 1600); }
      else if (e.tipo === 'ataque' || e.tipo === 'genera' || e.tipo === 'suelta' || e.tipo === 'invoca') { const o = sprites.get(e.uid); if (o) anim(o, e.anim || 'ataque'); }
      else if (e.tipo === 'golpe') { const o = sprites.get(e.uid); if (o) { const t = s.time.now; if (!o.ocupado && t - (o.tGolpe || 0) > 500) { o.tGolpe = t; anim(o, 'golpe'); } efecto(s, e.tipoAtaque, o.sp.x, o.sp.y - 60, e.eficacia > 1 ? 1.4 : e.eficacia < 1 ? 0.7 : 1); } }
      else if (e.tipo === 'muere' || e.tipo === 'muere_monster' || e.tipo === 'retira') {
        const o = sprites.get(e.uid); if (!o) return; sprites.delete(e.uid);
        if (o.vida) o.vida.destruir();
        if (o.tipoIcono && o.tipoIcono.destruir) o.tipoIcono.destruir(); else if (o.tipoIcono && o.tipoIcono.destroy) o.tipoIcono.destroy();
        if (o.cargaBarra) o.cargaBarra.destroy();
        if (o.cargaFondo) o.cargaFondo.destroy();
        if (o.cargaIcono) o.cargaIcono.destroy();
        if ((e.tipo === 'muere' || e.tipo === 'muere_monster') && g.MVASonido) g.MVASonido.efecto(e.tipo === 'muere' ? 'muerte' : 'muerte');
        if (e.tipo === 'muere_monster' && op.vibrar) op.vibrar(60);
        if (e.tipo === 'retira') { if (o.sombra) o.sombra.destroy(); return o.sp.destroy(); }
        const k = o.base + '_muerte';
        if (o.sombra) s.tweens.add({ targets: o.sombra, alpha: 0, duration: 400, onComplete: () => o.sombra.destroy() });
        if (s.anims.exists(k)) { o.sp.play({ key: k, repeat: 0 }); o.sp.once('animationcomplete', () => o.sp.destroy()); } else o.sp.destroy();
      }
      else if (e.tipo === 'disparo') sprites.set(e.uid, { sp: proyectilVisual(s, e.tipoAtaque, xPx(e.x), yPies(e.fila) - alturaDisparo), tipo: 'proyectil' });
      else if (e.tipo === 'impacto') { const o = sprites.get(e.uid); if (o) { o.sp.destroy(); sprites.delete(e.uid); } }
      else if (e.tipo === 'golpe_cerca') { const y = yPies(e.fila) - alturaDisparo, sp = proyectilVisual(s, e.tipoAtaque, xPx(e.x0) + 30, y); s.tweens.add({ targets: sp, x: xPx(e.x), duration: 140, onComplete: () => sp.destroy() }); }
      else if (e.tipo === 'area') {
        const x = xPx(e.x), y = yPies(e.fila) - 50, c = s.add.circle(x, y, e.radio * Q.ancho, hex(col('tipos', e.tipoAtaque, CF.TIPOS[e.tipoAtaque].color)), 0.32).setDepth(750);
        s.tweens.add({ targets: c, alpha: 0, scale: 1.3, duration: 450, onComplete: () => c.destroy() }); efecto(s, e.tipoAtaque, x, y, 1.3);
      }
      else if (e.tipo === 'orbe') {
        const x = xPx(e.x), y = yPies(e.fila) - 40, k = 'energia_recogible';
        const o = s.add.sprite(x, e.origen === 'cielo' ? 170 : y, k, s.textures.exists(k) ? primerFrame(s, k) : undefined).setOrigin(0.5, 0.5).setScale(escala(A.dp.orbe) * 1.45).setDepth(1000);
        if (s.anims.exists(k)) o.play(k);
        o.setInteractive(new g.Phaser.Geom.Circle(o.width / 2, o.height / 2, o.width * 0.62), g.Phaser.Geom.Circle.Contains);
        o.on('pointerdown', () => { if (pausado || terminado) return; if (B.recoger(e.uid)) { o.disableInteractive(); s.tweens.add({ targets: o, x: 62, y: 84, scale: 0.3, duration: 350, onComplete: () => o.destroy() }); sprites.delete(e.uid); pintarHud(); } });
        if (e.origen === 'cielo') s.tweens.add({ targets: o, y, duration: 1600, ease: 'Sine.easeOut' }); else s.tweens.add({ targets: o, y: y - 30, duration: 300, yoyo: true });
        sprites.set(e.uid, { sp: o, tipo: 'orbe' });
      }
      else if (e.tipo === 'orbe_fin') { const o = sprites.get(e.uid); if (o) { sprites.delete(e.uid); s.tweens.add({ targets: o.sp, alpha: 0, duration: 300, onComplete: () => o.sp.destroy() }); } }
      else if (e.tipo === 'oleada') aviso(s, e.final ? '¡Oleada final!' : 'Oleada ' + e.n, e.final ? col('interfaz', 'peligro', '#E5384A') : col('interfaz', 'texto_claro', '#FFF6E5'), 1400);
      else if (e.tipo === 'oleada_infinita') aviso(s, 'Oleada ' + e.n, col('interfaz', 'texto_claro', '#FFF6E5'), 900);
      else if (e.tipo === 'ganada') { if (g.MVASonido) g.MVASonido.efecto('victoria'); aviso(s, '¡Victoria!', col('marca', 'verde_alien', '#7CFF4F'), 3000); }
      else if (e.tipo === 'perdida') { if (g.MVASonido) g.MVASonido.efecto('derrota'); aviso(s, B.nivel && B.nivel.infinito ? 'Récord: oleada ' + (B.oleadaInfinita || 1) : '¡Los aliens han llegado a la base!', col('interfaz', 'peligro', '#E5384A'), 3000); }
      else if (e.tipo === 'habilidad') { const o = sprites.get(e.uid); if (o) { const fl = s.add.circle(o.sp.x, o.sp.y - 60, 70, 0xF2C230, 0.35).setDepth(850); s.tweens.add({ targets: fl, alpha: 0, scale: 1.8, duration: 450, onComplete: () => fl.destroy() }); } }
      else if (e.tipo === 'recoge' && g.MVASonido) g.MVASonido.efecto('energia');
      else if (e.tipo === 'aviso') { aviso(s, e.texto || '¡Atención!', col('interfaz', 'peligro', '#E5384A'), 2200);
        if (typeof e.fila === 'number') { const r = s.add.rectangle(Q.x, Q.y + e.fila * Q.alto, Q.ancho * CF.COLUMNAS, Q.alto, 0xE5384A, 0.28).setOrigin(0, 0).setDepth(1.4); s.tweens.add({ targets: r, alpha: 0, duration: 450, yoyo: true, repeat: 3, onComplete: () => r.destroy() }); } }
      else if (e.tipo === 'casco_roto' || e.tipo === 'escudo_roto' || e.tipo === 'bomba_aviso') { const o = sprites.get(e.uid), a = B.aliens.find(x => x.uid === e.uid), d = a && CF.ALIENS[a.clase];
        if (o && d && d.variante && s.anims.exists(d.variante + '_andar')) { o.base = d.variante; volverABase(o); }
        if (o && e.tipo !== 'bomba_aviso') { const fl = s.add.circle(o.sp.x, o.sp.y - 60, 46, e.tipo === 'casco_roto' ? 0xC8D0DA : 0x5AD2FF, 0.6).setDepth(850); s.tweens.add({ targets: fl, alpha: 0, scale: 1.8, duration: 380, onComplete: () => fl.destroy() }); }
        if (o && e.tipo === 'bomba_aviso') s.tweens.add({ targets: o.sp, scale: o.sp.scale * 1.12, duration: 160, yoyo: true, repeat: 5 }); }
      else if (e.tipo === 'escudo_vuelve') { const o = sprites.get(e.uid); if (o) { o.base = o.baseOriginal; volverABase(o); } }
      else if (e.tipo === 'explota') { const ob = sprites.get(e.uid); if (ob && s.anims.exists('alien_bomba_explosion')) efecto05(s, 'alien_bomba_explosion', ob.sp.x, ob.sp.y, 865);
        const x = Q.x + (e.col + 0.5) * Q.ancho, y = Q.y + (e.fila + 0.5) * Q.alto, c = s.add.circle(x, y, Q.ancho * 1.4, 0xFF6A00, 0.55).setDepth(860);
        s.tweens.add({ targets: c, alpha: 0, scale: 1.4, duration: 500, onComplete: () => c.destroy() }); efecto(s, 'fuego', x, y, 2); if (op.vibrar) op.vibrar(120); if (g.MVASonido) g.MVASonido.efecto('golpe'); }
      else if (e.tipo === 'portal') { for (const [x, f] of [[e.de.x, e.de.fila], [e.a.x, e.a.fila]]) { const px = xPx(x), py = yPies(f) - 60;
          if (s.anims.exists('jefe_agujero_portal')) { const p = s.add.sprite(px, py, 'jefe_agujero_portal').setDepth(840); p.play('jefe_agujero_portal'); p.once('animationcomplete', () => p.destroy()); }
          else { const c = s.add.ellipse(px, py, 120, 150, 0xA050FF, 0.5).setDepth(840); s.tweens.add({ targets: c, alpha: 0, duration: 600, onComplete: () => c.destroy() }); } }
        const o = sprites.get(e.uid); if (o) o.sp.y = yPies(e.a.fila); }
      else if (e.tipo === 'cambia_carril') { const o = sprites.get(e.uid); if (o && !o.ocupado) anim(o, 'salto'); if (o) { const f = s.add.text(o.sp.x, o.sp.y - 130, e.a < e.de ? '↑' : '↓', { fontFamily: FUENTE_T, fontSize: '48px', color: '#FFD63F', stroke: '#1A0A2A', strokeThickness: 6 }).setOrigin(0.5).setDepth(900); s.tweens.add({ targets: f, alpha: 0, y: f.y - 30, duration: 600, onComplete: () => f.destroy() }); } }
      else if (e.tipo === 'siega') { const x = xPx(e.x) - Q.ancho, y = yPies(e.fila) - 80, c = s.add.arc(x, y, Q.ancho * 1.6, 120, 240, false, 0xF2C230, 0.45).setDepth(860); s.tweens.add({ targets: c, alpha: 0, angle: -40, duration: 450, onComplete: () => c.destroy() }); if (op.vibrar) op.vibrar(80); }
      else if (e.tipo === 'excava') { const o = sprites.get(e.uid); if (o) { o.sp.setAlpha(0.3); aviso(s, '¡Excava!', col('interfaz', 'peligro', '#E5384A'), 700); } }
      else if (e.tipo === 'emerge') { const o = sprites.get(e.uid); if (o) { o.sp.setAlpha(1); s.cameras.main.shake(250, 0.006); } }
      else if (e.tipo === 'baba') { const o = sprites.get(e.uid); if (o) efecto05(s, 'efecto_baba', o.sp.x, o.sp.y); }
      else if (e.tipo === 'espinas') { const o = sprites.get(e.uid); if (o) efecto05(s, 'efecto_pinchos', o.sp.x, o.sp.y, o.sp.depth + 1); }
      else if (e.tipo === 'cura') { const o = sprites.get(e.uid); if (o && s.time.now - (o.tCura || 0) > 900) { o.tCura = s.time.now; efecto05(s, 'efecto_cura_zona', o.sp.x, o.sp.y, o.sp.depth + 1); } }
      else if (e.tipo === 'pega') { const o = sprites.get(e.uid); if (o) efecto05(s, 'efecto_chicle_charco', o.sp.x, o.sp.y, o.sp.depth - 1); if (o) { o.sp.setTint(0xFF8AD8); s.time.delayedCall(900, () => o.sp.scene && o.sp.clearTint()); } }
      else if (e.tipo === 'charco') { const r = s.add.rectangle(Q.x, Q.y + e.fila * Q.alto + Q.alto * 0.55, Q.ancho * CF.COLUMNAS, Q.alto * 0.4, 0xFF8AD8, 0.25).setOrigin(0, 0).setDepth(1.3); s.tweens.add({ targets: r, alpha: 0, delay: 1500, duration: 800, onComplete: () => r.destroy() }); }
      else if (e.tipo === 'cura_alien') { const o = sprites.get(e.uid); if (o) { const c = s.add.circle(o.sp.x, o.sp.y - 60, 34, 0x7CFF4F, 0.45).setDepth(850); s.tweens.add({ targets: c, alpha: 0, y: c.y - 30, duration: 500, onComplete: () => c.destroy() }); } }
      else if (e.tipo === 'global') { if (g.MVASonido) g.MVASonido.efecto('habilidad'); aviso(s, e.nombre || '¡Habilidad!', col('marca', 'amarillo_energia', '#F2C230'), 900);
        for (const f of (e.filas || [])) { const r = s.add.rectangle(Q.x, Q.y + f * Q.alto, Q.ancho * CF.COLUMNAS, Q.alto, 0xF2C230, 0.3).setOrigin(0, 0).setDepth(1.4); s.tweens.add({ targets: r, alpha: 0, duration: 700, onComplete: () => r.destroy() }); } }
    }
    function sincronizar(s) {
      for (const a of B.aliens) {
        const o = sprites.get(a.uid); if (!o) continue;
        const yObj = yPies(a.fila); o.sp.x = xPx(a.x); o.sp.y = Math.abs(o.sp.y - yObj) < 2 ? yObj : o.sp.y + (yObj - o.sp.y) * 0.2; if (o.sombra) { o.sombra.x = o.sp.x; o.sombra.y = o.sp.y; } if (o.tipoIcono && o.tipoIcono.seguir) o.tipoIcono.seguir();
        const quiere = B.estado !== 'jugando' ? 'reposo' : a.comiendo ? 'ataque' : 'andar';   // «andar» también es el vuelo estacionario; al acabar, reposo
        if (o.estado !== quiere) { o.estado = quiere; if (!o.ocupado) volverABase(o); }
      }
      const ahora = s.time.now;
      for (const m of B.monster) {   // Monster mordido: animación «golpe» (como mucho cada 0,7 s)
        const o = sprites.get(m.uid); if (!o) continue;
        if (m.pv < o.pv && !o.ocupado && ahora - o.tGolpe > 700) { o.tGolpe = ahora; anim(o, 'golpe'); }
        if (AN[o.base + '_dano']) { const r = m.pv / m.pvMax, d = r < 0.25 ? 2 : r < 0.5 ? 1 : r < 0.75 ? 0 : null; if (d !== o.danoFr) { o.danoFr = d; if (!o.ocupado) volverABase(o); } }
        if (o.vida) pintarBarraVida(o.vida, m.pv / m.pvMax);
        if (o.cargaBarra && !o.emergencia) { const f = Math.max(0, Math.min(1, (m.carga || 0) / 100)); o.cargaBarra.width = 72 * f; o.cargaBarra.fillColor = f >= 1 ? 0x7CFF4F : 0xF2C230; o.cargaBarra.setVisible(!o.emergencia);
          if (o.cargaIcono) { o.cargaIcono.setPosition(o.sp.x + 48, o.sp.y - BV.sobre - 8).setVisible(f >= 1); if (f >= 1 && s.anims.exists('icono_habilidad_cargada') && o.cargaIcono.anims && !o.cargaIcono.anims.isPlaying) o.cargaIcono.play('icono_habilidad_cargada'); if (f < 1 && o.cargaIcono.anims) o.cargaIcono.anims.stop(); } }
        if (m.escudoT > 0) o.sp.setTint(0x9BD7FF); else if (o.emergencia) o.sp.setTint(0xFFCF9A); else o.sp.clearTint();
        o.pv = m.pv;
      }
      for (const p of B.proyectiles) { const o = sprites.get(p.uid); if (o) o.sp.x = xPx(p.x); }
    }

    // 0.5.1 · pantalla completa: el lienzo de Phaser ocupa TODA la pantalla (sin bandas). El campo de 1920×1080 va centrado y, si el
    // notch o los bordes redondeados (safe areas) lo pisarían, la cámara se aleja un poco. Lo que sobra a los lados es el fondo en espejo.
    function vista() {
      const vw = Math.max(1, g.innerWidth || P.ancho), vh = Math.max(1, g.innerHeight || P.alto), w = Math.round(Math.max(P.ancho, P.alto * vw / vh)), h = Math.round(Math.max(P.alto, P.ancho * vh / vw));
      const sa = g.MVALienzo && g.MVALienzo.margenes ? g.MVALienzo.margenes() : { l: 0, r: 0, t: 0, b: 0 }, u = w / vw;   // px de pantalla → unidades del juego
      const libreX = w - 2 * Math.max(sa.l, sa.r) * u, libreY = h - 2 * Math.max(sa.t, sa.b) * u;
      const zoom = Math.min(1, libreX / P.ancho, libreY / P.alto);
      return { w, h, zoom: Math.round(zoom * 1000) / 1000 };
    }
    let VISTA = vista();
    function ajustarCamara(sc) { const cam = sc.cameras.main; cam.setSize(VISTA.w, VISTA.h); cam.setZoom(VISTA.zoom); cam.centerOn(P.ancho / 2, P.alto / 2); }
    const juego = new g.Phaser.Game({
      type: g.Phaser.AUTO, parent: op.contenedor, width: VISTA.w, height: VISTA.h, backgroundColor: col('marca', 'morado_profundo', '#1A0A2A'), banner: false,
      scale: { mode: g.Phaser.Scale.FIT, autoCenter: g.Phaser.Scale.CENTER_BOTH }, input: { activePointers: 2 },
      render: { antialias: true, preserveDrawingBuffer: !!op.capturas }, scene: [Batalla], audio: { noAudio: true }
    });
    function aPantalla(x, y) { const r = juego.canvas.getBoundingClientRect(), V = VISTA; return { x: r.left + ((x - P.ancho / 2) * V.zoom + V.w / 2) * r.width / V.w, y: r.top + ((y - P.alto / 2) * V.zoom + V.h / 2) * r.height / V.h }; }
    const alCambiar = () => { const v = vista(); if (v.w !== VISTA.w || v.h !== VISTA.h || v.zoom !== VISTA.zoom) { VISTA = v; try { juego.scale.setGameSize(v.w, v.h); } catch (_) { } if (escena) ajustarCamara(escena); } };
    g.addEventListener('resize', alCambiar);
    return {
      juego, resolucion: res, faltan: () => [...faltan],
      texturas: () => necesarias.filter(k => escena && escena.textures.exists(k) && !faltan.has(k)),
      animaciones: () => necesarias.filter(k => escena && escena.anims.exists(k)),
      necesarias: () => necesarias.slice(),
      pausar(si) { pausado = !!si; if (escena) si ? escena.tweens.pauseAll() : escena.tweens.resumeAll(); },
      pausado: () => pausado,
      velocidad(x) { vel = Math.max(0.1, Math.min(50, +x || 1)); },
      seleccionar(id) { seleccion = id; pala = false; pintarHud(); },
      pala(si) { if (si !== undefined) { pala = !!si; if (pala) seleccion = null; pintarHud(); } return pala; },
      retiradas: () => retiradas,
      palaEnPantalla: () => H && H.pala ? aPantalla(H.pala.x + 50, H.pala.y + 54) : null,
      globalEnPantalla(id) { const k = H && H.globales && H.globales[id]; return k ? aPantalla(k.x + 48, k.y + 48) : null; },
      monsterEnPantalla(uid) { const o = sprites.get(uid); return o ? aPantalla(o.sp.x, o.sp.y - 50) : null; },
      auraVisible: () => !!(escena && escena.aura && escena.aura.visible),
      texturaDe(uid) { const o = sprites.get(uid); return o ? o.sp.texture.key + ':' + (o.sp.frame && o.sp.frame.name) : null; },
      cuadriculaVisible: () => !!(escena && escena.capaCasillas && escena.capaCasillas.list.some(x => x.visible)),
      celdaEnPantalla: (f, c) => aPantalla(Q.x + (c + 0.5) * Q.ancho, Q.y + (f + 0.5) * Q.alto),
      orbeEnPantalla(uid) { const o = sprites.get(uid); return o ? aPantalla(o.sp.x, o.sp.y) : null; },
      cartaEnPantalla(id) { const k = H && H.cartas[id]; return k ? aPantalla(k.x + k.w / 2, k.y + k.h / 2 - 20) : null; },
      barraVida(uid) { const o = sprites.get(uid); return o && o.vida ? { color: o.vida.color, frac: o.vida.frac, visible: o.vida.fondo.visible && o.vida.rellenos[o.vida.color].visible, y: o.vida.fondo.y, x: o.vida.fondo.x } : null; },
      sombra(uid) { const o = sprites.get(uid); return o && o.sombra ? { x: o.sombra.x, y: o.sombra.y, spX: o.sp.x } : null; },
      animDe(uid) { const o = sprites.get(uid); return o && o.sp.anims && o.sp.anims.currentAnim ? o.sp.anims.currentAnim.key : null; },
      vista: () => Object.assign({}, VISTA),
      destruir() { terminado = true; g.removeEventListener('resize', alCambiar); try { juego.destroy(true); } catch (_) { } }
    };
  }
  g.MVAEscena = { iniciar };
})(window);
