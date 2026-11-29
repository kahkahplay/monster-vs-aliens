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
    givememoney: { premio: { dinero: 1000 }, texto: '1.000 de oro' }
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
  g.MVA_CONFIG = C;
  if (typeof module !== 'undefined' && module.exports) module.exports = C;
})(typeof window !== 'undefined' ? window : globalThis);
