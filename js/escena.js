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
      && (!k.startsWith('alien_') || !bases || bases.some(b => k.startsWith(b + '_') && /^(andar|reposo|ataque|golpe|muerte|sombra|salto|explosion|rearmarse|marcar|escudo|lanzar|congelar|reflejar|sumergirse|emerger|invocar|rayo|morder|reparar|meteoritos|pisoton|teletransporte|laser)$/.test(k.slice(b.length + 1)))));
    // 0.7 · efectos de casilla de Camachin (atlas @1x, 12 fps); los «_BUCLE» se repiten mientras dura el efecto
    const EFECTOS_07 = ['efecto_casilla_llamas', 'efecto_charco_toxico', 'efecto_claro_luz', 'efecto_cortina_humo', 'efecto_lenguetazo', 'efecto_muro_obsidiana', 'efecto_muro_obsidiana_aparecer', 'efecto_muro_obsidiana_romper'];
    const BUCLE_07 = ['efecto_casilla_llamas', 'efecto_charco_toxico', 'efecto_claro_luz', 'efecto_cortina_humo', 'efecto_muro_obsidiana'];
    const EFECTOS_05 = ['efecto_baba', 'efecto_cura_zona', 'efecto_pinchos', 'efecto_chicle_charco', 'efecto_area_titanor'];
    const GLOB = (B.estadoGlobales ? B.estadoGlobales() : []).map(x => x.id);
    const dpDe = k => (AN[k] && AN[k].dp) || 128;
    let CLIMA = B.clima && CF.CLIMAS ? CF.CLIMAS[B.clima] : null, VIS = CLIMA && CLIMA.efectos ? CLIMA.efectos.vision : undefined;   // 0.6 · clima del nivel (0.8: puede cambiarlo el Titán Tormenta)
    // 0.8 · evento Monster infinito: el jefe de la semana (Titán Tormenta) invoca climas en mitad de la batalla → se precarga su arte
    const JEFE_EV = B.nivel && B.nivel.jefeEvento ? (CF.ALIENS[B.nivel.jefeEvento] || {}) : {}, CLIMAS_TITAN = (JEFE_EV.titan && JEFE_EV.titan.climas) || [];
    const A08 = g.MVA_ARTE08 || { efectos: {}, proyectiles: [] }, EFECTOS_08 = ['efecto_marca_dron', 'efecto_apagon_chispa'];
    // 0.9 · efectos de Camachin del Mundo 9 (hielo y ventisca): atlas (con JSON) e imágenes sueltas
    const A09 = g.MVA_ARTE09 || { efectos: {}, proyectiles: [] }, EF09 = A09.efectos || {}, EFECTOS_09 = Object.keys(EF09).filter(k => !EF09[k].imagen), IMAGENES_09 = Object.keys(EF09).filter(k => EF09[k].imagen);
    const AT09 = new Map();   // Monster aturdidos (hielo / sin gravedad): uid → objetos visuales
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
        this._fondoArchivo = op.fondo || 'img/fondos/fondo_mundo' + ((op.batalla && op.batalla.nivel && op.batalla.nivel.mundo) || 1) + '.jpg';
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
        if (CLIMA || CLIMAS_TITAN.length) {   // 0.7 · arte de clima de Camachin (img/efectos, @1x); si falta, se usan las texturas generadas
          for (const k of ['efecto_lluvia_gota', 'efecto_niebla_banco', 'efecto_niebla_jiron', 'efecto_ceniza_copo', 'efecto_ceniza_brasa', 'efecto_ceniza_velo']) L.image(k, 'img/efectos/' + k + '.png');
          for (const k of EFECTOS_CLIMA) L.atlas(k, 'img/efectos/' + k + '.png', 'img/efectos/' + k + '.json');
          for (const k of ['efecto_apagon_oscuridad', 'efecto_apagon_luz']) L.image(k, 'img/efectos/' + k + '.png');   // 0.8 · apagón
        }
        for (const id of CLIMAS_TITAN) if (CF.CLIMAS[id]) L.image('icono_clima_' + id, 'img/iconos/' + (CF.CLIMAS[id].icono || 'clima_' + id) + (uiSuf ? uiSuf : '') + '.png');   // 0.8
        for (const k of EFECTOS_08) L.atlas(k, 'img/efectos/' + k + '.png', 'img/efectos/' + k + '.json');   // 0.8 · Dron Vigía y apagón
        for (const k of A08.proyectiles || []) L.image(k, 'img/proyectiles/' + k + '.png');
        for (const k of A09.proyectiles || []) if (!(A08.proyectiles || []).includes(k)) L.image(k, 'img/proyectiles/' + k + '.png');   // 0.9 · proyectil_lunar, proyectil_meteorito…
        for (const k of EFECTOS_09) L.atlas(k, 'img/efectos/' + k + '.png', 'img/efectos/' + k + '.json');   // 0.9 · hielo
        for (const k of IMAGENES_09) L.image(k, 'img/efectos/' + k + '.png');   // 0.9 · ventisca   // 0.8 · coche del Mecha Chatarrero e imán de Tuerca
        if (CLIMA) L.image('icono_clima', 'img/iconos/' + (CLIMA.icono || 'clima_' + B.clima) + (uiSuf ? uiSuf : '') + '.png');   // 0.6
        for (const k of EFECTOS_05) L.atlas(k, 'img/efectos/' + k + '.png', 'img/efectos/' + k + '.json');   // arte 0.5 (Camachin), solo @1x
        for (const k of EFECTOS_07) L.atlas(k, 'img/efectos/' + k + '.png', 'img/efectos/' + k + '.json');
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
        for (const k of EFECTOS_08) if (this.textures.exists(k) && !this.anims.exists(k)) this.anims.create({ key: k, frames: this.textures.get(k).getFrameNames().filter(f => f !== '__BASE').sort().map(frame => ({ key: k, frame })), frameRate: 12, repeat: (A08.efectos[k] || {}).bucle ? -1 : 0 });
        if (CLIMAS_TITAN.length) animsClima(this);
        for (const k of EFECTOS_09) if (this.textures.exists(k) && !this.anims.exists(k)) this.anims.create({ key: k, frames: this.textures.get(k).getFrameNames().filter(f => f !== '__BASE').sort().map(frame => ({ key: k, frame })), frameRate: EF09[k].fps || 12, repeat: EF09[k].bucle ? -1 : 0 });
        for (const k of EFECTOS_07) if (this.textures.exists(k) && !this.anims.exists(k)) this.anims.create({ key: k, frames: this.textures.get(k).getFrameNames().filter(f => f !== '__BASE').sort().map(frame => ({ key: k, frame })), frameRate: 12, repeat: BUCLE_07.includes(k) ? -1 : 0 });
        for (const k of EFECTOS_05) if (this.textures.exists(k) && !this.anims.exists(k)) this.anims.create({ key: k, frames: this.textures.get(k).getFrameNames().sort().map(frame => ({ key: k, frame })), frameRate: (AN[k] && AN[k].fps) || 12, repeat: 0 });
        for (const k of ['ui_casilla_libre_anim', 'ui_carta_seleccionada_anim', 'icono_habilidad_cargada', 'ui_monster_seleccionado_aura']) {
          if (!this.textures.exists(k) || this.anims.exists(k)) continue;
          const nombres = this.textures.get(k).getFrameNames().sort();
          if (!nombres.length) continue;
          this.anims.create({ key: k, frames: nombres.map(frame => ({ key: k, frame })), frameRate: 12, repeat: -1 });
        }
        this.add.image(0, 0, 'fondo').setOrigin(0, 0).setDisplaySize(P.ancho, P.alto).setDepth(-10);
        // 0.7 · pantalla completa: fuera del fondo (1920×1080) va un MARCO decorativo (madera morada con remate dorado, colores de los paneles del HUD)
        // en lugar del fondo en espejo de la 0.5.1 (duplicaba el portal de los aliens y la muralla). Todo queda FUERA del campo: no tapa la rejilla ni el HUD.
        marcoPantalla(this);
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
        hud(this); montarBarraJefe(this);
        if (CLIMA) montarClima(this);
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
        sincronizar(this); estados09();
        if (CLIMA) pasoClima(this, Math.min(0.25, dtMs / 1000) * vel);
        if (B.humo && (B.humo.length || HUMOS.size)) pasoHumo(this);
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


    // ---------- 0.7 · marco de los lados (pantallas anchas) y de arriba/abajo (pantallas más cuadradas) ----------
    function texturaMarco(s) {
      if (s.textures.exists('kk_marco')) return;
      const T = 256, c = s.textures.createCanvas('kk_marco', T, T), x = c.getContext();
      let sem = 7; const az = () => (sem = (sem * 16807) % 2147483647) / 2147483647;
      const tablas = ['#2C1548', '#27123F', '#2F1850', '#291444'];
      for (let k = 0; k < 4; k++) {   // tablones verticales con veta suave
        x.fillStyle = tablas[k]; x.fillRect(k * 64, 0, 64, T);
        for (let v = 0; v < 7; v++) { x.strokeStyle = 'rgba(160,110,220,' + (0.04 + az() * 0.05) + ')'; x.lineWidth = 1 + az() * 1.5; x.beginPath(); const x0 = k * 64 + 6 + az() * 52; x.moveTo(x0, 0);
          for (let y = 0; y <= T; y += 32) x.lineTo(x0 + Math.sin((y + v * 40) / 37) * 3, y); x.stroke(); }
        x.fillStyle = '#170A26'; x.fillRect(k * 64, 0, 2, T);   // junta entre tablones
        x.fillStyle = 'rgba(255,255,255,0.05)'; x.fillRect(k * 64 + 2, 0, 1, T);
      }
      for (let n = 0; n < 900; n++) { x.fillStyle = az() < 0.5 ? 'rgba(0,0,0,0.10)' : 'rgba(200,160,255,0.05)'; x.fillRect(az() * T, az() * T, 1 + az() * 2, 1 + az() * 2); }
      c.refresh();
    }
    function marcoPantalla(s) {
      texturaMarco(s);
      const W = P.ancho, H = P.alto, E = 760, ORO = 0xF2C230, ORO2 = 0xFFE58A, OSC = 0x1A0A2A;   // E: lo que puede verse fuera del campo (pantallas hasta ~3:1 o 4:3)
      // 4 tiras solo por fuera del campo (nada se dibuja debajo del fondo: más ligero en móviles y en el navegador sin GPU)
      for (const [x, y, w, h] of [[-E, -E, W + 2 * E, E], [-E, H, W + 2 * E, E], [-E, 0, E, H], [W, 0, E, H]])
        s.add.tileSprite(x, y, w, h, 'kk_marco').setOrigin(0, 0).setDepth(-12).setName('marco').setTilePosition(x, y);
      const gr = s.add.graphics().setDepth(-9).setName('marco_remate');
      // sombra hacia fuera (el fondo parece hundido dentro del marco)
      for (let k = 0; k < 10; k++) { gr.fillStyle(OSC, 0.09); gr.fillRect(-26 - k * 6, -26 - k * 6, W + 52 + k * 12, 6); gr.fillRect(-26 - k * 6, H + 20 + k * 6, W + 52 + k * 12, 6); gr.fillRect(-26 - k * 6, -26 - k * 6, 6, H + 52 + k * 12); gr.fillRect(W + 20 + k * 6, -26 - k * 6, 6, H + 52 + k * 12); }
      // remate dorado (solo por fuera del borde del fondo): línea oscura, oro, brillo y otra línea oscura
      const banda = (d, g, color, a) => { gr.fillStyle(color, a); gr.fillRect(-d - g, -d - g, W + 2 * (d + g), g); gr.fillRect(-d - g, H + d, W + 2 * (d + g), g); gr.fillRect(-d - g, -d, g, H + 2 * d); gr.fillRect(W + d, -d, g, H + 2 * d); };
      banda(0, 4, OSC, 1); banda(4, 14, ORO, 1); banda(8, 3, ORO2, 0.85); banda(18, 4, OSC, 1); banda(22, 3, 0x7A4FB0, 0.9);
      // remaches dorados a lo largo del remate y adornos en las esquinas
      const remache = (cx, cy, r) => { gr.fillStyle(OSC, 1); gr.fillCircle(cx, cy, r + 3); gr.fillStyle(ORO, 1); gr.fillCircle(cx, cy, r); gr.fillStyle(ORO2, 1); gr.fillCircle(cx - r * 0.3, cy - r * 0.3, r * 0.38); };
      for (let xx = 120; xx < W - 60; xx += 160) { remache(xx, -48, 7); remache(xx, H + 48, 7); }
      for (let yy = 100; yy < H - 40; yy += 160) { remache(-48, yy, 7); remache(W + 48, yy, 7); }
      for (const [cx, cy] of [[-11, -11], [W + 11, -11], [-11, H + 11], [W + 11, H + 11]]) { gr.fillStyle(OSC, 1); gr.fillCircle(cx, cy, 26); gr.fillStyle(ORO, 1); gr.fillCircle(cx, cy, 21); gr.fillStyle(0x7A4FB0, 1); gr.fillCircle(cx, cy, 11); gr.fillStyle(ORO2, 1); gr.fillCircle(cx - 4, cy - 4, 4); }
      // banda de paneles dorados en el centro de cada lado (como la cabecera del HUD), solo si ese lado se ve
      const panel = (x0, y0, w, h) => { gr.fillStyle(OSC, 1); gr.fillRoundedRect(x0 - 5, y0 - 5, w + 10, h + 10, 22); gr.fillStyle(ORO, 1); gr.fillRoundedRect(x0, y0, w, h, 18); gr.fillStyle(0x3B1E5A, 1); gr.fillRoundedRect(x0 + 8, y0 + 8, w - 16, h - 16, 12); gr.fillStyle(0x7A4FB0, 0.35); gr.fillRoundedRect(x0 + 8, y0 + 8, w - 16, (h - 16) * 0.4, 12); };
      panel(-200, H / 2 - 160, 110, 320); panel(W + 90, H / 2 - 160, 110, 320); panel(W / 2 - 220, -200, 440, 110); panel(W / 2 - 220, H + 90, 440, 110);
      for (const [cx, cy] of [[-145, H / 2], [W + 145, H / 2], [W / 2, -145], [W / 2, H + 145]]) { remache(cx, cy - 0, 12); }
    }

    // ---------- 0.6 · CLIMA: lluvia (gotas + charcos), niebla (banco a la derecha + jirones) y tormenta (lluvia fuerte, relámpagos y rayos avisados) ----------
    // Todo se dibuja con texturas generadas aquí (sin arte nuevo). Las capas van por debajo del HUD (prof. 870–899).
    const CAPA = {};
    const EFECTOS_CLIMA = ['efecto_lluvia_salpicadura', 'efecto_rayo', 'efecto_rayo_aviso', 'efecto_rayo_impacto', 'efecto_erupcion_aviso', 'efecto_erupcion_meteorito', 'efecto_erupcion_impacto', 'efecto_tormenta_aviso', 'efecto_tormenta_descarga', 'efecto_tormenta_arco'];
    const hayArte = (s, k) => s.textures.exists(k) && !faltan.has(k);
    function animsClima(s) {
      const E7 = Object.assign({}, ((g.MVA_ARTE07 || {}).efectos) || {}, A08.efectos || {});
      for (const k of EFECTOS_CLIMA) if (hayArte(s, k) && !s.anims.exists(k)) {
        const nombres = s.textures.get(k).getFrameNames().sort(); if (!nombres.length) continue;
        s.anims.create({ key: k, frames: nombres.map(frame => ({ key: k, frame })), frameRate: (E7[k] && E7[k].fps) || 12, repeat: E7[k] && E7[k].bucle ? -1 : 0 });
      }
    }
    function texturasClima(s) {
      if (!s.textures.exists('kk_gota')) { const gr = s.make.graphics({ add: false }); gr.fillStyle(0xCFE8FF, 1).fillRect(0, 0, 3, 34); gr.generateTexture('kk_gota', 3, 34); gr.destroy(); }
      if (!s.textures.exists('kk_niebla')) { const c = s.textures.createCanvas('kk_niebla', 512, 256), x = c.getContext(), gd = x.createRadialGradient(256, 128, 10, 256, 128, 250);
        gd.addColorStop(0, 'rgba(235,240,245,0.9)'); gd.addColorStop(0.6, 'rgba(225,232,240,0.45)'); gd.addColorStop(1, 'rgba(220,228,236,0)'); x.save(); x.scale(1, 0.5); x.fillStyle = gd; x.fillRect(0, 0, 512, 512); x.restore(); c.refresh(); }
      if (!s.textures.exists('kk_niebla_borde')) { const c = s.textures.createCanvas('kk_niebla_borde', 256, 8), x = c.getContext(), gd = x.createLinearGradient(0, 0, 256, 0);
        gd.addColorStop(0, 'rgba(214,222,230,0)'); gd.addColorStop(1, 'rgba(214,222,230,0.78)'); x.fillStyle = gd; x.fillRect(0, 0, 256, 8); c.refresh(); }
    }
    function montarClima(s) {
      texturasClima(s); animsClima(s);
      const V = CLIMA.visual || {}, W = P.ancho, Hh = P.alto, cosas = [];
      if (V.oscuro) cosas.push(CAPA.oscuro = s.add.rectangle(-W, -Hh, W * 3, Hh * 3, 0x0B1A33, V.oscuro).setOrigin(0, 0).setDepth(870));
      if (V.lluvia) {
        const n = V.lluvia;
        const gota = hayArte(s, 'efecto_lluvia_gota') ? 'efecto_lluvia_gota' : 'kk_gota';
        CAPA.lluvia = s.add.particles(0, -60, gota, { x: { min: -W * 0.4, max: W * 1.4 }, lifespan: 1100, speedY: { min: 1250, max: 1650 }, speedX: { min: -300, max: -220 }, rotate: 11,
          scaleY: gota === 'kk_gota' ? { min: 0.7, max: 1.3 } : { min: 0.4, max: 0.75 }, scaleX: gota === 'kk_gota' ? 1 : 0.6, alpha: { start: gota === 'kk_gota' ? 0.55 : 0.7, end: 0.3 }, quantity: Math.max(1, Math.round(2 * n)), frequency: 14 }).setDepth(880);
        cosas.push(CAPA.lluvia); CAPA.tChapoteo = 0;
      }
      if (V.niebla && VIS !== undefined) {
        const x0 = Q.x + VIS * Q.ancho;
        CAPA.nieblaBorde = s.add.image(x0 - 220, -Hh, 'kk_niebla_borde').setOrigin(0, 0).setDisplaySize(260, Hh * 3).setDepth(875);
        const velo = V.ceniza && hayArte(s, 'efecto_ceniza_velo'), banco = velo || hayArte(s, 'efecto_niebla_banco'), jiron = hayArte(s, 'efecto_niebla_jiron') ? 'efecto_niebla_jiron' : 'kk_niebla';
        CAPA.nieblaMuro = s.add.rectangle(x0 + 39, -Hh, W * 2, Hh * 3, V.ceniza ? 0x8E8780 : 0xD6DEE6, banco ? 0.34 : 0.5).setOrigin(0, 0).setDepth(875);
        CAPA.jirones = [];
        if (banco) {   // bancos de niebla de Camachin (tileables en X), uno por fila, que se desplazan despacio
          CAPA.bancos = [];
          for (let f = -1; f <= CF.FILAS; f++) { const b = s.add.tileSprite(x0 - 40, Q.y + f * Q.alto - 40, W * 2, 256, velo ? 'efecto_ceniza_velo' : 'efecto_niebla_banco').setOrigin(0, 0).setDepth(875.5).setAlpha(0.75); b.vt = 10 + ((f + 2) * 7) % 12; if (V.ceniza && !velo) b.setTint(0x9A928A); CAPA.bancos.push(b); }
          cosas.push(...CAPA.bancos);
        }
        for (let k = 0; k < 9; k++) { const j = s.add.image(x0 - 300 + (k % 3) * 380 + (k * 97) % 160, Q.y + (k * 137) % (Q.alto * 5), jiron).setDepth(876).setAlpha(0.2 + (k % 3) * 0.06).setScale(1.3 + (k % 4) * 0.25);
          j.vx = -(14 + (k * 7) % 18); if (V.ceniza) j.setTint(0x8A8480); CAPA.jirones.push(j); }
        for (let k = 0; k < 4; k++) { const j = s.add.image(Q.x + k * 420, Q.y + 80 + k * 150, jiron).setDepth(874).setAlpha(0.12).setScale(1.6); j.vx = -(8 + k * 3); j.suelto = true; if (V.ceniza) j.setTint(0x8A8480); CAPA.jirones.push(j); }
        cosas.push(CAPA.nieblaBorde, CAPA.nieblaMuro, ...CAPA.jirones);
        CAPA.nieblaTxt = s.add.text(x0 + 70, Q.y + Q.alto * 5 + 12, V.ceniza ? 'Ceniza' : 'Niebla', { fontFamily: FUENTE, fontStyle: 'bold', fontSize: '24px', color: '#FFFFFF', stroke: '#3A4654', strokeThickness: 5 }).setDepth(877).setAlpha(0.85);
        cosas.push(CAPA.nieblaTxt);
      }
      if (V.ceniza) {   // 0.7 · copos de ceniza cayendo despacio (provisional, sin arte de Camachin)
        if (!s.textures.exists('kk_ceniza')) { const gr = s.make.graphics({ add: false }); gr.fillStyle(0xB8B0A8, 1).fillCircle(4, 4, 4); gr.generateTexture('kk_ceniza', 8, 8); gr.destroy(); }
        const copo = hayArte(s, 'efecto_ceniza_copo') ? 'efecto_ceniza_copo' : 'kk_ceniza';   // copos de Camachin (y alguna brasa, ~1 de cada 6)
        CAPA.lluvia = s.add.particles(0, -40, copo, { x: { min: -W * 0.2, max: W * 1.2 }, lifespan: 5200, speedY: { min: 160, max: 260 }, speedX: { min: -70, max: -20 }, scale: copo === 'kk_ceniza' ? { min: 0.5, max: 1.3 } : { min: 0.6, max: 1.2 },
          alpha: { start: 0.8, end: 0.2 }, quantity: 2, frequency: 40 }).setDepth(880);
        cosas.push(CAPA.lluvia);
        if (hayArte(s, 'efecto_ceniza_brasa')) { CAPA.brasas = s.add.particles(0, -40, 'efecto_ceniza_brasa', { x: { min: -W * 0.2, max: W * 1.2 }, lifespan: 4600, speedY: { min: 180, max: 280 }, speedX: { min: -80, max: -30 },
          scale: { min: 0.6, max: 1.1 }, alpha: { start: 1, end: 0.3 }, quantity: 1, frequency: 120 }).setDepth(880.5); cosas.push(CAPA.brasas); }
      }
      if (V.apagon) {   // 0.8 · apagón (Camachin): oscuridad sobre el campo y una luz sobre cada Monster
        CAPA.apagon = hayArte(s, 'efecto_apagon_oscuridad') ? s.add.image(-W, -Hh, 'efecto_apagon_oscuridad').setOrigin(0, 0).setDisplaySize(W * 3, Hh * 3).setDepth(871).setAlpha(0.85)
          : s.add.rectangle(-W, -Hh, W * 3, Hh * 3, 0x05080F, 0.55).setOrigin(0, 0).setDepth(871);
        cosas.push(CAPA.apagon); CAPA.luces = new Map(); CAPA.tChispa = 1.5;
      }
      if (V.meteoros) { CAPA.flash = s.add.rectangle(-W, -Hh, W * 3, Hh * 3, 0xFF7A30, 0).setOrigin(0, 0).setDepth(895); }
      if (V.relampagos) { CAPA.flash = s.add.rectangle(-W, -Hh, W * 3, Hh * 3, 0xFFFFFF, 0).setOrigin(0, 0).setDepth(895); CAPA.tFlash = 4 + Math.random() * 5; }
      // 0.9 · ventisca (ráfagas y velo de Camachin que se desplazan + nieve), hielo (suelo helado), baja gravedad (polvo que flota) y alarma roja
      if (V.ventisca || V.hielo) {
        if (!s.textures.exists('kk_copo')) { const gr = s.make.graphics({ add: false }); gr.fillStyle(0xFFFFFF, 1).fillCircle(4, 4, 4); gr.generateTexture('kk_copo', 8, 8); gr.destroy(); }
        const copo = hayArte(s, 'efecto_ventisca_copo') ? 'efecto_ventisca_copo' : 'kk_copo', vt = !!V.ventisca;
        CAPA.nieve = s.add.particles(0, -40, copo, { x: { min: -W * 0.2, max: W * 1.4 }, lifespan: vt ? 2600 : 5200, speedY: vt ? { min: 220, max: 360 } : { min: 90, max: 160 }, speedX: vt ? { min: -520, max: -360 } : { min: -40, max: 10 },
          scale: { min: 0.6, max: 1.4 }, alpha: { start: 0.9, end: 0.3 }, quantity: vt ? 3 : 1, frequency: vt ? 30 : 60 }).setDepth(880);
        cosas.push(CAPA.nieve);
      }
      if (V.ventisca) {
        const capas = [];
        for (const [k, dep, al, v] of [['efecto_ventisca_velo', 878, 0.35, 40], ['efecto_ventisca_rafaga', 879, 0.55, 170]]) if (hayArte(s, k)) { const ts = s.add.tileSprite(-W * 0.1, Q.y - 40, W * 1.2, Q.alto * 5 + 80, k).setOrigin(0, 0).setDepth(dep).setAlpha(al); ts.vx = v; capas.push(ts); }
        const mover = (t, dt) => { let vivo = false; for (const c of capas) if (c.scene) { vivo = true; c.tilePositionX += c.vx * dt / 1000; } if (!vivo) s.events.off('update', mover); };
        if (capas.length) s.events.on('update', mover);
        CAPA.ventisca = capas; cosas.push(...capas);
      }
      if (V.hielo) {
        if (hayArte(s, 'efecto_hielo_suelo')) { for (let f = 0; f < CF.FILAS; f++) for (let c = 0; c < CF.COLUMNAS; c++) if ((f * 7 + c * 3) % 4 === 0) cosas.push(s.add.image(Q.x + (c + 0.5) * Q.ancho, Q.y + (f + 1) * Q.alto, 'efecto_hielo_suelo').setOrigin(0.5, 1).setDisplaySize(Q.ancho, Q.alto).setDepth(1.3).setAlpha(0.6)); }
        else cosas.push(s.add.rectangle(Q.x, Q.y, Q.ancho * CF.COLUMNAS, Q.alto * CF.FILAS, 0xBFEFFF, 0.12).setOrigin(0, 0).setDepth(1.3));
      }
      if (V.polvo) {   // provisional (sin arte de Camachin): motas de polvo lunar que suben despacio
        if (!s.textures.exists('kk_polvo')) { const gr = s.make.graphics({ add: false }); gr.fillStyle(0xE8E4FF, 1).fillCircle(3, 3, 3); gr.generateTexture('kk_polvo', 6, 6); gr.destroy(); }
        CAPA.polvo = s.add.particles(0, Hh + 20, 'kk_polvo', { x: { min: 0, max: W }, lifespan: 7000, speedY: { min: -60, max: -25 }, speedX: { min: -15, max: 15 }, scale: { min: 0.6, max: 1.6 }, alpha: { start: 0.7, end: 0 }, quantity: 1, frequency: 120 }).setDepth(880);
        cosas.push(CAPA.polvo);
      }
      if (V.alarma && s.textures.exists('efecto_alarma_luz')) {   // 0.9 · velo rojo de Camachin que parpadea (0 → 0,8 → 0 en 1 s)
        CAPA.alarma = s.add.image(W / 2, Hh / 2, 'efecto_alarma_luz').setDisplaySize(W * 3, Hh * 3).setDepth(894).setAlpha(0); cosas.push(CAPA.alarma);
        s.tweens.add({ targets: CAPA.alarma, alpha: 0.8, duration: 500, yoyo: true, repeat: -1 });
      } else if (V.alarma) {   // sin arte: luz roja de alarma que late
        CAPA.alarma = s.add.rectangle(-W, -Hh, W * 3, Hh * 3, 0xFF2030, 0).setOrigin(0, 0).setDepth(894); cosas.push(CAPA.alarma);
        s.tweens.add({ targets: CAPA.alarma, fillAlpha: 0.14, duration: 750, yoyo: true, repeat: -1 });
      }
      CAPA.todo = cosas; CAPA.marcas = new Map(); CAPA.visible = true;
      // Ficha del clima en el HUD (abajo a la derecha del campo): icono + nombre; al tocarla recuerda qué hace
      const yC = Q.y + Q.alto * 5 + 8, xC = P.ancho - 300;
      CAPA.chip = nueve(s, xC, yC, 270, 64, 'ui_panel_oscuro', 903);
      const kIc = s.textures.exists('icono_clima_' + B.clima) && !faltan.has('icono_clima_' + B.clima) ? 'icono_clima_' + B.clima : 'icono_clima';
      const ic = s.textures.exists(kIc) && !faltan.has(kIc) && (kIc !== 'icono_clima' || !CLIMAS_TITAN.length) ? s.add.image(xC + 12, yC + 6, kIc).setOrigin(0, 0).setDisplaySize(52, 52).setDepth(904) : null;
      CAPA.chipTxt = s.add.text(xC + 74, yC + 32, CLIMA.nombre, { fontFamily: FUENTE_T, fontSize: '30px', color: CLIMA.color || '#FFF6E5', stroke: '#1A0A2A', strokeThickness: 6 }).setOrigin(0, 0.5).setDepth(904);
      const zona = s.add.zone(xC, yC, 270, 64).setOrigin(0, 0).setDepth(905).setInteractive({ useHandCursor: true });
      zona.on('pointerdown', () => { const l = CF.textosClima ? CF.textosClima(B.clima) : []; avisoClima(s, CLIMA.nombre + (B.climaActivo() ? '' : ' (despejado)'), l.join('\n'), 3200); });
      CAPA.chipIcono = ic; CAPA.zona = zona;
      // Aviso al empezar (también hay diálogo antes de la batalla): nombre y efectos
      avisoClima(s, CLIMA.nombre, (CF.textosClima ? CF.textosClima(B.clima) : []).join('\n'), 3600);
    }
    // 0.8 · el Titán Tormenta cambia el clima en mitad de la batalla (o lo quita al morir): se desmonta todo y se monta el nuevo
    function cambiarClimaVisual(s, id) {
      const todo = new Set([...(CAPA.todo || []), ...(CAPA.jirones || []), ...(CAPA.bancos || []), CAPA.chip, CAPA.chipTxt, CAPA.chipIcono, CAPA.zona, CAPA.flash, CAPA.nieblaBorde, CAPA.nieblaMuro, CAPA.nieblaTxt, CAPA.oscuro, CAPA.lluvia, CAPA.brasas, CAPA.apagon]);
      if (CAPA.marcas) for (const m of CAPA.marcas.values()) m.forEach(x => todo.add(x));
      if (CAPA.luces) for (const l of CAPA.luces.values()) todo.add(l);
      for (const o of todo) if (o && o.scene && o.destroy) { s.tweens.killTweensOf(o); o.destroy(); }
      for (const k of Object.keys(CAPA)) delete CAPA[k];
      CLIMA = id && CF.CLIMAS[id] ? CF.CLIMAS[id] : null; VIS = CLIMA && CLIMA.efectos ? CLIMA.efectos.vision : undefined;
      for (const o of sprites.values()) if (o.tipo === 'alien' && o.sp && o.sp.scene) { o.sp.setAlpha(o.alfa || 1); o.enNiebla = false; }
      if (CLIMA) montarClima(s); else aviso(s, '¡Se despeja!', col('interfaz', 'texto_claro', '#FFF6E5'), 1400);
    }
    // Rótulo de clima (más pequeño que el aviso grande, para que quepan los efectos)
    function avisoClima(s, titulo, texto, ms) {
      if (s.avisoClima) s.avisoClima.forEach(o => o.destroy());
      const y = Q.y + 40, t1 = s.add.text(P.ancho / 2, y, titulo, { fontFamily: FUENTE_T, fontSize: '56px', color: CLIMA.color || '#FFF6E5', stroke: '#1A0A2A', strokeThickness: 10 }).setOrigin(0.5, 0).setDepth(4990);
      const t2 = s.add.text(P.ancho / 2, y + 74, texto, { fontFamily: FUENTE, fontStyle: 'bold', fontSize: '26px', color: '#FFF6E5', stroke: '#1A0A2A', strokeThickness: 6, align: 'center', wordWrap: { width: 1250 } }).setOrigin(0.5, 0).setDepth(4990);
      const fondo = s.add.rectangle(P.ancho / 2, y - 14, Math.max(t1.width, t2.width) + 80, t1.height + t2.height + 60, 0x1A0A2A, 0.72).setOrigin(0.5, 0).setDepth(4989);
      s.avisoClima = [fondo, t1, t2];
      s.tweens.add({ targets: s.avisoClima, alpha: 0, delay: ms, duration: 500, onComplete: () => { (s.avisoClima || []).forEach(o => o.destroy()); s.avisoClima = null; } });
    }
    function verCapas(s, si) {
      if (CAPA.visible === si) return; CAPA.visible = si;
      for (const o of CAPA.todo || []) { if (!o) continue; const a0 = o === CAPA.oscuro ? (CLIMA.visual || {}).oscuro : o.alpha0 !== undefined ? o.alpha0 : (o.alpha0 = o.alpha);
        if (o === CAPA.lluvia) { if (si) o.start(); else o.stop(); continue; } s.tweens.add({ targets: o, alpha: si ? a0 : 0, duration: 600 }); }
      for (const m of CAPA.marcas.values()) m.forEach(x => x.destroy()); CAPA.marcas.clear();
    }
    function pasoClima(s, dt) {
      if (!dt) return; const activo = B.climaActivo(); verCapas(s, activo); if (!activo) return;
      const V = CLIMA.visual || {};
      if (CAPA.bancos) for (const b of CAPA.bancos) b.tilePositionX += b.vt * dt;
      if (CAPA.jirones) for (const j of CAPA.jirones) { j.x += j.vx * dt; const x0 = Q.x + VIS * Q.ancho; if (j.x < (j.suelto ? Q.x - 400 : x0 - 380)) j.x = j.suelto ? P.ancho + 300 : P.ancho + 200; }
      if (V.lluvia) { CAPA.tChapoteo -= dt; if (CAPA.tChapoteo <= 0) { CAPA.tChapoteo = 0.09 / V.lluvia;   // charcos: ondas que salen al caer las gotas en el campo
        const x = Q.x + Math.random() * Q.ancho * CF.COLUMNAS, y = Q.y + Math.random() * Q.alto * CF.FILAS;
        if (s.anims.exists('efecto_lluvia_salpicadura')) { const c = s.add.sprite(x, y, 'efecto_lluvia_salpicadura').setOrigin(0.5, 1).setDepth(3).setAlpha(0.85).setScale(0.8); c.play('efecto_lluvia_salpicadura'); c.once('animationcomplete', () => c.destroy()); }
        else { const c = s.add.ellipse(x, y, 10, 4).setStrokeStyle(2, 0xDDEEFF, 0.6).setDepth(3); s.tweens.add({ targets: c, scaleX: 3.2, scaleY: 3.2, alpha: 0, duration: 520, onComplete: () => c.destroy() }); } } }
      if (CAPA.luces) {   // 0.8 · apagón: luz sobre cada Monster y alguna chispa suelta
        for (const [uid, l] of CAPA.luces) if (!sprites.has(uid)) { l.destroy(); CAPA.luces.delete(uid); }
        if (hayArte(s, 'efecto_apagon_luz')) for (const m of B.monster) { const o = sprites.get(m.uid); if (!o || CAPA.luces.has(m.uid)) continue;
          CAPA.luces.set(m.uid, s.add.image(o.sp.x, o.sp.y - 50, 'efecto_apagon_luz').setDepth(872).setScale(1.3).setAlpha(0.7).setBlendMode(g.Phaser.BlendModes.ADD)); }
        CAPA.tChispa -= dt; if (CAPA.tChispa <= 0 && s.anims.exists('efecto_apagon_chispa')) { CAPA.tChispa = 1.2 + Math.random() * 2;
          const c = s.add.sprite(Q.x + Math.random() * Q.ancho * CF.COLUMNAS, Q.y + Math.random() * Q.alto * CF.FILAS, 'efecto_apagon_chispa').setDepth(873); c.play('efecto_apagon_chispa'); c.once('animationcomplete', () => c.destroy()); }
      }
      if (CAPA.flash) { CAPA.tFlash -= dt; if (CAPA.tFlash <= 0) { CAPA.tFlash = 5 + Math.random() * 7; relampago(s, 0.28); } }
    }
    function relampago(s, a) { if (!CAPA.flash) return; CAPA.flash.setAlpha(a); s.tweens.add({ targets: CAPA.flash, alpha: 0, duration: 260 }); }
    // 0.7 · casillas en llamas, charcos tóxicos, claro de luz, muro de obsidiana, lengüetazo y cortina de humo: arte de Camachin (atlas de mundo6/7 efectos).
    // Si faltara el atlas (no debería), se dibujan con formas simples como antes.
    const FUEGOS = new Map(), HUMOS = new Map();
    const hay07 = (s, k) => s.anims.exists(k);
    // casilla estándar de Camachin: 150×130 dp → tamaño de la casilla del campo
    const fx07 = (s, k, x, y, wdp, hdp, prof, ox = 0.5, oy = 1) => { const e = s.add.sprite(x, y, k).setOrigin(ox, oy).setDepth(prof); e.setDisplaySize(Q.ancho * wdp / 150, Q.alto * hdp / 130); e.name = k; e.play(k); return e; };
    const fuera = (s, objs, ms) => objs.forEach(x => { s.tweens.killTweensOf(x); s.tweens.add({ targets: x, alpha: 0, duration: ms, onComplete: () => x.destroy() }); });
    function pasoHumo(s) {
      const filas = B.humo || []; for (const [f, r] of HUMOS) if (!filas.includes(f)) { HUMOS.delete(f); fuera(s, r, 400); }
      for (const f of filas) if (!HUMOS.has(f)) {
        let r;
        if (hay07(s, 'efecto_cortina_humo')) { r = []; const suelo = Q.y + (f + 1) * Q.alto; for (let c = 0; c < CF.COLUMNAS; c += 2) r.push(fx07(s, 'efecto_cortina_humo', Q.x + (c + 1) * Q.ancho, suelo, 300, 220, 877).setAlpha(0)); }
        else r = [s.add.rectangle(Q.x, Q.y + f * Q.alto, Q.ancho * CF.COLUMNAS, Q.alto, 0x5A5450, 0).setOrigin(0, 0).setDepth(877)];
        s.tweens.add({ targets: r, alpha: r[0].type === 'Rectangle' ? 0.32 : 0.9, duration: 400 }); HUMOS.set(f, r); }
    }
    function eventos07(s, e) {
      const cx = c => Q.x + (c + 0.5) * Q.ancho, cy = f => Q.y + (f + 0.5) * Q.alto, suelo = f => Q.y + (f + 1) * Q.alto;
      if (e.tipo === 'fuego') { const k = e.fila + '_' + e.col; if (FUEGOS.has(k)) return;
        if (hay07(s, 'efecto_casilla_llamas')) { FUEGOS.set(k, [fx07(s, 'efecto_casilla_llamas', cx(e.col), suelo(e.fila), 150, 130, 1.5)]); return; }
        const base = s.add.ellipse(cx(e.col), cy(e.fila) + Q.alto * 0.28, Q.ancho * 0.85, Q.alto * 0.34, 0xFF5A1E, 0.42).setDepth(1.4).setStrokeStyle(4, 0xFFB040, 0.8);
        s.tweens.add({ targets: base, alpha: 0.55, duration: 260, yoyo: true, repeat: -1 }); FUEGOS.set(k, [base]); }
      else if (e.tipo === 'fuego_fin') { const k = e.fila + '_' + e.col, o = FUEGOS.get(k); if (!o) return; FUEGOS.delete(k);
        if (e.apagado) { const v = s.add.circle(o[0].x, o[0].y - 40, 30, 0xDDEEFF, 0.6).setDepth(860); s.tweens.add({ targets: v, y: v.y - 60, alpha: 0, scale: 1.8, duration: 600, onComplete: () => v.destroy() }); }
        fuera(s, o, 250); }
      else if (e.tipo === 'charco_toxico' && e.estilo === 'crater' && s.anims.exists('efecto_crater_casilla')) { const r = [];   // 0.9 · cráter lunar (Meteorín / Rey Cráter)
        for (let c = Math.max(0, e.c0); c <= Math.min(CF.COLUMNAS - 1, e.c1); c++) { if (s.anims.exists('efecto_crater_aparecer')) { const ap = s.add.sprite(cx(c), suelo(e.fila), 'efecto_crater_aparecer').setOrigin(0.5, 1).setDepth(1.4).setDisplaySize(Q.ancho, Q.alto); ap.play('efecto_crater_aparecer'); ap.once('animationcomplete', () => ap.destroy()); }
          const sp = s.add.sprite(cx(c), suelo(e.fila), 'efecto_crater_casilla').setOrigin(0.5, 1).setDepth(1.3).setDisplaySize(Q.ancho, Q.alto); sp.play({ key: 'efecto_crater_casilla', repeat: -1 }); r.push(sp); }
        s.time.delayedCall(Math.max(0, (e.duracion || 6) * 1000 - 600), () => fuera(s, r, 600)); }
      else if (e.tipo === 'charco_toxico') { const c0 = Math.max(0, e.c0), c1 = Math.min(CF.COLUMNAS - 1, e.c1), r = [];
        if (hay07(s, 'efecto_charco_toxico')) for (let c = c0; c <= c1; c++) r.push(fx07(s, 'efecto_charco_toxico', cx(c), suelo(e.fila), 150, 130, 1.3));
        else r.push(s.add.ellipse((cx(c0) + cx(c1)) / 2, cy(e.fila) + Q.alto * 0.3, (c1 - c0 + 1) * Q.ancho * 0.95, Q.alto * 0.38, 0x8A3FB0, 0.45).setDepth(1.3));
        s.time.delayedCall(Math.max(0, (e.duracion || 7) * 1000 - 600), () => fuera(s, r, 600)); }
      else if (e.tipo === 'hab_luz') { const rad = e.radio || 1, r = [];
        if (hay07(s, 'efecto_claro_luz')) { for (let f = e.fila - rad; f <= e.fila + rad; f++) for (let c = e.col - rad; c <= e.col + rad; c++) if (f >= 0 && f < CF.FILAS && c >= 0 && c < CF.COLUMNAS) r.push(fx07(s, 'efecto_claro_luz', cx(c), suelo(f), 150, 260, 878).setAlpha(0.8)); }
        else r.push(s.add.rectangle(cx(e.col), cy(e.fila), (2 * rad + 1) * Q.ancho, (2 * rad + 1) * Q.alto, 0xFFF1A0, 0.22).setDepth(878));
        s.time.delayedCall(Math.max(0, (e.duracion || 12) * 1000 - 700), () => fuera(s, r, 700)); }
      else if (e.tipo === 'muro_obsidiana') { const c = Math.min(CF.COLUMNAS - 1, e.col + 1), dur = (e.duracion || 4) * 1000;
        if (hay07(s, 'efecto_muro_obsidiana_aparecer')) {
          const w = fx07(s, 'efecto_muro_obsidiana_aparecer', cx(c), suelo(e.fila), 150, 130, 840 + e.fila);
          w.once('animationcomplete', () => { if (w.active && hay07(s, 'efecto_muro_obsidiana')) w.play('efecto_muro_obsidiana'); });
          s.time.delayedCall(Math.max(0, dur - 400), () => { if (!w.active) return; if (hay07(s, 'efecto_muro_obsidiana_romper')) { w.play('efecto_muro_obsidiana_romper'); w.once('animationcomplete', () => w.destroy()); } else w.destroy(); });
          return; }
        const w = s.add.rectangle(Q.x + (e.col + 1) * Q.ancho + 18, cy(e.fila), 34, Q.alto * 0.95, 0x1E1428, 0.95).setDepth(840);
        s.tweens.add({ targets: w, alpha: 0, delay: Math.max(0, dur - 300), duration: 300, onComplete: () => w.destroy() }); }
      else if (e.tipo === 'hab_lengua') { const m = sprites.get(e.uid), a = e.objetivo && sprites.get(e.objetivo); if (!m || !a) return;
        const x0 = m.sp.x + 30, y0 = m.sp.y - Q.alto * 0.45, dx = Math.max(Q.ancho * 0.5, (e.de !== undefined ? xPx(e.de) : a.sp.x) - x0);
        if (hay07(s, 'efecto_lenguetazo')) { const t = fx07(s, 'efecto_lenguetazo', x0, y0, 450, 130, 860, 0, 0.5); t.displayWidth = Math.min(dx, Q.ancho * 3 * 1.05) || dx; t.once('animationcomplete', () => t.destroy()); return; }
        const gr = s.add.graphics().setDepth(860); gr.lineStyle(14, 0xFF6FA0, 1).lineBetween(x0, y0, x0 + dx, y0); s.tweens.add({ targets: gr, alpha: 0, duration: 300, onComplete: () => gr.destroy() }); }
      else if (e.tipo === 'parte') { s.cameras.main.shake(400, 0.01); aviso(s, '¡El jefe se parte en dos!', col('interfaz', 'peligro', '#E5384A'), 1800); }
    }
    // 0.8 · Reina Enjambre, Titán Tormenta, Chatarrín, Dron Vigía, Mecha Chatarrero e imán de Tuerca (arte de Camachin)
    const MARCAS = new Map();
    // 0.9 · Escarchín y el Hielo (congelar), Cristalino (rebote), Sierpe (sumergirse), Reina Lunar (gravedad), Soldado (teletransporte), Emperador (láser y fases), Devorador
    const EV09 = ['aturde', 'aturde_fin', 'congela_aviso', 'refleja', 'sumerge', 'sumergida', 'emerge_fila', 'gravedad', 'teletransporte', 'laser_aviso', 'laser', 'fase', 'devora', 'casilla_comida', 'casilla_libre', 'tractor', 'meteoro_aviso', 'meteoro', 'hab_escudo'];
    // 0.9 · animación «escudo» en bucle mientras dure: Soldado Nodriza (escudo de energía) y Emperador Nodriza (fase con escudo)
    function estados09() { for (const a of B.aliens) { const dA = CF.ALIENS[a.clase] || {}; if (!(a.escudoMax > 0) && !dA.fases) continue; const o = sprites.get(a.uid); if (!o || !o.sp || !o.sp.scene || !o.sp.scene.anims.exists(o.base + '_escudo')) continue;
      const con = a.pv > 0 && ((a.escudoMax > 0 && a.escudo > 0) || (dA.fases && a.escudoFrontalT > 0)); if (!!o._esc09 === con) continue; o._esc09 = con;
      if (con) { o._prevEst = o.estado; o.estado = 'escudo'; } else o.estado = o._prevEst && o._prevEst !== 'escudo' ? o._prevEst : 'andar'; if (!o.ocupado) volverABase(o); } }
    function eventos09(s, e) {
      const o = e.uid !== undefined ? sprites.get(e.uid) : null, cxC = c => Q.x + (c + 0.5) * Q.ancho, sueloF = f => Q.y + (f + 1) * Q.alto;
      const rot = (x, y, txt, color) => { const t = s.add.text(x, y, txt, { fontFamily: FUENTE, fontStyle: 'bold', fontSize: '26px', color, stroke: '#1A0A2A', strokeThickness: 6 }).setOrigin(0.5).setDepth(880); s.tweens.add({ targets: t, y: y - 40, alpha: 0, duration: 1000, onComplete: () => t.destroy() }); };
      const fila = (f, color, al, ms) => { const r = s.add.rectangle(Q.x, Q.y + f * Q.alto, Q.ancho * CF.COLUMNAS, Q.alto, color, al).setOrigin(0, 0).setDepth(1.45); s.tweens.add({ targets: r, alpha: 0, duration: ms, onComplete: () => r.destroy() }); return r; };
      if (e.anim && o) anim(o, e.anim);
      if (e.tipo === 'aturde') { if (!o || !e.nuevo) return; const lista = [];
        if (e.motivo === 'hielo') { const x = cxC(e.col), y = sueloF(e.fila);
          if (s.anims.exists('efecto_hielo_congelar')) { const fx = s.add.sprite(x, y, 'efecto_hielo_congelar').setOrigin(0.5, 1).setDisplaySize(Q.ancho, Q.alto).setDepth(o.sp.depth + 1); fx.play('efecto_hielo_congelar');
            fx.once('animationcomplete', () => { if (!fx.scene) return; if (s.anims.exists('efecto_hielo_casilla')) fx.play('efecto_hielo_casilla'); }); lista.push(fx); }
          else lista.push(s.add.rectangle(x, y - Q.alto / 2, Q.ancho * 0.9, Q.alto * 0.9, 0x9BE8FF, 0.45).setDepth(o.sp.depth + 1));
          o.sp.setTint(0x9BD7FF); rot(x, y - 150, '¡Congelado!', '#9BE8FF'); }
        else { const y0 = o.sp.y; o.y0 = y0; s.tweens.add({ targets: o.sp, y: y0 - 40, duration: 450, ease: 'Sine.out' }); o.sp.setTint(0xD2C4FF); rot(o.sp.x, y0 - 150, '¡Sin gravedad!', '#D2C4FF'); }
        AT09.set(e.uid, { lista, motivo: e.motivo, fila: e.fila, col: e.col }); return; }
      if (e.tipo === 'aturde_fin') { const a = AT09.get(e.uid); AT09.delete(e.uid); if (!a) return;
        for (const x of a.lista) if (x.scene) x.destroy();
        if (a.motivo === 'hielo' && s.anims.exists('efecto_hielo_romper')) { const fx = s.add.sprite(cxC(a.col), sueloF(a.fila), 'efecto_hielo_romper').setOrigin(0.5, 1).setDisplaySize(Q.ancho, Q.alto).setDepth(830); fx.play('efecto_hielo_romper'); fx.once('animationcomplete', () => fx.destroy()); }
        if (o && o.sp.scene) { o.sp.clearTint(); if (a.motivo !== 'hielo' && o.y0 !== undefined) s.tweens.add({ targets: o.sp, y: o.y0, duration: 300, ease: 'Bounce.out' }); } return; }
      if (e.tipo === 'congela_aviso') { const c = s.add.circle(cxC(e.col), sueloF(e.fila) - Q.alto / 2, 62, 0x9BE8FF, 0.35).setStrokeStyle(4, 0xFFFFFF, 0.9).setDepth(860);
        s.tweens.add({ targets: c, alpha: 0.1, duration: 220, yoyo: true, repeat: Math.max(1, Math.round((e.aviso || 1.5) * 1000 / 440) - 1), onComplete: () => c.destroy() }); return; }
      if (e.tipo === 'refleja') { if (o) rot(o.sp.x, o.sp.y - 150, '¡Rebota!', '#BFF4FF'); const m = e.objetivo && sprites.get(e.objetivo);
        if (o && m) { const l = s.add.line(0, 0, o.sp.x, o.sp.y - 70, m.sp.x, m.sp.y - 60, 0xBFF4FF, 0.9).setOrigin(0, 0).setLineWidth(5).setDepth(860); s.tweens.add({ targets: l, alpha: 0, duration: 400, onComplete: () => l.destroy() }); } return; }
      if (e.tipo === 'sumerge') { if (o) rot(o.sp.x, o.sp.y - 200, '¡Se sumerge!', '#9BE8FF'); return; }
      if (e.tipo === 'sumergida') { if (o) s.tweens.add({ targets: o.sp, alpha: 0.12, duration: 250 }); return; }
      if (e.tipo === 'emerge_fila') { if (o) { o.sp.setAlpha(1); s.cameras.main.shake(220, 0.006); } return; }
      if (e.tipo === 'gravedad') { for (const f of e.filas || []) fila(f, 0xB79CFF, 0.35, 900); aviso(s, '¡Sin gravedad!', '#D2C4FF', 1000); return; }
      if (e.tipo === 'teletransporte' && o) anim(o, 'teletransporte');
      if (e.tipo === 'teletransporte' && s.anims.exists('efecto_teletransporte')) { for (const x of [e.de, e.a]) { const f = s.add.sprite(xPx(x), yPies(e.fila), 'efecto_teletransporte').setOrigin(0.5, 1).setDepth(860); f.play('efecto_teletransporte'); f.once('animationcomplete', () => f.destroy()); } return; }
      if (e.tipo === 'teletransporte') { for (const x of [e.de, e.a]) { const c = s.add.circle(xPx(x), yPies(e.fila) - 60, 40, 0xFF6A6A, 0.6).setDepth(860); s.tweens.add({ targets: c, scale: 1.8, alpha: 0, duration: 400, onComplete: () => c.destroy() }); } return; }
      if (e.tipo === 'laser_aviso' && s.anims.exists('efecto_laser_aviso')) { const r = s.add.sprite(Q.x + Q.ancho * CF.COLUMNAS / 2, sueloF(e.fila), 'efecto_laser_aviso').setOrigin(0.5, 1).setDepth(1.45).setDisplaySize(Q.ancho * CF.COLUMNAS, Q.alto); r.play({ key: 'efecto_laser_aviso', repeat: -1 });
        s.time.delayedCall((e.aviso || 1.8) * 1000, () => r.destroy()); aviso(s, '¡Láser en un carril!', '#FF5A5A', 900); return; }
      if (e.tipo === 'laser_aviso') { const r = s.add.rectangle(Q.x, Q.y + e.fila * Q.alto, Q.ancho * CF.COLUMNAS, Q.alto, 0xFF2040, 0.28).setOrigin(0, 0).setDepth(1.45);
        s.tweens.add({ targets: r, alpha: 0.05, duration: 200, yoyo: true, repeat: Math.max(1, Math.round((e.aviso || 1.8) * 1000 / 400) - 1), onComplete: () => r.destroy() }); aviso(s, '¡Láser en un carril!', '#FF5A5A', 900); return; }
      if (e.tipo === 'laser' && s.anims.exists('efecto_laser_haz')) { if (o) anim(o, 'laser'); const r = s.add.sprite(Q.x + Q.ancho * CF.COLUMNAS / 2, sueloF(e.fila), 'efecto_laser_haz').setOrigin(0.5, 1).setDepth(870).setDisplaySize(Q.ancho * CF.COLUMNAS, Q.alto); r.play('efecto_laser_haz'); r.once('animationcomplete', () => r.destroy());
        s.cameras.main.shake(300, 0.01); if (op.vibrar) op.vibrar(80); return; }
      if (e.tipo === 'laser') { const y = Q.y + (e.fila + 0.5) * Q.alto, r = s.add.rectangle(Q.x - 60, y, Q.ancho * CF.COLUMNAS + 200, 46, 0xFFE0E6, 0.95).setOrigin(0, 0.5).setDepth(870), r2 = s.add.rectangle(Q.x - 60, y, Q.ancho * CF.COLUMNAS + 200, 110, 0xFF2040, 0.5).setOrigin(0, 0.5).setDepth(869);
        s.tweens.add({ targets: [r, r2], scaleY: 0.1, alpha: 0, duration: 500, onComplete: () => { r.destroy(); r2.destroy(); } }); s.cameras.main.shake(300, 0.01); if (op.vibrar) op.vibrar(80); return; }
      if (e.tipo === 'fase') { aviso(s, e.fase >= 3 ? '¡Última fase!' : '¡Fase ' + e.fase + '!', col('interfaz', 'peligro', '#E5384A'), 1600); s.cameras.main.shake(350, 0.01);
        if (o && !s.anims.exists(o.base + '_escudo')) { const b = s.add.circle(o.sp.x, o.sp.y - 160, 230, 0x7FE0FF, 0.25).setStrokeStyle(6, 0xBFF4FF, 0.8).setDepth(o.sp.depth + 1); s.tweens.add({ targets: b, alpha: 0.1, duration: 500, yoyo: true, repeat: Math.max(0, Math.round((e.escudo || 6) - 1)), onComplete: () => b.destroy() }); } return; }
      if (e.tipo === 'devora') { s.cameras.main.shake(260, 0.008); rot(cxC(e.col), sueloF(e.fila) - 150, '¡Ñam!', '#E0A0FF'); return; }
      const fxC = (k, f, c, w, h, bucle) => { if (!s.anims.exists(k)) return null; const sp = s.add.sprite(cxC(c), sueloF(f), k).setOrigin(0.5, 1).setDepth(bucle ? 4 : 886); if (w) sp.setDisplaySize(w, h); sp.play(bucle ? { key: k, repeat: -1 } : k); if (!bucle) sp.once('animationcomplete', () => sp.destroy()); return sp; };
      if (e.tipo === 'meteoro_aviso') { s._meteo = s._meteo || {}; const k = e.fila + ':' + e.col; if (s._meteo[k]) s._meteo[k].destroy();
        s._meteo[k] = fxC('efecto_meteorito_aviso', e.fila, e.col, Q.ancho, Q.alto, true) || s.add.ellipse(cxC(e.col), sueloF(e.fila) - Q.alto * 0.35, Q.ancho * 0.9, Q.alto * 0.55, 0xFF8A3A, 0.35).setStrokeStyle(5, 0xFFB46A, 1).setDepth(4); return; }
      if (e.tipo === 'meteoro') { const k = e.fila + ':' + e.col; if (s._meteo && s._meteo[k]) { s._meteo[k].destroy(); delete s._meteo[k]; }
        const cae = fxC('efecto_meteorito_caida', e.fila, e.col, 0, 0, false); if (cae) cae.setScale(Math.max(1, Q.alto * 3 / 390));
        s.time.delayedCall(cae ? 5 / 12 * 1000 : 0, () => { fxC('efecto_crater_aparecer', e.fila, e.col, Q.ancho, Q.alto, false); s.cameras.main.shake(160, 0.006); }); return; }
      if (e.tipo === 'hab_escudo') { if (!o || !s.anims.exists('efecto_campo_fuerza')) return; const f = s.add.sprite(o.sp.x, o.sp.y - Q.alto * 0.5, 'efecto_campo_fuerza').setOrigin(0.5, 0.5).setDepth(o.sp.depth + 1).setDisplaySize(Q.ancho * 3, Q.alto * 3).setAlpha(0.85);   // Astro: «Campo de fuerza» 3×3
        f.play({ key: 'efecto_campo_fuerza', repeat: -1 }); s.time.delayedCall((e.duracion || 5) * 1000, () => s.tweens.add({ targets: f, alpha: 0, duration: 300, onComplete: () => f.destroy() })); return; }
      if (e.tipo === 'casilla_comida') { s._comidas = s._comidas || {}; const k = e.fila + ':' + e.col; if (s._comidas[k]) s._comidas[k].destroy();
        const cx = cxC(e.col), cy = sueloF(e.fila) - Q.alto * 0.45, gr = s.add.container(cx, cy).setDepth(6);
        gr.add(s.add.ellipse(0, 0, Q.ancho * 0.86, Q.alto * 0.62, 0x1A0A0A, 0.92)); gr.add(s.add.ellipse(0, -Q.alto * 0.05, Q.ancho * 0.62, Q.alto * 0.38, 0x000000, 1));
        gr.add(s.add.ellipse(0, 0, Q.ancho * 0.9, Q.alto * 0.66).setStrokeStyle(5, 0x6B4A2A, 1)); gr.setScale(0.2); s.tweens.add({ targets: gr, scale: 1, duration: 260, ease: 'Back.Out' }); s._comidas[k] = gr; return; }
      if (e.tipo === 'casilla_libre') { const k = e.fila + ':' + e.col, gr = s._comidas && s._comidas[k]; if (gr) { delete s._comidas[k]; s.tweens.add({ targets: gr, alpha: 0, scale: 0.3, duration: 400, onComplete: () => gr.destroy() }); } return; }
      if (e.tipo === 'tractor') { const m = sprites.get(e.objetivo), cx = cxC(e.col), top = Q.y - 20, bot = sueloF(e.fila);
        const haz = s.add.rectangle(cx, (top + bot) / 2, Q.ancho * 0.7, bot - top, 0x7CFFEA, 0.28).setDepth(850); s.tweens.add({ targets: haz, alpha: 0.12, yoyo: true, repeat: -1, duration: 220 });
        if (m) s.tweens.add({ targets: m, y: m.y - 50, duration: 400, yoyo: true, hold: (e.duracion || 3) * 1000 - 800 });
        s.time.delayedCall((e.duracion || 3) * 1000, () => haz.destroy()); rot(cx, bot - 170, '¡Rayo tractor!', '#7CFFEA'); return; }
    }
    function eventos08(s, e) {
      const o = e.uid !== undefined ? sprites.get(e.uid) : null, cx = c => Q.x + (c + 0.5) * Q.ancho, suelo = f => Q.y + (f + 1) * Q.alto;
      const rotulo = (sp, txt, color) => { if (!sp) return; const t = s.add.text(sp.x, sp.y - 150, txt, { fontFamily: FUENTE, fontStyle: 'bold', fontSize: '26px', color, stroke: '#1A0A2A', strokeThickness: 6 }).setOrigin(0.5).setDepth(880); s.tweens.add({ targets: t, y: t.y - 40, alpha: 0, duration: 900, onComplete: () => t.destroy() }); };
      if (e.tipo === 'clima_cambia') cambiarClimaVisual(s, e.id);
      else if (e.tipo === 'pone_huevo' || e.tipo === 'lanza') { if (o) anim(o, e.anim); }
      else if (e.tipo === 'invoca_clima') { if (o) anim(o, e.anim); const c = CF.CLIMAS[e.clima]; aviso(s, '¡El Titán invoca ' + ((c && c.nombre) || 'una tormenta').toLowerCase() + '!', col('interfaz', 'peligro', '#E5384A'), 1600); }
      else if (e.tipo === 'abdomen') { if (o && e.abierto) rotulo(o.sp, '¡Abdomen abierto!', '#7CFF4F'); }
      else if (e.tipo === 'inmune') { if (o && s.time.now - (o.tInmune || 0) > 700) { o.tInmune = s.time.now; rotulo(o.sp, 'Inmune', '#C9D3DC'); } }
      else if (e.tipo === 'rearma') { if (o) { anim(o, 'rearmarse'); o.ocupado = true; rotulo(o.sp, '¡Se rearma!', '#F2C230'); } }
      else if (e.tipo === 'rearmado') { if (o) { o.ocupado = false; volverABase(o); } }
      else if (e.tipo === 'rayo_titan') { const x = cx(e.col), y = suelo(e.fila) - 10;
        if (s.anims.exists('efecto_rayo')) { const r = s.add.sprite(x, y, 'efecto_rayo').setOrigin(0.5, 1).setDepth(886).setScale(Math.max(1, (y + 40) / 640)); r.play('efecto_rayo'); r.once('animationcomplete', () => r.destroy()); }
        else { const gr = s.add.graphics().setDepth(886); gr.lineStyle(8, 0xFFF3A0, 1).lineBetween(x + 40, -40, x, y); s.tweens.add({ targets: gr, alpha: 0, duration: 320, onComplete: () => gr.destroy() }); }
        efecto(s, 'electrico', x, y - 50, 1.2); s.cameras.main.shake(120, 0.004); }
      else if (e.tipo === 'marca') { if (!o) return; if (MARCAS.has(e.uid)) MARCAS.get(e.uid).destroy();
        const mk = s.anims.exists('efecto_marca_dron') ? s.add.sprite(o.sp.x, o.sp.y - 60, 'efecto_marca_dron').setDepth(o.sp.depth + 1).play('efecto_marca_dron')
          : s.add.circle(o.sp.x, o.sp.y - 60, 50).setStrokeStyle(5, 0xFF3040, 0.9).setDepth(o.sp.depth + 1);
        MARCAS.set(e.uid, mk); }
      else if (e.tipo === 'marca_fin') { if (MARCAS.has(e.uid)) { MARCAS.get(e.uid).destroy(); MARCAS.delete(e.uid); } }
      else if (e.tipo === 'escudo_frontal') { if (o) { o.estado = null; if (!e.activo) { o.ocupado = false; volverABase(o); } if (e.iman) rotulo(o.sp, '¡Escudo fuera!', '#5AD2FF'); } }
      else if (e.tipo === 'coche') { const x = cx(e.col), y = suelo(e.fila) - 30; efecto(s, 'fuego', x, y - 20, 1.4); s.cameras.main.shake(160, 0.006); if (op.vibrar) op.vibrar(40); }
      else if (e.tipo === 'hab_iman') { if (!o) return;
        const im = s.textures.exists('proyectil_iman') ? s.add.image(o.sp.x, o.sp.y - 70, 'proyectil_iman').setDepth(860) : s.add.circle(o.sp.x, o.sp.y - 70, 40, 0xC0C8D8, 0.8).setDepth(860);
        s.tweens.add({ targets: im, scale: 1.8, alpha: 0, duration: 650, onComplete: () => im.destroy() });
        const r = s.add.rectangle(Q.x, Q.y + e.fila * Q.alto, Q.ancho * CF.COLUMNAS, Q.alto, 0x5AD2FF, 0.25).setOrigin(0, 0).setDepth(1.4); s.tweens.add({ targets: r, alpha: 0, duration: 600, onComplete: () => r.destroy() }); }
      if (e.tipo === 'lanza') {   // coche que vuela en parábola desde el Mecha hasta la casilla (cae justo al «coche» de la lógica)
        const ret = (CF.retrasoEvento ? CF.retrasoEvento(archivoAlien('jefe_chatarra') + '_lanzar') : 0.4) || 0.4, x0 = xPx(e.x), y0 = suelo(e.filaDe) - 170, x1 = cx(e.col), y1 = suelo(e.fila) - 40;
        s.time.delayedCall(ret * 1000, () => { const c = s.textures.exists('proyectil_coche') ? s.add.image(x0, y0, 'proyectil_coche').setDepth(870) : s.add.rectangle(x0, y0, 90, 50, 0x8A8A8A).setDepth(870);
          const t = { k: 0 }; s.tweens.add({ targets: t, k: 1, duration: (e.vuelo || 0.7) * 1000, onUpdate: () => { c.x = x0 + (x1 - x0) * t.k; c.y = y0 + (y1 - y0) * t.k - Math.sin(Math.PI * t.k) * 220; c.angle = -360 * t.k; }, onComplete: () => c.destroy() }); });
      }
    }
    function eventoClima(s, e) {
      if (e.tipo === 'rayo_aviso') {   // casilla marcada: círculo amarillo que parpadea + rayo pequeño
        const cx = Q.x + (e.col + 0.5) * Q.ancho, cy = Q.y + (e.fila + 0.5) * Q.alto, k = e.fila + '_' + e.col;
        if (CAPA.marcas.has(k)) CAPA.marcas.get(k).forEach(x => x.destroy());
        if ((CLIMA.visual || {}).electrica && s.anims.exists('efecto_tormenta_aviso')) {   // 0.8 · tormenta eléctrica de Camachin
          const a = s.add.sprite(cx, Q.y + (e.fila + 1) * Q.alto, 'efecto_tormenta_aviso').setOrigin(0.5, 1).setDepth(4).setDisplaySize(Q.ancho, Q.alto); a.play({ key: 'efecto_tormenta_aviso', repeat: -1 });
          CAPA.marcas.set(k, [a]);
        } else if ((CLIMA.visual || {}).alarma && s.anims.exists('efecto_torreta_aviso')) {   // 0.9 · torretas de la nave (Camachin)
          const a = s.add.sprite(cx, Q.y + (e.fila + 1) * Q.alto, 'efecto_torreta_aviso').setOrigin(0.5, 1).setDepth(4).setDisplaySize(Q.ancho, Q.alto); a.play({ key: 'efecto_torreta_aviso', repeat: -1 });
          CAPA.marcas.set(k, [a]);
        } else if ((CLIMA.visual || {}).meteoroLuna && s.anims.exists('efecto_meteorito_aviso')) {   // 0.9 · lluvia de meteoritos de la Luna (Camachin)
          const a = s.add.sprite(cx, Q.y + (e.fila + 1) * Q.alto, 'efecto_meteorito_aviso').setOrigin(0.5, 1).setDepth(4).setDisplaySize(Q.ancho, Q.alto); a.play({ key: 'efecto_meteorito_aviso', repeat: -1 });
          CAPA.marcas.set(k, [a]);
        } else if ((CLIMA.visual || {}).meteoros && s.anims.exists('efecto_erupcion_aviso')) {   // 0.7 · erupción de Camachin: aviso en bucle sobre la casilla
          const a = s.add.sprite(cx, Q.y + (e.fila + 1) * Q.alto, 'efecto_erupcion_aviso').setOrigin(0.5, 1).setDepth(4).setDisplaySize(Q.ancho, Q.alto); a.play({ key: 'efecto_erupcion_aviso', repeat: -1 });
          CAPA.marcas.set(k, [a]);
        } else if (s.anims.exists('efecto_rayo_aviso')) {   // 0.7: aviso de Camachin sobre la casilla (150×130, en bucle)
          const a = s.add.sprite(cx, Q.y + (e.fila + 1) * Q.alto, 'efecto_rayo_aviso').setOrigin(0.5, 1).setDepth(4).setDisplaySize(Q.ancho, Q.alto); a.play('efecto_rayo_aviso');
          if ((CLIMA.visual || {}).meteoros) a.setTint(0xFF7A30);   // erupción sin arte: el aviso del rayo, en naranja
          CAPA.marcas.set(k, [a]);
        } else {
          const c = s.add.ellipse(cx, cy + 22, Q.ancho * 0.95, Q.alto * 0.6, 0xF2C230, 0.28).setStrokeStyle(5, 0xFFE066, 0.95).setDepth(4);
          const t = s.add.text(cx, cy - 10, '⚡', { fontSize: '54px' }).setOrigin(0.5).setDepth(885);
          s.tweens.add({ targets: [c, t], alpha: 0.35, duration: 180, yoyo: true, repeat: -1 });
          CAPA.marcas.set(k, [c, t]);
        }
      } else if (e.tipo === 'rayo' || e.tipo === 'rayo_fin') {
        const k = e.fila + '_' + e.col; if (CAPA.marcas.has(k)) { CAPA.marcas.get(k).forEach(x => x.destroy()); CAPA.marcas.delete(k); }
        if (e.tipo === 'rayo_fin') return;
        const x = Q.x + (e.col + 0.5) * Q.ancho, y = Q.y + (e.fila + 0.85) * Q.alto;
        if ((CLIMA.visual || {}).electrica && s.anims.exists('efecto_tormenta_descarga')) {   // 0.8 · descarga de Camachin (160×640, pies abajo)
          const r = s.add.sprite(x, y + 10, 'efecto_tormenta_descarga').setOrigin(0.5, 1).setDepth(886).setScale(Math.max(1, (y + 40) / 640)); r.play('efecto_tormenta_descarga'); r.once('animationcomplete', () => r.destroy());
          relampago(s, 0.45); s.cameras.main.shake(140, 0.004); if (g.MVASonido) g.MVASonido.efecto('habilidad'); if (op.vibrar) op.vibrar(40);
          return;
        }
        if ((CLIMA.visual || {}).alarma && s.anims.exists('efecto_torreta_impacto')) {   // 0.9 · disparo de torreta (impacto en el f1)
          const r = s.add.sprite(x, Q.y + (e.fila + 1) * Q.alto, 'efecto_torreta_impacto').setOrigin(0.5, 1).setDepth(886).setScale(Math.max(1, Q.alto * 3 / 390)); r.play('efecto_torreta_impacto'); r.once('animationcomplete', () => r.destroy());
          s.cameras.main.shake(140, 0.005); if (g.MVASonido) g.MVASonido.efecto('habilidad'); if (op.vibrar) op.vibrar(30);
          return;
        }
        if ((CLIMA.visual || {}).meteoroLuna && s.anims.exists('efecto_meteorito_caida')) {   // 0.9 · meteorito lunar (impacto en el f5) + cráter
          const r = s.add.sprite(x, Q.y + (e.fila + 1) * Q.alto, 'efecto_meteorito_caida').setOrigin(0.5, 1).setDepth(886).setScale(Math.max(1, Q.alto * 3 / 390)); r.play('efecto_meteorito_caida'); r.once('animationcomplete', () => r.destroy());
          s.time.delayedCall(5 / 12 * 1000, () => { if (s.anims.exists('efecto_crater_aparecer')) { const im = s.add.sprite(x, Q.y + (e.fila + 1) * Q.alto, 'efecto_crater_aparecer').setOrigin(0.5, 1).setDepth(887).setDisplaySize(Q.ancho, Q.alto); im.play('efecto_crater_aparecer'); im.once('animationcomplete', () => im.destroy()); }
            relampago(s, 0.25); s.cameras.main.shake(180, 0.006); if (g.MVASonido) g.MVASonido.efecto('habilidad'); if (op.vibrar) op.vibrar(40); });
          return;
        }
        if ((CLIMA.visual || {}).meteoros && s.anims.exists('efecto_erupcion_meteorito')) {   // 0.7 · meteorito de Camachin (daño en el fotograma 5) e impacto
          const r = s.add.sprite(x, y + 10, 'efecto_erupcion_meteorito').setOrigin(0.5, 1).setDepth(886).setScale(Math.max(1, (y + 40) / 640)); r.play('efecto_erupcion_meteorito'); r.once('animationcomplete', () => r.destroy());
          s.time.delayedCall(5 / 12 * 1000, () => {
            if (s.anims.exists('efecto_erupcion_impacto')) { const im = s.add.sprite(x, y + 10, 'efecto_erupcion_impacto').setOrigin(0.5, 1).setDepth(887).setScale(1.3); im.play('efecto_erupcion_impacto'); im.once('animationcomplete', () => im.destroy()); }
            relampago(s, 0.3); s.cameras.main.shake(180, 0.006); if (g.MVASonido) g.MVASonido.efecto('habilidad'); if (op.vibrar) op.vibrar(40); });
          return;
        }
        if ((CLIMA.visual || {}).meteoros) {   // 0.7 · erupción: meteorito que cae en diagonal (provisional, dibujado en código) + impacto del rayo en naranja
          const m = s.add.container(x + 420, -120).setDepth(886), estela = s.add.ellipse(60, -40, 150, 46, 0xFFB040, 0.5).setAngle(-34), roca = s.add.circle(0, 0, 34, 0x5A2A18).setStrokeStyle(8, 0xFF7A30, 1);
          m.add([estela, roca]);
          s.tweens.add({ targets: m, x, y: y - 20, duration: 360, ease: 'Quad.easeIn', onComplete: () => { m.destroy();
            if (s.anims.exists('efecto_rayo_impacto')) { const im = s.add.sprite(x, y + 10, 'efecto_rayo_impacto').setOrigin(0.5, 1).setDepth(887).setScale(1.4).setTint(0xFF7A30); im.play('efecto_rayo_impacto'); im.once('animationcomplete', () => im.destroy()); }
            const ch = s.add.circle(x, y - 10, 80, 0xFF9A40, 0.7).setDepth(885); s.tweens.add({ targets: ch, scale: 1.8, alpha: 0, duration: 420, onComplete: () => ch.destroy() });
            efecto(s, 'fuego', x, y - 50, 1.3); relampago(s, 0.3); s.cameras.main.shake(180, 0.006);
            if (g.MVASonido) g.MVASonido.efecto('habilidad'); if (op.vibrar) op.vibrar(40); } });
          return;
        }
        if (s.anims.exists('efecto_rayo')) {   // 0.7: rayo e impacto de Camachin (pivot abajo, 160×640)
          const r = s.add.sprite(x, y + 10, 'efecto_rayo').setOrigin(0.5, 1).setDepth(886).setScale(Math.max(1, (y + 40) / 640)); r.play('efecto_rayo'); r.once('animationcomplete', () => r.destroy());
          if (s.anims.exists('efecto_rayo_impacto')) { const im = s.add.sprite(x, y + 10, 'efecto_rayo_impacto').setOrigin(0.5, 1).setDepth(887).setScale(1.3); im.play('efecto_rayo_impacto'); im.once('animationcomplete', () => im.destroy()); }
          relampago(s, 0.42); s.cameras.main.shake(140, 0.004);
          if (g.MVASonido) g.MVASonido.efecto('habilidad'); if (op.vibrar) op.vibrar(40);
          return;
        }
        const gr = s.add.graphics().setDepth(886);
        const puntos = [[x + 60, -40]]; for (let i = 1; i < 8; i++) puntos.push([x + (Math.random() - 0.5) * 90 + 60 * (1 - i / 8), -40 + (y + 40) * i / 8]); puntos.push([x, y]);
        for (const [ancho, color] of [[16, 0xFFF3A0], [6, 0xFFFFFF]]) { gr.lineStyle(ancho, color, 1); gr.beginPath(); gr.moveTo(puntos[0][0], puntos[0][1]); for (const p of puntos.slice(1)) gr.lineTo(p[0], p[1]); gr.strokePath(); }
        s.tweens.add({ targets: gr, alpha: 0, duration: 320, onComplete: () => gr.destroy() });
        const ch = s.add.circle(x, y - 10, 70, 0xFFF3A0, 0.7).setDepth(885); s.tweens.add({ targets: ch, scale: 1.8, alpha: 0, duration: 380, onComplete: () => ch.destroy() });
        efecto(s, 'electrico', x, y - 50, 1.3); relampago(s, 0.42); s.cameras.main.shake(140, 0.004);
        if (g.MVASonido) g.MVASonido.efecto('habilidad'); if (op.vibrar) op.vibrar(40);
      } else if (e.tipo === 'rayo_arco') {   // 0.8 · el rayo salta de un alien de metal a la fila (arco de Camachin, 300×130)
        const x = typeof e.x === 'number' ? xPx(e.x) : Q.x + ((e.col || 0) + 0.5) * Q.ancho, y = Q.y + (e.fila + 1) * Q.alto;
        if (s.anims.exists('efecto_tormenta_arco')) { const a = s.add.sprite(x, y, 'efecto_tormenta_arco').setOrigin(0.5, 1).setDepth(886).setDisplaySize(Q.ancho * 2, Q.alto); a.play('efecto_tormenta_arco'); a.once('animationcomplete', () => a.destroy()); }
        else { const gr = s.add.graphics().setDepth(886); gr.lineStyle(5, 0xBFE8FF, 1).lineBetween(x - Q.ancho, y - 60, x + Q.ancho, y - 50); s.tweens.add({ targets: gr, alpha: 0, duration: 300, onComplete: () => gr.destroy() }); }
      } else if (e.tipo === 'rayo_carga') { const o = sprites.get(e.uid); if (o) { const fl = s.add.circle(o.sp.x, o.sp.y - 60, 60, 0xF2C230, 0.5).setDepth(850); s.tweens.add({ targets: fl, alpha: 0, scale: 1.5, duration: 500, onComplete: () => fl.destroy() }); } }
      else if (e.tipo === 'esquiva') { const o = sprites.get(e.uid); if (o) { const t = s.add.text(o.sp.x, o.sp.y - 120, '¡Fallo!', { fontFamily: FUENTE, fontStyle: 'bold', fontSize: '24px', color: '#C9D3DC', stroke: '#1A0A2A', strokeThickness: 5 }).setOrigin(0.5).setDepth(860);
        s.tweens.add({ targets: t, y: t.y - 40, alpha: 0, duration: 700, onComplete: () => t.destroy() }); s.tweens.add({ targets: o.sp, x: o.sp.x + 18, duration: 90, yoyo: true }); } }
      else if (e.tipo === 'despeja') { avisoClima(s, '¡Claro de sol!', 'Sin ' + CLIMA.nombre.toLowerCase() + ' durante ' + Math.round(e.duracion || 15) + ' s', 1600); if (CAPA.chipTxt) CAPA.chipTxt.setText(CLIMA.nombre + ' · ☀'); }
      else if (e.tipo === 'clima_vuelve') { avisoClima(s, CLIMA.nombre, 'Vuelve el clima', 1200); if (CAPA.chipTxt) CAPA.chipTxt.setText(CLIMA.nombre); }
    }

    const vivoM = m => B.monster.includes(m);
    function usarGlobal(s, id) {
      if (pausado || terminado) return;
      const r = B.usarGlobal(id);
      if (!r.ok) { const t = { enfriamiento: 'Aún se está recargando', agotada: 'Ya la has usado', pasiva: 'Activa toda la partida: dobla las monedas', nadie: 'No hay ningún Monster caído que reanimar', sin_clima: 'En este nivel no hay clima que despejar' }[r.motivo]; if (t) aviso(s, t, col('interfaz', 'texto_claro', '#FFF6E5'), 900); return; }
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
      H.oleada.setText(B.nivel && B.nivel.infinito ? ((B.nivel.evento ? 'Monster infinito' : 'Infinito') + ' · oleada ' + (B.oleadaInfinita || 1)) : (B.oleadaActual ? 'Oleada ' + B.oleadaActual + '/' + B.totalOleadas : 'Prepárate…'));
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
    // 0.8 · barra de vida del jefe (evento, mundos y torre), arriba del campo, con el nombre y la vida que le queda; se oculta al morir
    function montarBarraJefe(s) {
      // 0.8.1 · encima del campo (Q.y), en la franja del HUD, debajo de cartas (llegan a y=200), oleadas y pausa
      const w = 900, h = 56, x = (P.ancho - w) / 2, y = Q.y - h - 10;
      const panel = nueve(s, x, y, w, h, 'ui_panel_oscuro', 906);
      const nombre = s.add.text(x + 18, y + h / 2, '', { fontFamily: FUENTE_T, fontSize: '28px', color: '#FFF6E5', stroke: '#1A0A2A', strokeThickness: 6 }).setOrigin(0, 0.5).setDepth(907);
      const cifra = s.add.text(x + w - 18, y + h / 2, '', { fontFamily: FUENTE, fontStyle: 'bold', fontSize: '24px', color: '#FFF6E5', stroke: '#1A0A2A', strokeThickness: 5 }).setOrigin(1, 0.5).setDepth(907);
      const bx = x + 280, by = y + 16, bw = w - 280 - 200, bh = 24;
      const fondo = nueve(s, bx, by, bw, bh, 'ui_barra_fondo', 907);
      const rellenos = {};
      for (const c of ['verde', 'amarillo', 'rojo']) rellenos[c] = nueve(s, bx + 3, by + 3, Math.max(24, bw - 6), bh - 6, 'ui_barra_relleno_' + c, 908).setVisible(c === 'verde');
      H.jefeBarra = { panel, nombre, cifra, fondo, rellenos, bx, bw, x, y, w, h, color: 'verde', frac: 1, visible: false };
      verBarraJefe(false);
    }
    function verBarraJefe(si) {
      const k = H && H.jefeBarra; if (!k) return;
      k.visible = !!si; [k.panel, k.nombre, k.cifra, k.fondo, ...Object.values(k.rellenos)].forEach(o => { if (o && o.setVisible) o.setVisible(!!si && (o === k.rellenos[k.color] || !Object.values(k.rellenos).includes(o))); });
    }
    function pintarBarraJefe() {
      const k = H && H.jefeBarra; if (!k) return;
      const j = B.aliens.filter(a => a.jefe && a.pv > 0).sort((x, y) => y.pv - x.pv)[0];
      if (!j) { verBarraJefe(false); return; }
      if (!k.visible) verBarraJefe(true);
      const nom = ((CF.ALIENS[j.clase] || {}).nombre || 'Jefe').replace(/\s*\(jefe\)\s*$/, '');
      if (k.nombre.text !== nom) k.nombre.setText(nom);
      const cifra = Math.round(j.pv) + ' / ' + Math.round(j.pvMax);
      if (k.cifra.text !== cifra) k.cifra.setText(cifra);
      const frac = Math.max(0, Math.min(1, j.pv / j.pvMax)), color = CF.colorVida(frac);
      if (color !== k.color) { for (const [c, r] of Object.entries(k.rellenos)) r.setVisible(k.visible && c === color); k.color = color; }
      const r = k.rellenos[color]; if (r && r.setSize) r.setSize(Math.max(24, (k.bw - 6) * frac) * uiRes, r.height);
      k.frac = frac; k.pv = j.pv; k.pvMax = j.pvMax; k.nombreJefe = nom;
    }

    // ---------- Entidades ----------
    function primerFrame(s, k) { const n = s.textures.get(k).getFrameNames().sort(); return n[0]; }
    function crearSprite(s, k, x, y, dp, prof) { const sp = s.add.sprite(x, y, k, primerFrame(s, k)).setOrigin(0.5, 1).setScale(escala(dp)).setDepth(prof); if (s.anims.exists(k)) sp.play(k); return sp; }
    const conSombra = clase => s0 => s0.textures.exists(archivoAlien(clase) + '_sombra') && !faltan.has(archivoAlien(clase) + '_sombra');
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
      let k = o.base + '_' + (o.estado || 'reposo'); if (o.sp.scene && !o.sp.scene.anims.exists(k) && o.estado !== 'reposo') k = o.base + (o.sp.scene.anims.exists(o.base + '_andar') ? '_andar' : '_reposo');   // 0.8 · sin «andar» (Titán) o sin «escudo», la de base
      if (o.sp.scene && o.sp.scene.anims.exists(k)) o.sp.play({ key: k, repeat: -1 }, true); }
    function efecto05(s, k, x, y, prof = 820) { if (!s.anims.exists(k)) return null; const e = s.add.sprite(x, y, k).setOrigin(0.5, 1).setScale(escala(128)).setDepth(prof); e.play(k); e.once('animationcomplete', () => e.destroy()); return e; }
    function efecto(s, tipo, x, y, esc = 1) { const k = 'efecto_' + tipo; if (!s.anims.exists(k)) return; const e = s.add.sprite(x, y, k).setScale(esc * 0.8).setDepth(800); e.play(k); e.once('animationcomplete', () => e.destroy()); }
    function proyectilVisual(s, tipo, x, y) {
      const k = 'proyectil_' + tipo;
      const sp = s.add.sprite(x, y, k, s.textures.exists(k) ? primerFrame(s, k) : undefined).setOrigin(0.5, 0.5).setScale(escala(A.dp.proyectil) * 1.25).setDepth(700);
      if (s.anims.exists(k)) sp.play(k); return sp;
    }
    // 0.7 · habilidad lista: halo dorado que late detrás del Monster, destello y chispas al cargarse, icono más grande y pulsando
    function texturaHalo(s) {
      if (s.textures.exists('kk_halo')) return;
      const t = s.textures.createCanvas('kk_halo', 256, 256), c = t.getContext(), gr = c.createRadialGradient(128, 128, 8, 128, 128, 128);
      gr.addColorStop(0, 'rgba(255,255,235,1)'); gr.addColorStop(0.35, 'rgba(255,224,90,0.85)'); gr.addColorStop(0.7, 'rgba(255,190,40,0.35)'); gr.addColorStop(1, 'rgba(255,170,0,0)');
      c.fillStyle = gr; c.fillRect(0, 0, 256, 256); t.refresh();
      if (!s.textures.exists('kk_chispa')) { const g2 = s.make.graphics({ add: false }); g2.fillStyle(0xFFFFFF, 1).fillCircle(6, 6, 6); g2.fillStyle(0xFFF2A0, 1).fillCircle(6, 6, 3); g2.generateTexture('kk_chispa', 12, 12); g2.destroy(); }
    }
    function chispas(s, x, y, n, dep, lejos) {
      for (let i = 0; i < n; i++) {
        const ang = Math.random() * Math.PI * 2, r = (lejos || 90) * (0.6 + Math.random() * 0.6);
        const c = s.add.image(x, y, 'kk_chispa').setDepth(dep).setBlendMode(Phaser.BlendModes.ADD).setScale(0.7 + Math.random() * 0.8);
        s.tweens.add({ targets: c, x: x + Math.cos(ang) * r, y: y + Math.sin(ang) * r * 0.8 - 20, alpha: 0, scale: 0.2, duration: 520 + Math.random() * 320, ease: 'Cubic.Out', onComplete: () => c.destroy() });
      }
    }
    function habilidadLista(s, o, lista, ahora) {
      const cx = o.sp.x, cy = o.sp.y - alturaDisparo, dep = o.sp.depth - 1;
      if (lista && !o.listo) {
        o.listo = true; o.tListo = ahora; o.tChispa = ahora; texturaHalo(s);
        o.halo = s.add.image(cx, cy, 'kk_halo').setDepth(dep).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(190, 190).setAlpha(0.55); o.halo.name = 'halo_habilidad';
        const k = o.halo.scaleX;
        o.haloTw = s.tweens.add({ targets: o.halo, scaleX: { from: k * 0.85, to: k * 1.25 }, scaleY: { from: k * 0.85, to: k * 1.25 }, alpha: { from: 0.45, to: 0.95 }, duration: 620, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
        // destello al pasar a lista: aro blanco que se expande, chispas y un golpe de brillo en el sprite
        const fl = s.add.image(cx, cy, 'kk_halo').setDepth(o.sp.depth + 1).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(80, 80).setAlpha(1); fl.name = 'destello_habilidad';
        s.tweens.add({ targets: fl, displayWidth: 340, displayHeight: 340, alpha: 0, duration: 480, ease: 'Cubic.Out', onComplete: () => fl.destroy() });
        chispas(s, cx, cy, 12, o.sp.depth + 1, 110);
        o.sp.setTintFill && o.sp.setTintFill(0xFFFFFF); s.time.delayedCall(90, () => { if (o.sp.active) o.sp.clearTint(); });
        if (o.cargaIcono) { o.cargaIcono.setDisplaySize(46, 46); const ki = o.cargaIcono.scaleX; o.iconoTw = s.tweens.add({ targets: o.cargaIcono, scaleX: { from: ki, to: ki * 1.3 }, scaleY: { from: ki, to: ki * 1.3 }, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.InOut' }); }
        if (g.MVASonido) g.MVASonido.efecto('ok');
      } else if (!lista && o.listo) apagarHalo(o);
      if (o.listo && o.halo) {
        o.halo.setPosition(cx, cy).setDepth(dep);
        if (o.cargaIcono) o.cargaIcono.setPosition(o.sp.x + 52, o.sp.y - BV.sobre - 14);
        if (ahora - o.tChispa > 700) { o.tChispa = ahora; chispas(s, cx + (Math.random() - 0.5) * 70, cy + 20, 2, dep, 40); }
      }
    }
    function apagarHalo(o) {
      o.listo = false;
      if (o.haloTw) o.haloTw.remove(); if (o.halo) o.halo.destroy(); o.halo = o.haloTw = null;
      if (o.iconoTw) { o.iconoTw.remove(); o.iconoTw = null; } if (o.cargaIcono && o.cargaIcono.active) o.cargaIcono.setDisplaySize(28, 28);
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
      else if (e.tipo === 'aparece') { const a = B.aliens.find(x => x.uid === e.uid); if (!a) return; const base = archivoAlien(a.clase), k = base + (AN[base + '_andar'] || !AN[base + '_reposo'] ? '_andar' : '_reposo');   // 0.8 · el Titán no anda: flota en reposo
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
        // 0.6 · aliens con arte prestado de otro (Lodoso, Brumoso, Hidra): su color propio y transparencia
        { const dA = CF.ALIENS[a.clase] || {}; if (dA.tinte) { o.tinte = dA.tinte; o.sp.setTint(dA.tinte); } if (dA.alfa) { o.alfa = dA.alfa; o.sp.setAlpha(dA.alfa); }
          if (dA.escala) { o.sp.setScale(o.sp.scaleX * dA.escala); if (o.sombra) o.sombra.setScale(o.sombra.scaleX * dA.escala); } }   // 0.7 · Magmito grande = Magmito ×1,4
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
        if (o.halo || o.haloTw) apagarHalo(o);
        if ((e.tipo === 'muere' || e.tipo === 'muere_monster') && g.MVASonido) g.MVASonido.efecto(e.tipo === 'muere' ? 'muerte' : 'muerte');
        if (e.tipo === 'muere_monster' && op.vibrar) op.vibrar(60);
        if (e.tipo === 'retira') { if (o.sombra) o.sombra.destroy(); return o.sp.destroy(); }
        const k = o.base + (e.parte && s.anims.exists(o.base + '_division') ? '_division' : e.eclosion && s.anims.exists(o.base + '_eclosion') ? '_eclosion' : '_muerte');   // 0.8 · el huevo de la Reina eclosiona
        if (MARCAS.has(e.uid)) { MARCAS.get(e.uid).destroy(); MARCAS.delete(e.uid); }   // 0.7 · el Gólem se parte (división de Camachin)
        if (o.sombra) s.tweens.add({ targets: o.sombra, alpha: 0, duration: 400, onComplete: () => o.sombra.destroy() });
        if (s.anims.exists(k)) { o.sp.play({ key: k, repeat: 0 }); o.sp.once('animationcomplete', () => o.sp.destroy()); } else o.sp.destroy();
      }
      else if (e.tipo === 'disparo') sprites.set(e.uid, { sp: proyectilVisual(s, e.tipoAtaque, xPx(e.x), yPies(e.fila) - alturaDisparo), tipo: 'proyectil' });
      else if (e.tipo === 'impacto') { const o = sprites.get(e.uid); if (o) { o.sp.destroy(); sprites.delete(e.uid); } }
      else if (e.tipo === 'golpe_cerca') { const y = yPies(e.fila) - alturaDisparo, sp = proyectilVisual(s, e.tipoAtaque, xPx(e.x0) + 30, y); s.tweens.add({ targets: sp, x: xPx(e.x), duration: 140, onComplete: () => sp.destroy() }); }
      else if (e.tipo === 'area') {
        const x = xPx(e.x), y = yPies(e.fila) - 50, c = s.add.circle(x, y, e.radio * Q.ancho, hex(col('tipos', e.tipoAtaque, CF.TIPOS[e.tipoAtaque].color)), 0.32).setDepth(750);
        s.tweens.add({ targets: c, alpha: 0, scale: 1.3, duration: 450, onComplete: () => c.destroy() }); efecto(s, e.tipoAtaque, x, y, 1.3);
        // 0.7 · Titanor (Camachin): explosión de fuego sobre la casilla y las 8 de alrededor
        const mo = e.desde && B.monster.find(m => m.uid === e.desde);
        if (mo && /^titanor/.test(mo.id) && s.anims.exists('efecto_area_titanor')) { const ex = s.add.sprite(x, y, 'efecto_area_titanor').setOrigin(0.5, 0.5).setDepth(870); ex.setDisplaySize(Q.ancho * 3, Q.ancho * 3); ex.name = 'efecto_area_titanor'; ex.play('efecto_area_titanor'); ex.once('animationcomplete', () => ex.destroy()); }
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
      else if (e.tipo === 'pega') { const o = sprites.get(e.uid); if (o) efecto05(s, 'efecto_chicle_charco', o.sp.x, o.sp.y, o.sp.depth - 1); if (o) { o.sp.setTint(0xFF8AD8); s.time.delayedCall(900, () => { if (o.sp.scene) { if (o.tinte) o.sp.setTint(o.tinte); else o.sp.clearTint(); } }); } }
      else if (e.tipo === 'charco') { const r = s.add.rectangle(Q.x, Q.y + e.fila * Q.alto + Q.alto * 0.55, Q.ancho * CF.COLUMNAS, Q.alto * 0.4, 0xFF8AD8, 0.25).setOrigin(0, 0).setDepth(1.3); s.tweens.add({ targets: r, alpha: 0, delay: 1500, duration: 800, onComplete: () => r.destroy() }); }
      else if (e.tipo === 'cura_alien') { const o = sprites.get(e.uid); if (o && s.anims.exists('efecto_reparar')) { const fx = s.add.sprite(o.sp.x, o.sp.y, 'efecto_reparar').setOrigin(0.5, 1).setDepth(850); fx.play('efecto_reparar'); fx.once('animationcomplete', () => fx.destroy()); } else if (o) { const c = s.add.circle(o.sp.x, o.sp.y - 60, 34, 0x7CFF4F, 0.45).setDepth(850); s.tweens.add({ targets: c, alpha: 0, y: c.y - 30, duration: 500, onComplete: () => c.destroy() }); } }
      else if (e.tipo === 'rayo_aviso' || e.tipo === 'rayo' || e.tipo === 'rayo_fin' || e.tipo === 'rayo_carga' || e.tipo === 'esquiva' || e.tipo === 'clima_vuelve') eventoClima(s, e);
      else if (e.tipo === 'rayo_arco') { if (CLIMA) eventoClima(s, e); }
      else if (EV09.includes(e.tipo)) eventos09(s, e);   // 0.9
      else if (['clima_cambia', 'pone_huevo', 'invoca_clima', 'rayo_titan', 'abdomen', 'rearma', 'rearmado', 'marca', 'marca_fin', 'escudo_frontal', 'lanza', 'coche', 'hab_iman', 'inmune'].includes(e.tipo)) eventos08(s, e);
      else if (e.tipo === 'renace_cae' || e.tipo === 'renace') { const o = sprites.get(e.uid); if (!o) return;
        if (e.tipo === 'renace_cae') { if (s.anims.exists(o.base + '_muerte')) { o.sp.play({ key: o.base + '_muerte', repeat: 0 }); o.ocupado = true; } s.tweens.add({ targets: o.sp, alpha: 0.35, duration: 500 }); }
        else { o.sp.setAlpha(1); const km = o.base + '_muerte';   // Camachin: la muerte al revés y luego el reposo
          if (s.anims.exists(km) && o.sp.playReverse) { o.sp.playReverse({ key: km, repeat: 0 }); o.sp.once('animationcomplete', () => { o.ocupado = false; volverABase(o); }); } else { o.ocupado = false; volverABase(o); } const fl = s.add.circle(o.sp.x, o.sp.y - 60, 80, 0xFF8A30, 0.55).setDepth(850); s.tweens.add({ targets: fl, alpha: 0, scale: 1.6, duration: 600, onComplete: () => fl.destroy() });
          const t = s.add.text(o.sp.x, o.sp.y - 150, '¡Renace!', { fontFamily: FUENTE, fontStyle: 'bold', fontSize: '28px', color: '#FFB040', stroke: '#3A1000', strokeThickness: 6 }).setOrigin(0.5).setDepth(880); s.tweens.add({ targets: t, y: t.y - 50, alpha: 0, duration: 1200, onComplete: () => t.destroy() }); } }
      else if (['fuego', 'fuego_fin', 'charco_toxico', 'hab_luz', 'muro_obsidiana', 'hab_lengua', 'parte'].includes(e.tipo)) eventos07(s, e);
      else if (e.tipo === 'global') { if (e.clima) eventoClima(s, { tipo: 'despeja', duracion: e.duracion }); if (g.MVASonido) g.MVASonido.efecto('habilidad'); aviso(s, e.nombre || '¡Habilidad!', col('marca', 'amarillo_energia', '#F2C230'), 900);
        for (const f of (e.filas || [])) { const r = s.add.rectangle(Q.x, Q.y + f * Q.alto, Q.ancho * CF.COLUMNAS, Q.alto, 0xF2C230, 0.3).setOrigin(0, 0).setDepth(1.4); s.tweens.add({ targets: r, alpha: 0, duration: 700, onComplete: () => r.destroy() }); } }
    }
    function sincronizar(s) {
      for (const a of B.aliens) {
        const o = sprites.get(a.uid); if (!o) continue;
        if (o.bob) { o.sp.y += o.bob; o.bob = 0; }   // 0.9 · andar por código (Titán Tormenta sin «andar»): se quita el bote del fotograma anterior
        const yObj = yPies(a.fila); o.sp.x = xPx(a.x); o.sp.y = Math.abs(o.sp.y - yObj) < 2 ? yObj : o.sp.y + (yObj - o.sp.y) * 0.2; if (o.sombra) { o.sombra.x = o.sp.x; o.sombra.y = o.sp.y; } if (o.tipoIcono && o.tipoIcono.seguir) o.tipoIcono.seguir();
        if (VIS !== undefined || o.alfa) { const oculto = VIS !== undefined && B.climaActivo() && a.x > VIS && !a.comiendo && !a.dispara && !(B.enClaro && B.enClaro(a.fila, a.x)); o.sp.setAlpha((oculto ? 0.38 : 1) * (o.alfa || 1)); o.enNiebla = oculto; }
        const quiere = B.estado !== 'jugando' ? 'reposo' : a.abiertoT > 0 ? 'abdomen_abierto' : a.escudoFrontalT > 0 ? 'escudo' : a.comiendo ? 'ataque' : 'andar';   // 0.8 · Reina con el abdomen abierto, Mecha con el escudo   // «andar» también es el vuelo estacionario; al acabar, reposo
        if (o.estado !== quiere) { o.estado = quiere; if (!o.ocupado) volverABase(o); }
        if (o.andarCodigo === undefined) o.andarCodigo = !!(s.anims && !s.anims.exists(o.base + '_andar') && s.anims.exists(o.base + '_reposo') && (CF.ALIENS[a.clase] || {}).vel > 0);
        if (o.andarCodigo && quiere === 'andar' && !o.ocupado && a.vel > 0) { const fase = s.time.now / 1000 * 2.2 * Math.PI; o.bob = Math.abs(Math.sin(fase)) * 12; o.sp.y -= o.bob; o.sp.angle = Math.sin(fase) * 3; }
        else if (o.andarCodigo && o.sp.angle) o.sp.angle = 0;
      }
      const ahora = s.time.now;
      for (const m of B.monster) {   // Monster mordido: animación «golpe» (como mucho cada 0,7 s)
        const o = sprites.get(m.uid); if (!o) continue;
        if (m.pv < o.pv && !o.ocupado && ahora - o.tGolpe > 700) { o.tGolpe = ahora; anim(o, 'golpe'); }
        if (AN[o.base + '_dano']) { const r = m.pv / m.pvMax, d = r < 0.25 ? 2 : r < 0.5 ? 1 : r < 0.75 ? 0 : null; if (d !== o.danoFr) { o.danoFr = d; if (!o.ocupado) volverABase(o); } }
        if (o.vida) pintarBarraVida(o.vida, m.pv / m.pvMax);
        if (o.cargaBarra && !o.emergencia) { const f = Math.max(0, Math.min(1, (m.carga || 0) / 100)); o.cargaBarra.width = 72 * f; o.cargaBarra.fillColor = f >= 1 ? 0x7CFF4F : 0xF2C230; o.cargaBarra.setVisible(!o.emergencia);
          if (o.cargaIcono) { o.cargaIcono.setPosition(o.sp.x + 48, o.sp.y - BV.sobre - 8).setVisible(f >= 1); if (f >= 1 && s.anims.exists('icono_habilidad_cargada') && o.cargaIcono.anims && !o.cargaIcono.anims.isPlaying) o.cargaIcono.play('icono_habilidad_cargada'); if (f < 1 && o.cargaIcono.anims) o.cargaIcono.anims.stop(); }
          habilidadLista(s, o, f >= 1, ahora); }
        if (m.escudoT > 0) o.sp.setTint(0x9BD7FF); else if (o.emergencia) o.sp.setTint(0xFFCF9A); else o.sp.clearTint();
        o.pv = m.pv;
      }
      for (const p of B.proyectiles) { const o = sprites.get(p.uid); if (o) o.sp.x = xPx(p.x); }
      pintarBarraJefe();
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
      v08: () => ({ marcas: MARCAS.size, apagon: !!CAPA.apagon, luces: CAPA.luces ? CAPA.luces.size : 0, clima: CLIMA ? B.clima : null, chipIcono: CAPA.chipIcono ? CAPA.chipIcono.texture.key : null }),   // 0.8 · pruebas
      fondo: () => (escena && escena._fondoArchivo) || op.fondo || null,
      barraJefe: () => { const k = H && H.jefeBarra; if (!k) return { visible: false }; const pos = { x: k.x, y: k.y, w: k.w, h: k.h, campoY: Q.y }; return k.visible ? Object.assign({ nombre: k.nombreJefe || k.nombre.text, pv: Math.round(k.pv || 0), pvMax: Math.round(k.pvMax || 0), frac: k.frac, visible: true }, pos) : Object.assign({ visible: false }, pos); },
      cuenta: n => (escena && escena.children ? escena.children.list : []).filter(o => o.name === n).length,
      halos: () => { const r = []; for (const [uid, o] of sprites) if (o.tipo === 'monster') r.push({ uid, listo: !!o.listo, halo: !!(o.halo && o.halo.visible), animando: !!(o.haloTw && o.haloTw.isPlaying()), icono: o.cargaIcono ? Math.round(o.cargaIcono.displayWidth) : 0, iconoPulsa: !!(o.iconoTw && o.iconoTw.isPlaying()) }); return r; },
      marco: () => { const l = escena && escena.children ? escena.children.list : []; return { marco: l.filter(o => o.name === 'marco').length, remate: l.filter(o => o.name === 'marco_remate').length, espejo: l.filter(o => o.name === 'espejo' || (o.type === 'Image' && (o.flipX || o.flipY))).length }; },   // 0.7 · pruebas del marco
      clima: () => (CLIMA ? { id: B.clima, capas: Object.keys(CAPA).filter(k => CAPA[k] && k !== 'marcas' && k !== 'todo'), visible: !!CAPA.visible, marcas: CAPA.marcas ? CAPA.marcas.size : 0,
        lluvia: !!(CAPA.lluvia && CAPA.lluvia.emitting), niebla: !!CAPA.nieblaMuro, icono: !!CAPA.chipIcono, enNiebla: [...sprites.values()].filter(o => o.enNiebla).length } : null),
      destruir() { terminado = true; g.removeEventListener('resize', alCambiar); try { juego.destroy(true); } catch (_) { } }
    };
  }
  g.MVAEscena = { iniciar };
})(window);
