// Scoreboard, callouts and other painted signs on top of the court.
(function () {
  const SH = window.SH, C = SH.config, { clamp } = SH.math, $ = s => document.querySelector(s), P = () => SH.paint;
  const COLOR = SH.COLOR = { tempo: '#c3202b', brick: '#1d4b8f' };
  const TRICK = { cross: 'Crossover', behind: 'Behind the back', legs: 'Between the legs', spin: 'Spin move', stepback: 'Step back', dome: 'Off the dome' };
  const DUNK = ['Dunk', 'Windmill', '360', '360 for the block'], HOT = { cloud: '#121016', cloud2: '#121016', deep: '#7a1020', halo: '#ffffff', ink: '#121016', fill: ['#fff3b0', '#ffb021', '#e2283a'] }, COOL = { cloud: '#121016', cloud2: '#121016', deep: '#10264d', halo: '#ffffff', ink: '#121016', fill: ['#ffffff', '#7fd4e8', '#2a62c4'] };

  const TEACH = { arrows: '[X] shoot   [Z] trick   [Shift] turbo', keys: '[J] shoot   [K] trick   [Shift] turbo' }; // shown until both have been tried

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

  class Hud {
    constructor() {
      this.el = { hud: $('#hud'), calls: $('.calls'), big: $('.big'), tip: $('.tip'), meter: $('.meter'), bar: $('.meter canvas'), turbo: $('.turbo'), shot: $('#shot'), fx: $('#fx'), wipe: $('#wipe'), plates: [$('#plate0'), $('#plate1')] };
      this.words = {}; for (const [k, t, p] of [['ankles', 'ANKLE BREAKER', HOT], ['poster', 'POSTERIZED', HOT], ['block', 'REJECTED', COOL], ['gamebreaker', 'GAMEBREAKER', HOT], ['broke', 'GAME BROKEN', HOT]]) this.words[k] = word(t, p);
      for (const c of document.querySelectorAll('.go canvas')) spray(c, 266, 112, '#c3202b', { drips: 3, thick: 0.72 }); spray($('.card.tempo canvas'), 240, 118, COLOR.tempo, { drips: 2, thick: 0.86 }); spray($('.card.brick canvas'), 240, 118, COLOR.brick, { drips: 2, thick: 0.86 });
      word('STREET\nHOOPS', [Object.assign({}, HOT, { deep: '#1b2f6b' }), COOL], $('#logo'), 200); this.wipes = {}; for (const k in COLOR) this.wipes[k] = this.wipeArt(COLOR[k]);
      const z = $('#shot i'), S = C.shot, span = S.latest, at = v => (v / span) * 100; z.style.bottom = at(S.ideal - S.perfect - 0.012) + '%'; z.style.height = at(S.perfect * 2 + 0.024) + '%';
      const f = document.createElement('canvas'); spray(f, 480, 80, '#121016', { drips: 0, thick: 0.72 }); const a = document.createElement('canvas'); spray(a, 480, 80, '#ffb021', { drips: 3, thick: 0.52 }); this.barBack = f; this.barFill = a; this.el.bar.width = 960; this.el.bar.height = 160;
    }
    wipeArt(color) { const c = P().canvas(1520, 900), x = c.getContext('2d'), { rand } = P(); x.strokeStyle = x.fillStyle = color; x.lineCap = 'round'; for (let i = 0; i < 46; i++) { const y = i / 45 * 900; x.globalAlpha = 0.95; x.lineWidth = rand(34, 60); x.beginPath(); x.moveTo(rand(40, 260), y); x.bezierCurveTo(500, y + rand(-20, 20), 1000, y + rand(-20, 20), rand(1240, 1480), y + rand(-10, 10)); x.stroke(); } for (let i = 0; i < 900; i++) { x.globalAlpha = Math.random() * 0.8; x.beginPath(); const e = Math.random() < 0.5; x.arc(e ? rand(0, 260) : rand(1260, 1520), rand(0, 900), rand(1, 7), 0, 7); x.fill(); } return c; }

    begin(game, human) {
      this.game = game; this.me = human; this.shown = [-1, -1]; this.el.calls.textContent = ''; this.el.big.textContent = ''; this.fill = -1; this.el.shot.className = ''; this.teach = this.taught ? 0 : 12; this.used = {};
      this.el.plates.forEach((d, k) => { const p = game.p[k ? 1 - human : human]; d.dataset.i = p.i; d.querySelector('.name').textContent = p.stats.name; spray(d.querySelector('canvas'), 340, 140, COLOR[p.id], { thick: 0.56 }); });
    }
    call(text, small, hot) { const d = document.createElement('div'); d.textContent = text; if (hot) d.className = 'hot'; if (small) { const s = document.createElement('small'); s.textContent = small; d.append(s); } this.el.calls.prepend(d); while (this.el.calls.children.length > 3) this.el.calls.lastChild.remove(); d.addEventListener('animationend', () => d.remove()); }
    slam(key) { const src = this.words[key], c = document.createElement('canvas'); c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); this.el.big.replaceChildren(c); c.addEventListener('animationend', () => c.remove()); }
    tip(text, nag, teach) { const t = this.el.tip; if (text) t.classList.toggle('teach', !!teach); if (text && text !== this.said) { this.said = text; t.replaceChildren(...text.split(/(\[\w+\])/).map(s => { if (!/^\[\w+\]$/.test(s)) return s; const k = document.createElement('kbd'); k.textContent = s.slice(1, -1); return k; })); } t.classList.toggle('on', !!text); if (nag) { t.classList.remove('nag'); void t.offsetWidth; t.classList.add('nag'); } }
    wipe(id) { const w = this.el.wipe, a = this.wipes[id]; w.width = a.width; w.height = a.height; w.getContext('2d').drawImage(a, 0, 0); w.classList.remove('go'); void w.offsetWidth; w.classList.add('go'); }

    on(e) {
      const g = this.game, me = e.who === this.me, name = e.who >= 0 ? g.p[e.who].stats.name : '', plus = n => `+${n.toLocaleString('en-US')} style`;
      if (me && (e.type === 'trick' || e.type === 'gather' || e.type === 'dunkStart')) { this.used[e.type === 'trick' ? 'trick' : 'shot'] = true; if (this.used.trick && this.used.shot) { this.taught = true; this.teach = 0; } }
      if (e.type === 'trick' && me) this.call(TRICK[e.kind], e.combo > 1 ? `${plus(e.pts)}  x${e.combo}` : plus(e.pts), e.kind === 'dome');
      if (e.type === 'ankles') { if (e.hard) this.slam('ankles'); this.call(me ? (e.hard ? 'On skates!' : 'Ankle breaker!') : 'Shook you!', me ? plus(e.pts) : '', true); }
      if (e.type === 'steal') this.call(me ? 'Picked it!' : `${name} stole it`, me ? plus(e.pts) : ''); if (e.type === 'block') { this.slam('block'); if (me) this.call('Get that out of here', plus(e.pts)); }
      if (e.type === 'gamebreaker') this.slam('gamebreaker'); if (e.type === 'gbLost') this.call(me ? 'Gamebreaker lost' : `${name} lost the Gamebreaker`); if (e.type === 'meterFull' && me) this.call('Gamebreaker ready', '', true);
      if (e.type === 'needClear' && me) this.tip('Take it back past the arc', true); if (e.type === 'clank') this.call(me ? 'Too much sauce' : 'Bricked the dunk');
      if (e.type === 'shot' && me) { const s = { perfect: 'Perfect release', good: 'Good release', early: 'Too early', late: 'Too late', layup: '' }[e.grade]; if (s) this.call(s, e.contested ? 'contested' : '', e.grade === 'perfect'); const m = this.el.shot; if (e.grade !== 'layup') { m.classList.add(e.grade, 'out'); } }
      if (e.type === 'score') { const kind = e.kind === 'dunk' ? DUNK[e.level || 0] : e.kind === 'layup' ? 'Layup' : e.swish ? 'Nothing but chain' : 'Bucket'; const foe = g.p[1 - e.who].stats.name; if (e.pts && me) this.call(plus(e.pts)); this.call(kind, e.gb ? `+${e.value}, ${foe} loses 1` : `+${e.value}`, me); if (e.poster) this.slam('poster'); else if (e.gb) this.slam('broke'); }
    }
    update(stage, inputKind) {
      const g = this.game, E = this.el, me = g.p[this.me];
      E.plates.forEach((d, k) => { const p = g.p[+d.dataset.i]; if (this.shown[k] !== p.score) { const s = d.querySelector('.score'); s.textContent = p.score; if (this.shown[k] >= 0) { s.classList.remove('pop'); void s.offsetWidth; s.classList.add('pop'); } this.shown[k] = p.score; } d.classList.toggle('has', g.ball.mode === 'held' && g.ball.owner === p.i); d.querySelector('.mini b').style.transform = `scaleX(${p.gb ? p.gbT / C.gamebreaker.time : p.meter})`; });
      const f = me.gb ? me.gbT / C.gamebreaker.time : me.meter; if (Math.abs(f - this.fill) > 0.004) { this.fill = f; const x = E.bar.getContext('2d'); x.clearRect(0, 0, 960, 160); x.drawImage(this.barBack, 0, 0); x.save(); x.beginPath(); x.rect(0, 0, 40 + 880 * f, 160); x.clip(); x.globalAlpha = f > 0.01 ? 1 : 0; x.drawImage(this.barFill, 0, 7); x.restore(); }
      const full = me.meter >= 1 && !me.gb; E.meter.classList.toggle('full', full || me.gb); document.body.classList.toggle('full', full); E.turbo.firstElementChild.style.transform = `scaleX(${me.turbo})`; E.turbo.classList.toggle('low', !!me.spent); E.fx.classList.toggle('gb', g.p.some(p => p.gb));
      if (g.needClear && g.ball.owner === this.me && g.phase === 'live') this.tip('Take it back past the arc'); else if (full && g.has(me)) this.tip({ arrows: 'Press [C] to break the game', keys: 'Press [L] to break the game', pad: 'Press [Y] to break the game', touch: 'Tap Break to break the game' }[inputKind]); else if (g.time < this.teach && g.phase !== 'scored' && TEACH[inputKind]) this.tip(TEACH[inputKind], false, true); else this.tip('');
      const S = E.shot; if (me.state === 'shoot') { if (!this.aiming) { S.className = 'on'; this.aiming = true; } const [x, y] = stage.head(this.me), t = me.act.let === null ? me.t : me.act.let; S.style.transform = `translate(${clamp(x + 52, 0, innerWidth - 30)}px,${clamp(y, 60, innerHeight - 60)}px)`; S.lastElementChild.style.transform = `scaleY(${Math.min(1, t / C.shot.latest)})`; } else this.aiming = false;
    }
    result(game, human) {
      const w = game.winner === human, a = game.p[human], b = game.p[1 - human], c = $('#overTitle'); word(w ? 'YOU WIN' : 'YOU LOSE', w ? HOT : COOL, c, 190); c.setAttribute('aria-label', w ? 'You win' : 'You lose'); $('#over .final').textContent = `${a.stats.name} ${a.score}, ${b.stats.name} ${b.score}`;
      const h = $('#over thead').rows[0].cells; h[1].textContent = a.stats.name; h[2].textContent = b.stats.name; const rows = [['Style', p => p.style.toLocaleString('en-US')], ['Shots made', p => `${p.tally.makes} of ${p.tally.shots}`], ['Dunks', p => p.tally.dunks], ['Ankles broken', p => p.tally.ankles], ['Steals', p => p.tally.steals], ['Blocks', p => p.tally.blocks], ['Rebounds', p => p.tally.rebounds]];
      $('#over tbody').replaceChildren(...rows.map(([n, f]) => { const r = document.createElement('tr'); for (const t of [n, f(a), f(b)]) { const d = document.createElement('td'); d.textContent = t; r.append(d); } return r; }));
    }
  }
  SH.Hud = Hud;
})();
