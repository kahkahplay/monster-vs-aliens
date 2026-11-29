/* Monster vs Aliens · música y efectos (sin Phaser). Volúmenes 0–100 del perfil (ajustes.musica / ajustes.sonido).
   Los archivos están en www/audio/ (CC0: cynicmusic y Kenney; ver audio/LICENCIAS.md).
   0.5.1 (PWA para iPhone): Safari no reproduce .ogg → hay copia .m4a (AAC) de cada pista y se elige con canPlayType.
   El audio se desbloquea con el primer toque (pointerdown/touchend/click: iOS solo deja sonar tras un gesto) y los efectos
   van por Web Audio (búferes decodificados: suenan aunque no sean fruto de un toque). Si no hay Web Audio, HTML Audio como antes. */
(function (g) {
  'use strict';
  const pistas = {
    menu: 'audio/musica_menu.ogg', batalla: 'audio/musica_batalla.ogg'
  };
  const sfx = {
    clic: 'audio/sfx_clic.ogg', colocar: 'audio/sfx_colocar.ogg', ok: 'audio/sfx_ok.ogg', error: 'audio/sfx_error.ogg',
    energia: 'audio/sfx_energia.ogg', habilidad: 'audio/sfx_habilidad.ogg', retirar: 'audio/sfx_retirar.ogg',
    sobre: 'audio/sfx_sobre.ogg', golpe: 'audio/sfx_golpe.ogg', muerte: 'audio/sfx_muerte.ogg',
    victoria: 'audio/sfx_victoria.ogg', derrota: 'audio/sfx_derrota.ogg'
  };
  // formato: .ogg (Android/Chrome) o .m4a (Safari/iPhone)
  const prueba = typeof Audio !== 'undefined' ? new Audio() : null;
  const ogg = !prueba || !prueba.canPlayType || !!prueba.canPlayType('audio/ogg; codecs="vorbis"');
  if (!ogg) { for (const t of [pistas, sfx]) for (const k in t) t[k] = t[k].replace(/\.ogg$/, '.m4a'); }
  const AC = g.AudioContext || g.webkitAudioContext;
  let ctx = null; const buf = {}, cargando = {};
  function contexto() { if (!ctx && AC) { try { ctx = new AC(); } catch (_) { ctx = null; } } return ctx; }
  function cargar(id) {
    const c = contexto(); if (!c || buf[id] || cargando[id] || typeof fetch === 'undefined') return;
    cargando[id] = fetch(sfx[id]).then(r => r.arrayBuffer()).then(a => new Promise((ok, ko) => { const pr = c.decodeAudioData(a, ok, ko); if (pr && pr.then) pr.then(ok, ko); }))
      .then(b => { buf[id] = b; }).catch(() => { cargando[id] = null; });
  }
  let musicaVol = 0.8, sonidoVol = 0.8, actual = null, musica = null, desbloqueado = false, enFondo = false;
  const cache = {};
  function volM() { return Math.max(0, Math.min(1, musicaVol / 100)); }
  function volS() { return Math.max(0, Math.min(1, sonidoVol / 100)); }
  function audio(src, loop) {
    const a = new Audio(src); a.loop = !!loop; a.preload = 'auto'; return a;
  }
  function aplicar() {
    if (musica) { musica.volume = volM(); if (volM() === 0 || enFondo) { musica.pause(); } else if (desbloqueado && musica.paused && actual) musica.play().catch(() => {}); }
  }
  function volumenes(m, s) {
    if (m !== undefined) musicaVol = +m; if (s !== undefined) sonidoVol = +s;
    aplicar();
  }
  function tocarMusica(id) {
    if (actual === id && musica && !musica.paused) { aplicar(); return; }
    if (musica) { musica.pause(); musica = null; }
    actual = id;
    const src = pistas[id]; if (!src || volM() === 0) return;
    musica = audio(src, true); musica.volume = volM();
    if (enFondo) return;   // en segundo plano no suena: arrancará al volver (reanudar)
    const play = () => musica && musica.play().then(() => { desbloqueado = true; }).catch(() => {});
    play();
  }
  function pararMusica() { if (musica) { musica.pause(); } actual = null; musica = null; }
  function efecto(id) {
    if (volS() === 0 || enFondo) return;
    const src = sfx[id]; if (!src) return;
    if (ctx && desbloqueado && ctx.state === 'running') {
      if (buf[id]) { try { const f = ctx.createBufferSource(), v = ctx.createGain(); f.buffer = buf[id]; v.gain.value = volS(); f.connect(v); v.connect(ctx.destination); f.start(0); activos.add(f); f.onended = () => activos.delete(f); } catch (_) { } return; }
      cargar(id);
    }
    try {
      let a = cache[id];
      if (!a || !a.paused) { a = audio(src, false); cache[id] = a; }
      a.volume = volS(); a.currentTime = 0;
      a.play().then(() => { desbloqueado = true; }).catch(() => {});
    } catch (_) { }
  }
  const activos = new Set();
  function desbloquear() {
    desbloqueado = true; if (musica && musica.paused && volM() > 0 && !enFondo) musica.play().catch(() => {});
    const c = contexto();
    if (c) {
      try { if (c.state !== 'running') c.resume(); const b = c.createBuffer(1, 1, 22050), f = c.createBufferSource(); f.buffer = b; f.connect(c.destination); f.start(0); } catch (_) { }   // iOS: un sonido mudo dentro del gesto
      for (const id in sfx) cargar(id);
    }
    if (!c || c.state === 'running') quitarEscuchas();
  }
  const GESTOS = ['pointerdown', 'touchend', 'click', 'keydown'];
  function quitarEscuchas() { for (const e of GESTOS) document.removeEventListener(e, desbloquear, true); }
  // 0.5: la app pasa a segundo plano → se para TODO (música y efectos que estén sonando); al volver, sigue la música donde iba
  function pausarTodo() {
    enFondo = true;
    if (musica) musica.pause();
    for (const a of Object.values(cache)) { try { a.pause(); } catch (_) { } }
    for (const f of activos) { try { f.stop(); } catch (_) { } } activos.clear();
    if (ctx && ctx.state === 'running' && ctx.suspend) ctx.suspend().catch(() => {});
  }
  function reanudar() {
    enFondo = false;
    if (ctx && ctx.state === 'suspended' && desbloqueado) ctx.resume().catch(() => {});
    if (musica && musica.paused && actual && volM() > 0) musica.play().then(() => { desbloqueado = true; }).catch(() => {});
  }
  const estado = () => ({ enFondo, sonando: !!(musica && !musica.paused), actual, formato: ogg ? 'ogg' : 'm4a', webAudio: !!ctx, ctx: ctx ? ctx.state : null, desbloqueado, efectosListos: Object.keys(buf).length });
  if (typeof document !== 'undefined') for (const e of GESTOS) document.addEventListener(e, desbloquear, true);
  g.MVASonido = { volumenes, tocarMusica, pararMusica, efecto, desbloquear, pausarTodo, reanudar, estado, pistas, sfx };
  if (typeof module !== 'undefined' && module.exports) module.exports = g.MVASonido;
})(typeof window !== 'undefined' ? window : globalThis);
