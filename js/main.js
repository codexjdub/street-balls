// Starts everything and moves between the menu, the game and the final score.
(function () {
  const SH = window.SH, STEP = SH.config.step, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll('#versus ' + s)], Q = new URLSearchParams(location.search);
  const screens = ['menu', 'versus', 'crew', 'pause', 'over', 'help'], load = $('#load'), bar = $('#load b'), wait = () => new Promise(r => setTimeout(r, 20));
  const saved = (() => { try { return JSON.parse((localStorage.getItem('street-hoops') || '{}').replace(/"brick"/g, '"breeze"')) || {}; } catch (e) { return {}; } })(), set = Object.assign({ size: '1', who: 'tempo', foe: 'breeze', us: ['tempo', 'sky', 'moose'], them: ['dime', 'rain', 'breeze'], level: 'rookie', target: '11', court: 'block', music: true, sound: true, fps: false, buzz: true, gold: true, crowns: 0 }, saved), save = () => { try { localStorage.setItem('street-hoops', JSON.stringify(set)); } catch (e) { /* private window */ } };
  let stage, hud, sound, input, game, ai = [], squads = null, mine = -1, pressed = false, stale = false, steer = -1, human = -1, mode = 'load', acc = 0, last = 0, wiped = false, helpFrom = 'menu', shownAt = 0;

  const show = name => { for (const s of screens) $('#' + s).hidden = s !== name; const f = name && $('#' + name).querySelector('.go'); if (f) f.focus({ preventScroll: true }); shownAt = performance.now(); };
  const labels = () => { for (const h of document.querySelectorAll('.hush')) { h.hidden = !/iP(hone|ad|od)/.test(navigator.userAgent) && !(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); h.style.visibility = set.sound ? '' : 'hidden'; } for (const b of document.querySelectorAll('[data-act=music]')) { b.textContent = `Music ${set.music && set.sound ? 'on' : 'off'}`; b.disabled = !set.sound; } for (const b of document.querySelectorAll('[data-act=sound]')) b.textContent = `Sound ${set.sound ? 'on' : 'off'}`; $('[data-act=fps]').textContent = `FPS ${set.fps ? 'on' : 'off'}`; $('#fps').hidden = !set.fps; $('[data-act=buzz]').textContent = `Vibration ${set.buzz ? 'on' : 'off'}`; };
  let shown = 0, spent = 0; const count = ms => { if (ms > 1000) { shown = spent = 0; return; } shown++; spent += ms; if (spent >= 500) { $('#fps').textContent = `${Math.round(shown * 1000 / spent)} FPS`; shown = spent = 0; } }; // pictures a second, over the last half second

  function demo() { // two computer players keep the menu alive
    kind = 'pick'; menu(); game = new SH.Game({ seed: Date.now() & 0xffff, target: 99 }); ai = [new SH.AI(0, 'legend', 7), new SH.AI(1, 'baller', 8)]; squads = null; mine = human = -1; input.trio = false; stage.mode = 'menu'; stage.show(game, -1); mode = 'menu'; input.playing = false; $('#hud').hidden = $('#touch').hidden = true; $('#fx').classList.remove('gb'); document.body.classList.remove('full'); show('menu');
  }
  // The menu shows what goes with the game that is picked: the level and the score to play to, or how far your street run has come.
  const running = () => set.size === 'run';
  function menu() {
    paint(); const on = running(), r = set.run, box = $('#myrun'); $('#courts').hidden = on; for (const k of ['level', 'target']) $(`fieldset:has([name=${k}])`).hidden = on; box.hidden = !on; $('#play span').textContent = on && r ? 'Go on' : 'Play'; $('[data-act=newrun]').hidden = !on || !r;
    $('[data-act=gold]').hidden = !set.crowns; $('[data-act=gold]').textContent = `Gold ball ${set.gold ? 'on' : 'off'}`; $('#menu .crown').hidden = !set.crowns; stage.gild(set.crowns && set.gold);
    box.firstElementChild.textContent = r ? 'Your run' : 'Six games'; box.lastElementChild.replaceChildren(...(r ? [...[r.who, ...SH.run.crew(r)].map((k, i) => face(k, i ? '' : 'you')), `Game ${r.won + 1} of ${SH.run.GAMES}`] : ['Win five alone, then the final with your crew']));
  }
  // The court that goes with the game that is picked. Getting another one ready takes a moment, so the loading screen comes up.
  const where = () => running() ? SH.run.COURTS[set.run && kind !== 'new' ? set.run.won : 0] : set.court; let moving = null;
  const paint = () => stage.court === where() ? Promise.resolve() : moving = moving || (async () => { load.classList.remove('done'); load.firstElementChild.textContent = 'Painting the court'; bar.style.transform = 'scaleX(0.5)'; try { await wait(); await wait(); while (stage.court !== where()) await stage.move(where()); } catch (e) { console.error(e); } finally { moving = null; load.classList.add('done'); } })();
  function face(k, cls = '') { const s = document.createElement('span'); s.className = 'face ' + cls; s.style.backgroundPositionX = `${FACES.indexOf(k) / (FACES.length - 1) * 100}%`; s.setAttribute('role', 'img'); s.setAttribute('aria-label', SH.STATS[k].name); return s; }
  // Who plays the next game, how hard and how long. The street run decides that by itself.
  const bout = () => running() ? SH.run.game(kind === 'new' ? SH.run.fresh(draft) : set.run) : { players: set.size === '3' ? [...set.us, ...set.them] : [set.who, set.foe], target: +set.target, level: set.level, court: set.court };
  function start() {
    const now = bout(); if (now.players.length > 2) return start3(now); squads = null; mine = 0; input.trio = false;
    const seed = Q.has('seed') ? +Q.get('seed') : (Math.random() * 1e9) | 0; human = 0; game = new SH.Game({ players: now.players, target: now.target, seed, first: 0 }); ai = [null, new SH.AI(1, now.level, seed + 1)]; if (Q.has('auto')) ai[0] = new SH.AI(0, Q.get('auto') || 'baller', 5);
    begin();
  }
  function begin() {
    stage.mode = 'play'; stage.show(game, human); hud.begin(game, human); mode = 'play'; input.clear(); input.playing = true; wiped = false; $('#hud').hidden = false; $('#touch').hidden = input.kind !== 'touch'; show(null); if (document.activeElement) document.activeElement.blur(); hud.wipe(mine); turned();
  }
  // Three on three. You steer whoever has the ball; the rest of both sides run themselves.
  function start3({ players, target, level }) {
    const us = players.slice(0, 3), mates = { rookie: 'baller', baller: 'baller', legend: 'legend' }, seed = Q.has('seed') ? +Q.get('seed') : (Math.random() * 1e9) | 0;
    game = new SH.Game({ players: [...us, ...SH.against(us, players.slice(3))], target, seed, first: 0 }); squads = [new SH.Team(0, mates[level], seed + 3), new SH.Team(1, level, seed + 7)]; ai = []; mine = 0; human = game.ctrl[0]; pressed = false; input.trio = true; begin();
  }
  const FACES = ['tempo', 'sky', 'moose', 'wonder', 'dime', 'rain', 'breeze', 'ghost', 'echo'], NOTE = { moose: 'Boards and blocks', tempo: 'Handles', sky: 'Flies', breeze: 'Clutch: late shots', dime: 'Passing, steals', rain: 'Shoots 2s', wonder: 'Spark: fast meter', ghost: 'Speed', echo: 'Sharp eyes: steals' };
  if (!SH.STATS[set.who]) set.who = 'tempo'; if (!SH.STATS[set.foe] || set.foe === set.who) set.foe = set.who === 'breeze' ? 'tempo' : 'breeze';
  { const six = [].concat(set.us, set.them); if (six.length !== 6 || set.us.length !== 3 || new Set(six).size !== 6 || !six.every(k => FACES.includes(k))) { set.us = ['tempo', 'sky', 'moose']; set.them = ['dime', 'rain', 'breeze']; } delete set.team; delete set.rest; }
  if (!SH.COURTS[set.court]) set.court = 'block'; set.run = SH.run.check(set.run); set.crowns = +set.crowns || 0;
  // The others only load when somebody wants them. here: who is ready to be seen.
  const here = new Set(['tempo', 'breeze']), coming = {}; const call = k => coming[k] = coming[k] || (async () => { try { await SH.want([k]); stage.recruit([k]); await stage.warm(); here.add(k); } catch (e) { coming[k] = null; throw e; } })();
  let squad = null; const recruit = () => squad = squad || (async () => {
    const need = FACES.filter(k => !here.has(k)); let n = 0; load.classList.remove('done'); load.firstElementChild.textContent = 'Calling the squad'; bar.style.transform = 'scaleX(0.05)';
    try { await Promise.all(need.map(k => SH.want([k]).then(() => { bar.style.transform = `scaleX(${0.05 + ++n / need.length * 0.6})`; }))); for (const k of need) { stage.recruit([k]); await wait(); } await stage.warm(); for (const k of need) here.add(k); } catch (e) { squad = null; throw e; } finally { if (squad === null) load.classList.add('done'); }
  })();
  function place() {
    if (mode === 'crew') { const r = $('#crew .court').getBoundingClientRect(), z = SH.screen.zoom, top = (r.top - SH.screen.y) * z; stage.pair(top, top + r.height * z - 4); }
    if (mode !== 'versus') return; const c = $('#versus .court'), r = c.getBoundingClientRect(), z = SH.screen.zoom, top = (r.top - SH.screen.y) * z, tall = SH.screen.w < SH.screen.h, names = $(game.trio ? tall ? '.crew' : '.crew button' : '#versus .tag');
    if (kind === 'road') { const key = SH.screen.w + 'x' + SH.screen.h; if (key !== drawn) { drawn = key; hud.path($('.path canvas'), [...$('.path').querySelectorAll('li')], set.run.won); } }
    const d = stage.pair(top, tall || game.trio ? top + names.offsetTop - 8 : top + r.height * z - 4); c.style.setProperty('--x', d.x * d.px + 'px'); c.style.setProperty('--m', d.px + 'px'); if (game.trio) $$('.crew button').forEach((b, i) => b.style.setProperty('--at', d.at[i].toFixed(1) + 'px'));
  }
  // Before a game everybody who plays stands on the court, and a tap on a face says who they are: you and them, or your three and their three.
  // turn: whose face the next tap picks. fresh: who has been picked by hand since the screen opened. aimed: somebody on the court was tapped to change just them.
  // kind: what the screen is for. pick: anybody plays anybody. For the street run, new: who you are; road: how far you have come and who is next; two: who comes along to the final.
  let kind = 'pick', draft = 'tempo', drawn = '';
  const picks = () => bout().players, choose = now => { if (kind === 'new') draft = now[0]; else if (kind === 'two') set.run.mates = now.slice(1, 3); else if (now.length > 2) { set.us = now.slice(0, 3); set.them = now.slice(3); } else [set.who, set.foe] = now; save(); }; let turn = 0, fresh = new Set(), walk = true, aimed = false;
  async function versus(what) {
    const from = mode; kind = !running() ? 'pick' : what || (set.run ? 'road' : 'new'); await paint(); if (kind === 'new' && what !== 'new') draft = set.who;
    const trio = picks().length > 2; if (trio) try { await recruit(); } catch (e) { console.error(e); if (from !== 'menu') demo(); return; } else if (kind === 'road' && !await ready([...picks(), ...SH.run.crew(set.run)])) { if (from !== 'menu') demo(); return; }
    turn = 0; fresh.clear(); if (kind === 'two') { turn = 1; for (const i of [0, 3, 4, 5]) fresh.add(i); } walk = true; aimed = false; squads = null; ai = []; human = mine = -1; input.trio = false; mode = 'versus'; $('#hud').hidden = $('#touch').hidden = true; show('versus'); for (const b of $$('.side')) b.hidden = trio; for (const b of $$('.crew')) b.hidden = !trio; $('#anyone').hidden = kind !== 'pick'; $('#versus .faces').hidden = kind === 'road'; $('.path').hidden = kind !== 'road'; if (kind === 'road') pave(); game = null; faceOff(); if (input.kind === 'pad' && kind !== 'road') $('#versus .faces .you:not([hidden])').focus({ preventScroll: true });
    if (trio) { stage.render(0.016, 1, 0.016); await wait(); load.classList.add('done'); }
  }
  const LEVEL = { rookie: 'Rookie', baller: 'Baller', legend: 'Legend' };
  // The road of a street run: a stop for every game, with the last three together at the end.
  function pave() {
    const r = set.run, R = SH.run, stops = [...R.foes(r.who).map(k => [k]), R.last(r.who)].map((who, i) => { const li = document.createElement('li'), p = document.createElement('p'); li.className = i < r.won ? 'done' : i === r.won ? 'now' : 'later'; li.append(...who.map(k => face(k))); p.textContent = i < r.won ? 'Beaten' : who.length > 1 ? 'The final' : LEVEL[R.LEVELS[i]]; li.append(p); return li; });
    $('.path').replaceChildren(document.createElement('canvas'), ...stops); drawn = '';
  }
  // Draws the screen as it is now. Somebody still on the way keeps the last player standing there until they arrive.
  function faceOff(trouble) {
    const now = picks(), trio = now.length > 2, whose = i => i < now.length / 2 ? 'you' : 'them', on = game ? game.p.map(p => p.id) : trio ? now.slice() : ['tempo', 'breeze']; now.forEach((k, i) => { if (!here.has(k)) { const other = now[1 - i]; on[i] = on[i] !== other ? on[i] : ['tempo', 'breeze'].find(q => q !== other); call(k).then(() => { if (mode === 'versus') faceOff(); }, () => { if (mode === 'versus' && kind !== 'pick') $('#versus h2').textContent = 'Try that again'; else if (mode === 'versus' && picks()[i] === k) { const back = picks(); back[i] = on[i]; if (back[0] !== back[1]) choose(back); turn = i; faceOff(true); } }); } else on[i] = k; });
    if (!game || on.some((k, i) => game.p[i].id !== k)) game = stage.lineup(on);
    const next = running() && bout(), against = next && `${LEVEL[next.level]}, first to ${next.target}`, n = kind === 'road' ? set.run.won : 0, free = i => kind === 'pick' || kind === 'two' && (i === 1 || i === 2);
    $$('.crew b').forEach((b, i) => { b.textContent = running() ? ['Your three', 'The final three'][i] : ['You', 'Them'][i]; }); $$('.tag b')[1].textContent = running() ? `Game ${n + 1}` : 'Them';
    $('#versus h2').textContent = trouble ? 'Try that again' : kind === 'road' ? trio ? 'The final' : `Street run: ${SH.COURTS[where()].name}` : kind === 'two' ? 'Pick your two' : kind === 'new' ? 'Pick your player' : trio ? `Pick ${turn < 3 ? 'your' : 'their'} three` : turn ? 'Pick your opponent' : 'Pick your player'; $$(trio ? '.crew button' : '.side').forEach((b, i) => { b.classList.toggle('on', i === turn && kind !== 'road'); b.disabled = !free(i); b.querySelector('.name').textContent = SH.STATS[now[i]].name; b.querySelector('small').textContent = !here.has(now[i]) ? 'On the way' : next && !trio && i ? against : n && !trio ? `${['One', 'Two', 'Three', 'Four'][n - 1]} in your crew` : NOTE[now[i]]; });
    const team = kind === 'two' && SH.run.crew(set.run); for (const b of $('#versus .faces').children) { const i = now.indexOf(b.dataset.id); b.hidden = !!team && !team.includes(b.dataset.id); b.className = i < 0 ? '' : whose(i); b.classList.toggle('soon', i >= 0 && !here.has(b.dataset.id)); b.setAttribute('aria-label', SH.STATS[b.dataset.id].name + (i < 0 ? '' : trio ? `, on ${i < 3 ? 'your' : 'their'} side` : i ? ', your opponent' : ', you')); } place();
  }
  function choice(k) {
    const now = picks(), i = now.indexOf(k), trio = now.length > 2; if (trio && !aimed && fresh.has(i)) { fresh.delete(i); turn = i; return faceOff(); } // tapping somebody you just picked takes them back
    if (i >= 0) now[i] = now[turn]; /* already on the court somewhere else: trade places */ now[turn] = k; choose(now); fresh.add(turn); aimed = false; if (kind !== 'new') onward(trio ? turn : 1); faceOff();
  }
  // On to the next one who has not been picked yet. Everybody picked, or only changing one: stay.
  function onward(stay) { const next = walk ? picks().findIndex((_, i) => !fresh.has(i)) : -1; turn = next < 0 ? stay : next; }
  function change(i) { if (kind === 'road' || kind === 'new' || kind === 'two' && i !== 1 && i !== 2) return; aimed = true; if (!fresh.size) walk = false; turn = i; faceOff(); }
  function anyone() {
    const draw = (from, n) => { const a = from.slice(), out = []; while (out.length < n) out.push(a.splice(Math.floor(Math.random() * a.length), 1)[0]); return out; };
    if (set.size !== '3') { turn = 1; return choice(draw(FACES.filter(k => !picks().includes(k)), 1)[0]); }
    const old = set.them, can = FACES.filter(k => !set.us.includes(k)); do set.them = draw(can, 3); while (set.them.every(k => old.includes(k))); save(); for (const i of [3, 4, 5]) fresh.add(i); aimed = false; onward(3); faceOff();
  }
  // Whoever was picked may still be loading when Play is pressed.
  async function ready(who) { if (who.every(k => here.has(k))) return true; load.classList.remove('done'); load.firstElementChild.textContent = 'Calling the squad'; bar.style.transform = 'scaleX(0.4)'; try { await Promise.all(who.map(k => here.has(k) || call(k))); return true; } catch (e) { return false; } finally { load.classList.add('done'); } }
  async function tipOff() {
    if (!await ready(picks())) { if (kind === 'pick') faceOff(true); else $('#versus h2').textContent = 'Try that again'; return; }
    if (kind === 'new') { set.run = SH.run.fresh(draft); save(); return versus('road'); } if (kind === 'road' && picks().length > 2) return versus('two'); start();
  }
  // You won a game of the street run: whoever you beat joins you. After the final it is the crown instead.
  function joined(r, k) {
    const g = game, [a, b] = [0, 1].map(t => `${g.trio ? ['You', 'Them'][t] : g.p[t].stats.name} ${g.side[t].score}`), next = k && SH.run.game(r), who = k ? [r.who, k, ...SH.run.crew(r).filter(q => q !== k)] : [r.who, ...r.mates];
    mode = 'crew'; squads = null; ai = []; human = mine = -1; input.playing = false; input.trio = false; input.clear(); $('#hud').hidden = $('#touch').hidden = true; $('#fx').classList.remove('gb'); document.body.classList.remove('full'); stage.gild(set.crowns && set.gold);
    hud.title($('#crew .title'), k ? `${SH.STATS[k].name}’s in` : 'Champs'); $('#crew .crown').hidden = !!k; $('#crew .news').textContent = k ? `${SH.STATS[k].name} joins your crew` : 'You won the street run'; $('#crew .go span').textContent = k ? 'Next' : 'Menu';
    $('#crew .more').textContent = `${a}, ${b}. ${!k ? 'The gold ball is yours. Switch it on or off in the menu.' : next.players.length > 2 ? 'Next: the final' : `Next: ${SH.STATS[next.players[1]].name}, ${LEVEL[next.level]}`}`; game = stage.crew(who.filter(q => here.has(q)), !k); show('crew'); stage.cheer('up', 6);
    if (k) for (const q of next.players) if (!here.has(q)) call(q).catch(() => {}); // on their way while you look
  }
  function pause(on) { if (on) { $('#pause h2').textContent = 'Paused'; $('#lost').hidden = true; } if (on && mode === 'play') { mode = 'pause'; input.playing = false; input.clear(); sound.pause(true); show('pause'); } else if (!on && mode === 'pause') { mode = 'play'; input.playing = true; input.clear(); sound.pause(false); show(null); if (document.activeElement) document.activeElement.blur(); } }

  // ---- a phone is played on its side. Held upright it only says to turn it, and a game waits. Tablets are wide enough both ways.
  const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600, tall = matchMedia('(orientation: portrait)'), upright = () => phone && tall.matches;
  function turned() { const up = upright(); if (up && mode === 'play') pause(true); $('#turn').hidden = !up; $('#turn .held-up').hidden = mode !== 'pause'; }
  if (/iPhone|iPod/.test(navigator.userAgent)) $('#turn .apple').hidden = false; tall.addEventListener('change', turned); turned();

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
    if (upright() && a !== 'lost') return;
    if (a === 'lost') { if (mode !== 'play') return; pause(true); $('#pause h2').textContent = 'Controller lost'; $('#lost').hidden = false; return; } if (a === 'pause') return pause(true);
    const s = open(); if (!s || !load.classList.contains('done')) return; const press = q => { const b = s.querySelector(q); if (b) b.click(); }, home = s.querySelector('.go'), at = document.activeElement, lit = dressed === 'joy' && s.contains(at) && at !== s; if (s.id === 'over' && performance.now() - shownAt < 700) return; // still hammering a button when the game ended
    if (a === 'start') press('.go'); else if (a === 'back') { if (s.id === 'pause' || s.id === 'help') press('.go'); else if (s.id !== 'menu') press('[data-act=quit]'); } else if (a === 'other') { if (s.id === 'versus') press('#anyone'); } else if (a === 'ok') { if (!lit) home.focus({ preventScroll: true }); (lit ? at : home).click(); }
    else if (!lit) home.focus({ preventScroll: true }); else { const n = toward(s, at, a, held); if (n) { n.focus({ preventScroll: true }); (n.type === 'radio' ? n.nextElementSibling : n).scrollIntoView({ block: 'nearest' }); } else if (s.id === 'help') $('#help .scroll').scrollBy(0, a === 'down' ? 60 : a === 'up' ? -60 : 0); }
  }
  // What changes when a controller is picked up or put down: button pictures, the gold frame, and which controls page there is.
  let dressed = '', maker = '', deaf = 0;
  function dress(dt) {
    const pad = input.kind === 'pad', now = pad ? 'joy' : input.kind; if (maker !== input.maker) SH.buttons.dress(maker = input.maker); if (dressed !== now) { dressed = now; document.body.classList.toggle('joy', pad); document.body.classList.toggle('hand', now === 'touch'); $('[data-act=buzz]').hidden = !input.buzzes; if (pad) { $('#pause h2').textContent = 'Paused'; $('#lost').hidden = true; } }
    const s = open(), e = document.activeElement, on = pad && s && s.contains(e) && e !== s && load.classList.contains('done'), ring = $('#ring'); ring.hidden = !on;
    if (on) { const b = box(e), z = SH.screen.zoom, [x, y] = SH.screen.at(b.l, b.t), m = e.closest('.faces') ? 4 : e.classList.contains('go') ? 2 : 6; ring.style.cssText = `left:${(x - m).toFixed(1)}px;top:${(y - m).toFixed(1)}px;width:${((b.r - b.l) * z + 2 * m).toFixed(1)}px;height:${((b.b - b.t) * z + 2 * m).toFixed(1)}px`; }
    if (s && input.scroll) (s.id === 'help' ? $('#help .scroll') : s).scrollTop -= input.scroll * dt * 900;
    const quiet = pad && set.sound && !sound.held && !(sound.ctx && sound.ctx.state === 'running'); deaf = quiet ? deaf + dt : 0; $('#deaf').hidden = deaf < 1.2; // some browsers only start sound after a tap or a key, not for a controller
  }
  // Dunks, blocks and steals in the hand: hard for your side, softer when it is done to you.
  function feel(e) { if (!set.buzz || input.kind !== 'pad') return; const k = e.who >= 0 && game.p[e.who].team === mine ? 1 : 0.4; if (e.type === 'score' && e.kind === 'dunk') input.buzz(e.poster || e.gb ? 420 : 260, k, 0.6 * k); else if (e.type === 'block') input.buzz(200, 0.8 * k, 0.8 * k); else if (e.type === 'steal') input.buzz(130, 0.35 * k, 0.9 * k); }

  const acts = {
    help() { helpFrom = mode === 'pause' ? 'pause' : 'menu'; show('help'); }, back() { show(helpFrom); if (input.kind === 'pad') $(`#${helpFrom} [data-act=help]`).focus({ preventScroll: true }); }, resume() { pause(false); }, again() { start(); }, quit() { sound.pause(false); demo(); }, newrun() { versus('new'); }, gold() { set.gold = !set.gold; save(); menu(); },
    music() { set.music = !set.music; sound.setMusic(set.music); labels(); save(); }, sound() { set.sound = !set.sound; sound.mute(!set.sound); labels(); save(); }, fps() { set.fps = !set.fps; labels(); save(); }, buzz() { set.buzz = !set.buzz; labels(); save(); if (set.buzz) input.buzz(260, 1, 0.6); },
  };
  function wire() {
    for (const [id, c] of Object.entries(SH.COURTS)) { const l = document.createElement('label'), i = document.createElement('input'), s = document.createElement('span'); i.type = 'radio'; i.name = 'court'; i.value = id; s.textContent = c.name; l.append(i, s); $('#courts').append(l); }
    for (const k of ['size', 'level', 'target', 'court']) for (const i of document.querySelectorAll(`input[name=${k}]`)) { i.checked = i.value === String(set[k]); i.addEventListener('change', () => { set[k] = i.value; save(); menu(); sound.start(); sound.spray(0.18); }); }
    $('#play').addEventListener('click', () => { sound.start(); sound.spray(0.5); versus(); }); for (const e of ['pointerdown', 'click']) $('#pauseBtn').addEventListener(e, () => pause(true)); /* at the touch itself: phones send no click while the other thumb is on the stick */ $('#pauseBtn').addEventListener('touchstart', e => e.preventDefault(), { passive: false }); /* and none afterwards, which would land on the pause screen */ for (const b of document.querySelectorAll('[data-act]')) b.addEventListener('click', () => { sound.start(); sound.click(); acts[b.dataset.act](); });
    addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
    $('#versus .faces').append(...FACES.map((k, i) => { const b = document.createElement('button'), s = document.createElement('span'); b.dataset.id = k; s.style.backgroundPositionX = `${i / (FACES.length - 1) * 100}%`; b.append(s); b.addEventListener('click', () => { sound.start(); sound.spray(0.18); choice(k); }); return b; }));
    for (const s of ['.side', '.crew button']) $$(s).forEach((b, i) => b.addEventListener('click', () => { sound.start(); sound.click(); change(i); }));
    $('#versus .court').addEventListener('click', e => { if (e.target.closest('button') || !game.trio) return; const [x] = SH.screen.at(e.clientX, e.clientY), far = i => Math.abs(stage.duel.at[i] + SH.screen.w / 2 - x) + (i % 3 ? 12 : 0), i = [0, 1, 2, 3, 4, 5].reduce((a, b) => far(b) < far(a) ? b : a); if (far(i) > stage.duel.px * 0.6) return; sound.start(); sound.click(); change(i); }); // a tap on one of six players
    $('#anyone').addEventListener('click', () => { sound.start(); sound.spray(0.18); anyone(); }); $('#tipoff').addEventListener('click', () => { sound.start(); sound.spray(0.5); tipOff(); }); $('#onward').addEventListener('click', () => { sound.start(); sound.spray(0.5); if (set.run) versus('road'); else demo(); });
    input.joy = joy; input.menu = a => {
      if (upright() && a !== 'blur') return false;
      if (a.startsWith('Arrow') || a === 'Enter') { // arrows walk the menu: up and down between rows, left and right along one
        const s = screens.map(n => $('#' + n)).find(n => !n.hidden), on = document.activeElement; if (!s) return false; const radio = on && on.type === 'radio' && s.contains(on); if (a === 'Enter') { if (radio) s.querySelector('.go').click(); return radio; } if (radio && (a === 'ArrowLeft' || a === 'ArrowRight')) return false;
        const stops = [...s.querySelectorAll('input,button')].filter(e => (e.type !== 'radio' || e.checked) && !e.closest('[hidden]')), i = stops.findIndex(e => e === on || (radio && e.name === on.name)), d = a === 'ArrowDown' || a === 'ArrowRight' ? 1 : -1; if (stops.length < 2) return false; stops[i < 0 ? 0 : (i + d + stops.length) % stops.length].focus(); return true;
      }
      if (a === 'blur') return pause(true); if (a === 'mute') return acts.sound(); if (a === 'pause') { if (!$('#help').hidden) return acts.back(); if (mode === 'versus' || mode === 'crew') return acts.quit(); return pause(mode === 'play'); }
    };
  }

  function step() {
    stage.keep(); const inputs = squads ? orders() : ai.map(a => a && a.think(game, STEP)); if (!squads && human >= 0 && !ai[human]) inputs[human] = input.read(stage.fwd); game.update(STEP, inputs); if (squads) human = stage.human = hud.me = game.ctrl[mine];
    for (const e of game.drain()) { stage.on(e); if (human >= 0) { hud.on(e); sound.event(e, e.who >= 0 && game.p[e.who].team === mine, e.x !== undefined ? e.x : e.who >= 0 ? game.p[e.who].x : 0); feel(e); } if (e.type === 'swap') wiped = false; if (e.type === 'over' && human >= 0) finish(); }
    if (human >= 0 && game.phase === 'scored' && game.winner < 0 && !wiped && game.phaseT > game.rest - 0.34) { wiped = true; hud.wipe(game.p[game.next].team); sound.spray(0.5); }
  }
  function orders() {
    const g = game, out = [], b = g.ball, auto = Q.has('auto'); const o = auto ? null : input.read(stage.fwd), tapped = o && o.pass && !pressed, ours = b.mode === 'held' && g.p[b.owner].team === mine, coming = b.mode === 'pass' && b.to === g.ctrl[mine]; if (o) { if (!o.pass) stale = false; else if (steer !== g.ctrl[mine]) stale = true; steer = g.ctrl[mine]; pressed = o.pass; if (stale) o.pass = false; } // still holding the key from the last pass: whoever caught it does not throw it straight back
    if (tapped && !ours && !coming && g.phase === 'live') { g.swapCtrl(mine); o.pass = false; } const me = g.ctrl[mine];
    squads[1].think(g, STEP, out); squads[0].think(g, STEP, out, auto || coming ? -1 : me); if (!o) return out;
    if (coming) { const a = out[me]; if (Math.hypot(o.x, o.z) < 0.3) { o.x = a.x; o.z = a.z; o.turbo = a.turbo; } } // running on to a pass: they keep going until you say otherwise
    if (!ours && !coming) o.pass = false; out[me] = o; return out;
  }
  // The final screen waits for the last basket to play out, then wipes over to the winner.
  function finish() { const g = game, r = running() && g.p[g.winner].team === mine && set.run, k = r && SH.run.win(r); if (r) { if (!k) { set.run = null; set.crowns++; set.gold = true; } save(); } /* right away: it counts even if you leave now */ const later = (ms, act) => setTimeout(() => { if (game !== g) return; if (mode === 'pause') later(200, act); else if (mode === 'play') act(); }, ms); /* paused just now: it comes once you go on */ later(500, () => { hud.wipe(g.p[g.winner].team); sound.spray(0.5); later(370, () => { if (r) return joined(r, k); $('#over .go span').textContent = running() ? 'Try again' : 'Run it back'; mode = 'over'; input.playing = false; input.clear(); hud.result(g, human); stage.podium(); stage.cheer('up', 6); $('#hud').hidden = $('#touch').hidden = true; show('over'); }); }); }

  const offence = () => !squads || game.ball.mode === 'pass' && game.ball.from.team === mine || (game.ball.mode === 'held' && game.p[game.ball.owner].team === mine);
  // The thumb buttons say what they do right now. While the other side has the ball, shoot blocks and trick steals.
  const duty = (pad, name, guard) => { const b = $('.pad.' + pad); if (b.textContent !== name) { b.textContent = name; b.classList.toggle('guard', guard); } };
  function duties() { const guard = game.p[game.ball.last].team !== mine, on = offence(); duty('pass', on ? 'Pass' : 'Switch', !on); duty('shoot', guard ? 'Block' : 'Shoot', guard); duty('trick', guard ? 'Steal' : 'Trick', guard); document.body.classList.toggle('guard', guard); }
  function frame(now) {
    requestAnimationFrame(frame); const raw = now - last; last = now; const dt = Math.max(0, Math.min(0.1, raw / 1000)); /* the first frame can be stamped before the page finished loading */ input.poll(); dress(dt); if (mode === 'pause') return;
    const pace = stage.pace(dt), gdt = dt * pace; acc += gdt; let n = 0; while (acc >= STEP && n++ < 8) { step(); acc -= STEP; } if (n > 7) acc = 0;
    stage.render(dt, acc / STEP, gdt); if (human >= 0 && mode === 'play') { duties(); hud.update(stage, input.kind === 'keys' && input.arrows ? 'arrows' : input.kind); $('#touch').hidden = input.kind !== 'touch'; } if (mode === 'versus' || mode === 'crew') place(); if (set.fps) count(raw); if (!Q.has('fixed') && raw < 1500) stage.tune(raw);
  }

  async function boot() {
    const tick = async k => { bar.style.transform = `scaleX(${k})`; await wait(); };
    await SH.want(['tempo', 'breeze', 'crowd']);
    await Promise.all(['"Bowlby One"', '"Sedgwick Ave Display"', '600 20px "Barlow Condensed"'].map(f => document.fonts.load(f.includes('px') ? f : `40px ${f}`))); await tick(0.88);
    stage = new SH.Stage($('#game'), { low: SH.lite, court: where() }); await stage.warm(); await tick(0.95); hud = new SH.Hud(); sound = new SH.Sound(); stage.onStep = (i, v, x) => { if (human >= 0 && mode === 'play') sound.foot(v * (i === human ? 1 : game.trio ? 0.35 : 0.6), x); }; sound.on = set.sound; sound.music = set.music; input = new SH.Input(); SH.screen.playing = () => input.playing; input.bind($('#touch')); wire(); labels(); demo();
    if (Q.has('play')) $(`[name=size][value="${Q.get('play') === '3' ? 3 : 1}"]`).checked = true;
    if (Q.has('play')) { set.size = Q.get('play') === '3' ? '3' : '1'; await paint(); }
    if (Q.get('play') === '3') { await recruit(); load.classList.add('done'); start(); } else if (Q.has('play')) { await Promise.all(picks().map(k => here.has(k) || call(k))); start(); } stage.render(0.016, 1, 0.016); await tick(1); load.classList.add('done'); last = performance.now(); requestAnimationFrame(frame); SH.app = { get game() { return game; }, get mode() { return mode; }, stage, hud, sound, input, start, step, versus, get human() { return human; }, get squads() { return squads; } }; window.done = 1;
  }
  boot().catch(e => { console.error(e); load.innerHTML = '<span>The court would not load</span><p>This game needs a browser with 3D graphics (WebGL) turned on. Try a current version of Chrome, Edge, Firefox or Safari.</p>'; });
})();
