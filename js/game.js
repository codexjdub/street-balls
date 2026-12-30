// The rules of the game. No drawing, sound or browser code in here, so it can
// be tested in Node and run thousands of times faster than real time.
//
// World: the rim is above x=0, z=0. +z points away from the hoop, towards the
// camera. A player's `face` is a yaw angle: they look along (sin face, cos face).
//
// Two players make a one-on-one game, six a three-on-three: the first half of the
// list against the second. A side shares its score, its meter and its Gamebreaker.
(function (root) {
  const SH = root.SH = root.SH || {};
  const C = SH.config || (typeof require !== 'undefined' ? require('./config.js') : null);
  const { sin, cos, sqrt, hypot, abs, min, max, PI, atan2, floor } = Math;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  const wrap = a => { a = (a + PI) % (2 * PI); return a < 0 ? a + PI : a - PI; };
  const table = (t, v) => {
    if (v <= t[0][0]) return t[0][1];
    for (let i = 1; i < t.length; i++) if (v <= t[i][0]) return lerp(t[i - 1][1], t[i][1], (v - t[i - 1][0]) / (t[i][0] - t[i - 1][0]));
    return t[t.length - 1][1];
  };

  const STATS = {
    tempo: { name: 'Tempo', dunks: 'reverse', speed: 1.05, handles: 1.2, shot: 1.0, dunk: 1.08, block: 0.95, steal: 1.05, strength: 0.88 },
    breeze: { name: 'Breeze', dunks: 'glass', speed: 1.03, handles: 1.04, shot: 1.0, dunk: 1.02, block: 0.95, steal: 1.04, strength: 0.88, clutch: 1.25 }, // clutch: how much better she shoots once somebody is close to winning
    sky: { name: 'Sky', dunks: 'legs', speed: 1.02, handles: 0.98, shot: 0.95, dunk: 1.2, block: 1.02, steal: 0.98, strength: 0.96, size: 1.03 },
    moose: { name: 'Moose', dunks: 'hammer', speed: 0.92, handles: 0.82, shot: 0.88, dunk: 1.05, block: 1.2, steal: 0.88, strength: 1.25, board: 1.35, size: 1.06 },
    dime: { name: 'Dime', dunks: 'cradle', speed: 1.07, handles: 1.12, shot: 1.0, dunk: 0.9, block: 0.86, steal: 1.2, strength: 0.84, pass: 1.25, size: 0.95 },
    wonder: { name: 'Wonder', dunks: 'statue', speed: 1.0, handles: 1.1, shot: 1.0, dunk: 1.0, block: 0.92, steal: 1.08, strength: 0.86, size: 0.974, spark: 1.5, solo: 1.15 }, // spark: her tricks, steals and dunks fill the Gamebreaker that much faster. solo: the same one on one, where every one of them is hers
    ghost: { name: 'Ghost', dunks: 'split', speed: 1.13, handles: 1.02, shot: 1.0, dunk: 1.08, block: 0.92, steal: 1.08, strength: 0.86 },
    echo: { name: 'Echo', dunks: 'elbow', speed: 1.06, handles: 1.06, shot: 0.98, dunk: 1.0, block: 0.92, steal: 1.0, strength: 0.86, eyes: 1.8, look: 1.25 }, // eyes: how much more often her steals work right after the other player's trick. look: the same when she is on her own
    rain: { name: 'Rain', dunks: 'mill', speed: 1.0, handles: 1.0, shot: 1.2, dunk: 0.95, block: 0.96, steal: 1.0, strength: 0.96 },
  };

  // Chance that a jump shot goes in.
  function shotChance({ dist, timing, contest = 0, air = false, speed = 0, gb = false, stat = 1 }) {
    const S = C.shot, e = abs(timing);
    let c = table(S.base, dist) * stat;
    if (e <= S.perfect) c += S.perfectBonus;
    else if (e <= S.good) c += S.goodBonus;
    else c -= S.badTiming * clamp((e - S.good) / 0.16, 0.25, 1);
    c -= contest * (air ? S.contestAir : S.contest);
    if (speed > 3) c -= S.moving;
    if (gb) c += S.gamebreaker;
    return clamp(c, 0.02, 0.97);
  }

  const near0 = (b, x, z) => hypot(b.x - x, b.z - z) < 0.16 && b.t > 0.12;

  class Player {
    constructor(i, id, side) {
      this.i = i; this.id = id; this.stats = STATS[id]; this.side = side; this.team = side.i; this.mark = -1;
      this.style = 0; this.turbo = 1;
      this.combo = 0; this.comboT = 0; this.recent = [];
      this.tally = { shots: 0, makes: 0, dunks: 0, blocks: 0, steals: 0, ankles: 0, rebounds: 0, assists: 0, points: 0, best: 0, oops: 0, putbacks: 0 };
      this.tricked = -9; this.prev = {}; this.buffer = {}; this.place(0, 0, 0);
    }
    place(x, z, face) {
      Object.assign(this, { x, z, y: 0, vx: 0, vz: 0, vy: 0, face, spin: 0, state: 'move', t: 0, hand: 1, phase: 0, whiff: 0, cool: 0, sprint: false, act: null });
    }
    set(state, act) { this.state = state; this.t = 0; this.act = act || {}; }
    get score() { return this.side.score; } set score(v) { this.side.score = v; }
    get meter() { return this.side.meter; } set meter(v) { this.side.meter = v; }
    get gb() { return this.side.gb; } set gb(v) { this.side.gb = v; }
    get gbT() { return this.side.gbT; } set gbT(v) { this.side.gbT = v; }
    get free() { return this.state === 'move'; }
    get speed() { return hypot(this.vx, this.vz); }
    get down() { return this.state === 'stumble' || this.state === 'fall' || this.state === 'frozen'; }
  }

  class Game {
    constructor({ players = ['tempo', 'breeze'], target = 11, seed = 1, first = 0 } = {}) {
      this.target = target; this.seed = seed >>> 0 || 1; this.time = 0; this.events = [];
      const n = this.size = players.length / 2; this.trio = n > 1;
      this.side = [0, 1].map(i => ({ i, score: 0, meter: 0, gb: false, gbT: 0 }));
      this.p = players.map((id, i) => new Player(i, id, this.side[i < n ? 0 : 1])); this.ctrl = [0, n]; this.assist = null; this.board = -1; this.styled = [-9, -9]; // ctrl: who each side is steering
      this.ball = { x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, mode: 'held', owner: first, last: first, shot: null, loose: 0, spin: 0 };
      this.needClear = false; this.winner = -1; this.next = first;
      this.check(first * n);
    }
    rnd() { let t = this.seed += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
    emit(type, who, o) { this.events.push(Object.assign({ type, who }, o)); }
    drain() { const e = this.events; this.events = []; return e; }

    // The opponent who matters most to a player: whoever is on the ball if they are the one guarding it, else their own man.
    other(p) {
      if (!this.trio) return this.p[1 - p.i];
      const b = this.ball, o = b.mode === 'held' ? this.p[b.owner] : null;
      if (o && o.team !== p.team && p.mark >= 0) return p.mark === o.i || hypot(o.x - p.x, o.z - p.z) < 2.2 ? o : this.p[p.mark];
      return this.nearest(p);
    }
    foes(team) { return this.trio ? this.p.filter(q => q.team !== team) : [this.p[1 - team]]; }
    mates(p) { return this.p.filter(q => q.team === p.team && q !== p); }
    nearest(p) { let best = null, bd = 1e9; for (const q of this.p) if (q.team !== p.team) { const d = hypot(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; best = q; } } return best; }
    lead(team) { return this.p[team * this.size]; }
    // Three on three: everyone takes the man that leaves the least ground to cover.
    match(team) {
      if (!this.trio) return; const n = this.size, D = this.p.slice(team * n, team * n + n), O = this.p.slice((1 - team) * n, (1 - team) * n + n); let best = null, bd = 1e9;
      for (const o of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) { const d = D.reduce((s, q, k) => s + hypot(q.x - O[o[k]].x, q.z - O[o[k]].z) ** 1.5, 0); if (d < bd) { bd = d; best = o; } }
      D.forEach((q, k) => { q.mark = O[best[k]].i; });
    }
    has(p) { return this.ball.mode === 'held' && this.ball.owner === p.i; }
    distHoop(p) { return hypot(p.x, p.z); }
    get late() { return max(this.side[0].score, this.side[1].score) >= this.target - C.clutch; } // the game is nearly over
    touch(p) { return p.stats.shot * (this.late && p.stats.clutch || 1); }

    // Loser's ball: whoever was just scored on starts at the top.
    check(i) {
      const h = this.p[i]; this.assist = null; for (const s of this.side) { s.gb = false; s.gbT = 0; }
      if (this.trio) this.line(h); else { h.place(0, C.court.checkZ, PI); this.other(h).place(0.15, C.court.checkZ - 2.1, 0); }
      for (const q of this.p) { q.turbo = max(q.turbo, 0.7); q.combo = 0; }
      Object.assign(this.ball, { mode: 'held', owner: i, last: i, shot: null, loose: 0, vx: 0, vy: 0, vz: 0 });
      this.needClear = false; this.phase = 'check'; this.phaseT = 0; this.placeBall(h);
    }

    line(h) {
      const S = C.spots, own = this.p.slice(h.team * this.size, h.team * this.size + this.size), foes = this.foes(h.team), off = own.filter(q => q !== h), flip = this.rnd() < 0.5 ? -1 : 1;
      h.place(...S.ball, PI); off.forEach((q, k) => q.place(S.off[k][0] * flip, S.off[k][1], 0));
      [h, ...off].forEach((q, k) => { const d = foes[own.indexOf(q)], r = hypot(q.x, q.z), g = k ? S.gap * 0.7 : S.gap; q.mark = d.i; q.face = k ? atan2(h.x - q.x, h.z - q.z) : PI; d.place(q.x - q.x / r * g, q.z - q.z / r * g, 0); d.mark = q.i; d.face = atan2(q.x - d.x, q.z - d.z); if (!k) this.ctrl[d.team] = d.i; });
      this.ctrl[h.team] = h.i;
    }

    update(dt, inputs) {
      this.time += dt; this.phaseT += dt;
      if (this.phase === 'check' && this.phaseT > C.phase.check) { this.phase = 'live'; this.emit('live', this.ball.owner); }
      if (this.phase === 'scored') {
        if (this.winner >= 0) { if (this.phaseT > 1.7) { this.phase = 'over'; this.emit('over', this.winner); } }
        else if (this.phaseT > this.rest) { this.emit('swap', this.next); this.check(this.next); }
      }
      const none = {};
      for (const p of this.p) this.stepPlayer(p, (this.phase === 'live' && inputs[p.i]) || none, dt);
      if (this.phase !== 'check') this.collide();
      if (this.ball.mode === 'pass') this.stepPass(dt);
      else if (this.ball.mode === 'held') { const o = this.p[this.ball.owner]; this.placeBall(o); this.checkSwat(o); }
      else { this.stepBall(dt / 2); if (this.ball.mode !== 'held') this.stepBall(dt / 2); if (this.ball.mode !== 'held') this.pickup(dt); }
    }

    // ---------------------------------------------------------------- players
    stepPlayer(p, inp, dt) {
      // A press made a moment too early is remembered until the player is free.
      const due = this.ball.mode === 'pass' && this.ball.to === p.i; // a pass is on its way to them: keep the press for the catch
      for (const k of ['shoot', 'trick', 'gb', 'pass']) if (inp[k] && !p.prev[k]) { p.buffer[k] = C.buffer; if (k === 'trick') p.flick = inp.flick || null; } else if (!due) p.buffer[k] = max(0, (p.buffer[k] || 0) - dt);
      const press = k => { if (!(p.buffer[k] > 0) || (k === 'shoot' && !inp.shoot)) return false; p.buffer[k] = 0; return true; };
      const has = this.has(p), foe = this.other(p), M = C.move;
      p.t += dt; p.cool = max(0, p.cool - dt); p.whiff = max(0, p.whiff - dt);
      if (p.comboT > 0 && (p.comboT -= dt) <= 0) p.combo = 0;
      if (p.gb && p === this.lead(p.team) && (p.gbT -= dt) <= 0) this.dropGamebreaker(p);

      const mag = min(1, hypot(inp.x || 0, inp.z || 0)), ang = atan2(inp.x || 0, inp.z || 0);
      const wantTurbo = !!inp.turbo && mag > 0.2 && p.turbo > 0.02 && !p.spent;
      p.sprint = p.free && wantTurbo;
      p.turbo = clamp(p.turbo + dt * (p.sprint ? -C.turbo.drain : mag > 0.1 ? C.turbo.regen : C.turbo.idleRegen), 0, 1);
      if (p.turbo <= 0.02) p.spent = true; else if (p.turbo > 0.2 || !inp.turbo) p.spent = false;

      if (p.free) {
        const top = (p.sprint ? M.turbo : M.run) * p.stats.speed * (has ? M.withBall : 1) * mag;
        this.steer(p, sin(ang) * top, cos(ang) * top, M.accel * dt);
        const look = this.trio ? this.watch(p, has) : this.phase === 'scored' || this.phase === 'over' ? atan2(-p.x * 0.12, 1) : has || this.ball.mode !== 'held'
          ? (p.speed > 1 ? atan2(p.vx, p.vz) : has ? atan2(-p.x, -p.z) : atan2(this.ball.x - p.x, this.ball.z - p.z))
          : atan2(foe.x - p.x, foe.z - p.z);
        this.turn(p, look, (this.phase === 'scored' ? 5 : M.turn) * dt);
        if (has) {
          const rate = 1.75 + p.speed * 0.16, was = p.phase;
          p.phase = (p.phase + rate * dt) % 1;
          if (this.phase === 'live' && was < 0.5 && p.phase >= 0.5) this.emit('dribble', p.i, { x: this.ball.x, z: this.ball.z });
          if (this.needClear && hypot(p.x, p.z) > C.court.arc + 0.15) { this.needClear = false; this.emit('cleared', p.i); }
          if (this.trio) p.aim = this.passTarget(p, inp, mag);
          if (press('gb')) this.startGamebreaker(p);
          if (press('shoot')) this.startShot(p, wantTurbo, inp);
          else if (this.trio && press('pass')) this.startPass(p, wantTurbo);
          else if (press('trick')) this.startTrick(p, p.flick || inp, p.flick ? 1 : mag); // a flicked stick says which way by itself
        } else if (due) { /* hands up for the catch */ } else {
          if (this.trio && p.buffer.shoot > 0 && inp.shoot && this.tipIn(p)) { /* gone up for the put-back */ }
          else if (inp.shoot && this.waiting(p)) p.buffer.shoot = C.buffer; // near the rim with your side's shot in the air: hold it and go up as it comes off
          else if (press('shoot')) this.jump(p);
          else if (press('trick') && (this.ball.mode === 'pass' ? this.ball.from.team !== p.team : this.ball.mode === 'held' && this.p[this.ball.owner].team !== p.team)) { p.set('steal'); this.emit('reach', p.i); }
        }
      } else this[`do_${p.state}`](p, inp, dt);

      if (p.y > 0 || p.vy > 0) if (p.state !== 'dunk' && p.state !== 'layup' && p.state !== 'hang') { p.vy -= C.gravity * dt; p.y += p.vy * dt; if (p.y <= 0) { p.y = 0; p.vy = 0; this.emit('land', p.i); } }
      p.x += p.vx * dt; p.z += p.vz * dt;
      const dx = p.x, dz = p.z + 1.9, q = hypot(dx, dz); // hoop pole
      if (q < 0.45 && p.y < 1) { p.x = dx / (q || 1) * 0.45; p.z = -1.9 + dz / (q || 1) * 0.45; }
      this.fence(p);
      p.prev = { shoot: !!inp.shoot, trick: !!inp.trick, gb: !!inp.gb, pass: !!inp.pass };
    }
    fence(p) { p.x = clamp(p.x, -C.court.x, C.court.x); p.z = clamp(p.z, C.court.zMin, C.court.zMax); }
    steer(p, vx, vz, step) {
      const dx = vx - p.vx, dz = vz - p.vz, d = hypot(dx, dz);
      if (d <= step) { p.vx = vx; p.vz = vz; } else { p.vx += dx / d * step; p.vz += dz / d * step; }
    }
    turn(p, to, step) { p.face = wrap(p.face + clamp(wrap(to - p.face), -step, step)); }

    collide() { const P = this.p; for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) this.bump(P[i], P[j]); }
    bump(a, b) {
      if (a.down || b.down || a.y > 0.35 || b.y > 0.35) return;
      const dx = b.x - a.x, dz = b.z - a.z, d = hypot(dx, dz) || 0.001, deep = C.move.bodyR * 2 - d, gap = Math.min(deep, 0.06); // ease apart, never jump
      if (deep <= 0) return;
      // The man with the ball gives more ground than a set defender.
      const wa = (this.has(a) ? 1.5 : 1) / a.stats.strength, wb = (this.has(b) ? 1.5 : 1) / b.stats.strength, s = wa + wb, nx = dx / d, nz = dz / d;
      a.x -= nx * gap * wa / s; a.z -= nz * gap * wa / s; b.x += nx * gap * wb / s; b.z += nz * gap * wb / s;
      const into = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
      if (into > 0) { a.vx -= nx * into * wa / s; a.vz -= nz * into * wa / s; b.vx += nx * into * wb / s; b.vz += nz * into * wb / s; if (into > 4) this.emit('bump', a.i); }
      this.fence(a); this.fence(b);
    }

    // ---------------------------------------------------------------- passing
    // Which way to look with six on the floor: the ball first, your man on defence, where you are going at a run.
    watch(p, has) {
      const b = this.ball, held = b.mode === 'held' ? this.p[b.owner] : null, to = (x, z) => atan2(x - p.x, z - p.z);
      if (this.phase === 'scored' || this.phase === 'over') return atan2(-p.x * 0.12, 1);
      if (has) return p.speed > 1 ? atan2(p.vx, p.vz) : atan2(-p.x, -p.z);
      if (b.mode === 'pass' && b.to === p.i) return to(b.x, b.z);
      const off = held ? held.team === p.team : b.mode === 'pass' && b.from.team === p.team, foe = held && !off ? this.other(p) : null;
      if (foe === held && foe) return to(foe.x, foe.z);
      if (p.speed > (off ? 1.6 : 4.2) || p.sprint) return atan2(p.vx, p.vz);
      return foe ? to(foe.x * 0.55 + b.x * 0.45, foe.z * 0.55 + b.z * 0.45) : to(b.x, b.z);
    }
    // How open a teammate is: metres to the closest defender, and to the closest one along the pass.
    open(q) { let d = 9; for (const f of this.p) if (f.team !== q.team && !f.down) d = min(d, hypot(f.x - q.x, f.z - q.z)); return d; }
    lane(p, q) {
      const dx = q.x - p.x, dz = q.z - p.z, l = dx * dx + dz * dz || 1; let d = 9;
      for (const f of this.p) if (f.team !== p.team && !f.down) { const k = clamp(((f.x - p.x) * dx + (f.z - p.z) * dz) / l, 0, 1); if (k > 0.08) d = min(d, hypot(f.x - p.x - dx * k, f.z - p.z - dz * k)); }
      return d;
    }
    // The teammate you are pushing towards. Pushing nothing: whoever is most open.
    passTarget(p, inp, mag) {
      let best = -1, top = -1e9;
      for (const q of this.mates(p)) {
        const dx = q.x - p.x, dz = q.z - p.z, d = hypot(dx, dz) || 1; let s = min(this.open(q), 3) * 0.1 + min(this.lane(p, q), 1.2) * 0.2 - d * 0.02 + (q.down ? -2 : 0) + (p.aim === q.i ? 0.12 : 0);
        if (mag > 0.3) s += (dx * inp.x + dz * inp.z) / d / mag * 1.6;
        if (s > top) { top = s; best = q.i; }
      }
      return best;
    }
    startPass(p, turbo) {
      const q = this.p[p.aim], F = C.fancy; if (!q) return; const fancy = !!turbo && p.turbo > F.cost, dx = q.x - p.x, dz = q.z - p.z; if (fancy) p.turbo -= F.cost;
      p.set('pass', { to: q.i, fancy, side: dx * cos(p.face) - dz * sin(p.face) > 0 ? 1 : -1, wind: fancy ? F.windup : C.pass.windup }); this.emit('passStart', p.i, { to: q.i, fancy });
    }
    do_pass(p, inp, dt) {
      const a = p.act, q = this.p[a.to]; this.slide(p, 12 * dt); if (!inp.pass) a.tap = true; // let go: an ordinary pass. Still holding: up it goes
      if (!a.gone) {
        if (!a.fancy) this.turn(p, atan2(q.x - p.x, q.z - p.z), 13 * dt); const up = !a.tap && p.t >= C.pass.hold; a.up = !a.tap && this.canLob(p, q);
        if (up && a.up) { a.gone = p.t; a.lob = true; this.throwLob(p, q); } else if (p.t >= a.wind && (a.tap || !a.up)) { a.gone = p.t; this.throwTo(p, q); }
      }
      if (a.gone && p.t > a.gone + 0.19) p.set('move');
    }
    throwTo(p, q) {
      const b = this.ball, P = C.pass, d = hypot(q.x - b.x, q.z - b.z), fancy = p.act && p.act.fancy, T = max(P.min, d / (P.speed * (p.stats.pass || 1) * (fancy ? C.fancy.speed : 1)));
      Object.assign(b, { mode: 'pass', owner: -1, last: p.i, from: p, to: q.i, t: 0, T, x0: b.x, y0: b.y, z0: b.z, arc: 0.12 + max(0, d - 4) * 0.09, tried: [], near: hypot(this.nearest(p).x - p.x, this.nearest(p).z - p.z) < 1.7 ? this.nearest(p).i : -1, shot: null, loose: 0, lob: null, fancy });
      p.cool = P.cool; this.ctrl[p.team] = q.i; this.board = -1; this.emit('pass', p.i, { to: q.i, d, fancy });
    }
    // ---------------------------------------------------------------- alley-oops
    // Could this team mate get up for a lob right now?
    canLob(p, q) {
      const O = C.oop, r = hypot(q.x, q.z); return this.trio && !this.needClear && this.phase === 'live' && q.free && r < O.far && r > 0.7 && q.z > -0.2 && hypot(p.x, p.z) < O.from && hypot(q.x - p.x, q.z - p.z) > 1.5;
    }
    // Where they take off, where they finish, and when. Everybody's legs decide how long the ball hangs.
    plan(p, q) {
      const O = C.oop, r = hypot(q.x, q.z), ux = q.x / r, uz = max(0.3, q.z / r), n = hypot(ux, uz), dx = ux / n, dz = uz / n, off = min(r, O.leap), run = hypot(q.x - dx * off, q.z - dz * off), L = 0.56 + max(0, off - 0.8) * 0.1;
      const at = max(O.flight - L * O.at, run / (C.move.turbo * q.stats.speed * 0.94) + (run > 0.3 ? 0.14 : 0), hypot(p.x, p.z) / 12 - L * O.at); return { x: dx * off, z: dz * off, rx: dx * 0.56, rz: dz * 0.56, L, at, T: at + L * O.at };
    }
    // Rough chance that a lob to them ends in a dunk: who is under the rim, and who is on them.
    lobOdds(p, q) {
      if (!this.canLob(p, q)) return 0; const w = this.plan(p, q); let c = 0.92;
      for (const d of this.foes(p.team)) { if (d.down) continue; const far = max(0, hypot(d.x - w.rx * 1.6, d.z - w.rz * 1.6) - 0.8), can = w.T * 3.6; if (far < can) c -= 0.36 * d.stats.block * (1 - far / can); }
      return clamp(c * lerp(1, q.stats.dunk, 0.5), 0, 1);
    }
    throwLob(p, q) {
      const b = this.ball, w = this.plan(p, q), d = hypot(q.x - b.x, q.z - b.z); q.set('oop', w);
      Object.assign(b, { mode: 'pass', owner: -1, last: p.i, from: p, to: q.i, t: 0, T: w.T, x0: b.x, y0: b.y, z0: b.z, arc: 0, tried: [], near: this.nearest(p).i, shot: null, loose: 0, lob: { x: w.rx, z: w.rz }, fancy: p.act.fancy });
      p.cool = C.pass.cool; this.ctrl[p.team] = q.i; this.board = -1; this.emit('pass', p.i, { to: q.i, d, lob: true, fancy: p.act.fancy, T: w.T });
    }
    // Running on to it: hit the spot on time, then leave the ground.
    do_oop(p, inp, dt) {
      const a = p.act, b = this.ball; if (b.mode !== 'pass' || b.to !== p.i || !b.lob) { p.set('move'); return; }
      const left = a.at - b.t, dx = a.x - p.x, dz = a.z - p.z, d = hypot(dx, dz), v = min(d / max(left, 0.04), C.move.turbo * p.stats.speed * 1.08); this.steer(p, d > 0.02 ? dx / d * v : 0, d > 0.02 ? dz / d * v : 0, C.move.accel * 1.5 * dt); this.turn(p, d > 0.5 ? atan2(dx, dz) : atan2(-p.x, -p.z), C.move.turn * dt);
      if (left > 0) return; const r = hypot(p.x, p.z); if (r > 3.3) { p.set('move'); return; } // held up on the way: nobody there to meet it
      p.buffer = {}; p.set('dunk', { x0: p.x, z0: p.z, x1: a.rx, z1: a.rz, time: a.L, level: p.gb ? 2 : 0, flip: this.rnd() < 0.5, two: this.rnd() < 0.55, oop: true }); p.vx = p.vz = 0; this.emit('dunkStart', p.i, { d: r, oop: true });
    }
    // Where a dunker's hands will be, k of the way through.
    handsAt(p, k) {
      const b = this.ball, was = [b.x, b.y, b.z], q = Object.create(p); q.t = k * p.act.time; this.rise(q, k); q.face = atan2(-q.x, -q.z); this.placeBall(q); const out = [b.x, b.y, b.z]; [b.x, b.y, b.z] = was; return out;
    }
    stepLob(dt) {
      const b = this.ball, O = C.oop, q = this.p[b.to], up = q.state === 'dunk' && q.act.oop; b.t += dt; const was = [b.x, b.y, b.z], left = max(0, b.T - b.t);
      const to = up ? this.handsAt(q, O.at) : [b.lob.x * 1.5, 3.75, b.lob.z * 1.5], s = dt / (left + dt); b.x += (to[0] - b.x) * s; b.z += (to[2] - b.z) * s; const g = C.gravity, vy = (to[1] - b.y0) / b.T + g * b.T / 2; b.y = b.y0 + vy * b.t - g * b.t * b.t / 2;
      b.vx = (b.x - was[0]) / dt; b.vy = (b.y - was[1]) / dt; b.vz = (b.z - was[2]) / dt; b.spin += hypot(b.vx, b.vz) * dt * 3;
      if (left > 0.1 && b.t > 0.03) for (const d of this.p) { // hands in the way, on the way up or down
        if (d.team === q.team || d.down || b.tried.includes(d.i)) continue; const h = this.hands(d), air = d.state === 'block' && d.y > 0.1, flat = hypot(d.x - b.x, d.z - b.z); if (air ? hypot(h.x - b.x, h.y - b.y, h.z - b.z) > 0.6 : flat > 0.6 || b.y > 2.25 || !d.free) continue;
        b.tried.push(d.i); if (this.rnd() < (air ? 0.8 : C.pass.body * 0.7) * d.stats.steal * (b.fancy ? C.fancy.fool : 1)) { if (air) d.act.swat = true; return this.pickOff(d, b.from); }
      }
      if (b.t < b.T) return;
      if (!up) { Object.assign(b, { mode: 'loose', to: -1, lob: null, vx: b.vx * 0.3, vy: -1, vz: b.vz * 0.3, loose: 0 }); this.emit('fumble', q.i, { short: true }); return; }
      // Up at the rim: catch it, drop it, or lose it to somebody else's hand.
      const a = q.act; let c = O.drop / q.stats.dunk / (b.from.stats.pass || 1), high = null, low = false;
      for (const d of this.foes(q.team)) { if (d.down) continue; const flat = hypot(d.x - q.x, d.z - q.z); if (d.state === 'block' && d.y > 0.12 && !d.act.swat && flat < 1.2) { if (!high || d.stats.block > high.stats.block) high = d; } else if (flat < 1) low = true; }
      if (high) c += O.air * high.stats.block / q.stats.dunk; else if (low) c += O.crowd; if (a.sweet) c *= O.sweet; if (q.gb) c *= 0.4;
      if (this.rnd() < c) { q.set('follow'); if (high) { high.act.swat = true; this.swat(high); } else { this.knock((this.rnd() - 0.5) * 3, 1.2, 1.4 + this.rnd() * 2); this.emit('fumble', q.i); } return; }
      const from = b.from, fancy = b.fancy; q.tally.shots++; this.give(q); a.got = q.t; this.assist = { by: from.i, to: q.i, at: this.time }; this.emit('catch', q.i, { from: from.i, oop: true, fancy, pts: this.showy(from, fancy) });
    }
    // Style for a no-look that gets there. Doing it over and over soon stops impressing anybody.
    showy(p, fancy) { if (!fancy) return 0; const F = C.fancy, pts = this.time - this.styled[p.team] > F.rest ? F.pts : F.again; this.styled[p.team] = this.time; p.style += pts; this.fill(p, C.meter.fancy * pts / F.pts); return pts; }

    // ---------------------------------------------------------------- put-backs
    // Your side's shot is on its way and you are standing where it will come off.
    waiting(p) { const b = this.ball; return this.trio && this.board === p.team && b.y > 2.6 && (b.mode === 'flight' || b.mode === 'loose') && (b.shot && !b.shot.touched ? b.vy < 1 : hypot(b.x, b.z) < C.putback.near) && this.under(p); }
    under(p) { const r = hypot(p.x, p.z); return r < C.putback.range && r > 0.3 && p.z > -0.35; }
    // A miss coming off the rim, near enough to catch above it and throw straight back down?
    tipPlan(p) {
      const b = this.ball, B = C.putback; if (!this.trio || this.board !== p.team || this.phase !== 'live' || !(b.mode === 'flight' || b.mode === 'loose') || (b.shot && !b.shot.touched) || !this.under(p) || hypot(b.x, b.z) > B.near || b.y < 2.5) return null;
      const r = hypot(p.x, p.z), ux = p.x / r, uz = max(0.3, p.z / r), n = hypot(ux, uz), act = { x0: p.x, z0: p.z, x1: ux / n * 0.56, z1: uz / n * 0.56, time: 0.6 + max(0, r - 0.8) * 0.08, level: 0, two: true, flip: false, putback: true, lean: [0, 0] }, q = Object.create(p); q.act = act; q.state = 'dunk'; let best = 9;
      for (let k = B.from; k <= B.to; k += 0.05) { const t = k * act.time, h = this.handsAt(q, k), y = b.y + b.vy * t - C.gravity * t * t / 2; best = min(best, hypot(h[0] - b.x - b.vx * t, (h[1] - y) * 0.6, h[2] - b.z - b.vz * t)); }
      return best < 0.95 ? act : null;
    }
    tipIn(p) { const act = this.tipPlan(p); if (!act) return false; p.buffer = {}; p.set('dunk', act); p.vx = p.vz = 0; this.emit('dunkStart', p.i, { d: hypot(p.x, p.z), putback: true }); return true; }
    // Where the receiver's hands will be. They keep running, so the ball leads them.
    stepPass(dt) {
      if (this.ball.lob) return this.stepLob(dt);
      const b = this.ball, P = C.pass, q = this.p[b.to]; b.t += dt; const was = [b.x, b.y, b.z], left = max(0, b.T - b.t), k = min(1, b.t / b.T);
      const tx = clamp(q.x + q.vx * left, -C.court.x, C.court.x) + sin(q.face) * 0.36, tz = clamp(q.z + q.vz * left, C.court.zMin, C.court.zMax) + cos(q.face) * 0.36;
      const s = dt / (left + dt); b.x += (tx - b.x) * s; b.z += (tz - b.z) * s; b.y = lerp(b.y0, 1.28, k) + b.arc * 4 * k * (1 - k);
      b.vx = (b.x - was[0]) / dt; b.vy = (b.y - was[1]) / dt; b.vz = (b.z - was[2]) / dt; b.spin += hypot(b.vx, b.vz) * dt * 3;
      // Defenders get one go each as it passes them. Whoever stood right in front is only a small worry; a hand already in the lane is a big one.
      if (b.t > 0.05) for (const d of this.p) {
        if (d.team === q.team || d.down || d.y > 0.9) continue; const flat = hypot(d.x - b.x, d.z - b.z), swipe = d.state === 'steal' && !d.act.done2, jumped = d.state === 'block' && d.y > 0.15;
        if (flat > P.reach + (swipe || jumped ? 0.3 : 0) || b.y > 2.15 + d.y || (b.tried.includes(d.i) && !swipe && !jumped) || (d.state !== 'move' && !swipe && !jumped)) continue;
        const near = b.near === d.i, seeing = cos(wrap(atan2(b.x - d.x, b.z - d.z) - d.face)) > -0.1; let c = swipe || jumped ? P.ready : near ? P.body : P.lane; c *= d.stats.steal * (seeing ? 1 : 0.3) * (b.fancy ? C.fancy.fool : 1); if (swipe) d.act.done2 = true; b.tried.push(d.i);
        if (this.rnd() < c) return this.pickOff(d, b.from);
      }
      if (near0(b, tx, tz) || b.t >= b.T) {
        if (q.free && !q.down) { const fancy = b.fancy; this.give(q); this.assist = { by: b.from.i, to: q.i, at: this.time }; this.emit('catch', q.i, { from: b.from.i, fancy, pts: this.showy(b.from, fancy) }); }
        else Object.assign(b, { mode: 'loose', to: -1, vx: b.vx * 0.35, vy: 1, vz: b.vz * 0.35, loose: 0 });
      }
    }
    pickOff(d, from) {
      const b = this.ball; d.tally.steals++; d.style += 300; this.flair(d, C.meter.steal); this.fill(from, -C.meter.lose); d.whiff = 0;
      if (this.rnd() < C.pass.clean) { if (d.state !== 'move') d.set('move'); this.emit('steal', d.i, { pts: 300, pass: true }); this.give(d); }
      else { this.emit('steal', d.i, { pts: 300, pass: true, tip: true }); const a = atan2(b.vx, b.vz) + PI * 0.5 * (this.rnd() < 0.5 ? 1 : -1); Object.assign(b, { mode: 'loose', owner: -1, to: -1, vx: sin(a) * 2.6, vy: 2.4, vz: cos(a) * 2.6, loose: 0 }); if (from.gb) this.dropGamebreaker(from); }
    }
    // Defence: take over the teammate best placed to do something about the ball.
    swapCtrl(team) {
      const b = this.ball, me = this.p[this.ctrl[team]], o = b.mode === 'held' ? this.p[b.owner] : null; if (o && o.team === team) return -1;
      let best = null, bd = 1e9; for (const q of this.p) if (q.team === team && q !== me) { const d = hypot(q.x - b.x, q.z - b.z) + (q.down ? 5 : 0) - (o && q.mark === o.i ? 0.8 : 0); if (d < bd) { bd = d; best = q; } }
      this.ctrl[team] = best.i; this.emit('switch', best.i); return best.i;
    }

    // ---------------------------------------------------------------- tricks
    startTrick(p, inp, mag) {
      const T = C.trick, foe = this.other(p), away = hypot(p.x - foe.x, p.z - foe.z);
      const hx = -p.x, hz = -p.z, hd = hypot(hx, hz) || 1, fx = hx / hd, fz = hz / hd; // towards the hoop
      const fwd = mag > 0.3 ? ((inp.x || 0) * fx + (inp.z || 0) * fz) / mag : 0, side = mag > 0.3 ? ((inp.x || 0) * fz - (inp.z || 0) * fx) / mag : 0; // + = p's left
      const inFront = ((foe.x - p.x) * fx + (foe.z - p.z) * fz) > 0;
      let kind, dir = 0, time = T.time;
      if (mag <= 0.3) { kind = away < 1.7 && inFront && !foe.down ? 'dome' : 'legs'; if (kind === 'dome') time = 0.8; }
      else if (fwd > 0.75) { kind = 'spin'; dir = ((foe.x - p.x) * fz - (foe.z - p.z) * fx) > 0 ? -1 : 1; time = 0.5; }
      else if (fwd < -0.75) kind = 'stepback';
      else { dir = side > 0 ? 1 : -1; kind = dir === p.hand ? 'behind' : 'cross'; }
      const tired = p.turbo < T.cost, sp = T.speed * (tired ? 0.62 : 1) * lerp(1, p.stats.handles, 0.4);
      p.turbo = max(0, p.turbo - T.cost);
      let vx = 0, vz = 0;
      if (kind === 'cross' || kind === 'behind') { vx = (fz * dir * 0.9 + fx * 0.42) * sp; vz = (-fx * dir * 0.9 + fz * 0.42) * sp; }
      if (kind === 'spin') { vx = (fx * 0.75 + fz * dir * 0.66) * sp; vz = (fz * 0.75 - fx * dir * 0.66) * sp; }
      if (kind === 'stepback') { vx = -fx * sp * 0.95; vz = -fz * sp * 0.95; }
      const from = p.hand, to = kind === 'spin' || kind === 'stepback' || kind === 'dome' ? p.hand : dir ? (kind === 'behind' ? -p.hand : dir) : -p.hand;
      p.set('trick', { kind, dir, time, vx, vz, from, to, checked: false, tired });

      const fresh = !p.recent.includes(kind); p.recent = [kind, ...p.recent].slice(0, 2);
      p.combo = p.comboT > 0 ? p.combo + 1 : 1; p.comboT = T.comboWindow;
      const near = away < 3.2 ? 1 : 0.4, base = { dome: 450, spin: 250, behind: 220, cross: 150, legs: 120, stepback: 180 }[kind];
      const pts = Math.round(base * (fresh ? 1.5 : 0.7) * near * min(p.combo, 5) / 10) * 10;
      p.style += pts;
      this.flair(p, C.meter.trick * (fresh ? C.meter.fresh : 0.6) * near * (kind === 'dome' ? 1.8 : 1));
      this.emit('trick', p.i, { kind, pts, combo: p.combo });
    }
    do_trick(p, inp, dt) {
      const a = p.act, foe = this.other(p), k = p.t / a.time; p.tricked = this.time;
      const push = smooth(0, 0.12, p.t) * (1 - smooth(a.time - 0.12, a.time, p.t) * 0.45);
      this.steer(p, a.vx * push, a.vz * push, 60 * dt);
      p.spin = a.kind === 'spin' ? a.dir * 2 * PI * smooth(0.05, 0.92, k) : 0;
      this.turn(p, atan2(-p.x, -p.z), 14 * dt);
      if ((a.kind === 'cross' || a.kind === 'behind') && inp.trick && !p.prev.trick && p.t < C.double.mid && !a.twice && p.turbo > 0 && !(inp.flick && inp.flick.x * a.vx + inp.flick.z * a.vz > 0)) this.doubleUp(p, a); // tapped again: and back the other way
      if (a.kind === 'double') { const D = C.double, w = smooth(D.mid - 0.07, D.mid + 0.09, p.t), out = 1 - smooth(D.time - 0.12, D.time, p.t) * 0.45; this.steer(p, lerp(a.wx, a.vx, w) * out, lerp(a.wz, a.vz, w) * out, 70 * dt); if (!a.checked2 && p.t > D.mid + 0.1) { a.checked2 = true; this.checkAnkles(p, foe, a); } if (p.t > (D.mid + D.time) / 2 && !a.back) { a.back = true; p.hand = a.from; this.emit('dribble', p.i, { x: this.ball.x, z: this.ball.z }); } }
      if (!a.checked && p.t > 0.14) { a.checked = true; this.checkAnkles(p, foe, a); }
      if (p.t >= (a.kind === 'double' ? C.trick.time : a.time) * 0.5 && !a.bounced) { a.bounced = true; p.hand = a.to; this.emit(a.kind === 'dome' ? 'dome' : 'dribble', p.i, { x: this.ball.x, z: this.ball.z }); }
      if (k >= 1) { p.spin = 0; p.phase = 0.05; p.set('move'); }
    }
    // Crossing over a second time before the first has settled.
    doubleUp(p, a) {
      p.buffer.trick = 0; p.turbo = max(0, p.turbo - C.trick.cost); const fx = -p.x, fz = -p.z, h = hypot(fx, fz) || 1, s = (a.vx * fx + a.vz * fz) / h; // keep what goes towards the hoop, turn the rest round
      Object.assign(a, { kind: 'double', twice: true, wrap: a.kind === 'behind', wx: a.vx, wz: a.vz, vx: 2 * s * fx / h - a.vx, vz: 2 * s * fz / h - a.vz, dir: -a.dir, time: C.double.time });
      const near = hypot(this.other(p).x - p.x, this.other(p).z - p.z) < 3.2 ? 1 : 0.4, pts = Math.round(200 * near * min(p.combo, 5) / 10) * 10; p.recent[0] = 'double'; p.style += pts; this.flair(p, C.meter.trick * near); this.emit('trick', p.i, { kind: 'double', pts, combo: p.combo });
    }
    checkAnkles(p, foe, a) {
      const A = C.ankles, d = hypot(p.x - foe.x, p.z - foe.z);
      if (d > A.range || foe.y > 0.1 || foe.down) return;
      if (a.kind === 'dome') { if (foe.free) { foe.set('frozen', { time: 0.75 }); foe.vx = foe.vz = 0; } return; }
      let c = A.base * p.stats.handles + min(p.combo - 1, 4) * A.combo;
      const caught = foe.state === 'steal' || foe.whiff > 0; if (caught) c += A.whiff;
      const s = hypot(a.vx, a.vz); if (s > 1 && (foe.vx * a.vx + foe.vz * a.vz) / s < -1.2) c += A.wrongWay;
      if (a.kind === 'legs') c *= 0.5; if (a.tired) c *= 0.5; if (a.checked2) c *= C.double.ankles;
      if (this.rnd() < c) {
        const hard = caught || p.combo >= 4 || this.rnd() < 0.25;
        foe.set(hard ? 'fall' : 'stumble', { time: hard ? A.fall : A.stumble, why: 'ankles' });
        foe.vx = -a.vx * 0.45; foe.vz = -a.vz * 0.45;
        p.style += hard ? 1000 : 600; p.tally.ankles++; this.flair(p, C.meter.ankles);
        this.emit('ankles', p.i, { hard, pts: hard ? 1000 : 600 });
      }
    }
    do_stumble(p, i, dt) { this.slide(p, 5 * dt); if (p.t > p.act.time) p.set('move'); }
    do_fall(p, i, dt) { this.slide(p, 6 * dt); if (p.t > p.act.time) p.set('move'); }
    do_frozen(p, i, dt) { this.slide(p, 20 * dt); if (p.t > p.act.time) p.set('move'); }
    slide(p, step) { this.steer(p, 0, 0, step); }

    // ---------------------------------------------------------------- defence
    reads(p, foe) { return !!p.stats.eyes && this.time - foe.tricked < C.eyes; } // the other one has just shown a trick, and p saw through it
    do_steal(p, inp, dt) {
      const S = C.steal, own = this.ball.mode === 'held' ? this.p[this.ball.owner] : null, foe = this.trio && own && own.team !== p.team ? own : this.other(p);
      this.slide(p, 10 * dt); this.turn(p, atan2(foe.x - p.x, foe.z - p.z), 8 * dt);
      if (!p.act.done && p.t >= S.hitAt) {
        p.act.done = true;
        const d = hypot(foe.x - p.x, foe.z - p.z), facing = cos(wrap(atan2(foe.x - p.x, foe.z - p.z) - p.face)) > 0.3;
        const safe = foe.state === 'trick' && foe.t > C.trick.safeFrom && foe.t < C.trick.safeTo && foe.act.kind !== 'dome';
        if (this.has(foe) && d < S.range && facing && !safe && foe.y < 0.1 && (foe.free || foe.state === 'trick' || (foe.state === 'shoot' && foe.t < C.shot.jumpAt))) {
          const eyes = this.reads(p, foe); let c = S.chance * p.stats.steal / foe.stats.handles;
          if (foe.speed < 0.6) c += S.idle; if (foe.sprint) c += S.turbo;
          if (foe.state === 'trick' && foe.act.kind === 'dome') c += 0.35; if (eyes) c *= this.p.length > 2 ? p.stats.eyes : p.stats.look;
          if (this.rnd() < c) {
            p.tally.steals++; p.style += 300; this.flair(p, C.meter.steal); this.emit('steal', p.i, { pts: 300, ...(eyes ? { eyes } : {}) });
            this.fill(foe, -C.meter.lose); foe.whiff = 0;
            if (this.rnd() < 0.65) { p.set('move'); this.give(p); foe.set('stumble', { time: 0.45, why: 'steal' }); }
            else { const a = p.face + PI + (this.rnd() - 0.5) * 2; this.knock(sin(a) * 3.2, 2.2, cos(a) * 3.2, p); foe.cool = 0.3; }
            return;
          }
        }
        p.whiff = 0.55;
      }
      if (p.t > S.time) p.set('move');
    }
    jump(p) { if (this.trio && this.ball.mode === 'held' && this.p[this.ball.owner].team === p.team) return; p.set('block', { swat: false }); p.vy = C.jump.v * lerp(1, p.stats.block, 0.4); p.vx *= 0.6; p.vz *= 0.6; this.emit('jump', p.i); }
    do_block(p, inp, dt) {
      this.turn(p, atan2(this.ball.x - p.x, this.ball.z - p.z), 9 * dt);
      if (p.y <= 0 && p.t > 0.2) { this.slide(p, 40 * dt); if (p.act.land === undefined) p.act.land = p.t; if (p.t - p.act.land > 0.14) p.set('move'); }
    }
    hands(p) { return { x: p.x + sin(p.face) * 0.3, y: p.y + C.jump.reach, z: p.z + cos(p.face) * 0.3 }; }
    // A defender in the air can swat a ball that is still in the shooter's hands.
    checkSwat(o) { for (const d of this.foes(o.team)) if (this.ball.mode === 'held') this.trySwat(o, d); }
    trySwat(o, d) {
      if (d.state !== 'block' || d.y < 0.15 || d.act.swat || !['shoot', 'dunk', 'layup'].includes(o.state) || o.y < 0.1) return;
      const h = this.hands(d), b = this.ball, q = hypot(h.x - b.x, (h.y - b.y) * 0.8, h.z - b.z);
      if (o.state === 'dunk') {
        if (q > 0.85 || o.t / o.act.time < 0.4) return;
        d.act.swat = true;
        const front = (d.x - o.x) * -o.x + (d.z - o.z) * -o.z > -0.2;
        if (front && this.rnd() < C.dunk.block * d.stats.block / o.stats.dunk * (o.gb ? 0.5 : 1)) { this.swat(d); o.set('fall', { time: 1.2, why: 'block' }); o.vy = 0; }
        return;
      }
      const far = o.act && o.act.fade ? C.fade.reach : 1; if (q < 0.46 * far || (q < 0.62 * far && this.rnd() < 0.03)) { d.act.swat = true; this.swat(d); o.set('follow'); }
    }
    swat(d) {
      const o = this.lead(1 - d.team), a = atan2(this.ball.x, this.ball.z) + (this.rnd() - 0.5) * 1.5, v = 4.5 + this.rnd() * 2;
      this.knock(sin(a) * v, 1.5 + this.rnd() * 1.5, cos(a) * v, d);
      d.tally.blocks++; d.style += 500; this.fill(d, C.meter.block); if (o.gb) this.dropGamebreaker(o);
      this.emit('block', d.i, { pts: 500, x: this.ball.x, y: this.ball.y, z: this.ball.z });
    }
    knock(vx, vy, vz) {
      const b = this.ball; if (b.mode === 'held') { const o = this.p[b.owner]; b.last = b.owner; if (o.gb) this.dropGamebreaker(o); o.cool = 0.25; }
      this.board = -1; Object.assign(b, { mode: 'loose', owner: -1, vx, vy, vz, shot: null, loose: 0, lob: null });
    }

    // ---------------------------------------------------------------- scoring
    startShot(p, turbo, inp = {}) {
      if (this.needClear) { this.emit('needClear', p.i); return; }
      const d = this.distHoop(p), to = d > 0.01 ? (p.vx * -p.x + p.vz * -p.z) / d : 0, D = C.dunk;
      const behind = p.z < -0.35;
      const range = p.gb ? D.gbRange : turbo ? D.turboRange * lerp(1, p.stats.dunk, 0.6) : D.range;
      p.tally.shots++;
      const value = d > C.court.arc ? 2 : 1;
      const ix = inp.x || 0, iz = inp.z || 0, push = hypot(ix, iz), hx = -p.x / (d || 1), hz = -p.z / (d || 1), ahead = push > 0.3 ? (ix * hx + iz * hz) / push : 0, wide = push > 0.3 ? (ix * hz - iz * hx) / push : 0; // where the player is pushing: at the hoop, and to its left
      if (!behind && !turbo && !p.gb && d > C.euro.near && d < C.euro.range && abs(wide) > 0.45 && ahead > -0.35 && p.speed > 1.5) { // somebody in the way: step one way, then the other
        const foe = this.foes(p.team).find(q => !q.down && hypot(q.x - p.x, q.z - p.z) < C.euro.foe && (q.x - p.x) * hx + (q.z - p.z) * hz > 0.15); if (foe) { this.startEuro(p, Math.sign(wide), hx, hz, d, value); return; }
      }
      if (!behind && d < range && d > 0.35 && (to > 1 || d < D.range || p.gb)) {
        const ux = p.x / d, uz = max(0.3, p.z / d), n = hypot(ux, uz), sx = ux / n * 0.56, sz = uz / n * 0.56;
        p.buffer = {}; p.set('dunk', { x0: p.x, z0: p.z, x1: sx, z1: sz, time: 0.56 + max(0, d - 0.8) * 0.1, level: p.gb ? 2 : 0, flip: this.rnd() < 0.5, two: this.rnd() < 0.4 });
        p.vx = p.vz = 0; this.emit('dunkStart', p.i, { d }); return;
      }
      if (!behind && d < C.layup.range && to > 1.2) {
        const s = p.x > 0.15 ? 1 : p.x < -0.15 ? -1 : p.hand;
        p.set('layup', { x0: p.x, z0: p.z, x1: s * 0.62, z1: 0.5, time: C.layup.time, value, roll: this.contest(p).amount < 0.4 }); p.vx = p.vz = 0; this.emit('jump', p.i); return;
      }
      const back = ahead < -0.6 && d < 8 && d > 1.2; // pushing away from the hoop: a fadeaway
      p.set('shoot', { value, d, speed: back ? 0 : p.speed, up: false, let: null, ...(back ? { fade: [-hx, -hz] } : {}) }); this.emit(back ? 'fade' : 'gather', p.i);
    }
    // Along the path of a eurostep: u from 0 to 3, one for each stretch.
    euroAt(a, u) {
      const i = min(2, u | 0), f = u - i, P = a.path, q = j => P[clamp(j, 0, 3)], c = (m, j) => (q(m + 1)[j] - q(m - 1)[j]) / 2, f2 = f * f, f3 = f2 * f;
      return [0, 1].map(j => { const m0 = i ? c(i, j) : a.v0[j] * a.time / 3 * 0.8, m1 = c(i + 1, j); return (2 * f3 - 3 * f2 + 1) * q(i)[j] + (f3 - 2 * f2 + f) * m0 + (3 * f2 - 2 * f3) * q(i + 1)[j] + (f3 - f2) * m1; });
    }
    // One long step to the wrong side, one to the right side, and up.
    startEuro(p, side, hx, hz, d, value) {
      const E = C.euro, lx = hz * side, lz = -hx * side, go = min(d - 0.95, 1.9), at = (f, s) => [p.x + hx * go * f + lx * s, p.z + hz * go * f + lz * s], end = at(1, E.side * 0.75), n = hypot(...end) || 1, k = max(1, 0.82 / n); if (end[1] < 0.25) end[1] = 0.25;
      p.set('layup', { euro: side, path: [[p.x, p.z], at(0.34, -0.46), at(0.72, E.side), [end[0] * k, end[1] * k]], v0: [p.vx, p.vz], time: E.steps + C.layup.time * 0.95, lift: E.steps, value, roll: true }); p.hand = side; const a = p.act, w1 = this.euroAt(a, 0.55), w2 = this.euroAt(a, 1.28); a.plant = [[w1[0] - lx * 0.24, w1[1] - lz * 0.24], [w2[0] + lx * 0.2, w2[1] + lz * 0.2]]; this.emit('euro', p.i, { side });
    }
    do_shoot(p, inp, dt) {
      const S = C.shot, a = p.act;
      this.turn(p, atan2(-p.x, -p.z), 16 * dt); if (a.fade) { const v = p.t > S.jumpAt * 0.5 ? C.fade.speed : 0.5; this.steer(p, a.fade[0] * v, a.fade[1] * v, (a.up ? 9 : 26) * dt); } else this.slide(p, (a.up ? 4 : 18) * dt);
      if (!a.up && p.t >= S.jumpAt) { a.up = true; p.vy = S.jumpV; this.emit('jump', p.i); }
      if (a.let === null && !inp.shoot) a.let = p.t;
      if (a.let === null && p.t >= S.latest) a.let = p.t;
      if (a.let !== null && p.t >= S.jumpAt + 0.14) this.release(p, a.let - S.ideal);
    }
    contest(p) { let c = { amount: 0, air: false }, top = -1; for (const d of this.foes(p.team)) { const q = this.press(p, d), v = q.amount * (q.air ? C.shot.contestAir : C.shot.contest); if (v > top) { top = v; c = q; } } return c; }
    press(p, d) {
      if (d.down) return { amount: 0, air: false };
      const q = hypot(d.x - p.x, d.z - p.z), S = C.shot, h = hypot(p.x, p.z) || 1;
      const front = q > 0.01 ? ((d.x - p.x) * -p.x + (d.z - p.z) * -p.z) / (q * h) : 1;
      return { amount: clamp(1 - (q - 0.75) / (S.contestRange - 0.75), 0, 1) * lerp(0.35, 1, clamp(front * 0.5 + 0.5, 0, 1)), air: d.state === 'block' && d.y > 0.2 };
    }
    release(p, timing) {
      const a = p.act, c = this.contest(p), chance = max(0.02, shotChance({ dist: a.d, timing, contest: c.amount, air: c.air, speed: a.speed, gb: p.gb, stat: this.touch(p) }) - (a.fade ? C.fade.miss : 0));
      const e = abs(timing), grade = e <= C.shot.perfect ? 'perfect' : e <= C.shot.good ? 'good' : timing < 0 ? 'early' : 'late';
      this.launch(p, { value: a.value, kind: 'jumper', make: this.rnd() < chance, short: timing < 0, apex: max(4.35, 3.95 + a.d * 0.13), fade: !!a.fade });
      p.set('follow'); this.emit('shot', p.i, { grade, value: a.value, chance, contested: c.amount > 0.45, fade: !!a.fade });
    }
    do_follow(p, inp, dt) { this.slide(p, 6 * dt); if (p.y <= 0 && p.t > 0.3) p.set('move'); }
    do_layup(p, inp, dt) {
      const a = p.act; let k = min(1, p.t / a.time);
      if (a.euro) { // two steps on the ground, then the same way up as any other lay-up
        const [nx, nz] = this.euroAt(a, clamp(p.t / a.time, 0, 1) * 3);
        p.vx = (nx - p.x) / dt; p.vz = (nz - p.z) / dt; k = (p.t - a.lift) / (a.time - a.lift); this.turn(p, atan2(-p.x, -p.z), 12 * dt);
        if (k <= 0) { if (!a.stepped && p.t > a.time / 3) { a.stepped = true; this.emit('step', p.i); } return; } if (!a.up) { a.up = true; this.emit('jump', p.i); }
        p.y = max(0, C.layup.height * (1 - (1 - k / 0.8) ** 2)); if (k >= 0.86) this.layIn(p, C.euro.base); return;
      }
      p.x = lerp(a.x0, a.x1, smooth(0, 1.15, k)); p.z = lerp(a.z0, a.z1, smooth(0, 1.15, k)); p.y = C.layup.height * (1 - (1 - k / 0.8) ** 2); p.y = max(0, p.y);
      this.turn(p, atan2(-p.x, -p.z), 12 * dt);
      if (k >= 0.86) this.layIn(p, C.layup.base);
    }
    layIn(p, base) {
      const a = p.act, c = this.contest(p), chance = clamp(base - c.amount * C.layup.contest * (c.air ? 1.2 : 0.8) + (p.gb ? 0.2 : 0), 0.1, 0.97);
      this.launch(p, { value: 1, kind: 'layup', make: this.rnd() < chance, short: false, apex: a.roll ? 3.95 : 3.62 });
      p.set('follow', { roll: a.roll }); p.vy = -0.5; p.vx *= 0.5; p.vz *= 0.5; this.emit('shot', p.i, { grade: 'layup', value: 1, chance, euro: !!a.euro, roll: !!a.roll });
    }
    // Send the ball on an arc. Makes aim at the middle, misses at the iron.
    launch(p, { value, kind, make, short, apex, fade = false }) {
      const b = this.ball, r = C.rim, g = C.gravity;
      let tx = (this.rnd() - 0.5) * 0.07, tz = (this.rnd() - 0.5) * 0.07;
      if (!make) {
        const a = atan2(p.x, p.z) + (short ? 0 : PI) + (this.rnd() - 0.5) * 1.9, off = r.r + 0.025 + this.rnd() * 0.1;
        tx = sin(a) * off; tz = cos(a) * off;
      }
      apex = max(apex, b.y + 0.12); const up = sqrt(2 * g * (apex - b.y)), T = up / g + sqrt(2 * (apex - r.y) / g);
      Object.assign(b, { mode: 'flight', owner: -1, last: p.i, vx: (tx - b.x) / T, vy: up, vz: (tz - b.z) / T, loose: 0, shot: { by: p.i, value, kind, sure: make, gb: p.gb, touched: false, fade } }); this.board = p.team;
      p.cool = 0.45;
    }
    do_dunk(p, inp, dt) {
      const a = p.act, D = C.dunk, foe = this.trio ? this.nearest(p) : this.other(p), k = min(1, p.t / a.time);
      const b = this.ball, off = a.oop || a.putback;
      if (inp.trick && !p.prev.trick && k < (off ? 0.4 : 0.6) && a.level < (p.gb ? 3 : 2) && !(a.toss && k > a.toss.at)) { if (off) a.level = a.level < 2 ? 2 : 3; else { a.level++; a.time += 0.07; if (a.level === 1) { a.sig = p.stats.dunks; a.from = k; if (a.sig === 'glass') this.toss(p, k); } } this.emit('dunkUp', p.i, { level: a.level, sig: a.level === 1 ? a.sig : undefined }); } // no hand free for a windmill: a tap turns it into a 360
      if (a.oop && !a.sweet && inp.shoot && !p.prev.shoot) { const e = a.got === undefined ? b.t - b.T : p.t - a.got; if (e > -C.oop.early && e < C.oop.late) { a.sweet = true; this.emit('sweet', p.i); } }
      const G = a.level === 1 && a.toss; if (G && !G.b0 && k >= G.at) { G.b0 = [b.x, b.y, b.z]; this.emit('toss', p.i); } if (G && !G.hit && k >= G.wall) { G.hit = true; this.emit('board', p.i, { v: 6, toss: true, x: b.x, y: b.y, z: b.z }); } if (G && !G.back && k >= G.got) { G.back = true; this.emit('catch', p.i, { toss: true }); }
      this.rise(p, k);
      this.turn(p, atan2(-p.x, -p.z), 12 * dt);
      if (a.putback && a.got === undefined && k > C.putback.from * 0.8 && k < C.putback.to && b.mode !== 'held' && b.mode !== 'pass' && (!b.shot || b.shot.touched)) { // meet it above the rim
        const h = this.handsAt(p, k), S = a.lean, dx = b.x - h[0], dz = b.z - h[2], n = hypot(dx, dz) || 1, m = min(n, 3.2 * dt); S[0] += dx / n * m; S[1] += dz / n * m; const l = hypot(S[0], S[1]); if (l > 0.42) { S[0] *= 0.42 / l; S[1] *= 0.42 / l; } // lean after it
        if (hypot(h[0] - b.x, (h[1] - b.y) * 0.7, h[2] - b.z) < C.putback.reach) { p.tally.shots++; p.tally.rebounds++; this.emit('rebound', p.i, { putback: true }); this.give(p); a.got = p.t; }
      }
      if (a.lean && a.got !== undefined) { const e = Math.exp(-9 * dt); a.lean[0] *= e; a.lean[1] *= e; }
      if (off && a.got === undefined && (k > 0.8 || (a.oop && b.mode !== 'pass'))) { p.spin = 0; p.set('follow'); return; } // it never got there
      if (!a.met && k > 0.5 && foe.y < 0.3 && !foe.down && hypot(foe.x - p.x, foe.z - p.z) < 0.95) { a.met = true; if (p.gb || this.rnd() < (this.trio ? C.pass.poster : D.poster)) this.posterize(p, foe); else a.crowd = true; }
      if (k >= 1) {
        p.spin = 0;
        if (this.rnd() < (p.gb ? 0 : ((a.putback ? C.putback.miss : D.miss) + (a.crowd ? D.crowded : 0)) * (a.sweet ? C.oop.sweet : 1)) + D.missPerLevel * max(0, a.level - (p.gb ? 2 : 0))) {
          const ang = atan2(p.x, p.z) + (this.rnd() - 0.5); this.knock(sin(ang) * 3.4, 4, cos(ang) * 3.4); p.set('follow'); this.board = p.team; this.emit('clank', p.i, { dunk: true }); return;
        }
        if (foe.state === 'block' && !a.hit && hypot(foe.x - p.x, foe.z - p.z) < 1.1 && this.rnd() < D.poster) this.posterize(p, foe);
        const pts = 500 + a.level * 750 + (a.hit ? 1000 : 0) + (p.gb ? 1500 : 0) + (a.oop ? C.oop.pts + (a.sweet ? 250 : 0) : a.putback ? C.putback.pts : 0), level = a.level, hit = !!a.hit;
        Object.assign(this.ball, { x: 0, y: C.rim.y - 0.06, z: 0, vx: 0, vy: -5.5, vz: 0.3, mode: 'flight', owner: -1, last: p.i, shot: null });
        p.tally.dunks++; if (a.oop) p.tally.oops++; if (a.putback) p.tally.putbacks++; p.set('hang', { level, sig: level === 1 ? a.sig : undefined, two: a.two, hold: level === 1 && a.sig === 'elbow' ? C.elbow : C.dunk.hang }); if (level === 1 && a.sig === 'reverse') p.face = wrap(p.face + PI * (a.flip ? 1 : -1)); this.flair(p, C.meter.dunk + level * C.meter.dunkLevel + (hit ? C.meter.poster : 0) + (off ? C.meter.oop : 0));
        this.basket(p, 1, 'dunk', { level, ...(level === 1 ? { sig: a.sig } : {}), poster: hit, pts, ...(off ? { oop: !!a.oop, putback: !!a.putback, sweet: !!a.sweet } : {}) });
      }
    }
    // Off the glass: when the ball leaves the hands, meets the backboard and is back, all as parts of the leap. A late one gets a little more time in the air, without a jump in the picture.
    toss(p, k) { const a = p.act, at = max(0.3, k + 0.04), got = 0.8; a.time = max(a.time, C.glass.time / (1 - k)); p.t = k * a.time; a.toss = { at, wall: lerp(at, got, 0.46), got }; }
    // The path of a dunk: from the floor to the rim, k of the way through.
    rise(p, k) {
      const a = p.act, e = smooth(-0.15, 1.08, k), e0 = smooth(-0.15, 1.08, 0), m = (e - e0) / (1 - e0);
      p.x = lerp(a.x0, a.x1, m); p.z = lerp(a.z0, a.z1, m); p.y = C.dunk.height * (p.gb ? 1.12 : 1) * max(0, 1 - (1 - k / 0.72) ** 2 * (k < 0.72 ? 1 : 0.9));
      const back = a.level === 1 && a.sig === 'reverse'; if (back) { const f = 1 - 0.34 * smooth(a.from, 0.95, k); p.x = lerp(a.x0, a.x1 * f, m); p.z = lerp(a.z0, a.z1 * f, m); } // closer in, with the hoop behind
      p.spin = back ? (a.flip ? 1 : -1) * PI * smooth(a.from, max(0.74, a.from + 0.3), k) : a.level >= 2 ? (a.flip ? 1 : -1) * 2 * PI * smooth(0.12, 0.86, k) : 0; if (a.lean) { p.x += a.lean[0]; p.z += a.lean[1]; }
    }
    posterize(p, foe) { p.act.hit = true; foe.set('fall', { time: 1.9, why: 'poster' }); foe.vx = foe.x * 0.5 - p.x * 0.5; foe.vz = 1.6; foe.vy = 0; this.emit('contact', p.i); }
    do_hang(p, inp, dt) {
      if (p.t < p.act.hold) { p.vx = p.vz = p.vy = 0; } else if (p.y > 0) { p.vy -= C.gravity * dt; p.y = max(0, p.y + p.vy * dt); if (!p.y) { p.vy = 0; this.emit('land', p.i); } } else p.set('move');
    }

    basket(p, value, kind, o = {}) {
      const foe = this.lead(1 - p.team), gb = p.gb, G = C.gamebreaker, A = this.assist;
      const worth = value + (gb ? G.bonus : 0);
      p.score += worth; if (gb) foe.score = max(0, foe.score - G.penalty);
      p.tally.makes++; p.tally.points += worth; p.style += o.pts || value * 200;
      if (A && A.to === p.i && this.time - A.at < C.pass.assist) { const q = this.p[A.by]; q.tally.assists++; q.style += 200; this.fill(q, C.meter.assist); o = Object.assign({ assist: A.by }, o); }
      if (kind !== 'dunk') this.fill(p, value === 2 ? C.meter.two : C.meter.basket);
      p.gb = false; this.phase = 'scored'; this.phaseT = 0; this.rest = C.phase.swap + (kind === 'dunk' ? C.phase.dunk : C.phase.shot); /* time to celebrate; a dunker has to land first */ this.next = foe.i; this.needClear = false;
      if (p.score >= this.target) this.winner = p.i; else if (!this.tense && this.late) { this.tense = true; for (const q of this.p) if (q.stats.clutch) this.emit('clutch', q.i); }
      this.emit('score', p.i, Object.assign({ value: worth, kind, gb, win: this.winner >= 0 }, o));
    }
    // Who holds a side's meter does not matter: it is shared.
    // Tricks, steals and dunks go through here: some players get more out of them.
    flair(p, v) { const more = (this.trio ? p.stats.spark : p.stats.solo) || 1, was = p.meter; this.fill(p, v * more); if (more > 1 && p.meter > was) this.emit('spark', p.i); }
    fill(p, v) { const was = p.meter; p.meter = clamp(p.meter + (p.gb && v > 0 ? 0 : v), 0, 1); if (was < 1 && p.meter >= 1) this.emit('meterFull', p.i); }
    startGamebreaker(p) {
      if (p.meter < 1 || p.gb) return;
      p.meter = 0; p.gb = true; p.gbT = C.gamebreaker.time; p.turbo = 1; this.emit('gamebreaker', p.i);
    }
    dropGamebreaker(p) { if (p.gb) { p.gb = false; this.emit('gbLost', p.i); } }

    // ---------------------------------------------------------------- ball
    give(p) {
      const b = this.ball, turned = b.last !== p.i && this.p[b.last].team !== p.team, foe = this.lead(1 - p.team);
      if (foe.gb) this.dropGamebreaker(foe);
      if (p.gb && turned) this.dropGamebreaker(p);
      this.needClear = turned ? hypot(p.x, p.z) <= C.court.arc + 0.15 : this.needClear;
      this.board = -1; Object.assign(b, { mode: 'held', owner: p.i, last: p.i, shot: null, loose: 0, lob: null }); p.phase = 0.05; p.combo = 0; this.assist = null;
      if (this.trio) { this.ctrl[p.team] = p.i; p.aim = -1; if (turned) this.match(1 - p.team); }
      this.emit('possession', p.i, { turned, needClear: this.needClear });
    }
    pickup(dt) {
      const b = this.ball; b.loose += dt;
      if (this.phase !== 'live') return;
      if (b.loose > 9) { this.emit('swap', b.last); this.check(this.lead(1 - this.p[b.last].team).i); return; }
      let best = null, bd = 9;
      for (const p of this.p) {
        const air = p.state === 'block'; if (p.cool > 0 || !(p.free || air)) continue;
        const h = air ? this.hands(p) : null, flat = hypot(p.x - b.x, p.z - b.z);
        // Shots still on the way up or towards the rim can be swatted, not caught.
        if (b.mode === 'flight' && b.shot && !b.shot.touched) {
          if (air && p.team !== this.p[b.shot.by].team && p.y > 0.15 && !p.act.swat && (b.vy > 0 || hypot(b.x, b.z) > 0.6) && hypot(h.x - b.x, h.y - b.y, h.z - b.z) < 0.46 * (b.shot.fade ? C.fade.reach : 1)) { p.act.swat = true; this.swat(p); return; }
          continue;
        }
        const ok = air ? hypot(h.x - b.x, (h.y - b.y) * 0.6, h.z - b.z) < 0.62 : flat < 0.72 * (p.stats.board || 1) && b.y < 2.3 + p.y;
        if (ok && flat / (p.stats.board || 1) < bd) { bd = flat / (p.stats.board || 1); best = p; }
      }
      if (best) { if (b.shot || best.state === 'block') { best.tally.rebounds++; this.emit('rebound', best.i); } if (best.state === 'block') best.act.swat = true; this.give(best); if (best.state === 'block') best.set('follow'); }
    }
    stepBall(dt) {
      const b = this.ball, R = C.ballR, r = C.rim, B = C.board, was = b.y;
      b.vy -= C.gravity * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      const s = b.shot, clean = s && s.sure;
      const speed = hypot(b.vx, b.vy, b.vz);
      const hit = (type, k) => { if (speed > 1) this.emit(type, -1, { v: speed * (k || 1), x: b.x, y: b.y, z: b.z }); if (s && type !== 'bounce') s.touched = true; };
      // through the net
      const flat = hypot(b.x, b.z);
      if (s && was > r.y && b.y <= r.y && flat < r.r - 0.035) {
        const p = this.p[s.by]; b.vx *= 0.15; b.vz *= 0.15; b.vy *= 0.55; b.shot = null; b.mode = 'loose';
        if (this.phase === 'live') { if (s.gb) p.gb = true; this.basket(p, s.value, s.kind, { swish: !s.touched }); }
      } else if (!clean || b.y < r.y - 0.25) {
        // rim: nearest point on the ring
        if (flat > 0.001 && abs(b.y - r.y) < 0.3 && flat < 0.6) {
          const cx = b.x / flat * r.r, cz = b.z / flat * r.r, dx = b.x - cx, dy = b.y - r.y, dz = b.z - cz, d = hypot(dx, dy, dz), m = R + r.tube;
          if (d < m) { const nx = dx / d, ny = dy / d, nz = dz / d, vn = b.vx * nx + b.vy * ny + b.vz * nz; b.x = cx + nx * m; b.y = r.y + ny * m; b.z = cz + nz * m; if (vn < 0) { const k = 1.52; b.vx -= k * vn * nx; b.vy -= k * vn * ny; b.vz -= k * vn * nz; b.vx += (this.rnd() - 0.5) * 0.5; b.vz += (this.rnd() - 0.5) * 0.5; hit('rim'); if (s) s.sure = false; } }
        }
      }
      // backboard
      if (abs(b.x) < B.halfW + R && b.y > B.y0 - R && b.y < B.y1 + R && abs(b.z - B.z) < R + 0.02) {
        if (b.vz < 0 && b.z > B.z) { b.z = B.z + R + 0.02; b.vz *= -0.62; b.vx *= 0.9; hit('board'); } else if (b.vz > 0 && b.z < B.z) { b.z = B.z - R - 0.02; b.vz *= -0.6; hit('board'); }
      }
      // floor and fences
      if (b.y < R) {
        b.y = R; if (b.vy < -0.6) { hit('bounce'); b.vy *= -0.72; } else b.vy = 0; b.vx *= 0.86; b.vz *= 0.86;
        if (b.shot) { if (this.p[b.shot.by].gb) this.dropGamebreaker(this.p[b.shot.by]); this.emit('miss', b.shot.by); b.shot = null; } b.mode = 'loose';
      }
      if (b.shot && b.shot.touched && b.y < r.y - 0.4 && b.vy < 0) { if (this.p[b.shot.by].gb) this.dropGamebreaker(this.p[b.shot.by]); this.emit('miss', b.shot.by); b.shot = null; b.mode = 'loose'; }
      const K = C.court;
      if (abs(b.x) > K.x) { b.x = clamp(b.x, -K.x, K.x); b.vx *= -0.6; hit('fence'); }
      if (b.z > K.zMax) { b.z = K.zMax; b.vz *= -0.6; } if (b.z < K.zMin) { b.z = K.zMin; b.vz *= -0.6; hit('fence'); }
      b.spin += hypot(b.vx, b.vz) * dt * 6;
    }

    // Where the ball sits while someone has it. Local space: x = left, z = ahead.
    placeBall(p) {
      const b = this.ball, a = p.act || {}, h = p.hand; let lx = h * 0.44, y = 1, lz = 0.34, yaw = p.face;
      const put = (l, yy, f) => { lx = l; y = yy; lz = f; };
      if (this.phase === 'check') put(h * 0.1, 1.22, 0.44);
      else if (p.state === 'move') {
        const top = 0.98 - min(0.12, p.speed * 0.02), c = abs(cos(PI * p.phase)) ** 0.85;
        put(h * (0.44 + p.speed * 0.008), 0.125 + (top - 0.125) * c, 0.3 + p.speed * 0.06);
      } else if (p.state === 'trick') {
        const k = clamp(p.t / a.time, 0, 1), v = abs(2 * k - 1), low = 0.13 + 0.66 * v ** 1.2, sx = lerp(a.from, a.to, smooth(0.12, 0.88, k)) * 0.44;
        if (a.kind === 'cross') put(sx, low, 0.44);
        else if (a.kind === 'double') { const D = C.double, T = C.trick.time, u = clamp((p.t - D.mid) / (D.time - D.mid), 0, 1), k1 = min(p.t, D.mid) / T, v0 = abs(2 * D.mid / T - 1), v1 = p.t < D.mid ? abs(2 * k1 - 1) : u < 0.5 ? v0 * (1 - 2 * u) : 2 * u - 1, x1 = lerp(a.from, a.to, smooth(0.12, 0.88, k1)); put(lerp(x1, a.from, smooth(0.05, 0.92, u)) * 0.46, 0.13 + 0.62 * v1 ** 1.2, a.wrap ? lerp(-0.3, 0.46, smooth(0, 0.42, u)) : 0.46); } // the first one may have gone round the back
        else if (a.kind === 'legs') put(sx * 0.9, low, 0.08);
        else if (a.kind === 'behind') put(sx * 1.05, low * 0.9 + 0.1, -0.3);
        else if (a.kind === 'stepback') put(h * 0.4, 0.3 + 0.6 * v, 0.22);
        else if (a.kind === 'spin') { put(h * 0.34, 0.86, 0.3); yaw += p.spin; }
        else { // off the dome
          const f = this.other(p), hx = f.x - sin(f.face) * -0.12, hz = f.z - cos(f.face) * -0.12, w = 1 - abs(2 * k - 1), q = smooth(0, 1, w);
          const x0 = p.x + sin(p.face) * 0.42, z0 = p.z + cos(p.face) * 0.42;
          b.x = lerp(x0, hx, q); b.z = lerp(z0, hz, q); b.y = lerp(1.35, 2.1, q) + sin(PI * min(1, w * 1.02)) * 0.12; return;
        }
      } else if (p.state === 'pass') {
        const k = smooth(0, a.wind || C.pass.windup, p.t), up = a.up ? smooth(C.pass.windup * 0.8, C.pass.hold, p.t) : 0;
        if (a.fancy) { const w = sin(PI * k), round = a.side !== h; put(lerp(h * 0.42, a.side * (round ? 0.5 : 0.56), k), lerp(1.0, 1.08, k), lerp(0.32, round ? 0.02 : 0.2, k) - (round ? 0.42 * w : 0.1 * w)); y = lerp(y, 1.95, up); } // round the back, or off the hip
        else put(h * 0.3 * (1 - k), lerp(1.0, 1.3, k) + 0.72 * up, lerp(0.36, 0.52, k) - 0.2 * up);
      } else if (p.state === 'shoot') {
        const k = smooth(0, C.shot.jumpAt + 0.1, p.t); put(h * -0.05 * k + h * 0.3 * (1 - k), p.y + lerp(1.0, 2.18, k), lerp(0.36, 0.2, k));
      } else if (p.state === 'layup') {
        if (a.euro && p.t < a.lift) { const u = p.t / a.time * 3, w = u < 1 ? -smooth(0, 0.85, u) : lerp(-1, 1, smooth(0.05, 0.8, u - 1)); put(a.euro * 0.3 * w, 1.0 + 0.14 * sin(PI * clamp(u - 1, 0, 1)), 0.38); }
        else { const k = clamp((p.t - (a.lift || 0)) / (a.time - (a.lift || 0)), 0, 1); put(h * 0.24, p.y + lerp(1.05, 2.42, smooth(0.1, 0.85, k)), 0.34); }
      } else if (p.state === 'dunk') {
        const k = clamp(p.t / a.time, 0, 1), up = smooth(0.02, 0.5, k); yaw += p.spin;
        if (a.level === 1 && a.sig === 'mill') { const w = smooth(0.2, 0.82, k) * 2 * PI; put(h * 0.42, p.y + 1.62 + 0.72 * cos(w + PI) * -1 * up + (1 - up) * -0.5, 0.05 + 0.5 * sin(w) + 0.2 * smooth(0.8, 1, k)); }
        else put((a.two && a.level !== 1) || a.sig === 'glass' ? 0 : h * 0.26, p.y + lerp(1.0, 2.36, up), lerp(0.36, a.two ? -0.12 : 0.08, smooth(0.25, 0.6, k)) + 0.3 * smooth(0.7, 1, k));
        b.x = p.x + cos(yaw) * lx + sin(yaw) * lz; b.z = p.z - sin(yaw) * lx + cos(yaw) * lz; b.y = y;
        const s = smooth(0.8, 1, k); b.x = lerp(b.x, 0, s); b.z = lerp(b.z, 0, s); b.y = lerp(b.y, C.rim.y + 0.2, s);
        const G = a.level === 1 && a.toss; if (G && G.b0 && k < G.got) { // on its way to the backboard and back to wherever the hands are by now
          const u = clamp((k - G.at) / (G.wall - G.at), 0, 1), v = clamp((k - G.wall) / (G.got - G.wall), 0, 1), W = [clamp(lerp(G.b0[0], a.x1, 0.6), -C.glass.wide, C.glass.wide), C.glass.y, C.board.z + C.ballR + 0.02], to = [b.x, b.y, b.z], q = u < 1 ? G.b0.map((n, i) => lerp(n, W[i], u)) : W.map((n, i) => lerp(n, to[i], v));
          b.x = q[0]; b.z = q[2]; b.y = q[1] + C.glass.arc * sin(PI * (u < 1 ? u : v)); b.spin += 0.3;
        } return;
      }
      b.x = p.x + cos(yaw) * lx + sin(yaw) * lz; b.z = p.z - sin(yaw) * lx + cos(yaw) * lz; b.y = y;
    }
  }

  SH.Game = Game; SH.STATS = STATS; SH.shotChance = shotChance; SH.math = { clamp, lerp, smooth, wrap };
  // Three on three: at the check each player guards whoever stands in the same place on the other side. Put their three in the order that has players of the same build facing each other.
  const against = (us, them) => { const heft = k => STATS[k].strength + STATS[k].block, rank = ids => ids.slice().sort((a, b) => heft(a) - heft(b)), mine = rank(us), theirs = rank(them); return us.map(k => theirs[mine.indexOf(k)]); };
  SH.against = against;
  if (typeof module !== 'undefined') module.exports = { Game, STATS, shotChance, against, config: C };
})(typeof window !== 'undefined' ? window : globalThis);
