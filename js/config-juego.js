/* Monster vs Aliens · CONFIGURACIÓN DEL JUEGO (cifras PROVISIONALES para que Jose las ajuste).
   Todo lo que se equilibra está aquí: tipos y tabla de daño, Monster, aliens, niveles y oleadas, dinero, sobres, fragmentos y pase.
   Unidades: tiempo en segundos, distancias en casillas (la cuadrícula es de 5 filas × 9 columnas), velocidad en casillas/segundo.
   Sin DOM: lo usan la app (navegador/Android) y las pruebas de Node. */
(function (g) {
  'use strict';
  const C = {};

  // ---------- Tipos (diseño Civili'k RPG, /workspace/civilik-rpg/diseno-rpg.md) ----------
  C.TIPOS = {
    fuego: { nombre: 'Fuego', color: '#E8642C' }, tierra: { nombre: 'Tierra', color: '#B07A3E' }, agua: { nombre: 'Agua', color: '#3D8FD1' },
    planta: { nombre: 'Planta', color: '#4FA34A' }, electrico: { nombre: 'Eléctrico', color: '#F2C230' }
  };
  // Daño cuando el tipo de la FILA ataca al de la COLUMNA (×2 fuerte, ×0,5 débil, ×1 neutro). Vale igual para Monster y aliens.
  C.TABLA_TIPOS = {
    fuego:     { fuego: 1, tierra: 0.5, agua: 0.5, planta: 2, electrico: 2 },
    tierra:    { fuego: 2, tierra: 1, agua: 0.5, planta: 0.5, electrico: 2 },
    agua:      { fuego: 2, tierra: 2, agua: 1, planta: 0.5, electrico: 0.5 },
    planta:    { fuego: 0.5, tierra: 2, agua: 2, planta: 1, electrico: 0.5 },
    electrico: { fuego: 0.5, tierra: 0.5, agua: 2, planta: 2, electrico: 1 }
  };

  // ---------- Cuadrícula y energía de la batalla ----------
  C.FILAS = 5; C.COLUMNAS = 9;
  C.ENERGIA = {
    inicial: 150,          // energía al empezar (cada nivel puede cambiarla)
    caidaCada: 8,          // cada cuántos segundos cae una energía del cielo
    primeraCaida: 4,
    valorCaida: 25,
    duracionOrbe: 10,      // segundos que se queda en el suelo antes de desaparecer
    maximo: 9990
  };
  // Pantalla de batalla: fondo_mundo1 de Camachin (1920×1080) y SU rejilla (fondo_mundo1_rejilla.json → js/arte-datos.js).
  // Campo en x 232, y 286; casillas de 150×130; cada casilla tiene su «ancla» (pies del Monster); los aliens van por el ancla_y de su carril.
  const ARTE_DATOS = g.MVA_ARTE || (typeof require === 'function' ? require('./arte-datos.js') : null);
  const REJ = ARTE_DATOS.rejilla;
  C.PANTALLA = { ancho: REJ.tamano[0], alto: REJ.tamano[1], cuadricula: { x: REJ.campo.x, y: REJ.campo.y, ancho: REJ.celda.ancho, alto: REJ.celda.alto }, celdas: REJ.celdas };
  C.ARTE = {   // formato de Camachin (LEEME_monster_vs_aliens.txt): atlas JSON Hash nombre.png / nombre@2x.png, 12 fps, pivot (0,5; 1) = pies
    fps: ARTE_DATOS.fps, animaciones: ARTE_DATOS.animaciones, con2x: !!ARTE_DATOS.con2x,
    animMonster: ['reposo', 'ataque', 'golpe'], animAlien: ['andar', 'ataque', 'muerte'],
    dp: { monster: 128, alien: 128, mini: 96, nodriza: 256, proyectil: 48, orbe: 64 }, sobres: ['bronce', 'plata', 'oro', 'legendario']
  };
  // Fotograma de evento → retraso (s) entre empezar la animación y que pase la acción (proyectil, energía, soltar el mini…)
  C.retrasoEvento = clave => { const a = C.ARTE.animaciones[clave]; return a && a.evento !== null && a.evento !== undefined ? a.evento / (a.fps || C.ARTE.fps) : 0; };
  C.ENTRADA_ALIEN_X = (REJ.entrada_aliens_x - REJ.campo.x) / REJ.celda.ancho;   // ≈ 9,79 casillas (x 1700 px)
  C.LINEA_BASE_X = (REJ.casa_x - REJ.campo.x) / REJ.celda.ancho;                // ≈ −0,55 (x 150 px, la casa): si un alien llega, se pierde

  // ---------- Monster jugables (6–8). Roles: distancia, muro, cuerpo, area, apoyo ----------
  // coste (energía), recarga (s), pv, danio por golpe, cadencia (s entre golpes), alcance (casillas por delante), genera/cadaGenera (solo eléctricos)
  // Plantel de Camachin (0.2). Tipos de diseno-rpg.md. Animación de acción: ataque (o «energia» en Voltajo), con su fotograma de evento.
  C.MONSTER = {
    gotin:     { nombre: 'Gotín',     tipo: 'agua',      rol: 'distancia', rareza: 'comun', coste: 100, recarga: 6,  pv: 300,  danio: 20, cadencia: 1.4, alcance: 9, proyectil: 7,
                 texto: 'Dispara chorros de agua a lo largo de su carril. Alcanza también a los voladores.' },
    rocalo:    { nombre: 'Rocalo',    tipo: 'tierra',    rol: 'muro',      rareza: 'comun', coste: 50,  recarga: 20, pv: 2000, danio: 8, cadencia: 1.6, alcance: 1.2,
                 texto: 'Muro de roca: frena a los aliens que caminan y les da cabezazos con rocas.' },
    ascuin:    { nombre: 'Ascuín',    tipo: 'fuego',     rol: 'distancia', rareza: 'comun', coste: 75,  recarga: 7,  pv: 280,  danio: 17, cadencia: 1.2, alcance: 9, proyectil: 8, antiaereo: 1.5,
                 texto: 'Lanza bolas de fuego por su carril; acierta mejor a los voladores.' },
    chispin:   { nombre: 'Chispín',   tipo: 'electrico', rol: 'apoyo',     rareza: 'comun', coste: 50,  recarga: 6,  pv: 300,  genera: 25, cadaGenera: 12, primeraGenera: 6,
                 texto: 'Genera energía. Solo los Monster eléctricos generan energía.' },
    yemin:     { nombre: 'Yemín',     tipo: 'planta',    rol: 'distancia', rareza: 'raro',  coste: 100, recarga: 8,  pv: 320,  danio: 30, cadencia: 1.8, alcance: 9, proyectil: 6,
                 texto: 'Dispara semillas lentas pero duras: van bien contra los jefes lentos.' },
    florambar: { nombre: 'Florámbar', tipo: 'planta',    rol: 'area',      rareza: 'raro',  coste: 175, recarga: 12, pv: 350,  danio: 28, cadencia: 2.4, alcance: 9, radio: 1.0, filasArea: 1,
                 texto: 'Esparce esporas de ámbar que dañan a todos los aliens de la zona (también carriles vecinos).' },
    // Brasor con las estadísticas de ejemplo de Camachin (layout_coleccion_detalle, aprobadas por Jose para la 0.3): vida 320, ataque 40/s, alcance 2 casillas, recarga 7,5 s
    brasor:    { nombre: 'Brasor',    tipo: 'fuego',     rol: 'cuerpo',    rareza: 'raro',  coste: 150, recarga: 7.5, pv: 320, danio: 40, cadencia: 1.0, alcance: 2, atraviesa: true,
                 texto: 'Lanza un chorro de fuego a la casilla de enfrente y a la siguiente.' },
    voltajo:   { nombre: 'Voltajo',   tipo: 'electrico', rol: 'distancia', rareza: 'epico', coste: 125, recarga: 10, pv: 350,  danio: 26, cadencia: 1.6, alcance: 9, proyectil: 10, genera: 15, cadaGenera: 15, primeraGenera: 8,
                 texto: 'Lanza rayos y, como eléctrico, también genera algo de energía.' },
    riachilo:  { nombre: 'Riáchilo',  tipo: 'agua',      rol: 'distancia', rareza: 'raro',  coste: 125, recarga: 8,  pv: 400,  danio: 28, cadencia: 1.3, alcance: 9, proyectil: 8,
                 texto: 'Evolución de Gotín. Chorros más rápidos que empapan el carril.',
                 habilidad: { id: 'remolino', nombre: 'Remolino', carga: 28, efecto: 'lento_carril', duracion: 5, factor: 0.45, texto: 'Ralentiza a todos los aliens de su carril.' } },
    mareon:    { nombre: 'Mareón',    tipo: 'agua',      rol: 'area',      rareza: 'epico', coste: 200, recarga: 12, pv: 500,  danio: 36, cadencia: 2.0, alcance: 9, radio: 1.2, filasArea: 1,
                 texto: 'Evolución de Riáchilo. Levanta un oleaje que cubre el carril y los vecinos.',
                 habilidad: { id: 'maremoto', nombre: 'Maremoto', carga: 36, efecto: 'dano_todos', danio: 90, texto: 'Una ola golpea a todos los aliens del campo.' } },
    tallor:    { nombre: 'Tallor',    tipo: 'planta',    rol: 'cuerpo',    rareza: 'raro',  coste: 125, recarga: 8,  pv: 450,  danio: 32, cadencia: 1.2, alcance: 2, cura: 20,
                 texto: 'Evolución de Yemín. Golpea de cerca y cura un poco a los Monster vecinos.',
                 habilidad: { id: 'raices', nombre: 'Raíces', carga: 30, efecto: 'cura_todos', cura: 0.25, texto: 'Cura un 25 % de la vida a todos los Monster colocados.' } },
    roblon:    { nombre: 'Roblón',    tipo: 'planta',    rol: 'muro',      rareza: 'epico', coste: 100, recarga: 22, pv: 2800, danio: 12, cadencia: 1.5, alcance: 1.5,
                 texto: 'Evolución de Tallor. Roble anciano que frena el avance y resiste mucho.',
                 habilidad: { id: 'bosque', nombre: 'Bosque cerrado', carga: 34, efecto: 'cura_todos', cura: 0.35, texto: 'Cura un 35 % a todos los Monster y da un respiro.' } },
    fornacan:  { nombre: 'Fornacán',  tipo: 'fuego',     rol: 'area',      rareza: 'epico', coste: 225, recarga: 14, pv: 550,  danio: 45, cadencia: 2.2, alcance: 9, radio: 1.2, filasArea: 2,
                 texto: 'Evolución de Brasor. El horno escupe un infierno en varios carriles.',
                 habilidad: { id: 'infierno', nombre: 'Infierno', carga: 36, efecto: 'dano_todos', danio: 110, texto: 'Quema a todos los aliens del campo.' } },
    penascol:  { nombre: 'Peñascol',  tipo: 'tierra',    rol: 'muro',      rareza: 'epico', coste: 80,  recarga: 24, pv: 3200, danio: 14, cadencia: 1.6, alcance: 1.4,
                 texto: 'Evolución de Rocalo. Coloso de peña, el muro más duro.',
                 habilidad: { id: 'terremoto', nombre: 'Terremoto', carga: 32, efecto: 'dano_suelo', danio: 100, texto: 'Sacude el suelo: daña a todos los aliens que no vuelan.' } },
    truencel:  { nombre: 'Truencel',  tipo: 'electrico', rol: 'distancia', rareza: 'epico', coste: 150, recarga: 10, pv: 400,  danio: 34, cadencia: 1.4, alcance: 9, proyectil: 11, antiaereo: 2, genera: 20, cadaGenera: 14, primeraGenera: 7,
                 texto: 'Evolución de Voltajo. Ave de tormenta, letal contra voladores y aún genera energía.',
                 habilidad: { id: 'trueno', nombre: 'Trueno', carga: 32, efecto: 'dano_aire', danio: 120, texto: 'Un trueno cae sobre todos los voladores y los del carril.' } },
    tezon:     { nombre: 'Tezón',     tipo: 'tierra',    rol: 'cuerpo',    rareza: 'raro',  coste: 125, recarga: 8,  pv: 600,  danio: 28, cadencia: 1.1, alcance: 1.8,
                 texto: 'Escarabajo de tesón. Cuerpo a cuerpo resistente, bueno para frenar y golpear.',
                 habilidad: { id: 'caparazon', nombre: 'Caparazón', carga: 26, efecto: 'escudo', duracion: 6, factor: 0.4, texto: 'Durante 6 s los Monster cercanos reciben un 60 % menos de daño.' } }
  };
  // Monster de la 0.1 que ya no están (arte de Camachin) → su equivalente en la 0.2. Se conserva el progreso (ver progreso.js · migrar).
  C.MONSTER_RETIRADOS = { guijin: 'rocalo', enredin: 'florambar', pavesa: 'brasor', cobrelo: 'voltajo' };
  // Regeneración (0.3, valores provisionales): los Monster de estos roles recuperan vida poco a poco si llevan un rato sin recibir golpes
  C.REGENERACION = { roles: ['muro'], porSegundo: 0.02, pausaTrasGolpe: 3 };   // 2 % de la vida máxima por segundo, tras 3 s sin golpes
  // Barra de vida encima de cada Monster colocado: verde > amarillo > rojo según la fracción de vida que le queda
  C.BARRA_VIDA = { amarillo: 0.6, rojo: 0.3 };   // por debajo del 60 % amarilla, por debajo del 30 % roja
  C.colorVida = f => f <= C.BARRA_VIDA.rojo ? 'rojo' : f <= C.BARRA_VIDA.amarillo ? 'amarillo' : 'verde';
  // Estrellas al ganar un nivel según los Monster perdidos en la batalla (provisional)
  C.ESTRELLAS = { tresSiPerdidosHasta: 0, dosSiPerdidosHasta: 2 };
  C.estrellas = perdidos => perdidos <= C.ESTRELLAS.tresSiPerdidosHasta ? 3 : perdidos <= C.ESTRELLAS.dosSiPerdidosHasta ? 2 : 1;
  C.ROLES = { distancia: 'Atacante a distancia', muro: 'Muro', cuerpo: 'Cuerpo a cuerpo', area: 'Área', apoyo: 'Apoyo' };
  C.RAREZAS = { comun: { nombre: 'Común', color: '#9AA5B1' }, raro: { nombre: 'Raro', color: '#3D8FD1' }, epico: { nombre: 'Épico', color: '#9B4DDB' } };
  C.MONSTER_INICIALES = ['gotin', 'rocalo', 'ascuin', 'chispin', 'yemin', 'florambar'];   // desbloqueados al empezar
  C.MAZO_MIN = 6; C.MAZO_MAX = 6;   // equipo de 6 huecos (aprobado 0.3); si tienes menos de 6 desbloqueados, lleva todos los que tengas

  // ---------- Niveles de Monster (con fragmentos) ----------
  C.NIVEL_MAX = 10;
  // Mejora por nivel, sacada del ejemplo de Camachin (Brasor 320 PV +40 → +12,5 %; 40 de ataque +6 → +15 %). Cura y energía generada: +12 %.
  C.MEJORA_POR_NIVEL = { pv: 0.125, danio: 0.15, otros: 0.12 };
  // Fragmentos y monedas para pasar del nivel n al n+1 (índice n). Ejemplo de Camachin: 5, 10, 20, 40 fragmentos (igual para todas las rarezas)
  // y «Mejorar · 500» monedas al nivel 5; el resto de la escala sigue doblando (fragmentos) o es una extrapolación provisional (monedas).
  C.FRAGMENTOS_SUBIR = [0, 5, 10, 20, 40, 80, 120, 160, 200, 250];
  C.MONEDAS_SUBIR    = [0, 100, 200, 350, 500, 800, 1200, 1700, 2300, 3000];
  C.FACTOR_RAREZA = { comun: 1, raro: 1, epico: 1 };                  // multiplica los fragmentos de subir (el ejemplo no distingue rarezas)
  C.FRAGMENTOS_DESBLOQUEAR = { comun: 20, raro: 40, epico: 80 };
  C.REPETIDO_A_FRAGMENTOS = { comun: 10, raro: 20, epico: 40 };       // un Monster repetido de un sobre se convierte en estos fragmentos

  // ---------- Aliens (5 + jefe). tipo usa la misma tabla; tipos según el arte de Camachin ----------
  C.ALIENS = {
    mini:     { nombre: 'Alien pequeño',  tipo: 'planta',    pv: 120,  vel: 0.32, dps: 12 },
    rapido:   { nombre: 'Alien rápido',   tipo: 'electrico', pv: 150,  vel: 0.65, dps: 15 },
    blindado: { nombre: 'Alien blindado', tipo: 'tierra',    pv: 450,  vel: 0.22, dps: 25, armadura: 0.35 },
    volador:  { nombre: 'Alien volador',  tipo: 'fuego',     pv: 130,  vel: 0.30, dps: 0, vuela: true },
    nave:     { nombre: 'Nave',           tipo: 'planta',    pv: 550,  vel: 0.15, dps: 20, suelta: 'mini', cadaSuelta: 7 },
    nodriza:  { nombre: 'Nodriza (jefe)', tipo: 'agua',      pv: 7000, vel: 0.06, dps: 60, armadura: 0.2, jefe: true, filasOcupa: 1,
                invoca: ['mini', 'rapido', 'mini', 'blindado'], cadaInvoca: 6 },
    acidulo:     { nombre: 'Acídulo',     tipo: 'planta',    pv: 200,  vel: 0.28, dps: 22, veneno: 8 },
    saltador:    { nombre: 'Saltador',    tipo: 'electrico', pv: 160,  vel: 0.50, dps: 14, saltos: 1 },
    regenerador: { nombre: 'Regenerador', tipo: 'agua',      pv: 380,  vel: 0.24, dps: 18, regen: 10 },
    enjambre:    { nombre: 'Enjambre',    tipo: 'tierra',    pv: 220,  vel: 0.34, dps: 14, sueltaAlMorir: { clase: 'mini', n: 2 } },
    escupidor:   { nombre: 'Escupidor',   tipo: 'fuego',     pv: 260,  vel: 0.22, dps: 24, alcance: 2.6 },
    comandante:  { nombre: 'Comandante (jefe)', tipo: 'fuego', pv: 10000, vel: 0.065, dps: 70, armadura: 0.25, jefe: true, filasOcupa: 1,
                   invoca: ['escupidor', 'saltador', 'regenerador', 'blindado'], cadaInvoca: 7 },
    leviatan:    { nombre: 'Leviatán (jefe)', tipo: 'agua',  pv: 15000, vel: 0.05, dps: 85, armadura: 0.3, jefe: true, filasOcupa: 1,
                   invoca: ['enjambre', 'regenerador', 'nave', 'acidulo'], cadaInvoca: 6 }
  };
  // Quién puede dar a los voladores: los de distancia y área (los muros y el cuerpo a cuerpo no llegan)
  C.ATACAN_VOLADORES = ['distancia', 'area'];

  // ---------- Mundo 1: niveles y oleadas ----------
  // oleadas: { t: segundo en que empieza, aliens: {clase: cuántos}, cada: segundos entre alien y alien, fila?: fija (0–4) }
  // La última oleada de cada nivel es la «oleada final». dinero: { primera: al ganar por primera vez, repetir: al volver a ganarlo }
  C.MUNDOS = [
    { id: 1, nombre: 'Mundo 1 · El Valle' },
    { id: 2, nombre: 'Mundo 2 · Las Dunas' },
    { id: 3, nombre: 'Mundo 3 · La Fisura' }
  ];
  C.NIVELES = [
    { id: 1, mundo: 1, nombre: 'Primer contacto', energia: 150, dinero: { primera: 200, repetir: 80 }, oleadas: [
      { t: 18, aliens: { mini: 1 }, cada: 1 }, { t: 40, aliens: { mini: 2 }, cada: 8 }, { t: 70, aliens: { mini: 3 }, cada: 5 }, { t: 100, aliens: { mini: 5 }, cada: 3 }] },
    { id: 2, mundo: 1, nombre: 'Prisas', energia: 150, dinero: { primera: 240, repetir: 90 }, oleadas: [
      { t: 18, aliens: { mini: 2 }, cada: 6 }, { t: 45, aliens: { mini: 2, rapido: 1 }, cada: 5 }, { t: 75, aliens: { mini: 3, rapido: 2 }, cada: 4 }, { t: 105, aliens: { mini: 4, rapido: 3 }, cada: 2.5 }] },
    { id: 3, mundo: 1, nombre: 'Corazas', energia: 175, dinero: { primera: 280, repetir: 100 }, oleadas: [
      { t: 18, aliens: { mini: 3 }, cada: 5 }, { t: 45, aliens: { blindado: 1, mini: 2 }, cada: 5 }, { t: 80, aliens: { blindado: 2, rapido: 2 }, cada: 4 }, { t: 115, aliens: { blindado: 2, mini: 4, rapido: 2 }, cada: 2.5 }] },
    { id: 4, mundo: 1, nombre: 'Desde el cielo', energia: 175, dinero: { primera: 320, repetir: 110 }, oleadas: [
      { t: 18, aliens: { mini: 2, volador: 1 }, cada: 6 }, { t: 50, aliens: { volador: 2, mini: 2 }, cada: 5 }, { t: 85, aliens: { volador: 3, rapido: 2 }, cada: 4 }, { t: 120, aliens: { volador: 4, blindado: 1, mini: 4 }, cada: 2.5 }] },
    { id: 5, mundo: 1, nombre: 'Todo a la vez', energia: 200, dinero: { primera: 360, repetir: 120 }, oleadas: [
      { t: 18, aliens: { mini: 3, rapido: 1 }, cada: 5 }, { t: 50, aliens: { blindado: 2, volador: 2 }, cada: 5 }, { t: 85, aliens: { rapido: 3, mini: 3, volador: 1 }, cada: 3 }, { t: 120, aliens: { blindado: 3, volador: 3, rapido: 3, mini: 3 }, cada: 2 }] },
    { id: 6, mundo: 1, nombre: 'La primera nave', energia: 200, dinero: { primera: 400, repetir: 130 }, oleadas: [
      { t: 18, aliens: { mini: 3 }, cada: 4 }, { t: 45, aliens: { nave: 1, mini: 2 }, cada: 6 }, { t: 85, aliens: { nave: 1, rapido: 3 }, cada: 4 }, { t: 125, aliens: { nave: 2, blindado: 2, mini: 4 }, cada: 3 }] },
    { id: 7, mundo: 1, nombre: 'Escuadrilla', energia: 200, dinero: { primera: 440, repetir: 140 }, oleadas: [
      { t: 18, aliens: { volador: 2, mini: 2 }, cada: 4 }, { t: 50, aliens: { volador: 3, blindado: 1 }, cada: 4 }, { t: 85, aliens: { nave: 1, volador: 3, rapido: 2 }, cada: 3 }, { t: 125, aliens: { volador: 5, nave: 1, blindado: 2, rapido: 3 }, cada: 2 }] },
    { id: 8, mundo: 1, nombre: 'Acorazados', energia: 225, dinero: { primera: 480, repetir: 150 }, oleadas: [
      { t: 18, aliens: { blindado: 2 }, cada: 6 }, { t: 50, aliens: { blindado: 2, mini: 3 }, cada: 5 }, { t: 90, aliens: { blindado: 3, nave: 1, rapido: 3 }, cada: 3 }, { t: 130, aliens: { blindado: 5, nave: 2, volador: 3, mini: 4 }, cada: 2 }] },
    { id: 9, mundo: 1, nombre: 'Invasión', energia: 225, dinero: { primera: 520, repetir: 160 }, oleadas: [
      { t: 18, aliens: { mini: 3, rapido: 1 }, cada: 4 }, { t: 50, aliens: { nave: 1, volador: 2 }, cada: 5 }, { t: 90, aliens: { blindado: 2, rapido: 3, volador: 2 }, cada: 3 }, { t: 130, aliens: { nave: 1, blindado: 3, rapido: 4, volador: 3, mini: 4 }, cada: 2 }] },
    { id: 10, mundo: 1, nombre: 'La nodriza', energia: 250, jefe: true, dinero: { primera: 800, repetir: 250 }, oleadas: [
      { t: 18, aliens: { mini: 4, rapido: 2 }, cada: 3 }, { t: 55, aliens: { blindado: 2, volador: 3, nave: 1 }, cada: 3 }, { t: 95, aliens: { nodriza: 1 }, cada: 1, fila: 2 }, { t: 110, aliens: { rapido: 4, volador: 3, blindado: 2 }, cada: 3 }] },

    { id: 11, mundo: 2, nombre: 'Arena caliente', energia: 250, dinero: { primera: 560, repetir: 170 }, oleadas: [
      { t: 16, aliens: { mini: 3, acidulo: 1 }, cada: 4 }, { t: 48, aliens: { acidulo: 2, rapido: 2 }, cada: 4 }, { t: 88, aliens: { acidulo: 3, blindado: 1, mini: 3 }, cada: 3 }, { t: 125, aliens: { acidulo: 4, rapido: 3, volador: 2 }, cada: 2.2 }] },
    { id: 12, mundo: 2, nombre: 'Saltos', energia: 250, dinero: { primera: 600, repetir: 180 }, oleadas: [
      { t: 16, aliens: { saltador: 2, mini: 2 }, cada: 4 }, { t: 48, aliens: { saltador: 3, acidulo: 2 }, cada: 3.5 }, { t: 88, aliens: { saltador: 4, blindado: 1, rapido: 2 }, cada: 3 }, { t: 128, aliens: { saltador: 5, acidulo: 3, volador: 2 }, cada: 2 }] },
    { id: 13, mundo: 2, nombre: 'Se regeneran', energia: 260, dinero: { primera: 640, repetir: 190 }, oleadas: [
      { t: 16, aliens: { regenerador: 1, mini: 3 }, cada: 4 }, { t: 50, aliens: { regenerador: 2, saltador: 2 }, cada: 4 }, { t: 90, aliens: { regenerador: 3, acidulo: 2, rapido: 2 }, cada: 3 }, { t: 130, aliens: { regenerador: 3, blindado: 2, saltador: 3 }, cada: 2.2 }] },
    { id: 14, mundo: 2, nombre: 'Enjambres', energia: 270, dinero: { primera: 680, repetir: 200 }, oleadas: [
      { t: 16, aliens: { enjambre: 2, mini: 2 }, cada: 4 }, { t: 50, aliens: { enjambre: 3, acidulo: 2 }, cada: 3.5 }, { t: 90, aliens: { enjambre: 3, regenerador: 2, rapido: 2 }, cada: 3 }, { t: 130, aliens: { enjambre: 4, saltador: 3, blindado: 2 }, cada: 2 }] },
    { id: 15, mundo: 2, nombre: 'Fuego a distancia', energia: 280, dinero: { primera: 720, repetir: 210 }, oleadas: [
      { t: 16, aliens: { escupidor: 1, mini: 3 }, cada: 4 }, { t: 50, aliens: { escupidor: 2, acidulo: 2 }, cada: 4 }, { t: 90, aliens: { escupidor: 3, saltador: 2, volador: 2 }, cada: 3 }, { t: 132, aliens: { escupidor: 3, enjambre: 3, regenerador: 2, rapido: 2 }, cada: 2.2 }] },
    { id: 16, mundo: 2, nombre: 'Duna viva', energia: 290, dinero: { primera: 760, repetir: 220 }, oleadas: [
      { t: 15, aliens: { acidulo: 2, saltador: 2 }, cada: 3.5 }, { t: 50, aliens: { escupidor: 2, enjambre: 2, mini: 3 }, cada: 3 }, { t: 92, aliens: { regenerador: 2, nave: 1, saltador: 3 }, cada: 3 }, { t: 135, aliens: { escupidor: 3, enjambre: 3, blindado: 2, volador: 3 }, cada: 2 }] },
    { id: 17, mundo: 2, nombre: 'Emboscada', energia: 300, dinero: { primera: 800, repetir: 230 }, oleadas: [
      { t: 14, aliens: { saltador: 3, rapido: 2 }, cada: 3 }, { t: 48, aliens: { escupidor: 2, enjambre: 3 }, cada: 3 }, { t: 90, aliens: { nave: 1, regenerador: 3, volador: 3 }, cada: 2.5 }, { t: 135, aliens: { escupidor: 4, saltador: 4, blindado: 3, acidulo: 3 }, cada: 1.8 }] },
    { id: 18, mundo: 2, nombre: 'Coraza y ácido', energia: 310, dinero: { primera: 840, repetir: 240 }, oleadas: [
      { t: 16, aliens: { blindado: 2, acidulo: 2 }, cada: 4 }, { t: 52, aliens: { blindado: 3, escupidor: 2 }, cada: 3.5 }, { t: 95, aliens: { enjambre: 3, regenerador: 2, saltador: 3 }, cada: 2.5 }, { t: 140, aliens: { blindado: 4, escupidor: 3, nave: 1, volador: 3 }, cada: 1.8 }] },
    { id: 19, mundo: 2, nombre: 'Antesala', energia: 320, dinero: { primera: 880, repetir: 250 }, oleadas: [
      { t: 14, aliens: { saltador: 3, enjambre: 2 }, cada: 3 }, { t: 48, aliens: { escupidor: 3, regenerador: 2, volador: 3 }, cada: 2.8 }, { t: 95, aliens: { nave: 2, acidulo: 3, saltador: 3 }, cada: 2.4 }, { t: 140, aliens: { escupidor: 4, enjambre: 4, blindado: 3, regenerador: 3, volador: 3 }, cada: 1.6 }] },
    { id: 20, mundo: 2, nombre: 'El Comandante', energia: 350, jefe: true, dinero: { primera: 1200, repetir: 350 }, oleadas: [
      { t: 16, aliens: { saltador: 2, acidulo: 2 }, cada: 3.2 }, { t: 52, aliens: { escupidor: 2, enjambre: 2, nave: 1 }, cada: 3 }, { t: 98, aliens: { comandante: 1 }, cada: 1, fila: 2 }, { t: 114, aliens: { saltador: 3, regenerador: 2, volador: 3, blindado: 2 }, cada: 2.6 }] },
    { id: 21, mundo: 3, nombre: 'La grieta', energia: 330, dinero: { primera: 900, repetir: 260 }, oleadas: [
      { t: 14, aliens: { acidulo: 3, saltador: 2 }, cada: 3 }, { t: 48, aliens: { escupidor: 3, enjambre: 2 }, cada: 3 }, { t: 90, aliens: { regenerador: 3, volador: 3, rapido: 3 }, cada: 2.4 }, { t: 135, aliens: { escupidor: 3, enjambre: 3, nave: 1, saltador: 3 }, cada: 1.8 }] },
    { id: 22, mundo: 3, nombre: 'Oscuridad', energia: 340, dinero: { primera: 960, repetir: 270 }, oleadas: [
      { t: 14, aliens: { enjambre: 3, mini: 4 }, cada: 3 }, { t: 48, aliens: { regenerador: 3, escupidor: 2, volador: 3 }, cada: 2.8 }, { t: 92, aliens: { nave: 2, saltador: 3, acidulo: 3 }, cada: 2.4 }, { t: 138, aliens: { enjambre: 5, escupidor: 3, blindado: 3, volador: 4 }, cada: 1.6 }] },
    { id: 23, mundo: 3, nombre: 'Ráfaga', energia: 360, dinero: { primera: 1020, repetir: 280 }, oleadas: [
      { t: 16, aliens: { saltador: 3, rapido: 2 }, cada: 3 }, { t: 50, aliens: { escupidor: 3, volador: 3 }, cada: 2.6 }, { t: 94, aliens: { enjambre: 3, regenerador: 3, nave: 1 }, cada: 2.4 }, { t: 142, aliens: { saltador: 4, escupidor: 3, blindado: 3, acidulo: 3 }, cada: 1.8 }] },
    { id: 24, mundo: 3, nombre: 'Marea tóxica', energia: 350, dinero: { primera: 1080, repetir: 290 }, oleadas: [
      { t: 14, aliens: { acidulo: 4, regenerador: 2 }, cada: 3 }, { t: 50, aliens: { acidulo: 4, enjambre: 3, escupidor: 2 }, cada: 2.6 }, { t: 95, aliens: { nave: 2, regenerador: 3, volador: 3 }, cada: 2.2 }, { t: 145, aliens: { acidulo: 5, regenerador: 4, blindado: 3, saltador: 4 }, cada: 1.5 }] },
    { id: 25, mundo: 3, nombre: 'Cielo roto', energia: 370, dinero: { primera: 1140, repetir: 300 }, oleadas: [
      { t: 16, aliens: { volador: 3, saltador: 1 }, cada: 3 }, { t: 52, aliens: { volador: 4, escupidor: 2 }, cada: 2.6 }, { t: 98, aliens: { nave: 2, volador: 3, enjambre: 2 }, cada: 2.2 }, { t: 148, aliens: { volador: 5, escupidor: 3, saltador: 3, regenerador: 2 }, cada: 1.6 }] },
    { id: 26, mundo: 3, nombre: 'Columna de fuego', energia: 370, dinero: { primera: 1200, repetir: 310 }, oleadas: [
      { t: 14, aliens: { escupidor: 3, mini: 4 }, cada: 2.8 }, { t: 50, aliens: { escupidor: 4, blindado: 2, acidulo: 3 }, cada: 2.4 }, { t: 98, aliens: { nave: 2, regenerador: 3, saltador: 4 }, cada: 2 }, { t: 148, aliens: { escupidor: 5, enjambre: 4, blindado: 4, volador: 4 }, cada: 1.4 }] },
    { id: 27, mundo: 3, nombre: 'Todo el enjambre', energia: 390, dinero: { primera: 1260, repetir: 320 }, oleadas: [
      { t: 16, aliens: { enjambre: 3, saltador: 2 }, cada: 2.8 }, { t: 52, aliens: { enjambre: 4, escupidor: 2 }, cada: 2.4 }, { t: 98, aliens: { nave: 2, enjambre: 3, regenerador: 2 }, cada: 2 }, { t: 152, aliens: { enjambre: 5, saltador: 3, blindado: 3, volador: 3, acidulo: 3 }, cada: 1.5 }] },
    { id: 28, mundo: 3, nombre: 'Sin descanso', energia: 410, dinero: { primera: 1320, repetir: 330 }, oleadas: [
      { t: 18, aliens: { saltador: 2, rapido: 2, volador: 1 }, cada: 3 }, { t: 56, aliens: { escupidor: 2, enjambre: 2, regenerador: 2 }, cada: 2.5 }, { t: 102, aliens: { nave: 1, blindado: 2, acidulo: 3, volador: 3 }, cada: 2.2 }, { t: 156, aliens: { saltador: 3, escupidor: 3, enjambre: 3, regenerador: 2, volador: 3 }, cada: 1.6 }] },
    { id: 29, mundo: 3, nombre: 'Umbral', energia: 420, dinero: { primera: 1380, repetir: 340 }, oleadas: [
      { t: 18, aliens: { enjambre: 2, escupidor: 2, saltador: 1 }, cada: 3 }, { t: 58, aliens: { nave: 1, regenerador: 2, volador: 2 }, cada: 2.4 }, { t: 104, aliens: { blindado: 3, acidulo: 3, escupidor: 2, saltador: 2 }, cada: 2 }, { t: 158, aliens: { enjambre: 4, escupidor: 3, nave: 1, volador: 3, regenerador: 3, blindado: 2 }, cada: 1.6 }] },
    { id: 30, mundo: 3, nombre: 'El Leviatán', energia: 450, jefe: true, dinero: { primera: 2000, repetir: 500 }, oleadas: [
      { t: 18, aliens: { enjambre: 2, saltador: 2, acidulo: 2 }, cada: 3 }, { t: 58, aliens: { escupidor: 2, nave: 1, volador: 2 }, cada: 2.5 }, { t: 108, aliens: { leviatan: 1 }, cada: 1, fila: 2 }, { t: 124, aliens: { regenerador: 2, enjambre: 2, saltador: 2, escupidor: 2, volador: 2 }, cada: 2.2 }] },
  ];
  C.DINERO_DERROTA = 0.15;   // al perder te llevas este % del dinero de «repetir»
  C.PRIMERA_VICTORIA_REGALO = { 4: { monster: 'brasor' }, 10: { monster: 'riachilo' }, 15: { monster: 'tallor' }, 20: { monster: 'fornacan' }, 25: { monster: 'tezon' }, 30: { monster: 'mareon' } };

  // ---------- Sobres (dinero ganado jugando; nada de pagos reales) ----------
  // cartas: cuántas trae · probMonster: probabilidad de que una carta sea un Monster (si no, fragmentos) · fragmentos: [mín, máx]
  // pesos: probabilidad por rareza del Monster de la carta · garantiza: rareza mínima de 1 carta-Monster
  // Tienda en monedas aprobada para la 0.3 (Bronce 300, Plata 800, Oro 1.800, Legendario 4.500) y cartas por sobre del ejemplo de Camachin.
  // minRaros: cartas garantizadas de rareza rara o mejor; garantiza: un Monster de esa rareza como mínimo.
  C.SOBRES = {
    bronce:     { nombre: 'Bronce',     precio: 300,  cartas: 3,  probMonster: 0.10, fragmentos: [4, 8],   pesos: { comun: 80, raro: 18, epico: 2 },  contenido: '3 cartas' },
    plata:      { nombre: 'Plata',      precio: 800,  cartas: 5,  probMonster: 0.15, fragmentos: [5, 10],  pesos: { comun: 65, raro: 30, epico: 5 },  minRaros: 1, contenido: '5 cartas · 1 rara' },
    oro:        { nombre: 'Oro',        precio: 1800, cartas: 8,  probMonster: 0.20, fragmentos: [6, 12],  pesos: { comun: 45, raro: 40, epico: 15 }, minRaros: 2, contenido: '8 cartas · 2 raras' },
    legendario: { nombre: 'Legendario', precio: 4500, cartas: 10, probMonster: 0.30, fragmentos: [8, 16],  pesos: { comun: 25, raro: 45, epico: 30 }, minRaros: 3, garantiza: 'epico', contenido: '10 cartas · 1 legendaria' }
  };
  C.SOBRE_GRATIS = { sobre: 'bronce', cadaHoras: 12 };   // un sobre de Bronce gratis cada 12 h, con contador en la tienda

  // ---------- Pase de batalla por temporadas ----------
  // duracion: 'mensual' o 'trimestral' (también 'semanal' o un número de días). Al cambiar de temporada se reinicia el pase.
  C.PASE = {
    duracion: 'mensual',
    nombreTemporada: 'La Invasión',   // nombre de la temporada 1 en el arte de Camachin (pase v2)
    niveles: 20, xpPorNivel: 100,
    xpVictoria: 50, xpVictoriaPorNivel: 5, xpDerrota: 10,
    pagoActivo: false,      // el pase de pago (mensual) se ve pero NO se puede contratar: «Próximamente». Sin pagos reales ni SDK de pagos.
    precioPagoTexto: 'Próximamente',
    // recompensas: { dinero: n } · { fragmentos: n, monster?: id (si no, al azar entre los desbloqueados) } · { sobre: 'bronce' }
    gratis: [
      { dinero: 150 }, { fragmentos: 10 }, { dinero: 200 }, { fragmentos: 15 }, { sobre: 'bronce' },
      { dinero: 250 }, { fragmentos: 20 }, { dinero: 300 }, { fragmentos: 25 }, { sobre: 'plata' },
      { dinero: 350 }, { fragmentos: 30 }, { dinero: 400 }, { fragmentos: 35 }, { sobre: 'plata' },
      { dinero: 500 }, { fragmentos: 40 }, { dinero: 600 }, { fragmentos: 50 }, { sobre: 'oro' }],
    pago: [
      { dinero: 300 }, { fragmentos: 25 }, { sobre: 'plata' }, { dinero: 500 }, { sobre: 'oro' },
      { fragmentos: 40 }, { dinero: 700 }, { sobre: 'plata' }, { fragmentos: 60 }, { sobre: 'oro' },
      { dinero: 900 }, { fragmentos: 80 }, { sobre: 'oro' }, { dinero: 1200 }, { sobre: 'legendario' },
      { fragmentos: 100 }, { dinero: 1500 }, { sobre: 'oro' }, { fragmentos: 150 }, { sobre: 'legendario' }]
  };

  C.DINERO_INICIAL = 300;
  C.VERSION_PERFIL = 4;   // 4 = mundos 2–3, evoluciones, diario, logros, infinito y habilidades (0.4). Los anteriores se migran solos

  // Habilidades de los 8 Monster iniciales (los nuevos ya las llevan en su ficha)
  C.MONSTER.gotin.habilidad     = { id: 'chorro', nombre: 'Chorro', carga: 28, efecto: 'dano_carril', danio: 70, texto: 'Un chorro recorre el carril y daña a todos los aliens de él.' };
  C.MONSTER.rocalo.habilidad    = { id: 'armadura', nombre: 'Armadura rocosa', carga: 30, efecto: 'escudo', duracion: 6, factor: 0.35, texto: 'Durante 6 s los Monster de su zona reciben un 65 % menos de daño.' };
  C.MONSTER.ascuin.habilidad    = { id: 'llamarada', nombre: 'Llamarada', carga: 28, efecto: 'dano_carril', danio: 80, texto: 'Una llamarada recorre el carril.' };
  C.MONSTER.chispin.habilidad   = { id: 'recarga', nombre: 'Recarga', carga: 24, efecto: 'energia', energia: 80, texto: 'Suelta un subidón de 80 de energía.' };
  C.MONSTER.yemin.habilidad     = { id: 'semillazo', nombre: 'Semillazo', carga: 28, efecto: 'dano_carril', danio: 90, texto: 'Una semilla dura barre el carril.' };
  C.MONSTER.florambar.habilidad = { id: 'polen', nombre: 'Polen tóxico', carga: 32, efecto: 'dano_todos', danio: 55, texto: 'Esporas que dañan a todos los aliens.' };
  C.MONSTER.brasor.habilidad    = { id: 'furia', nombre: 'Furia del horno', carga: 30, efecto: 'dano_carril', danio: 100, texto: 'Un chorro de fuego recorre el carril.' };
  C.MONSTER.voltajo.habilidad   = { id: 'rayo', nombre: 'Rayo', carga: 30, efecto: 'dano_carril', danio: 95, texto: 'Un rayo recorre el carril (muy eficaz contra agua y planta).' };

  // Evoluciones con fragmentos (líneas del RPG). El anterior no se pierde: se desbloquea el siguiente (o da fragmentos si ya lo tenías).
  C.EVOLUCIONES = {
    gotin:    { a: 'riachilo', nivelMin: 5, fragmentos: 40 },
    riachilo: { a: 'mareon',   nivelMin: 8, fragmentos: 80 },
    yemin:    { a: 'tallor',   nivelMin: 5, fragmentos: 40 },
    tallor:   { a: 'roblon',   nivelMin: 8, fragmentos: 80 },
    ascuin:   { a: 'brasor',   nivelMin: 5, fragmentos: 40 },
    brasor:   { a: 'fornacan', nivelMin: 8, fragmentos: 80 },
    rocalo:   { a: 'penascol', nivelMin: 8, fragmentos: 80 },
    chispin:  { a: 'voltajo',  nivelMin: 5, fragmentos: 40 },
    voltajo:  { a: 'truencel', nivelMin: 8, fragmentos: 80 }
  };

  // Modo infinito: oleada n (1…) cada vez más densa. Se pierde cuando un alien llega a la base. Récord: oleadas y puntos.
  C.oleadaInfinita = n => {
    const t0 = 8 + Math.max(0, 6 - n);
    const cada = Math.max(1.1, 3.2 - n * 0.08);
    const tipos = ['mini', 'rapido', 'acidulo', 'saltador', 'blindado', 'volador', 'regenerador', 'enjambre', 'escupidor', 'nave'];
    const aliens = {};
    const cuantos = (base, extra) => Math.max(1, Math.round(base + extra * Math.max(0, n - 1)));
    aliens.mini = cuantos(3, 0.4);
    if (n >= 2) aliens.rapido = cuantos(1, 0.3);
    if (n >= 3) aliens.acidulo = cuantos(1, 0.25);
    if (n >= 4) aliens.saltador = cuantos(1, 0.25);
    if (n >= 5) aliens.volador = cuantos(1, 0.2);
    if (n >= 6) aliens.enjambre = cuantos(1, 0.2);
    if (n >= 7) aliens.regenerador = cuantos(1, 0.15);
    if (n >= 8) aliens.escupidor = cuantos(1, 0.15);
    if (n >= 9) aliens.blindado = cuantos(1, 0.15);
    if (n >= 10 && n % 5 !== 0) aliens.nave = cuantos(1, 0.1);
    if (n % 10 === 0) aliens[n >= 20 ? 'leviatan' : 'comandante'] = 1;
    else if (n % 5 === 0) aliens.nodriza = n >= 15 ? 1 : 0, aliens.comandante = n >= 15 ? 0 : 1;
    // limpiar ceros
    for (const k of Object.keys(aliens)) if (!aliens[k]) delete aliens[k];
    const dinero = 20 + n * 4;
    return { t: t0, aliens, cada, dinero };
  };
  C.nivelInfinito = () => ({ id: 'infinito', mundo: 0, nombre: 'Modo infinito', energia: 280, infinito: true, dinero: { primera: 0, repetir: 0 }, oleadas: [C.oleadaInfinita(1)] });
  C.puntosInfinito = (oleadas, matados, tiempo) => Math.max(0, (oleadas | 0) * 25 + (matados | 0) * 10 + Math.floor((tiempo | 0) / 5));

  // Retos diarios (kk-diario). evento: se avanza con el mismo nombre desde progreso.
  C.RETOS_DIARIOS = [
    { id: 'gana2', nombre: 'Gana 2 batallas', objetivo: 2, evento: 'victoria', premio: { dinero: 150 } },
    { id: 'mata30', nombre: 'Derrota a 30 aliens', objetivo: 30, evento: 'aliens', premio: { dinero: 120 } },
    { id: 'coloca15', nombre: 'Coloca 15 Monster', objetivo: 15, evento: 'coloca', premio: { fragmentos: 15 } },
    { id: 'abre1', nombre: 'Abre 1 sobre', objetivo: 1, evento: 'sobre', premio: { dinero: 100 } },
    { id: 'energia200', nombre: 'Recoge 200 de energía', objetivo: 200, evento: 'energia', premio: { dinero: 80 } },
    { id: 'habilidad3', nombre: 'Usa 3 habilidades', objetivo: 3, evento: 'habilidad', premio: { fragmentos: 10 } },
    { id: 'estrella3', nombre: 'Gana un nivel con 3 estrellas', objetivo: 1, evento: 'tres_estrellas', premio: { sobre: 'bronce' } }
  ];
  C.RETOS_CUANTAS = 3;

  // Misiones y logros (kk-logros). Las misiones pueden ser de progreso largo; los logros, un hito.
  C.LOGROS = [
    { id: 'primera_victoria', nombre: 'Primer contacto', meta: 1, evento: 'victoria', tipo: 'logro', premio: { dinero: 100 }, texto: 'Gana tu primera batalla.' },
    { id: 'victorias_10', nombre: 'Defensor', meta: 10, evento: 'victoria', tipo: 'mision', premio: { dinero: 300 }, texto: 'Gana 10 batallas.' },
    { id: 'victorias_50', nombre: 'Veterano', meta: 50, evento: 'victoria', tipo: 'mision', premio: { sobre: 'oro' }, texto: 'Gana 50 batallas.' },
    { id: 'mundo1', nombre: 'El Valle en paz', meta: 1, evento: 'mundo1', tipo: 'logro', premio: { dinero: 400, fragmentos: 20 }, texto: 'Supera el mundo 1.' },
    { id: 'mundo2', nombre: 'Las Dunas despejadas', meta: 1, evento: 'mundo2', tipo: 'logro', premio: { dinero: 700, fragmentos: 30 }, texto: 'Supera el mundo 2.' },
    { id: 'mundo3', nombre: 'La Fisura cerrada', meta: 1, evento: 'mundo3', tipo: 'logro', premio: { sobre: 'legendario' }, texto: 'Supera el mundo 3.' },
    { id: 'coleccion_12', nombre: 'Plantel amplio', meta: 12, evento: 'desbloqueados', tipo: 'mision', premio: { dinero: 400 }, texto: 'Desbloquea 12 Monster.' },
    { id: 'coleccion_todas', nombre: 'Colección completa', meta: 16, evento: 'desbloqueados', tipo: 'logro', premio: { sobre: 'legendario' }, texto: 'Desbloquea los 16 Monster.' },
    { id: 'evolucion_1', nombre: 'Primera evolución', meta: 1, evento: 'evolucion', tipo: 'logro', premio: { fragmentos: 20 }, texto: 'Evoluciona un Monster.' },
    { id: 'nivel10', nombre: 'Al máximo', meta: 1, evento: 'nivel10', tipo: 'logro', premio: { dinero: 500 }, texto: 'Sube un Monster al nivel 10.' },
    { id: 'infinito_10', nombre: 'Oleada 10', meta: 10, evento: 'infinito_oleadas', tipo: 'mision', premio: { dinero: 400 }, texto: 'Llega a la oleada 10 del modo infinito.' },
    { id: 'infinito_20', nombre: 'Oleada 20', meta: 20, evento: 'infinito_oleadas', tipo: 'logro', premio: { sobre: 'oro' }, texto: 'Llega a la oleada 20 del modo infinito.' },
    { id: 'tres_estrellas_5', nombre: 'Estrella mayor', meta: 5, evento: 'tres_estrellas', tipo: 'mision', premio: { fragmentos: 25 }, texto: 'Gana 5 niveles con 3 estrellas.' },
    { id: 'aliens_200', nombre: 'Cazador', meta: 200, evento: 'aliens', tipo: 'mision', premio: { dinero: 350 }, texto: 'Derrota a 200 aliens.' }
  ];


  // =====================================================================================================================
  // ---------- 0.5 (orden de Jose, 27/11/2026): mundos 4–5, aliens neutros, Monster nuevos, dificultad, habilidades globales,
  //            misiones por periodo, pase de 100 niveles. Ids fijados con Camachin en ARTE-PENDIENTE-0.5.md ----------
  // =====================================================================================================================
  C.VERSION_PERFIL = 5;   // 5 = misiones diarias/semanales/permanentes, pase de 100 niveles, dificultad, habilidades globales (0.5)

  // Aliens NEUTROS (sin tipo): el daño de los Monster les entra ×1. Algunos pegan más a una CLASE de Monster (rol): «contra».
  C.ROLES.control = 'Control';
  C.CONTRA_TEXTO = { muro: 'Rompemuros', distancia: 'Caza tiradores', cuerpo: 'Anti cuerpo a cuerpo', area: 'Anti área', apoyo: 'Caza apoyos', control: 'Anti control' };
  // 0.5: aliens neutros. Sin la ventaja ×2 de tipos, los de 0.4 bajan un poco de vida y daño para mantener la curva (ver tests/equilibrio.mjs)
  for (const a of Object.values(C.ALIENS)) { a.tipoAntiguo = a.tipo; a.tipo = 'neutro'; a.pv = Math.round(a.pv * (a.jefe ? 0.85 : 0.8)); if (a.dps) a.dps = Math.round(a.dps * 0.85 * 10) / 10; }
  Object.assign(C.ALIENS.blindado, { contra: { muro: 1.6 } });
  Object.assign(C.ALIENS.escupidor, { contra: { distancia: 1.4 } });
  Object.assign(C.ALIENS.acidulo, { contra: { cuerpo: 1.4 } });
  Object.assign(C.ALIENS.rapido, { contra: { apoyo: 1.5 } });
  Object.assign(C.ALIENS.comandante, { contra: { muro: 1.5 } });
  Object.assign(C.ALIENS.leviatan, { contra: { distancia: 1.3 } });
  Object.assign(C.ALIENS, {
    // Mundo 1 · El Valle: casco + cuerpo (primero se rompe el casco; cambia el dibujo a alien_casco_sin_casco)
    alien_casco:       { nombre: 'Casco duro',  tipo: 'neutro', pv: 260, casco: 300, vel: 0.26, dps: 18, variante: 'alien_casco_sin_casco', texto: 'Lleva casco: primero hay que romperlo y luego al alien.' },
    // Mundo 2 · Las Dunas: cada pocos segundos se pasa al carril vecino donde recibiría menos daño
    alien_saltacarril: { nombre: 'Saltacarril', tipo: 'neutro', pv: 240, vel: 0.36, dps: 16, cambiaCarril: { cada: 3.5 }, texto: 'Se cambia al carril vecino donde le disparan menos.' },
    // Mundo 3 · La Fisura: si se queda más de 5 s pegado a un Monster, explota
    alien_bomba:       { nombre: 'Bombón',      tipo: 'neutro', pv: 300, vel: 0.28, dps: 12, bomba: { tras: 5.5, aviso: 3, danio: 320, radio: 1 }, variante: 'alien_bomba_a_punto', contra: { muro: 1.3 }, texto: 'Tras 5 s mordiendo a un Monster explota y hace mucho daño alrededor.' },
    // Mundo 4 · Pradera
    grunon:            { nombre: 'Gruñón',      tipo: 'neutro', pv: 220, vel: 0.30, dps: 16, texto: 'Alien básico de la Pradera.' },
    escudero:          { nombre: 'Escudero',    tipo: 'neutro', pv: 520, escudo: 400, escudoRegen: { porSegundo: 30, tras: 4 }, vel: 0.20, dps: 26, variante: 'alien_escudero_sin_escudo', contra: { distancia: 1.5 }, texto: 'Grande, con escudo de energía que absorbe el daño y se recarga si deja de recibir golpes.' },
    // Mundo 5 · Cueva
    platillin:         { nombre: 'Platillín',   tipo: 'neutro', pv: 190, vel: 0.42, dps: 0, vuela: true, disparaVolando: { alcance: 2.2, dps: 12 }, contra: { apoyo: 1.4 }, texto: 'Vuela por encima de los muros y dispara de pasada. Solo le alcanzan los Monster a distancia y de área.' },
    medico_gris:       { nombre: 'Médico Gris', tipo: 'neutro', pv: 280, vel: 0.24, dps: 10, curaAliens: { cada: 2.5, cantidad: 45, radio: 1.3, filas: 1 }, texto: 'Cura a los aliens cercanos (su carril y los vecinos).' },
    // Jefes nuevos
    jefe_agujero:      { nombre: 'Jefe Agujero (jefe)', tipo: 'neutro', pv: 16000, vel: 0.055, dps: 80, armadura: 0.25, jefe: true, filasOcupa: 1, portales: { cada: 7 },
                         invoca: ['alien_bomba', 'enjambre', 'alien_saltacarril', 'escupidor'], cadaInvoca: 7, contra: { muro: 1.3 }, texto: 'Abre portales entre carriles y teletransporta aliens.' },
    jefe_pradera:      { nombre: 'Gran Segador (jefe)', tipo: 'neutro', pv: 20000, vel: 0.06, dps: 75, armadura: 0.25, jefe: true, filasOcupa: 1, siega: { cada: 9, danio: 220, alcance: 2.2 },
                         invoca: ['grunon', 'escudero', 'grunon', 'blindado'], cadaInvoca: 7, texto: 'Siega a los Monster que tiene delante en tres carriles.' },
    jefe_cueva:        { nombre: 'Topo Taladro (jefe)', tipo: 'neutro', pv: 15000, vel: 0.055, dps: 90, armadura: 0.3, jefe: true, filasOcupa: 1, excava: { cada: 13, duracion: 2.5, avance: 1.0 },
                         invoca: ['platillin', 'medico_gris', 'grunon'], cadaInvoca: 7, contra: { muro: 1.4 }, texto: 'Excava: se esconde bajo tierra (no recibe daño) y sale más adelante.' }
  });
  C.ARTE.dp.jefe = 256;
  // Archivo de arte de un alien: alien_<id>, sin repetir «alien_» (alien_casco → alien_casco_andar.png)
  C.archivoAlien = clase => (String(clase).startsWith('alien_') ? clase : 'alien_' + clase);

  // ---------- Monster nuevos (3 etapas; ids con _1/_2/_3). Cada uno con habilidad y mecánica propias ----------
  // baba: el disparo ralentiza · perfora: atraviesa N aliens · refleja: devuelve % del daño · dosCarriles: ocupa y bloquea su carril y el de abajo
  // aura: ralentiza aliens por delante · curaModo: 'uno' | 'zona' | 'carril' · espinas: daño por segundo a quien le muerde
  // noBloquea + pega: trampa que los aliens pisan (se quedan pegados) · mundoMin: no sale en sobres hasta llegar a ese mundo
  const H = (id, nombre, carga, efecto, extra, texto) => Object.assign({ id, nombre, carga, efecto, texto }, extra);
  Object.assign(C.MONSTER, {
    baboson_1: { nombre: 'Babosón', tipo: 'planta', rol: 'distancia', rareza: 'comun', mundoMin: 4, coste: 100, recarga: 7, pv: 320, danio: 22, cadencia: 1.3, alcance: 9, proyectil: 7, baba: { factor: 0.7, duracion: 1.5 },
      texto: 'Escupe babas que ralentizan un poco al alien que tocan.', habilidad: H('babazo', 'Babazo', 28, 'baba_carril', { danio: 60, factor: 0.5, duracion: 4, filas: 0 }, 'Baba en todo su carril: daña y ralentiza.') },
    baboson_2: { nombre: 'Babazo', tipo: 'planta', rol: 'distancia', rareza: 'raro', mundoMin: 4, coste: 125, recarga: 8, pv: 380, danio: 28, cadencia: 1.25, alcance: 9, proyectil: 8, perfora: 2, baba: { factor: 0.65, duracion: 2 },
      texto: 'Evolución de Babosón. Su baba atraviesa a 2 aliens.', habilidad: H('ola_baba', 'Ola de baba', 30, 'baba_carril', { danio: 90, factor: 0.45, duracion: 5, filas: 1 }, 'Baba en su carril y los vecinos.') },
    baboson_3: { nombre: 'Babosaurio', tipo: 'planta', rol: 'distancia', rareza: 'epico', mundoMin: 4, coste: 150, recarga: 9, pv: 450, danio: 34, cadencia: 1.2, alcance: 9, proyectil: 9, perfora: 3, baba: { factor: 0.6, duracion: 2.5 },
      texto: 'Evolución de Babazo. Baba que atraviesa a 3 aliens.', habilidad: H('diluvio_baba', 'Diluvio de baba', 34, 'baba_carril', { danio: 130, factor: 0.4, duracion: 6, filas: 4 }, 'Baba en los 5 carriles.') },
    roquete_1: { nombre: 'Roquete', tipo: 'tierra', rol: 'muro', rareza: 'comun', mundoMin: 4, coste: 75, recarga: 18, pv: 2400, danio: 8, cadencia: 1.6, alcance: 1.2,
      texto: 'Tanque de placas: aguanta muchísimo.', habilidad: H('placas', 'Placas', 28, 'escudo', { factor: 0.5, duracion: 5 }, 'Durante 5 s él y sus vecinos reciben la mitad de daño.') },
    roquete_2: { nombre: 'Roquetón', tipo: 'tierra', rol: 'muro', rareza: 'raro', mundoMin: 4, coste: 100, recarga: 20, pv: 3000, danio: 10, cadencia: 1.6, alcance: 1.2, refleja: 0.2,
      texto: 'Evolución de Roquete. Más placas: devuelve el 20 % del daño que recibe.', habilidad: H('placas_reforzadas', 'Placas reforzadas', 30, 'escudo', { factor: 0.35, duracion: 7 }, 'Durante 7 s él y sus vecinos reciben un 65 % menos de daño.') },
    roquete_3: { nombre: 'Roquetitán', tipo: 'tierra', rol: 'muro', rareza: 'epico', mundoMin: 4, coste: 150, recarga: 26, pv: 3600, danio: 14, cadencia: 1.5, alcance: 1.3, refleja: 0.3, dosCarriles: true,
      texto: 'Evolución de Roquetón. Picos y dos cabezas: bloquea DOS carriles (el suyo y el de abajo) y devuelve el 30 % del daño.', habilidad: H('muralla_picos', 'Muralla de picos', 32, 'picos', { danio: 140, factor: 0.4, duracion: 6 }, 'Pincha a todos los aliens que muerden a un Monster y protege a los vecinos.') },
    gelatino_1: { nombre: 'Gelatino', tipo: 'agua', rol: 'control', rareza: 'comun', mundoMin: 4, coste: 75, recarga: 10, pv: 500, aura: { alcance: 2, factor: 0.6, filas: 0 },
      texto: 'Tiembla: ralentiza a los aliens que tiene justo delante.', habilidad: H('temblor', 'Temblor', 26, 'parar_carril', { duracion: 2, filas: 0 }, 'Para en seco a los aliens de su carril 2 s.') },
    gelatino_2: { nombre: 'Gelatón', tipo: 'agua', rol: 'control', rareza: 'raro', mundoMin: 4, coste: 100, recarga: 11, pv: 650, aura: { alcance: 9, factor: 0.55, filas: 0 },
      texto: 'Evolución de Gelatino. Ralentiza a todo su carril.', habilidad: H('gran_temblor', 'Gran temblor', 28, 'parar_carril', { duracion: 3, filas: 1 }, 'Para 3 s a los aliens de su carril y los vecinos.') },
    gelatino_3: { nombre: 'Gelatitán', tipo: 'agua', rol: 'control', rareza: 'epico', mundoMin: 4, coste: 150, recarga: 13, pv: 800, aura: { alcance: 9, factor: 0.5, filas: 1 },
      texto: 'Evolución de Gelatón. Ralentiza su carril y los vecinos.', habilidad: H('terremoto_gelatina', 'Terremoto de gelatina', 32, 'parar_carril', { duracion: 3, filas: 4 }, 'Para 3 s a todos los aliens del campo.') },
    musgo_sanador_1: { nombre: 'Musgo Sanador', tipo: 'planta', rol: 'apoyo', rareza: 'comun', mundoMin: 5, coste: 75, recarga: 10, pv: 350, cura: 30, cadencia: 2.5, radio: 1, curaModo: 'uno',
      texto: 'Cura al Monster más herido de su alrededor.', habilidad: H('esporas', 'Esporas curativas', 26, 'cura_zona', { cura: 0.3, radio: 1 }, 'Cura un 30 % a los Monster de su alrededor.') },
    musgo_sanador_2: { nombre: 'Musguerón', tipo: 'planta', rol: 'apoyo', rareza: 'raro', mundoMin: 5, coste: 100, recarga: 11, pv: 420, cura: 28, cadencia: 2.2, radio: 1, curaModo: 'zona',
      texto: 'Evolución de Musgo Sanador. Cura a todos los de su alrededor.', habilidad: H('savia', 'Savia', 28, 'cura_carril', { cura: 0.4 }, 'Cura un 40 % a todo su carril.') },
    musgo_sanador_3: { nombre: 'Musgo Ancestral', tipo: 'planta', rol: 'apoyo', rareza: 'epico', mundoMin: 5, coste: 150, recarga: 12, pv: 500, cura: 30, cadencia: 2, radio: 1, curaModo: 'carril',
      texto: 'Evolución de Musguerón. Cura a todo su carril.', habilidad: H('bosque_ancestral', 'Bosque ancestral', 32, 'cura_todos', { cura: 0.5 }, 'Cura un 50 % a todos los Monster del campo.') },
    cactus_pinchon_1: { nombre: 'Cactus Pinchón', tipo: 'tierra', rol: 'muro', rareza: 'comun', mundoMin: 5, coste: 75, recarga: 14, pv: 1200, danio: 6, cadencia: 1.6, alcance: 1.2, espinas: 18,
      texto: 'Daña a los aliens que le muerden.', habilidad: H('puas', 'Púas', 26, 'dano_mordedores', { danio: 120 }, 'Pincha fuerte a todos los aliens que muerden a un Monster.') },
    cactus_pinchon_2: { nombre: 'Pinchazo', tipo: 'tierra', rol: 'muro', rareza: 'raro', mundoMin: 5, coste: 100, recarga: 16, pv: 1500, danio: 8, cadencia: 1.6, alcance: 1.2, espinas: 32,
      texto: 'Evolución de Cactus Pinchón. Más espinas.', habilidad: H('erizo', 'Erizo', 28, 'dano_carril', { danio: 130, filas: 0 }, 'Lanza púas por todo su carril.') },
    cactus_pinchon_3: { nombre: 'Cactotrón', tipo: 'tierra', rol: 'muro', rareza: 'epico', mundoMin: 5, coste: 150, recarga: 18, pv: 1900, danio: 10, cadencia: 1.5, alcance: 1.3, espinas: 45,
      texto: 'Evolución de Pinchazo. Coraza de espinas enorme.', habilidad: H('tormenta_puas', 'Tormenta de púas', 32, 'dano_carril', { danio: 170, filas: 1 }, 'Púas por su carril y los dos vecinos.') },
    chicle_gigante_1: { nombre: 'Chicle Gigante', tipo: 'electrico', rol: 'control', rareza: 'comun', mundoMin: 5, coste: 50, recarga: 12, pv: 600, noBloquea: true, pega: { duracion: 2.5, n: 1, cada: 5 },
      texto: 'Trampa: los aliens le pasan por encima y se quedan pegados al suelo.', habilidad: H('chicle', 'Chicle pegajoso', 26, 'lento_carril', { factor: 0.3, duracion: 5, filas: 0 }, 'Su carril se vuelve pegajoso: aliens muy lentos 5 s.') },
    chicle_gigante_2: { nombre: 'Chiclón', tipo: 'electrico', rol: 'control', rareza: 'raro', mundoMin: 5, coste: 75, recarga: 12, pv: 750, noBloquea: true, pega: { duracion: 3, n: 2, cada: 4 },
      texto: 'Evolución de Chicle Gigante. Pega a 2 aliens a la vez.', habilidad: H('chiclazo', 'Chiclazo', 28, 'lento_carril', { factor: 0.3, duracion: 6, filas: 1 }, 'Su carril y los vecinos, pegajosos 6 s.') },
    chicle_gigante_3: { nombre: 'Chiclosaurio', tipo: 'electrico', rol: 'control', rareza: 'epico', mundoMin: 5, coste: 100, recarga: 14, pv: 900, noBloquea: true, pega: { duracion: 3.5, n: 3, cada: 3.5, charco: { factor: 0.6, duracion: 5 } },
      texto: 'Evolución de Chiclón. Pega a 3 y deja un charco que frena el carril.', habilidad: H('pegote', 'Pegote gigante', 32, 'parar_carril', { duracion: 3, filas: 4 }, 'Pega en el sitio a todos los aliens 3 s.') }
  });
  Object.assign(C.EVOLUCIONES, {
    baboson_1: { a: 'baboson_2', nivelMin: 5, fragmentos: 40 }, baboson_2: { a: 'baboson_3', nivelMin: 8, fragmentos: 80 },
    roquete_1: { a: 'roquete_2', nivelMin: 5, fragmentos: 40 }, roquete_2: { a: 'roquete_3', nivelMin: 8, fragmentos: 80 },
    gelatino_1: { a: 'gelatino_2', nivelMin: 5, fragmentos: 40 }, gelatino_2: { a: 'gelatino_3', nivelMin: 8, fragmentos: 80 },
    musgo_sanador_1: { a: 'musgo_sanador_2', nivelMin: 5, fragmentos: 40 }, musgo_sanador_2: { a: 'musgo_sanador_3', nivelMin: 8, fragmentos: 80 },
    cactus_pinchon_1: { a: 'cactus_pinchon_2', nivelMin: 5, fragmentos: 40 }, cactus_pinchon_2: { a: 'cactus_pinchon_3', nivelMin: 8, fragmentos: 80 },
    chicle_gigante_1: { a: 'chicle_gigante_2', nivelMin: 5, fragmentos: 40 }, chicle_gigante_2: { a: 'chicle_gigante_3', nivelMin: 8, fragmentos: 80 }
  });
  // Los de la 0.4 que son evoluciones no salen en sobres hasta su mundo (habilidades potentes al final)
  for (const [id, m] of Object.entries({ riachilo: 2, tallor: 2, brasor: 1, voltajo: 1, tezon: 2, mareon: 3, roblon: 3, fornacan: 3, penascol: 3, truencel: 3 })) C.MONSTER[id].mundoMin = m;
  C.ATACAN_VOLADORES = ['distancia', 'area'];

  // ---------- Mundos (5 jugables + 5 «próximamente») ----------
  C.MUNDOS = [
    { id: 1, nombre: 'Mundo 1 · El Valle', corto: 'El Valle', clave: 'valle', fondo: 'fondo_mundo1' },
    { id: 2, nombre: 'Mundo 2 · Las Dunas', corto: 'Las Dunas', clave: 'dunas', fondo: 'fondo_mundo2' },
    { id: 3, nombre: 'Mundo 3 · La Fisura', corto: 'La Fisura', clave: 'fisura', fondo: 'fondo_mundo3' },
    { id: 4, nombre: 'Mundo 4 · La Pradera', corto: 'La Pradera', clave: 'pradera', fondo: 'fondo_mundo_pradera' },
    { id: 5, nombre: 'Mundo 5 · La Cueva', corto: 'La Cueva', clave: 'cueva', fondo: 'fondo_mundo_cueva' }
  ];
  C.MUNDOS_PROXIMAMENTE = [
    { clave: 'pantano', nombre: 'Pantano' }, { clave: 'volcan', nombre: 'Volcán' }, { clave: 'ciudad_abandonada', nombre: 'Ciudad abandonada' },
    { clave: 'luna', nombre: 'Luna' }, { clave: 'nave_nodriza', nombre: 'Nave nodriza' }
  ];

  // ---------- Niveles: aliens nuevos en los mundos 1–3, Leviatán a mitad de La Fisura (25), Jefe Agujero al final (30) ----------
  // Eventos especiales: { fila: 'unica', aviso } = mini oleada con todos los aliens por el MISMO carril (avisada en pantalla).
  const nv = id => C.NIVELES.find(n => n.id === id);
  const finT = n => n.oleadas[n.oleadas.length - 1].t;
  const masOleada = (id, o) => { const n = nv(id); n.oleadas.push(Object.assign({ t: finT(n) + (o.dt || 40) }, o)); delete n.oleadas[n.oleadas.length - 1].dt; n.largo = n.oleadas.length > 4; };
  // El Valle: Casco duro desde el 7 (al final del mundo)
  nv(7).oleadas[3].aliens.alien_casco = 1; nv(8).oleadas[2].aliens.alien_casco = 1; nv(8).oleadas[3].aliens.alien_casco = 2;
  nv(9).oleadas[3].aliens.alien_casco = 2; nv(10).oleadas[3].aliens.alien_casco = 2;
  masOleada(6, { dt: 35, aliens: { mini: 5 }, cada: 1.2, fila: 'unica', aviso: '¡Todos por el mismo carril!' });
  masOleada(9, { dt: 45, aliens: { alien_casco: 2, rapido: 3, mini: 4 }, cada: 1.8 });
  // Las Dunas: Saltacarril desde el 16
  nv(16).oleadas[3].aliens.alien_saltacarril = 2; nv(17).oleadas[1].aliens.alien_saltacarril = 2; nv(18).oleadas[3].aliens.alien_saltacarril = 3;
  nv(19).oleadas[2].aliens.alien_saltacarril = 2; nv(20).oleadas[3].aliens.alien_saltacarril = 2;
  masOleada(13, { dt: 40, aliens: { saltador: 5, rapido: 3 }, cada: 1.1, fila: 'unica', aviso: '¡Estampida por un carril!' });
  masOleada(19, { dt: 45, aliens: { alien_saltacarril: 3, escupidor: 3, enjambre: 3 }, cada: 1.8 });
  // La Fisura: Leviatán a mitad del mapa (25); Bombón desde el 26; Jefe Agujero en el 30
  { const n = nv(25); n.nombre = 'El Leviatán'; n.jefe = true; n.dinero = { primera: 1600, repetir: 420 }; n.oleadas[2] = { t: n.oleadas[2].t, aliens: { leviatan: 1 }, cada: 1, fila: 2 }; }
  nv(26).oleadas[3].aliens.alien_bomba = 2; nv(27).oleadas[2].aliens.alien_bomba = 2; nv(28).oleadas[3].aliens.alien_bomba = 3; nv(29).oleadas[3].aliens.alien_bomba = 3;
  { const n = nv(30); n.nombre = 'El Jefe Agujero'; n.oleadas[2] = { t: n.oleadas[2].t, aliens: { jefe_agujero: 1 }, cada: 1, fila: 2 }; n.oleadas[3].aliens.alien_bomba = 2; }
  masOleada(24, { dt: 40, aliens: { enjambre: 3, acidulo: 2 }, cada: 1.8, fila: 'unica', aviso: '¡Un carril entero de aliens!' });
  masOleada(28, { dt: 45, aliens: { alien_bomba: 2, escupidor: 3, regenerador: 3, volador: 3 }, cada: 1.6 });

  // Mundos 4 y 5 (31–50). o(t, aliens, cada, extra)
  const o = (t, aliens, cada, extra) => Object.assign({ t, aliens, cada }, extra || {});
  const unica = (t, aliens, aviso) => o(t, aliens, 1.1, { fila: 'unica', aviso: aviso || '¡Todos por el mismo carril!' });
  C.NIVELES.push(
    { id: 31, mundo: 4, nombre: 'Prado tranquilo', energia: 400, dinero: { primera: 1400, repetir: 360 }, oleadas: [o(18, { grunon: 3 }, 4), o(50, { grunon: 4, mini: 3 }, 3), o(90, { grunon: 5, rapido: 3 }, 2.5), o(130, { grunon: 6, blindado: 2, volador: 3 }, 2)] },
    { id: 32, mundo: 4, nombre: 'Gruñidos', energia: 400, dinero: { primera: 1440, repetir: 370 }, oleadas: [o(16, { grunon: 4 }, 3), o(48, { grunon: 4, acidulo: 3 }, 2.8), o(90, { grunon: 5, saltador: 3, volador: 2 }, 2.4), o(132, { grunon: 7, alien_casco: 2, rapido: 3 }, 1.8)] },
    { id: 33, mundo: 4, nombre: 'Hierba alta', energia: 410, dinero: { primera: 1480, repetir: 380 }, oleadas: [o(16, { grunon: 3, rapido: 2 }, 3), o(50, { grunon: 4, regenerador: 2 }, 2.8), unica(85, { grunon: 6 }), o(110, { grunon: 5, alien_casco: 2, enjambre: 2 }, 2.2), o(150, { grunon: 7, blindado: 3, volador: 3 }, 1.8)], largo: true },
    { id: 34, mundo: 4, nombre: 'Escudos', energia: 420, dinero: { primera: 1520, repetir: 390 }, oleadas: [o(16, { grunon: 3, escudero: 1 }, 4), o(52, { escudero: 2, grunon: 3 }, 3.5), o(95, { escudero: 2, acidulo: 3, volador: 2 }, 2.8), o(138, { escudero: 3, grunon: 5, saltador: 3 }, 2)] },
    { id: 35, mundo: 4, nombre: 'Muralla de energía', energia: 430, dinero: { primera: 1560, repetir: 400 }, oleadas: [o(16, { grunon: 4, escudero: 1 }, 3), o(52, { escudero: 3, escupidor: 2 }, 3), o(95, { escudero: 2, alien_casco: 3, nave: 1 }, 2.5), o(140, { escudero: 3, grunon: 6, volador: 3, blindado: 2 }, 1.8)] },
    { id: 36, mundo: 4, nombre: 'La siega', energia: 440, dinero: { primera: 1600, repetir: 410 }, oleadas: [o(16, { grunon: 4, rapido: 2 }, 3), unica(48, { rapido: 6 }, '¡Estampida por un carril!'), o(75, { escudero: 2, regenerador: 2, saltador: 2 }, 2.6), o(118, { escudero: 3, enjambre: 3, alien_saltacarril: 2 }, 2.2), o(160, { escudero: 3, grunon: 7, nave: 1, volador: 3 }, 1.6)], largo: true },
    { id: 37, mundo: 4, nombre: 'Viento en contra', energia: 450, dinero: { primera: 1640, repetir: 420 }, oleadas: [o(16, { volador: 3, grunon: 3 }, 3), o(52, { escudero: 2, volador: 3, escupidor: 2 }, 2.6), o(98, { escudero: 3, alien_bomba: 2, grunon: 4 }, 2.2), o(145, { escudero: 3, volador: 4, alien_casco: 3, grunon: 5 }, 1.6)] },
    { id: 38, mundo: 4, nombre: 'Cosecha roja', energia: 460, dinero: { primera: 1680, repetir: 430 }, oleadas: [o(16, { grunon: 5, acidulo: 2 }, 2.6), o(52, { escudero: 3, regenerador: 3 }, 2.6), o(98, { escudero: 3, enjambre: 4, nave: 1 }, 2.2), unica(135, { grunon: 4, escudero: 2 }), o(165, { escudero: 4, grunon: 7, blindado: 3, alien_saltacarril: 2 }, 1.5)], largo: true },
    { id: 39, mundo: 4, nombre: 'Antes del Segador', energia: 470, dinero: { primera: 1720, repetir: 440 }, oleadas: [o(16, { grunon: 5, escudero: 1 }, 2.6), o(52, { escudero: 3, escupidor: 3, volador: 2 }, 2.4), o(100, { escudero: 3, alien_bomba: 2, alien_casco: 3 }, 2), o(148, { escudero: 4, grunon: 8, nave: 2, volador: 3 }, 1.5)] },
    { id: 40, mundo: 4, nombre: 'El Gran Segador', energia: 500, jefe: true, dinero: { primera: 2400, repetir: 560 }, oleadas: [o(18, { grunon: 4, escudero: 1 }, 3), o(55, { escudero: 2, grunon: 4, volador: 2 }, 2.6), o(105, { jefe_pradera: 1 }, 1, { fila: 2 }), o(122, { escudero: 3, grunon: 5, alien_casco: 2 }, 2.4)] },
    { id: 41, mundo: 5, nombre: 'Boca de la cueva', energia: 450, dinero: { primera: 1800, repetir: 450 }, oleadas: [o(18, { grunon: 3, platillin: 1 }, 3.5), o(52, { platillin: 2, grunon: 4 }, 3), o(95, { platillin: 3, escudero: 1, mini: 4 }, 2.5), o(138, { platillin: 4, grunon: 6, blindado: 2 }, 1.8)] },
    { id: 42, mundo: 5, nombre: 'Estalactitas', energia: 460, dinero: { primera: 1840, repetir: 460 }, oleadas: [o(16, { platillin: 2, rapido: 3 }, 3), o(50, { platillin: 3, escudero: 2 }, 2.8), o(95, { platillin: 3, acidulo: 3, alien_casco: 2 }, 2.4), o(140, { platillin: 4, escudero: 3, grunon: 5 }, 1.8)] },
    { id: 43, mundo: 5, nombre: 'Ecos', energia: 470, dinero: { primera: 1880, repetir: 470 }, oleadas: [o(16, { grunon: 4, platillin: 2 }, 3), unica(50, { platillin: 5 }, '¡Bandada por un carril!'), o(80, { escudero: 2, saltador: 3, platillin: 2 }, 2.6), o(122, { escudero: 3, enjambre: 3, alien_saltacarril: 2 }, 2.2), o(165, { platillin: 4, grunon: 6, escudero: 2, volador: 3 }, 1.6)], largo: true },
    { id: 44, mundo: 5, nombre: 'Médicos', energia: 480, dinero: { primera: 1920, repetir: 480 }, oleadas: [o(16, { grunon: 3, medico_gris: 1 }, 3.5), o(52, { medico_gris: 2, escudero: 2 }, 3), o(98, { medico_gris: 2, regenerador: 3, platillin: 3 }, 2.6), o(142, { medico_gris: 3, escudero: 3, grunon: 5, blindado: 2 }, 1.8)] },
    { id: 45, mundo: 5, nombre: 'Hospital alienígena', energia: 490, dinero: { primera: 1960, repetir: 490 }, oleadas: [o(16, { medico_gris: 2, grunon: 3 }, 3), o(52, { medico_gris: 2, alien_casco: 3, platillin: 2 }, 2.6), o(100, { medico_gris: 3, escudero: 3, alien_bomba: 2 }, 2.4), o(148, { medico_gris: 3, escudero: 4, platillin: 4, grunon: 5 }, 1.6)] },
    { id: 46, mundo: 5, nombre: 'Túneles', energia: 500, dinero: { primera: 2000, repetir: 500 }, oleadas: [o(16, { grunon: 5, platillin: 2 }, 2.6), o(52, { escudero: 3, medico_gris: 2, alien_saltacarril: 2 }, 2.4), unica(98, { escudero: 2, grunon: 4, medico_gris: 1 }), o(128, { platillin: 4, alien_bomba: 3, enjambre: 3 }, 2), o(170, { escudero: 4, medico_gris: 3, grunon: 7, nave: 1 }, 1.5)], largo: true },
    { id: 47, mundo: 5, nombre: 'Oscuridad total', energia: 510, dinero: { primera: 2040, repetir: 510 }, oleadas: [o(16, { platillin: 3, medico_gris: 1, grunon: 3 }, 2.6), o(52, { escudero: 3, escupidor: 3, volador: 3 }, 2.4), o(100, { medico_gris: 3, alien_casco: 3, platillin: 3 }, 2), o(150, { escudero: 4, alien_bomba: 3, grunon: 7, platillin: 4 }, 1.4)] },
    { id: 48, mundo: 5, nombre: 'Lago subterráneo', energia: 520, dinero: { primera: 2080, repetir: 520 }, oleadas: [o(16, { grunon: 5, regenerador: 2 }, 2.6), o(52, { medico_gris: 3, regenerador: 3, platillin: 3 }, 2.4), unica(98, { alien_saltacarril: 3, rapido: 4 }, '¡Estampida por un carril!'), o(128, { escudero: 4, enjambre: 4, nave: 1 }, 2), o(175, { escudero: 4, medico_gris: 3, platillin: 5, grunon: 6, blindado: 3 }, 1.4)], largo: true },
    { id: 49, mundo: 5, nombre: 'Ruido de taladro', energia: 530, dinero: { primera: 2120, repetir: 530 }, oleadas: [o(16, { grunon: 5, platillin: 3 }, 2.4), o(52, { escudero: 3, medico_gris: 3, alien_bomba: 2 }, 2.2), o(100, { escudero: 4, alien_casco: 3, platillin: 4 }, 2), o(152, { escudero: 5, medico_gris: 3, grunon: 8, platillin: 4, nave: 1 }, 1.3)] },
    { id: 50, mundo: 5, nombre: 'El Topo Taladro', energia: 560, jefe: true, dinero: { primera: 3000, repetir: 650 }, oleadas: [o(18, { grunon: 4, platillin: 2 }, 3), o(55, { escudero: 2, medico_gris: 2, platillin: 3 }, 2.6), o(108, { jefe_cueva: 1 }, 1, { fila: 2 }), o(125, { escudero: 3, medico_gris: 2, grunon: 5, platillin: 3 }, 2.2)] }
  );
  // Dificultad creciente: los aliens de la Pradera y la Cueva salen algo más fuertes nivel a nivel (N.fuerza multiplica su vida)
  C.NIVELES.forEach(n => { if (n.id > 30 && n.id < 40) { n.fuerza = +(1.4 + 0.04 * (n.id - 31)).toFixed(2); n.oleadas.forEach(o => { for (const k in o.aliens) if (!(C.ALIENS[k] || {}).jefe) o.aliens[k] = Math.ceil(o.aliens[k] * 1.6); o.cada = o.cada ? +(o.cada * 0.8).toFixed(2) : o.cada; }); } else if (n.id > 40 && n.id < 50) n.fuerza = +(1.1 + 0.02 * (n.id - 41)).toFixed(2); });
  C.PRIMERA_VICTORIA_REGALO = Object.assign(C.PRIMERA_VICTORIA_REGALO, { 31: { monster: 'baboson_1' }, 33: { monster: 'roquete_1' }, 36: { monster: 'gelatino_1' },
    41: { monster: 'musgo_sanador_1' }, 43: { monster: 'cactus_pinchon_1' }, 46: { monster: 'chicle_gigante_1' } });
  C.NIVEL_LEVIATAN = 25;

  // ---------- Dificultad (se elige antes de cada batalla) ----------
  // Difícil: aliens ~50 % más duros en conjunto (vida ×1,25 · daño ×1,2 → 1,5) y un 25 % más de oro. Estrellas y récords por dificultad.
  C.DIFICULTAD = {
    normal:  { nombre: 'Normal',  vida: 1,    danio: 1,   oro: 1 },
    dificil: { nombre: 'Difícil', vida: 1.25, danio: 1.2, oro: 1.25 }
  };

  // ---------- Habilidades globales (barra inferior en batalla, con enfriamiento; se eligen antes de la partida, máx. 3) ----------
  // desbloqueo: { nivel } = al superar ese nivel (jefe del mundo) · tienda: precio en monedas por unidad (consumible, 1 por partida)
  C.GLOBALES_MAX = 3;
  C.HABILIDADES_GLOBALES = {
    lluvia_semillas:  { nombre: 'Lluvia de semillas', mundo: 1, desbloqueo: { nivel: 10 }, enfriamiento: 40, primera: 10, efecto: 'cura_todos', cura: 0.2, texto: 'Cura un 20 % a todos tus Monster.' },
    tormenta_arena:   { nombre: 'Tormenta de arena',  mundo: 2, desbloqueo: { nivel: 20 }, enfriamiento: 45, primera: 12, efecto: 'lento_peor', factor: 0.35, duracion: 6, texto: 'Ralentiza mucho el carril con más aliens durante 6 s.' },
    grieta:           { nombre: 'Grieta',             mundo: 3, desbloqueo: { nivel: 30 }, enfriamiento: 60, primera: 15, efecto: 'dano_peor', danio: 260, texto: 'Abre una grieta que daña a todos los aliens del carril con más aliens.' },
    cosecha:          { nombre: 'Cosecha',            mundo: 4, desbloqueo: { nivel: 40 }, enfriamiento: 50, primera: 8, efecto: 'energia', energia: 150, texto: 'Recoges 150 de energía extra al momento.' },
    marea_babas:      { nombre: 'Marea de babas',     mundo: 5, desbloqueo: { nivel: 50 }, enfriamiento: 70, primera: 15, usos: 2, efecto: 'lento_tres', factor: 0.4, duracion: 8, texto: 'Ralentiza 3 carriles (los más cargados) 8 s. Máx. 2 por partida.' },
    reanimar:         { nombre: 'Reanimar',           tienda: { precio: 600 }, usos: 1, enfriamiento: 0, efecto: 'reanimar', texto: 'Revive al último Monster caído con toda su vida. 1 por partida (se gasta al usarla).' },
    doble_recompensa: { nombre: 'Doble recompensa',   tienda: { precio: 900 }, pasiva: true, efecto: 'doble', texto: 'Pasiva: dobla las monedas de la batalla. Se gasta al empezar.' }
  };

  // ---------- Modo infinito: aliens nuevos y pago por oleadas superadas («Terminar y cobrar» y derrota pagan igual) ----------
  { const base = C.oleadaInfinita;
    C.oleadaInfinita = n => { const x = base(n), k = (b, e) => Math.max(1, Math.round(b + e * Math.max(0, n - 1)));
      if (n >= 6) x.aliens.grunon = k(1, 0.25); if (n >= 8) x.aliens.alien_casco = k(1, 0.12); if (n >= 11) x.aliens.alien_saltacarril = k(1, 0.1);
      if (n >= 12) x.aliens.escudero = k(1, 0.1); if (n >= 13) x.aliens.platillin = k(1, 0.1); if (n >= 14) x.aliens.medico_gris = k(1, 0.08); if (n >= 16) x.aliens.alien_bomba = k(1, 0.08);
      if (n % 10 === 0 && n >= 30) { delete x.aliens.leviatan; x.aliens[['jefe_agujero', 'jefe_pradera', 'jefe_cueva'][(n / 10) % 3]] = 1; }
      return x; }; }
  C.pagoInfinito = superadas => { const n = Math.max(0, superadas | 0); return Math.min(4000, n * 30 + Math.floor(n / 5) * 60); };   // 30 por oleada + 60 cada 5

  // ---------- Misiones: diarias (00:00), semanales (lunes 00:00) y permanentes (globales, una vez) ----------
  // premio: { dinero, fragmentos, sobre, xp (pase), objeto: 'reanimar' | 'doble_recompensa' }
  C.MISIONES_DIARIAS_CUANTAS = 4;
  C.MISIONES_DIARIAS = [
    { id: 'd_gana2', nombre: 'Gana 2 batallas', evento: 'victoria', objetivo: 2, premio: { dinero: 150, xp: 40 } },
    { id: 'd_gana4', nombre: 'Gana 4 batallas', evento: 'victoria', objetivo: 4, premio: { dinero: 280, xp: 70 } },
    { id: 'd_mata40', nombre: 'Derrota a 40 aliens', evento: 'aliens', objetivo: 40, premio: { dinero: 120, xp: 30 } },
    { id: 'd_mata100', nombre: 'Derrota a 100 aliens', evento: 'aliens', objetivo: 100, premio: { fragmentos: 20, xp: 50 } },
    { id: 'd_coloca20', nombre: 'Coloca 20 Monster', evento: 'coloca', objetivo: 20, premio: { fragmentos: 15, xp: 30 } },
    { id: 'd_abre1', nombre: 'Abre 1 sobre', evento: 'sobre', objetivo: 1, premio: { dinero: 100, xp: 30 } },
    { id: 'd_energia300', nombre: 'Recoge 300 de energía', evento: 'energia', objetivo: 300, premio: { dinero: 90, xp: 30 } },
    { id: 'd_hab3', nombre: 'Usa 3 habilidades de Monster', evento: 'habilidad', objetivo: 3, premio: { fragmentos: 10, xp: 30 } },
    { id: 'd_global2', nombre: 'Usa 2 habilidades globales', evento: 'global', objetivo: 2, premio: { dinero: 120, xp: 30 } },
    { id: 'd_estrella3', nombre: 'Gana un nivel con 3 estrellas', evento: 'tres_estrellas', objetivo: 1, premio: { sobre: 'bronce', xp: 40 } },
    { id: 'd_dificil1', nombre: 'Gana una batalla en Difícil', evento: 'victoria_dificil', objetivo: 1, premio: { dinero: 200, xp: 60 } },
    { id: 'd_infinito5', nombre: 'Llega a la oleada 5 del infinito', evento: 'infinito_oleada', objetivo: 5, acumula: 'max', premio: { dinero: 150, xp: 40 } },
    { id: 'd_cascos3', nombre: 'Rompe 3 cascos', evento: 'casco', objetivo: 3, premio: { fragmentos: 12, xp: 30 } },
    { id: 'd_mejora1', nombre: 'Mejora un Monster', evento: 'mejora', objetivo: 1, premio: { dinero: 120, xp: 30 } }
  ];
  C.MISIONES_SEMANALES_CUANTAS = 5;
  C.MISIONES_SEMANALES = [
    { id: 's_gana15', nombre: 'Gana 15 batallas', evento: 'victoria', objetivo: 15, premio: { sobre: 'plata', xp: 200 } },
    { id: 's_mata600', nombre: 'Derrota a 600 aliens', evento: 'aliens', objetivo: 600, premio: { dinero: 800, xp: 150 } },
    { id: 's_dificil5', nombre: 'Gana 5 batallas en Difícil', evento: 'victoria_dificil', objetivo: 5, premio: { sobre: 'oro', xp: 250 } },
    { id: 's_estrellas8', nombre: 'Gana 8 niveles con 3 estrellas', evento: 'tres_estrellas', objetivo: 8, premio: { fragmentos: 80, xp: 180 } },
    { id: 's_sobres5', nombre: 'Abre 5 sobres', evento: 'sobre', objetivo: 5, premio: { dinero: 600, xp: 120 } },
    { id: 's_infinito15', nombre: 'Llega a la oleada 15 del infinito', evento: 'infinito_oleada', objetivo: 15, acumula: 'max', premio: { sobre: 'plata', xp: 180 } },
    { id: 's_global15', nombre: 'Usa 15 habilidades globales', evento: 'global', objetivo: 15, premio: { objeto: 'reanimar', xp: 120 } },
    { id: 's_hab25', nombre: 'Usa 25 habilidades de Monster', evento: 'habilidad', objetivo: 25, premio: { fragmentos: 60, xp: 120 } },
    { id: 's_jefes2', nombre: 'Derrota a 2 jefes', evento: 'jefe', objetivo: 2, premio: { dinero: 700, xp: 150 } },
    { id: 's_mejoras5', nombre: 'Mejora 5 veces a tus Monster', evento: 'mejora', objetivo: 5, premio: { objeto: 'doble_recompensa', xp: 120 } },
    { id: 's_escudos10', nombre: 'Rompe 10 escudos de energía', evento: 'escudo', objetivo: 10, premio: { fragmentos: 50, xp: 120 } },
    { id: 's_coloca150', nombre: 'Coloca 150 Monster', evento: 'coloca', objetivo: 150, premio: { dinero: 500, xp: 120 } }
  ];
  // Permanentes (globales, se consiguen una vez). Se conservan los ids de los logros de la 0.4 (y lo ya reclamado).
  C.LOGROS = C.LOGROS.concat([
    { id: 'mundo4', nombre: 'La Pradera segada', meta: 1, evento: 'mundo4', tipo: 'logro', premio: { sobre: 'oro', xp: 300 }, texto: 'Supera el mundo 4.' },
    { id: 'mundo5', nombre: 'La Cueva iluminada', meta: 1, evento: 'mundo5', tipo: 'logro', premio: { sobre: 'legendario', xp: 400 }, texto: 'Supera el mundo 5.' },
    { id: 'jefe3_10', nombre: 'Nodriza perfecta', meta: 1, evento: 'jefe3_10', tipo: 'logro', premio: { dinero: 500 }, texto: 'Derrota a la Nodriza (nivel 10) con 3 estrellas.' },
    { id: 'jefe3_20', nombre: 'Comandante perfecto', meta: 1, evento: 'jefe3_20', tipo: 'logro', premio: { dinero: 700 }, texto: 'Derrota al Comandante (nivel 20) con 3 estrellas.' },
    { id: 'jefe3_25', nombre: 'Leviatán perfecto', meta: 1, evento: 'jefe3_25', tipo: 'logro', premio: { sobre: 'plata' }, texto: 'Derrota al Leviatán (nivel 25) con 3 estrellas.' },
    { id: 'jefe3_30', nombre: 'Agujero cerrado', meta: 1, evento: 'jefe3_30', tipo: 'logro', premio: { sobre: 'oro' }, texto: 'Derrota al Jefe Agujero (nivel 30) con 3 estrellas.' },
    { id: 'jefe3_40', nombre: 'Segador segado', meta: 1, evento: 'jefe3_40', tipo: 'logro', premio: { sobre: 'oro' }, texto: 'Derrota al Gran Segador (nivel 40) con 3 estrellas.' },
    { id: 'jefe3_50', nombre: 'Taladro roto', meta: 1, evento: 'jefe3_50', tipo: 'logro', premio: { sobre: 'legendario' }, texto: 'Derrota al Topo Taladro (nivel 50) con 3 estrellas.' },
    { id: 'jefe_dificil', nombre: 'Sin miedo', meta: 1, evento: 'jefe_dificil', tipo: 'logro', premio: { sobre: 'oro', xp: 200 }, texto: 'Derrota a un jefe en Difícil.' },
    { id: 'dificil_10', nombre: 'Curtido', meta: 10, evento: 'victoria_dificil', tipo: 'mision', premio: { dinero: 1000 }, texto: 'Gana 10 batallas en Difícil.' },
    { id: 'dificil_50', nombre: 'Leyenda', meta: 50, evento: 'victoria_dificil', tipo: 'mision', premio: { sobre: 'legendario' }, texto: 'Gana 50 batallas en Difícil.' },
    { id: 'victorias_100', nombre: 'Héroe del planeta', meta: 100, evento: 'victoria', tipo: 'mision', premio: { sobre: 'legendario' }, texto: 'Gana 100 batallas.' },
    { id: 'aliens_1000', nombre: 'Exterminador', meta: 1000, evento: 'aliens', tipo: 'mision', premio: { dinero: 1000 }, texto: 'Derrota a 1.000 aliens.' },
    { id: 'aliens_5000', nombre: 'Pesadilla alien', meta: 5000, evento: 'aliens', tipo: 'mision', premio: { sobre: 'oro' }, texto: 'Derrota a 5.000 aliens.' },
    { id: 'coleccion_24', nombre: 'Plantel enorme', meta: 24, evento: 'desbloqueados', tipo: 'mision', premio: { sobre: 'oro' }, texto: 'Desbloquea 24 Monster.' },
    { id: 'evolucion_5', nombre: 'Evolucionista', meta: 5, evento: 'evolucion', tipo: 'mision', premio: { fragmentos: 80 }, texto: 'Evoluciona 5 veces.' },
    { id: 'evolucion_final', nombre: 'Forma final', meta: 1, evento: 'evolucion_final', tipo: 'logro', premio: { sobre: 'oro' }, texto: 'Consigue la 3.ª etapa de un Monster.' },
    { id: 'infinito_30', nombre: 'Oleada 30', meta: 30, evento: 'infinito_oleadas', tipo: 'logro', premio: { sobre: 'legendario' }, texto: 'Llega a la oleada 30 del modo infinito.' },
    { id: 'tres_estrellas_25', nombre: 'Constelación', meta: 25, evento: 'tres_estrellas', tipo: 'mision', premio: { sobre: 'oro' }, texto: 'Gana 25 niveles con 3 estrellas.' },
    { id: 'globales_50', nombre: 'Estratega', meta: 50, evento: 'global', tipo: 'mision', premio: { objeto: 'reanimar' }, texto: 'Usa 50 habilidades globales.' },
    { id: 'pase_25', nombre: 'Pase al 25', meta: 25, evento: 'pase_nivel', tipo: 'logro', premio: { dinero: 600 }, texto: 'Llega al nivel 25 del pase en una temporada.' },
    { id: 'pase_100', nombre: 'Pase completo', meta: 100, evento: 'pase_nivel', tipo: 'logro', premio: { sobre: 'legendario' }, texto: 'Llega al nivel 100 del pase.' },
    { id: 'cascos_50', nombre: 'Rompecascos', meta: 50, evento: 'casco', tipo: 'mision', premio: { fragmentos: 60 }, texto: 'Rompe 50 cascos.' },
    { id: 'escudos_50', nombre: 'Sin escudo', meta: 50, evento: 'escudo', tipo: 'mision', premio: { fragmentos: 60 }, texto: 'Rompe 50 escudos de energía.' }
  ]);
  for (const l of C.LOGROS) if (l.id === 'coleccion_todas') { l.meta = Object.keys(C.MONSTER).length; l.texto = 'Desbloquea los ' + l.meta + ' Monster.'; }
  for (const l of C.LOGROS) if (l.id === 'infinito_10' || l.id === 'infinito_20' || l.id === 'infinito_30' || l.id === 'pase_25' || l.id === 'pase_100' || l.id === 'coleccion_12' || l.id === 'coleccion_24' || l.id === 'coleccion_todas') l.acumula = 'max';

  // ---------- Pase de batalla: 100 niveles, temporada mensual (se reinicia el día 1, hora local) ----------
  C.PASE.niveles = 100; C.PASE.xpBase = 80; C.PASE.xpIncremento = 1; C.PASE.xpPorNivel = 80;
  C.PASE.reglasGratis = { base: [{ dinero: 150 }, { fragmentos: 12 }, { dinero: 200 }, { fragmentos: 18 }],
    hitos: { 5: { sobre: 'bronce' }, 10: { sobre: 'plata' }, 15: { objeto: 'reanimar' }, 25: { sobre: 'oro' }, 30: { objeto: 'doble_recompensa' }, 50: { sobre: 'legendario' }, 75: { sobre: 'oro' }, 100: { sobre: 'legendario' } } };
  C.PASE.reglasPago = { base: [{ dinero: 300 }, { fragmentos: 25 }, { dinero: 400 }, { fragmentos: 35 }],
    hitos: { 5: { sobre: 'plata' }, 10: { sobre: 'oro' }, 20: { objeto: 'reanimar' }, 25: { sobre: 'legendario' }, 50: { sobre: 'legendario' }, 100: { sobre: 'legendario' } } };

  // =====================================================================================================================
  // ---------- 0.5.1 (orden de Jose, 29/11/2026): equilibrio nuevo, objetos Muro de emergencia y Refuerzos, códigos, Núcleos alien,
  //            tienda de Núcleos, pase premium por código. Perfil v6 (migra v5 sin perder nada) ----------
  // =====================================================================================================================
  C.VERSION_PERFIL = 6;   // 6 = núcleos, tienda de núcleos, códigos canjeados, pase premium (0.5.1)

  // ---------- Equilibrio 0.5.1 (en lugar del +18 % de vida a todos): cada tipo de alien con su punto fuerte ----------
  // vida +12 % general (jefes +6 %) · daño +20 % en rápidos y cuerpo a cuerpo (jefes +8 %) · escudo/casco/armadura +15 % en tanques y blindados
  C.EQUILIBRIO = {
    vida: 1.12, vidaJefe: 1.06, danio: 1.2, danioJefe: 1.08, escudo: 1.15,
    rapidos: ['rapido', 'saltador', 'alien_saltacarril', 'platillin'],
    cuerpo: ['mini', 'acidulo', 'grunon', 'alien_casco', 'enjambre', 'alien_bomba', 'regenerador'],
    tanques: ['blindado', 'escudero', 'alien_casco', 'nave']
  };
  { const E = C.EQUILIBRIO;
    for (const [id, a] of Object.entries(C.ALIENS)) {
      a.pv = Math.round(a.pv * (a.jefe ? E.vidaJefe : E.vida));
      if (a.jefe) { if (a.dps) a.dps = Math.round(a.dps * E.danioJefe * 10) / 10; if (a.armadura) a.armadura = Math.round((a.armadura + 0.02) * 100) / 100; }
      else if (E.rapidos.includes(id) || E.cuerpo.includes(id)) { if (a.dps) a.dps = Math.round(a.dps * E.danio * 10) / 10; if (a.disparaVolando) a.disparaVolando.dps = Math.round(a.disparaVolando.dps * E.danio * 10) / 10; }
      if (E.tanques.includes(id)) {
        if (a.escudo) a.escudo = Math.round(a.escudo * E.escudo);
        if (a.casco) a.casco = Math.round(a.casco * E.escudo);
        if (a.armadura) a.armadura = Math.round(a.armadura * E.escudo * 100) / 100;
        else a.armadura = 0.1;   // la Nave pasa a llevar una coraza ligera (10 %)
      }
    }
  }
  // Difícil: aliens un 30 % más duros y un 28 % más dañinos que en Normal (jefes, menos: +15 % / +12 %) y una oleada extra al final
  // (copia de la última al 60 %, sin jefes). Sigue dando un 25 % más de oro.
  C.DIFICULTAD = {
    normal:  { nombre: 'Normal',  vida: 1,    danio: 1,    oro: 1 },
    dificil: { nombre: 'Difícil', vida: 1.4,  danio: 1.35, vidaJefe: 1.2, danioJefe: 1.15, oro: 1.25, energiaInicial: 0.8, densidad: 0.85, oleadaExtra: { dt: 30, factor: 0.8 } }
  };
  // 0.8.1 · ajuste global sobre la 0.7 (sustituye el de la 0.8). Se aplica encima de C.DIFICULTAD
  // a todos los aliens (jefes, torre e infinito incluidos): vida (también escudos y cascos), daño,
  // cantidad de aliens por oleada (sin jefes extra) y, en Difícil, la energía inicial.
  // En Normal los factores son los acordados (vida ×1,7, ataque ×1,4, +10 % de aliens).
  // En Difícil C.DIFICULTAD ya lleva vida 1,4, daño 1,35 y energía 0,8: los factores de aquí,
  // multiplicados, dan lo acordado (vida ×2,8, ataque ×1,8, +35 % de aliens, energía al 75 %).
  // La separación ×0,85 de la 0.8 se mantiene. No hay modo Fácil. Los jefes del evento
  // conservan su +40 % en el PV base; el ajuste se les aplica igual que al resto, sin un segundo +40 %.
  C.AJUSTE_DIFICULTAD = {
    normal:  { vida: 1.70, danio: 1.40, separacion: 0.85, cantidad: 1.10 },
    dificil: { vida: 2.80 / 1.40, danio: 1.80 / 1.35, separacion: 0.85, cantidad: 1.35, energiaInicial: 0.75 / 0.80 }
  };
  // Tras morir el último alien de una oleada, la siguiente sale como máximo a los 2,5 s.
  C.ESPERA_SIGUIENTE_OLEADA = 2.5;

  // ---------- Objetos de tienda nuevos (1 uso por partida cada uno; ocupan un hueco de habilidad global) ----------
  Object.assign(C.HABILIDADES_GLOBALES, {
    muro_emergencia: { nombre: 'Muro de emergencia', tienda: { precio: 500 }, usos: 1, enfriamiento: 0, efecto: 'muro', pv: 3000, duracion: 25, arte: 'penascol',
                       texto: 'Levanta un muro de roca de 3.000 de vida delante del carril con más aliens. Dura 25 s. 1 por partida.' },
    refuerzos:       { nombre: 'Refuerzos', tienda: { precio: 700 }, usos: 1, enfriamiento: 0, efecto: 'refuerzos', energia: 150,
                       texto: 'Todas tus cartas se recargan al momento y recibes 150 de energía. 1 por partida.' }
  });

  // ---------- Códigos (botón «Código» del menú). Cada código se canjea una sola vez por partida guardada ----------
  // Lista de la hoja de Google «Códigos Monster vs Aliens» (Drive de Jose). premio: igual que las recompensas (+ premium: pase premium)
  C.CODIGOS = {
    freepass:    { premio: { premium: true }, texto: 'Pase de batalla premium desbloqueado' },
    givememoney: { premio: { dinero: 1000 }, texto: '1.000 de oro' },
    greenmoney:  { premio: { nucleos: 50 }, texto: '50 núcleos alien', repetible: true }   // 0.7: se puede canjear todas las veces que se quiera
  };

  // ---------- Núcleos alien (recurso nuevo, barra superior) ----------
  // Se ganan en el modo infinito (por oleadas superadas), en las misiones semanales, en los sobres y en el pase.
  C.NUCLEOS = {
    nombre: 'Núcleos alien',
    sobres: { bronce: 1, plata: 3, oro: 6, legendario: 15 },
    infinito: superadas => { const n = Math.max(0, superadas | 0); return Math.min(40, Math.floor(n / 2) + Math.floor(n / 10) * 5); },   // 1 cada 2 oleadas + 5 cada 10 (máx. 40)
    // Tienda de núcleos: fragmentos de 3 Monster que cambian cada día (00:00, hora local)
    tienda: { monsterPorDia: 3, precio: { comun: 1, raro: 2, epico: 4 }, maxPorDia: 20 }
  };
  { const extra = { s_gana15: 15, s_mata600: 10, s_dificil5: 20, s_estrellas8: 12 };
    for (const m of C.MISIONES_SEMANALES) m.premio.nucleos = extra[m.id] || 10; }
  // Pase: núcleos en los niveles múltiplos de 3 que no son hito (gratis 4, premium 8)
  C.PASE.reglasGratis.hitos[3] = { nucleos: 4 };
  C.PASE.reglasPago.hitos[3] = { nucleos: 8 };

  // 0.5.1 · la habilidad especial mejora con el nivel del Monster: +6 % de daño/energía y +3 % de curación por nivel (recarga y duración no cambian)
  C.MEJORA_POR_NIVEL.habilidad = 0.06; C.MEJORA_POR_NIVEL.habilidadCura = 0.03;
  C.habilidadEnNivel = function (id, nivel) {
    const h = (C.MONSTER[id] || {}).habilidad; if (!h) return null;
    const n = Math.max(1, nivel || 1), k = 1 + C.MEJORA_POR_NIVEL.habilidad * (n - 1), kc = 1 + C.MEJORA_POR_NIVEL.habilidadCura * (n - 1), r = Object.assign({}, h);
    if (h.danio) r.danio = Math.round(h.danio * k);
    if (h.energia) r.energia = Math.round(h.energia * k);
    if (h.cura) r.cura = Math.min(0.9, Math.round(h.cura * kc * 100) / 100);
    return r;
  };
  // =====================================================================================================================
  // ---------- 0.6 (orden de Jose, 03/12/2026): Mundo 6 · El Pantano (niveles 51–60) y CLIMAS desde el Mundo 5 ----------
  // =====================================================================================================================
  // CLIMAS: cada clima es una lista de efectos genéricos que entiende logica/batalla.js, así que para añadir uno nuevo
  // (viento, calor, nevada, arena, luna roja…) basta con escribir su entrada aquí combinando estos efectos (y su dibujo en escena.js):
  //   velAliens: ×velocidad de los aliens · danioTipo: { tipo: ×daño de los Monster de ese tipo } · vision: columna hasta donde ven
  //   los Monster a distancia y de área (más allá, la niebla los tapa) · generaCada: ×tiempo entre energías de los generadores ·
  //   rayos: { primera, cada, aviso, danioAlien, danioMonster, inmunes: [tipos], cargaInmune } · visual: { lluvia, oscuro, niebla, relampagos }
  // Cada nivel con clima lleva «clima: 'id'». El modo infinito no tiene clima. La habilidad global «Claro de sol» lo quita unos segundos.
  C.CLIMAS = {
    lluvia: {
      nombre: 'Lluvia', icono: 'clima_lluvia', color: '#5AA8E6',
      resumen: 'Barro: los aliens van más lentos. El agua pega más y el fuego menos.',
      efectos: { velAliens: 0.9, danioTipo: { agua: 1.25, fuego: 0.75 } },
      visual: { lluvia: 1, oscuro: 0.14 }
    },
    niebla: {
      nombre: 'Niebla', icono: 'clima_niebla', color: '#C9D3DC',
      resumen: 'La niebla tapa la parte derecha del campo: los Monster a distancia y de área solo disparan a los aliens de dentro que están atacando a un Monster.',
      efectos: { vision: 6.5 },
      visual: { niebla: 1, oscuro: 0.06 }
    },
    tormenta: {
      nombre: 'Tormenta', icono: 'clima_tormenta', color: '#F2C230',
      resumen: 'Llueve y caen rayos (se avisan antes). Los eléctricos pegan más, generan más energía y no les afectan los rayos.',
      efectos: { velAliens: 0.92, danioTipo: { electrico: 1.3, fuego: 0.8 }, generaCada: 0.8,
                 rayos: { primera: 14, cada: 10, aviso: 1.6, danioAlien: 150, danioMonster: 90, inmunes: ['electrico'], cargaInmune: 30, alAlien: 0.5 } },
      visual: { lluvia: 1.6, oscuro: 0.26, relampagos: true }
    }
  };
  // Explicación de cada clima para la Ayuda y el aviso al empezar (frases cortas, en el mismo orden que los efectos)
  C.textosClima = function (id) {
    const k = C.CLIMAS[id]; if (!k) return [];
    const e = k.efectos || {}, pc = x => Math.round(Math.abs(1 - x) * 100) + ' %', l = [];
    const ADJ = { agua: 'de agua', fuego: 'de fuego', planta: 'de planta', tierra: 'de tierra', electrico: 'eléctricos' };
    if (e.velAliens && e.velAliens !== 1) l.push('Los aliens van un ' + pc(e.velAliens) + (e.velAliens < 1 ? ' más lentos.' : ' más rápidos.'));
    for (const [t, f] of Object.entries(e.danioTipo || {})) l.push('Monster ' + (ADJ[t] || t) + ': ' + (f > 1 ? '+' : '−') + pc(f) + ' de daño.');
    if (e.vision && k.textoVision) l.push(k.textoVision); else if (e.vision) l.push('La niebla tapa la derecha del campo (las últimas ' + String(+(C.COLUMNAS - e.vision).toFixed(1)).replace('.', ',') + ' columnas): los Monster a distancia y de área no ven a los aliens que hay dentro, salvo a los que están atacando a un Monster (los muros y el cuerpo a cuerpo pegan igual).');
    if (e.generaCada && e.generaCada !== 1) l.push('Los Monster que generan energía lo hacen un ' + Math.round((1 / e.generaCada - 1) * 100) + ' % más rápido.');
    if (e.rayos && k.textoRayos) l.push(k.textoRayos(e.rayos)); else if (e.rayos) l.push('Cae un rayo cada ' + e.rayos.cada + ' s (se marca la casilla ' + String(e.rayos.aviso).replace('.', ',') + ' s antes): ' + e.rayos.danioAlien + ' de daño a los aliens y ' + e.rayos.danioMonster + ' a tus Monster. Los Monster ' + e.rayos.inmunes.map(t => ADJ[t] || t).join(' y ') + ' no reciben daño y cargan su habilidad.');
    return l;
  };
  C.climaDe = N => (N && !N.infinito && N.clima && C.CLIMAS[N.clima]) ? N.clima : null;

  // ---------- Aliens nuevos del Pantano (arte provisional: el de otro alien con otro color; ver ARTE-PENDIENTE-0.6.md) ----------
  // 0.7: ya con el arte de Camachin. Si un alien nuevo no tiene arte todavía: arte (alien cuyo dibujo se usa), tinte (color en batalla), filtro (CSS de las fichas) y alfa
  Object.assign(C.ALIENS, {
    lodoso:  { nombre: 'Lodoso', tipo: 'neutro', pv: 360, vel: 0.24, dps: 19, armadura: 0.15, regenClima: { climas: ['lluvia', 'tormenta'], porSegundo: 14 }, contra: { cuerpo: 1.3 },
               texto: 'Alien de barro con coraza ligera. Con lluvia o tormenta se va curando solo.' },
    brumoso: { nombre: 'Brumoso', tipo: 'neutro', pv: 240, vel: 0.36, dps: 15, esquiva: 0.25, esquivaClima: { niebla: 0.45 }, contra: { distancia: 1.3 }, alfa: 0.75,
               texto: 'Medio transparente: esquiva el 25 % de los disparos (el 45 % con niebla). Los de área y el cuerpo a cuerpo no fallan.' },
    jefe_pantano: { nombre: 'Hidra del Pantano (jefe)', tipo: 'neutro', pv: 21000, vel: 0.055, dps: 88, armadura: 0.28, jefe: true, filasOcupa: 1,
               invoca: ['lodoso', 'brumoso', 'grunon', 'escudero'], cadaInvoca: 7, curaAliens: { cada: 4, cantidad: 110, radio: 2, filas: 1 }, regenClima: { climas: ['lluvia', 'tormenta'], porSegundo: 25 },
               contra: { muro: 1.3 }, texto: 'Cura a los aliens de alrededor, llama a más aliens del pantano y con lluvia se regenera.' }
  });
  C.archivoAlien = clase => { const d = C.ALIENS[clase], c = String((d && d.arte) || clase); return c.startsWith('alien_') ? c : 'alien_' + c; };

  // ---------- Mundo 6 · El Pantano (51–60) ----------
  C.MUNDOS.push({ id: 6, nombre: 'Mundo 6 · El Pantano', corto: 'El Pantano', clave: 'pantano', fondo: 'fondo_mundo_pantano' });
  C.MUNDOS_PROXIMAMENTE = C.MUNDOS_PROXIMAMENTE.filter(m => m.clave !== 'pantano');
  C.NIVELES.push(
    { id: 51, mundo: 6, nombre: 'Orilla turbia', clima: 'lluvia', energia: 560, dinero: { primera: 3100, repetir: 660 }, oleadas: [o(18, { grunon: 4, lodoso: 1 }, 3.2), o(52, { lodoso: 2, platillin: 2, grunon: 3 }, 2.8), o(96, { lodoso: 3, escudero: 2, medico_gris: 1 }, 2.4), o(140, { lodoso: 4, grunon: 6, platillin: 3, blindado: 2 }, 1.7)] },
    { id: 52, mundo: 6, nombre: 'Juncos', energia: 565, dinero: { primera: 3150, repetir: 670 }, oleadas: [o(16, { brumoso: 2, grunon: 3 }, 3), o(50, { brumoso: 3, lodoso: 2 }, 2.8), o(95, { brumoso: 3, escudero: 2, alien_casco: 2 }, 2.4), o(140, { brumoso: 4, lodoso: 3, grunon: 5, platillin: 3 }, 1.6)] },
    { id: 53, mundo: 6, nombre: 'Bruma espesa', clima: 'niebla', energia: 575, dinero: { primera: 3200, repetir: 680 }, oleadas: [o(16, { grunon: 4, brumoso: 2 }, 3), o(52, { brumoso: 3, escudero: 2, medico_gris: 1 }, 2.6), unica(96, { brumoso: 4, rapido: 3 }, '¡Algo se acerca entre la niebla!'), o(126, { lodoso: 3, alien_casco: 3, platillin: 3 }, 2.2), o(170, { brumoso: 4, escudero: 3, grunon: 6, lodoso: 2 }, 1.5)], largo: true },
    { id: 54, mundo: 6, nombre: 'Charcas', clima: 'lluvia', energia: 580, dinero: { primera: 3250, repetir: 690 }, oleadas: [o(16, { lodoso: 3, grunon: 3 }, 3), o(52, { lodoso: 3, medico_gris: 2, platillin: 2 }, 2.6), o(98, { lodoso: 4, escudero: 3, alien_bomba: 2 }, 2.2), o(145, { lodoso: 5, brumoso: 3, grunon: 5, blindado: 2 }, 1.5)] },
    { id: 55, mundo: 6, nombre: 'Truenos lejanos', clima: 'tormenta', energia: 590, dinero: { primera: 3300, repetir: 700 }, oleadas: [o(16, { grunon: 4, platillin: 2 }, 3), o(52, { escudero: 3, lodoso: 2, brumoso: 2 }, 2.6), o(98, { medico_gris: 2, alien_casco: 3, platillin: 3 }, 2.2), o(145, { escudero: 4, lodoso: 3, grunon: 6, alien_saltacarril: 2 }, 1.5)] },
    { id: 56, mundo: 6, nombre: 'La ciénaga', clima: 'niebla', energia: 595, dinero: { primera: 3350, repetir: 710 }, oleadas: [o(16, { brumoso: 3, grunon: 3 }, 2.8), o(52, { escudero: 3, medico_gris: 2, lodoso: 2 }, 2.5), unica(98, { lodoso: 3, escudero: 2 }, '¡Todos por el mismo carril!'), o(128, { brumoso: 4, alien_bomba: 2, platillin: 3 }, 2.1), o(172, { escudero: 4, brumoso: 4, grunon: 6, medico_gris: 2 }, 1.4)], largo: true },
    { id: 57, mundo: 6, nombre: 'Aguacero', clima: 'tormenta', energia: 605, dinero: { primera: 3400, repetir: 720 }, oleadas: [o(16, { lodoso: 3, platillin: 2 }, 2.8), o(52, { lodoso: 3, escudero: 3, brumoso: 2 }, 2.4), o(100, { medico_gris: 3, alien_casco: 3, alien_bomba: 2 }, 2.1), o(148, { lodoso: 5, escudero: 4, platillin: 4, grunon: 5 }, 1.4)] },
    { id: 58, mundo: 6, nombre: 'Sauces llorones', clima: 'lluvia', energia: 610, dinero: { primera: 3450, repetir: 730 }, oleadas: [o(16, { grunon: 5, brumoso: 2 }, 2.6), o(52, { lodoso: 4, medico_gris: 2, platillin: 3 }, 2.4), unica(98, { alien_saltacarril: 3, rapido: 4 }, '¡Estampida por un carril!'), o(128, { escudero: 4, lodoso: 3, enjambre: 3 }, 2), o(176, { lodoso: 5, escudero: 4, brumoso: 4, grunon: 6, medico_gris: 2 }, 1.35)], largo: true },
    { id: 59, mundo: 6, nombre: 'El ojo de la tormenta', clima: 'tormenta', energia: 620, dinero: { primera: 3500, repetir: 740 }, oleadas: [o(16, { grunon: 5, lodoso: 2 }, 2.4), o(52, { escudero: 3, brumoso: 3, medico_gris: 2 }, 2.2), o(100, { escudero: 4, alien_casco: 3, platillin: 4, alien_bomba: 2 }, 2), o(152, { escudero: 5, lodoso: 4, brumoso: 3, grunon: 7, nave: 1 }, 1.3)] },
    { id: 60, mundo: 6, nombre: 'La Hidra del Pantano', clima: 'lluvia', jefe: true, energia: 640, dinero: { primera: 4000, repetir: 800 }, oleadas: [o(18, { grunon: 4, lodoso: 2 }, 3), o(55, { escudero: 2, brumoso: 3, platillin: 2 }, 2.6), o(110, { jefe_pantano: 1 }, 1, { fila: 2 }), o(126, { escudero: 3, lodoso: 3, grunon: 5, medico_gris: 2 }, 2.2)] }
  );
  // Misma curva que La Cueva (fuerza 1,10 → 1,26) pero contando con que tus Monster llegan un nivel más altos: 1,70 → 2,15 (jefe incluido)
  C.NIVELES.forEach(n => { if (n.id > 50 && n.id <= 60) n.fuerza = +(1.7 + 0.05 * (n.id - 51)).toFixed(2); });
  // Climas en La Cueva (desde el Mundo 5, más suaves y espaciados) · El Pantano lleva clima en casi todos sus niveles
  for (const [id, k] of [[43, 'niebla'], [45, 'lluvia'], [47, 'niebla'], [48, 'lluvia'], [49, 'tormenta']]) nv(id).clima = k;

  // ---------- Habilidad global del jefe del Pantano: despeja el clima unos segundos ----------
  C.HABILIDADES_GLOBALES.claro_sol = { nombre: 'Claro de sol', mundo: 6, desbloqueo: { nivel: 60 }, enfriamiento: 60, primera: 10, efecto: 'despejar', duracion: 15,
    texto: 'Quita el clima del nivel durante 15 s (lluvia, niebla y tormenta). Sin clima no hace nada.' };
  // ---------- Logros 0.6 ----------
  C.LOGROS = C.LOGROS.concat([
    { id: 'mundo6', nombre: 'El Pantano drenado', meta: 1, evento: 'mundo6', tipo: 'logro', premio: { sobre: 'legendario', xp: 500 }, texto: 'Supera el mundo 6.' },
    { id: 'jefe3_60', nombre: 'Hidra sin cabezas', meta: 1, evento: 'jefe3_60', tipo: 'logro', premio: { sobre: 'legendario' }, texto: 'Derrota a la Hidra del Pantano (nivel 60) con 3 estrellas.' },
    { id: 'clima_10', nombre: 'Pasado por agua', meta: 10, evento: 'victoria_clima', tipo: 'mision', premio: { dinero: 1500, nucleos: 10 }, texto: 'Gana 10 batallas con clima (lluvia, niebla o tormenta).' }
  ]);


  // ======================= 0.7 · MUNDO 6: 3 MONSTER Y 3 ALIENS NUEVOS · MUNDO 7 «LAS CALDERAS» (61–70) =======================
  // Arte PROVISIONAL hasta que Camachin lo entregue (arte-camachin/mundo6/monster, mundo6/aliens, mundo7/...): Monster = arte de otro recoloreado
  // (scripts/arte-importar-0.7.py); aliens = arte de otro alien con tinte (arte/tinte/filtro, se quitan solos cuando llega el de Camachin: MVA_ARTE07.aliensCamachin).
  // Líneas de 3 etapas (como las de la 0.5: ids _1/_2/_3, evolucionan con nivel y fragmentos). Nombres de etapa de Camachin.
  // Geyserín y Salamandrín (y el alien Fumarolo): diseño de Camachin pendiente de que Jose lo apruebe; sin arte todavía (provisional).
  const LINEA07 = (id, nombres, base, etapas) => nombres.forEach((nombre, i) => {
    const e = etapas(i), prev = i ? nombres[i - 1] : null;
    C.MONSTER[id + '_' + (i + 1)] = Object.assign({}, base, e, { nombre, rareza: ['comun', 'raro', 'epico'][i], texto: (prev ? 'Evolución de ' + prev + '. ' : '') + (e.texto || base.texto) });
    if (i < 2) C.EVOLUCIONES[id + '_' + (i + 1)] = { a: id + '_' + (i + 2), nivelMin: i ? 8 : 5, fragmentos: i ? 80 : 40 };
  });
  const k3 = (i, a, b, c) => [a, b, c][i];
  // «tipo luz»: el juego tiene 5 tipos; Farolillo es Eléctrico (luz) para no cambiar la tabla de tipos. Genera un poco de energía.
  LINEA07('farolillo', ['Farolillo', 'Farolón', 'Gran Farol'], { tipo: 'electrico', rol: 'apoyo', recarga: 12, mundoMin: 6, texto: 'Luciérnaga con farol (luz). Genera algo de energía y su luz despeja la niebla y la ceniza.' },
    i => ({ coste: k3(i, 75, 90, 110), pv: k3(i, 320, 380, 450), genera: k3(i, 15, 18, 22), cadaGenera: k3(i, 14, 13, 12), primeraGenera: 6,
      habilidad: { id: 'luz_claro', nombre: 'Luz del claro', carga: k3(i, 22, 21, 20), efecto: 'luz_claro', radio: 1, duracion: k3(i, 12, 14, 16), precision: k3(i, 0.15, 0.2, 0.25),
        texto: 'Despeja la niebla (y la ceniza) en un cuadrado de 3×3 a su alrededor durante ' + k3(i, 12, 14, 16) + ' s: ahí se ve y se puede dañar a Brumoso sin que esquive, y los aliados de dentro ganan +' + k3(i, 15, 20, 25) + ' % de precisión.' } }));
  LINEA07('ranazo', ['Ranazo', 'Ranazón', 'Rey Ranazo'], { tipo: 'agua', rol: 'cuerpo', recarga: 9, cadencia: 1.1, alcance: 1.6, mundoMin: 6, cadenciaClima: { climas: ['lluvia', 'tormenta'], factor: 1.2 },
    texto: 'Rana saltadora de agua. Con lluvia (o tormenta) ataca un 20 % más rápido.' },
    i => ({ coste: k3(i, 110, 130, 150), pv: k3(i, 560, 660, 780), danio: k3(i, 42, 52, 64),
      habilidad: { id: 'lenguetazo', nombre: 'Lengüetazo', carga: 18, efecto: 'lengua', danio: k3(i, 70, 100, 140), empuje: k3(i, 1, 1, 1.5), texto: 'Atrapa al alien más cercano de su fila y lo devuelve ' + k3(i, 'una casilla', 'una casilla', 'casilla y media') + ' atrás.' } }));
  LINEA07('musgon', ['Musgón', 'Musgotón', 'Musgón Ancestral'], { tipo: 'planta', rol: 'muro', recarga: 22, cadencia: 1.6, alcance: 1.4, mundoMin: 6, inmuneBarro: true,
    texto: 'Tronco andante cubierto de musgo. Tanque inmune al barro (los charcos de Setóxico no le frenan).' },
    i => ({ coste: k3(i, 95, 115, 135), pv: k3(i, 2900, 3400, 4000), danio: k3(i, 12, 15, 18),
      habilidad: { id: 'raices', nombre: 'Raíces', carga: 26, efecto: 'parar_carril', duracion: k3(i, 2, 2.5, 3), texto: 'Inmoviliza ' + k3(i, '2', '2,5', '3') + ' s a todos los aliens de su fila (los jefes, la mitad).' } }));
  LINEA07('brasa', ['Brasa', 'Brasón', 'Brasa Obsidiana'], { tipo: 'fuego', rol: 'muro', recarga: 24, cadencia: 1.6, alcance: 1.4, mundoMin: 7, inmuneFuego: true,
    texto: 'Tanque de obsidiana inmune al fuego: las casillas en llamas y los meteoritos no le hacen daño y los aliens de fuego le hacen la mitad.' },
    i => ({ coste: k3(i, 100, 120, 140), pv: k3(i, 3300, 3900, 4600), danio: k3(i, 14, 17, 21),
      habilidad: { id: 'muro_obsidiana', nombre: 'Muro de obsidiana', carga: 28, efecto: 'parar_carril', duracion: k3(i, 4, 4.5, 5), texto: 'Levanta un muro de obsidiana que bloquea su fila ' + k3(i, '4', '4,5', '5') + ' s: ningún alien avanza (los jefes, la mitad).' } }));
  LINEA07('geyserin', ['Geyserín', 'Geyserón', 'Gran Géiser'], { tipo: 'agua', rol: 'area', recarga: 12, cadencia: 2.0, alcance: 9, radio: 1.2, filasArea: 1, mundoMin: 7, apagaFuego: true, rompeCeniza: true,
    texto: 'Fuente termal que lanza agua hirviendo a 3 filas: apaga el fuego donde cae y rompe de un golpe el escudo de Cenizo.' },
    i => ({ coste: k3(i, 170, 190, 215), pv: k3(i, 480, 560, 650), danio: k3(i, 30, 38, 47),
      habilidad: { id: 'chorro_vapor', nombre: 'Chorro de vapor', carga: 30, efecto: 'apagar_fuego', danio: k3(i, 110, 150, 200), rompeCeniza: true, texto: 'Apaga todas las casillas en llamas, rompe todos los escudos de ceniza y daña a todos los aliens del campo.' } }));
  LINEA07('salamandrin', ['Salamandrín', 'Salamandra', 'Salamandra Ígnea'], { tipo: 'fuego', rol: 'distancia', recarga: 9, cadencia: 1.3, alcance: 9, proyectil: 8, mundoMin: 7, inmuneFuego: true, inmuneCeniza: true,
    texto: 'Salamandra de fuego: no le afectan las llamas ni la ceniza (ve a través de ella). La primera vez que cae, renace.' },
    i => ({ coste: k3(i, 120, 140, 165), pv: k3(i, 380, 440, 520), danio: k3(i, 30, 37, 45), renace: { tras: 2, vida: k3(i, 0.5, 0.6, 0.7) },
      texto: 'Salamandra de fuego: no le afectan las llamas ni la ceniza. «Renacer de ceniza»: la primera vez que cae vuelve a los 2 s con el ' + k3(i, 50, 60, 70) + ' % de vida.',
      habilidad: { id: 'llamarada', nombre: 'Llamarada', carga: 26, efecto: 'dano_carril', danio: k3(i, 150, 200, 260), texto: 'Daña a todos los aliens de su carril.' } }));
  Object.assign(C.ALIENS, {
    chupon: { nombre: 'Chupón', tipo: 'neutro', pv: 200, vel: 0.6, dps: 16, robaVida: 0.6, arte: 'rapido', tinte: 0xC0605A, filtro: 'hue-rotate(-35deg) saturate(1.4)',
      texto: 'Sanguijuela rápida: se cura un 60 % del daño que hace al morder.' },
    mosquiton: { nombre: 'Mosquitón', tipo: 'neutro', pv: 160, vel: 0.48, dps: 14, saltos: 1, saltaCualquiera: true, arte: 'volador', tinte: 0x9FB070, filtro: 'hue-rotate(60deg) saturate(1.2)',
      texto: 'Vuela bajo: se salta el primer Monster que le corta el paso (sea cual sea) y muerde al siguiente. A él sí le pegan todos.' },
    setoxico: { nombre: 'Setóxico', tipo: 'neutro', pv: 540, vel: 0.16, dps: 12, armadura: 0.1, charcoMuerte: { duracion: 7, factor: 0.6, radio: 1 }, arte: 'blindado', tinte: 0xB878D8, filtro: 'hue-rotate(250deg) saturate(1.3)',
      texto: 'Hongo lento. Al morir deja un charco de barro tóxico (3 casillas de su fila, 7 s) que hace atacar un 40 % más lento a tus Monster.' },
    magmito: { nombre: 'Magmito', tipo: 'neutro', pv: 260, vel: 0.34, dps: 18, fuego: true, dejaFuego: { duracion: 4, dps: 14 }, arte: 'mini', tinte: 0xFF8040, filtro: 'sepia(1) saturate(4) hue-rotate(-20deg)',
      texto: 'Bolita de lava: deja fuego en la casilla que pisa (4 s, quema a los Monster que haya). Brasa y Salamandrín son inmunes y Geyserín lo apaga.' },
    magmito_grande: { nombre: 'Magmito grande', tipo: 'neutro', pv: 4000, vel: 0.2, dps: 38, armadura: 0.15, fuego: true, dejaFuego: { duracion: 5, dps: 20 }, arte: 'magmito', escala: 1.4,
      texto: 'Mitad del Gólem de Magma. Deja fuego por donde pasa.' },
    cenizo: { nombre: 'Cenizo', tipo: 'neutro', pv: 300, vel: 0.24, dps: 18, escudo: 420, escudoCeniza: { agua: 4, otros: 0.6 }, arte: 'escudero', tinte: 0x8A8A8A, filtro: 'grayscale(1) brightness(0.85)',
      texto: 'Lleva un escudo de ceniza: el agua lo rompe enseguida (×4); el resto de ataques le hacen poco (×0,6).' },
    fumarolo: { nombre: 'Fumarolo', tipo: 'neutro', pv: 950, vel: 0.13, dps: 16, armadura: 0.2, fuego: true, humo: true, arte: 'blindado', tinte: 0x7A6458, filtro: 'grayscale(0.6) sepia(0.6) brightness(0.8)',
      texto: 'Alien de fuego y tierra, lento y con mucha vida. «Cortina de humo»: a los aliens de su fila (y a él) no se les puede apuntar a distancia; sí les pegan los de área, los muros y el cuerpo a cuerpo. (Pendiente de aprobar; arte provisional.)' },
    jefe_volcan: { nombre: 'Gólem de Magma (jefe)', tipo: 'neutro', pv: 23000, vel: 0.05, dps: 95, armadura: 0.25, jefe: true, filasOcupa: 1, fuego: true, dejaFuego: { duracion: 5, dps: 22 },
      parteEn: { clase: 'magmito_grande', n: 2, umbral: 0.5 }, invoca: ['magmito', 'cenizo', 'magmito', 'fumarolo'], cadaInvoca: 8, arte: 'jefe_cueva', tinte: 0xFF6A30, filtro: 'sepia(1) saturate(4) hue-rotate(-20deg)',
      contra: { muro: 1.2 }, texto: 'Llama a aliens del volcán y deja fuego al pisar. Al 50 % de vida se parte en 2 Magmitos grandes.' }
  });
  // Cuando llegue el arte de Camachin de un alien, se deja de usar el prestado
  if (g.MVA_ARTE07 && g.MVA_ARTE07.aliensCamachin) for (const c of g.MVA_ARTE07.aliensCamachin) if (C.ALIENS[c]) { delete C.ALIENS[c].arte; delete C.ALIENS[c].tinte; delete C.ALIENS[c].filtro; }
  // Climas del volcán: ceniza (tapa las columnas del fondo, como la niebla) y erupción (meteoritos avisados, con el sistema del rayo)
  Object.assign(C.CLIMAS, {
    ceniza: { nombre: 'Lluvia de ceniza', icono: 'clima_ceniza', color: '#B8B0A8', resumen: 'La ceniza tapa las columnas del fondo: los Monster a distancia y de área no ven a los aliens de allí salvo a los que atacan. El fuego pega un poco menos.',
      efectos: { vision: 6.0, danioTipo: { fuego: 0.9 } }, visual: { ceniza: 1, niebla: 1, oscuro: 0.22 },
      textoVision: 'La ceniza tapa el fondo del campo (las últimas 3 columnas): los Monster a distancia y de área no ven a los aliens que hay allí, salvo a los que atacan a un Monster. Farolillo la despeja a su alrededor.' },
    erupcion: { nombre: 'Erupción', icono: 'clima_erupcion', color: '#FF7A30', resumen: 'Caen meteoritos (se avisan en la casilla antes de caer). Los Monster de fuego pegan más y no reciben daño.',
      efectos: { danioTipo: { fuego: 1.2, agua: 0.9 }, rayos: { primera: 12, cada: 9, aviso: 1.8, danioAlien: 160, danioMonster: 110, inmunes: ['fuego'], cargaInmune: 25, alAlien: 0.45 } },
      visual: { oscuro: 0.2, meteoros: true },
      textoRayos: r => 'Cae un meteorito cada ' + r.cada + ' s (se marca la casilla ' + String(r.aviso).replace('.', ',') + ' s antes): ' + r.danioAlien + ' de daño a los aliens y ' + r.danioMonster + ' a tus Monster. Los Monster de fuego no reciben daño y cargan su habilidad.' }
  });
  // ---------- Mundo 7 · Las Calderas (61–70) ----------
  C.MUNDOS.push({ id: 7, nombre: 'Mundo 7 · Las Calderas', corto: 'Las Calderas', clave: 'volcan', fondo: 'fondo_mundo_volcan' });
  C.MUNDOS_PROXIMAMENTE = C.MUNDOS_PROXIMAMENTE.filter(m => m.clave !== 'volcan');
  C.NIVELES.push(
    { id: 61, mundo: 7, nombre: 'Laderas humeantes', energia: 650, dinero: { primera: 4100, repetir: 820 }, oleadas: [o(18, { grunon: 4, magmito: 2 }, 3), o(54, { magmito: 3, escudero: 2, platillin: 2 }, 2.6), o(100, { magmito: 4, cenizo: 2, grunon: 4 }, 2.2), o(146, { magmito: 5, cenizo: 3, escudero: 3, platillin: 3 }, 1.6)] },
    { id: 62, mundo: 7, nombre: 'Río de lava', clima: 'erupcion', energia: 655, dinero: { primera: 4150, repetir: 830 }, oleadas: [o(16, { magmito: 3, grunon: 3 }, 2.8), o(52, { cenizo: 2, magmito: 3, medico_gris: 1 }, 2.6), o(98, { cenizo: 3, fumarolo: 1, alien_casco: 2 }, 2.2), o(146, { magmito: 5, cenizo: 3, fumarolo: 1, grunon: 5 }, 1.5)] },
    { id: 63, mundo: 7, nombre: 'Cenizas', clima: 'ceniza', energia: 665, dinero: { primera: 4200, repetir: 840 }, oleadas: [o(16, { cenizo: 2, grunon: 4 }, 3), o(52, { cenizo: 3, chupon: 2, platillin: 2 }, 2.6), unica(96, { magmito: 4, rapido: 3 }, '¡Lava por un solo carril!'), o(128, { cenizo: 4, fumarolo: 1, escudero: 2 }, 2.1), o(172, { magmito: 5, cenizo: 4, grunon: 6 }, 1.5)] },
    { id: 64, mundo: 7, nombre: 'Fumarolas', energia: 670, dinero: { primera: 4250, repetir: 850 }, oleadas: [o(16, { fumarolo: 1, grunon: 3 }, 3), o(52, { fumarolo: 1, magmito: 3, mosquiton: 2 }, 2.6), o(98, { cenizo: 3, fumarolo: 2, alien_bomba: 2 }, 2.2), o(146, { magmito: 5, cenizo: 3, fumarolo: 2, platillin: 3 }, 1.5)] },
    { id: 65, mundo: 7, nombre: 'Lluvia de fuego', clima: 'erupcion', energia: 680, dinero: { primera: 4300, repetir: 860 }, oleadas: [o(16, { magmito: 4, platillin: 2 }, 2.8), o(52, { cenizo: 3, setoxico: 1, magmito: 3 }, 2.4), o(100, { fumarolo: 2, medico_gris: 2, alien_casco: 3 }, 2.1), o(148, { magmito: 5, cenizo: 3, fumarolo: 1, escudero: 3 }, 1.5)] },
    { id: 66, mundo: 7, nombre: 'Cráter dormido', clima: 'ceniza', energia: 685, dinero: { primera: 4350, repetir: 870 }, oleadas: [o(16, { cenizo: 3, grunon: 3 }, 2.8), o(52, { fumarolo: 2, chupon: 2, medico_gris: 1 }, 2.5), unica(98, { cenizo: 3, escudero: 2 }, '¡Muro de ceniza por un carril!'), o(128, { magmito: 5, fumarolo: 1, platillin: 3 }, 2.1), o(172, { cenizo: 5, magmito: 4, grunon: 6 }, 1.4)] },
    { id: 67, mundo: 7, nombre: 'Géiseres', energia: 695, dinero: { primera: 4400, repetir: 880 }, oleadas: [o(16, { magmito: 4, mosquiton: 2 }, 2.6), o(52, { cenizo: 3, fumarolo: 2, setoxico: 1 }, 2.4), o(100, { medico_gris: 2, alien_casco: 3, alien_bomba: 2, magmito: 3 }, 2.1), o(148, { magmito: 6, cenizo: 4, fumarolo: 2, grunon: 5 }, 1.4)] },
    { id: 68, mundo: 7, nombre: 'La garganta', clima: 'erupcion', energia: 700, dinero: { primera: 4450, repetir: 890 }, oleadas: [o(16, { grunon: 5, magmito: 3 }, 2.6), o(52, { cenizo: 4, fumarolo: 1, chupon: 2 }, 2.4), unica(98, { alien_saltacarril: 3, rapido: 4 }, '¡Estampida entre la lava!'), o(128, { escudero: 4, magmito: 4, enjambre: 3 }, 2), o(176, { magmito: 6, cenizo: 4, fumarolo: 2, grunon: 6 }, 1.3)] },
    { id: 69, mundo: 7, nombre: 'Corazón de fuego', clima: 'ceniza', energia: 710, dinero: { primera: 4500, repetir: 900 }, oleadas: [o(16, { magmito: 5, cenizo: 2 }, 2.4), o(52, { fumarolo: 2, cenizo: 3, medico_gris: 2 }, 2.2), o(100, { escudero: 4, alien_casco: 3, platillin: 4, magmito: 3 }, 2), o(152, { cenizo: 5, magmito: 5, fumarolo: 2, grunon: 7, nave: 1 }, 1.3)] },
    { id: 70, mundo: 7, nombre: 'El Gólem de Magma', clima: 'erupcion', jefe: true, energia: 730, dinero: { primera: 5000, repetir: 950 }, oleadas: [o(18, { magmito: 4, cenizo: 2 }, 3), o(55, { fumarolo: 1, cenizo: 3, platillin: 2 }, 2.6), o(110, { jefe_volcan: 1 }, 1, { fila: 2 }), o(126, { cenizo: 3, magmito: 4, fumarolo: 1, medico_gris: 2 }, 2.2)] }
  );
  // Aliens extra del Pantano repartidos por el Mundo 6 (Chupón desde el 52, Setóxico desde el 54, Mosquitón desde el 55)
  for (const [id, k, al] of [[52, 1, { chupon: 2 }], [53, 3, { chupon: 2 }], [54, 1, { setoxico: 1 }], [55, 2, { mosquiton: 2 }], [56, 3, { setoxico: 1, chupon: 2 }], [57, 2, { mosquiton: 1 }],
    [58, 4, { setoxico: 2, chupon: 2 }], [59, 2, { mosquiton: 3, setoxico: 1 }], [60, 3, { chupon: 2, mosquiton: 2 }]]) { const ol = nv(id).oleadas[k]; for (const [c, n] of Object.entries(al)) ol.aliens[c] = (ol.aliens[c] || 0) + n; }
  // Curva del Mundo 7 (Monster un nivel más altos que en el 6): 2,20 → 2,65
  C.NIVELES.forEach(n => { if (n.id > 60 && n.id <= 70) n.fuerza = +(2.2 + 0.05 * (n.id - 61)).toFixed(2); });
  // Cómo se consiguen: regalo en la primera victoria de ciertos niveles (y después también en sobres y en la tienda de núcleos)
  Object.assign(C.PRIMERA_VICTORIA_REGALO, { 53: { monster: 'farolillo_1' }, 55: { monster: 'ranazo_1' }, 58: { monster: 'musgon_1' }, 63: { monster: 'brasa_1' }, 66: { monster: 'geyserin_1' }, 68: { monster: 'salamandrin_1' } });
  C.HABILIDADES_GLOBALES.lluvia_lava = { nombre: 'Lluvia de lava', mundo: 7, desbloqueo: { nivel: 70 }, enfriamiento: 70, primera: 15, efecto: 'dano_peor', danio: 420,
    texto: 'Cae lava sobre el carril más peligroso: 420 de daño a todos sus aliens.' };
  C.LOGROS = C.LOGROS.concat([
    { id: 'mundo7', nombre: 'Volcán apagado', meta: 1, evento: 'mundo7', tipo: 'logro', premio: { sobre: 'legendario', xp: 600 }, texto: 'Supera el mundo 7.' },
    { id: 'jefe3_70', nombre: 'Gólem enfriado', meta: 1, evento: 'jefe3_70', tipo: 'logro', premio: { sobre: 'legendario' }, texto: 'Derrota al Gólem de Magma (nivel 70) con 3 estrellas.' }
  ]);

  // ======================= 0.7 · MODOS DE JUEGO, TORRE, COFRES Y MONSTER DE LA TORRE =======================
  C.RAREZAS.legendario = { nombre: 'Legendario', color: '#F2A93B' };
  C.FACTOR_RAREZA.legendario = 1; C.FRAGMENTOS_DESBLOQUEAR.legendario = 160; C.REPETIDO_A_FRAGMENTOS.legendario = 60;
  // Monster exclusivos de la torre (exclusivo: 'torre' → no salen en sobres ni en la tienda de núcleos). Arte provisional: ver ARTE-PENDIENTE-0.7.md
  Object.assign(C.MONSTER, {
    atalayo: { nombre: 'Atalayo', tipo: 'tierra', rol: 'distancia', rareza: 'epico', exclusivo: 'torre', coste: 125, recarga: 9, pv: 620, danio: 34, cadencia: 1.4, alcance: 9, proyectil: 8, antiaereo: 1.3,
      texto: 'Vigía de la torre (exclusivo de la planta 20). Lanza rocas a todo el carril y aguanta más que los tiradores normales.',
      habilidad: { id: 'avalancha', nombre: 'Avalancha', carga: 30, efecto: 'dano_carril', danio: 150, texto: 'Una avalancha de rocas daña a todos los aliens de su carril.' } },
    titanor: { nombre: 'Titanor', tipo: 'fuego', rol: 'area', rareza: 'legendario', exclusivo: 'torre', coste: 250, recarga: 14, pv: 820, danio: 58, cadencia: 2.0, alcance: 9, radio: 1.3, filasArea: 2,
      texto: 'Guardián legendario de la cima de la torre (planta 30). Su fuego alcanza varios carriles a la vez.',
      habilidad: { id: 'meteoro', nombre: 'Lluvia de meteoros', carga: 38, efecto: 'dano_todos', danio: 170, texto: 'Caen meteoros sobre todos los aliens del campo.' } }
  });
  C.esExclusivo = id => !!(C.MONSTER[id] && C.MONSTER[id].exclusivo);
  // Cofres (arte de Camachin en img/cofres): lo que llevan lo pone cada planta de la torre
  C.COFRES = { comun: { nombre: 'Cofre común', color: '#9AA5B1' }, raro: { nombre: 'Cofre raro', color: '#3D8FD1' }, epico: { nombre: 'Cofre épico', color: '#9B4DDB' }, legendario: { nombre: 'Cofre legendario', color: '#F2A93B' } };
  C.TITULOS = { conquistador_torre: { nombre: 'Conquistador de la torre', texto: 'Has llegado a la cima de la torre (planta 30).' } };
  // Torre por niveles: modo PERMANENTE, se abre al terminar el Mundo 3 (superar el nivel 30). 30 plantas; cada planta es una batalla y da su premio la
  // primera vez que se supera en cada vuelta. La torre vuelve a la planta 1 cada lunes a las 00:00 (hora del móvil); antes, se puede reiniciar pagando núcleos.
  // Planta n = las oleadas del nivel 30+n de la campaña (jefes en 10, 20 y 30) sin clima, en lo alto de la torre y con la fuerza de C.TORRE.fuerza(n).
  const T = {
    plantas: 30, desbloqueo: { nivel: 30, texto: 'Termina el Mundo 3 (supera el nivel 30) para abrir la torre.' }, costeReinicio: 20, jefes: [10, 20, 30], fondo: 'fondo_torre',
    nivelBase: n => 30 + n,
    fuerza: n => +(0.8 + 0.05 * (n - 1)).toFixed(3),   // ajustado con el bot humano (tests/equilibrio-07.cjs): sube más deprisa que la campaña
    premios: {}
  };
  const cofre = (rz, extra) => Object.assign({ cofre: rz }, extra);
  for (let n = 1; n <= 30; n++) {
    if (n <= 4) T.premios[n] = { dinero: 100 + 50 * (n - 1) };
    else if (n <= 9) T.premios[n] = { dinero: 300 + 50 * (n - 6), nucleos: 1 };
    else if (n <= 14) T.premios[n] = { dinero: 500 + 50 * (n - 11), nucleos: 2 };
    else if (n <= 19) T.premios[n] = { dinero: 700 + 50 * (n - 16), nucleos: 3 };
    else if (n <= 24) T.premios[n] = { dinero: 900 + 50 * (n - 21), nucleos: 4 };
    else T.premios[n] = { dinero: 1100 + 50 * (n - 26), nucleos: 5 };
  }
  T.premios[5] = cofre('comun', { dinero: 300, objetos: { muro_emergencia: 1 } });
  T.premios[10] = cofre('raro', { dinero: 600, nucleos: 3, objetos: { refuerzos: 1 } });
  T.premios[15] = cofre('raro', { dinero: 800, nucleos: 5, objetos: { muro_emergencia: 1, refuerzos: 1 } });
  T.premios[20] = cofre('epico', { dinero: 1200, nucleos: 8, monster: 'atalayo' });
  T.premios[25] = cofre('epico', { dinero: 1500, nucleos: 10, objetos: { refuerzos: 2 } });
  T.premios[30] = cofre('legendario', { dinero: 3000, nucleos: 20, monster: 'titanor', titulo: 'conquistador_torre' });
  C.TORRE = T;
  // 0.7 · Jefes de la torre: en las plantas de jefe sale un jefe final de la campaña (su arte y sus mecánicas), que rota cada semana.
  // Planta 10: Mundo 1 o 2 · planta 20: Mundo 3, 4 o 5 · planta 30: Mundo 6 o 7. La elección es fija para cada semana (lunes local).
  // Su vida se iguala, como mínimo, a la del jefe original de esa planta, y además sube con la fuerza de la planta.
  T.jefesPorPlanta = { 10: [1, 2], 20: [3, 4, 5], 30: [6, 7] };
  const jefeDeMundo = w => { const nv = C.NIVELES.find(x => x.id === w * 10) || C.NIVELES.find(x => x.mundo === w && x.jefe); let j = null;   // jefe final = último nivel del mundo
    if (nv) for (const o of nv.oleadas) for (const k of Object.keys(o.aliens)) if (C.ALIENS[k] && C.ALIENS[k].jefe) j = j || k; return j; };
  const lunes = f => { const d = new Date(f || Date.now()); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; };
  // semana: 'AAAA-MM-DD' del lunes (PR.semanaLocal) o una fecha; devuelve un número de semana estable
  T.numSemana = semana => { let d; if (typeof semana === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(semana)) { const [y, m, dd] = semana.split('-').map(Number); d = Date.UTC(y, m - 1, dd); }
    else { const l = lunes(semana); d = Date.UTC(l.getFullYear(), l.getMonth(), l.getDate()); } return Math.round(d / 864e5 / 7); };
  C.jefeTorre = (n, semana) => {
    const op = T.jefesPorPlanta[n]; if (!op) return null; const w = T.numSemana(semana), k = { 10: 0, 20: 1, 30: 1 }[n] || 0;
    const mundo = op[((w + k) % op.length + op.length) % op.length], clase = jefeDeMundo(mundo);
    return { planta: n, mundo, clase, nombre: C.ALIENS[clase].nombre.replace(/\s*\(jefe\)\s*$/, ''), mundoNombre: (C.MUNDOS.find(x => x.id === mundo) || {}).nombre || 'Mundo ' + mundo };
  };
  // Plantas normales: cada semana se cuela un alien «invitado» de otro mundo (con su vida total compensada para no romper el equilibrio)
  const POOL_INV = (() => { const v = new Set(); for (const nv of C.NIVELES) if (!nv.jefe) for (const o of nv.oleadas) for (const k of Object.keys(o.aliens)) { const d = C.ALIENS[k]; if (d && !d.jefe && !d.soloInvocado) v.add(k); } return [...v].sort(); })();
  T.invitadoTorre = (n, semana) => POOL_INV.length ? POOL_INV[((T.numSemana(semana) * 7 + n * 3) % POOL_INV.length + POOL_INV.length) % POOL_INV.length] : null;
  C.nivelTorre = (n, semana) => {
    const base = C.NIVELES.find(x => x.id === T.nivelBase(n)); if (!base) return null;
    const N = { id: 'torre_' + n, torre: true, planta: n, mundo: 'torre', nombre: 'Torre · planta ' + n, jefe: T.jefes.includes(n), energia: base.energia,
      dinero: { primera: 0, repetir: 0 }, oleadas: JSON.parse(JSON.stringify(base.oleadas)), fuerza: +((base.fuerza || 1) * T.fuerza(n)).toFixed(3) };
    const jt = N.jefe && C.jefeTorre(n, semana);
    if (jt) {
      for (const o of N.oleadas) for (const k of Object.keys(o.aliens)) if (C.ALIENS[k] && C.ALIENS[k].jefe && k !== jt.clase) {
        const pvO = C.ALIENS[k].pv, pvN = C.ALIENS[jt.clase].pv, c = o.aliens[k]; delete o.aliens[k]; o.aliens[jt.clase] = (o.aliens[jt.clase] || 0) + c;
        N.fuerzaAlien = Object.assign(N.fuerzaAlien || {}, { [jt.clase]: Math.ceil(Math.max(1, pvO / pvN) * 1000) / 1000 });
      }
      N.jefeTorre = jt; N.nombre = 'Torre · planta ' + n + ' · ' + jt.nombre;
    } else if (!N.jefe) {
      const inv = T.invitadoTorre(n, semana), ya = new Set(N.oleadas.flatMap(o => Object.keys(o.aliens)));
      let puesto = false;
      if (inv && !ya.has(inv)) for (let i = 1; i < N.oleadas.length; i++) {
        const o = N.oleadas[i], [k, c] = Object.entries(o.aliens).filter(([q]) => !C.ALIENS[q].jefe).sort((x, y) => y[1] - x[1])[0] || []; if (!k || c < 2) continue;
        let quita = Math.max(1, Math.round(c / 4)); const pK = C.ALIENS[k].pv, pI = C.ALIENS[inv].pv;
        if (pI > quita * pK * 1.2) quita = Math.round(pI / pK); if (quita >= c) continue;   // invitado muy duro: quita más de los suyos, o no entra en esta oleada
        const pon = Math.max(1, Math.min(quita * 3, Math.round(quita * pK / pI)));
        o.aliens[k] = c - quita; o.aliens[inv] = (o.aliens[inv] || 0) + pon; puesto = true;
      }
      N.invitado = puesto ? inv : null;
    }
    return N;
  };
  // Texto corto de un premio (lista de la torre, Ayuda y pantalla de premio)
  C.textoPremio = (r, corto) => {
    if (!r) return '';
    const t = [];
    if (r.cofre && corto) return (C.COFRES[r.cofre] || {}).nombre || 'Cofre';
    if (r.dinero) t.push(String(r.dinero).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' monedas');
    if (r.nucleos) t.push(r.nucleos + (r.nucleos === 1 ? ' núcleo' : ' núcleos'));
    const NOM = { muro_emergencia: 'Muro de emergencia', refuerzos: 'Refuerzos' };
    for (const [k, v] of Object.entries(r.objetos || {})) t.push(v + ' ' + (NOM[k] || k));
    if (r.monster) t.push('Monster ' + C.MONSTER[r.monster].nombre + ' (' + C.RAREZAS[C.MONSTER[r.monster].rareza].nombre.toLowerCase() + ')');
    if (r.titulo) t.push('título «' + C.TITULOS[r.titulo].nombre + '»');
    return (r.cofre ? (C.COFRES[r.cofre] || {}).nombre + ': ' : '') + t.join(' + ');
  };
  // Modos de juego (botón «Modos de juego» del menú). Para añadir uno: una entrada aquí (y su pantalla en app.js, MODOS_ACCION).
  // categoria: 'permanente' o 'temporal' · desbloqueo: { nivel } · desde/hasta (AAAA-MM-DD) para los temporales
  C.MODOS = [
    { id: 'torre', categoria: 'permanente', nombre: 'Torre de los Aliens', icono: 'torre_icono_modo', texto: '30 plantas con un premio en cada una. Se reinicia cada lunes.', desbloqueo: { nivel: 30, texto: 'Termina el Mundo 3' } },
    { id: 'infinito', categoria: 'permanente', nombre: 'Modo infinito', icono: 'icono_modo_infinito', texto: 'Oleadas sin fin: aguanta todo lo que puedas y cobra por oleada.' }
  ];
  C.MODOS_CATEGORIAS = [{ id: 'permanente', nombre: 'Permanentes' }, { id: 'temporal', nombre: 'Temporales', vacio: 'Próximamente: aquí saldrán los eventos de tiempo limitado, como el del Monster infinito.' }];

  // ======================= 0.8 · MUNDO 8 «CHATARRÓPOLIS» (71–80) Y EVENTO «MONSTER INFINITO» CON JEFES =======================
  // Arte de Camachin (arte-camachin/mundo8 y jefes-infinito) importado con scripts/arte-importar-0.8.py (sin comprimir).
  // Tuerca: eléctrico de apoyo, línea de 3 etapas. «Imán»: quita los escudos de los aliens de su fila (también el frontal del Mecha) y repara la defensa más dañada de al lado.
  LINEA07('tuerca', ['Tuerca', 'Tuercón', 'Rey Tuerca'], { tipo: 'electrico', rol: 'distancia', recarga: 10, cadencia: 1.5, alcance: 9, proyectil: 9, mundoMin: 8, metal: true,
    texto: 'Robot de chatarra eléctrico. Dispara chispas y su «Imán» quita los escudos de los aliens de su fila (también el escudo frontal del Mecha Chatarrero).' },
    i => ({ coste: k3(i, 110, 130, 150), pv: k3(i, 460, 540, 640), danio: k3(i, 24, 30, 37),
      habilidad: { id: 'iman', nombre: 'Imán', carga: k3(i, 24, 22, 20), efecto: 'iman', cura: k3(i, 300, 420, 560),
        texto: 'Quita los escudos de todos los aliens de su fila (y el escudo frontal del Mecha) y repara ' + k3(i, 300, 420, 560) + ' de vida a la defensa más dañada de al lado.' } }));
  Object.assign(C.ALIENS, {
    chatarrin: { nombre: 'Chatarrín', tipo: 'neutro', pv: 420, vel: 0.22, dps: 20, armadura: 0.15, metal: true, rearma: { vida: 0.5 },
      texto: 'Montón de chatarra con patas. La primera vez que cae se rearma y vuelve con la mitad de la vida. Es de metal: los rayos de la tormenta eléctrica saltan desde él.' },
    dron_vigia: { nombre: 'Dron Vigía', tipo: 'neutro', pv: 240, vel: 0.36, dps: 0, vuela: true, metal: true, marca: { primera: 3, cada: 8, duracion: 6, factor: 1.25 },
      texto: 'Dron que vuela (solo le dan los que atacan al aire). Marca una de tus defensas: durante 6 s recibe un 25 % más de daño.' },
    jefe_chatarra: { nombre: 'Mecha Chatarrero (jefe)', tipo: 'neutro', pv: 26000, vel: 0.05, dps: 100, armadura: 0.25, jefe: true, metal: true,
      escudoFrontal: { primera: 6, cada: 14, duracion: 6 }, lanza: { primera: 4, cada: 9, danio: 280, radio: 0, vuelo: 0.7 }, invoca: ['chatarrin', 'dron_vigia', 'chatarrin'], cadaInvoca: 10,
      texto: 'Lanza coches a tus defensas, llama a Chatarrines y Drones y levanta un escudo frontal que lo para todo (el «Imán» de Tuerca lo quita).' },
    // Evento Monster infinito · jefes (384 dp, no se voltean). filasOcupa 4 = los 5 carriles les disparan; vida +40 % para que el duelo no se acabe en un momento.
    jefe_reina_enjambre: { nombre: 'Reina Enjambre (jefe)', tipo: 'neutro', pv: 12600, vel: 0.06, dps: 60, armadura: 0.1, jefe: true, filasOcupa: 4,
      reina: { primerHuevo: 3, cadaHuevo: 8, primeraAbre: 5, cadaAbre: 11, abierto: 5, huevo: 'huevo_reina' },
      texto: 'Pone huevos que se abren a los 6 s si no los rompes. Solo recibe daño cuando abre el abdomen (brillo rosa).' },
    huevo_reina: { nombre: 'Huevo de la Reina', tipo: 'neutro', pv: 320, vel: 0, dps: 0, soloInvocado: true, eclosiona: { tras: 6, clases: ['mini', 'rapido', 'acidulo', 'enjambre', 'saltador'] },
      texto: 'Rómpelo antes de 6 s o saldrá un alien.' },
    jefe_titan_tormenta: { nombre: 'Titán Tormenta (jefe)', tipo: 'neutro', pv: 16800, vel: 0.05, dps: 70, armadura: 0.15, jefe: true, filasOcupa: 4,
      titan: { primera: 4, cada: 20, climas: ['tormenta', 'lluvia', 'niebla'], rayo: { primera: 3, cada: 6, danio: 180 } },
      texto: 'Cambia el clima cada 20 s (tormenta, lluvia o niebla) y lanza rayos a tus Monster. Al caer, se despeja.' }
  });
  // Climas de Chatarrópolis: apagón (solo se ve cerca: como la niebla, pero más) y tormenta eléctrica (rayos que saltan en el metal)
  Object.assign(C.CLIMAS, {
    apagon: { nombre: 'Apagón', icono: 'clima_apagon', color: '#9FB4FF', resumen: 'Se va la luz: los Monster a distancia y de área no ven a los aliens de las 4 últimas columnas salvo a los que atacan. Los eléctricos pegan un poco más.',
      efectos: { vision: 5.0, danioTipo: { electrico: 1.15 } }, visual: { apagon: true, oscuro: 0.15 },
      textoVision: 'Con el apagón solo se ve cerca: las últimas 4 columnas quedan a oscuras y los Monster a distancia y de área no ven a los aliens que hay allí, salvo a los que atacan. Farolillo da luz a su alrededor.' },
    tormenta_electrica: { nombre: 'Tormenta eléctrica', icono: 'clima_tormenta_electrica', color: '#7FE0FF', resumen: 'Caen descargas (avisadas). Si dan en metal, saltan a la casilla vecina. Los eléctricos pegan más y no reciben daño.',
      efectos: { danioTipo: { electrico: 1.25 }, rayos: { primera: 10, cada: 8, aviso: 1.5, danioAlien: 170, danioMonster: 100, inmunes: ['electrico'], cargaInmune: 25, alAlien: 0.5, arcoMetal: 0.6 } },
      visual: { oscuro: 0.18, relampagos: true, electrica: true },
      textoRayos: r => 'Cae una descarga cada ' + r.cada + ' s (se marca la casilla ' + String(r.aviso).replace('.', ',') + ' s antes): ' + r.danioAlien + ' de daño a los aliens y ' + r.danioMonster + ' a tus Monster. Si cae en un alien de metal salta a la casilla vecina. Los eléctricos no reciben daño y cargan su habilidad.' }
  });
  C.MUNDOS.push({ id: 8, nombre: 'Mundo 8 · Chatarrópolis', corto: 'Chatarrópolis', clave: 'chatarra', fondo: 'fondo_mundo_chatarra' });
  C.MUNDOS_PROXIMAMENTE = C.MUNDOS_PROXIMAMENTE.filter(m => m.clave !== 'ciudad_abandonada');
  C.NIVELES.push(
    { id: 71, mundo: 8, nombre: 'Barrio de chabolas', energia: 740, dinero: { primera: 5100, repetir: 960 }, oleadas: [o(18, { grunon: 4, chatarrin: 2 }, 3), o(54, { chatarrin: 3, escudero: 2, platillin: 2 }, 2.6), o(100, { chatarrin: 4, magmito: 2, grunon: 4 }, 2.2), o(146, { chatarrin: 5, cenizo: 2, escudero: 3, platillin: 3 }, 1.6)] },
    { id: 72, mundo: 8, nombre: 'Calles sin luz', clima: 'apagon', energia: 745, dinero: { primera: 5150, repetir: 970 }, oleadas: [o(16, { chatarrin: 3, grunon: 3 }, 2.8), o(52, { dron_vigia: 2, chatarrin: 3, medico_gris: 1 }, 2.6), o(98, { chatarrin: 3, fumarolo: 1, alien_casco: 2 }, 2.2), o(146, { chatarrin: 5, dron_vigia: 2, grunon: 5 }, 1.5)] },
    { id: 73, mundo: 8, nombre: 'El canal tóxico', energia: 750, dinero: { primera: 5200, repetir: 980 }, oleadas: [o(16, { dron_vigia: 2, grunon: 4 }, 3), o(52, { chatarrin: 3, setoxico: 1, platillin: 2 }, 2.6), unica(96, { chatarrin: 4, rapido: 3 }, '¡Chatarra por un solo carril!'), o(128, { chatarrin: 4, dron_vigia: 2, escudero: 2 }, 2.1), o(172, { chatarrin: 5, cenizo: 3, grunon: 6 }, 1.5)] },
    { id: 74, mundo: 8, nombre: 'El desguace', clima: 'tormenta_electrica', energia: 760, dinero: { primera: 5250, repetir: 990 }, oleadas: [o(16, { chatarrin: 3, grunon: 3 }, 3), o(52, { dron_vigia: 2, chatarrin: 3, mosquiton: 2 }, 2.6), o(98, { chatarrin: 3, fumarolo: 2, alien_bomba: 2 }, 2.2), o(146, { chatarrin: 6, dron_vigia: 2, platillin: 3 }, 1.5)] },
    { id: 75, mundo: 8, nombre: 'Montañas de chatarra', clima: 'apagon', energia: 770, dinero: { primera: 5300, repetir: 1000 }, oleadas: [o(16, { chatarrin: 4, platillin: 2 }, 2.8), o(52, { dron_vigia: 3, setoxico: 1, magmito: 3 }, 2.4), o(100, { chatarrin: 3, medico_gris: 2, alien_casco: 3 }, 2.1), o(148, { chatarrin: 5, dron_vigia: 3, cenizo: 2, escudero: 3 }, 1.5)] },
    { id: 76, mundo: 8, nombre: 'Charca de aceite', energia: 775, dinero: { primera: 5350, repetir: 1010 }, oleadas: [o(16, { chatarrin: 3, grunon: 3 }, 2.8), o(52, { dron_vigia: 2, chupon: 2, medico_gris: 1 }, 2.5), unica(98, { chatarrin: 3, escudero: 2 }, '¡Muro de chatarra por un carril!'), o(128, { chatarrin: 5, dron_vigia: 2, platillin: 3 }, 2.1), o(172, { chatarrin: 5, cenizo: 3, grunon: 6 }, 1.4)] },
    { id: 77, mundo: 8, nombre: 'Fábrica abandonada', clima: 'tormenta_electrica', energia: 785, dinero: { primera: 5400, repetir: 1020 }, oleadas: [o(16, { chatarrin: 4, mosquiton: 2 }, 2.6), o(52, { dron_vigia: 3, fumarolo: 1, setoxico: 1 }, 2.4), o(100, { medico_gris: 2, alien_casco: 3, alien_bomba: 2, chatarrin: 3 }, 2.1), o(148, { chatarrin: 6, dron_vigia: 3, grunon: 5 }, 1.4)] },
    { id: 78, mundo: 8, nombre: 'Cadena de montaje', clima: 'apagon', energia: 790, dinero: { primera: 5450, repetir: 1030 }, oleadas: [o(16, { grunon: 5, chatarrin: 3 }, 2.6), o(52, { dron_vigia: 3, cenizo: 2, chupon: 2 }, 2.4), unica(98, { alien_saltacarril: 3, rapido: 4 }, '¡Estampida en la fábrica!'), o(128, { escudero: 4, chatarrin: 4, enjambre: 3 }, 2), o(176, { chatarrin: 6, dron_vigia: 3, fumarolo: 2, grunon: 6 }, 1.3)] },
    { id: 79, mundo: 8, nombre: 'Patio de la fábrica', clima: 'tormenta_electrica', energia: 800, dinero: { primera: 5500, repetir: 1040 }, oleadas: [o(16, { chatarrin: 5, dron_vigia: 1 }, 2.4), o(52, { fumarolo: 2, chatarrin: 3, medico_gris: 2 }, 2.2), o(100, { escudero: 4, alien_casco: 3, platillin: 4, dron_vigia: 2 }, 2), o(152, { chatarrin: 6, dron_vigia: 3, cenizo: 3, grunon: 7, nave: 1 }, 1.3)] },
    { id: 80, mundo: 8, nombre: 'El Mecha Chatarrero', clima: 'tormenta_electrica', jefe: true, energia: 820, dinero: { primera: 6000, repetir: 1100 }, oleadas: [o(18, { chatarrin: 4, dron_vigia: 2 }, 3), o(55, { chatarrin: 3, cenizo: 2, platillin: 2 }, 2.6), o(110, { jefe_chatarra: 1 }, 1, { fila: 2 }), o(126, { chatarrin: 4, dron_vigia: 2, medico_gris: 2 }, 2.2)] }
  );
  C.NIVELES.forEach(n => { if (n.id > 70 && n.id <= 80) n.fuerza = +(2.7 + 0.05 * (n.id - 71)).toFixed(2); });   // un poco por encima del Mundo 7 (2,20 → 2,65)
  Object.assign(C.PRIMERA_VICTORIA_REGALO, { 73: { monster: 'tuerca_1' } });
  C.LOGROS = C.LOGROS.concat([
    { id: 'mundo8', nombre: 'Chatarra reciclada', meta: 1, evento: 'mundo8', tipo: 'logro', premio: { sobre: 'legendario', xp: 650 }, texto: 'Supera el mundo 8.' },
    { id: 'jefe3_80', nombre: 'Mecha desguazado', meta: 1, evento: 'jefe3_80', tipo: 'logro', premio: { sobre: 'legendario' }, texto: 'Derrota al Mecha Chatarrero (nivel 80) con 3 estrellas.' }
  ]);

  // ---------- Evento temporal «Monster infinito»: el modo infinito con un JEFE que cambia cada lunes ----------
  // Para añadir un jefe: una entrada más en esta lista (id de C.ALIENS con su arte en img/aliens/alien_<id>_*). Rotan en orden, una semana cada uno.
  C.JEFES_EVENTO_INFINITO = ['jefe_reina_enjambre', 'jefe_titan_tormenta'];
  C.jefeEventoInfinito = semana => { const L = C.JEFES_EVENTO_INFINITO, w = C.TORRE.numSemana(semana); return L[((w % L.length) + L.length) % L.length]; };
  // Oleada n del evento: la del infinito, pero cada 5 oleadas sale el jefe de la semana (en lugar de Comandante/Nodriza/Leviatán), cada vez más fuerte
  C.oleadaEventoInfinito = (n, jefe) => {
    const o = C.oleadaInfinita(n); if (n % 5) return o;
    for (const k of ['comandante', 'nodriza', 'leviatan']) delete o.aliens[k];
    o.aliens[jefe] = 1; o.fuerza = { [jefe]: +(1 + 0.35 * (n / 5 - 1)).toFixed(2) }; return o;
  };
  C.nivelEventoInfinito = semana => { const jefe = C.jefeEventoInfinito(semana);
    return Object.assign(C.nivelInfinito(), { id: 'infinito', evento: 'monster_infinito', fondo: 'fondo_infinito_destruccion', nombre: 'Monster infinito · ' + C.ALIENS[jefe].nombre.replace(/\s*\(jefe\)\s*$/, ''), jefeEvento: jefe, oleadas: [C.oleadaEventoInfinito(1, jefe)] }); };
  C.MODOS.push({ id: 'monster_infinito', categoria: 'temporal', nombre: 'Monster infinito', icono: 'icono_evento_infinito', texto: 'Oleadas sin fin y, cada 5, el jefe de la semana. El jefe cambia cada lunes.' });

  // ======================= 0.9 · MUNDOS 9 «GLACIAR PRISMA», 10 «LA LUNA» Y 11 «LA NAVE NODRIZA» (FINAL) · MÁS JEFES DEL MONSTER INFINITO =======================
  // Mundo 9: arte final de Camachin (arte-camachin/mundo9, scripts/arte-importar-0.9.py). Mundos 10 y 11 y los jefes Coloso/Devorador: ARTE PROVISIONAL
  // (arte prestado con tinte) hasta que Camachin entregue el suyo; sus IDS son provisionales y están TODOS aquí, en C.IDS_09, para cambiarlos en un solo sitio.
  C.VERSION_PERFIL = 7;   // 7 = mundos 9–11 y el final del juego (perfil.final). Los anteriores se migran solos (logica/progreso.js)
  C.IDS_09 = {
    m10: { monster: 'lunejo', alienA: 'selenita', alienB: 'meteorin', jefe: 'jefe_luna' },
    m11: { monster: 'astro', alienA: 'soldado_nodriza', alienB: 'nanodron', jefe: 'jefe_final' },
    infinito: { coloso: 'jefe_coloso_nodriza', devorador: 'jefe_devorador_mundos' }
  };
  const I10 = C.IDS_09.m10, I11 = C.IDS_09.m11, IINF = C.IDS_09.infinito;
  const A9 = (...pares) => { const r = {}; for (let i = 0; i < pares.length; i += 2) r[pares[i]] = pares[i + 1]; return r; };   // A9('id', n, …) → { id: n } (con ids variables)
  // ---------- Monster nuevos (líneas de 3 etapas) ----------
  // Copo (Camachin, mundo 9): «tipo hielo» → Agua para no tocar la tabla de tipos. Su escarcha frena un poco y el «Aliento helado» frena toda su fila.
  LINEA07('copo', ['Copo', 'Copetón', 'Gran Yeti'], { tipo: 'agua', rol: 'distancia', recarga: 10, cadencia: 1.5, alcance: 9, proyectil: 9, mundoMin: 9, baba: { factor: 0.85, duracion: 1.2 },
    texto: 'Yeti de hielo. Su escarcha frena un poco a los aliens y su «Aliento helado» congela el paso de toda su fila.' },
    i => ({ coste: k3(i, 115, 135, 155), pv: k3(i, 480, 560, 660), danio: k3(i, 26, 32, 40),
      habilidad: { id: 'aliento_helado', nombre: 'Aliento helado', carga: k3(i, 22, 21, 20), efecto: 'lento_carril', factor: k3(i, 0.5, 0.45, 0.4), duracion: k3(i, 3, 3.5, 4),
        texto: 'Frena a todos los aliens de su fila a ' + k3(i, 'la mitad', 'menos de la mitad', 'menos de la mitad') + ' de velocidad durante ' + k3(i, '3', '3,5', '4') + ' s.' } }));
  // Monster del Mundo 10 · Lunejo, conejo lunar (arte final de Camachin, mundo10/LEEME). Camachin lo define «tipo lunar»: en el juego cuenta como tierra (roca lunar).
  // «Polvo de luna» (pasiva): sus disparos atraviesan al primer alien (dan también al de detrás) y hacen +50 % de daño a los blindados.
  LINEA07(I10.monster, ['Lunejo', 'Lunejón', 'Gran Lunejo'], { tipo: 'tierra', rol: 'distancia', recarga: 10, cadencia: 1.6, alcance: 9, proyectil: 7, perfora: 2, antiBlindado: 1.5, proyectilArte: 'lunar', mundoMin: 10,
    texto: 'Conejo lunar. «Polvo de luna»: sus disparos atraviesan al primer alien y hacen +50 % de daño a los blindados (Meteorín, Rey Cráter…).' },
    i => ({ coste: k3(i, 130, 150, 175), pv: k3(i, 460, 540, 640), danio: k3(i, 30, 37, 46),
      habilidad: { id: 'luna_llena', nombre: 'Luna llena', carga: k3(i, 30, 28, 26), efecto: 'dano_suelo', danio: k3(i, 150, 210, 290),
        texto: 'Cae polvo de luna sobre todos los aliens del suelo: ' + k3(i, 150, 210, 290) + ' de daño a cada uno.' } }));
  // Monster del Mundo 11 · Astro, astronauta robot (arte final de Camachin, mundo11/LEEME): eléctrico a distancia, antiaéreo; «Campo de fuerza» protege a los de alrededor
  LINEA07(I11.monster, ['Astrín', 'Astrón', 'Gran Astro'], { tipo: 'electrico', rol: 'distancia', recarga: 11, cadencia: 1.3, alcance: 9, proyectil: 10, mundoMin: 11, antiaereo: 1.4, proyectilArte: 'astro',
    texto: 'Astronauta robot. Dispara rayos que dan fuerte a los voladores y su «Campo de fuerza» protege a los Monster de alrededor.' },
    i => ({ coste: k3(i, 130, 150, 175), pv: k3(i, 500, 590, 690), danio: k3(i, 30, 38, 47),
      habilidad: { id: 'campo_fuerza', nombre: 'Campo de fuerza', carga: k3(i, 26, 24, 22), efecto: 'escudo', factor: k3(i, 0.5, 0.45, 0.4), duracion: k3(i, 5, 6, 7),
        texto: 'Los Monster de alrededor (3×3) reciben ' + k3(i, 'la mitad', 'un 55 % menos', 'un 60 % menos') + ' de daño durante ' + k3(i, 5, 6, 7) + ' s.' } }));
  Object.assign(C.PRIMERA_VICTORIA_REGALO, { 83: { monster: 'copo_1' }, 93: { monster: I10.monster + '_1' }, 103: { monster: I11.monster + '_1' } });
  // ---------- Aliens nuevos ----------
  Object.assign(C.ALIENS, {
    // Mundo 9 (Camachin)
    escarchin: { nombre: 'Escarchín', tipo: 'neutro', pv: 380, vel: 0.26, dps: 18, armadura: 0.1, congela: { primera: 3, cada: 9, duracion: 2, alcance: 1.6 },
      texto: 'Alien de escarcha. Congela 2 s al Monster que tiene delante: mientras está congelado, no ataca.' },
    cristalino: { nombre: 'Cristalino', tipo: 'neutro', pv: 520, vel: 0.2, dps: 14, armadura: 0.2, alcance: 3, reflejaPrimero: { factor: 1 },
      texto: 'Cuerpo de cristal: el primer disparo que recibe rebota contra el Monster que lo lanzó. Dispara cristales a 3 casillas.' },
    jefe_glaciar: { nombre: 'Sierpe de Cristal (jefe)', tipo: 'neutro', pv: 22000, vel: 0.05, dps: 110, armadura: 0.25, jefe: true, alcance: 4,
      sumerge: { primera: 8, cada: 18, duracion: 3 }, invoca: ['escarchin', 'cristalino', 'escarchin'], cadaInvoca: 11,
      texto: 'Se sumerge bajo el hielo (no recibe daño) y sale por otro carril. Escupe cristales y llama a Escarchines y Cristalinos.' },
    // Mundo 10 (provisional)
    [I10.alienA]: { nombre: 'Selenita', tipo: 'neutro', pv: 300, vel: 0.36, dps: 18, saltos: 1, saltaCualquiera: true, saltoMinCol: 1, saltosClima: { clima: 'baja_gravedad', extra: 1 },   // arte final (mundo10)
      texto: 'Con la gravedad de la Luna da saltos enormes: al llegar al primer Monster de su fila, lo salta (con Baja gravedad, salta 2).' },
    [I10.alienB]: { nombre: 'Meteorín', tipo: 'neutro', pv: 560, vel: 0.18, dps: 16, armadura: 0.4, charcoMuerte: { duracion: 6, factor: 0.6, radio: 0, estilo: 'crater' },
      texto: 'Roca espacial blindada (−40 % de daño, salvo «Polvo de luna»). Al caer deja un cráter: el Monster de esa casilla ataca un 40 % más lento durante 6 s.' },
    [I10.jefe]: { nombre: 'Rey Cráter (jefe)', tipo: 'neutro', pv: 28000, vel: 0.05, dps: 120, armadura: 0.4, jefe: true, filasOcupa: 1,   /* Camachin: «tierra, blindado»; los aliens son neutros desde la 0.5 */
      meteoritos: { primera: 6, cada: 12, n: 3, aviso: 1.5, danio: 300, crater: 5, factor: 0.6, anim: 'meteoritos' },
      gravedad: { primera: 10, cada: 18, duracion: 2, filas: 1, anim: 'pisoton' }, invoca: [I10.alienA, I10.alienB, I10.alienA], cadaInvoca: 9,
      texto: 'Rey de roca lunar, blindado. Cada 12 s lanza 3 meteoritos (avisados) sobre tus Monster y deja cráteres; cada 18 s da un pisotón y los Monster de su fila flotan 2 s sin atacar.' },
    // Mundo 11 (arte final de Camachin, mundo11/LEEME; el Nanodrón es el de mundo10)
    [I11.alienA]: { nombre: 'Soldado Nodriza', tipo: 'neutro', pv: 420, vel: 0.24, dps: 22, escudo: 500, escudoRegen: { tras: 4, porSegundo: 60 }, teletransporte: { primera: 5, cada: 9, avance: 1.2 },
      texto: 'Soldado de la nave con escudo de energía. Cada pocos segundos se teletransporta un poco hacia delante (nunca atraviesa a un Monster).' },
    [I11.alienB]: { nombre: 'Nanodrón', tipo: 'neutro', pv: 200, vel: 0.26, dps: 8, vuela: true, curaAliens: { cada: 5, pct: 0.15, radio: 1, filas: 1, anim: 'reparar' },   // arte final (mundo10)
      texto: 'Dron que vuela (solo le dan los que atacan al aire). Cada 5 s repara a los aliens de las casillas vecinas (+15 % de su vida).' },
    [I11.jefe]: { nombre: 'Emperador Nodriza (jefe final)', tipo: 'neutro', pv: 52000, vel: 0.04, dps: 140, armadura: 0.3, jefe: true, filasOcupa: 2, final: true,
      laser: { primera: 7, cada: 9, aviso: 1.8, danio: 420 }, fases: { umbrales: [0.66, 0.33], escudo: 6, invoca: [I11.alienA, I11.alienB, 'escarchin', I10.alienA] },
      invoca: [I11.alienA, I11.alienB, I10.alienB], cadaInvoca: 10, animInvoca: 'invocar',
      texto: 'El jefe final. Barre un carril entero con su láser (avisado antes) y, al perder un tercio y dos tercios de vida, levanta un escudo y llama a su escolta.' },
    // Monster infinito: más jefes en la rotación (provisionales)
    [IINF.coloso]: { nombre: 'Coloso Nodriza (jefe)', tipo: 'neutro',   /* Camachin: «eléctrico» (casco de acero); los aliens son neutros desde la 0.5 */ pv: 21000, vel: 0.05, dps: 80, armadura: 0.15, jefe: true, filasOcupa: 4,
      invoca: ['platillin', 'volador', 'platillin'], invocaGrupo: 3, cadaInvoca: 12, animInvoca: 'invocar',   // arte final de Camachin (jefes-infinito/coloso_nodriza): invocar f4 = mini-ovnis
      tractor: { primera: 9, cada: 15, duracion: 3, anim: 'rayo' },                                         // rayo f2 = rayo tractor 3 s
      texto: 'La nave madre gigante. Cada 12 s suelta 3 mini-ovnis y cada 15 s su rayo tractor levanta 3 s a la defensa más cercana de su carril (no dispara mientras tanto).' },
    [IINF.devorador]: { nombre: 'Devorador de Mundos (jefe)', tipo: 'neutro',   /* Camachin: «tierra»; los aliens son neutros desde la 0.5 */ pv: 17500, vel: 0.05, dps: 75, armadura: 0.15, jefe: true, filasOcupa: 4,
      devora: { primera: 6, cada: 14, alcance: 2, danio: 900, cura: 0.04, casilla: 12, anim: 'morder' },   // morder f2 = se come la casilla de delante
      sumerge: { primera: 10, cada: 14, duracion: 3 },                                                       // sumergirse f7 → otro carril → emerger f7
      texto: 'Gusano colosal: muerde la defensa de delante (900 de daño) y se come la casilla (12 s sin poder poner Monster). Luego se sumerge (no recibe daño) y sale por otro carril.' }
  });
  // ---------- Climas nuevos ----------
  Object.assign(C.CLIMAS, {
    ventisca: { nombre: 'Ventisca', icono: 'clima_ventisca', color: '#DDF2FF', resumen: 'Viento y nieve: los aliens van más lentos y no se ve bien el fondo del campo. El agua pega más y el fuego menos.',
      efectos: { velAliens: 0.85, vision: 6.0, danioTipo: { agua: 1.2, fuego: 0.8 } }, visual: { ventisca: true, oscuro: 0.06 },
      textoVision: 'La ventisca tapa las últimas 3 columnas: los Monster a distancia y de área no ven a los aliens que hay allí, salvo a los que atacan.' },
    hielo: { nombre: 'Hielo', icono: 'clima_hielo', color: '#8FE3FF', resumen: 'Suelo helado: los aliens resbalan y van más rápido, el fuego pega más y de vez en cuando se congela una casilla.',
      efectos: { velAliens: 1.1, danioTipo: { fuego: 1.25 }, congela: { primera: 12, cada: 12, aviso: 1.5, duracion: 3, inmunes: ['fuego'] } }, visual: { hielo: true, oscuro: 0.04 },
      textoCongela: k => 'Cada ' + k.cada + ' s se congela una de tus defensas (se avisa ' + String(k.aviso).replace('.', ',') + ' s antes): no ataca durante ' + k.duracion + ' s. Los Monster de fuego no se congelan.' },
    baja_gravedad: { nombre: 'Baja gravedad', icono: 'clima_baja_gravedad', color: '#C9B8FF', resumen: 'Casi no hay gravedad: los aliens avanzan a saltitos más rápidos, la Selenita salta 2 Monster y lo eléctrico pega más.',
      efectos: { velAliens: 1.1, danioTipo: { electrico: 1.15 } }, visual: { polvo: true, oscuro: 0.18 } },
    meteoritos: { nombre: 'Lluvia de meteoritos', icono: 'clima_meteoritos', color: '#FFB46A', resumen: 'Caen meteoritos (se avisan antes). Los Monster de tierra no reciben daño y cargan su habilidad.',
      efectos: { rayos: { primera: 11, cada: 9, aviso: 1.8, danioAlien: 170, danioMonster: 110, inmunes: ['tierra'], cargaInmune: 25, alAlien: 0.45 } },
      visual: { oscuro: 0.22, meteoros: true, meteoroLuna: true },
      textoRayos: r => 'Cae un meteorito cada ' + r.cada + ' s (se marca la casilla ' + String(r.aviso).replace('.', ',') + ' s antes): ' + r.danioAlien + ' de daño a los aliens y ' + r.danioMonster + ' a tus Monster. Los Monster de tierra no reciben daño y cargan su habilidad.' },
    alarma_roja: { nombre: 'Alarma roja', icono: 'clima_alarma_roja', color: '#FF5A5A', resumen: 'La nave dispara sus torretas láser (se avisan antes). Los eléctricos pegan más y no reciben daño.',
      efectos: { danioTipo: { electrico: 1.2 }, rayos: { primera: 10, cada: 8, aviso: 1.6, danioAlien: 160, danioMonster: 110, inmunes: ['electrico'], cargaInmune: 25, alAlien: 0.4 } },
      visual: { alarma: true, oscuro: 0.16 },
      textoRayos: r => 'Una torreta dispara cada ' + r.cada + ' s (se marca la casilla ' + String(r.aviso).replace('.', ',') + ' s antes): ' + r.danioAlien + ' de daño a los aliens y ' + r.danioMonster + ' a tus Monster. Los eléctricos no reciben daño y cargan su habilidad.' }
  });
  { const t0 = C.textosClima; C.textosClima = id => { const l = t0(id), k = C.CLIMAS[id], cg = k && k.efectos && k.efectos.congela; if (cg) l.push(k.textoCongela ? k.textoCongela(cg) : 'A veces se congela una casilla.'); return l; }; }
  // ---------- Mundos ----------
  C.MUNDOS.push(
    { id: 9, nombre: 'Mundo 9 · Glaciar Prisma', corto: 'Glaciar Prisma', clave: 'glaciar', fondo: 'fondo_mundo_glaciar' },
    { id: 10, nombre: 'Mundo 10 · La Luna', corto: 'La Luna', clave: 'luna', fondo: 'fondo_mundo_luna' },
    { id: 11, nombre: 'Mundo 11 · La Nave nodriza', corto: 'La Nave nodriza', clave: 'nave_nodriza', fondo: 'fondo_mundo_nave_nodriza', final: true }
  );
  C.MUNDOS_PROXIMAMENTE = C.MUNDOS_PROXIMAMENTE.filter(m => !['glaciar', 'luna', 'nave_nodriza'].includes(m.clave));
  const S = I10.alienA, MT = I10.alienB, SO = I11.alienA, NA = I11.alienB;
  C.NIVELES.push(
    // Mundo 9 · Glaciar Prisma (81–90)
    { id: 81, mundo: 9, nombre: 'Aldea nevada', energia: 830, dinero: { primera: 6100, repetir: 1120 }, oleadas: [o(18, { grunon: 4, escarchin: 2 }, 3), o(54, { escarchin: 3, escudero: 2, platillin: 2 }, 2.6), o(100, { escarchin: 4, chatarrin: 2, grunon: 4 }, 2.2), o(146, { escarchin: 5, cristalino: 1, escudero: 3, platillin: 3 }, 1.6)] },
    { id: 82, mundo: 9, nombre: 'Tejados blancos', clima: 'ventisca', energia: 835, dinero: { primera: 6150, repetir: 1130 }, oleadas: [o(16, { escarchin: 3, grunon: 3 }, 2.8), o(52, { cristalino: 2, escarchin: 2, medico_gris: 1 }, 2.6), o(98, { escarchin: 3, dron_vigia: 2, alien_casco: 2 }, 2.2), o(146, { escarchin: 5, cristalino: 2, grunon: 5 }, 1.5)] },
    { id: 83, mundo: 9, nombre: 'El río helado', energia: 845, dinero: { primera: 6200, repetir: 1140 }, oleadas: [o(16, { cristalino: 2, grunon: 4 }, 3), o(52, { escarchin: 3, setoxico: 1, platillin: 2 }, 2.6), unica(96, { escarchin: 4, rapido: 3 }, '¡Avalancha por un carril!'), o(128, { cristalino: 3, chatarrin: 2, escudero: 2 }, 2.1), o(172, { escarchin: 5, cristalino: 3, grunon: 6 }, 1.5)] },
    { id: 84, mundo: 9, nombre: 'Campo de cristales', clima: 'hielo', energia: 855, dinero: { primera: 6250, repetir: 1150 }, oleadas: [o(16, { escarchin: 3, grunon: 3 }, 3), o(52, { cristalino: 2, escarchin: 3, mosquiton: 2 }, 2.6), o(98, { cristalino: 3, fumarolo: 1, alien_bomba: 2 }, 2.2), o(146, { escarchin: 5, cristalino: 3, chatarrin: 2, platillin: 3 }, 1.5)] },
    { id: 85, mundo: 9, nombre: 'Lago helado', clima: 'hielo', energia: 865, dinero: { primera: 6300, repetir: 1160 }, oleadas: [o(16, { escarchin: 4, platillin: 2 }, 2.8), o(52, { cristalino: 3, setoxico: 1, escarchin: 2 }, 2.4), o(100, { dron_vigia: 2, medico_gris: 2, alien_casco: 3 }, 2.1), o(148, { escarchin: 5, cristalino: 3, chatarrin: 2, escudero: 3 }, 1.5)] },
    { id: 86, mundo: 9, nombre: 'Orilla del lago', clima: 'ventisca', energia: 870, dinero: { primera: 6350, repetir: 1170 }, oleadas: [o(16, { cristalino: 3, grunon: 3 }, 2.8), o(52, { escarchin: 3, chupon: 2, medico_gris: 1 }, 2.5), unica(98, { cristalino: 3, escudero: 2 }, '¡Muro de hielo por un carril!'), o(128, { escarchin: 5, fumarolo: 1, platillin: 3 }, 2.1), o(172, { cristalino: 4, escarchin: 4, grunon: 6 }, 1.4)] },
    { id: 87, mundo: 9, nombre: 'Cuevas de hielo', energia: 880, dinero: { primera: 6400, repetir: 1180 }, oleadas: [o(16, { escarchin: 4, mosquiton: 2 }, 2.6), o(52, { cristalino: 3, chatarrin: 2, setoxico: 1 }, 2.4), o(100, { medico_gris: 2, alien_casco: 3, alien_bomba: 2, escarchin: 3 }, 2.1), o(148, { escarchin: 6, cristalino: 3, dron_vigia: 2, grunon: 5 }, 1.4)] },
    { id: 88, mundo: 9, nombre: 'Galería de espejos', clima: 'hielo', energia: 885, dinero: { primera: 6450, repetir: 1190 }, oleadas: [o(16, { grunon: 5, escarchin: 3 }, 2.6), o(52, { cristalino: 4, dron_vigia: 1, chupon: 2 }, 2.4), unica(98, { alien_saltacarril: 3, rapido: 4 }, '¡Estampida sobre el hielo!'), o(128, { escudero: 4, escarchin: 4, enjambre: 3 }, 2), o(176, { escarchin: 6, cristalino: 4, chatarrin: 2, grunon: 6 }, 1.3)] },
    { id: 89, mundo: 9, nombre: 'Acantilados', clima: 'ventisca', energia: 895, dinero: { primera: 6500, repetir: 1200 }, oleadas: [o(16, { escarchin: 5, cristalino: 1 }, 2.4), o(52, { fumarolo: 2, escarchin: 3, chupon: 2 }, 2.3), o(100, { cristalino: 4, medico_gris: 2, alien_casco: 3 }, 2), o(150, { escarchin: 6, cristalino: 4, dron_vigia: 2, escudero: 4 }, 1.3)] },
    { id: 90, mundo: 9, nombre: 'La Sierpe de Cristal', clima: 'ventisca', jefe: true, energia: 910, dinero: { primera: 7000, repetir: 1250 }, oleadas: [o(18, { escarchin: 4, cristalino: 2 }, 3), o(55, { escarchin: 3, chatarrin: 2, platillin: 2 }, 2.6), o(110, { jefe_glaciar: 1 }, 1, { fila: 2 }), o(126, { escarchin: 4, cristalino: 2, medico_gris: 2 }, 2.2)] },
    // Mundo 10 · La Luna (91–100)
    { id: 91, mundo: 10, nombre: 'Mar de la Tranquilidad', energia: 920, dinero: { primera: 7100, repetir: 1280 }, oleadas: [o(18, A9('grunon', 4, S, 2), 3), o(54, A9(S, 3, 'escudero', 2, 'platillin', 2), 2.6), o(100, A9(S, 3, MT, 1, 'escarchin', 2, 'grunon', 3), 2.2), o(146, A9(S, 4, MT, 2, 'escudero', 3, 'platillin', 3), 1.6)] },
    { id: 92, mundo: 10, nombre: 'Cráteres grises', clima: 'baja_gravedad', energia: 925, dinero: { primera: 7150, repetir: 1290 }, oleadas: [o(16, A9(S, 3, 'grunon', 3), 2.8), o(52, A9(MT, 2, S, 2, 'medico_gris', 1), 2.6), o(98, A9(S, 3, 'dron_vigia', 2, 'alien_casco', 2), 2.2), o(146, A9(S, 5, MT, 2, 'grunon', 5), 1.5)] },
    { id: 93, mundo: 10, nombre: 'Base abandonada', energia: 935, dinero: { primera: 7200, repetir: 1300 }, oleadas: [o(16, A9(MT, 2, 'grunon', 4), 3), o(52, A9(S, 3, 'cristalino', 1, 'platillin', 2), 2.6), unica(96, A9(S, 5), '¡Saltos lunares por un carril!'), o(128, A9(MT, 3, 'chatarrin', 2, 'escudero', 2), 2.1), o(172, A9(S, 5, MT, 3, 'grunon', 6), 1.5)] },
    { id: 94, mundo: 10, nombre: 'Lluvia de estrellas', clima: 'meteoritos', energia: 945, dinero: { primera: 7250, repetir: 1310 }, oleadas: [o(16, A9(S, 3, 'grunon', 3), 3), o(52, A9(MT, 2, S, 3, 'mosquiton', 2), 2.6), o(98, A9(MT, 3, 'fumarolo', 1, 'alien_bomba', 2), 2.2), o(146, A9(S, 5, MT, 3, 'escarchin', 2, 'platillin', 3), 1.5)] },
    { id: 95, mundo: 10, nombre: 'Cara oculta', clima: 'baja_gravedad', energia: 955, dinero: { primera: 7300, repetir: 1320 }, oleadas: [o(16, A9(S, 4, 'platillin', 2), 2.8), o(52, A9(MT, 3, 'setoxico', 1, S, 2), 2.4), o(100, A9('dron_vigia', 2, 'medico_gris', 2, 'alien_casco', 3), 2.1), o(148, A9(S, 5, MT, 3, 'cristalino', 2, 'escudero', 3), 1.5)] },
    { id: 96, mundo: 10, nombre: 'Valle de polvo', clima: 'meteoritos', energia: 960, dinero: { primera: 7350, repetir: 1330 }, oleadas: [o(16, A9(MT, 3, 'grunon', 3), 2.8), o(52, A9(S, 3, 'chupon', 2, 'medico_gris', 1), 2.5), unica(98, A9(MT, 3, 'escudero', 2), '¡Rocas por un carril!'), o(128, A9(S, 5, 'fumarolo', 1, 'platillin', 3), 2.1), o(172, A9(MT, 4, S, 4, 'grunon', 6), 1.4)] },
    { id: 97, mundo: 10, nombre: 'Montes lunares', energia: 970, dinero: { primera: 7400, repetir: 1340 }, oleadas: [o(16, A9(S, 4, 'mosquiton', 2), 2.6), o(52, A9(MT, 3, 'chatarrin', 2, 'setoxico', 1), 2.4), o(100, A9('medico_gris', 2, 'alien_casco', 3, 'alien_bomba', 2, S, 3), 2.1), o(148, A9(S, 6, MT, 3, 'dron_vigia', 2, 'grunon', 5), 1.4)] },
    { id: 98, mundo: 10, nombre: 'Antena rota', clima: 'baja_gravedad', energia: 975, dinero: { primera: 7450, repetir: 1350 }, oleadas: [o(16, A9('grunon', 5, S, 3), 2.6), o(52, A9(MT, 4, 'dron_vigia', 1, 'chupon', 2), 2.4), unica(98, A9('alien_saltacarril', 3, S, 4), '¡Estampida lunar!'), o(128, A9('escudero', 4, S, 4, 'enjambre', 3), 2), o(176, A9(S, 6, MT, 4, 'cristalino', 2, 'grunon', 6), 1.3)] },
    { id: 99, mundo: 10, nombre: 'Borde del cráter', clima: 'meteoritos', energia: 985, dinero: { primera: 7500, repetir: 1360 }, oleadas: [o(16, A9(S, 5, MT, 1), 2.4), o(52, A9('fumarolo', 2, S, 3, 'chupon', 2), 2.3), o(100, A9(MT, 4, 'medico_gris', 2, 'alien_casco', 3), 2), o(150, A9(S, 6, MT, 4, 'dron_vigia', 2, 'escudero', 4), 1.3)] },
    { id: 100, mundo: 10, nombre: 'La Reina Lunar', clima: 'baja_gravedad', jefe: true, energia: 1000, dinero: { primera: 8000, repetir: 1400 }, oleadas: [o(18, A9(S, 4, MT, 2), 3), o(55, A9(S, 3, 'escarchin', 2, 'platillin', 2), 2.6), o(110, A9(I10.jefe, 1), 1, { fila: 2 }), o(126, A9(S, 4, MT, 2, 'medico_gris', 2), 2.2)] },
    // Mundo 11 · La Nave nodriza (101–110) · FINAL
    { id: 101, mundo: 11, nombre: 'Muelle de carga', energia: 1010, dinero: { primera: 8100, repetir: 1420 }, oleadas: [o(18, A9('grunon', 4, SO, 2), 3), o(54, A9(SO, 3, NA, 1, 'platillin', 2), 2.6), o(100, A9(SO, 3, S, 2, 'grunon', 4), 2.2), o(146, A9(SO, 4, NA, 2, MT, 2, 'platillin', 3), 1.6)] },
    { id: 102, mundo: 11, nombre: 'Pasillos rojos', clima: 'alarma_roja', energia: 1015, dinero: { primera: 8150, repetir: 1430 }, oleadas: [o(16, A9(SO, 3, 'grunon', 3), 2.8), o(52, A9(NA, 2, SO, 2, 'escarchin', 2), 2.6), o(98, A9(SO, 3, 'dron_vigia', 2, 'alien_casco', 2), 2.2), o(146, A9(SO, 5, NA, 2, S, 3, 'grunon', 4), 1.5)] },
    { id: 103, mundo: 11, nombre: 'Sala de máquinas', clima: 'apagon', energia: 1025, dinero: { primera: 8200, repetir: 1440 }, oleadas: [o(16, A9(NA, 2, 'grunon', 4), 3), o(52, A9(SO, 3, 'cristalino', 1, 'platillin', 2), 2.6), unica(96, A9(SO, 4, 'rapido', 3), '¡Asalto por un pasillo!'), o(128, A9(MT, 3, 'chatarrin', 2, SO, 2), 2.1), o(172, A9(SO, 5, NA, 2, S, 3, 'grunon', 5), 1.5)] },
    { id: 104, mundo: 11, nombre: 'Hangar de platillos', energia: 1035, dinero: { primera: 8250, repetir: 1450 }, oleadas: [o(16, A9(SO, 3, 'platillin', 3), 3), o(52, A9(NA, 2, S, 3, 'mosquiton', 2), 2.6), o(98, A9(SO, 3, 'fumarolo', 1, 'alien_bomba', 2), 2.2), o(146, A9(SO, 5, NA, 2, MT, 3, 'platillin', 3), 1.5)] },
    { id: 105, mundo: 11, nombre: 'Laboratorio', clima: 'alarma_roja', energia: 1045, dinero: { primera: 8300, repetir: 1460 }, oleadas: [o(16, A9(SO, 4, 'platillin', 2), 2.8), o(52, A9(NA, 2, 'setoxico', 1, 'escarchin', 3), 2.4), o(100, A9('dron_vigia', 2, 'medico_gris', 2, SO, 3), 2.1), o(148, A9(SO, 5, NA, 2, 'cristalino', 2, MT, 3), 1.5)] },
    { id: 106, mundo: 11, nombre: 'Celdas de prisioneros', clima: 'apagon', energia: 1050, dinero: { primera: 8350, repetir: 1470 }, oleadas: [o(16, A9(SO, 3, 'grunon', 3), 2.8), o(52, A9(S, 3, 'chupon', 2, NA, 1), 2.5), unica(98, A9(SO, 3, 'escudero', 2), '¡Escuadrón por un pasillo!'), o(128, A9(SO, 4, 'fumarolo', 1, 'platillin', 3), 2.1), o(172, A9(SO, 5, MT, 3, S, 3, 'grunon', 5), 1.4)] },
    { id: 107, mundo: 11, nombre: 'Reactor', clima: 'alarma_roja', energia: 1060, dinero: { primera: 8400, repetir: 1480 }, oleadas: [o(16, A9(SO, 4, 'mosquiton', 2), 2.6), o(52, A9(NA, 2, 'chatarrin', 2, MT, 2), 2.4), o(100, A9('medico_gris', 1, 'alien_casco', 3, 'alien_bomba', 2, SO, 3), 2.1), o(148, A9(SO, 6, NA, 2, 'dron_vigia', 2, S, 4), 1.4)] },
    { id: 108, mundo: 11, nombre: 'Puente de mando', clima: 'apagon', energia: 1065, dinero: { primera: 8450, repetir: 1490 }, oleadas: [o(16, A9('grunon', 5, SO, 3), 2.6), o(52, A9(SO, 3, 'dron_vigia', 1, 'chupon', 2), 2.4), unica(98, A9('alien_saltacarril', 3, S, 4), '¡Abordaje!'), o(128, A9('escudero', 3, SO, 4, 'enjambre', 3), 2), o(176, A9(SO, 6, NA, 2, 'cristalino', 2, MT, 4), 1.3)] },
    { id: 109, mundo: 11, nombre: 'Antesala del trono', clima: 'alarma_roja', energia: 1075, dinero: { primera: 8500, repetir: 1500 }, oleadas: [o(16, A9(SO, 5, NA, 1), 2.4), o(52, A9('fumarolo', 2, SO, 3, 'chupon', 2), 2.3), o(100, A9(MT, 3, 'medico_gris', 1, 'alien_casco', 3, NA, 1), 2), o(150, A9(SO, 6, S, 4, 'dron_vigia', 2, 'escarchin', 3), 1.3)] },
    { id: 110, mundo: 11, nombre: 'El Emperador Nodriza', clima: 'alarma_roja', jefe: true, final: true, energia: 1100, dinero: { primera: 10000, repetir: 1600 }, oleadas: [o(18, A9(SO, 4, NA, 1), 3), o(55, A9(SO, 3, S, 2, 'platillin', 2), 2.6), o(110, A9(I11.jefe, 1), 1, { fila: 2 }), o(126, A9(SO, 4, MT, 2, NA, 1), 2.2)] }
  );
  // Fuerza: sigue la curva del Mundo 8 (2,70 → 3,15)
  // Equilibrio 0.9 (bot humano, tests/equilibrio-09.cjs): Normal ≈ 65–75 % y Difícil ≈ 10–40 % por mundo, como el Mundo 8
  const BASE09 = { 9: 3.2, 10: 3.35, 11: 3.45 }, PASO09 = { 9: 0.05, 10: 0.04, 11: 0.04 };
  C.NIVELES.forEach(n => { if (n.id > 80 && n.id <= 110) { const k = (n.id - 1) % 10; n.fuerza = +((BASE09[n.mundo] + PASO09[n.mundo] * k) * (k === 4 ? 0.85 : 1)).toFixed(2);
    n.fuerzaDificil = +(n.fuerza * ({ 9: 0.95, 10: 0.85, 11: 0.75 })[n.mundo]).toFixed(2);   // Difícil algo más suave en la Luna y la Nave (logica/batalla.js lo usa solo en Difícil)
    if (k === 9) { n.fuerzaAlien = Object.assign({}, n.fuerzaAlien); n.oleadas.forEach(o => { for (const a in o.aliens) if ((C.ALIENS[a] || {}).jefe) n.fuerzaAlien[a] = 0.65; }); } } });
  C.ID_NIVEL_FINAL = 110;
  C.HABILIDADES_GLOBALES.ventisca_global = { nombre: 'Ventisca helada', mundo: 9, desbloqueo: { nivel: 90 }, enfriamiento: 70, primera: 15, efecto: 'lento_tres', factor: 0.5, duracion: 5,
    texto: 'Una ventisca frena a la mitad a todos los aliens de los 3 carriles más peligrosos durante 5 s.' };
  C.LOGROS = C.LOGROS.concat([
    { id: 'mundo9', nombre: 'Rompehielos', meta: 1, evento: 'mundo9', tipo: 'logro', premio: { sobre: 'legendario', xp: 700 }, texto: 'Supera el mundo 9.' },
    { id: 'jefe3_90', nombre: 'Cristal hecho añicos', meta: 1, evento: 'jefe3_90', tipo: 'logro', premio: { sobre: 'legendario' }, texto: 'Derrota a la Sierpe de Cristal (nivel 90) con 3 estrellas.' },
    { id: 'mundo10', nombre: 'Pisada lunar', meta: 1, evento: 'mundo10', tipo: 'logro', premio: { sobre: 'legendario', xp: 750 }, texto: 'Supera el mundo 10.' },
    { id: 'jefe3_100', nombre: 'Eclipse total', meta: 1, evento: 'jefe3_100', tipo: 'logro', premio: { sobre: 'legendario' }, texto: 'Derrota a la Reina Lunar (nivel 100) con 3 estrellas.' },
    { id: 'mundo11', nombre: '¡Planeta salvado!', meta: 1, evento: 'mundo11', tipo: 'logro', premio: { sobre: 'legendario', xp: 1000, nucleos: 50 }, texto: 'Derrota al Emperador Nodriza y termina el juego.' },
    { id: 'jefe3_110', nombre: 'Emperador destronado', meta: 1, evento: 'jefe3_110', tipo: 'logro', premio: { sobre: 'legendario' }, texto: 'Derrota al Emperador Nodriza (nivel 110) con 3 estrellas.' }
  ]);
  // Créditos de la pantalla final
  C.CREDITOS = [
    { titulo: 'Monster vs Aliens', lineas: ['Un juego de KK Digital Studio'] },
    { titulo: 'Idea y dirección', lineas: ['José Carlos Pérez Martínez (Kahkah)'] },
    { titulo: 'Programación', lineas: ['Programator'] },
    { titulo: 'Arte y animación', lineas: ['Camachin'] },
    { titulo: 'Coordinación', lineas: ['Peaky'] },
    { titulo: 'Probadoras de honor', lineas: ['Anabel', 'Peaky (la perrita)'] },
    { titulo: 'Música y sonido', lineas: ['Battle Theme A · cynicmusic (OpenGameArt, CC0)', 'Interface Sounds y Short music jingles · Kenney (CC0)'] },
    { titulo: 'Tecnología', lineas: ['Phaser 3 · Capacitor 7', 'Fuentes Titan One y Fredoka (OFL)'] },
    { titulo: '¡Gracias por jugar!', lineas: ['Los Monster han salvado el planeta. Puedes seguir jugando todos los mundos, la torre y los modos.'] }
  ];
  // Monster infinito: 4 jefes en rotación (uno por semana)
  C.JEFES_EVENTO_INFINITO = ['jefe_reina_enjambre', 'jefe_titan_tormenta', IINF.coloso, IINF.devorador];
  // Arte final de Camachin ya importado (arte-09.js): deja de usar el arte prestado
  if (g.MVA_ARTE09 && g.MVA_ARTE09.aliensCamachin) for (const c of g.MVA_ARTE09.aliensCamachin) if (C.ALIENS[c]) { delete C.ALIENS[c].arte; delete C.ALIENS[c].tinte; delete C.ALIENS[c].filtro; delete C.ALIENS[c].provisional; }

  g.MVA_CONFIG = C;
  if (typeof module !== 'undefined' && module.exports) module.exports = C;
})(typeof window !== 'undefined' ? window : globalThis);
