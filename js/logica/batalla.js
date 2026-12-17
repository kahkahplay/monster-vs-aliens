/* Monster vs Aliens · lógica de la BATALLA (sin DOM ni Phaser: la pinta escena.js y la prueban tests/logica.mjs).
   Cuadrícula de 5 filas × 9 columnas. Posiciones en casillas: la casilla (fila f, columna c) va de x=c a x=c+1; los aliens avanzan
   de derecha (x≈9,8, entrada de la rejilla de Camachin) a izquierda; si uno pasa de LINEA_BASE_X se pierde. Paso fijo de 0,05 s (repetible con la misma semilla).
   MVABatalla.crear({ nivel, mazo, coleccion, semilla, config, dificultad: 'normal'|'dificil', globales: [ids] }) → batalla
     .colocar(id, fila, col) · .puedeColocar(id, fila, col) · .retirar(fila, col) · .recoger(uidOrbe) · .paso(dt) · .sacarEventos()
     .activarHabilidad(uidMonster) · .usarGlobal(id) · .estadoGlobales() · .resumen()
     .estado ('jugando' | 'ganada' | 'perdida') · .energia · .monster · .aliens · .orbes · .proyectiles · .recargas
   Fotogramas de evento (arte de Camachin): cada acción empieza con su animación y el efecto llega «evento/fps» segundos después.
   0.5: aliens neutros (×1) con «contra» (pegan más a una clase de Monster), dificultad, habilidades globales, eventos de oleada
   (todos por un carril, avisados), aliens con casco/escudo/cambio de carril/bomba/vuelo que dispara/médico y jefes con portales,
   siega y excavación; Monster con baba, perforación, reflejo, dos carriles, aura que frena, cura por modos, espinas y trampa de chicle. */
