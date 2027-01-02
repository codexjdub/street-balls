// Scoreboard, callouts and other painted signs on top of the court.
(function () {
  const SH = window.SH, C = SH.config, { clamp } = SH.math, $ = s => document.querySelector(s), P = () => SH.paint;
  const YOU = '#1f63c9', THEM = '#c3202b'; // blue is always your side
  const TRICK = { cross: 'Crossover', double: 'Double crossover', behind: 'Behind the back', legs: 'Between the legs', spin: 'Spin move', stepback: 'Step back', dome: 'Off the dome' };
  const SIGNATURE = { hammer: 'Tomahawk', glass: 'Off the glass', reverse: 'Reverse', cradle: 'Cradle', legs: 'Between the legs', mill: 'Windmill', split: 'Split', elbow: 'Elbow hang', statue: 'Statue of Liberty' };
  const DUNK = ['Dunk', 'Windmill', '360', '360 for the block'], HOT = { cloud: '#121016', cloud2: '#121016', deep: '#7a1020', halo: '#ffffff', ink: '#121016', fill: ['#fff3b0', '#ffb021', '#e2283a'] }, COOL = { cloud: '#121016', cloud2: '#121016', deep: '#10264d', halo: '#ffffff', ink: '#121016', fill: ['#ffffff', '#7fd4e8', '#2a62c4'] };

  const TEACH = { arrows: '[X] shoot   [Z] trick   [Shift] turbo', keys: '[J] shoot   [K] trick   [Shift] turbo', pad: '[X] Shoot   [RS] Tricks   [RT] Turbo' }, TEACH3 = { arrows: ['[C] pass   [X] shoot   [Z] trick', '[C] switch player   [X] jump   [Z] steal'], keys: ['[L] pass   [J] shoot   [K] trick', '[L] switch player   [J] jump   [K] steal'], pad: ['[A] Pass   [X] Shoot   [RS] Tricks   [RT] Turbo', '[A] Switch player   [X] Jump   [B] Steal'], touch: ['[Pass] goes the way you push', '[Switch] takes over the player nearest the ball'] }, LOB = { arrows: 'Hold C to lob', keys: 'Hold L to lob', pad: 'Hold A to lob', sony: 'Hold ✕ to lob', touch: 'Hold Pass to lob' }; // shown until both have been tried

  // A spray-can stroke with overspray and drips, filling the canvas.
  function spray(c, w, h, color, { drips = 2, thick = 0.62 } = {}) {
    const { rnd, rand } = P(), d = 2; c.width = w * d; c.height = h * d; const x = c.getContext('2d'); x.scale(d, d); const t = h * thick, y0 = t * 0.62, x0 = t * 0.42, x1 = w - t * 0.42; x.strokeStyle = x.fillStyle = color; x.lineCap = x.lineJoin = 'round';
    for (let i = 0; i < 7; i++) { const o = (i - 3) * t * 0.09; x.globalAlpha = 0.8; x.lineWidth = t * rand(0.52, 0.62); x.beginPath(); x.moveTo(x0 + rnd() * t * 0.25, y0 + o); x.bezierCurveTo(w * 0.3, y0 + o - t * 0.1 + rnd() * t * 0.14, w * 0.7, y0 + o + rnd() * t * 0.14, x1 - rnd() * t * 0.4, y0 + o - t * 0.05); x.stroke(); }
    for (let i = 0; i < 130; i++) { x.globalAlpha = rnd() * 0.7; x.beginPath(); x.arc(rand(x0, x1), y0 + (rnd() + rnd() - 1) * t * 1.02, rnd() * t * 0.035, 0, 7); x.fill(); } x.globalAlpha = 1;
    for (let i = 0; i < drips; i++) { const X = rand(w * 0.15, w * 0.88), L = rand(0.2, 0.62) * (h - y0 - t * 0.55), W = t * 0.08; x.lineWidth = W; x.beginPath(); x.moveTo(X, y0 + t * 0.3); x.lineTo(X, y0 + t * 0.45 + L); x.stroke(); x.beginPath(); x.arc(X, y0 + t * 0.45 + L, W * 0.75, 0, 7); x.fill(); }
  }
  // A word as a graffiti piece on its own canvas.
  function word(text, palette, c = document.createElement('canvas'), size = 170) {
    const x = c.getContext('2d'); x.font = `${size}px "Bowlby One"`; const lines = text.split('\n'), w = Math.max(...lines.map(l => x.measureText(l).width)) * 0.86 * 1.32 + size * 0.5; c.width = w; c.height = size * (1.95 + (lines.length - 1) * 1.25); lines.forEach((l, i) => P().piece(c.getContext('2d'), l, w / 2 + (i ? size * 0.35 : -size * 0.05) * (lines.length > 1 ? 1 : 0), size * (0.88 + i * 1.22), size, Array.isArray(palette) ? palette[i] : palette)); return c;
  }

  // The champion's crown.
  function crown(c) {
    const x = c.getContext('2d'); c.width = 300; c.height = 200; x.lineJoin = 'round'; x.beginPath(); for (const p of [[52, 160], [34, 62], [96, 108], [150, 34], [204, 108], [266, 62], [248, 160]]) x.lineTo(...p); x.closePath(); for (const [k, w] of [['#fff', 36], ['#121016', 23]]) { x.strokeStyle = k; x.lineWidth = w; x.stroke(); }
    const g = x.createLinearGradient(0, 40, 0, 160); g.addColorStop(0, '#fff3b0'); g.addColorStop(1, '#ffb021'); x.fillStyle = g; x.fill();
  }

  class Hud {
    constructor() {
      this.el = { hud: $('#hud'), calls: $('.calls'), big: $('.big'), tip: $('.tip'), meter: $('.meter'), bar: $('.meter canvas'), turbo: $('.turbo'), shot: $('#shot'), fx: $('#fx'), wipe: $('#wipe'), plates: [$('#plate0'), $('#plate1')] };
      this.words = {}; for (const [k, t, p] of [['ankles', 'ANKLE BREAKER', HOT], ['poster', 'POSTERIZED', HOT], ['block', 'REJECTED', COOL], ['gamebreaker', 'GAMEBREAKER', HOT], ['broke', 'GAME BROKEN', HOT], ['oop', 'ALLEY-OOP', HOT]]) this.words[k] = word(t, p);
      for (const c of document.querySelectorAll('.go canvas')) spray(c, 266, 112, '#c3202b', { drips: 3, thick: 0.72 }); word('VS', HOT, $('#versus .court canvas'), 150);
      word('STREET\nHOOPS', [Object.assign({}, HOT, { deep: '#1b2f6b' }), COOL], $('#logo'), 200); word('STREET\nHOOPS', [Object.assign({}, HOT, { deep: '#1b2f6b' }), COOL], $('#turn canvas'), 110); for (const c of document.querySelectorAll('.crown')) crown(c); this.wipes = {}; for (const c of [YOU, THEM]) this.wipes[c] = this.wipeArt(c); this.el.tags = [0, 1].map(() => { const d = document.createElement('div'); d.className = 'mate'; d.hidden = true; d.append(document.createElement('b'), document.createElement('span')); this.el.hud.append(d); return d; }); // drips and names
      const z = $('#shot i'), S = C.shot, span = S.latest, at = v => (v / span) * 100; z.style.bottom = at(S.ideal - S.perfect - 0.012) + '%'; z.style.height = at(S.perfect * 2 + 0.024) + '%';
      const f = document.createElement('canvas'); spray(f, 480, 80, '#121016', { drips: 0, thick: 0.72 }); const a = document.createElement('canvas'); spray(a, 480, 80, '#ffb021', { drips: 3, thick: 0.52 }); this.barBack = f; this.barFill = a; this.el.bar.width = 960; this.el.bar.height = 160;
    }
    wipeArt(color) { const c = P().canvas(1520, 900), x = c.getContext('2d'), { rand } = P(); x.strokeStyle = x.fillStyle = color; x.lineCap = 'round'; for (let i = 0; i < 46; i++) { const y = i / 45 * 900; x.globalAlpha = 0.95; x.lineWidth = rand(34, 60); x.beginPath(); x.moveTo(rand(40, 260), y); x.bezierCurveTo(500, y + rand(-20, 20), 1000, y + rand(-20, 20), rand(1240, 1480), y + rand(-10, 10)); x.stroke(); } for (let i = 0; i < 900; i++) { x.globalAlpha = Math.random() * 0.8; x.beginPath(); const e = Math.random() < 0.5; x.arc(e ? rand(0, 260) : rand(1260, 1520), rand(0, 900), rand(1, 7), 0, 7); x.fill(); } return c; }

    begin(game, human) {
      this.game = game; this.me = human; this.team = game.p[human].team; this.names = [0, 1].map(t => game.trio ? t === this.team ? 'You' : 'Them' : game.p[t].stats.name); this.taughtD = 0; this.lobT = 0; this.sparked = -1; for (const t of this.el.tags) t.hidden = true; document.body.classList.toggle('trio', game.trio); this.shown = [-1, -1]; this.el.calls.textContent = ''; this.el.big.textContent = ''; this.fill = -1; this.el.shot.className = ''; this.teach = this.taught ? 0 : 12; this.used = {};
      this.el.plates.forEach((d, k) => { const p = game.lead(k ? 1 - this.team : this.team); d.dataset.i = p.i; d.querySelector('.name').textContent = this.names[p.team]; spray(d.querySelector('canvas'), 340, 140, this.color(p.team), { thick: 0.56 }); });
    }
    call(text, small, hot) { const d = document.createElement('div'); d.textContent = text; if (hot) d.className = 'hot'; if (small) { const s = document.createElement('small'); s.textContent = small; d.append(s); } this.el.calls.prepend(d); while (this.el.calls.children.length > 3) this.el.calls.lastChild.remove(); d.addEventListener('animationend', () => d.remove()); }
    slam(key) { const src = this.words[key], c = document.createElement('canvas'); c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); this.el.big.replaceChildren(c); c.addEventListener('animationend', () => c.remove()); }
    tip(text, nag, teach) { const t = this.el.tip; if (text) t.classList.toggle('teach', !!teach); const say = text + this.lobKind; if (text && say !== this.said) { this.said = say; t.replaceChildren(...text.split(/(\[\w+\])/).map(s => { if (!/^\[\w+\]$/.test(s)) return s; const w = s.slice(1, -1); if (/pad|sony/.test(this.lobKind)) return SH.buttons.make(w); const k = document.createElement('kbd'); k.textContent = w; return k; })); } t.classList.toggle('on', !!text); if (nag) { t.classList.remove('nag'); void t.offsetWidth; t.classList.add('nag'); } }
    color(team) { return team === this.team ? YOU : THEM; }
    wipe(team) { const w = this.el.wipe, a = this.wipes[this.color(team)]; w.width = a.width; w.height = a.height; w.getContext('2d').drawImage(a, 0, 0); w.classList.remove('go'); void w.offsetWidth; w.classList.add('go'); }

    on(e) {
      const g = this.game, me = e.who >= 0 && g.p[e.who].team === this.team, name = e.who >= 0 ? g.p[e.who].stats.name : '', plus = n => `+${n.toLocaleString('en-US')} style`;
      if (e.type === 'shot') this.last = e; if (me && (e.type === 'trick' || e.type === 'gather' || e.type === 'fade' || e.type === 'euro' || e.type === 'dunkStart')) { this.used[e.type === 'trick' ? 'trick' : 'shot'] = true; if (this.used.trick && this.used.shot) { this.taught = true; this.teach = 0; } }
      if (e.type === 'trick' && me) this.call(TRICK[e.kind], e.combo > 1 ? `${plus(e.pts)}  x${e.combo}` : plus(e.pts), e.kind === 'dome');
      if (e.type === 'ankles') { if (e.hard) this.slam('ankles'); this.call(me ? (e.hard ? 'On skates!' : 'Ankle breaker!') : 'Shook you!', me ? plus(e.pts) : '', true); }
      if (e.type === 'pass' && me) { this.used.pass = true; if (g.trio) this.taught3 = (this.taught3 || 0) + 1; } if (e.type === 'switch') this.taughtD = 99;
      if (e.type === 'pass' && e.lob && me) this.lobbed = (this.lobbed || 0) + 1; if (e.type === 'catch' && e.fancy && me) this.call('No-look!', plus(e.pts)); if (e.type === 'sweet' && me) this.call('Perfect timing', '', true); if (e.type === 'fumble') this.call(e.short ? 'Nobody home' : me ? 'Dropped it' : `${name} dropped it`);
      if (e.type === 'steal') this.call(e.tip ? (me ? 'Tipped!' : `${name} tipped it`) : e.pass ? (me ? 'Picked off!' : `${name} picked it off`) : e.eyes ? (me ? 'Sharp eyes!' : `${name} read that move`) : me ? 'Picked it!' : `${name} stole it`, me ? plus(e.pts) : ''); if (e.type === 'block') { this.slam('block'); if (me) this.call('Get that out of here', plus(e.pts)); }
      if (e.type === 'spark' && me && g.time > this.sparked + 0.6) { this.sparked = g.time; const m = this.el.meter; m.classList.remove('spark'); void m.offsetWidth; m.classList.add('spark'); }
      if (e.type === 'clutch') this.call('Clutch time', `${name} shoots better now`, me);
      if (e.type === 'gamebreaker') this.slam('gamebreaker'); if (e.type === 'gbLost') this.call(me ? 'Gamebreaker lost' : `${g.trio ? 'They' : name} lost the Gamebreaker`); if (e.type === 'meterFull' && me) this.call('Gamebreaker ready', '', true);
      if (e.type === 'needClear' && me) this.tip('Take it back past the arc', true); if (e.type === 'clank') this.call(me ? 'Too much sauce' : 'Bricked the dunk');
      if (e.type === 'shot' && me) { const s = { perfect: 'Perfect release', good: 'Good release', early: 'Too early', late: 'Too late', layup: '' }[e.grade]; if (s) this.call(s, e.contested ? 'contested' : '', e.grade === 'perfect'); const m = this.el.shot; if (e.grade !== 'layup') { m.classList.add(e.grade, 'out'); } }
      if (e.type === 'score') { const shot = this.last && this.last.who === e.who ? this.last : {}, kind = e.oop ? (e.level > 1 ? '360 alley-oop' : 'Alley-oop!') : e.putback ? (e.level > 1 ? '360 put-back' : 'Put-back!') : e.kind === 'dunk' ? SIGNATURE[e.sig] || DUNK[e.level || 0] : e.kind === 'layup' ? (shot.euro ? 'Eurostep' : shot.roll ? 'Finger roll' : 'Layup') : shot.fade ? 'Fadeaway' : e.swish ? 'Nothing but chain' : 'Bucket'; const foe = g.trio ? me ? 'they lose' : 'you lose' : `${this.names[1 - g.p[e.who].team]} loses`, how = e.assist !== undefined ? `${g.p[e.assist].stats.name} to ${name}, ` : g.trio ? `${name}, ` : ''; if (e.pts && me) this.call(plus(e.pts)); const both = e.oop && !e.poster && !e.gb && !(e.level > 1); this.call(both ? how.slice(0, -2) : kind, (both ? '' : how) + (e.gb ? `+${e.value}, ${foe} 1` : `+${e.value}`), me); if (e.poster) this.slam('poster'); else if (e.gb) this.slam('broke'); else if (e.oop) this.slam('oop'); }
    }
    update(stage, inputKind) {
      const kind = inputKind === 'pad' && SH.buttons.maker === 'sony' ? 'sony' : inputKind; if (this.lobKind !== kind) { this.lobKind = kind; for (const d of this.el.tags) d.dataset.lob = LOB[kind]; }
      this.mates(stage); if (inputKind === 'touch') this.peek(stage);
      const g = this.game, E = this.el, me = g.p[this.me];
      E.plates.forEach((d, k) => { const p = g.p[+d.dataset.i]; if (this.shown[k] !== p.score) { const s = d.querySelector('.score'); s.textContent = p.score; if (this.shown[k] >= 0) { s.classList.remove('pop'); void s.offsetWidth; s.classList.add('pop'); } this.shown[k] = p.score; } d.classList.toggle('has', g.ball.mode === 'held' && g.p[g.ball.owner].team === p.team); d.querySelector('.mini b').style.transform = `scaleX(${p.gb ? p.gbT / C.gamebreaker.time : p.meter})`; });
      const f = me.gb ? me.gbT / C.gamebreaker.time : me.meter; if (Math.abs(f - this.fill) > 0.004) { this.fill = f; const x = E.bar.getContext('2d'); x.clearRect(0, 0, 960, 160); x.drawImage(this.barBack, 0, 0); x.save(); x.beginPath(); x.rect(0, 0, 40 + 880 * f, 160); x.clip(); x.globalAlpha = f > 0.01 ? 1 : 0; x.drawImage(this.barFill, 0, 7); x.restore(); }
      const full = me.meter >= 1 && !me.gb; E.meter.classList.toggle('full', full || me.gb); document.body.classList.toggle('full', full); E.turbo.firstElementChild.style.transform = `scaleX(${me.turbo})`; E.turbo.classList.toggle('low', !!me.spent); E.fx.classList.toggle('gb', g.p.some(p => p.gb));
      if (g.needClear && g.ball.owner === this.me && g.phase === 'live') this.tip('Take it back past the arc'); else if (full && g.has(me)) this.tip({ arrows: `Press [${g.trio ? 'V' : 'C'}] to break the game`, keys: `Press [${g.trio ? 'Q' : 'L'}] to break the game`, pad: 'Press [Y] to break the game', touch: 'Tap Break to break the game' }[inputKind]); else if (g.trio && stage.mode === 'play' && this.lesson(g)) this.tip(TEACH3[inputKind][this.lesson(g) - 1], false, true); else if (!g.trio && g.time < this.teach && g.phase !== 'scored' && TEACH[inputKind]) this.tip(TEACH[inputKind], false, true); else this.tip('');
      const S = E.shot; if (me.state === 'shoot') { if (!this.aiming) { S.className = 'on'; this.aiming = true; } const [x, y] = stage.head(this.me), t = me.act.let === null ? me.t : me.act.let; S.style.transform = `translate(${clamp(x + 52, 0, SH.screen.w - 30)}px,${clamp(y, 60, SH.screen.h - 60)}px)`; S.lastElementChild.style.transform = `scaleY(${Math.min(1, t / C.shot.latest)})`; } else this.aiming = false;
    }
    // Thumb buttons turn see-through while a player is behind them.
    peek(stage) {
      const g = this.game, key = SH.screen.w + 'x' + SH.screen.h + document.body.className; if (this.padKey !== key) { this.padKey = key; this.pads = [...document.querySelectorAll('.pad')].map(e => { const r = e.getBoundingClientRect(), [x, y] = SH.screen.at(r.left + r.width / 2, r.top + r.height / 2); return [e, x, y, r.width / 2 * SH.screen.zoom]; }); }
      const at = []; if (stage.mode === 'play') for (const p of g.p) for (const y of [0.4, 1.5]) { const [x, z] = stage.spot(p.x, p.y + y, p.z); at.push([x, z]); } for (const [e, x, y, r] of this.pads) { const see = r > 0 && at.some(a => Math.hypot(a[0] - x, a[1] - y) < r + 8); if (e.see !== see) { e.see = see; e.classList.toggle('see', see); } }
    }
    // Which reminder to show with teammates: 1 on offence, 2 on defence, until each has been used a few times.
    lesson(g) { const b = g.ball, o = b.mode === 'held' ? g.p[b.owner] : null; if (g.phase === 'scored' || !o) return 0; if (o.team === this.team) return (this.taught3 || 0) < 3 ? 1 : 0; if (this.taughtD > 20) return 0; this.taughtD += 1 / 60; return 2; }
    // Names over teammates while you have the ball. Off the edge of the picture they become a pointer.
    mates(stage) {
      const g = this.game, me = g.p[this.me], on = g.trio && g.phase !== 'over' && g.phase !== 'scored' && stage.mode === 'play' && (g.has(me) || g.ball.mode === 'pass' && g.p[g.ball.to] === me); if (!g.trio) return;
      const M = g.mates(me); this.el.tags.forEach((d, i) => {
        const q = M[i]; d.hidden = !on; if (!on) return; const [x, y, ok] = stage.head(q.i), W = SH.screen.w, H = SH.screen.h, m = 46, X = ok ? x : W - x, cx = clamp(X, m, W - m), cy = clamp(ok ? y - 26 : H - 80, 90, H - 90), out = !ok || X < m || X > W - m || y - 26 > H - 90; if (d.dataset.n !== q.id) { d.dataset.n = q.id; d.firstChild.textContent = q.stats.name; }
        d.style.transform = `translate(${cx.toFixed(1)}px,${cy.toFixed(1)}px) translate(-50%,-100%)`; const to = me.aim === q.i && g.has(me), lob = to && (this.lobT = g.lobOdds(me, q) > 0.6 ? 0.25 : Math.max(0, this.lobT - 1 / 60)) > 0; d.classList.toggle('to', to); d.classList.toggle('lob', lob); d.classList.toggle('out', out); if (out) d.lastChild.style.transform = `rotate(${(ok && y - 26 > H - 90 && X > m && X < W - m) || !ok ? 90 : X < m ? 180 : 0}deg)`;
      });
    }
    // Painted over your crew when somebody joins, and when the run is won.
    title(c, text) { word(text.toUpperCase(), HOT, c, 170); c.setAttribute('aria-label', text); }
    // The street run as a line on the ground: solid gold as far as you have come, dots for what is left.
    path(c, stops, now) {
      const x = c.getContext('2d'); c.width = c.offsetWidth * 2; c.height = c.offsetHeight * 2; x.scale(2, 2); x.lineCap = x.lineJoin = 'round'; const at = stops.map(s => [s.offsetLeft + s.offsetWidth / 2 - c.offsetLeft, s.offsetTop + s.offsetHeight / 2 - c.offsetTop]); at.unshift([5, at[0][1] + 8]);
      const draw = (a, color, w, dash = []) => { x.setLineDash(dash); x.strokeStyle = color; x.lineWidth = w; x.beginPath(); for (const p of a) x.lineTo(...p); x.stroke(); }; draw(at, '#12101699', 13); draw(at, '#f6efe0aa', 5, [2, 12]); const done = at.slice(0, now + 2); draw(done, '#121016', 14); draw(done, '#ffcd28', 7.5);
    }
    result(game, human) {
      const w = game.p[game.winner].team === this.team, sum = t => { const P = game.p.filter(p => p.team === t), o = { stats: { name: this.names[t] }, score: P[0].score, style: 0, tally: {} }; for (const p of P) { o.style += p.style; for (const k in p.tally) o.tally[k] = (o.tally[k] || 0) + p.tally[k]; } o.top = P.reduce((m, p) => p.tally.points > m.tally.points ? p : m); return o; }, a = sum(this.team), b = sum(1 - this.team), c = $('#overTitle'); word(w ? 'YOU WIN' : 'YOU LOSE', w ? HOT : COOL, c, 190); c.setAttribute('aria-label', w ? 'You win' : 'You lose'); $('#over .final').textContent = `${a.stats.name} ${a.score}, ${b.stats.name} ${b.score}`;
      const h = $('#over thead').rows[0].cells; h[1].textContent = a.stats.name; h[2].textContent = b.stats.name; const rows = [['Style', p => p.style.toLocaleString('en-US')], ['Shots made', p => `${p.tally.makes} of ${p.tally.shots}`], ['Dunks', p => p.tally.dunks], ['Ankles broken', p => p.tally.ankles], ['Steals', p => p.tally.steals], ['Blocks', p => p.tally.blocks], ['Rebounds', p => p.tally.rebounds], ...(game.trio ? [['Assists', p => p.tally.assists], ['Alley-oops', p => p.tally.oops], ['Top scorer', p => `${p.top.stats.name}, ${p.top.tally.points}`]] : [])];
      $('#over tbody').replaceChildren(...rows.map(([n, f]) => { const r = document.createElement('tr'); for (const t of [n, f(a), f(b)]) { const d = document.createElement('td'); d.textContent = t; r.append(d); } return r; }));
    }
  }
  SH.Hud = Hud;
})();
