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
    const DIF = (C.DIFICULTAD || {})[op.dificultad] || (C.DIFICULTAD || {}).normal || { vida: 1, danio: 1, oro: 1 };
    const nivelDe = id => Math.max(1, Math.min(C.NIVEL_MAX, ((coleccion[id] || {}).nivel) || 1));
    const MJ = typeof C.MEJORA_POR_NIVEL === 'number' ? { pv: C.MEJORA_POR_NIVEL, danio: C.MEJORA_POR_NIVEL, otros: C.MEJORA_POR_NIVEL } : C.MEJORA_POR_NIVEL;
    const mult = (id, campo = 'otros') => 1 + (MJ[campo] || 0) * (nivelDe(id) - 1);
    let uid = 0; const eventos = [], pendientes = [];
    const despues = (retraso, fn) => { if (retraso > 0) pendientes.push({ t: B.tiempo + retraso, fn }); else fn(); };
    const ev = e => { eventos.push(e); if (eventos.length > 2000) eventos.splice(0, eventos.length - 2000); };
    const B = {
      nivel: N, mazo, tiempo: 0, energia: Math.round((N.energia !== undefined ? N.energia : C.ENERGIA.inicial) * (N.infinito ? 1 : (DIF.energiaInicial || 1))), estado: 'jugando',
      monster: [], aliens: [], proyectiles: [], orbes: [], recargas: {}, matados: 0, perdidos: 0, colocados: 0, energiaRecogida: 0,
      oleadaActual: 0, totalOleadas: N.oleadas.length, proximaCaida: C.ENERGIA.primeraCaida, oleadaInfinita: N.infinito ? 1 : 0, habilidadesUsadas: 0,
      dificultad: (C.DIFICULTAD || {})[op.dificultad] ? op.dificultad : 'normal', globales: {}, globalesUsadas: 0, caidos: [], cascos: 0, escudos: 0, retirados: 0, jefesMuertos: 0
    };
    mazo.forEach(id => { B.recargas[id] = 0; });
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
    OLEADAS.forEach((o, i) => {
      const lista = []; for (const [clase, n] of Object.entries(o.aliens)) for (let k = 0; k < n; k++) lista.push(clase);
      const filaUnica = o.fila === 'unica' ? Azar.entero(0, C.FILAS - 1) : null;
      if (o.aviso) avisos.push({ t: Math.max(0, o.t - 3), texto: o.aviso, fila: filaUnica !== null ? filaUnica : (typeof o.fila === 'number' ? o.fila : null), oleada: i });
      Azar.barajar(lista).forEach((clase, k) => programa.push({ t: o.t + k * (o.cada || 0) * (DIF.densidad || 1), clase, fila: filaUnica !== null ? filaUnica : typeof o.fila === 'number' ? o.fila : Azar.entero(0, C.FILAS - 1), oleada: i }));
    });
    programa.sort((a, b) => a.t - b.t || a.oleada - b.oleada);
    B.totalAliens = programa.length; let iProg = 0, iAviso = 0;

    const cubre = (m, f) => m.fila === f || (m.dosCarriles && m.fila + 1 === f);
    const monsterEn = (f, c) => B.monster.find(m => m.col === c && cubre(m, f));
    const enFila = (a, f) => Math.abs(a.fila - f) <= (a.filasOcupa || 0);
    const enFilasDe = (a, m) => enFila(a, m.fila) || (m.dosCarriles && enFila(a, m.fila + 1));
    function nuevoAlien(clase, fila, x) {
      const d = C.ALIENS[clase]; if (!d) return null;
      const fv = d.jefe && DIF.vidaJefe ? DIF.vidaJefe : DIF.vida, fd = d.jefe && DIF.danioJefe ? DIF.danioJefe : DIF.danio;
      const pv = Math.round(d.pv * fv * (N.fuerza || 1));
      const a = { uid: ++uid, clase, tipo: d.tipo, fila, x: x === undefined ? C.ENTRADA_ALIEN_X : x, pv, pvMax: pv, vel: d.vel, velBase: d.vel, dps: (d.dps || 0) * fd, armadura: d.armadura || 0,
        vuela: !!d.vuela, jefe: !!d.jefe, filasOcupa: d.filasOcupa || 0, tSuelta: d.cadaSuelta || 0, tInvoca: d.cadaInvoca || 0, iInvoca: 0, comiendo: null,
        saltos: d.saltos || 0, regen: d.regen || 0, veneno: d.veneno || 0, alcance: d.alcance || 0, lentoT: 0, lentoF: 1, auraF: 1, pegadoT: 0,
        casco: d.casco ? Math.round(d.casco * DIF.vida) : 0, escudo: d.escudo ? Math.round(d.escudo * DIF.vida) : 0, escudoMax: d.escudo ? Math.round(d.escudo * DIF.vida) : 0, sinGolpe: 0,
        tCambio: d.cambiaCarril ? d.cambiaCarril.cada : 0, tCura: d.curaAliens ? d.curaAliens.cada : 0, tPegado: 0, avisoBomba: false,
        tPortal: d.portales ? d.portales.cada : 0, tSiega: d.siega ? d.siega.cada : 0, tExcava: d.excava ? d.excava.cada : 0, bajoTierra: 0, contra: d.contra || null };
      B.aliens.push(a); ev({ tipo: 'aparece', uid: a.uid, clase, fila, x: a.x, jefe: a.jefe });
      return a;
    }
    function danarAlien(a, danio, tipo, extra = {}) {
      if (a.pv <= 0) return 0;
      if (a.bajoTierra > 0) { if (!extra.silencioso) ev({ tipo: 'inmune', uid: a.uid }); return 0; }
      let d = danio * multiplicador(C, tipo, a.tipo) * (1 - a.armadura);
      if (a.vuela && extra.antiaereo) d *= extra.antiaereo;
      d = Math.max(extra.silencioso ? 0 : 1, d); a.sinGolpe = 0;
      if (a.escudo > 0) { const x = Math.min(a.escudo, d); a.escudo -= x; d -= x; if (a.escudo <= 0) { a.escudo = 0; B.escudos++; ev({ tipo: 'escudo_roto', uid: a.uid }); } }
      if (a.casco > 0 && d > 0) { const x = Math.min(a.casco, d); a.casco -= x; d -= x; if (a.casco <= 0) { a.casco = 0; B.cascos++; ev({ tipo: 'casco_roto', uid: a.uid }); } }
      a.pv -= d;
      if (!extra.silencioso) ev({ tipo: 'golpe', uid: a.uid, danio: Math.round(d), eficacia: multiplicador(C, tipo, a.tipo), tipoAtaque: tipo });
      if (a.pv <= 0) { a.pv = 0; B.matados++; if (a.jefe) B.jefesMuertos++; ev({ tipo: 'muere', uid: a.uid, clase: a.clase, fila: a.fila, x: a.x });
        const sm = (C.ALIENS[a.clase] || {}).sueltaAlMorir; if (sm && sm.n) for (let k = 0; k < sm.n; k++) nuevoAlien(sm.clase, a.fila, a.x + (k ? 0.25 : 0)); }
      return d;
    }
    function nuevoOrbe(x, fila, valor, origen) { const o = { uid: ++uid, x, fila, valor, vida: C.ENERGIA.duracionOrbe, origen }; B.orbes.push(o); ev({ tipo: 'orbe', uid: o.uid, x, fila, valor, origen }); return o; }
    // Daño de un alien a un Monster (por segundo × dt): «contra» su clase, escudos de habilidad y reflejo/espinas del Monster
    function morder(a, m, dpsBase, dt) {
      const k = (a.contra && a.contra[m.rol]) || 1, danio = dpsBase * dt * multiplicador(C, a.tipo, m.tipo) * k * (m.escudoF || 1);
      m.pv -= danio; m.sinGolpe = 0;
      const d = C.MONSTER[m.id] || {};
      if (d.refleja && danio > 0) danarAlien(a, danio * d.refleja, m.tipo, { silencioso: true });
      if (d.espinas) { danarAlien(a, d.espinas * mult(m.id) * dt, m.tipo, { silencioso: true }); m.tEsp = (m.tEsp || 0) - dt; if (m.tEsp <= 0) { m.tEsp = 1.2; ev({ tipo: 'espinas', uid: m.uid, alien: a.uid }); } }   // solo visual (cada 1,2 s)
      if (m.pv <= 0) matarMonster(m);
      return danio;
    }
    function matarMonster(m) {
      if (!B.monster.includes(m)) return;
      B.monster.splice(B.monster.indexOf(m), 1); if (!m.emergencia) { B.perdidos++; B.caidos.push({ id: m.id, fila: m.fila, col: m.col }); }
      for (const a of B.aliens) if (a.comiendo === m.uid) a.comiendo = null;
      ev({ tipo: 'muere_monster', uid: m.uid, id: m.id });
    }

    function puedeColocar(id, fila, col) {
      if (B.estado !== 'jugando') return 'fin';
      if (!mazo.includes(id)) return 'no_mazo';
      if (!(fila >= 0 && fila < C.FILAS && col >= 0 && col < C.COLUMNAS) || fila % 1 || col % 1) return 'fuera';
      if (monsterEn(fila, col)) return 'ocupada';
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
    const objetivoDelante = (m, alcance, incluyeVoladores) => {
      let mejor = null;
      for (const a of B.aliens) {
        if (a.pv <= 0 || !enFilasDe(a, m) || (a.vuela && !incluyeVoladores) || a.bajoTierra > 0) continue;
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
      for (let i = 0; i < pendientes.length;) { if (pendientes[i].t <= B.tiempo + 1e-9) { const p = pendientes.splice(i, 1)[0]; p.fn(); if (B.estado !== 'jugando') return; } else i++; }
      // 1) Energía del cielo, caducidad de orbes, recargas y enfriamiento de las habilidades globales
      if (B.tiempo >= B.proximaCaida) { B.proximaCaida += C.ENERGIA.caidaCada; nuevoOrbe(Azar.entero(0, C.COLUMNAS - 1) + 0.5, Azar.entero(0, C.FILAS - 1), C.ENERGIA.valorCaida, 'cielo'); }
      for (let i = B.orbes.length - 1; i >= 0; i--) { const o = B.orbes[i]; o.vida -= dt; if (o.vida <= 0) { B.orbes.splice(i, 1); ev({ tipo: 'orbe_fin', uid: o.uid }); } }
      for (const id in B.recargas) if (B.recargas[id] > 0) B.recargas[id] = Math.max(0, B.recargas[id] - dt);
      for (const id in B.globales) if (B.globales[id].cd > 0) B.globales[id].cd = Math.max(0, B.globales[id].cd - dt);
      // 2) Avisos de eventos especiales y apariciones
      while (iAviso < avisos.length && avisos[iAviso].t <= B.tiempo) { const a = avisos[iAviso++]; ev({ tipo: 'aviso', texto: a.texto, fila: a.fila }); }
      while (iProg < programa.length && programa[iProg].t <= B.tiempo) {
        const p = programa[iProg++];
        if (p.oleada + 1 > B.oleadaActual) { B.oleadaActual = p.oleada + 1; ev({ tipo: 'oleada', n: B.oleadaActual, total: B.totalOleadas, final: B.oleadaActual === B.totalOleadas }); }
        nuevoAlien(p.clase, p.fila);
      }
      // 3) Monster
      for (const m of [...B.monster]) {
        if (!vivo(m)) continue;
        const d = C.MONSTER[m.id], k = mult(m.id);
        if (m.vence && B.tiempo >= m.vence) { B.monster.splice(B.monster.indexOf(m), 1); for (const a of B.aliens) if (a.comiendo === m.uid) a.comiendo = null; ev({ tipo: 'retira', uid: m.uid, vence: true }); continue; }
        if (d.habilidad && !m.sinHabilidad) { const seg = d.habilidad.carga || 30; m.carga = Math.min(100, (m.carga || 0) + 100 * dt / seg); }
        if (m.escudoT > 0) { m.escudoT -= dt; if (m.escudoT <= 0) m.escudoF = 1; }
        if (m.venenoT > 0) { m.venenoT -= dt; m.pv -= (m.venenoDps || 0) * dt; if (m.pv <= 0) { matarMonster(m); continue; } }
        // Regeneración de los muros (C.REGENERACION): tras unos segundos sin golpes recuperan un % de su vida máxima por segundo
        const R = C.REGENERACION; m.sinGolpe += dt;
        if (R && !m.emergencia && R.roles.includes(d.rol) && m.pv < m.pvMax && m.sinGolpe >= R.pausaTrasGolpe) m.pv = Math.min(m.pvMax, m.pv + m.pvMax * R.porSegundo * dt);
        if (d.genera) { m.tGenera -= dt; if (m.tGenera <= 0) { m.tGenera += d.cadaGenera;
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
        m.tAtaque = Math.max(0, m.tAtaque - dt); if (m.tAtaque > 0) continue;
        const aire = C.ATACAN_VOLADORES.includes(d.rol);
        const obj = objetivoDelante(m, d.alcance, aire);
        if (!obj) continue;
        m.tAtaque = d.cadencia; ev({ tipo: 'ataque', uid: m.uid, anim: 'ataque', objetivo: obj.uid, tipoAtaque: d.tipo });
        const objUid = obj.uid, x0 = obj.x, f0 = obj.fila;
        despues(C.retrasoEvento('monster_' + m.id + '_ataque'), () => {
          if (!vivo(m)) return;
          const kk = mult(m.id, 'danio');
          if (d.rol === 'distancia') { const fila = enFila(obj, m.fila) || !m.dosCarriles ? m.fila : m.fila + 1;
            const p = { uid: ++uid, fila, x: m.col + 0.5, vel: d.proyectil || 7, danio: d.danio * kk, tipo: d.tipo, antiaereo: d.antiaereo || 0, de: m.uid, perfora: d.perfora || 1, golpeados: [], baba: d.baba || null };
            B.proyectiles.push(p); ev({ tipo: 'disparo', uid: p.uid, fila: p.fila, x: p.x, tipoAtaque: d.tipo }); }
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
            for (const a of [...B.aliens]) if (a.pv > 0 && Math.abs(a.x - x) <= d.radio && Math.abs(a.fila - fila) <= (d.filasArea || 0) + (a.filasOcupa || 0)) danarAlien(a, d.danio * kk, d.tipo);
          }
        });
      }
      for (const m of B.monster.filter(x => x.pv <= 0)) matarMonster(m);
      // 4) Proyectiles (dan al primer alien que alcanzan en su carril, voladores incluidos; la baba ralentiza y algunos atraviesan)
      for (let i = B.proyectiles.length - 1; i >= 0; i--) {
        const p = B.proyectiles[i], x0 = p.x; p.x += p.vel * dt; let blanco = null;
        for (const a of B.aliens) { const r = 0.35 + (a.jefe ? 0.4 : 0); if (a.pv > 0 && a.bajoTierra <= 0 && enFila(a, p.fila) && !p.golpeados.includes(a.uid) && a.x >= x0 - r && a.x <= p.x + r && (!blanco || a.x < blanco.x)) blanco = a; }
        if (blanco) { danarAlien(blanco, p.danio, p.tipo, { antiaereo: p.antiaereo }); if (p.baba) ev({ tipo: 'baba', uid: blanco.uid }); if (p.baba && blanco.pv > 0) lentificar(blanco, p.baba.factor, p.baba.duracion);
          p.golpeados.push(blanco.uid); if (p.golpeados.length >= p.perfora) { B.proyectiles.splice(i, 1); ev({ tipo: 'impacto', uid: p.uid }); } }
        else if (p.x > C.COLUMNAS + 1) { B.proyectiles.splice(i, 1); ev({ tipo: 'impacto', uid: p.uid, fallo: true }); }
      }
      // 5) Aliens: avanzan o se comen al Monster que les corta el paso
      for (const a of B.aliens) {
        if (a.pv <= 0) continue;
        const d = C.ALIENS[a.clase];
        if (a.lentoT > 0) { a.lentoT -= dt; if (a.lentoT <= 0) a.lentoF = 1; }
        if (a.pegadoT > 0) a.pegadoT = Math.max(0, a.pegadoT - dt);
        a.vel = a.velBase * (a.lentoT > 0 ? a.lentoF : 1) * (a.auraF || 1) * (a.pegadoT > 0 ? 0 : 1); a.auraF = 1;
        if (a.regen && a.pv < a.pvMax) a.pv = Math.min(a.pvMax, a.pv + a.regen * dt);
        // Escudo de energía (Escudero): se recarga si lleva un rato sin recibir golpes
        a.sinGolpe += dt;
        if (d.escudoRegen && a.escudoMax && a.escudo < a.escudoMax && a.sinGolpe >= d.escudoRegen.tras) { const antes = a.escudo; a.escudo = Math.min(a.escudoMax, a.escudo + d.escudoRegen.porSegundo * dt); if (antes <= 0 && a.escudo > 0) ev({ tipo: 'escudo_vuelve', uid: a.uid }); }
        // Médico Gris: cura a los aliens cercanos
        if (d.curaAliens) { a.tCura -= dt; if (a.tCura <= 0) { a.tCura += d.curaAliens.cada; let alguno = false;
          for (const o of B.aliens) if (o !== a && o.pv > 0 && o.pv < o.pvMax && Math.abs(o.fila - a.fila) <= d.curaAliens.filas && Math.abs(o.x - a.x) <= d.curaAliens.radio) { o.pv = Math.min(o.pvMax, o.pv + d.curaAliens.cantidad * DIF.vida); alguno = true; ev({ tipo: 'cura_alien', uid: o.uid, desde: a.uid }); }
          if (alguno) ev({ tipo: 'ataque', uid: a.uid, anim: 'ataque' }); } }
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
        if (d.invoca && a.x < C.COLUMNAS) { a.tInvoca -= dt; if (a.tInvoca <= 0) { a.tInvoca += d.cadaInvoca; const clase = d.invoca[a.iInvoca++ % d.invoca.length], fila = Azar.entero(0, C.FILAS - 1); ev({ tipo: 'invoca', uid: a.uid, anim: 'ataque' });
          despues(C.retrasoEvento(C.archivoAlien ? C.archivoAlien(a.clase) + '_ataque' : 'alien_' + a.clase + '_ataque'), () => { if (a.pv > 0) nuevoAlien(clase, fila, Math.min(C.COLUMNAS - 0.2, a.x + 0.3)); }); } }
        // Saltacarril: se pasa al carril vecino donde recibiría menos daño
        if (d.cambiaCarril && a.x < C.COLUMNAS - 0.2 && a.pegadoT <= 0) { a.tCambio -= dt; if (a.tCambio <= 0) { a.tCambio += d.cambiaCarril.cada;
          const opciones = [a.fila - 1, a.fila, a.fila + 1].filter(f => f >= 0 && f < C.FILAS).map(f => ({ f, p: peligroCarril(f, a.x) - (f === a.fila ? 0.01 : 0) })).sort((x, y) => x.p - y.p);
          if (opciones[0].f !== a.fila) { const de = a.fila; a.fila = opciones[0].f; a.comiendo = null; ev({ tipo: 'cambia_carril', uid: a.uid, de, a: a.fila }); } } }
        let bloqueo = null;
        if (!a.vuela) for (const m of B.monster) if (!m.noBloquea && cubre(m, a.fila) && a.x - 0.4 <= m.col + 1 && a.x >= m.col + 0.3) { bloqueo = m; break; }
        // Platillín: dispara de pasada al Monster de su carril sin pararse
        if (d.disparaVolando) { const obj = B.monster.filter(m => cubre(m, a.fila) && a.x - (m.col + 0.5) <= d.disparaVolando.alcance && a.x - (m.col + 0.5) > 0).sort((x, y) => y.col - x.col)[0];
          if (obj) { if (a.dispara !== obj.uid) { a.dispara = obj.uid; ev({ tipo: 'escupe', uid: a.uid, objetivo: obj.uid }); } morder(a, obj, d.disparaVolando.dps * DIF.danio, dt); } else a.dispara = null; }
        // Escupidor: se para a distancia y dispara al Monster más cercano del carril
        if (d.alcance && !bloqueo) {
          const objetivos = B.monster.filter(m => cubre(m, a.fila) && a.x - (m.col + 0.5) <= d.alcance && a.x - (m.col + 0.5) > 0);
          if (objetivos.length) {
            const obj = objetivos.sort((x, y) => y.col - x.col)[0];
            if (a.comiendo !== obj.uid) { a.comiendo = obj.uid; ev({ tipo: 'escupe', uid: a.uid, objetivo: obj.uid }); }
            morder(a, obj, a.dps, dt); if (!vivo(obj)) a.comiendo = null;
            continue;
          }
        }
        if (bloqueo && a.saltos > 0 && bloqueo.rol === 'muro') {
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
      // 6) Victoria o siguiente oleada del modo infinito
      if (iProg >= programa.length && B.aliens.length === 0 && !pendientes.length) {
        if (N.infinito) {
          B.oleadaInfinita = (B.oleadaInfinita || 1) + 1;
          const o = C.oleadaInfinita(B.oleadaInfinita);
          const lista = []; for (const [clase, n] of Object.entries(o.aliens || {})) for (let k = 0; k < n; k++) lista.push(clase);
          Azar.barajar(lista).forEach((clase, k) => programa.push({ t: B.tiempo + (o.t || 6) + k * (o.cada || 2), clase, fila: Azar.entero(0, C.FILAS - 1), oleada: B.oleadaInfinita - 1 }));
          B.totalOleadas = programa.length; B.totalAliens += lista.length;
          ev({ tipo: 'oleada_infinita', n: B.oleadaInfinita });
        } else { B.estado = 'ganada'; ev({ tipo: 'ganada' }); }
      }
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
        dificultad: B.dificultad, dobleRecompensa: !!B.globales.doble_recompensa, infinito: !!N.infinito,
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
      else if (h.efecto === 'parar_carril') { for (const a of B.aliens) if (a.pv > 0 && enAlcanceFilas(a, m, h.filas)) a.pegadoT = Math.max(a.pegadoT, (h.duracion || 2) * (a.jefe ? 0.5 : 1)); ev({ tipo: 'hab_lento', uid: m.uid, filas: h.filas || 0, para: true }); }
      else if (h.efecto === 'cura_todos') { for (const o of B.monster) { o.pv = Math.min(o.pvMax, o.pv + o.pvMax * (h.cura || 0.25)); ev({ tipo: 'cura', uid: o.uid, desde: m.uid }); } ev({ tipo: 'hab_cura', uid: m.uid }); }
      else if (h.efecto === 'cura_zona') { for (const o of B.monster) if (Math.abs(o.fila - m.fila) <= (h.radio || 1) && Math.abs(o.col - m.col) <= (h.radio || 1)) { o.pv = Math.min(o.pvMax, o.pv + o.pvMax * (h.cura || 0.3)); ev({ tipo: 'cura', uid: o.uid, desde: m.uid }); } ev({ tipo: 'hab_cura', uid: m.uid }); }
      else if (h.efecto === 'cura_carril') { for (const o of B.monster) if (cubre(o, m.fila) || o.fila === m.fila) { o.pv = Math.min(o.pvMax, o.pv + o.pvMax * (h.cura || 0.4)); ev({ tipo: 'cura', uid: o.uid, desde: m.uid }); } ev({ tipo: 'hab_cura', uid: m.uid }); }
      else if (h.efecto === 'dano_mordedores' || h.efecto === 'picos') {
        for (const a of [...B.aliens]) if (a.pv > 0 && a.comiendo) dano(a, h.danio || 120);
        if (h.efecto === 'picos') for (const o of B.monster) if (Math.abs(o.fila - m.fila) <= 2 && Math.abs(o.col - m.col) <= 1) { o.escudoF = h.factor || 0.4; o.escudoT = h.duracion || 5; }
        ev({ tipo: 'hab_dano', uid: m.uid, modo: 'mordedores' }); }
      else if (h.efecto === 'escudo') { for (const o of B.monster) if (Math.abs(o.fila - m.fila) <= 1 + (m.dosCarriles ? 1 : 0) && Math.abs(o.col - m.col) <= 1) { o.escudoF = h.factor || 0.4; o.escudoT = h.duracion || 5; } ev({ tipo: 'hab_escudo', uid: m.uid }); }
      else if (h.efecto === 'energia') { B.energia = Math.min(C.ENERGIA.maximo, B.energia + (h.energia || 50)); ev({ tipo: 'hab_energia', uid: m.uid, valor: h.energia || 50 }); }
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
    return Object.assign(B, { puedeColocar, colocar, retirar, recoger, paso, sacarEventos, resumen, progresoOleadas, tiempoPrimeraOleada, monsterEn, activarHabilidad, usarGlobal, estadoGlobales, programa: () => programa.slice() });
  }
  g.MVABatalla = { crear, multiplicador, PASO };
  if (typeof module !== 'undefined' && module.exports) module.exports = g.MVABatalla;
})(typeof window !== 'undefined' ? window : globalThis);