(function (g) {
  'use strict';
  const PASO = 0.05;
  function multiplicador(C, tipoAtaca, tipoDefiende) { const f = C.TABLA_TIPOS[tipoAtaca]; return f && f[tipoDefiende] !== undefined ? f[tipoDefiende] : 1; }

  function crear(op) {
    const C = op.config || g.MVA_CONFIG, N = op.nivel, Azar = (op.azar || g.KKAzar).crear(op.semilla === undefined ? 1 : op.semilla);
    if (!N || !Array.isArray(N.oleadas)) throw new Error('Nivel no válido');
    const mazo = (op.mazo || []).filter(id => C.MONSTER[id]);
    const coleccion = op.coleccion || {};
    const DIF0 = (C.DIFICULTAD || {})[op.dificultad] || (C.DIFICULTAD || {}).normal || { vida: 1, danio: 1, oro: 1 };
    // 0.8.1 · C.AJUSTE_DIFICULTAD (un solo sitio): vida, daño, separación, cantidad de aliens y energía inicial (mundos, torre e infinito; jefes incluidos)
    const AJ = ((C.AJUSTE_DIFICULTAD || {})[(C.DIFICULTAD || {})[op.dificultad] ? op.dificultad : 'normal']) || {}, ajV = AJ.vida || 1, ajD = AJ.danio || 1, ajS = AJ.separacion || 1, ajC = AJ.cantidad || 1;
    const DIF = Object.assign({}, DIF0, { vida: (DIF0.vida || 1) * ajV, danio: (DIF0.danio || 1) * ajD, vidaJefe: (DIF0.vidaJefe || DIF0.vida || 1) * ajV, danioJefe: (DIF0.danioJefe || DIF0.danio || 1) * ajD, energiaInicial: (DIF0.energiaInicial || 1) * (AJ.energiaInicial || 1) });
    const nivelDe = id => Math.max(1, Math.min(C.NIVEL_MAX, ((coleccion[id] || {}).nivel) || 1));
    const MJ = typeof C.MEJORA_POR_NIVEL === 'number' ? { pv: C.MEJORA_POR_NIVEL, danio: C.MEJORA_POR_NIVEL, otros: C.MEJORA_POR_NIVEL } : C.MEJORA_POR_NIVEL;
    const mult = (id, campo = 'otros') => 1 + (MJ[campo] || 0) * (nivelDe(id) - 1);
    let uid = 0; const eventos = [], pendientes = [];
    const despues = (retraso, fn) => { if (retraso > 0) pendientes.push({ t: B.tiempo + retraso, fn }); else fn(); };
    const ev = e => { eventos.push(e); if (eventos.length > 2000) eventos.splice(0, eventos.length - 2000); };
    const B = {
      nivel: N, mazo, tiempo: 0, energia: Math.round((N.energia !== undefined ? N.energia : C.ENERGIA.inicial) * (DIF.energiaInicial || 1)), estado: 'jugando',
      monster: [], aliens: [], casillasComidas: [], proyectiles: [], orbes: [], recargas: {}, matados: 0, perdidos: 0, colocados: 0, energiaRecogida: 0,
      oleadaActual: 0, totalOleadas: N.oleadas.length, proximaCaida: C.ENERGIA.primeraCaida, oleadaInfinita: N.infinito ? 1 : 0, habilidadesUsadas: 0,
      dificultad: (C.DIFICULTAD || {})[op.dificultad] ? op.dificultad : 'normal', globales: {}, globalesUsadas: 0, caidos: [], cascos: 0, escudos: 0, retirados: 0, jefesMuertos: 0
    };
    mazo.forEach(id => { B.recargas[id] = 0; });
    // 0.6 · Clima del nivel (C.CLIMAS): efectos genéricos (velAliens, danioTipo, vision, generaCada, rayos). op.clima lo fuerza (pruebas); null = sin clima.
    let climaId = op.clima !== undefined ? (op.clima && C.CLIMAS && C.CLIMAS[op.clima] ? op.clima : null) : (C.climaDe ? C.climaDe(N) : null);
    let CL = climaId ? C.CLIMAS[climaId] : null, EF = (CL && CL.efectos) || {};
    const AzarClima = (op.azar || g.KKAzar).crear(((op.semilla === undefined ? 1 : +op.semilla || 1) * 31 + 7) >>> 0);   // azar aparte: el clima no cambia las oleadas
    B.clima = climaId; B.climaPausa = 0; B.rayos = 0;
    // 0.7 · zonas en el suelo: claros de luz (Farolillo), casillas en llamas (Magmito/Gólem) y charcos tóxicos (Setóxico)
    B.claros = []; B.fuegos = []; B.charcos = [];
    function enClaro(fila, x) { const c = Math.floor(x); return B.claros.some(k => Math.abs(fila - k.fila) <= k.radio && Math.abs(c - k.col) <= k.radio); }
    B.enClaro = enClaro;
    const fuegoEn = (fila, col) => B.fuegos.find(f => f.fila === fila && f.col === col);
    const enCharco = m => B.charcos.find(k => k.fila === m.fila && m.col >= k.c0 && m.col <= k.c1);
    const climaActivo = () => !!CL && B.climaPausa <= 0;
    const ef = k => (climaActivo() ? EF[k] : undefined);
    const factorClima = tipo => { const dt = ef('danioTipo'); return tipo && dt && dt[tipo] ? dt[tipo] : 1; };
    let tRayo = EF.rayos ? EF.rayos.primera || EF.rayos.cada : Infinity;
    let tCongelaC = EF.congela ? EF.congela.primera || EF.congela.cada : Infinity;   // 0.9 · clima Hielo
    // 0.8 · el clima puede cambiar en plena batalla (Titán Tormenta del evento Monster infinito); null = despejado
    function cambiarClima(id) {
      const nuevo = id && C.CLIMAS && C.CLIMAS[id] ? id : null; if (nuevo === climaId) return;
      climaId = nuevo; CL = nuevo ? C.CLIMAS[nuevo] : null; EF = (CL && CL.efectos) || {}; B.clima = climaId; B.climaPausa = 0;
      tRayo = EF.rayos ? B.tiempo + (EF.rayos.primera || EF.rayos.cada) : Infinity; tCongelaC = EF.congela ? B.tiempo + (EF.congela.primera || EF.congela.cada) : Infinity; ev({ tipo: 'clima_cambia', id: climaId });
    }
    // Habilidades globales elegidas (máx. C.GLOBALES_MAX)
    const HG = C.HABILIDADES_GLOBALES || {};
    (op.globales || []).filter((id, i, a) => HG[id] && a.indexOf(id) === i).slice(0, C.GLOBALES_MAX || 3).forEach(id => {
      const h = HG[id]; B.globales[id] = { cd: h.primera || 0, usos: 0, max: h.usos || 0, pasiva: !!h.pasiva };
    });
    // Programa de apariciones: cada oleada se baraja y reparte en carriles al azar (con semilla). fila 'unica' = todos por un mismo carril.
    const programa = [], avisos = [];
    // 0.5.1: en Difícil, oleada extra al final (copia de la última al C.DIFICULTAD.dificil.oleadaExtra.factor, sin jefes)
    const OLEADAS = N.oleadas.slice();
    if (DIF.oleadaExtra && !N.infinito && OLEADAS.length) {
      const u = OLEADAS[OLEADAS.length - 1], al = {};
      for (const [clase, n] of Object.entries(u.aliens)) if (C.ALIENS[clase] && !C.ALIENS[clase].jefe) { const k = Math.max(1, Math.round(n * DIF.oleadaExtra.factor)); al[clase] = k; }
      if (Object.keys(al).length) OLEADAS.push({ t: u.t + (DIF.oleadaExtra.dt || 30), aliens: al, cada: Math.max(1.2, u.cada || 2), extra: true, aviso: '¡Oleada extra de Difícil!' });
    }
    B.totalOleadas = OLEADAS.length; B.oleadas = OLEADAS;
    // 0.8.1 · +cantidad de aliens por oleada (ceil sobre el total de no-jefes; no se añaden jefes extra)
    function aliensDeOleada(o) {
      const jefes = [], tropa = [];
      for (const [clase, n] of Object.entries(o.aliens || {})) {
        for (let k = 0; k < n; k++) (C.ALIENS[clase] && C.ALIENS[clase].jefe ? jefes : tropa).push(clase);
      }
      const objetivo = Math.ceil(tropa.length * ajC);
      if (tropa.length && objetivo > tropa.length) for (let i = tropa.length; i < objetivo; i++) tropa.push(tropa[i % tropa.length]);
      return tropa.concat(jefes);
    }
    OLEADAS.forEach((o, i) => {
      const lista = aliensDeOleada(o);
      const filaUnica = o.fila === 'unica' ? Azar.entero(0, C.FILAS - 1) : null;
      if (o.aviso) avisos.push({ t: Math.max(0, o.t - 3), texto: o.aviso, fila: filaUnica !== null ? filaUnica : (typeof o.fila === 'number' ? o.fila : null), oleada: i });
      Azar.barajar(lista).forEach((clase, k) => programa.push({ t: o.t + k * (o.cada || 0) * (DIF.densidad || 1) * ajS, clase, fuerza: (o.fuerza || {})[clase], fila: filaUnica !== null ? filaUnica : typeof o.fila === 'number' ? o.fila : Azar.entero(0, C.FILAS - 1), oleada: i }));
    });
    programa.sort((a, b) => a.t - b.t || a.oleada - b.oleada);
    B.totalAliens = programa.length; let iProg = 0, iAviso = 0;

    const cubre = (m, f) => m.fila === f || (m.dosCarriles && m.fila + 1 === f);
    const monsterEn = (f, c) => B.monster.find(m => m.col === c && cubre(m, f));
    const enFila = (a, f) => Math.abs(a.fila - f) <= (a.filasOcupa || 0);
    const enFilasDe = (a, m) => enFila(a, m.fila) || (m.dosCarriles && enFila(a, m.fila + 1));
    function nuevoAlien(clase, fila, x, fuerza) {
      const d = C.ALIENS[clase]; if (!d) return null;
      const fv = d.jefe && DIF.vidaJefe ? DIF.vidaJefe : DIF.vida, fd = d.jefe && DIF.danioJefe ? DIF.danioJefe : DIF.danio;
      const pv = Math.round(d.pv * fv * ((op.dificultad === 'dificil' && N.fuerzaDificil) || N.fuerza || 1) * ((N.fuerzaAlien || {})[clase] || 1) * (fuerza || 1));
      const a = { uid: ++uid, clase, tipo: d.tipo, fila, x: x === undefined ? C.ENTRADA_ALIEN_X : x, pv, pvMax: pv, vel: d.vel, velBase: d.vel, dps: (d.dps || 0) * fd, armadura: d.armadura || 0,
        vuela: !!d.vuela, jefe: !!d.jefe, filasOcupa: d.filasOcupa || 0, tSuelta: d.cadaSuelta || 0, tInvoca: d.cadaInvoca || 0, iInvoca: 0, comiendo: null,
        saltos: (d.saltos || 0) + (d.saltosClima && climaId === d.saltosClima.clima ? d.saltosClima.extra : 0), regen: d.regen || 0, veneno: d.veneno || 0, alcance: d.alcance || 0, lentoT: 0, lentoF: 1, auraF: 1, pegadoT: 0,
        casco: d.casco ? Math.round(d.casco * DIF.vida) : 0, escudo: d.escudo ? Math.round(d.escudo * DIF.vida) : 0, escudoMax: d.escudo ? Math.round(d.escudo * DIF.vida) : 0, sinGolpe: 0,
        tCambio: d.cambiaCarril ? d.cambiaCarril.cada : 0, tCura: d.curaAliens ? d.curaAliens.cada : 0, tPegado: 0, avisoBomba: false,
        tPortal: d.portales ? d.portales.cada : 0, tSiega: d.siega ? d.siega.cada : 0, tExcava: d.excava ? d.excava.cada : 0, bajoTierra: 0, contra: d.contra || null,
        // 0.8 · Reina Enjambre, huevo, Titán Tormenta, Dron Vigía, Mecha Chatarrero y Chatarrín
        tHuevo: d.reina ? d.reina.primerHuevo : 0, tAbre: d.reina ? d.reina.primeraAbre : 0, abiertoT: 0, tEclosion: d.eclosiona ? d.eclosiona.tras : 0,
        tClima: d.titan ? d.titan.primera : 0, iClima: 0, tRayoJ: d.titan ? d.titan.rayo.primera : 0, tMarca: d.marca ? d.marca.primera : 0,
        tEscF: d.escudoFrontal ? d.escudoFrontal.primera : 0, escudoFrontalT: 0, tLanza: d.lanza ? d.lanza.primera : 0, rearmandoT: 0, rearmado: false,
        // 0.9 · Escarchín, Cristalino, Sierpe de Cristal, Reina Lunar, Soldado Nodriza, Emperador Nodriza y Devorador de Mundos
        tCongela: d.congela ? d.congela.primera : 0, tSumerge: d.sumerge ? d.sumerge.primera : 0, sumergidoT: 0, tGrav: d.gravedad ? d.gravedad.primera : 0,
        tTele: d.teletransporte ? d.teletransporte.primera : 0, tLaser: d.laser ? d.laser.primera : 0, faseI: 0, tDevora: d.devora ? d.devora.primera : 0, reflejado: false, tTractor: d.tractor ? d.tractor.primera : 0, tMeteo: d.meteoritos ? d.meteoritos.primera : 0 };
      B.aliens.push(a); ev({ tipo: 'aparece', uid: a.uid, clase, fila, x: a.x, jefe: a.jefe });
      return a;
    }
    function danarAlien(a, danio, tipo, extra = {}) {
      if (a.pv <= 0) return 0;
      if (a.bajoTierra > 0 || a.rearmandoT > 0) { if (!extra.silencioso) ev({ tipo: 'inmune', uid: a.uid }); return 0; }
      const dA0 = C.ALIENS[a.clase] || {};
      // 0.8 · Reina Enjambre: solo recibe daño con el abdomen abierto · Mecha Chatarrero: el escudo frontal para todo (lo quita el «Imán» de Tuerca)
      if ((dA0.reina && !(a.abiertoT > 0)) || a.escudoFrontalT > 0) { if (!extra.silencioso) ev({ tipo: 'inmune', uid: a.uid }); return 0; }
      // 0.9 · Cristalino: el primer disparo que recibe rebota contra el Monster que lo lanzó
      if (dA0.reflejaPrimero && !a.reflejado && extra.proyectil) { a.reflejado = true; const tir = B.monster.find(m => m.uid === extra.proyectil.de);
        ev({ tipo: 'refleja', uid: a.uid, objetivo: tir ? tir.uid : null, fila: a.fila, x: a.x, anim: 'reflejar' });
        if (tir && vivo(tir)) { tir.pv -= danio * (dA0.reflejaPrimero.factor || 1); tir.sinGolpe = 0; if (tir.pv <= 0) matarMonster(tir); } return 0; }
      let d = danio * multiplicador(C, tipo, a.tipo) * (1 - a.armadura) * factorClima(tipo);
      if (a.vuela && extra.antiaereo) d *= extra.antiaereo;
      if (extra.antiBlindado && a.armadura > 0) d *= extra.antiBlindado;   // 0.9 · Lunejo «Polvo de luna»: +50 % a los blindados
      d = Math.max(extra.silencioso ? 0 : 1, d); a.sinGolpe = 0;
      const dA = C.ALIENS[a.clase] || {};
      if (a.escudo > 0 && dA.escudoCeniza && extra.rompeCeniza) { a.escudo = 0; B.escudos++; ev({ tipo: 'escudo_roto', uid: a.uid }); }   // 0.7 · Geyserín rompe el escudo de ceniza de un golpe
      if (a.escudo > 0) { let fe = dA.escudoCeniza ? (tipo === 'agua' ? dA.escudoCeniza.agua : dA.escudoCeniza.otros) : 1; if (extra.rompe) fe *= extra.rompe;   // 0.7 · Cenizo (el agua lo rompe) y Pedernal (×2,5 a escudos)
        const x = Math.min(a.escudo, d * fe); a.escudo -= x; d -= x / fe; if (a.escudo <= 0) { a.escudo = 0; B.escudos++; ev({ tipo: 'escudo_roto', uid: a.uid }); } }
      if (a.casco > 0 && d > 0) { const x = Math.min(a.casco, d); a.casco -= x; d -= x; if (a.casco <= 0) { a.casco = 0; B.cascos++; ev({ tipo: 'casco_roto', uid: a.uid }); } }
      a.pv -= d;
      // 0.9 · Emperador Nodriza: al bajar de cada umbral de vida levanta un escudo (no recibe daño) y llama a su escolta
      if (dA.fases && a.pv > 0) { const F = dA.fases; while (a.faseI < F.umbrales.length && a.pv <= a.pvMax * F.umbrales[a.faseI]) { a.faseI++; a.escudoFrontalT = F.escudo;
        ev({ tipo: 'fase', uid: a.uid, fase: a.faseI + 1, escudo: F.escudo }); ev({ tipo: 'escudo_frontal', uid: a.uid, activo: true });
        const fA = a.fila, xA = a.x; F.invoca.forEach((cl, k) => despues(0.3 + k * 0.4, () => { if (a.pv > 0) nuevoAlien(cl, (fA + k * 2) % C.FILAS, Math.min(C.COLUMNAS - 0.2, xA + 0.4)); })); } }
      // 0.7 · Gólem de Magma: al bajar del umbral se parte en dos (el jefe cuenta como derrotado)
      if (dA.parteEn && !a.partido && a.pv > 0 && a.pv <= a.pvMax * dA.parteEn.umbral) {
        a.partido = true; const fs = [a.fila - 1, a.fila + 1].map(f => Math.max(0, Math.min(C.FILAS - 1, f)));
        ev({ tipo: 'parte', uid: a.uid, fila: a.fila, x: a.x, clase: dA.parteEn.clase });
        const xP = a.x, retP = C.retrasoEvento && C.archivoAlien ? C.retrasoEvento(C.archivoAlien(a.clase) + '_division') || 0 : 0;   // los Magmitos salen en el fotograma de evento de «división»
        despues(retP, () => { for (let k = 0; k < (dA.parteEn.n || 2); k++) nuevoAlien(dA.parteEn.clase, fs[k % 2], xP + 0.1 * k); });
        a.pv = 0; B.matados++; if (a.jefe) B.jefesMuertos++; ev({ tipo: 'muere', uid: a.uid, clase: a.clase, fila: a.fila, x: a.x, parte: true }); return d;
      }
      if (!extra.silencioso) ev({ tipo: 'golpe', uid: a.uid, danio: Math.round(d), eficacia: multiplicador(C, tipo, a.tipo), tipoAtaque: tipo });
      if (a.pv <= 0 && dA.rearma && !a.rearmado) {   // 0.8 · Chatarrín: la 1.ª vez que cae se rearma (fotograma de evento de «rearmarse») y vuelve con media vida
        a.rearmado = true; a.pv = 1; a.comiendo = null; a.rearmandoT = Math.max(0.3, C.retrasoEvento(C.archivoAlien(a.clase) + '_rearmarse') || 0.6); ev({ tipo: 'rearma', uid: a.uid }); return d; }
      if (a.pv <= 0) { a.pv = 0; B.matados++; if (a.jefe) B.jefesMuertos++; ev({ tipo: 'muere', uid: a.uid, clase: a.clase, fila: a.fila, x: a.x });
        if (dA.titan) cambiarClima(null);   // 0.8 · al caer el Titán Tormenta se despeja
        const sm = dA.sueltaAlMorir; if (sm && sm.n) for (let k = 0; k < sm.n; k++) nuevoAlien(sm.clase, a.fila, a.x + (k ? 0.25 : 0));
        const ch = dA.charcoMuerte; if (ch && a.x < C.COLUMNAS) { const c = Math.max(0, Math.min(C.COLUMNAS - 1, Math.floor(a.x))), k = { fila: a.fila, c0: c - (ch.radio || 0), c1: c + (ch.radio || 0), t: ch.duracion, factor: ch.factor };
          B.charcos.push(k); ev({ tipo: 'charco_toxico', fila: k.fila, c0: k.c0, c1: k.c1, duracion: k.t, estilo: ch.estilo }); } }
      return d;
    }
    function nuevoOrbe(x, fila, valor, origen) { const o = { uid: ++uid, x, fila, valor, vida: C.ENERGIA.duracionOrbe, origen }; B.orbes.push(o); ev({ tipo: 'orbe', uid: o.uid, x, fila, valor, origen }); return o; }
    // Daño de un alien a un Monster (por segundo × dt): «contra» su clase, escudos de habilidad y reflejo/espinas del Monster
    function morder(a, m, dpsBase, dt) {
      if (m.caidoT > 0) return 0;
      const dA = C.ALIENS[a.clase] || {}, dM0 = C.MONSTER[m.id] || {};
      const k = ((a.contra && a.contra[m.rol]) || 1) * (dA.fuego && dM0.inmuneFuego ? 0.5 : 1) * (m.marcaT > 0 ? (m.marcaF || 1.25) : 1), danio = dpsBase * dt * multiplicador(C, a.tipo, m.tipo) * k * (m.escudoF || 1);
      m.pv -= danio; m.sinGolpe = 0;
      if (dA.robaVida && a.pv > 0) a.pv = Math.min(a.pvMax, a.pv + danio * dA.robaVida);   // 0.7 · Chupón
      const d = dM0;
      if (d.refleja && danio > 0) danarAlien(a, danio * d.refleja, m.tipo, { silencioso: true });
      if (d.espinas) { danarAlien(a, d.espinas * mult(m.id) * dt, m.tipo, { silencioso: true }); m.tEsp = (m.tEsp || 0) - dt; if (m.tEsp <= 0) { m.tEsp = 1.2; ev({ tipo: 'espinas', uid: m.uid, alien: a.uid }); } }   // solo visual (cada 1,2 s)
      if (m.pv <= 0) matarMonster(m);
      return danio;
    }
    // 0.9 · Monster aturdido (congelado por Escarchín o el Hielo, o flotando sin gravedad): no ataca, no genera y no carga, pero sigue cortando el paso
    function aturdir(m, dur, motivo) { if (!B.monster.includes(m) || m.caidoT > 0) return; const nuevo = !(m.aturdidoT > 0); m.aturdidoT = Math.max(m.aturdidoT || 0, dur);
      ev({ tipo: 'aturde', uid: m.uid, fila: m.fila, col: m.col, duracion: dur, motivo, nuevo }); }
    function matarMonster(m) {
      if (!B.monster.includes(m)) return;
      const dR = (C.MONSTER[m.id] || {}).renace;   // 0.7 · Salamandrín: «Renacer de ceniza» (una vez por batalla)
      if (dR && !m.renacido) { m.renacido = true; m.pv = 1; m.caidoT = dR.tras || 2; m.noBloquea = true; m.carga = 0;
        for (const a of B.aliens) if (a.comiendo === m.uid) a.comiendo = null; ev({ tipo: 'renace_cae', uid: m.uid }); return; }
      B.monster.splice(B.monster.indexOf(m), 1); if (!m.emergencia) { B.perdidos++; B.caidos.push({ id: m.id, fila: m.fila, col: m.col }); }
      for (const a of B.aliens) if (a.comiendo === m.uid) a.comiendo = null;
      ev({ tipo: 'muere_monster', uid: m.uid, id: m.id });
    }

    function puedeColocar(id, fila, col) {
      if (B.estado !== 'jugando') return 'fin';
      if (!mazo.includes(id)) return 'no_mazo';
      if (!(fila >= 0 && fila < C.FILAS && col >= 0 && col < C.COLUMNAS) || fila % 1 || col % 1) return 'fuera';
      if (monsterEn(fila, col)) return 'ocupada';
      if (B.casillasComidas.some(k => k.fila === fila && k.col === col)) return 'comida';   // 0.9 · casilla que se ha comido el Devorador de Mundos
      if (C.MONSTER[id].dosCarriles && (fila + 1 >= C.FILAS || monsterEn(fila + 1, col))) return 'dos_carriles';
      if (B.recargas[id] > 0) return 'recarga';
      if (B.energia < C.MONSTER[id].coste) return 'energia';
      return null;
    }
    function crearMonster(id, fila, col, pvFrac = 1) {
      const d = C.MONSTER[id], k = mult(id, 'pv'), pvMax = Math.round(d.pv * k);
      const m = { uid: ++uid, id, tipo: d.tipo, rol: d.rol, fila, col, nivel: nivelDe(id), pv: Math.round(pvMax * pvFrac), pvMax, dosCarriles: !!d.dosCarriles, noBloquea: !!d.noBloquea,
        sinGolpe: 0, tAtaque: d.rol === 'cuerpo' ? 0 : 0.4, tGenera: d.genera ? (d.primeraGenera || d.cadaGenera) : 0, tCura: d.cura ? d.cadencia : 0, tPega: 0,
        carga: 0, cargaMax: 100, escudoT: 0, escudoF: 1, venenoT: 0, venenoDps: 0 };
      B.monster.push(m); return m;
    }
    function colocar(id, fila, col) {
      const motivo = puedeColocar(id, fila, col); if (motivo) return { ok: false, motivo };
      const d = C.MONSTER[id]; B.energia -= d.coste; B.recargas[id] = d.recarga;
      const m = crearMonster(id, fila, col); B.colocados++; ev({ tipo: 'coloca', uid: m.uid, id, fila, col, dosCarriles: m.dosCarriles });
      return { ok: true, monster: m };
    }
    function retirar(fila, col) {
      const m = monsterEn(fila, col); if (!m || B.estado !== 'jugando') return false;
      B.monster.splice(B.monster.indexOf(m), 1); B.retirados++;
      for (const a of B.aliens) if (a.comiendo === m.uid) a.comiendo = null;
      ev({ tipo: 'retira', uid: m.uid }); return true;
    }
    function recoger(uidOrbe) {
      const i = B.orbes.findIndex(o => o.uid === uidOrbe); if (i < 0) return 0;
      const o = B.orbes.splice(i, 1)[0]; B.energia = Math.min(C.ENERGIA.maximo, B.energia + o.valor); B.energiaRecogida += o.valor;
      ev({ tipo: 'recoge', uid: o.uid, valor: o.valor }); return o.valor;
    }
    const vivo = m => B.monster.includes(m);
    const objetivoDelante = (m, alcance, incluyeVoladores, vision, sinHumo) => {
      let mejor = null;
      for (const a of B.aliens) {
        if (a.pv <= 0 || !enFilasDe(a, m) || (a.vuela && !incluyeVoladores) || a.bajoTierra > 0) continue;
        if (sinHumo && B.humo && B.humo.includes(a.fila)) continue;   // 0.7 · cortina de humo de Fumarolo
        if (vision !== undefined && a.x > vision && !a.comiendo && !a.dispara && !enClaro(a.fila, a.x)) continue;   // 0.6 · niebla: los de distancia y área no ven dentro (salvo a los que atacan a un Monster)
        const dx = a.x - (m.col + 0.5);
        if (dx < -0.6 || dx > alcance || a.x > C.COLUMNAS + 0.1) continue;
        if (!mejor || a.x < mejor.x) mejor = a;
      }
      return mejor;
    };
    const lentificar = (a, factor, dur) => { a.lentoF = Math.min(a.lentoT > 0 ? a.lentoF : 1, factor); a.lentoT = Math.max(a.lentoT, dur); };
    // Carriles ordenados por «peligro» (vida de aliens en el campo)
    const filasPorPeligro = () => [0, 1, 2, 3, 4].map(f => ({ f, v: B.aliens.filter(a => a.pv > 0 && enFila(a, f) && a.x < C.COLUMNAS + 0.5).reduce((s, a) => s + a.pv + a.escudo + a.casco, 0) })).sort((x, y) => y.v - x.v || x.f - y.f);
    // Daño que recibiría un alien en un carril (para el Saltacarril): ataque por segundo de los Monster de ese carril que tiene delante
    const peligroCarril = (f, x) => B.monster.filter(m => cubre(m, f) && m.col + 0.5 < x).reduce((s, m) => { const d = C.MONSTER[m.id]; return s + (d.danio ? d.danio / (d.cadencia || 1) : 0) + (d.espinas || 0) * 0.5 + (d.aura ? 6 : 0); }, 0);

    function pasoFijo(dt) {
      B.tiempo += dt;
      // 0) Acciones que esperaban a su fotograma de evento
      for (let i = B.casillasComidas.length - 1; i >= 0; i--) if (B.casillasComidas[i].hasta <= B.tiempo) { const k = B.casillasComidas.splice(i, 1)[0]; ev({ tipo: 'casilla_libre', fila: k.fila, col: k.col }); }   // 0.9 · Devorador
      for (let i = 0; i < pendientes.length;) { if (pendientes[i].t <= B.tiempo + 1e-9) { const p = pendientes.splice(i, 1)[0]; p.fn(); if (B.estado !== 'jugando') return; } else i++; }
      // 1) Energía del cielo, caducidad de orbes, recargas y enfriamiento de las habilidades globales
      if (B.tiempo >= B.proximaCaida) { B.proximaCaida += C.ENERGIA.caidaCada; nuevoOrbe(Azar.entero(0, C.COLUMNAS - 1) + 0.5, Azar.entero(0, C.FILAS - 1), C.ENERGIA.valorCaida, 'cielo'); }
      for (let i = B.orbes.length - 1; i >= 0; i--) { const o = B.orbes[i]; o.vida -= dt; if (o.vida <= 0) { B.orbes.splice(i, 1); ev({ tipo: 'orbe_fin', uid: o.uid }); } }
      for (const id in B.recargas) if (B.recargas[id] > 0) B.recargas[id] = Math.max(0, B.recargas[id] - dt);
      for (const id in B.globales) if (B.globales[id].cd > 0) B.globales[id].cd = Math.max(0, B.globales[id].cd - dt);
      // 1b) 0.6 · Clima: «Claro de sol» lo quita unos segundos; en tormenta caen rayos (avisados) cada pocos segundos
      if (B.climaPausa > 0) { B.climaPausa = Math.max(0, B.climaPausa - dt); if (B.climaPausa <= 0) ev({ tipo: 'clima_vuelve', id: climaId }); }
      if (EF.rayos && B.tiempo >= tRayo) { tRayo += EF.rayos.cada; if (climaActivo() && B.aliens.some(a => a.pv > 0 && a.x < C.COLUMNAS)) avisarRayo(EF.rayos); }
      // 0.9 · Hielo: cada cierto tiempo se congela una defensa al azar (avisada; los de fuego no se congelan)
      if (EF.congela && B.tiempo >= tCongelaC) { const K = EF.congela; tCongelaC = B.tiempo + K.cada; if (climaActivo() && B.aliens.some(a => a.pv > 0 && a.x < C.COLUMNAS)) {
        const cand = B.monster.filter(m => !(m.caidoT > 0) && !(m.aturdidoT > 0) && !m.emergencia && !(K.inmunes || []).includes(m.tipo));
        if (cand.length) { const m = cand[Math.floor(AzarClima.siguiente() * cand.length) % cand.length]; ev({ tipo: 'congela_aviso', uid: m.uid, fila: m.fila, col: m.col, aviso: K.aviso });
          despues(K.aviso, () => { if (climaActivo()) aturdir(m, K.duracion, 'hielo'); }); } } }
      // 2) Avisos de eventos especiales y apariciones
      while (iAviso < avisos.length && avisos[iAviso].t <= B.tiempo) { const a = avisos[iAviso++]; ev({ tipo: 'aviso', texto: a.texto, fila: a.fila }); }
      while (iProg < programa.length && programa[iProg].t <= B.tiempo) {
        const p = programa[iProg++];
        if (p.oleada + 1 > B.oleadaActual) { B.oleadaActual = p.oleada + 1; ev({ tipo: 'oleada', n: B.oleadaActual, total: B.totalOleadas, final: B.oleadaActual === B.totalOleadas }); }
        nuevoAlien(p.clase, p.fila, undefined, p.fuerza);
      }
      // 0.7 · zonas en el suelo
      for (const L of [B.claros, B.fuegos, B.charcos]) for (let i = L.length - 1; i >= 0; i--) { L[i].t -= dt; if (L[i].t <= 0) { const z = L.splice(i, 1)[0]; if (L === B.fuegos) ev({ tipo: 'fuego_fin', fila: z.fila, col: z.col }); } }
      // 0.7 · Fumarolo: cortina de humo en su fila (los de distancia no pueden apuntar ahí)
      B.humo = []; for (const a of B.aliens) if (a.pv > 0 && a.x < C.COLUMNAS && (C.ALIENS[a.clase] || {}).humo) for (let f = a.fila - (a.filasOcupa || 0); f <= a.fila + (a.filasOcupa || 0); f++) if (!B.humo.includes(f)) B.humo.push(f);
      // 3) Monster
      for (const m of [...B.monster]) {
        if (!vivo(m)) continue;
        const d = C.MONSTER[m.id], k = mult(m.id);
        if (m.caidoT > 0) { m.caidoT -= dt; if (m.caidoT <= 0) { m.caidoT = 0; m.pv = Math.round(m.pvMax * (d.renace.vida || 0.5)); m.noBloquea = !!d.noBloquea; ev({ tipo: 'renace', uid: m.uid }); } continue; }
        if (m.aturdidoT > 0) { m.aturdidoT -= dt; if (m.aturdidoT <= 0) { m.aturdidoT = 0; ev({ tipo: 'aturde_fin', uid: m.uid }); } else { m.sinGolpe += dt; continue; } }   // 0.9
        if (m.vence && B.tiempo >= m.vence) { B.monster.splice(B.monster.indexOf(m), 1); for (const a of B.aliens) if (a.comiendo === m.uid) a.comiendo = null; ev({ tipo: 'retira', uid: m.uid, vence: true }); continue; }
        if (d.habilidad && !m.sinHabilidad) { const seg = d.habilidad.carga || 30; m.carga = Math.min(100, (m.carga || 0) + 100 * dt / seg); }
        if (m.escudoT > 0) { m.escudoT -= dt; if (m.escudoT <= 0) m.escudoF = 1; }
        if (m.marcaT > 0) { m.marcaT -= dt; if (m.marcaT <= 0) ev({ tipo: 'marca_fin', uid: m.uid }); }   // 0.8 · marca del Dron Vigía
        if (B.fuegos.length && !d.inmuneFuego) { const f = fuegoEn(m.fila, m.col); if (f) { m.pv -= f.dps * dt * (m.escudoF || 1); m.sinGolpe = 0; if (m.pv <= 0) { matarMonster(m); continue; } } }
        if (m.venenoT > 0) { m.venenoT -= dt; m.pv -= (m.venenoDps || 0) * dt; if (m.pv <= 0) { matarMonster(m); continue; } }
        // Regeneración de los muros (C.REGENERACION): tras unos segundos sin golpes recuperan un % de su vida máxima por segundo
        const R = C.REGENERACION; m.sinGolpe += dt;
        if (R && !m.emergencia && R.roles.includes(d.rol) && m.pv < m.pvMax && m.sinGolpe >= R.pausaTrasGolpe) m.pv = Math.min(m.pvMax, m.pv + m.pvMax * R.porSegundo * dt);
        if (d.genera) { m.tGenera -= dt; if (m.tGenera <= 0) { m.tGenera += d.cadaGenera * (ef('generaCada') || 1);
          const an = C.ARTE.animaciones['monster_' + m.id + '_energia'] ? 'energia' : 'ataque';   // Voltajo tiene animación propia; Chispín usa «ataque»
          ev({ tipo: 'genera', uid: m.uid, anim: an });
          despues(C.retrasoEvento('monster_' + m.id + '_' + an), () => { if (vivo(m)) nuevoOrbe(m.col + 0.5, m.fila, Math.round(d.genera * k), 'monster'); }); } }
        // Aura (Gelatino): ralentiza a los aliens que tiene delante (no a los que vuelan)
        if (d.aura) for (const a of B.aliens) { if (a.pv <= 0 || a.vuela) continue; const dx = a.x - (m.col + 0.5);
          if (dx >= -0.5 && dx <= d.aura.alcance && (Math.abs(a.fila - m.fila) <= (d.aura.filas || 0) || enFilasDe(a, m))) a.auraF = Math.min(a.auraF, d.aura.factor); }
        // Trampa de chicle: pega al suelo a los aliens que la pisan (y deja charco en la etapa 3)
        if (d.pega) { m.tPega = Math.max(0, m.tPega - dt);
          if (m.tPega <= 0) { const pisan = B.aliens.filter(a => a.pv > 0 && !a.vuela && enFilasDe(a, m) && Math.abs(a.x - (m.col + 0.5)) < 0.55 && a.pegadoT <= 0).slice(0, d.pega.n || 1);
            if (pisan.length) { m.tPega = d.pega.cada || 4; for (const a of pisan) { a.pegadoT = (d.pega.duracion || 2.5) * (a.jefe ? 0.4 : 1); ev({ tipo: 'pega', uid: a.uid, desde: m.uid }); }
              if (d.pega.charco) { for (const a of B.aliens) if (a.pv > 0 && !a.vuela && enFilasDe(a, m)) lentificar(a, d.pega.charco.factor, d.pega.charco.duracion); ev({ tipo: 'charco', fila: m.fila, desde: m.uid }); }
              ev({ tipo: 'ataque', uid: m.uid, anim: 'ataque' }); } } }
        if (d.cura) {
          m.tCura -= dt;
          if (m.tCura <= 0) { m.tCura += d.cadencia; const radio = d.radio || 1, modo = d.curaModo || 'zona';
            let cand = B.monster.filter(o => o.pv < o.pvMax && (modo === 'carril' ? o.fila === m.fila || cubre(o, m.fila) : Math.abs(o.fila - m.fila) <= radio && Math.abs(o.col - m.col) <= radio));
            if (modo === 'uno') cand = cand.sort((x, y) => x.pv / x.pvMax - y.pv / y.pvMax).slice(0, 1);
            for (const o of cand) { o.pv = Math.min(o.pvMax, o.pv + d.cura * k); ev({ tipo: 'cura', uid: o.uid, desde: m.uid }); }
            if (cand.length) ev({ tipo: 'ataque', uid: m.uid, anim: 'ataque' }); }
        }
        if (!d.danio) continue;
        { let vA = 1; const ch = !d.inmuneBarro && B.charcos.length && enCharco(m); if (ch) vA *= ch.factor;   // 0.7 · charco de Setóxico (Musgón es inmune)
          if (d.cadenciaClima && climaActivo() && d.cadenciaClima.climas.includes(climaId)) vA *= d.cadenciaClima.factor;   // Ranazo con lluvia
          m.tAtaque = Math.max(0, m.tAtaque - dt * vA); }
        if (m.tAtaque > 0) continue;
        const aire = C.ATACAN_VOLADORES.includes(d.rol);
        const obj = objetivoDelante(m, d.alcance, aire, (d.rol === 'distancia' || d.rol === 'area') && !(d.inmuneCeniza && climaId === 'ceniza') ? ef('vision') : undefined, d.rol === 'distancia');
        if (!obj) continue;
        m.tAtaque = d.cadencia; ev({ tipo: 'ataque', uid: m.uid, anim: 'ataque', objetivo: obj.uid, tipoAtaque: d.tipo });
        const objUid = obj.uid, x0 = obj.x, f0 = obj.fila;
        despues(C.retrasoEvento('monster_' + m.id + '_ataque'), () => {
          if (!vivo(m)) return;
          const kk = mult(m.id, 'danio');
          if (d.rol === 'distancia') { const fila = enFila(obj, m.fila) || !m.dosCarriles ? m.fila : m.fila + 1;
            const p = { uid: ++uid, fila, x: m.col + 0.5, vel: d.proyectil || 7, danio: d.danio * kk, tipo: d.tipo, antiaereo: d.antiaereo || 0, de: m.uid, perfora: d.perfora || 1, golpeados: [], baba: d.baba || null, rompe: d.rompeEscudos || 0, antiBlindado: d.antiBlindado || 0 };
            B.proyectiles.push(p); ev({ tipo: 'disparo', uid: p.uid, fila: p.fila, x: p.x, tipoAtaque: d.proyectilArte || d.tipo }); }
          else if (d.rol === 'cuerpo' || d.rol === 'muro') {
            let o = B.aliens.find(a => a.uid === objUid && a.pv > 0); if (o && (o.x - (m.col + 0.5) > d.alcance + 0.3)) o = null;
            if (!o) o = objetivoDelante(m, d.alcance, aire);
            if (o) { ev({ tipo: 'golpe_cerca', desde: m.uid, fila: o.fila, x0: m.col + 0.5, x: o.x, tipoAtaque: d.tipo }); danarAlien(o, d.danio * kk, d.tipo);
              // «atraviesa» (Brasor): el chorro también daña a los demás aliens de su carril dentro del alcance
              if (d.atraviesa) for (const a of [...B.aliens]) if (a !== o && a.pv > 0 && enFilasDe(a, m) && (!a.vuela || aire) && a.x - (m.col + 0.5) >= -0.3 && a.x - (m.col + 0.5) <= d.alcance + 0.3) danarAlien(a, d.danio * kk, d.tipo); }
          }
          else if (d.rol === 'area') {
            const o = B.aliens.find(a => a.uid === objUid && a.pv > 0), x = o ? o.x : x0, fila = o ? o.fila : f0;
            ev({ tipo: 'area', x, fila, radio: d.radio, filas: d.filasArea || 0, tipoAtaque: d.tipo, desde: m.uid, x0: m.col + 0.5 });
            for (const a of [...B.aliens]) if (a.pv > 0 && Math.abs(a.x - x) <= d.radio && Math.abs(a.fila - fila) <= (d.filasArea || 0) + (a.filasOcupa || 0)) danarAlien(a, d.danio * kk, d.tipo, { rompeCeniza: d.rompeCeniza });
            if (d.apagaFuego) for (let i = B.fuegos.length - 1; i >= 0; i--) { const f = B.fuegos[i]; if (Math.abs(f.col + 0.5 - x) <= d.radio + 0.5 && Math.abs(f.fila - fila) <= (d.filasArea || 0)) { B.fuegos.splice(i, 1); ev({ tipo: 'fuego_fin', fila: f.fila, col: f.col, apagado: true }); } }
          }
        });
      }
      for (const m of B.monster.filter(x => x.pv <= 0)) matarMonster(m);
      // 4) Proyectiles (dan al primer alien que alcanzan en su carril, voladores incluidos; la baba ralentiza y algunos atraviesan)
      for (let i = B.proyectiles.length - 1; i >= 0; i--) {
        const p = B.proyectiles[i], x0 = p.x; p.x += p.vel * dt; let blanco = null;
        for (const a of B.aliens) { const r = 0.35 + (a.jefe ? 0.4 : 0); if (a.pv > 0 && a.bajoTierra <= 0 && enFila(a, p.fila) && !p.golpeados.includes(a.uid) && a.x >= x0 - r && a.x <= p.x + r && (!blanco || a.x < blanco.x)) blanco = a; }
        // 0.6 · Brumoso: puede esquivar el disparo (más con niebla); el proyectil sigue de largo
        const dB = blanco && C.ALIENS[blanco.clase]; let pEsq = dB && dB.esquiva ? ((climaActivo() && dB.esquivaClima && dB.esquivaClima[climaId]) || dB.esquiva) : 0;
        if (pEsq && B.claros.length) { const tir = B.monster.find(m => m.uid === p.de);   // 0.7 · Luz del claro: dentro no se esquiva y los aliados de dentro afinan la puntería
          if (enClaro(blanco.fila, blanco.x)) pEsq = 0; else if (tir) { const k = B.claros.find(c => Math.abs(tir.fila - c.fila) <= c.radio && Math.abs(tir.col - c.col) <= c.radio); if (k) pEsq = Math.max(0, pEsq - (k.precision || 0)); } }
        if (blanco && pEsq && AzarClima.siguiente() < pEsq) { p.golpeados.push(blanco.uid); ev({ tipo: 'esquiva', uid: blanco.uid }); continue; }
        if (blanco) { danarAlien(blanco, p.danio, p.tipo, { antiaereo: p.antiaereo, rompe: p.rompe, proyectil: p, antiBlindado: p.antiBlindado }); if (p.baba) ev({ tipo: 'baba', uid: blanco.uid }); if (p.baba && blanco.pv > 0) lentificar(blanco, p.baba.factor, p.baba.duracion);
          p.golpeados.push(blanco.uid); if (p.golpeados.length >= p.perfora) { B.proyectiles.splice(i, 1); ev({ tipo: 'impacto', uid: p.uid }); } }
        else if (p.x > C.COLUMNAS + 1) { B.proyectiles.splice(i, 1); ev({ tipo: 'impacto', uid: p.uid, fallo: true }); }
      }
      // 5) Aliens: avanzan o se comen al Monster que les corta el paso
      for (const a of B.aliens) {
        if (a.pv <= 0) continue;
        const d = C.ALIENS[a.clase];
        if (a.lentoT > 0) { a.lentoT -= dt; if (a.lentoT <= 0) a.lentoF = 1; }
        if (a.pegadoT > 0) a.pegadoT = Math.max(0, a.pegadoT - dt);
        a.vel = a.velBase * (a.lentoT > 0 ? a.lentoF : 1) * (a.auraF || 1) * (a.pegadoT > 0 ? 0 : 1) * (ef('velAliens') || 1); a.auraF = 1;
        if (a.regen && a.pv < a.pvMax) a.pv = Math.min(a.pvMax, a.pv + a.regen * dt);
        // 0.6 · Lodoso / Hidra: con lluvia o tormenta se curan solos
        if (d.regenClima && climaActivo() && d.regenClima.climas.includes(climaId) && a.pv < a.pvMax) a.pv = Math.min(a.pvMax, a.pv + d.regenClima.porSegundo * DIF.vida * dt);
        // Escudo de energía (Escudero): se recarga si lleva un rato sin recibir golpes
        a.sinGolpe += dt;
        if (d.escudoRegen && a.escudoMax && a.escudo < a.escudoMax && a.sinGolpe >= d.escudoRegen.tras) { const antes = a.escudo; a.escudo = Math.min(a.escudoMax, a.escudo + d.escudoRegen.porSegundo * dt); if (antes <= 0 && a.escudo > 0) ev({ tipo: 'escudo_vuelve', uid: a.uid }); }
        // Médico Gris: cura a los aliens cercanos
        if (d.curaAliens) { a.tCura -= dt; if (a.tCura <= 0) { a.tCura += d.curaAliens.cada; let alguno = false; if (d.curaAliens.anim && B.aliens.some(o => o !== a && o.pv > 0 && o.pv < o.pvMax && Math.abs(o.fila - a.fila) <= d.curaAliens.filas && Math.abs(o.x - a.x) <= d.curaAliens.radio && !(d.curaAliens.pct && o.jefe))) ev({ tipo: 'ataque', uid: a.uid, anim: d.curaAliens.anim });
          for (const o of B.aliens) if (o !== a && o.pv > 0 && o.pv < o.pvMax && Math.abs(o.fila - a.fila) <= d.curaAliens.filas && Math.abs(o.x - a.x) <= d.curaAliens.radio && !(d.curaAliens.pct && o.jefe)) { o.pv = Math.min(o.pvMax, o.pv + (d.curaAliens.pct ? o.pvMax * d.curaAliens.pct : d.curaAliens.cantidad * DIF.vida)); alguno = true; ev({ tipo: 'cura_alien', uid: o.uid, desde: a.uid }); }
          if (alguno) ev({ tipo: 'ataque', uid: a.uid, anim: 'ataque' }); } }
        // ---------- 0.8 ----------
        if (a.rearmandoT > 0) { a.rearmandoT -= dt; if (a.rearmandoT <= 0) { a.rearmandoT = 0; a.pv = Math.round(a.pvMax * (d.rearma.vida || 0.5)); ev({ tipo: 'rearmado', uid: a.uid }); } continue; }
        const retA = an => C.retrasoEvento(C.archivoAlien(a.clase) + '_' + an) || 0;
        if (d.eclosiona) { a.tEclosion -= dt; if (a.tEclosion <= 0) {   // huevo de la Reina: si nadie lo rompe a tiempo, sale un alien
          const clase = Azar.elegir(d.eclosiona.clases), fila = a.fila, x = a.x; a.pv = 0; ev({ tipo: 'muere', uid: a.uid, clase: a.clase, fila, x, eclosion: true });
          despues(retA('eclosion'), () => nuevoAlien(clase, fila, x)); continue; } }
        if (d.reina && a.x < C.COLUMNAS) { const R = d.reina;
          if (a.abiertoT > 0) { a.abiertoT -= dt; if (a.abiertoT <= 0) { a.abiertoT = 0; ev({ tipo: 'abdomen', uid: a.uid, abierto: false }); } }
          else { a.tAbre -= dt; if (a.tAbre <= 0) { a.tAbre = R.cadaAbre; a.abiertoT = R.abierto; ev({ tipo: 'abdomen', uid: a.uid, abierto: true }); } }
          a.tHuevo -= dt; if (a.tHuevo <= 0) { a.tHuevo = R.cadaHuevo; ev({ tipo: 'pone_huevo', uid: a.uid, anim: 'poner_huevo' });
            despues(retA('poner_huevo'), () => { if (a.pv <= 0) return;
              // El huevo sale en un carril vecino: si naciera delante en el suyo, tapa todos los disparos y la Reina no recibe daño ni cuando abre el abdomen (la oleada 5 no acaba).
              const filas = [a.fila - 1, a.fila + 1].filter(f => f >= 0 && f < C.FILAS);
              const fila = filas.length ? filas[(a.uid + B.aliens.length) % filas.length] : a.fila;
              const x = filas.length ? a.x : Math.min(C.COLUMNAS - 0.2, a.x + 0.8);
              nuevoAlien(R.huevo, fila, Math.max(1.2, x)); }); } }
        if (d.titan && a.x < C.COLUMNAS) { const T = d.titan;
          a.tClima -= dt; if (a.tClima <= 0) { a.tClima = T.cada; const id = T.climas[a.iClima++ % T.climas.length]; ev({ tipo: 'invoca_clima', uid: a.uid, anim: 'invocar_clima', clima: id });
            despues(retA('invocar_clima'), () => { if (a.pv > 0) cambiarClima(id); }); }
          a.tRayoJ -= dt; if (a.tRayoJ <= 0) { a.tRayoJ = T.rayo.cada; const cand = B.monster.filter(m => !(m.caidoT > 0));
            const obj = cand.length ? (cand.filter(m => m.fila === a.fila).sort((x, y) => y.col - x.col)[0] || Azar.elegir(cand)) : null;
            if (obj) { ev({ tipo: 'ataque', uid: a.uid, anim: 'rayo' }); despues(retA('rayo'), () => { if (a.pv > 0 && vivo(obj)) { ev({ tipo: 'rayo_titan', uid: a.uid, objetivo: obj.uid, fila: obj.fila, col: obj.col }); morder(a, obj, T.rayo.danio * (DIF.danioJefe || DIF.danio), 1); } }); } } }
        if (d.marca && a.x < C.COLUMNAS) { a.tMarca -= dt; if (a.tMarca <= 0) { a.tMarca = d.marca.cada;   // Dron Vigía: marca una defensa (+25 % de daño recibido)
          const cand = B.monster.filter(m => !(m.marcaT > 0) && m.col + 0.5 < a.x); const obj = cand.filter(m => cubre(m, a.fila)).sort((x, y) => y.col - x.col)[0] || cand.sort((x, y) => Math.abs(x.fila - a.fila) - Math.abs(y.fila - a.fila) || y.col - x.col)[0];
          if (obj) { ev({ tipo: 'ataque', uid: a.uid, anim: 'marcar' }); despues(retA('marcar'), () => { if (a.pv > 0 && vivo(obj)) { obj.marcaT = d.marca.duracion; obj.marcaF = d.marca.factor; ev({ tipo: 'marca', uid: obj.uid, desde: a.uid, duracion: d.marca.duracion }); } }); } } }
        if (d.escudoFrontal && a.x < C.COLUMNAS) { const E = d.escudoFrontal;   // Mecha Chatarrero: escudo frontal cada cierto tiempo
          if (a.escudoFrontalT > 0) { a.escudoFrontalT -= dt; if (a.escudoFrontalT <= 0) { a.escudoFrontalT = 0; ev({ tipo: 'escudo_frontal', uid: a.uid, activo: false }); } }
          else { a.tEscF -= dt; if (a.tEscF <= 0) { a.tEscF = E.cada; a.escudoFrontalT = E.duracion; ev({ tipo: 'escudo_frontal', uid: a.uid, activo: true }); } } }
        if (d.lanza && a.x < C.COLUMNAS) { a.tLanza -= dt; if (a.tLanza <= 0) { a.tLanza = d.lanza.cada;   // Mecha: lanza un coche en parábola a una defensa de su fila o las vecinas
          const cand = B.monster.filter(m => Math.abs(m.fila - a.fila) <= 1 && m.col + 0.5 < a.x && !(m.caidoT > 0)).sort((x, y) => x.col - y.col); const obj = cand[0];
          if (obj) { const fila = obj.fila, col = obj.col; ev({ tipo: 'lanza', uid: a.uid, anim: 'lanzar', fila, col, x: a.x, filaDe: a.fila, vuelo: d.lanza.vuelo || 0.7 });
            despues(retA('lanzar') + (d.lanza.vuelo || 0.7), () => { if (a.pv <= 0) return; ev({ tipo: 'coche', fila, col });
              for (const m of [...B.monster]) if (Math.abs(m.fila - fila) <= (d.lanza.radio || 0) && Math.abs(m.col - col) <= (d.lanza.radio || 0)) morder(a, m, d.lanza.danio * (DIF.danioJefe || DIF.danio), 1); }); } } }
        // ---------- 0.9 ----------
        if (d.sumerge && a.x < C.COLUMNAS) { const SM = d.sumerge;   // Sierpe de Cristal: se sumerge bajo el hielo (no recibe daño) y sale por otro carril
          if (a.sumergidoT > 0) { a.sumergidoT -= dt; a.bajoTierra = Math.max(0.01, a.sumergidoT); a.comiendo = null;
            if (a.sumergidoT <= 0) { a.sumergidoT = 0; a.bajoTierra = 0; const de = a.fila; let nf = Azar.entero(0, C.FILAS - 2); if (nf >= de) nf++; a.fila = nf; ev({ tipo: 'emerge_fila', uid: a.uid, de, a: nf, anim: 'emerger' }); }
            continue; }
          a.tSumerge -= dt; if (a.tSumerge <= 0) { a.tSumerge = SM.cada; ev({ tipo: 'sumerge', uid: a.uid, anim: 'sumergirse' });
            despues(retA('sumergirse'), () => { if (a.pv > 0) { a.sumergidoT = SM.duracion; a.bajoTierra = SM.duracion; a.comiendo = null; ev({ tipo: 'sumergida', uid: a.uid }); } }); } }
        if (d.congela && a.x < C.COLUMNAS) { a.tCongela -= dt; if (a.tCongela <= 0) {   // Escarchín: congela al Monster que tiene delante
          const obj = B.monster.filter(m => cubre(m, a.fila) && !(m.aturdidoT > 0) && !(m.caidoT > 0) && a.x - (m.col + 0.5) >= -0.3 && a.x - (m.col + 0.5) <= d.congela.alcance).sort((x, y) => y.col - x.col)[0];
          if (obj) { a.tCongela = d.congela.cada; ev({ tipo: 'ataque', uid: a.uid, anim: 'congelar' }); despues(retA('congelar'), () => { if (a.pv > 0) aturdir(obj, d.congela.duracion, 'hielo'); }); }
          else a.tCongela = 0.5; } }
        if (d.gravedad && a.x < C.COLUMNAS) { a.tGrav -= dt; if (a.tGrav <= 0) { const G = d.gravedad; a.tGrav = G.cada;   // Reina Lunar: quita la gravedad a 2 carriles
          const f0 = Math.max(0, Math.min(C.FILAS - G.filas, a.fila - Azar.entero(0, G.filas - 1))), filas = Array.from({ length: G.filas }, (_, k) => f0 + k);
          ev({ tipo: 'gravedad', uid: a.uid, filas, duracion: G.duracion, anim: G.anim || 'ataque' });
          despues(retA(G.anim || 'ataque'), () => { if (a.pv <= 0) return; for (const m of [...B.monster]) if (filas.includes(m.fila)) aturdir(m, G.duracion, 'gravedad'); }); } }
        if (d.meteoritos && a.x < C.COLUMNAS) { a.tMeteo -= dt; if (a.tMeteo <= 0) { const MT = d.meteoritos; a.tMeteo = MT.cada;   // Rey Cráter: 3 meteoritos sobre casillas con Monster
          const cand = Azar.barajar(B.monster.filter(m => !(m.caidoT > 0))).slice(0, MT.n || 3); const anM = MT.anim || 'ataque';
          if (cand.length) { ev({ tipo: 'ataque', uid: a.uid, anim: anM });
            despues(retA(anM), () => { if (a.pv <= 0) return; for (const m of cand) { const fila = m.fila, col = m.col; ev({ tipo: 'meteoro_aviso', fila, col, en: MT.aviso });
              despues(MT.aviso, () => { ev({ tipo: 'meteoro', fila, col }); const v = monsterEn(fila, col); if (v && !(v.caidoT > 0)) morder(a, v, MT.danio * (DIF.danioJefe || DIF.danio), 1);
                if (MT.crater) { const k = { fila, c0: col, c1: col, t: MT.crater, factor: MT.factor || 0.6 }; B.charcos.push(k); ev({ tipo: 'charco_toxico', fila, c0: col, c1: col, duracion: MT.crater, estilo: 'crater' }); } }); } }); } } }
        if (d.teletransporte && a.x < C.COLUMNAS - 0.3 && !a.comiendo && a.pegadoT <= 0) { a.tTele -= dt; if (a.tTele <= 0) { a.tTele = d.teletransporte.cada;   // Soldado Nodriza: salto corto hacia delante
          const tope = B.monster.filter(m => !m.noBloquea && cubre(m, a.fila) && m.col + 1 <= a.x).reduce((mx, m) => Math.max(mx, m.col + 1.05), 0.8);
          const nx = Math.max(a.x - d.teletransporte.avance, tope);
          if (nx < a.x - 0.2) { const de = a.x; a.x = nx; ev({ tipo: 'teletransporte', uid: a.uid, de, a: nx, fila: a.fila }); } } }
        if (d.fases && a.escudoFrontalT > 0) { a.escudoFrontalT -= dt; if (a.escudoFrontalT <= 0) { a.escudoFrontalT = 0; ev({ tipo: 'escudo_frontal', uid: a.uid, activo: false }); } }
        if (d.laser && a.x < C.COLUMNAS) { a.tLaser -= dt; if (a.tLaser <= 0) { const LZ = d.laser; a.tLaser = LZ.cada * (a.faseI >= 2 ? 0.75 : 1);   // Emperador Nodriza: láser que barre un carril
          const conM = Array.from({ length: C.FILAS }, (_, f) => f).filter(f => B.monster.some(m => cubre(m, f) && !(m.caidoT > 0)));
          const fila = conM.length ? Azar.elegir(conM) : Azar.entero(0, C.FILAS - 1);
          ev({ tipo: 'laser_aviso', uid: a.uid, fila, aviso: LZ.aviso, anim: 'ataque' });
          despues(LZ.aviso, () => { if (a.pv <= 0) return; ev({ tipo: 'laser', uid: a.uid, fila }); for (const m of [...B.monster]) if (cubre(m, fila)) morder(a, m, LZ.danio * (DIF.danioJefe || DIF.danio), 1); }); } }
        if (d.devora && a.x < C.COLUMNAS) { a.tDevora -= dt; if (a.tDevora <= 0) { const DV = d.devora;   // Devorador de Mundos: se traga a la defensa más cercana que tenga delante
          const obj = B.monster.filter(m => !(m.caidoT > 0) && enFilasDe(a, m) && a.x - (m.col + 0.5) >= -0.3 && a.x - (m.col + 0.5) <= DV.alcance + 1).sort((x, y) => y.col - x.col)[0];
          if (obj) { a.tDevora = DV.cada; const anD = DV.anim || 'ataque'; ev({ tipo: 'ataque', uid: a.uid, anim: anD });
            despues(retA(anD), () => { if (a.pv <= 0 || !B.monster.includes(obj)) return; const fC = obj.fila, cC = obj.col; ev({ tipo: 'devora', uid: a.uid, objetivo: obj.uid, fila: fC, col: cC }); morder(a, obj, DV.danio * (DIF.danioJefe || DIF.danio), 1); a.pv = Math.min(a.pvMax, a.pv + a.pvMax * DV.cura);
              if (DV.casilla && !B.casillasComidas.some(k => k.fila === fC && k.col === cC)) { B.casillasComidas.push({ fila: fC, col: cC, hasta: B.tiempo + DV.casilla }); ev({ tipo: 'casilla_comida', fila: fC, col: cC, duracion: DV.casilla }); } }); }
          else a.tDevora = 1; } }
        if (d.tractor && a.x < C.COLUMNAS) { a.tTractor -= dt; if (a.tTractor <= 0) { const TR = d.tractor;   // 0.9 · Coloso Nodriza: rayo tractor
          const obj = B.monster.filter(m => !(m.caidoT > 0) && !(m.aturdidoT > 0) && enFilasDe(a, m) && m.col + 0.5 < a.x).sort((x, y) => y.col - x.col)[0];
          if (obj) { a.tTractor = TR.cada; ev({ tipo: 'ataque', uid: a.uid, anim: TR.anim || 'ataque' });
            despues(retA(TR.anim || 'ataque'), () => { if (a.pv <= 0 || !B.monster.includes(obj)) return; ev({ tipo: 'tractor', uid: a.uid, objetivo: obj.uid, fila: obj.fila, col: obj.col, duracion: TR.duracion }); aturdir(obj, TR.duracion, 'tractor'); }); }
          else a.tTractor = 1; } }
        // Jefe Agujero: abre un portal y teletransporta a un alien a otro carril (y algo más adelante)
        if (d.portales && a.x < C.COLUMNAS) { a.tPortal -= dt; if (a.tPortal <= 0) { a.tPortal += d.portales.cada;
          const cand = B.aliens.filter(o => o !== a && o.pv > 0 && !o.jefe && o.x < C.COLUMNAS); const o = cand.length ? Azar.elegir(cand) : null;
          if (o) { const de = { fila: o.fila, x: o.x }; let nf = Azar.entero(0, C.FILAS - 2); if (nf >= o.fila) nf++; o.fila = nf; o.x = Math.max(1.2, o.x - 1); o.comiendo = null;
            ev({ tipo: 'portal', uid: o.uid, desde: a.uid, de, a: { fila: o.fila, x: o.x } }); ev({ tipo: 'ataque', uid: a.uid, anim: 'ataque' }); } } }
        // Gran Segador: siega a los Monster que tiene delante en su carril y los vecinos
        if (d.siega && a.x < C.COLUMNAS) { a.tSiega -= dt; if (a.tSiega <= 0) { a.tSiega += d.siega.cada; const vict = B.monster.filter(m => Math.abs(m.fila - a.fila) <= 1 && a.x - (m.col + 0.5) >= -0.3 && a.x - (m.col + 0.5) <= d.siega.alcance);
          ev({ tipo: 'siega', uid: a.uid, fila: a.fila, x: a.x }); ev({ tipo: 'ataque', uid: a.uid, anim: 'ataque' }); for (const m of vict) morder(a, m, d.siega.danio * DIF.danio, 1); } }
        // Topo Taladro: excava (no recibe daño) y sale más adelante, pasando por debajo de los Monster
        if (d.excava && a.x < C.COLUMNAS) {
          if (a.bajoTierra > 0) { a.bajoTierra -= dt; a.x -= d.excava.avance / d.excava.duracion * dt; a.comiendo = null;
            if (a.x <= C.LINEA_BASE_X) { B.estado = 'perdida'; ev({ tipo: 'perdida', uid: a.uid, fila: a.fila }); return; }
            if (a.bajoTierra <= 0) { a.bajoTierra = 0; ev({ tipo: 'emerge', uid: a.uid }); }
            continue; }
          a.tExcava -= dt; if (a.tExcava <= 0) { a.tExcava += d.excava.cada; a.bajoTierra = d.excava.duracion; ev({ tipo: 'excava', uid: a.uid }); continue; }
        }
        // Ya dentro del campo, la nave suelta el mini en el fotograma de evento de su «ataque»; los jefes invocan igual (si mueren antes, no sale)
        if (d.suelta && a.x < C.COLUMNAS) { a.tSuelta -= dt; if (a.tSuelta <= 0) { a.tSuelta += d.cadaSuelta; ev({ tipo: 'suelta', uid: a.uid, anim: 'ataque' });
          despues(C.retrasoEvento('alien_' + a.clase + '_ataque'), () => { if (a.pv > 0) nuevoAlien(d.suelta, a.fila, a.x - 0.2); }); } }
        if (d.invoca && a.x < C.COLUMNAS) { a.tInvoca -= dt; if (a.tInvoca <= 0) { a.tInvoca += d.cadaInvoca; const animI = d.animInvoca || 'ataque', grupo = Array.from({ length: d.invocaGrupo || 1 }, () => ({ clase: d.invoca[a.iInvoca++ % d.invoca.length], fila: Azar.entero(0, C.FILAS - 1) })); ev({ tipo: 'invoca', uid: a.uid, anim: animI });
          despues(C.retrasoEvento(C.archivoAlien ? C.archivoAlien(a.clase) + '_' + animI : 'alien_' + a.clase + '_' + animI), () => { if (a.pv > 0) for (const gI of grupo) nuevoAlien(gI.clase, gI.fila, Math.min(C.COLUMNAS - 0.2, a.x + 0.3)); }); } }
        // Saltacarril: se pasa al carril vecino donde recibiría menos daño
        if (d.cambiaCarril && a.x < C.COLUMNAS - 0.2 && a.pegadoT <= 0) { a.tCambio -= dt; if (a.tCambio <= 0) { a.tCambio += d.cambiaCarril.cada;
          const opciones = [a.fila - 1, a.fila, a.fila + 1].filter(f => f >= 0 && f < C.FILAS).map(f => ({ f, p: peligroCarril(f, a.x) - (f === a.fila ? 0.01 : 0) })).sort((x, y) => x.p - y.p);
          if (opciones[0].f !== a.fila) { const de = a.fila; a.fila = opciones[0].f; a.comiendo = null; ev({ tipo: 'cambia_carril', uid: a.uid, de, a: a.fila }); } } }
        if (d.dejaFuego && !a.vuela && a.x < C.COLUMNAS && a.x > 0) { const col = Math.floor(a.x), f = fuegoEn(a.fila, col);   // 0.7 · Magmito: fuego en la casilla que pisa
          if (f) f.t = Math.max(f.t, d.dejaFuego.duracion); else { B.fuegos.push({ fila: a.fila, col, t: d.dejaFuego.duracion, dps: d.dejaFuego.dps * DIF.danio }); ev({ tipo: 'fuego', fila: a.fila, col, duracion: d.dejaFuego.duracion }); } }
        let bloqueo = null;
        if (!a.vuela) for (const m of B.monster) if (!m.noBloquea && cubre(m, a.fila) && a.x - 0.4 <= m.col + 1 && a.x >= m.col + 0.3) { bloqueo = m; break; }
        // Platillín: dispara de pasada al Monster de su carril sin pararse
        if (d.disparaVolando) { const obj = B.monster.filter(m => cubre(m, a.fila) && a.x - (m.col + 0.5) <= d.disparaVolando.alcance && a.x - (m.col + 0.5) > 0).sort((x, y) => y.col - x.col)[0];
          if (obj) { if (a.dispara !== obj.uid) { a.dispara = obj.uid; ev({ tipo: 'escupe', uid: a.uid, objetivo: obj.uid }); } morder(a, obj, d.disparaVolando.dps * DIF.danio, dt); } else a.dispara = null; }
        // Escupidor: se para a distancia y dispara al Monster más cercano del carril
        if (d.alcance && !bloqueo && (d.alcance < 3 || a.x <= C.COLUMNAS - 0.5)) {   // 0.9 · los de alcance largo (Cristalino, Sierpe) entran en el tablero antes de disparar
          const objetivos = B.monster.filter(m => cubre(m, a.fila) && a.x - (m.col + 0.5) <= d.alcance && a.x - (m.col + 0.5) > 0);
          if (objetivos.length) {
            const obj = objetivos.sort((x, y) => y.col - x.col)[0];
            if (a.comiendo !== obj.uid) { a.comiendo = obj.uid; ev({ tipo: 'escupe', uid: a.uid, objetivo: obj.uid }); }
            morder(a, obj, a.dps, dt); if (!vivo(obj)) a.comiendo = null;
            continue;
          }
        }
        if (bloqueo && a.saltos > 0 && (bloqueo.rol === 'muro' || d.saltaCualquiera) && !(d.saltoMinCol && bloqueo.col < d.saltoMinCol)) {   // Saltarín: solo muros · 0.7 Mosquitón (vuela bajo): el primero que encuentre
          a.saltos--; a.x = bloqueo.col - 0.15; a.comiendo = null; ev({ tipo: 'salta', uid: a.uid, sobre: bloqueo.uid });
          if (a.x <= C.LINEA_BASE_X) { B.estado = 'perdida'; ev({ tipo: 'perdida', uid: a.uid, fila: a.fila }); return; }
          continue;
        }
        if (bloqueo) {
          if (a.comiendo !== bloqueo.uid) { a.comiendo = bloqueo.uid; a.tPegado = 0; ev({ tipo: 'muerde', uid: a.uid, objetivo: bloqueo.uid }); }
          if (a.veneno) { bloqueo.venenoT = Math.max(bloqueo.venenoT || 0, 3); bloqueo.venenoDps = a.veneno; }
          morder(a, bloqueo, a.dps, dt);
          if (a.pv > 0 && d.bomba) { a.tPegado += dt;
            if (!a.avisoBomba && a.tPegado >= d.bomba.aviso) { a.avisoBomba = true; ev({ tipo: 'bomba_aviso', uid: a.uid }); }
            if (a.tPegado >= d.bomba.tras) { const cx = bloqueo.col, cf = bloqueo.fila;
              for (const m of [...B.monster]) if (Math.abs(m.fila - cf) <= d.bomba.radio && Math.abs(m.col - cx) <= d.bomba.radio) morder(a, m, d.bomba.danio * DIF.danio, 1);
              a.pv = 0; ev({ tipo: 'explota', uid: a.uid, fila: cf, col: cx }); ev({ tipo: 'muere', uid: a.uid, clase: a.clase, fila: a.fila, x: a.x, explota: true }); continue; } }
          if (!vivo(bloqueo)) a.comiendo = null;
        } else {
          if (a.comiendo !== null) { a.comiendo = null; a.tPegado = 0; }
          a.x -= a.vel * dt;
          if (a.x <= C.LINEA_BASE_X) { B.estado = 'perdida'; ev({ tipo: 'perdida', uid: a.uid, fila: a.fila }); return; }
        }
      }
      for (let i = B.aliens.length - 1; i >= 0; i--) if (B.aliens[i].pv <= 0) B.aliens.splice(i, 1);
      // 6) Victoria, siguiente oleada del modo infinito, o adelantar la siguiente si el campo ya está vacío
      if (B.aliens.length === 0 && !pendientes.length) {
        const espera = (C.ESPERA_SIGUIENTE_OLEADA != null ? C.ESPERA_SIGUIENTE_OLEADA : 2.5);
        if (iProg >= programa.length) {
          if (N.infinito) {
            B.oleadaInfinita = (B.oleadaInfinita || 1) + 1;
            const o = N.jefeEvento && C.oleadaEventoInfinito ? C.oleadaEventoInfinito(B.oleadaInfinita, N.jefeEvento) : C.oleadaInfinita(B.oleadaInfinita);
            const lista = aliensDeOleada(o);
            Azar.barajar(lista).forEach((clase, k) => programa.push({ t: B.tiempo + espera + k * (o.cada || 2) * ajS, clase, fuerza: (o.fuerza || {})[clase], fila: Azar.entero(0, C.FILAS - 1), oleada: B.oleadaInfinita - 1 }));
            B.totalOleadas = programa.length; B.totalAliens += lista.length;
            ev({ tipo: 'oleada_infinita', n: B.oleadaInfinita });
          } else { B.estado = 'ganada'; ev({ tipo: 'ganada' }); }
        } else if (iProg > 0) {
          // 0.8.1 · en la campaña el «t» de cada oleada es absoluto desde el inicio; si se limpia pronto, se adelanta la siguiente
          const proximo = programa[iProg].t;
          if (proximo > B.tiempo + espera) {
            const adelanto = proximo - (B.tiempo + espera);
            for (let k = iProg; k < programa.length; k++) programa[k].t -= adelanto;
            for (let k = iAviso; k < avisos.length; k++) avisos[k].t -= adelanto;
          }
        }
      }
    }
    // 0.6 · Rayo de tormenta: elige casilla (casi siempre donde va a estar un alien), la marca «aviso» segundos y cae
    function avisarRayo(R) {
      const vivos = B.aliens.filter(a => a.pv > 0 && a.x < C.COLUMNAS - 0.2 && a.bajoTierra <= 0);
      let fila, x;
      if (vivos.length && AzarClima.siguiente() < (R.alAlien === undefined ? 0.7 : R.alAlien)) { const a = AzarClima.elegir(vivos); fila = a.fila; x = Math.max(0.5, Math.min(C.COLUMNAS - 0.5, a.x - (a.vel || 0) * (R.aviso || 1.5))); }
      else { fila = AzarClima.entero(0, C.FILAS - 1); x = AzarClima.entero(0, C.COLUMNAS - 1) + 0.5; }
      const col = Math.max(0, Math.min(C.COLUMNAS - 1, Math.floor(x)));
      ev({ tipo: 'rayo_aviso', fila, x, col, en: R.aviso || 1.5 });
      despues(R.aviso || 1.5, () => {
        if (!climaActivo()) { ev({ tipo: 'rayo_fin', fila, col }); return; }
        B.rayos++; ev({ tipo: 'rayo', fila, x, col });
        const tocados = []; for (const a of [...B.aliens]) if (a.pv > 0 && a.bajoTierra <= 0 && enFila(a, fila) && Math.abs(a.x - x) <= 0.8) { tocados.push(a); danarAlien(a, R.danioAlien || 150, null); }
        if (R.arcoMetal) for (const t of tocados.filter(a => (C.ALIENS[a.clase] || {}).metal)) {   // 0.8 · tormenta eléctrica: en metal el rayo salta a la casilla vecina
          ev({ tipo: 'rayo_arco', fila: t.fila, x: t.x }); for (const o of [...B.aliens]) if (o !== t && !tocados.includes(o) && o.pv > 0 && enFila(o, t.fila) && Math.abs(o.x - t.x) <= 1.6) danarAlien(o, (R.danioAlien || 150) * (R.arcoMetal || 0.6), null); }
        for (const m of [...B.monster]) if (cubre(m, fila) && m.col === col && !(m.caidoT > 0)) {
          if ((R.inmunes || []).includes(m.tipo)) { m.carga = Math.min(100, (m.carga || 0) + (R.cargaInmune || 0)); ev({ tipo: 'rayo_carga', uid: m.uid }); }
          else { m.pv -= (R.danioMonster || 0) * (m.escudoF || 1); m.sinGolpe = 0; if (m.pv <= 0) matarMonster(m); }
        }
      });
    }
    let resto = 0;
    function paso(dt) {
      if (B.estado !== 'jugando' || !(dt > 0)) return;
      resto += Math.min(dt, 5);
      while (resto >= PASO - 1e-9 && B.estado === 'jugando') { resto -= PASO; pasoFijo(PASO); }
    }
    function sacarEventos() { return eventos.splice(0, eventos.length); }
    function resumen() {
      const oleadas = N.infinito ? (B.oleadaInfinita || 1) : B.oleadaActual;
      return { estado: B.estado, tiempo: Math.round(B.tiempo), matados: B.matados, totalAliens: B.totalAliens, colocados: B.colocados, energiaRecogida: B.energiaRecogida, oleada: B.oleadaActual, oleadas,
        oleadasSuperadas: N.infinito ? Math.max(0, (B.oleadaInfinita || 1) - 1) : (B.estado === 'ganada' ? B.totalOleadas : Math.max(0, B.oleadaActual - 1)),
        perdidos: B.perdidos, habilidades: B.habilidadesUsadas, globales: B.globalesUsadas, cascos: B.cascos, escudos: B.escudos, retirados: B.retirados, jefes: B.jefesMuertos,
        dificultad: B.dificultad, clima: climaId, rayos: B.rayos, dobleRecompensa: !!B.globales.doble_recompensa, infinito: !!N.infinito,
        puntos: N.infinito && C.puntosInfinito ? C.puntosInfinito(oleadas, B.matados, B.tiempo) : 0, estrellas: B.estado === 'ganada' ? C.estrellas(B.perdidos) : 0 };
    }
    const progresoOleadas = () => (programa.length ? iProg / programa.length : 1);
    const tiempoPrimeraOleada = () => (programa[0] ? programa[0].t : 0);

    // Aliens afectados por una habilidad de un Monster: su carril (y los de su segunda fila) ± «filas»
    const enAlcanceFilas = (a, m, filas) => (filas >= 4) || Math.abs(a.fila - m.fila) <= (filas || 0) + (a.filasOcupa || 0) || (m.dosCarriles && Math.abs(a.fila - (m.fila + 1)) <= (filas || 0));
    function aplicarHabilidad(m, h) {
      const tipo = (C.MONSTER[m.id] || {}).tipo || 'agua';
      const dano = (a, cant) => { if (a.pv > 0) danarAlien(a, cant, tipo); };
      if (h.efecto === 'dano_carril') { for (const a of [...B.aliens]) if (a.pv > 0 && enAlcanceFilas(a, m, h.filas)) dano(a, h.danio || 70); ev({ tipo: 'hab_dano', uid: m.uid, modo: 'carril', filas: h.filas || 0 }); }
      else if (h.efecto === 'dano_todos') { for (const a of [...B.aliens]) if (a.pv > 0) dano(a, h.danio || 80); ev({ tipo: 'hab_dano', uid: m.uid, modo: 'todos' }); }
      else if (h.efecto === 'dano_suelo') { for (const a of [...B.aliens]) if (a.pv > 0 && !a.vuela) dano(a, h.danio || 90); ev({ tipo: 'hab_dano', uid: m.uid, modo: 'suelo' }); }
      else if (h.efecto === 'dano_aire') { for (const a of [...B.aliens]) if (a.pv > 0 && (a.vuela || enFila(a, m.fila))) dano(a, h.danio || 100); ev({ tipo: 'hab_dano', uid: m.uid, modo: 'aire' }); }
      else if (h.efecto === 'lento_carril') { for (const a of B.aliens) if (a.pv > 0 && enAlcanceFilas(a, m, h.filas)) lentificar(a, h.factor || 0.5, h.duracion || 4); ev({ tipo: 'hab_lento', uid: m.uid, filas: h.filas || 0 }); }
      else if (h.efecto === 'baba_carril') { for (const a of [...B.aliens]) if (a.pv > 0 && enAlcanceFilas(a, m, h.filas)) { dano(a, h.danio || 60); if (a.pv > 0) lentificar(a, h.factor || 0.5, h.duracion || 4); } ev({ tipo: 'hab_lento', uid: m.uid, filas: h.filas || 0, baba: true }); }
      else if (h.efecto === 'parar_carril') { for (const a of B.aliens) if (a.pv > 0 && enAlcanceFilas(a, m, h.filas)) a.pegadoT = Math.max(a.pegadoT, (h.duracion || 2) * (a.jefe ? 0.5 : 1)); if (h.id === 'muro_obsidiana') ev({ tipo: 'muro_obsidiana', uid: m.uid, fila: m.fila, col: m.col, duracion: h.duracion || 4 }); ev({ tipo: 'hab_lento', uid: m.uid, filas: h.filas || 0, para: true }); }
      else if (h.efecto === 'cura_todos') { for (const o of B.monster) { o.pv = Math.min(o.pvMax, o.pv + o.pvMax * (h.cura || 0.25)); ev({ tipo: 'cura', uid: o.uid, desde: m.uid }); } ev({ tipo: 'hab_cura', uid: m.uid }); }
      else if (h.efecto === 'cura_zona') { for (const o of B.monster) if (Math.abs(o.fila - m.fila) <= (h.radio || 1) && Math.abs(o.col - m.col) <= (h.radio || 1)) { o.pv = Math.min(o.pvMax, o.pv + o.pvMax * (h.cura || 0.3)); ev({ tipo: 'cura', uid: o.uid, desde: m.uid }); } ev({ tipo: 'hab_cura', uid: m.uid }); }
      else if (h.efecto === 'cura_carril') { for (const o of B.monster) if (cubre(o, m.fila) || o.fila === m.fila) { o.pv = Math.min(o.pvMax, o.pv + o.pvMax * (h.cura || 0.4)); ev({ tipo: 'cura', uid: o.uid, desde: m.uid }); } ev({ tipo: 'hab_cura', uid: m.uid }); }
      else if (h.efecto === 'dano_mordedores' || h.efecto === 'picos') {
        for (const a of [...B.aliens]) if (a.pv > 0 && a.comiendo) dano(a, h.danio || 120);
        if (h.efecto === 'picos') for (const o of B.monster) if (Math.abs(o.fila - m.fila) <= 2 && Math.abs(o.col - m.col) <= 1) { o.escudoF = h.factor || 0.4; o.escudoT = h.duracion || 5; }
        ev({ tipo: 'hab_dano', uid: m.uid, modo: 'mordedores' }); }
      else if (h.efecto === 'escudo') { for (const o of B.monster) if (Math.abs(o.fila - m.fila) <= 1 + (m.dosCarriles ? 1 : 0) && Math.abs(o.col - m.col) <= 1) { o.escudoF = h.factor || 0.4; o.escudoT = h.duracion || 5; } ev({ tipo: 'hab_escudo', uid: m.uid, duracion: h.duracion || 5 }); }
      else if (h.efecto === 'energia') { B.energia = Math.min(C.ENERGIA.maximo, B.energia + (h.energia || 50)); ev({ tipo: 'hab_energia', uid: m.uid, valor: h.energia || 50 }); }
      // 0.7 · Farolillo: claro de luz 3×3 · Ranazo: lengüetazo · Geyserín: chorro de vapor
      else if (h.efecto === 'luz_claro') { const k = { fila: m.fila, col: m.col, radio: h.radio || 1, t: h.duracion || 12, precision: h.precision || 0 }; B.claros.push(k); ev({ tipo: 'hab_luz', uid: m.uid, fila: k.fila, col: k.col, radio: k.radio, duracion: k.t }); }
      else if (h.efecto === 'lengua') { const a = B.aliens.filter(o => o.pv > 0 && o.bajoTierra <= 0 && enFila(o, m.fila) && o.x >= m.col - 0.5 && o.x < C.COLUMNAS).sort((x, y) => x.x - y.x)[0];
        if (a) { const de = a.x; dano(a, h.danio || 60); a.x = Math.min(C.COLUMNAS - 0.3, a.x + (h.empuje || 1) * (a.jefe ? 0.5 : 1)); a.comiendo = null; ev({ tipo: 'hab_lengua', uid: m.uid, objetivo: a.uid, de, a: a.x, fila: a.fila }); }
        else ev({ tipo: 'hab_lengua', uid: m.uid, objetivo: null }); }
      else if (h.efecto === 'iman') iman(m, h);
      else if (h.efecto === 'apagar_fuego') { const n = B.fuegos.length; for (const f of B.fuegos) ev({ tipo: 'fuego_fin', fila: f.fila, col: f.col, apagado: true }); B.fuegos = [];
        for (const a of [...B.aliens]) if (a.pv > 0) { if (h.rompeCeniza && a.escudo > 0 && (C.ALIENS[a.clase] || {}).escudoCeniza) { a.escudo = 0; B.escudos++; ev({ tipo: 'escudo_roto', uid: a.uid }); } dano(a, h.danio || 100); } ev({ tipo: 'hab_dano', uid: m.uid, modo: 'todos', apagados: n }); }
    }
    // 0.8 · Tuerca «Imán»: quita escudos (y el escudo frontal del Mecha) a los aliens de su fila y repara la defensa más dañada de al lado
    function iman(m, h) {
      let quitados = 0; for (const a of B.aliens) if (a.pv > 0 && enFila(a, m.fila) && a.x < C.COLUMNAS + 0.2) {
        if (a.escudoFrontalT > 0) { a.escudoFrontalT = 0; ev({ tipo: 'escudo_frontal', uid: a.uid, activo: false, iman: true }); quitados++; }
        if (a.escudo > 0) { a.escudo = 0; B.escudos++; ev({ tipo: 'escudo_roto', uid: a.uid }); quitados++; } }
      const cerca = B.monster.filter(o => Math.abs(o.fila - m.fila) <= 1 && Math.abs(o.col - m.col) <= 1 && o.pv < o.pvMax).sort((x, y) => x.pv / x.pvMax - y.pv / y.pvMax)[0];
      if (cerca) { cerca.pv = Math.min(cerca.pvMax, cerca.pv + (h.cura || 300)); ev({ tipo: 'cura', uid: cerca.uid, desde: m.uid }); }
      ev({ tipo: 'hab_iman', uid: m.uid, fila: m.fila, quitados, reparado: cerca ? cerca.uid : null });
    }
    function activarHabilidad(uidM) {
      const m = B.monster.find(x => x.uid === uidM); if (!m) return { ok: false, motivo: 'no' };
      const h = C.habilidadEnNivel ? C.habilidadEnNivel(m.id, m.nivel) : (C.MONSTER[m.id] || {}).habilidad; if (!h) return { ok: false, motivo: 'sin' };
      if (B.estado !== 'jugando') return { ok: false, motivo: 'fin' };
      if ((m.carga || 0) < 100) return { ok: false, motivo: 'carga' };
      m.carga = 0; B.habilidadesUsadas++; ev({ tipo: 'habilidad', uid: m.uid, id: m.id, hab: h.id, nombre: h.nombre });
      aplicarHabilidad(m, h);
      return { ok: true, hab: h };
    }
    // ---------- Habilidades globales ----------
    function estadoGlobales() {
      return Object.entries(B.globales).map(([id, s]) => { const h = HG[id]; const agotada = !!(s.max && s.usos >= s.max);
        return { id, nombre: h.nombre, cd: s.cd, enfriamiento: h.enfriamiento || 0, usos: s.usos, max: s.max, pasiva: s.pasiva, agotada, lista: !s.pasiva && !agotada && s.cd <= 0 && B.estado === 'jugando' }; });
    }
    // Casilla para el Muro de emergencia: carril con más aliens (si no hay, el central) y la columna libre más adelantada por detrás del primer alien
    function muroEmergencia(h) {
      const arte = C.MONSTER[h.arte] ? h.arte : Object.keys(C.MONSTER).find(id => C.MONSTER[id].rol === 'muro');
      const orden = B.aliens.some(a => a.pv > 0 && !a.vuela) ? filasPorPeligro().map(x => x.f) : [2, 1, 3, 0, 4];
      for (const f of orden) {
        const xs = B.aliens.filter(a => a.pv > 0 && !a.vuela && enFila(a, f) && a.x < C.COLUMNAS + 0.5).map(a => a.x);
        const tope = Math.min(C.COLUMNAS - 2, xs.length ? Math.floor(Math.min(...xs) - 0.6) : C.COLUMNAS - 3);
        for (let c = tope; c >= 1; c--) if (!monsterEn(f, c)) {
          const m = crearMonster(arte, f, c); m.emergencia = true; m.pv = m.pvMax = h.pv || 3000; m.vence = B.tiempo + (h.duracion || 25); m.carga = 0; m.sinHabilidad = true;
          return m;
        }
      }
      return null;
    }
    function usarGlobal(id) {
      const s = B.globales[id], h = HG[id]; if (!s || !h) return { ok: false, motivo: 'no' };
      if (B.estado !== 'jugando') return { ok: false, motivo: 'fin' };
      if (s.pasiva) return { ok: false, motivo: 'pasiva' };
      if (s.max && s.usos >= s.max) return { ok: false, motivo: 'agotada' };
      if (s.cd > 0) return { ok: false, motivo: 'enfriamiento' };
      const info = { tipo: 'global', id, nombre: h.nombre };
      if (h.efecto === 'cura_todos') { for (const o of B.monster) { o.pv = Math.min(o.pvMax, o.pv + o.pvMax * (h.cura || 0.2)); ev({ tipo: 'cura', uid: o.uid }); } }
      else if (h.efecto === 'lento_peor' || h.efecto === 'lento_tres') { const filas = filasPorPeligro().slice(0, h.efecto === 'lento_tres' ? 3 : 1).map(x => x.f); info.filas = filas;
        for (const a of B.aliens) if (a.pv > 0 && filas.includes(a.fila)) lentificar(a, h.factor || 0.4, h.duracion || 6); }
      else if (h.efecto === 'dano_peor') { const f = filasPorPeligro()[0].f; info.filas = [f]; for (const a of [...B.aliens]) if (a.pv > 0 && enFila(a, f)) danarAlien(a, h.danio || 200, null); }
      else if (h.efecto === 'despejar') { if (!CL) return { ok: false, motivo: 'sin_clima' }; B.climaPausa = h.duracion || 15; info.duracion = B.climaPausa; info.clima = climaId; }
      else if (h.efecto === 'energia') { B.energia = Math.min(C.ENERGIA.maximo, B.energia + (h.energia || 100)); info.valor = h.energia; }
      // 0.5.1 · Refuerzos: todas las cartas recargadas al momento + energía
      else if (h.efecto === 'refuerzos') { for (const id in B.recargas) B.recargas[id] = 0; B.energia = Math.min(C.ENERGIA.maximo, B.energia + (h.energia || 0)); info.valor = h.energia; }
      // 0.5.1 · Muro de emergencia: muro temporal delante del carril con más aliens (no cuenta como Monster perdido)
      else if (h.efecto === 'muro') { const m = muroEmergencia(h); if (!m) return { ok: false, motivo: 'sin_hueco' }; info.monster = m.uid; info.filas = [m.fila];
        ev({ tipo: 'coloca', uid: m.uid, id: m.id, fila: m.fila, col: m.col, emergencia: true }); }
      else if (h.efecto === 'reanimar') { let c = null;
        for (let i = B.caidos.length - 1; i >= 0; i--) { const x = B.caidos[i]; if (!monsterEn(x.fila, x.col) && (!C.MONSTER[x.id].dosCarriles || (x.fila + 1 < C.FILAS && !monsterEn(x.fila + 1, x.col)))) { c = B.caidos.splice(i, 1)[0]; break; } }
        if (!c) return { ok: false, motivo: 'nadie' };
        const m = crearMonster(c.id, c.fila, c.col); info.monster = m.uid; ev({ tipo: 'coloca', uid: m.uid, id: m.id, fila: m.fila, col: m.col, dosCarriles: m.dosCarriles, reanimado: true }); }
      s.usos++; s.cd = h.enfriamiento || 0; B.globalesUsadas++; ev(info);
      return { ok: true, hab: h };
    }
    return Object.assign(B, { puedeColocar, colocar, retirar, recoger, paso, sacarEventos, resumen, progresoOleadas, tiempoPrimeraOleada, monsterEn, activarHabilidad, usarGlobal, estadoGlobales, climaActivo, cambiarClima, programa: () => programa.slice() });
  }
  g.MVABatalla = { crear, multiplicador, PASO };
  if (typeof module !== 'undefined' && module.exports) module.exports = g.MVABatalla;
})(typeof window !== 'undefined' ? window : globalThis);
