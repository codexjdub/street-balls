// Starts everything and moves between the menu, the game and the final score.
(function () {
  const SH = window.SH, STEP = SH.config.step, $ = s => document.querySelector(s), Q = new URLSearchParams(location.search);
  const screens = ['menu', 'pause', 'over', 'help'], load = $('#load'), bar = $('#load b'), wait = () => new Promise(r => setTimeout(r, 20));
  const saved = (() => { try { return JSON.parse(localStorage.getItem('street-hoops')) || {}; } catch (e) { return {}; } })(), set = Object.assign({ who: 'tempo', level: 'rookie', target: '11', music: true, sound: true }, saved), save = () => { try { localStorage.setItem('street-hoops', JSON.stringify(set)); } catch (e) { /* private window */ } };
  let stage, hud, sound, input, game, ai = [], human = -1, mode = 'load', acc = 0, last = 0, wiped = false, helpFrom = 'menu';

  const show = name => { for (const s of screens) $('#' + s).hidden = s !== name; const f = name && $('#' + name).querySelector('.go'); if (f) f.focus({ preventScroll: true }); };
  const labels = () => { for (const b of document.querySelectorAll('[data-act=music]')) b.textContent = `Music ${set.music ? 'on' : 'off'}`; for (const b of document.querySelectorAll('[data-act=sound]')) b.textContent = `Sound ${set.sound ? 'on' : 'off'}`; };

  function demo() { // two computer players keep the menu alive
    game = new SH.Game({ seed: Date.now() & 0xffff, target: 99 }); ai = [new SH.AI(0, 'legend', 7), new SH.AI(1, 'baller', 8)]; human = -1; stage.mode = 'menu'; stage.show(game, -1); mode = 'menu'; input.playing = false; $('#hud').hidden = $('#touch').hidden = true; $('#fx').classList.remove('gb'); document.body.classList.remove('full'); show('menu');
  }
  function start() {
    const foe = set.who === 'tempo' ? 'brick' : 'tempo', seed = Q.has('seed') ? +Q.get('seed') : (Math.random() * 1e9) | 0; human = 0; game = new SH.Game({ players: [set.who, foe], target: +set.target, seed, first: 0 }); ai = [null, new SH.AI(1, set.level, seed + 1)]; if (Q.has('auto')) ai[0] = new SH.AI(0, Q.get('auto') || 'baller', 5);
    stage.mode = 'play'; stage.show(game, human); hud.begin(game, human); mode = 'play'; input.clear(); input.playing = true; wiped = false; $('#hud').hidden = false; $('#touch').hidden = input.kind !== 'touch'; show(null); if (document.activeElement) document.activeElement.blur(); hud.wipe(set.who);
  }
  function pause(on) { if (on && mode === 'play') { mode = 'pause'; input.playing = false; input.clear(); sound.pause(true); show('pause'); } else if (!on && mode === 'pause') { mode = 'play'; input.playing = true; input.clear(); sound.pause(false); show(null); if (document.activeElement) document.activeElement.blur(); } }

  const acts = {
    help() { helpFrom = mode === 'pause' ? 'pause' : 'menu'; show('help'); }, back() { show(helpFrom); }, resume() { pause(false); }, again() { start(); }, quit() { sound.pause(false); demo(); },
    music() { set.music = !set.music; sound.setMusic(set.music); labels(); save(); }, sound() { set.sound = !set.sound; sound.mute(!set.sound); labels(); save(); },
  };
  function wire() {
    for (const k of ['who', 'level', 'target']) for (const i of document.querySelectorAll(`input[name=${k}]`)) { i.checked = i.value === String(set[k]); i.addEventListener('change', () => { set[k] = i.value; save(); sound.start(); sound.spray(0.18); }); }
    $('#play').addEventListener('click', () => { sound.start(); sound.spray(0.5); start(); }); $('#pauseBtn').addEventListener('click', () => pause(true)); for (const b of document.querySelectorAll('[data-act]')) b.addEventListener('click', () => { sound.start(); sound.click(); acts[b.dataset.act](); });
    addEventListener('pointerdown', () => sound.start(), { once: true }); addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
    input.menu = a => {
      if (a.startsWith('Arrow') || a === 'Enter') { // arrows walk the menu: up and down between rows, left and right along one
        const s = screens.map(n => $('#' + n)).find(n => !n.hidden), on = document.activeElement; if (!s) return false; const radio = on && on.type === 'radio' && s.contains(on); if (a === 'Enter') { if (radio) s.querySelector('.go').click(); return radio; } if (radio && (a === 'ArrowLeft' || a === 'ArrowRight')) return false;
        const stops = [...s.querySelectorAll('input,button')].filter(e => e.type !== 'radio' || e.checked), i = stops.findIndex(e => e === on || (radio && e.name === on.name)), d = a === 'ArrowDown' || a === 'ArrowRight' ? 1 : -1; if (stops.length < 2) return false; stops[i < 0 ? 0 : (i + d + stops.length) % stops.length].focus(); return true;
      }
      if (a === 'blur') return pause(true); if (a === 'mute') return acts.sound(); if (a === 'pause') { if (!$('#help').hidden) return acts.back(); return pause(mode === 'play'); }
      const s = screens.map(n => $('#' + n)).find(n => !n.hidden); if (!s) return; const all = [...s.querySelectorAll('input,button')], i = all.indexOf(document.activeElement); if (a === 'ok') { const e = document.activeElement; if (e && e.click) e.click(); } else all[(i + (a === 'next' ? 1 : -1) + all.length) % all.length].focus();
    };
  }

  function step() {
    stage.keep(); const inputs = ai.map(a => a && a.think(game, STEP)); if (human >= 0 && !ai[human]) inputs[human] = input.read(stage.fwd); game.update(STEP, inputs);
    for (const e of game.drain()) { stage.on(e); if (human >= 0) { hud.on(e); sound.event(e, human); } if (e.type === 'swap') wiped = false; if (e.type === 'over' && human >= 0) finish(); }
    if (human >= 0 && game.phase === 'scored' && game.winner < 0 && !wiped && game.phaseT > SH.config.phase.swap - 0.34) { wiped = true; hud.wipe(game.p[game.next].id); sound.spray(0.5); }
  }
  // The final screen waits for the last basket to play out, then wipes over to the winner.
  function finish() { const g = game, still = () => game === g && mode === 'play'; setTimeout(() => { if (!still()) return; hud.wipe(g.p[g.winner].id); sound.spray(0.5); setTimeout(() => { if (!still()) return; mode = 'over'; input.playing = false; hud.result(g, human); stage.podium(); stage.cheer('up', 6); $('#hud').hidden = $('#touch').hidden = true; show('over'); }, 370); }, 500); }

  function frame(now) {
    requestAnimationFrame(frame); const raw = now - last; last = now; const dt = Math.min(0.1, raw / 1000); input.poll(); if (mode === 'pause') return;
    const pace = stage.pace(dt), gdt = dt * pace; acc += gdt; let n = 0; while (acc >= STEP && n++ < 8) { step(); acc -= STEP; } if (n > 7) acc = 0;
    stage.render(dt, acc / STEP, gdt); if (human >= 0 && mode === 'play') { hud.update(stage, input.kind === 'keys' && input.arrows ? 'arrows' : input.kind); $('#touch').hidden = input.kind !== 'touch'; } if (!Q.has('fixed') && raw < 1500) stage.tune(raw);
  }

  async function boot() {
    const tick = async k => { bar.style.transform = `scaleX(${k})`; await wait(); };
    await Promise.all(['"Bowlby One"', '"Sedgwick Ave Display"', '600 20px "Barlow Condensed"'].map(f => document.fonts.load(f.includes('px') ? f : `40px ${f}`))); await tick(0.88);
    const phone = matchMedia('(pointer: coarse)').matches; stage = new SH.Stage($('#game'), { low: Q.has('low') || phone }); await tick(0.95); hud = new SH.Hud(); sound = new SH.Sound(); sound.on = set.sound; sound.music = set.music; input = new SH.Input(); input.bind($('#touch')); wire(); labels(); demo();
    if (Q.has('play')) start(); stage.render(0.016, 1, 0.016); await tick(1); load.classList.add('done'); last = performance.now(); requestAnimationFrame(frame); SH.app = { get game() { return game; }, get mode() { return mode; }, stage, hud, sound, input, start, step }; window.done = 1;
  }
  boot().catch(e => { console.error(e); load.innerHTML = '<span>The court would not load</span><p>This game needs a browser with 3D graphics (WebGL) turned on. Try a current version of Chrome, Edge, Firefox or Safari.</p>'; });
})();
