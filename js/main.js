// Starts everything and moves between the menu, the game and the final score.
(function () {
  const SH = window.SH, STEP = SH.config.step, $ = s => document.querySelector(s), Q = new URLSearchParams(location.search);
  const screens = ['menu', 'versus', 'team', 'pause', 'over', 'help'], load = $('#load'), bar = $('#load b'), wait = () => new Promise(r => setTimeout(r, 20));
  const saved = (() => { try { return JSON.parse(localStorage.getItem('street-hoops')) || {}; } catch (e) { return {}; } })(), set = Object.assign({ size: '1', team: 'blacktop', who: 'tempo', foe: 'brick', level: 'rookie', target: '11', rest: {}, music: true, sound: true, fps: false }, saved), save = () => { try { localStorage.setItem('street-hoops', JSON.stringify(set)); } catch (e) { /* private window */ } };
  let stage, hud, sound, input, game, ai = [], squads = null, mine = -1, pressed = false, stale = false, steer = -1, human = -1, mode = 'load', acc = 0, last = 0, wiped = false, helpFrom = 'menu';

  const show = name => { for (const s of screens) $('#' + s).hidden = s !== name; const f = name && $('#' + name).querySelector('.go'); if (f) f.focus({ preventScroll: true }); };
  const labels = () => { for (const h of document.querySelectorAll('.hush')) { h.hidden = !/iP(hone|ad|od)/.test(navigator.userAgent) && !(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); h.style.visibility = set.sound ? '' : 'hidden'; } for (const b of document.querySelectorAll('[data-act=music]')) { b.textContent = `Music ${set.music && set.sound ? 'on' : 'off'}`; b.disabled = !set.sound; } for (const b of document.querySelectorAll('[data-act=sound]')) b.textContent = `Sound ${set.sound ? 'on' : 'off'}`; $('[data-act=fps]').textContent = `FPS ${set.fps ? 'on' : 'off'}`; $('#fps').hidden = !set.fps; };
  let shown = 0, spent = 0; const count = ms => { if (ms > 1000) { shown = spent = 0; return; } shown++; spent += ms; if (spent >= 500) { $('#fps').textContent = `${Math.round(shown * 1000 / spent)} FPS`; shown = spent = 0; } }; // pictures a second, over the last half second

  function demo() { // two computer players keep the menu alive
    game = new SH.Game({ seed: Date.now() & 0xffff, target: 99 }); ai = [new SH.AI(0, 'legend', 7), new SH.AI(1, 'baller', 8)]; squads = null; mine = human = -1; input.trio = false; stage.mode = 'menu'; stage.show(game, -1); mode = 'menu'; input.playing = false; $('#hud').hidden = $('#touch').hidden = true; $('#fx').classList.remove('gb'); document.body.classList.remove('full'); show('menu');
  }
  function start() {
    if (set.size === '3') return start3(); squads = null; mine = 0; input.trio = false;
    const seed = Q.has('seed') ? +Q.get('seed') : (Math.random() * 1e9) | 0; human = 0; game = new SH.Game({ players: [set.who, set.foe], target: +set.target, seed, first: 0 }); ai = [null, new SH.AI(1, set.level, seed + 1)]; if (Q.has('auto')) ai[0] = new SH.AI(0, Q.get('auto') || 'baller', 5);
    begin(set.who);
  }
  function begin(id) {
    stage.mode = 'play'; stage.show(game, human); hud.begin(game, human); mode = 'play'; input.clear(); input.playing = true; wiped = false; $('#hud').hidden = false; $('#touch').hidden = input.kind !== 'touch'; show(null); if (document.activeElement) document.activeElement.blur(); hud.wipe(id);
  }
  // Each side has four players: a new one rests every game. Whoever is drawn for the team screen plays the next game.
  let trio = null; const draw = () => trio = trio || Object.fromEntries(Object.entries(SH.TEAMS).map(([k, t], i) => { const can = Q.has('seed') ? [t.players[(+Q.get('seed') + i) % 4]] : t.players.filter(p => p !== set.rest[k]), off = can[Math.floor(Math.random() * can.length)]; return [k, { off, on: t.players.filter(p => p !== off) }]; }));
  // Three on three. You steer whoever has the ball; the rest of both sides run themselves.
  function start3() {
    const mates = { rookie: 'baller', baller: 'baller', legend: 'legend' }, foe = set.team === 'blacktop' ? 'eastside' : 'blacktop', seed = Q.has('seed') ? +Q.get('seed') : (Math.random() * 1e9) | 0, now = draw(), us = now[set.team].on; trio = null; for (const k in now) set.rest[k] = now[k].off; save();
    game = new SH.Game({ players: [...us, ...now[foe].on], target: +set.target, seed, first: 0 }); squads = [new SH.Team(0, mates[set.level], seed + 3), new SH.Team(1, set.level, seed + 7)]; ai = []; mine = 0; human = game.ctrl[0]; pressed = false; input.trio = true; begin(us[0]);
  }
  const ALL = ['tempo', 'brick', 'sky', 'moose', 'dime', 'rain', 'wonder', 'ghost'], ROW = ['moose', 'tempo', 'sky', 'wonder', 'brick', 'dime', 'rain', 'ghost'], NOTE = { moose: 'Boards and blocks', tempo: 'Handles', sky: 'Flies', brick: 'Strength', dime: 'Passing, steals', rain: 'Shoots 2s', wonder: 'Spark: fast meter', ghost: 'Speed' };
  if (!SH.STATS[set.who]) set.who = 'tempo'; if (!SH.STATS[set.foe] || set.foe === set.who) set.foe = set.who === 'brick' ? 'tempo' : 'brick';
  // The other six only load when somebody wants them. here: who is ready to be seen.
  const here = new Set(['tempo', 'brick']), coming = {}; const call = k => coming[k] = coming[k] || (async () => { try { await SH.want([k]); stage.recruit([k]); await stage.warm(); here.add(k); } catch (e) { coming[k] = null; throw e; } })();
  let squad = null; const recruit = () => squad = squad || (async () => {
    const need = ALL.filter(k => !here.has(k)); let n = 0; load.classList.remove('done'); load.firstElementChild.textContent = 'Calling the squad'; bar.style.transform = 'scaleX(0.05)';
    try { await Promise.all(need.map(k => SH.want([k]).then(() => { bar.style.transform = `scaleX(${0.05 + ++n / need.length * 0.6})`; }))); for (const k of need) { stage.recruit([k]); await wait(); } await stage.warm(); for (const k of need) here.add(k); } catch (e) { squad = null; throw e; } finally { if (squad === null) load.classList.add('done'); }
  })();
  async function pick() {
    try { await recruit(); } catch (e) { console.error(e); return; }
    const now = Object.values(draw()).flatMap(t => t.on), g = stage.lineup(ROW.filter(k => now.includes(k))); game = g; squads = null; ai = []; human = -1; mode = 'team'; $('#hud').hidden = $('#touch').hidden = true; stage.render(0.016, 1, 0.016); stage.render(0.016, 1, 0.016); await wait(); load.classList.add('done'); show('team'); const b = $(set.team === 'eastside' ? '#pickB' : '#pickA'); b.focus({ preventScroll: true });
    $('#team .who').replaceChildren(...g.p.map(p => { const d = document.createElement('div'), n = document.createElement('small'); d.textContent = p.stats.name; n.textContent = NOTE[p.id]; d.append(n); return d; })); place();
  }
  function place() {
    if (mode === 'versus') { const c = $('#versus .court'), r = c.getBoundingClientRect(), z = SH.screen.zoom, top = (r.top - SH.screen.y) * z, tall = SH.screen.w < SH.screen.h, d = stage.pair(top, tall ? top + ($('#versus .tag').offsetTop - 8) : top + r.height * z - 4); c.style.setProperty('--x', d.x * d.px + 'px'); c.style.setProperty('--m', d.px + 'px'); }
    if (mode !== 'team') return; [...$('#team .who').children].forEach((d, i) => { const p = game.p[i], [x, y] = stage.spot(p.x, -0.02, p.z); d.style.left = x + 'px'; d.style.top = y + 6 + 'px'; }); }
  // One on one: the two stand on the court, and a tap on a face says who they are. turn: whose face the next tap picks, 0 for you and 1 for them.
  const FACES = ['tempo', 'sky', 'moose', 'wonder', 'dime', 'rain', 'brick', 'ghost'], picks = () => [set.who, set.foe], choose = (you, them) => { set.who = you; set.foe = them; save(); }; let turn = 0;
  function versus() { turn = 0; squads = null; ai = []; human = mine = -1; input.trio = false; mode = 'versus'; $('#hud').hidden = $('#touch').hidden = true; show('versus'); game = null; faceOff(); }
  // Draws the screen as it is now. Somebody still on the way keeps the last player standing there until they arrive.
  function faceOff(trouble) {
    const now = picks(), on = game ? game.p.map(p => p.id) : ['tempo', 'brick']; now.forEach((k, i) => { if (!here.has(k)) { const other = now[1 - i]; on[i] = on[i] !== other ? on[i] : ['tempo', 'brick'].find(q => q !== other); call(k).then(() => { if (mode === 'versus') faceOff(); }, () => { if (mode === 'versus' && picks()[i] === k) { const back = picks(); back[i] = on[i]; if (back[0] !== back[1]) choose(...back); turn = i; faceOff(true); } }); } else on[i] = k; });
    if (!game || on.some((k, i) => game.p[i].id !== k)) game = stage.lineup(on);
    $('#versus h2').textContent = trouble ? 'Try that again' : turn ? 'Pick your opponent' : 'Pick your player'; document.querySelectorAll('#versus .side').forEach((b, i) => { b.classList.toggle('on', i === turn); b.querySelector('.name').textContent = SH.STATS[now[i]].name; b.querySelector('small').textContent = here.has(now[i]) ? NOTE[now[i]] : 'On the way'; });
    for (const b of $('#versus .faces').children) { const i = now.indexOf(b.dataset.id); b.className = i < 0 ? '' : i ? 'them' : 'you'; b.classList.toggle('soon', i >= 0 && !here.has(b.dataset.id)); b.setAttribute('aria-label', SH.STATS[b.dataset.id].name + (i < 0 ? '' : i ? ', your opponent' : ', you')); } place();
  }
  function choice(k) { const now = picks(), i = now.indexOf(k); if (i === 1 - turn) now[i] = now[turn]; /* the other one already is this player: trade */ now[turn] = k; choose(...now); turn = 1; faceOff(); }
  // Whoever was picked may still be loading when Play is pressed.
  async function tipOff() { if (!picks().every(k => here.has(k))) { load.classList.remove('done'); load.firstElementChild.textContent = 'Calling the squad'; bar.style.transform = 'scaleX(0.4)'; try { await Promise.all(picks().map(k => here.has(k) || call(k))); } catch (e) { load.classList.add('done'); return faceOff(true); } load.classList.add('done'); } start(); }
  function pause(on) { if (on && mode === 'play') { mode = 'pause'; input.playing = false; input.clear(); sound.pause(true); show('pause'); } else if (!on && mode === 'pause') { mode = 'play'; input.playing = true; input.clear(); sound.pause(false); show(null); if (document.activeElement) document.activeElement.blur(); } }

  const acts = {
    help() { helpFrom = mode === 'pause' ? 'pause' : 'menu'; show('help'); }, back() { show(helpFrom); }, resume() { pause(false); }, again() { start(); }, quit() { sound.pause(false); demo(); },
    music() { set.music = !set.music; sound.setMusic(set.music); labels(); save(); }, sound() { set.sound = !set.sound; sound.mute(!set.sound); labels(); save(); }, fps() { set.fps = !set.fps; labels(); save(); },
  };
  function wire() {
    for (const k of ['size', 'level', 'target']) for (const i of document.querySelectorAll(`input[name=${k}]`)) { i.checked = i.value === String(set[k]); i.addEventListener('change', () => { set[k] = i.value; save(); sound.start(); sound.spray(0.18); }); }
    $('#play').addEventListener('click', () => { sound.start(); sound.spray(0.5); if (set.size === '3') pick(); else versus(); }); for (const b of document.querySelectorAll('[data-team]')) b.addEventListener('click', () => { set.team = b.dataset.team; save(); sound.start(); sound.spray(0.5); start(); }); for (const e of ['pointerdown', 'click']) $('#pauseBtn').addEventListener(e, () => pause(true)); /* at the touch itself: phones send no click while the other thumb is on the stick */ $('#pauseBtn').addEventListener('touchstart', e => e.preventDefault(), { passive: false }); /* and none afterwards, which would land on the pause screen */ for (const b of document.querySelectorAll('[data-act]')) b.addEventListener('click', () => { sound.start(); sound.click(); acts[b.dataset.act](); });
    addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
    $('#versus .faces').append(...FACES.map((k, i) => { const b = document.createElement('button'), s = document.createElement('span'); b.dataset.id = k; s.style.backgroundPositionX = `${i / (FACES.length - 1) * 100}%`; b.append(s); b.addEventListener('click', () => { sound.start(); sound.spray(0.18); choice(k); }); return b; }));
    document.querySelectorAll('#versus .side').forEach((b, i) => b.addEventListener('click', () => { sound.start(); sound.click(); turn = i; faceOff(); })); $('#anyone').addEventListener('click', () => { sound.start(); sound.spray(0.18); const can = FACES.filter(k => !picks().includes(k)); turn = 1; choice(can[Math.floor(Math.random() * can.length)]); }); $('#tipoff').addEventListener('click', () => { sound.start(); sound.spray(0.5); tipOff(); });
    input.menu = a => {
      if (a.startsWith('Arrow') || a === 'Enter') { // arrows walk the menu: up and down between rows, left and right along one
        const s = screens.map(n => $('#' + n)).find(n => !n.hidden), on = document.activeElement; if (!s) return false; const radio = on && on.type === 'radio' && s.contains(on); if (a === 'Enter') { if (radio) s.querySelector('.go').click(); return radio; } if (radio && (a === 'ArrowLeft' || a === 'ArrowRight')) return false;
        const stops = [...s.querySelectorAll('input,button')].filter(e => e.type !== 'radio' || e.checked), i = stops.findIndex(e => e === on || (radio && e.name === on.name)), d = a === 'ArrowDown' || a === 'ArrowRight' ? 1 : -1; if (stops.length < 2) return false; stops[i < 0 ? 0 : (i + d + stops.length) % stops.length].focus(); return true;
      }
      if (a === 'blur') return pause(true); if (a === 'mute') return acts.sound(); if (a === 'pause') { if (!$('#help').hidden) return acts.back(); if (mode === 'team' || mode === 'versus') return acts.quit(); return pause(mode === 'play'); }
      const s = screens.map(n => $('#' + n)).find(n => !n.hidden); if (!s) return; const all = [...s.querySelectorAll('input,button')], i = all.indexOf(document.activeElement); if (a === 'ok') { const e = document.activeElement; if (e && e.click) e.click(); } else all[(i + (a === 'next' ? 1 : -1) + all.length) % all.length].focus();
    };
  }

  function step() {
    stage.keep(); const inputs = squads ? orders() : ai.map(a => a && a.think(game, STEP)); if (!squads && human >= 0 && !ai[human]) inputs[human] = input.read(stage.fwd); game.update(STEP, inputs); if (squads) human = stage.human = hud.me = game.ctrl[mine];
    for (const e of game.drain()) { stage.on(e); if (human >= 0) { hud.on(e); sound.event(e, e.who >= 0 && game.p[e.who].team === mine); } if (e.type === 'swap') wiped = false; if (e.type === 'over' && human >= 0) finish(); }
    if (human >= 0 && game.phase === 'scored' && game.winner < 0 && !wiped && game.phaseT > SH.config.phase.swap - 0.34) { wiped = true; hud.wipe(game.p[game.next].id); sound.spray(0.5); }
  }
  function orders() {
    const g = game, out = [], b = g.ball, auto = Q.has('auto'); const o = auto ? null : input.read(stage.fwd), tapped = o && o.pass && !pressed, ours = b.mode === 'held' && g.p[b.owner].team === mine, coming = b.mode === 'pass' && b.to === g.ctrl[mine]; if (o) { if (!o.pass) stale = false; else if (steer !== g.ctrl[mine]) stale = true; steer = g.ctrl[mine]; pressed = o.pass; if (stale) o.pass = false; } // still holding the key from the last pass: whoever caught it does not throw it straight back
    if (tapped && !ours && !coming && g.phase === 'live') { g.swapCtrl(mine); o.pass = false; } const me = g.ctrl[mine];
    squads[1].think(g, STEP, out); squads[0].think(g, STEP, out, auto || coming ? -1 : me); if (!o) return out;
    if (coming) { const a = out[me]; if (Math.hypot(o.x, o.z) < 0.3) { o.x = a.x; o.z = a.z; o.turbo = a.turbo; } } // running on to a pass: they keep going until you say otherwise
    if (!ours && !coming) o.pass = false; out[me] = o; return out;
  }
  // The final screen waits for the last basket to play out, then wipes over to the winner.
  function finish() { const g = game, still = () => game === g && mode === 'play'; setTimeout(() => { if (!still()) return; hud.wipe(g.p[g.winner].id); sound.spray(0.5); setTimeout(() => { if (!still()) return; mode = 'over'; input.playing = false; hud.result(g, human); stage.podium(); stage.cheer('up', 6); $('#hud').hidden = $('#touch').hidden = true; show('over'); }, 370); }, 500); }

  const offence = () => !squads || game.ball.mode === 'pass' && game.ball.from.team === mine || (game.ball.mode === 'held' && game.p[game.ball.owner].team === mine);
  // The thumb buttons say what they do right now. While the other side has the ball, shoot blocks and trick steals.
  const duty = (pad, name, guard) => { const b = $('.pad.' + pad); if (b.textContent !== name) { b.textContent = name; b.classList.toggle('guard', guard); } };
  function duties() { const guard = game.p[game.ball.last].team !== mine, on = offence(); duty('pass', on ? 'Pass' : 'Switch', !on); duty('shoot', guard ? 'Block' : 'Shoot', guard); duty('trick', guard ? 'Steal' : 'Trick', guard); document.body.classList.toggle('guard', guard); }
  function frame(now) {
    requestAnimationFrame(frame); const raw = now - last; last = now; const dt = Math.max(0, Math.min(0.1, raw / 1000)); /* the first frame can be stamped before the page finished loading */ input.poll(); if (mode === 'pause') return;
    const pace = stage.pace(dt), gdt = dt * pace; acc += gdt; let n = 0; while (acc >= STEP && n++ < 8) { step(); acc -= STEP; } if (n > 7) acc = 0;
    stage.render(dt, acc / STEP, gdt); if (human >= 0 && mode === 'play') { duties(); hud.update(stage, input.kind === 'keys' && input.arrows ? 'arrows' : input.kind); $('#touch').hidden = input.kind !== 'touch'; } if (mode === 'team' || mode === 'versus') place(); if (set.fps) count(raw); if (!Q.has('fixed') && raw < 1500) stage.tune(raw);
  }

  async function boot() {
    const tick = async k => { bar.style.transform = `scaleX(${k})`; await wait(); };
    await SH.want(['tempo', 'brick', 'crowd']);
    await Promise.all(['"Bowlby One"', '"Sedgwick Ave Display"', '600 20px "Barlow Condensed"'].map(f => document.fonts.load(f.includes('px') ? f : `40px ${f}`))); await tick(0.88);
    stage = new SH.Stage($('#game'), { low: SH.lite }); await stage.warm(); await tick(0.95); hud = new SH.Hud(); sound = new SH.Sound(); sound.on = set.sound; sound.music = set.music; input = new SH.Input(); SH.screen.playing = () => input.playing; input.bind($('#touch')); wire(); labels(); demo();
    if (Q.has('play')) $(`[name=size][value="${Q.get('play') === '3' ? 3 : 1}"]`).checked = true;
    if (Q.get('play') === '3') { set.size = '3'; if (Q.has('team')) set.team = Q.get('team'); await recruit(); load.classList.add('done'); start(); } else if (Q.has('play')) { set.size = '1'; await Promise.all(picks().map(k => here.has(k) || call(k))); start(); } stage.render(0.016, 1, 0.016); await tick(1); load.classList.add('done'); last = performance.now(); requestAnimationFrame(frame); SH.app = { get game() { return game; }, get mode() { return mode; }, stage, hud, sound, input, start, step, pick, versus, get human() { return human; }, get squads() { return squads; } }; window.done = 1;
  }
  boot().catch(e => { console.error(e); load.innerHTML = '<span>The court would not load</span><p>This game needs a browser with 3D graphics (WebGL) turned on. Try a current version of Chrome, Edge, Firefox or Safari.</p>'; });
})();
