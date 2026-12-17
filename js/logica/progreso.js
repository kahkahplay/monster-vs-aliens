/* Monster vs Aliens · PROGRESO del jugador (sin DOM): perfil, colección, dinero, sobres, fragmentos, niveles de Monster,
   mundos/niveles superados (por dificultad), mazo, misiones diarias/semanales/permanentes, pase de batalla de 100 niveles,
   habilidades globales y objetos de tienda. Lo usan la app y tests/logica.mjs.
   El perfil es un objeto JSON plano: se guarda en IndexedDB (kk-db) y se exporta/importa con «Guardar/Cargar partida» (kk-partida-archivo).
   Perfil v5 (0.5): pase { temporada, xp, reclamados:[nivel] } (KKPase), misiones { diaria, semanal } (KKMisiones), objetos { reanimar, doble_recompensa },
   globales [ids elegidas], niveles[id].dificil { ganado, estrellas, mejorTiempo }. migrar() pasa los perfiles v1–v4 sin perder nada. */
(function (g) {
  'use strict';
  const C = () => g.MVA_CONFIG;
  const Temporada = () => g.KKTemporada;
  const azarPor = a => a || g.KKAzar.crear();
  let paseCache = null;
  function Pase() {
    const P = C().PASE;
    const clave = [P.niveles, P.xpBase, P.xpIncremento, P.duracion].join('|');
    if (!paseCache || paseCache.cfg !== P || paseCache.clave !== clave) paseCache = { cfg: P, clave, gratis: g.KKPase.crear({ niveles: P.niveles, xpBase: P.xpBase, xpIncremento: P.xpIncremento, duracion: P.duracion, reglas: P.reglasGratis }),
      pago: g.KKPase.generarPremios(P.niveles, P.reglasPago || {}) };
    return paseCache;
  }

  function nuevo(ahora = Date.now()) {
    const c = C(), col = {};
    for (const id of Object.keys(c.MONSTER)) col[id] = { desbloqueado: c.MONSTER_INICIALES.includes(id), nivel: 1, fragmentos: 0 };
    return { formato: 'mva-perfil', version: c.VERSION_PERFIL, id: 'p' + ahora.toString(36), creado: ahora, actualizado: ahora,
      dinero: c.DINERO_INICIAL, coleccion: col, niveles: {}, mazo: c.MONSTER_INICIALES.slice(0, c.MAZO_MAX),
      pase: { temporada: Temporada().actual(c.PASE.duracion, new Date(ahora)).id, xp: 0, reclamados: [], reclamadosPago: [] },
      estadisticas: { partidas: 0, victorias: 0, derrotas: 0, sobres: 0, aliens: 0, evoluciones: 0, habilidades: 0, globales: 0, cascos: 0, escudos: 0, victoriasDificil: 0, infinitos: 0 },
      ajustes: { vibracion: true, musica: 80, sonido: 80 }, sobreGratis: 0,
      misiones: { diaria: {}, semanal: {} }, logros: {}, infinito: { oleadas: 0, puntos: 0 },
      objetos: { reanimar: 0, doble_recompensa: 0, muro_emergencia: 0, refuerzos: 0 }, globales: [], dificultad: 'normal',
      nucleos: 0, tiendaNucleos: { dia: '', compras: {} }, codigos: {}, premium: false,
      final: { visto: false, fecha: 0 } };   // 0.9 · v7: pantalla final del juego (nivel 110)
  }
  // Fragmentos que «valen» los niveles ya subidos de un Monster (para no perderlos al fusionar dos en uno)
  function fragmentosInvertidos(c, id, m) {
    let n = 0; const d = c.MONSTER[id]; for (let k = 1; k < m.nivel; k++) n += Math.ceil(c.FRAGMENTOS_SUBIR[k] * c.FACTOR_RAREZA[d.rareza]); return n;
  }
  // 0.1 → 0.2: los Monster retirados (Guijín, Enredín, Pavesa, Cobrelo) pasan a su equivalente (Rocalo, Florámbar, Brasor, Voltajo).
  // Si el equivalente estaba sin tocar, hereda desbloqueo, nivel y fragmentos tal cual; si ya tenía progreso, se queda con el nivel
  // más alto y el resto se convierte en fragmentos (nada se pierde). En el mazo se cambia el id (sin repetir).
  function migrarRetirados(p) {
    const c = C(), R = c.MONSTER_RETIRADOS || {}, informe = [];
    for (const [viejo, nuevoId] of Object.entries(R)) {
      const v = p.coleccion[viejo]; if (!v) continue;
      delete p.coleccion[viejo];
      if (!c.MONSTER[nuevoId]) continue;
      const n = p.coleccion[nuevoId], vNivel = Math.max(1, Math.min(c.NIVEL_MAX, v.nivel | 0 || 1)), vFrag = Math.max(0, +v.fragmentos || 0);
      const vm = { desbloqueado: !!v.desbloqueado, nivel: vNivel, fragmentos: vFrag };
      if (!n) { p.coleccion[nuevoId] = vm; informe.push({ de: viejo, a: nuevoId, modo: 'pasa' }); continue; }
      const sinTocar = n.nivel === 1 && !n.fragmentos;
      if (sinTocar) { n.desbloqueado = n.desbloqueado || vm.desbloqueado; n.nivel = vm.nivel; n.fragmentos = vm.fragmentos; informe.push({ de: viejo, a: nuevoId, modo: 'pasa' }); continue; }
      const [alto, bajo] = vm.nivel > n.nivel ? [vm, n] : [n, vm];
      const extra = fragmentosInvertidos(c, nuevoId, bajo) + bajo.fragmentos + (vm.desbloqueado && n.desbloqueado ? c.REPETIDO_A_FRAGMENTOS[c.MONSTER[nuevoId].rareza] : 0);
      n.nivel = alto.nivel; n.fragmentos = alto.fragmentos + extra; n.desbloqueado = n.desbloqueado || vm.desbloqueado;
      informe.push({ de: viejo, a: nuevoId, modo: 'fusiona', fragmentos: extra });
    }
    if (Array.isArray(p.mazo)) { const vistos = new Set(); p.mazo = p.mazo.map(id => R[id] || id).filter(id => !vistos.has(id) && vistos.add(id)); }
    return informe;
  }
  // Completa campos que falten (perfiles de versiones anteriores o Monster nuevos en la config). Devuelve el mismo objeto.
  function migrar(p) {
    const c = C(), base = nuevo(p.creado || Date.now()), antes = typeof p.version === 'number' ? p.version : 1;
    if (p.coleccion && typeof p.coleccion === 'object') { const inf = migrarRetirados(p); if (inf.length) p.migracion02 = inf; }
    for (const k of Object.keys(base)) if (p[k] === undefined) p[k] = base[k];
    for (const id of Object.keys(p.coleccion)) if (!c.MONSTER[id]) delete p.coleccion[id];
    for (const id of Object.keys(c.MONSTER)) if (!p.coleccion[id]) p.coleccion[id] = base.coleccion[id];
    for (const k of Object.keys(base.estadisticas)) if (typeof p.estadisticas[k] !== 'number') p.estadisticas[k] = 0;
    if (!p.pase || typeof p.pase !== 'object') p.pase = base.pase;
    // v4 → v5: el pase de 20 niveles guardaba los índices recogidos en «gratis»; ahora son niveles (1..100) en «reclamados». Se conservan temporada y PX.
    if (Array.isArray(p.pase.gratis)) { p.pase.reclamados = Array.from(new Set([...(p.pase.reclamados || []), ...p.pase.gratis.map(i => (i | 0) + 1)])); delete p.pase.gratis; }
    if (!Array.isArray(p.pase.reclamados)) p.pase.reclamados = [];
    // v5 → v6 (0.5.1): núcleos, tienda de núcleos, códigos canjeados, pase premium (reclamos de la pista premium por temporada)
    if (!Array.isArray(p.pase.reclamadosPago)) p.pase.reclamadosPago = [];
    if (typeof p.nucleos !== 'number' || !isFinite(p.nucleos) || p.nucleos < 0) p.nucleos = 0;
    if (!p.tiendaNucleos || typeof p.tiendaNucleos !== 'object') p.tiendaNucleos = { dia: '', compras: {} };
    if (!p.tiendaNucleos.compras || typeof p.tiendaNucleos.compras !== 'object') p.tiendaNucleos.compras = {};
    if (!p.codigos || typeof p.codigos !== 'object') p.codigos = {};
    p.premium = !!p.premium;
    if (!p.ajustes || typeof p.ajustes !== 'object') p.ajustes = base.ajustes;
    if (typeof p.ajustes.musica !== 'number') p.ajustes.musica = 80;
    if (typeof p.ajustes.sonido !== 'number') p.ajustes.sonido = 80;
    // v4 → v5: los retos diarios (KKDiario) pasan a misiones diarias y semanales; el progreso del día de los retos viejos no se traslada (son otras misiones)
    if (p.diario !== undefined) delete p.diario;
    if (!p.misiones || typeof p.misiones !== 'object') p.misiones = { diaria: {}, semanal: {} };
    if (!p.misiones.diaria || typeof p.misiones.diaria !== 'object') p.misiones.diaria = {};
    if (!p.misiones.semanal || typeof p.misiones.semanal !== 'object') p.misiones.semanal = {};
    if (!p.logros || typeof p.logros !== 'object') p.logros = {};
    if (!p.infinito || typeof p.infinito !== 'object') p.infinito = { oleadas: 0, puntos: 0 };
    if (!p.objetos || typeof p.objetos !== 'object') p.objetos = {};
    for (const id of Object.keys(c.HABILIDADES_GLOBALES || {})) if ((c.HABILIDADES_GLOBALES[id] || {}).tienda && typeof p.objetos[id] !== 'number') p.objetos[id] = 0;
    if (!Array.isArray(p.globales)) p.globales = [];
    if (p.dificultad !== 'dificil') p.dificultad = 'normal';
    p.mazo = (p.mazo || []).filter(id => p.coleccion[id] && p.coleccion[id].desbloqueado).slice(0, c.MAZO_MAX);
    // Logros permanentes nuevos que ya se cumplían (mundos y jefes superados, colección, evoluciones finales, récord del infinito)
    if (antes < 5 && g.KKLogros && c.LOGROS) {
      p.logros = g.KKLogros.asegurar(p.logros);
      for (const m of (c.MUNDOS || []).map(w => w.id)) if (nivelSuperado(p, m * 10)) g.KKLogros.poner(p.logros, c.LOGROS, 'mundo' + m, 1);
      if (p.infinito.oleadas) for (const l of c.LOGROS.filter(l => l.evento === 'infinito_oleadas')) g.KKLogros.poner(p.logros, c.LOGROS, l.id, p.infinito.oleadas);
      const n = desbloqueados(p).length; for (const l of c.LOGROS.filter(l => l.evento === 'desbloqueados')) g.KKLogros.poner(p.logros, c.LOGROS, l.id, n);
    }
    p.globales = p.globales.filter(id => globalDisponible(p, id)).slice(0, c.GLOBALES_MAX || 3);
    // v6 → v7 (0.9): final del juego. Si ya se ganó el último nivel (no debería, pero por si acaso) cuenta como visto para no repetirlo
    if (!p.final || typeof p.final !== 'object') p.final = { visto: !!(c.ID_NIVEL_FINAL && nivelSuperado(p, c.ID_NIVEL_FINAL)), fecha: 0 };
    p.final.visto = !!p.final.visto; if (typeof p.final.fecha !== 'number') p.final.fecha = 0;
    p.version = c.VERSION_PERFIL;
    return p;
  }
  // Valida un perfil leído de un archivo. Devuelve null si vale o el motivo (texto para el jugador).
  function validar(d) {
    const c = C();
    if (!d || d.formato !== 'mva-perfil') return 'El archivo no contiene una partida de Monster vs Aliens.';
    if (typeof d.version !== 'number' || d.version > c.VERSION_PERFIL) return 'La partida es de una versión más nueva de Monster vs Aliens. Actualiza la app para cargarla.';
    if (typeof d.dinero !== 'number' || !isFinite(d.dinero) || d.dinero < 0) return 'La partida del archivo está dañada (dinero no válido).';
    if (!d.coleccion || typeof d.coleccion !== 'object') return 'La partida del archivo está dañada (falta la colección).';
    for (const [id, m] of Object.entries(d.coleccion)) {
      if (!m || typeof m !== 'object' || !Number.isInteger(m.nivel) || m.nivel < 1 || m.nivel > c.NIVEL_MAX || typeof m.fragmentos !== 'number' || m.fragmentos < 0) return 'La partida del archivo está dañada (Monster «' + id + '»).';
    }
    if (!d.niveles || typeof d.niveles !== 'object' || !Array.isArray(d.mazo)) return 'La partida del archivo está dañada (le faltan datos).';
    return null;
  }

  const desbloqueados = p => Object.keys(C().MONSTER).filter(id => p.coleccion[id] && p.coleccion[id].desbloqueado);
  // Un nivel cuenta como superado si se ganó en Normal o en Difícil
  const ganadoEn = (r, dif) => !!r && (dif === 'dificil' ? !!(r.dificil && r.dificil.ganado > 0) : r.ganado > 0);
  const nivelSuperado = (p, idNivel) => { const r = p.niveles[idNivel]; return ganadoEn(r, 'normal') || ganadoEn(r, 'dificil'); };
  const nivelDisponible = (p, idNivel) => idNivel === 1 || nivelSuperado(p, idNivel - 1);
  // 0.5.1: sin dificultad (mapa, mundos, totales) = las MEJORES estrellas del nivel en cualquier dificultad (antes solo leía Normal)
  const estrellasNivel = (p, idNivel, dif) => {
    if (dif !== 'normal' && dif !== 'dificil') return Math.max(estrellasNivel(p, idNivel, 'normal'), estrellasNivel(p, idNivel, 'dificil'));
    const r = p.niveles[idNivel]; if (!ganadoEn(r, dif)) return 0; const x = dif === 'dificil' ? r.dificil : r; return x.estrellas || 1; };
  const estrellasTotales = (p, dif) => C().NIVELES.reduce((s, n) => s + estrellasNivel(p, n.id, dif), 0);
  const mundoDisponible = (p, mundo) => mundo === 1 || (mundo <= (C().MUNDOS || []).length && nivelSuperado(p, (mundo - 1) * 10));
  // Mundo más alto abierto (para los Monster que solo salen en sobres desde cierto mundo)
  const mundoMaximo = p => { let m = 1; while (mundoDisponible(p, m + 1)) m++; return m; };
  // Nivel con el que se abre un mundo: el primero sin superar (o el último si ya están todos)
  function nivelPendiente(p, mundo) {
    const lista = C().NIVELES.filter(n => n.mundo === mundo); if (!lista.length) return null;
    const pend = lista.find(n => !nivelSuperado(p, n.id) && nivelDisponible(p, n.id));
    return (pend || lista[lista.length - 1]).id;
  }
  function tamMazo(p) { const c = C(), n = desbloqueados(p).length; return { min: Math.min(c.MAZO_MIN, n), max: Math.min(c.MAZO_MAX, n) }; }
  function validarMazo(p, mazo) {
    const t = tamMazo(p), uniq = new Set(mazo);
    if (uniq.size !== mazo.length) return 'Hay Monster repetidos en el mazo.';
    if (mazo.some(id => !p.coleccion[id] || !p.coleccion[id].desbloqueado)) return 'Hay Monster sin desbloquear en el mazo.';
    if (mazo.length < t.min) return 'Elige al menos ' + t.min + ' Monster.';
    if (mazo.length > t.max) return 'Como mucho ' + t.max + ' Monster.';
    return null;
  }

  // ---------- Fragmentos y niveles de Monster ----------
  function costeSubir(p, id) {
    const c = C(), m = p.coleccion[id], d = c.MONSTER[id]; if (!m || !d) return null;
    if (!m.desbloqueado) return { tipo: 'desbloquear', fragmentos: c.FRAGMENTOS_DESBLOQUEAR[d.rareza] };
    if (m.nivel >= c.NIVEL_MAX) return null;
    return { tipo: 'subir', fragmentos: Math.ceil(c.FRAGMENTOS_SUBIR[m.nivel] * c.FACTOR_RAREZA[d.rareza]), monedas: (c.MONEDAS_SUBIR || [])[m.nivel] || 0 };
  }
  function mejorar(p, id) {   // desbloquea (si está bloqueado) o sube un nivel, pagando fragmentos de ese Monster
    const coste = costeSubir(p, id); if (!coste) return { ok: false, motivo: 'Nivel máximo' };
    const m = p.coleccion[id]; if (m.fragmentos < coste.fragmentos) return { ok: false, motivo: 'Faltan ' + (coste.fragmentos - m.fragmentos) + ' fragmentos' };
    if (coste.monedas && p.dinero < coste.monedas) return { ok: false, motivo: 'Faltan ' + (coste.monedas - p.dinero) + ' monedas' };
    m.fragmentos -= coste.fragmentos; if (coste.monedas) p.dinero -= coste.monedas;
    if (coste.tipo === 'desbloquear') m.desbloqueado = true; else { m.nivel++; avance(p, 'mejora', 1); }
    if (coste.tipo === 'desbloquear') avance(p, 'desbloqueados', desbloqueados(p).length);
    if (m.nivel >= C().NIVEL_MAX) avance(p, 'nivel10', 1);
    return { ok: true, tipo: coste.tipo, nivel: m.nivel };
  }
  function darMonster(p, id) {   // un Monster de un sobre o regalo: si es nuevo se desbloquea; si es repetido, se convierte en fragmentos
    const c = C(), m = p.coleccion[id];
    if (!m.desbloqueado) { m.desbloqueado = true; return { tipo: 'monster', id, nuevo: true }; }
    const n = c.REPETIDO_A_FRAGMENTOS[c.MONSTER[id].rareza]; m.fragmentos += n;
    return { tipo: 'monster', id, nuevo: false, fragmentos: n };
  }
  function darFragmentos(p, n, id, azar) {
    const ids = Object.keys(C().MONSTER).filter(id => !C().MONSTER[id].exclusivo);
    const elegido = id || azarPor(azar).elegir(desbloqueados(p).length ? desbloqueados(p) : ids);
    p.coleccion[elegido].fragmentos += n; return { tipo: 'fragmentos', id: elegido, n };
  }

  // ---------- Sobres ----------
  function sortearMonster(c, pesos, azar, mundo) {
    const vale = id => !c.MONSTER[id].exclusivo && (!mundo || !(c.MONSTER[id].mundoMin > mundo));   // 0.7: los exclusivos de la torre nunca salen en sobres
    const rareza = azar.ponderado(pesos);
    const lista = Object.keys(c.MONSTER).filter(id => c.MONSTER[id].rareza === rareza && vale(id));
    return azar.elegir(lista.length ? lista : Object.keys(c.MONSTER).filter(vale));
  }
  function contenidoSobre(p, cat, azar) {
    const c = C(), s = c.SOBRES[cat], a = azarPor(azar), cartas = [], mundo = p ? mundoMaximo(p) : 0;
    const vale = id => !c.MONSTER[id].exclusivo && !(c.MONSTER[id].mundoMin > mundo);
    for (let i = 0; i < s.cartas; i++) {
      if (a.siguiente() < s.probMonster) cartas.push({ m: sortearMonster(c, s.pesos, a, mundo) });
      else { const id = sortearMonster(c, s.pesos, a, mundo); cartas.push({ f: id, n: a.entero(s.fragmentos[0], s.fragmentos[1]) }); }
    }
    if (s.minRaros) {   // cartas raras garantizadas: se cambia el Monster de las últimas cartas comunes por uno raro o mejor
      const raros = Object.keys(c.MONSTER).filter(id => c.MONSTER[id].rareza !== 'comun' && vale(id)), esRaro = x => c.MONSTER[x.m || x.f].rareza !== 'comun';
      let falta = s.minRaros - cartas.filter(esRaro).length;
      for (let i = cartas.length - 1; i >= 0 && falta > 0; i--) if (!esRaro(cartas[i])) { const id = a.elegir(raros); if (cartas[i].m) cartas[i].m = id; else cartas[i].f = id; falta--; }
    }
    if (s.garantiza) {
      const orden = ['comun', 'raro', 'epico', 'legendario'], min = orden.indexOf(s.garantiza);
      if (!cartas.some(x => x.m && orden.indexOf(c.MONSTER[x.m].rareza) >= min)) {
        const lista = Object.keys(c.MONSTER).filter(id => orden.indexOf(c.MONSTER[id].rareza) >= min && vale(id));
        cartas[cartas.length - 1] = { m: a.elegir(lista) };
      }
    }
    return cartas.map(x => x.m ? darMonster(p, x.m) : darFragmentos(p, x.n, x.f));
  }
  // 0.5.1: cada sobre trae también Núcleos alien (C.NUCLEOS.sobres)
  function nucleosSobre(p, cat) { const n = ((C().NUCLEOS || {}).sobres || {})[cat] || 0; if (n) p.nucleos = (p.nucleos || 0) + n; return n; }
  function abrirSobre(p, cat, azar) {
    const s = C().SOBRES[cat]; if (!s) return { ok: false, motivo: 'Sobre desconocido' };
    if (p.dinero < s.precio) return { ok: false, motivo: 'Te faltan ' + (s.precio - p.dinero) + ' monedas' };
    p.dinero -= s.precio; p.estadisticas.sobres++; avance(p, 'sobre', 1); avance(p, 'desbloqueados', desbloqueados(p).length);
    return { ok: true, sobre: cat, cartas: contenidoSobre(p, cat, azar), nucleos: nucleosSobre(p, cat) };
  }
  // Sobre gratis cada C.SOBRE_GRATIS.cadaHoras: p.sobreGratis = momento (ms) en que se abrió el último
  function sobreGratis(p, ahora = Date.now()) {
    const G = C().SOBRE_GRATIS, listo = (p.sobreGratis || 0) + G.cadaHoras * 3600e3;
    return { sobre: G.sobre, disponible: ahora >= listo, faltaMs: Math.max(0, listo - ahora), listo };
  }
  function abrirSobreGratis(p, azar, ahora = Date.now()) {
    const e = sobreGratis(p, ahora); if (!e.disponible) return { ok: false, motivo: 'El próximo sobre gratis llega en ' + Math.ceil(e.faltaMs / 3600e3) + ' h' };
    p.sobreGratis = ahora; p.estadisticas.sobres++; avance(p, 'sobre', 1); avance(p, 'desbloqueados', desbloqueados(p).length);
    return { ok: true, sobre: e.sobre, gratis: true, cartas: contenidoSobre(p, e.sobre, azar), nucleos: nucleosSobre(p, e.sobre) };
  }

  // ---------- Pase de batalla (KKPase: 100 niveles, temporada mensual que empieza el día 1) ----------
  function sincronizarPase(p, fecha = new Date()) {
    const antes = p.pase && p.pase.temporada; p.pase = Pase().gratis.asegurar(p.pase, fecha);
    if (!Array.isArray(p.pase.reclamadosPago) || p.pase.temporadaPago !== p.pase.temporada) { p.pase.reclamadosPago = []; p.pase.temporadaPago = p.pase.temporada; }
    return antes !== p.pase.temporada;
  }
  // Pase premium: sin pagos reales. Solo se activa con el código «freepass» (C.CODIGOS) y vale para todas las temporadas.
  const premiumActivo = p => !!(p && p.premium) || !!C().PASE.pagoActivo;
  function estadoPase(p, fecha = new Date()) {
    sincronizarPase(p, fecha);
    const c = C(), P = c.PASE, ps = Pase(), e = ps.gratis.estado(p.pase, fecha);
    return { temporada: e.temporada, duracion: P.duracion, xp: e.xp, nivel: e.nivel, niveles: e.niveles, xpEnNivel: e.xpEnNivel, xpPorNivel: e.xpNivel, xpMax: e.xpMax, max: e.max,
      gratis: e.lista.map(x => ({ i: x.nivel - 1, nivel: x.nivel, recompensa: x.premio, alcanzado: x.alcanzado, reclamado: x.reclamado })),
      pago: ps.pago.map((r, i) => ({ i, nivel: i + 1, recompensa: r, alcanzado: e.nivel >= i + 1, reclamado: p.pase.reclamadosPago.includes(i + 1), bloqueado: !premiumActivo(p) })),
      pendientes: e.lista.filter(x => x.disponible).length + (premiumActivo(p) ? ps.pago.filter((r, i) => e.nivel >= i + 1 && !p.pase.reclamadosPago.includes(i + 1)).length : 0),
      pagoActivo: premiumActivo(p), premium: premiumActivo(p), textoPago: premiumActivo(p) ? 'Activo' : P.precioPagoTexto };
  }
  // Estado visual de una casilla del pase: 'recogido' (atenuado + tic), 'disponible' (late) o 'bloqueado' (candado, gris); el de pago, 'proximamente'
  function estadoCasilla(item, pago = false) {
    if (pago && item.bloqueado) return 'proximamente';
    return item.reclamado ? 'recogido' : item.alcanzado ? 'disponible' : 'bloqueado';
  }
  // Casilla en la que centrar la pista al abrir: la primera disponible y, si no hay, la del nivel actual del pase
  function casillaCentrar(e) {
    const disp = e.gratis.find(x => x.alcanzado && !x.reclamado); if (disp) return disp.i;
    return Math.min(e.niveles - 1, e.nivel);
  }
  function darXpPase(p, xp, fecha) {
    sincronizarPase(p, fecha || new Date());
    const r = Pase().gratis.sumar(p.pase, xp, fecha || new Date());
    if (r.subidos.length && g.KKLogros && C().LOGROS) { p.logros = g.KKLogros.asegurar(p.logros); for (const l of C().LOGROS.filter(l => l.evento === 'pase_nivel')) g.KKLogros.poner(p.logros, C().LOGROS, l.id, r.despues); }
    p.ultimaSubidaPase = r.subidos.length ? r : p.ultimaSubidaPase;
    return p.pase.xp;
  }
  // Premios: { dinero } · { fragmentos, monster? } · { sobre } · { monster } · { objeto } (Reanimar, Doble recompensa) · { xp } del pase (se puede combinar con otro)
  function darRecompensa(p, r, azar, fecha) {
    if (!r) return null;
    let xp = 0; if (r.xp) { xp = r.xp; darXpPase(p, r.xp, fecha); }
    let res = null, nuc = 0;
    if (r.nucleos) { nuc = r.nucleos; p.nucleos = (p.nucleos || 0) + r.nucleos; }
    if (r.premium) { p.premium = true; res = { tipo: 'premium' }; }
    if (res) { /* premium ya aplicado */ }
    else if (r.dinero) { p.dinero += r.dinero; res = { tipo: 'dinero', n: r.dinero }; }
    else if (r.fragmentos) res = darFragmentos(p, r.fragmentos, r.monster, azar);
    else if (r.sobre) { p.estadisticas.sobres++; res = { tipo: 'sobre', sobre: r.sobre, cartas: contenidoSobre(p, r.sobre, azar), nucleos: nucleosSobre(p, r.sobre) }; }
    else if (r.monster) res = darMonster(p, r.monster);
    else if (r.objeto) { const n = r.n || 1; p.objetos[r.objeto] = (p.objetos[r.objeto] || 0) + n; res = { tipo: 'objeto', id: r.objeto, n }; }
    else if (nuc && !res) res = { tipo: 'nucleos', n: nuc };
    else if (xp && !res) res = { tipo: 'xp', n: xp };
    if (res && xp && res.tipo !== 'xp') res.xp = xp;
    if (res && nuc && res.tipo !== 'nucleos') res.nucleosExtra = nuc;
    return res;
  }
  function reclamarPase(p, i, op = {}) {
    const e = estadoPase(p, op.fecha), item = op.pago ? e.pago[i] : e.gratis[i];
    if (!item) return { ok: false, motivo: 'Recompensa desconocida' };
    if (op.pago && !premiumActivo(p)) return { ok: false, motivo: 'El pase premium llegará próximamente' };
    if (!item.alcanzado) return { ok: false, motivo: 'Aún no has llegado al nivel ' + item.nivel + ' del pase' };
    if (item.reclamado) return { ok: false, motivo: 'Ya la has recogido' };
    if (op.pago) { p.pase.reclamadosPago.push(item.nivel); return { ok: true, resultado: darRecompensa(p, item.recompensa, op.azar, op.fecha) }; }
    const r = Pase().gratis.reclamar(p.pase, item.nivel, op.fecha || new Date()); if (!r.ok) return { ok: false, motivo: 'Ya la has recogido' };
    return { ok: true, resultado: darRecompensa(p, item.recompensa, op.azar, op.fecha) };
  }
  // Recoge de golpe todo lo disponible del pase (sobres incluidos)
  function reclamarPaseTodo(p, op = {}) {
    const e = estadoPase(p, op.fecha), res = [];
    for (const x of e.gratis) if (x.alcanzado && !x.reclamado) { const r = reclamarPase(p, x.i, op); if (r.ok) res.push(Object.assign({ nivel: x.nivel }, r.resultado)); }
    if (e.premium) for (const x of e.pago) if (x.alcanzado && !x.reclamado) { const r = reclamarPase(p, x.i, Object.assign({}, op, { pago: true })); if (r.ok) res.push(Object.assign({ nivel: x.nivel, pago: true }, r.resultado)); }
    return res;
  }

  function costeEvolucionar(p, id) {
    const c = C(), ev = (c.EVOLUCIONES || {})[id], d = c.MONSTER[id], m = p.coleccion[id];
    if (!ev || !d || !m) return { ok: false, motivo: 'no' };
    const dest = c.MONSTER[ev.a]; if (!dest) return { ok: false, motivo: 'no' };
    if (!m.desbloqueado) return { ok: false, motivo: 'bloqueado' };
    if ((m.nivel || 1) < ev.nivelMin) return { ok: false, motivo: 'nivel', nivelMin: ev.nivelMin, fragmentos: ev.fragmentos, a: ev.a };
    if ((m.fragmentos || 0) < ev.fragmentos) return { ok: false, motivo: 'fragmentos', nivelMin: ev.nivelMin, fragmentos: ev.fragmentos, a: ev.a };
    return { ok: true, fragmentos: ev.fragmentos, nivelMin: ev.nivelMin, a: ev.a, ya: !!(p.coleccion[ev.a] && p.coleccion[ev.a].desbloqueado) };
  }
  function evolucionar(p, id, azar) {
    const c = costeEvolucionar(p, id); if (!c.ok) return c;
    p.coleccion[id].fragmentos -= c.fragmentos;
    const r = darMonster(p, c.a, azar);
    p.estadisticas.evoluciones = (p.estadisticas.evoluciones || 0) + 1;
    avance(p, "evolucion", 1); if (!(c2().EVOLUCIONES || {})[c.a]) avance(p, "evolucion_final", 1); avance(p, "desbloqueados", desbloqueados(p).length);
    return { ok: true, a: c.a, resultado: r, ya: c.ya };
  }

  const c2 = C;

  // ---------- Misiones diarias (00:00 local), semanales (lunes 00:00) y permanentes (logros) ----------
  const M = () => g.KKMisiones, Logros = () => g.KKLogros;
  const PERIODOS = { diaria: () => [C().MISIONES_DIARIAS, C().MISIONES_DIARIAS_CUANTAS || 4], semanal: () => [C().MISIONES_SEMANALES, C().MISIONES_SEMANALES_CUANTAS || 5] };
  // Suma «n» al evento en las misiones del día y la semana y en los logros. Las que guardan un máximo (acumula:'max') se ponen al valor si es mayor.
  function avance(p, evento, n, fecha) {
    const c = C(), f = fecha || p._fecha || new Date(), nuevas = [];
    if (!(n > 0) && evento !== 'desbloqueados') return nuevas;
    if (M() && c.MISIONES_DIARIAS) {
      if (!p.misiones) p.misiones = { diaria: {}, semanal: {} };
      for (const per of Object.keys(PERIODOS)) { const [cat, cuantas] = PERIODOS[per]();
        p.misiones[per] = M().asegurar(p.misiones[per], per, f);
        for (const id of M().registrar(p.misiones[per], cat, per, evento, n, f, cuantas)) nuevas.push({ periodo: per, id }); }
    }
    if (Logros() && c.LOGROS) {
      p.logros = Logros().asegurar(p.logros);
      for (const l of c.LOGROS.filter(l => l.evento === evento || l.id === evento)) {
        const r = l.acumula === 'max' ? Logros().poner(p.logros, c.LOGROS, l.id, n) : Logros().sumar(p.logros, c.LOGROS, l.id, n);
        if (r && (r.nuevo || (r.nuevos || []).length)) nuevas.push({ periodo: 'permanente', id: l.id });
      }
    }
    return nuevas;
  }
  function estadoMisiones(p, periodo, fecha) {
    const c = C(), f = fecha || new Date();
    if (periodo === 'permanente') { const e = Logros().estado(p.logros, c.LOGROS); return { periodo, lista: e.lista.map(x => Object.assign({}, x, { objetivo: x.meta, completada: x.conseguido, reclamada: x.reclamado })), pendientes: e.pendientes }; }
    const [cat, cuantas] = PERIODOS[periodo](); p.misiones[periodo] = M().asegurar(p.misiones[periodo], periodo, f);
    const e = M().estado(p.misiones[periodo], cat, periodo, f, cuantas);
    return { periodo, fin: e.fin, lista: e.misiones, pendientes: e.pendientes };
  }
  const misionesPendientes = (p, fecha) => ['diaria', 'semanal', 'permanente'].reduce((s, per) => s + estadoMisiones(p, per, fecha).pendientes, 0);
  function reclamarMision(p, periodo, id, fecha, azar) {
    const c = C(), f = fecha || new Date(); let r;
    if (periodo === 'permanente') r = Logros().reclamar(p.logros, id, c.LOGROS);
    else { const [cat, cuantas] = PERIODOS[periodo](); r = M().reclamar(p.misiones[periodo], id, cat, periodo, f, cuantas); }
    if (r.ok && r.premio) r.resultado = darRecompensa(p, r.premio, azar, f);
    return r;
  }
  // Compatibilidad con la 0.4 (los tests y la pantalla vieja de logros)
  const estadoLogros = p => Logros().estado(p.logros, C().LOGROS);
  const reclamarLogro = (p, id, azar) => reclamarMision(p, 'permanente', id, null, azar);
  const estadoDiario = (p, fecha) => { const e = estadoMisiones(p, 'diaria', fecha); return { retos: e.lista, pendientes: e.pendientes, fin: e.fin }; };
  const reclamarDiario = (p, id, fecha, azar) => reclamarMision(p, 'diaria', id, fecha, azar);

  // ---------- Habilidades globales y objetos de la tienda ----------
  const HG = () => C().HABILIDADES_GLOBALES || {};
  // Las de mundo se ganan al superar su nivel de jefe; las de tienda, si te queda alguna
  function globalDesbloqueada(p, id) { const h = HG()[id]; if (!h) return false; if (h.desbloqueo) return nivelSuperado(p, h.desbloqueo.nivel); return !!h.tienda; }
  function globalDisponible(p, id) { const h = HG()[id]; if (!globalDesbloqueada(p, id)) return false; return h.tienda ? (p.objetos[id] || 0) > 0 : true; }
  function estadoGlobales(p) {
    return Object.entries(HG()).map(([id, h]) => ({ id, nombre: h.nombre, texto: h.texto, tienda: !!h.tienda, precio: h.tienda ? h.tienda.precio : 0, cantidad: h.tienda ? (p.objetos[id] || 0) : null,
      desbloqueada: globalDesbloqueada(p, id), disponible: globalDisponible(p, id), elegida: p.globales.includes(id), nivelDesbloqueo: h.desbloqueo ? h.desbloqueo.nivel : null, enfriamiento: h.enfriamiento || 0, pasiva: !!h.pasiva }));
  }
  function elegirGlobales(p, ids) {
    const max = C().GLOBALES_MAX || 3, lista = Array.from(new Set(ids || []));
    if (lista.length > max) return { ok: false, motivo: 'Como mucho ' + max + ' habilidades globales' };
    const mala = lista.find(id => !globalDisponible(p, id)); if (mala) return { ok: false, motivo: 'No tienes «' + ((HG()[mala] || {}).nombre || mala) + '»' };
    p.globales = lista; return { ok: true, globales: lista.slice() };
  }
  function comprarObjeto(p, id, n = 1) {
    const h = HG()[id]; if (!h || !h.tienda) return { ok: false, motivo: 'No está a la venta' };
    const precio = h.tienda.precio * n; if (p.dinero < precio) return { ok: false, motivo: 'Te faltan ' + (precio - p.dinero) + ' monedas' };
    p.dinero -= precio; p.objetos[id] = (p.objetos[id] || 0) + n; return { ok: true, id, cantidad: p.objetos[id], precio };
  }
  // Al empezar la batalla se gastan las pasivas (Doble recompensa); Reanimar se gasta al usarla (consumirObjeto)
  function empezarBatalla(p) {
    const globales = p.globales.filter(id => globalDisponible(p, id)).slice(0, C().GLOBALES_MAX || 3);
    const doble = globales.includes('doble_recompensa'); if (doble) consumirObjeto(p, 'doble_recompensa');
    if (doble && !(p.objetos.doble_recompensa > 0)) p.globales = p.globales.filter(x => x !== 'doble_recompensa');
    return { globales, doble };
  }
  function consumirObjeto(p, id) {
    if (!(HG()[id] || {}).tienda || !(p.objetos[id] > 0)) return false;
    p.objetos[id]--; if (!p.objetos[id]) p.globales = p.globales.filter(x => x !== id); return true;
  }

  // Eventos de una batalla que cuentan para misiones y logros (normal e infinito)
  function contarBatalla(p, op, f) {
    p.estadisticas.aliens += op.matados || 0; p.estadisticas.globales += op.globales || 0; p.estadisticas.cascos += op.cascos || 0; p.estadisticas.escudos += op.escudos || 0;
    p.estadisticas.habilidades = (p.estadisticas.habilidades || 0) + (op.habilidades || 0);
    avance(p, 'aliens', op.matados || 0, f); avance(p, 'coloca', op.colocados || 0, f);
    avance(p, 'energia', op.energiaRecogida || 0, f); avance(p, 'habilidad', op.habilidades || 0, f);
    avance(p, 'global', op.globales || 0, f); avance(p, 'casco', op.cascos || 0, f); avance(p, 'escudo', op.escudos || 0, f);
  }
  // Fin del modo infinito: «Terminar y cobrar» (cobrar: true) o derrota pagan lo mismo por oleadas superadas (C.pagoInfinito); cobrar no cuenta como derrota
  function terminarInfinito(p, res = {}) {
    const c = C(), f = res.fecha, superadas = Math.max(0, res.oleadasSuperadas !== undefined ? res.oleadasSuperadas | 0 : Math.max(0, (res.oleadas | 0) - 1));
    const oleadas = res.oleadas || superadas, puntos = res.puntos || 0;
    // 0.8 · evento «Monster infinito»: récord aparte por semana (y jefe); el récord del infinito normal no cambia
    let rec = p.infinito || (p.infinito = { oleadas: 0, puntos: 0 });
    if (res.evento) { const e = p.infinitoEvento; rec = p.infinitoEvento = e && e.semana === res.evento.semana ? e : { semana: res.evento.semana, jefe: res.evento.jefe, oleadas: 0, puntos: 0 }; }
    const recordOleadas = superadas > (rec.oleadas || 0), recordPuntos = puntos > (rec.puntos || 0);
    if (recordOleadas) rec.oleadas = superadas;
    if (recordPuntos) rec.puntos = puntos;
    rec.ultimo = { oleadas, superadas, puntos, matados: res.matados || 0, tiempo: res.tiempo || 0, cobrado: !!res.cobrar };
    p.estadisticas.partidas++; p.estadisticas.infinitos++; if (!res.cobrar) p.estadisticas.derrotas++;
    contarBatalla(p, res, f);
    avance(p, 'infinito_oleada', superadas, f); avance(p, 'infinito_oleadas', Math.max(rec.oleadas, (p.infinito || {}).oleadas || 0), f);
    let dinero = c.pagoInfinito ? c.pagoInfinito(superadas) : Math.min(400, 10 + superadas * 8);
    if (res.doble) dinero *= 2;
    p.dinero += dinero;
    const nucleos = c.NUCLEOS && c.NUCLEOS.infinito ? c.NUCLEOS.infinito(superadas) : 0; p.nucleos = (p.nucleos || 0) + nucleos;   // 0.5.1
    const xp = Math.round((c.PASE.xpDerrota || 10) + superadas * 4); darXpPase(p, xp, f);
    return { dinero, xp, nucleos, superadas, recordOleadas, recordPuntos, rec, cobrado: !!res.cobrar, evento: res.evento || null };
  }

  // ---------- 0.5.1 · Códigos (botón «Código»): cada uno se canjea una vez por partida guardada ----------
  const normalizarCodigo = t => String(t || '').trim().toLowerCase().replace(/\s+/g, '');
  function canjearCodigo(p, texto, fecha) {   // kk-comun KKCodigos (una vez por partida); si no está cargado, la versión propia
    const c = C(); if (!p.codigos || typeof p.codigos !== 'object') p.codigos = {};
    const k0 = normalizarCodigo(texto), d0 = (c.CODIGOS || {})[k0];
    if (d0 && d0.repetible) {   // 0.7: códigos repetibles (greenmoney): se canjean todas las veces que se quiera
      const reg = p.codigos[k0] && typeof p.codigos[k0] === 'object' ? p.codigos[k0] : { veces: 0 };
      reg.veces = (reg.veces || 0) + 1; reg.ultima = Date.now(); p.codigos[k0] = reg;
      return { ok: true, codigo: k0, texto: d0.texto, repetible: true, veces: reg.veces, resultado: darRecompensa(p, d0.premio, null, fecha) };
    }
    if (g.KKCodigos) {
      const r = g.KKCodigos.crear(c.CODIGOS || {}).canjear(p.codigos, texto, { fecha, puede: def => def.premio.premium && p.premium ? 'Ya tenías el pase premium' : null });
      if (!r.ok) return { ok: false, motivo: r.motivo };
      return { ok: true, codigo: r.codigo, texto: r.texto, resultado: darRecompensa(p, r.premio, null, fecha) };
    }
    const k = normalizarCodigo(texto), def = (c.CODIGOS || {})[k];
    if (!k) return { ok: false, motivo: 'Escribe un código' };
    if (!def) return { ok: false, motivo: 'Ese código no existe' };
    if (p.codigos[k]) return { ok: false, motivo: 'Ya canjeaste este código' };
    if (def.premio.premium && p.premium) { p.codigos[k] = Date.now(); return { ok: false, motivo: 'Ya tenías el pase premium' }; }
    p.codigos[k] = Date.now();
    const resultado = darRecompensa(p, def.premio, null, fecha);
    return { ok: true, codigo: k, texto: def.texto, resultado };
  }

  // ---------- 0.5.1 · Tienda de Núcleos: fragmentos de 3 Monster que cambian cada día (00:00, hora local) ----------
  const diaLocal = (f = new Date()) => f.getFullYear() + '-' + String(f.getMonth() + 1).padStart(2, '0') + '-' + String(f.getDate()).padStart(2, '0');
  function hashTexto(t) { let h = 2166136261; for (const ch of String(t)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; }
  function tiendaNucleos(p, fecha = new Date()) {
    const c = C(), T = c.NUCLEOS.tienda, dia = diaLocal(fecha);
    if (!p.tiendaNucleos || p.tiendaNucleos.dia !== dia) p.tiendaNucleos = { dia, compras: {} };
    // candidatos: los que pueden salir ya en sobres (según el mundo) y no están al máximo; con semilla del día y de la partida (siempre los mismos ese día)
    const mundo = mundoMaximo(p), lleno = id => { const m = p.coleccion[id]; return m && m.desbloqueado && m.nivel >= c.NIVEL_MAX; };
    const vale = id => !c.MONSTER[id].exclusivo && !(c.MONSTER[id].mundoMin > mundo);   // 0.7: sin los exclusivos de la torre
    let cand = Object.keys(c.MONSTER).filter(id => vale(id) && !lleno(id));
    if (cand.length < T.monsterPorDia) cand = Object.keys(c.MONSTER).filter(vale);
    const a = g.KKAzar.crear(hashTexto(dia + '|' + (p.id || ''))), lista = a.barajar(cand.slice()).slice(0, T.monsterPorDia);
    const fin = new Date(fecha); fin.setHours(24, 0, 0, 0);
    return { dia, msRestantes: fin - fecha, nucleos: p.nucleos || 0, max: T.maxPorDia,
      ofertas: lista.map(id => { const d = c.MONSTER[id], comprados = p.tiendaNucleos.compras[id] || 0, m = p.coleccion[id] || {};
        return { id, nombre: d.nombre, rareza: d.rareza, precio: T.precio[d.rareza] || 1, comprados, quedan: Math.max(0, T.maxPorDia - comprados), desbloqueado: !!m.desbloqueado, nivel: m.nivel || 1, fragmentos: m.fragmentos || 0 }; }) };
  }
  function comprarConNucleos(p, id, n = 1, fecha = new Date()) {
    const t = tiendaNucleos(p, fecha), o = t.ofertas.find(x => x.id === id);
    n = Math.floor(+n || 0);
    if (!o) return { ok: false, motivo: 'Hoy no está a la venta' };
    if (n < 1) return { ok: false, motivo: 'Cantidad no válida' };
    if (o.quedan <= 0) return { ok: false, motivo: 'Ya compraste el máximo de hoy (' + t.max + ')' };
    if (n > o.quedan) return { ok: false, motivo: 'Hoy solo quedan ' + o.quedan + ' fragmentos de ' + o.nombre };
    const coste = o.precio * n; if ((p.nucleos || 0) < coste) return { ok: false, motivo: 'Te faltan ' + (coste - (p.nucleos || 0)) + ' núcleos' };
    p.nucleos -= coste; p.tiendaNucleos.compras[id] = (p.tiendaNucleos.compras[id] || 0) + n; p.coleccion[id].fragmentos += n;
    return { ok: true, id, n, coste, nucleos: p.nucleos, comprados: p.tiendaNucleos.compras[id] };
  }
  // ---------- 0.5.1 · Inventario: todo lo que tiene el jugador, en un vistazo ----------
  function inventario(p) {
    const c = C(), HGc = c.HABILIDADES_GLOBALES || {};
    return { dinero: p.dinero, nucleos: p.nucleos || 0, fragmentos: Object.values(p.coleccion).reduce((s, m) => s + (m.fragmentos || 0), 0),
      monster: desbloqueados(p).length, totalMonster: Object.keys(c.MONSTER).length, premium: !!p.premium,
      objetos: Object.keys(HGc).filter(id => HGc[id].tienda).map(id => ({ id, nombre: HGc[id].nombre, cantidad: p.objetos[id] || 0, texto: HGc[id].texto })),
      globales: Object.keys(HGc).filter(id => HGc[id].desbloqueo).map(id => ({ id, nombre: HGc[id].nombre, desbloqueada: globalDesbloqueada(p, id), nivel: HGc[id].desbloqueo.nivel })),
      fragmentosPor: Object.entries(p.coleccion).filter(([id, m]) => m.fragmentos > 0 && c.MONSTER[id]).sort((a, b) => b[1].fragmentos - a[1].fragmentos).map(([id, m]) => ({ id, nombre: c.MONSTER[id].nombre, n: m.fragmentos })),
      codigos: Object.keys(p.codigos || {}), estrellas: estrellasTotales(p), estrellasMax: c.NIVELES.length * 3, sobreGratis: sobreGratis(p) };
  }


  // ---------- 0.7 · Torre por niveles (modo permanente, se abre al terminar el Mundo 3) ----------
  // Vuelve a la planta 1 cada lunes a las 00:00 (hora local); antes se puede reiniciar pagando C.TORRE.costeReinicio núcleos.
  function semanaLocal(f = new Date()) { const d = new Date(f); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return diaLocal(d); }
  function torreDisponible(p) { const T = C().TORRE; return !!T && nivelSuperado(p, T.desbloqueo.nivel); }
  function estadoTorre(p, fecha = new Date()) {
    const c = C(), T = c.TORRE, sem = semanaLocal(fecha);
    if (!p.torre || typeof p.torre !== 'object') p.torre = { semana: sem, superadas: 0, mejor: 0, completas: 0, reinicios: 0, victorias: 0 };
    let reiniciada = false;
    if (p.torre.semana !== sem) { reiniciada = p.torre.superadas > 0; p.torre.semana = sem; p.torre.superadas = 0; }
    const lunes = new Date(fecha); lunes.setHours(0, 0, 0, 0); lunes.setDate(lunes.getDate() - ((lunes.getDay() + 6) % 7) + 7);
    const sup = p.torre.superadas;
    return { disponible: torreDisponible(p), desbloqueo: T.desbloqueo, superadas: sup, actual: sup >= T.plantas ? null : sup + 1, completa: sup >= T.plantas, mejor: p.torre.mejor || 0,
      completas: p.torre.completas || 0, reinicios: p.torre.reinicios || 0, costeReinicio: T.costeReinicio, puedeReiniciar: sup > 0 && (p.nucleos || 0) >= T.costeReinicio,
      proximoReinicio: lunes, msReinicio: lunes - fecha, reiniciada, semana: sem,
      plantas: Array.from({ length: T.plantas }, (_, i) => { const n = i + 1; return { n, jefe: T.jefes.includes(n), jefeTorre: c.jefeTorre ? c.jefeTorre(n, sem) : null, premio: T.premios[n], estado: n <= sup ? 'superada' : n === sup + 1 ? 'actual' : 'bloqueada' }; }) };
  }
  function darPremioTorre(p, r, fecha) {   // un premio de planta o el contenido de un cofre: monedas, núcleos, objetos, Monster y título
    const c = C(), items = [];
    if (r.dinero) { p.dinero += r.dinero; items.push({ tipo: 'dinero', n: r.dinero }); }
    if (r.nucleos) { p.nucleos = (p.nucleos || 0) + r.nucleos; items.push({ tipo: 'nucleos', n: r.nucleos }); }
    for (const [id, n] of Object.entries(r.objetos || {})) { p.objetos[id] = (p.objetos[id] || 0) + n; items.push({ tipo: 'objeto', id, n }); }
    if (r.monster) items.push(darMonster(p, r.monster));
    if (r.titulo) { if (!p.titulos || typeof p.titulos !== 'object') p.titulos = {}; const nuevo = !p.titulos[r.titulo]; if (nuevo) p.titulos[r.titulo] = (fecha || new Date()).getTime ? (fecha || new Date()).getTime() : Date.now();
      if (!p.titulo) p.titulo = r.titulo; items.push({ tipo: 'titulo', id: r.titulo, nombre: c.TITULOS[r.titulo].nombre, nuevo }); }
    return items;
  }
  function terminarTorre(p, planta, gano, op = {}) {
    const c = C(), T = c.TORRE, f = op.fecha || new Date(), e = estadoTorre(p, f);
    if (!e.disponible) return { ok: false, motivo: T.desbloqueo.texto };
    if (planta !== e.actual) return { ok: false, motivo: 'Esa planta no toca ahora' };
    p.estadisticas.partidas++; contarBatalla(p, op, f);
    if (!gano) { p.estadisticas.derrotas++; darXpPase(p, c.PASE.xpDerrota, f); return { ok: true, gano: false, planta, premio: null, items: [] }; }
    p.estadisticas.victorias++; p.torre.victorias = (p.torre.victorias || 0) + 1;
    p.torre.superadas = planta; if (planta > (p.torre.mejor || 0)) p.torre.mejor = planta;
    const r = T.premios[planta], items = darPremioTorre(p, r, f), completa = planta >= T.plantas;
    if (completa) p.torre.completas = (p.torre.completas || 0) + 1;
    const xp = c.PASE.xpVictoria + 4 * planta; darXpPase(p, xp, f);
    avance(p, 'victoria', 1, f); avance(p, 'torre', 1, f); avance(p, 'desbloqueados', desbloqueados(p).length, f);
    return { ok: true, gano: true, planta, premio: r, cofre: r.cofre || null, items, xp, completa, siguiente: completa ? null : planta + 1, subidaPase: p.ultimaSubidaPase || null };
  }
  function reiniciarTorre(p, fecha = new Date()) {
    const c = C(), e = estadoTorre(p, fecha);
    if (!e.disponible) return { ok: false, motivo: c.TORRE.desbloqueo.texto };
    if (e.superadas === 0) return { ok: false, motivo: 'La torre ya está en la planta 1' };
    if ((p.nucleos || 0) < c.TORRE.costeReinicio) return { ok: false, motivo: 'Te faltan ' + (c.TORRE.costeReinicio - (p.nucleos || 0)) + ' núcleos' };
    p.nucleos -= c.TORRE.costeReinicio; p.torre.superadas = 0; p.torre.reinicios = (p.torre.reinicios || 0) + 1;
    return { ok: true, coste: c.TORRE.costeReinicio, nucleos: p.nucleos };
  }
  // Modos de juego (C.MODOS): disponibles, bloqueados y temporales activos
  function estadoModos(p, fecha = new Date()) {
    const c = C(), dia = diaLocal(fecha);
    return (c.MODOS_CATEGORIAS || []).map(cat => ({ id: cat.id, nombre: cat.nombre, vacio: cat.vacio,
      modos: (c.MODOS || []).filter(m => m.categoria === cat.id && (!m.desde || dia >= m.desde) && (!m.hasta || dia <= m.hasta))
        .map(m => Object.assign({}, m, { bloqueado: !!(m.desbloqueo && !nivelSuperado(p, m.desbloqueo.nivel)) })) }));
  }

  // ---------- Final de un nivel ----------
  function terminarNivel(p, idNivel, gano, op = {}) {
    const c = C(), N = c.NIVELES.find(n => n.id === idNivel); if (!N) throw new Error('Nivel desconocido');
    const dif = op.dificultad === 'dificil' ? 'dificil' : 'normal', D = (c.DIFICULTAD || {})[dif] || { oro: 1 }, f = op.fecha;
    const reg = p.niveles[idNivel] || (p.niveles[idNivel] = { ganado: 0, jugado: 0, mejorTiempo: null });
    const r = dif === 'dificil' ? (reg.dificil || (reg.dificil = { ganado: 0, jugado: 0, mejorTiempo: null })) : reg;
    reg.jugado++; if (r !== reg) r.jugado = (r.jugado || 0) + 1; p.estadisticas.partidas++;
    const primera = gano && !nivelSuperado(p, idNivel), primeraDif = gano && r.ganado === 0;
    let dinero, xp, regalo = null;
    if (gano) {
      dinero = primera ? N.dinero.primera : primeraDif && dif === 'dificil' ? Math.round((N.dinero.primera + N.dinero.repetir) / 2) : N.dinero.repetir; r.ganado++; p.estadisticas.victorias++;
      if (op.tiempo && (!r.mejorTiempo || op.tiempo < r.mejorTiempo)) r.mejorTiempo = op.tiempo;
      const est = op.estrellas || 1; if (!(r.estrellas >= est)) r.estrellas = est;
      xp = c.PASE.xpVictoria + c.PASE.xpVictoriaPorNivel * idNivel;
      if (primera && c.PRIMERA_VICTORIA_REGALO[idNivel]) regalo = darRecompensa(p, c.PRIMERA_VICTORIA_REGALO[idNivel], op.azar, f);
    } else { dinero = Math.round(N.dinero.repetir * c.DINERO_DERROTA); xp = c.PASE.xpDerrota; p.estadisticas.derrotas++; }
    dinero = Math.round(dinero * (D.oro || 1)); if (dif === 'dificil') xp = Math.round(xp * 1.25);
    if (op.doble) dinero *= 2;
    p.dinero += dinero; darXpPase(p, xp, f);
    contarBatalla(p, op, f);
    if (gano) { avance(p, 'victoria', 1, f); if ((op.estrellas || 1) >= 3) avance(p, 'tres_estrellas', 1, f);
      if (dif === 'dificil') { p.estadisticas.victoriasDificil++; avance(p, 'victoria_dificil', 1, f); if (N.jefe) avance(p, 'jefe_dificil', 1, f); }
      if (N.jefe) { avance(p, 'jefe', 1, f); if ((op.estrellas || 1) >= 3) avance(p, 'jefe3_' + idNivel, 1, f); }
      if (idNivel % 10 === 0) avance(p, 'mundo' + (idNivel / 10), 1, f);
      if (c.climaDe && c.climaDe(N)) avance(p, 'victoria_clima', 1, f); }   // 0.6 · batallas ganadas con clima
    avance(p, 'desbloqueados', desbloqueados(p).length, f);
    const sig = c.NIVELES.find(n => n.id === idNivel + 1);
    return { gano, primera, dinero, xp, regalo, dificultad: dif, doble: !!op.doble, estrellas: gano ? (op.estrellas || 1) : 0, siguiente: gano && sig ? idNivel + 1 : null, subidaPase: p.ultimaSubidaPase || null };
  }

  g.MVAProgreso = { sobreGratis, abrirSobreGratis, estadoCasilla, casillaCentrar, estrellasNivel, estrellasTotales, nuevo, migrar, validar, desbloqueados, nivelDisponible, nivelSuperado, mundoDisponible, mundoMaximo, nivelPendiente,
    tamMazo, validarMazo, costeSubir, mejorar, darMonster, darFragmentos,
    abrirSobre, contenidoSobre, sincronizarPase, migrarRetirados, estadoPase, darXpPase, reclamarPase, reclamarPaseTodo, darRecompensa, terminarNivel,
    costeEvolucionar, evolucionar, avance, estadoMisiones, misionesPendientes, reclamarMision, estadoDiario, reclamarDiario, estadoLogros, reclamarLogro, terminarInfinito,
    estadoGlobales, elegirGlobales, globalDesbloqueada, globalDisponible, comprarObjeto, empezarBatalla, consumirObjeto,
    canjearCodigo, normalizarCodigo, semanaLocal, torreDisponible, estadoTorre, terminarTorre, reiniciarTorre, darPremioTorre, estadoModos, tiendaNucleos, comprarConNucleos, inventario, premiumActivo, nucleosSobre, diaLocal };
  if (typeof module !== 'undefined' && module.exports) module.exports = g.MVAProgreso;
})(typeof window !== 'undefined' ? window : globalThis);
