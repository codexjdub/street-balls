// Starts everything and moves between the menu, the game and the final score.
(function () {
  const SH = window.SH, STEP = SH.config.step, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll('#versus ' + s)], Q = new URLSearchParams(location.search);
  const screens = ['menu', 'versus', 'pause', 'over', 'help'], load = $('#load'), bar = $('#load b'), wait = () => new Promise(r => setTimeout(r, 20));
  const saved = (() => { try { return JSON.parse((localStorage.getItem('street-hoops') || '{}').replace(/"brick"/g, '"breeze"')) || {}; } catch (e) { return {}; } })(), set = Object.assign({ size: '1', who: 'tempo', foe: 'breeze', us: ['tempo', 'sky', 'moose'], them: ['dime', 'rain', 'breeze'], level: 'rookie', target: '11', music: true, sound: true, fps: false, buzz: true }, saved), save = () => { try { localStorage.setItem('street-hoops', JSON.stringify(set)); } catch (e) { /* private window */ } };
  let stage, hud, sound, input, game, ai = [], squads = null, mine = -1, pressed = false, stale = false, steer = -1, human = -1, mode = 'load', acc = 0, last = 0, wiped = false, helpFrom = 'menu', shownAt = 0;

  const show = name => { for (const s of screens) $('#' + s).hidden = s !== name; const f = name && $('#' + name).querySelector('.go'); if (f) f.focus({ preventScroll: true }); shownAt = performance.now(); };
  const labels = () => { for (const h of document.querySelectorAll('.hush')) { h.hidden = !/iP(hone|ad|od)/.test(navigator.userAgent) && !(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); h.style.visibility = set.sound ? '' : 'hidden'; } for (const b of document.querySelectorAll('[data-act=music]')) { b.textContent = `Music ${set.music && set.sound ? 'on' : 'off'}`; b.disabled = !set.sound; } for (const b of document.querySelectorAll('[data-act=sound]')) b.textContent = `Sound ${set.sound ? 'on' : 'off'}`; $('[data-act=fps]').textContent = `FPS ${set.fps ? 'on' : 'off'}`; $('#fps').hidden = !set.fps; $('[data-act=buzz]').textContent = `Vibration ${set.buzz ? 'on' : 'off'}`; };
  let shown = 0, spent = 0; const count = ms => { if (ms > 1000) { shown = spent = 0; return; } shown++; spent += ms; if (spent >= 500) { $('#fps').textContent = `${Math.round(shown * 1000 / spent)} FPS`; shown = spent = 0; } }; // pictures a second, over the last half second

  function demo() { // two computer players keep the menu alive
    game = new SH.Game({ seed: Date.now() & 0xffff, target: 99 }); ai = [new SH.AI(0, 'legend', 7), new SH.AI(1, 'baller', 8)]; squads = null; mine = human = -1; input.trio = false; stage.mode = 'menu'; stage.show(game, -1); mode = 'menu'; input.playing = false; $('#hud').hidden = $('#touch').hidden = true; $('#fx').classList.remove('gb'); document.body.classList.remove('full'); show('menu');
  }
  function start() {
    if (set.size === '3') return start3(); squads = null; mine = 0; input.trio = false;
    const seed = Q.has('seed') ? +Q.get('seed') : (Math.random() * 1e9) | 0; human = 0; game = new SH.Game({ players: picks(), target: +set.target, seed, first: 0 }); ai = [null, new SH.AI(1, set.level, seed + 1)]; if (Q.has('auto')) ai[0] = new SH.AI(0, Q.get('auto') || 'baller', 5);
    begin();
  }
  function begin() {
    stage.mode = 'play'; stage.show(game, human); hud.begin(game, human); mode = 'play'; input.clear(); input.playing = true; wiped = false; $('#hud').hidden = false; $('#touch').hidden = input.kind !== 'touch'; show(null); if (document.activeElement) document.activeElement.blur(); hud.wipe(mine);
  }
  // Three on three. You steer whoever has the ball; the rest of both sides run themselves.
  function start3() {
    const mates = { rookie: 'baller', baller: 'baller', legend: 'legend' }, seed = Q.has('seed') ? +Q.get('seed') : (Math.random() * 1e9) | 0;
    game = new SH.Game({ players: [...set.us, ...SH.against(set.us, set.them)], target: +set.target, seed, first: 0 }); squads = [new SH.Team(0, mates[set.level], seed + 3), new SH.Team(1, set.level, seed + 7)]; ai = []; mine = 0; human = game.ctrl[0]; pressed = false; input.trio = true; begin();
  }
  const FACES = ['tempo', 'sky', 'moose', 'wonder', 'dime', 'rain', 'breeze', 'ghost', 'echo'], NOTE = { moose: 'Boards and blocks', tempo: 'Handles', sky: 'Flies', breeze: 'Clutch: late shots', dime: 'Passing, steals', rain: 'Shoots 2s', wonder: 'Spark: fast meter', ghost: 'Speed', echo: 'Sharp eyes: steals' };
  if (!SH.STATS[set.who]) set.who = 'tempo'; if (!SH.STATS[set.foe] || set.foe === set.who) set.foe = set.who === 'breeze' ? 'tempo' : 'breeze';
  { const six = [].concat(set.us, set.them); if (six.length !== 6 || set.us.length !== 3 || new Set(six).size !== 6 || !six.every(k => FACES.includes(k))) { set.us = ['tempo', 'sky', 'moose']; set.them = ['dime', 'rain', 'breeze']; } delete set.team; delete set.rest; }
  // The others only load when somebody wants them. here: who is ready to be seen.
  const here = new Set(['tempo', 'breeze']), coming = {}; const call = k => coming[k] = coming[k] || (async () => { try { await SH.want([k]); stage.recruit([k]); await stage.warm(); here.add(k); } catch (e) { coming[k] = null; throw e; } })();
  let squad = null; const recruit = () => squad = squad || (async () => {
    const need = FACES.filter(k => !here.has(k)); let n = 0; load.classList.remove('done'); load.firstElementChild.textContent = 'Calling the squad'; bar.style.transform = 'scaleX(0.05)';
    try { await Promise.all(need.map(k => SH.want([k]).then(() => { bar.style.transform = `scaleX(${0.05 + ++n / need.length * 0.6})`; }))); for (const k of need) { stage.recruit([k]); await wait(); } await stage.warm(); for (const k of need) here.add(k); } catch (e) { squad = null; throw e; } finally { if (squad === null) load.classList.add('done'); }
  })();
  function place() {
    if (mode !== 'versus') return; const c = $('#versus .court'), r = c.getBoundingClientRect(), z = SH.screen.zoom, top = (r.top - SH.screen.y) * z, tall = SH.screen.w < SH.screen.h, names = $(game.trio ? tall ? '.crew' : '.crew button' : '#versus .tag');
    const d = stage.pair(top, tall || game.trio ? top + names.offsetTop - 8 : top + r.height * z - 4); c.style.setProperty('--x', d.x * d.px + 'px'); c.style.setProperty('--m', d.px + 'px'); if (game.trio) $$('.crew button').forEach((b, i) => b.style.setProperty('--at', d.at[i].toFixed(1) + 'px'));
  }
  // Before a game everybody who plays stands on the court, and a tap on a face says who they are: you and them, or your three and their three.
  // turn: whose face the next tap picks. fresh: who has been picked by hand since the screen opened. aimed: somebody on the court was tapped to change just them.
  const picks = () => set.size === '3' ? [...set.us, ...set.them] : [set.who, set.foe], choose = now => { if (now.length > 2) { set.us = now.slice(0, 3); set.them = now.slice(3); } else [set.who, set.foe] = now; save(); }; let turn = 0, fresh = new Set(), walk = true, aimed = false;
  async function versus() {
    if (set.size === '3') try { await recruit(); } catch (e) { console.error(e); return; }
    const trio = set.size === '3'; turn = 0; fresh.clear(); walk = true; aimed = false; squads = null; ai = []; human = mine = -1; input.trio = false; mode = 'versus'; $('#hud').hidden = $('#touch').hidden = true; show('versus'); for (const b of $$('.side')) b.hidden = trio; for (const b of $$('.crew')) b.hidden = !trio; game = null; faceOff(); if (input.kind === 'pad') $('#versus .faces .you').focus({ preventScroll: true });
    if (trio) { stage.render(0.016, 1, 0.016); await wait(); load.classList.add('done'); }
  }
  // Draws the screen as it is now. Somebody still on the way keeps the last player standing there until they arrive.
  function faceOff(trouble) {
    const now = picks(), trio = now.length > 2, whose = i => i < now.length / 2 ? 'you' : 'them', on = game ? game.p.map(p => p.id) : trio ? now.slice() : ['tempo', 'breeze']; now.forEach((k, i) => { if (!here.has(k)) { const other = now[1 - i]; on[i] = on[i] !== other ? on[i] : ['tempo', 'breeze'].find(q => q !== other); call(k).then(() => { if (mode === 'versus') faceOff(); }, () => { if (mode === 'versus' && picks()[i] === k) { const back = picks(); back[i] = on[i]; if (back[0] !== back[1]) choose(back); turn = i; faceOff(true); } }); } else on[i] = k; });
    if (!game || on.some((k, i) => game.p[i].id !== k)) game = stage.lineup(on);
    $('#versus h2').textContent = trouble ? 'Try that again' : trio ? `Pick ${turn < 3 ? 'your' : 'their'} three` : turn ? 'Pick your opponent' : 'Pick your player'; $$(trio ? '.crew button' : '.side').forEach((b, i) => { b.classList.toggle('on', i === turn); b.querySelector('.name').textContent = SH.STATS[now[i]].name; b.querySelector('small').textContent = here.has(now[i]) ? NOTE[now[i]] : 'On the way'; });
    for (const b of $('#versus .faces').children) { const i = now.indexOf(b.dataset.id); b.className = i < 0 ? '' : whose(i); b.classList.toggle('soon', i >= 0 && !here.has(b.dataset.id)); b.setAttribute('aria-label', SH.STATS[b.dataset.id].name + (i < 0 ? '' : trio ? `, on ${i < 3 ? 'your' : 'their'} side` : i ? ', your opponent' : ', you')); } place();
  }
  function choice(k) {
    const now = picks(), i = now.indexOf(k), trio = now.length > 2; if (trio && !aimed && fresh.has(i)) { fresh.delete(i); turn = i; return faceOff(); } // tapping somebody you just picked takes them back
    if (i >= 0) now[i] = now[turn]; /* already on the court somewhere else: trade places */ now[turn] = k; choose(now); fresh.add(turn); aimed = false; onward(trio ? turn : 1); faceOff();
  }
  // On to the next one who has not been picked yet. Everybody picked, or only changing one: stay.
  function onward(stay) { const next = walk ? picks().findIndex((_, i) => !fresh.has(i)) : -1; turn = next < 0 ? stay : next; }
  function change(i) { aimed = true; if (!fresh.size) walk = false; turn = i; faceOff(); }
  function anyone() {
    const draw = (from, n) => { const a = from.slice(), out = []; while (out.length < n) out.push(a.splice(Math.floor(Math.random() * a.length), 1)[0]); return out; };
    if (set.size !== '3') { turn = 1; return choice(draw(FACES.filter(k => !picks().includes(k)), 1)[0]); }
    const old = set.them, can = FACES.filter(k => !set.us.includes(k)); do set.them = draw(can, 3); while (set.them.every(k => old.includes(k))); save(); for (const i of [3, 4, 5]) fresh.add(i); aimed = false; onward(3); faceOff();
  }
  // Whoever was picked may still be loading when Play is pressed.
  async function tipOff() { if (!picks().every(k => here.has(k))) { load.classList.remove('done'); load.firstElementChild.textContent = 'Calling the squad'; bar.style.transform = 'scaleX(0.4)'; try { await Promise.all(picks().map(k => here.has(k) || call(k))); } catch (e) { load.classList.add('done'); return faceOff(true); } load.classList.add('done'); } start(); }
  function pause(on) { if (on) { $('#pause h2').textContent = 'Paused'; $('#lost').hidden = true; } if (on && mode === 'play') { mode = 'pause'; input.playing = false; input.clear(); sound.pause(true); show('pause'); } else if (!on && mode === 'pause') { mode = 'play'; input.playing = true; input.clear(); sound.pause(false); show(null); if (document.activeElement) document.activeElement.blur(); } }

  // ---- controller
  const open = () => screens.map(n => $('#' + n)).find(n => !n.hidden), box = e => { const r = (e.type === 'radio' ? e.nextElementSibling : e.classList.contains('side') ? e.firstElementChild : e).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }; };
  // The next thing on the screen in the direction pushed. At the end of a row or list, a fresh push comes round to the other side.
  function toward(s, from, way, held) {
    const side = way === 'left' || way === 'right', sign = way === 'right' || way === 'down' ? 1 : -1, a = box(from), all = [...s.querySelectorAll('input,button')].filter(e => e !== from && !e.disabled && !e.closest('[hidden]')).map(e => [e, box(e)]);
    const apart = (p, q) => side ? Math.max(0, p.t - q.b, q.t - p.b) : Math.max(0, p.l - q.r, q.l - p.r), ahead = b => side ? (b.x - a.x) * sign : (b.y - a.y) * sign, row = b => side ? apart(a, b) === 0 : apart({ t: a.t, b: a.b, l: 0, r: 0 }, b) >= 0 && (b.t >= a.b - 4 || b.b <= a.t + 4);
    const best = (list, score) => list.reduce((m, [e, b]) => { const v = score(b); return v < m[1] ? [e, v] : m; }, [null, Infinity])[0], on = all.filter(([, b]) => row(b)), off = b => apart(a, b) * 2 + Math.abs(side ? b.y - a.y : b.x - a.x) * 0.05;
    return best(on.filter(([, b]) => ahead(b) > 1), b => ahead(b) + off(b)) || (held ? null : best(on.filter(([, b]) => ahead(b) < -1), b => ahead(b) + off(b)));
  }
  function joy(a, held) {
    if (a === 'lost') { if (mode !== 'play') return; pause(true); $('#pause h2').textContent = 'Controller lost'; $('#lost').hidden = false; return; } if (a === 'pause') return pause(true);
    const s = open(); if (!s || !load.classList.contains('done')) return; const press = q => { const b = s.querySelector(q); if (b) b.click(); }, home = s.querySelector('.go'), at = document.activeElement, lit = dressed === 'joy' && s.contains(at) && at !== s; if (s.id === 'over' && performance.now() - shownAt < 700) return; // still hammering a button when the game ended
    if (a === 'start') press('.go'); else if (a === 'back') { if (s.id === 'pause' || s.id === 'help') press('.go'); else if (s.id !== 'menu') press('[data-act=quit]'); } else if (a === 'other') { if (s.id === 'versus') press('#anyone'); } else if (a === 'ok') { if (!lit) home.focus({ preventScroll: true }); (lit ? at : home).click(); }
    else if (!lit) home.focus({ preventScroll: true }); else { const n = toward(s, at, a, held); if (n) { n.focus({ preventScroll: true }); (n.type === 'radio' ? n.nextElementSibling : n).scrollIntoView({ block: 'nearest' }); } else if (s.id === 'help') $('#help .scroll').scrollBy(0, a === 'down' ? 60 : a === 'up' ? -60 : 0); }
  }
  // What changes when a controller is picked up or put down: button pictures, the gold frame, and which controls page there is.
  let dressed = '', maker = '', deaf = 0;
  function dress(dt) {
    const pad = input.kind === 'pad', now = pad ? 'joy' : 'none'; if (maker !== input.maker) SH.buttons.dress(maker = input.maker); if (dressed !== now) { dressed = now; document.body.classList.toggle('joy', pad); $('[data-act=buzz]').hidden = !input.buzzes; if (pad) { $('#pause h2').textContent = 'Paused'; $('#lost').hidden = true; } }
    const s = open(), e = document.activeElement, on = pad && s && s.contains(e) && e !== s && load.classList.contains('done'), ring = $('#ring'); ring.hidden = !on;
    if (on) { const b = box(e), z = SH.screen.zoom, [x, y] = SH.screen.at(b.l, b.t), m = e.closest('.faces') ? 4 : e.classList.contains('go') ? 2 : 6; ring.style.cssText = `left:${(x - m).toFixed(1)}px;top:${(y - m).toFixed(1)}px;width:${((b.r - b.l) * z + 2 * m).toFixed(1)}px;height:${((b.b - b.t) * z + 2 * m).toFixed(1)}px`; }
    if (s && input.scroll) (s.id === 'help' ? $('#help .scroll') : s).scrollTop -= input.scroll * dt * 900;
    const quiet = pad && set.sound && !sound.held && !(sound.ctx && sound.ctx.state === 'running'); deaf = quiet ? deaf + dt : 0; $('#deaf').hidden = deaf < 1.2; // some browsers only start sound after a tap or a key, not for a controller
  }
  // Dunks, blocks and steals in the hand: hard for your side, softer when it is done to you.
  function feel(e) { if (!set.buzz || input.kind !== 'pad') return; const k = e.who >= 0 && game.p[e.who].team === mine ? 1 : 0.4; if (e.type === 'score' && e.kind === 'dunk') input.buzz(e.poster || e.gb ? 420 : 260, k, 0.6 * k); else if (e.type === 'block') input.buzz(200, 0.8 * k, 0.8 * k); else if (e.type === 'steal') input.buzz(130, 0.35 * k, 0.9 * k); }

  const acts = {
    help() { helpFrom = mode === 'pause' ? 'pause' : 'menu'; show('help'); }, back() { show(helpFrom); if (input.kind === 'pad') $(`#${helpFrom} [data-act=help]`).focus({ preventScroll: true }); }, resume() { pause(false); }, again() { start(); }, quit() { sound.pause(false); demo(); },
    music() { set.music = !set.music; sound.setMusic(set.music); labels(); save(); }, sound() { set.sound = !set.sound; sound.mute(!set.sound); labels(); save(); }, fps() { set.fps = !set.fps; labels(); save(); }, buzz() { set.buzz = !set.buzz; labels(); save(); if (set.buzz) input.buzz(260, 1, 0.6); },
  };
  function wire() {
    for (const k of ['size', 'level', 'target']) for (const i of document.querySelectorAll(`input[name=${k}]`)) { i.checked = i.value === String(set[k]); i.addEventListener('change', () => { set[k] = i.value; save(); sound.start(); sound.spray(0.18); }); }
    $('#play').addEventListener('click', () => { sound.start(); sound.spray(0.5); versus(); }); for (const e of ['pointerdown', 'click']) $('#pauseBtn').addEventListener(e, () => pause(true)); /* at the touch itself: phones send no click while the other thumb is on the stick */ $('#pauseBtn').addEventListener('touchstart', e => e.preventDefault(), { passive: false }); /* and none afterwards, which would land on the pause screen */ for (const b of document.querySelectorAll('[data-act]')) b.addEventListener('click', () => { sound.start(); sound.click(); acts[b.dataset.act](); });
    addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
    $('#versus .faces').append(...FACES.map((k, i) => { const b = document.createElement('button'), s = document.createElement('span'); b.dataset.id = k; s.style.backgroundPositionX = `${i / (FACES.length - 1) * 100}%`; b.append(s); b.addEventListener('click', () => { sound.start(); sound.spray(0.18); choice(k); }); return b; }));
    for (const s of ['.side', '.crew button']) $$(s).forEach((b, i) => b.addEventListener('click', () => { sound.start(); sound.click(); change(i); }));
    $('#versus .court').addEventListener('click', e => { if (e.target.closest('button') || !game.trio) return; const [x] = SH.screen.at(e.clientX, e.clientY), far = i => Math.abs(stage.duel.at[i] + SH.screen.w / 2 - x) + (i % 3 ? 12 : 0), i = [0, 1, 2, 3, 4, 5].reduce((a, b) => far(b) < far(a) ? b : a); if (far(i) > stage.duel.px * 0.6) return; sound.start(); sound.click(); change(i); }); // a tap on one of six players
    $('#anyone').addEventListener('click', () => { sound.start(); sound.spray(0.18); anyone(); }); $('#tipoff').addEventListener('click', () => { sound.start(); sound.spray(0.5); tipOff(); });
    input.joy = joy; input.menu = a => {
      if (a.startsWith('Arrow') || a === 'Enter') { // arrows walk the menu: up and down between rows, left and right along one
        const s = screens.map(n => $('#' + n)).find(n => !n.hidden), on = document.activeElement; if (!s) return false; const radio = on && on.type === 'radio' && s.contains(on); if (a === 'Enter') { if (radio) s.querySelector('.go').click(); return radio; } if (radio && (a === 'ArrowLeft' || a === 'ArrowRight')) return false;
        const stops = [...s.querySelectorAll('input,button')].filter(e => (e.type !== 'radio' || e.checked) && !e.closest('[hidden]')), i = stops.findIndex(e => e === on || (radio && e.name === on.name)), d = a === 'ArrowDown' || a === 'ArrowRight' ? 1 : -1; if (stops.length < 2) return false; stops[i < 0 ? 0 : (i + d + stops.length) % stops.length].focus(); return true;
      }
      if (a === 'blur') return pause(true); if (a === 'mute') return acts.sound(); if (a === 'pause') { if (!$('#help').hidden) return acts.back(); if (mode === 'versus') return acts.quit(); return pause(mode === 'play'); }
    };
  }

  function step() {
    stage.keep(); const inputs = squads ? orders() : ai.map(a => a && a.think(game, STEP)); if (!squads && human >= 0 && !ai[human]) inputs[human] = input.read(stage.fwd); game.update(STEP, inputs); if (squads) human = stage.human = hud.me = game.ctrl[mine];
    for (const e of game.drain()) { stage.on(e); if (human >= 0) { hud.on(e); sound.event(e, e.who >= 0 && game.p[e.who].team === mine); feel(e); } if (e.type === 'swap') wiped = false; if (e.type === 'over' && human >= 0) finish(); }
    if (human >= 0 && game.phase === 'scored' && game.winner < 0 && !wiped && game.phaseT > SH.config.phase.swap - 0.34) { wiped = true; hud.wipe(game.p[game.next].team); sound.spray(0.5); }
  }
  function orders() {
    const g = game, out = [], b = g.ball, auto = Q.has('auto'); const o = auto ? null : input.read(stage.fwd), tapped = o && o.pass && !pressed, ours = b.mode === 'held' && g.p[b.owner].team === mine, coming = b.mode === 'pass' && b.to === g.ctrl[mine]; if (o) { if (!o.pass) stale = false; else if (steer !== g.ctrl[mine]) stale = true; steer = g.ctrl[mine]; pressed = o.pass; if (stale) o.pass = false; } // still holding the key from the last pass: whoever caught it does not throw it straight back
    if (tapped && !ours && !coming && g.phase === 'live') { g.swapCtrl(mine); o.pass = false; } const me = g.ctrl[mine];
    squads[1].think(g, STEP, out); squads[0].think(g, STEP, out, auto || coming ? -1 : me); if (!o) return out;
    if (coming) { const a = out[me]; if (Math.hypot(o.x, o.z) < 0.3) { o.x = a.x; o.z = a.z; o.turbo = a.turbo; } } // running on to a pass: they keep going until you say otherwise
    if (!ours && !coming) o.pass = false; out[me] = o; return out;
  }
  // The final screen waits for the last basket to play out, then wipes over to the winner.
  function finish() { const g = game, still = () => game === g && mode === 'play'; setTimeout(() => { if (!still()) return; hud.wipe(g.p[g.winner].team); sound.spray(0.5); setTimeout(() => { if (!still()) return; mode = 'over'; input.playing = false; input.clear(); hud.result(g, human); stage.podium(); stage.cheer('up', 6); $('#hud').hidden = $('#touch').hidden = true; show('over'); }, 370); }, 500); }

  const offence = () => !squads || game.ball.mode === 'pass' && game.ball.from.team === mine || (game.ball.mode === 'held' && game.p[game.ball.owner].team === mine);
  // The thumb buttons say what they do right now. While the other side has the ball, shoot blocks and trick steals.
  const duty = (pad, name, guard) => { const b = $('.pad.' + pad); if (b.textContent !== name) { b.textContent = name; b.classList.toggle('guard', guard); } };
  function duties() { const guard = game.p[game.ball.last].team !== mine, on = offence(); duty('pass', on ? 'Pass' : 'Switch', !on); duty('shoot', guard ? 'Block' : 'Shoot', guard); duty('trick', guard ? 'Steal' : 'Trick', guard); document.body.classList.toggle('guard', guard); }
  function frame(now) {
    requestAnimationFrame(frame); const raw = now - last; last = now; const dt = Math.max(0, Math.min(0.1, raw / 1000)); /* the first frame can be stamped before the page finished loading */ input.poll(); dress(dt); if (mode === 'pause') return;
    const pace = stage.pace(dt), gdt = dt * pace; acc += gdt; let n = 0; while (acc >= STEP && n++ < 8) { step(); acc -= STEP; } if (n > 7) acc = 0;
    stage.render(dt, acc / STEP, gdt); if (human >= 0 && mode === 'play') { duties(); hud.update(stage, input.kind === 'keys' && input.arrows ? 'arrows' : input.kind); $('#touch').hidden = input.kind !== 'touch'; } if (mode === 'versus') place(); if (set.fps) count(raw); if (!Q.has('fixed') && raw < 1500) stage.tune(raw);
  }

  async function boot() {
    const tick = async k => { bar.style.transform = `scaleX(${k})`; await wait(); };
    await SH.want(['tempo', 'breeze', 'crowd']);
    await Promise.all(['"Bowlby One"', '"Sedgwick Ave Display"', '600 20px "Barlow Condensed"'].map(f => document.fonts.load(f.includes('px') ? f : `40px ${f}`))); await tick(0.88);
    stage = new SH.Stage($('#game'), { low: SH.lite }); await stage.warm(); await tick(0.95); hud = new SH.Hud(); sound = new SH.Sound(); sound.on = set.sound; sound.music = set.music; input = new SH.Input(); SH.screen.playing = () => input.playing; input.bind($('#touch')); wire(); labels(); demo();
    if (Q.has('play')) $(`[name=size][value="${Q.get('play') === '3' ? 3 : 1}"]`).checked = true;
    if (Q.get('play') === '3') { set.size = '3'; await recruit(); load.classList.add('done'); start(); } else if (Q.has('play')) { set.size = '1'; await Promise.all(picks().map(k => here.has(k) || call(k))); start(); } stage.render(0.016, 1, 0.016); await tick(1); load.classList.add('done'); last = performance.now(); requestAnimationFrame(frame); SH.app = { get game() { return game; }, get mode() { return mode; }, stage, hud, sound, input, start, step, versus, get human() { return human; }, get squads() { return squads; } }; window.done = 1;
  }
  boot().catch(e => { console.error(e); load.innerHTML = '<span>The court would not load</span><p>This game needs a browser with 3D graphics (WebGL) turned on. Try a current version of Chrome, Edge, Firefox or Safari.</p>'; });
})();
