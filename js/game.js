// The rules of the game. No drawing, sound or browser code in here, so it can
// be tested in Node and run thousands of times faster than real time.
//
// World: the rim is above x=0, z=0. +z points away from the hoop, towards the
// camera. A player's `face` is a yaw angle: they look along (sin face, cos face).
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
    tempo: { name: 'Tempo', speed: 1.05, handles: 1.2, shot: 1.0, dunk: 1.08, block: 0.95, steal: 1.05, strength: 0.88 },
    brick: { name: 'Brick', speed: 0.96, handles: 0.88, shot: 0.97, dunk: 1.0, block: 1.12, steal: 0.95, strength: 1.18 },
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

  class Player {
    constructor(i, id) {
      this.i = i; this.id = id; this.stats = STATS[id];
      this.score = 0; this.style = 0; this.meter = 0; this.turbo = 1;
      this.combo = 0; this.comboT = 0; this.recent = [];
      this.tally = { shots: 0, makes: 0, dunks: 0, blocks: 0, steals: 0, ankles: 0, rebounds: 0, best: 0 };
      this.prev = {}; this.buffer = {}; this.place(0, 0, 0);
    }
    place(x, z, face) {
      Object.assign(this, { x, z, y: 0, vx: 0, vz: 0, vy: 0, face, spin: 0, state: 'move', t: 0, hand: 1, phase: 0, gb: false, gbT: 0, whiff: 0, cool: 0, sprint: false, act: null });
    }
    set(state, act) { this.state = state; this.t = 0; this.act = act || {}; }
    get free() { return this.state === 'move'; }
    get speed() { return hypot(this.vx, this.vz); }
    get down() { return this.state === 'stumble' || this.state === 'fall' || this.state === 'frozen'; }
  }

  class Game {
    constructor({ players = ['tempo', 'brick'], target = 11, seed = 1, first = 0 } = {}) {
      this.target = target; this.seed = seed >>> 0 || 1; this.time = 0; this.events = [];
      this.p = players.map((id, i) => new Player(i, id));
      this.ball = { x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, mode: 'held', owner: first, last: first, shot: null, loose: 0, spin: 0 };
      this.needClear = false; this.winner = -1; this.next = first;
      this.check(first);
    }
    rnd() { let t = this.seed += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
    emit(type, who, o) { this.events.push(Object.assign({ type, who }, o)); }
    drain() { const e = this.events; this.events = []; return e; }

    other(p) { return this.p[1 - p.i]; }
    has(p) { return this.ball.mode === 'held' && this.ball.owner === p.i; }
    distHoop(p) { return hypot(p.x, p.z); }

    // Loser's ball: whoever was just scored on starts at the top.
    check(i) {
      const h = this.p[i], d = this.other(h);
      h.place(0, C.court.checkZ, PI); d.place(0.15, C.court.checkZ - 2.1, 0);
      for (const q of this.p) { q.turbo = max(q.turbo, 0.7); q.combo = 0; }
      Object.assign(this.ball, { mode: 'held', owner: i, last: i, shot: null, loose: 0, vx: 0, vy: 0, vz: 0 });
      this.needClear = false; this.phase = 'check'; this.phaseT = 0; this.placeBall(h);
    }

    update(dt, inputs) {
      this.time += dt; this.phaseT += dt;
      if (this.phase === 'check' && this.phaseT > C.phase.check) { this.phase = 'live'; this.emit('live', this.ball.owner); }
      if (this.phase === 'scored') {
        if (this.winner >= 0) { if (this.phaseT > 1.7) { this.phase = 'over'; this.emit('over', this.winner); } }
        else if (this.phaseT > C.phase.swap) { this.emit('swap', this.next); this.check(this.next); }
      }
      const none = {};
      for (const p of this.p) this.stepPlayer(p, (this.phase === 'live' && inputs[p.i]) || none, dt);
      if (this.phase !== 'check') this.collide();
      if (this.ball.mode === 'held') { const o = this.p[this.ball.owner]; this.placeBall(o); this.checkSwat(o); }
      else { this.stepBall(dt / 2); if (this.ball.mode !== 'held') this.stepBall(dt / 2); if (this.ball.mode !== 'held') this.pickup(dt); }
    }

    // ---------------------------------------------------------------- players
    stepPlayer(p, inp, dt) {
      // A press made a moment too early is remembered until the player is free.
      for (const k of ['shoot', 'trick', 'gb']) if (inp[k] && !p.prev[k]) p.buffer[k] = C.buffer; else p.buffer[k] = max(0, (p.buffer[k] || 0) - dt);
      const press = k => { if (!(p.buffer[k] > 0) || (k === 'shoot' && !inp.shoot)) return false; p.buffer[k] = 0; return true; };
      const has = this.has(p), foe = this.other(p), M = C.move;
      p.t += dt; p.cool = max(0, p.cool - dt); p.whiff = max(0, p.whiff - dt);
      if (p.comboT > 0 && (p.comboT -= dt) <= 0) p.combo = 0;
      if (p.gb && (p.gbT -= dt) <= 0) this.dropGamebreaker(p);

      const mag = min(1, hypot(inp.x || 0, inp.z || 0)), ang = atan2(inp.x || 0, inp.z || 0);
      const wantTurbo = !!inp.turbo && mag > 0.2 && p.turbo > 0.02 && !p.spent;
      p.sprint = p.free && wantTurbo;
      p.turbo = clamp(p.turbo + dt * (p.sprint ? -C.turbo.drain : mag > 0.1 ? C.turbo.regen : C.turbo.idleRegen), 0, 1);
      if (p.turbo <= 0.02) p.spent = true; else if (p.turbo > 0.2 || !inp.turbo) p.spent = false;

      if (p.free) {
        const top = (p.sprint ? M.turbo : M.run) * p.stats.speed * (has ? M.withBall : 1) * mag;
        this.steer(p, sin(ang) * top, cos(ang) * top, M.accel * dt);
        const look = this.phase === 'scored' || this.phase === 'over' ? atan2(-p.x * 0.12, 1) : has || this.ball.mode !== 'held'
          ? (p.speed > 1 ? atan2(p.vx, p.vz) : has ? atan2(-p.x, -p.z) : atan2(this.ball.x - p.x, this.ball.z - p.z))
          : atan2(foe.x - p.x, foe.z - p.z);
        this.turn(p, look, (this.phase === 'scored' ? 5 : M.turn) * dt);
        if (has) {
          const rate = 1.75 + p.speed * 0.16, was = p.phase;
          p.phase = (p.phase + rate * dt) % 1;
          if (this.phase === 'live' && was < 0.5 && p.phase >= 0.5) this.emit('dribble', p.i, { x: this.ball.x, z: this.ball.z });
          if (this.needClear && hypot(p.x, p.z) > C.court.arc + 0.15) { this.needClear = false; this.emit('cleared', p.i); }
          if (press('gb')) this.startGamebreaker(p);
          if (press('shoot')) this.startShot(p, wantTurbo);
          else if (press('trick')) this.startTrick(p, inp, mag);
        } else {
          if (press('shoot')) this.jump(p);
          else if (press('trick') && this.ball.mode === 'held') { p.set('steal'); this.emit('reach', p.i); }
        }
      } else this[`do_${p.state}`](p, inp, dt);

      if (p.y > 0 || p.vy > 0) if (p.state !== 'dunk' && p.state !== 'layup' && p.state !== 'hang') { p.vy -= C.gravity * dt; p.y += p.vy * dt; if (p.y <= 0) { p.y = 0; p.vy = 0; this.emit('land', p.i); } }
      p.x += p.vx * dt; p.z += p.vz * dt;
      const dx = p.x, dz = p.z + 1.9, q = hypot(dx, dz); // hoop pole
      if (q < 0.45 && p.y < 1) { p.x = dx / (q || 1) * 0.45; p.z = -1.9 + dz / (q || 1) * 0.45; }
      this.fence(p);
      p.prev = { shoot: !!inp.shoot, trick: !!inp.trick, gb: !!inp.gb };
    }
    fence(p) { p.x = clamp(p.x, -C.court.x, C.court.x); p.z = clamp(p.z, C.court.zMin, C.court.zMax); }
    steer(p, vx, vz, step) {
      const dx = vx - p.vx, dz = vz - p.vz, d = hypot(dx, dz);
      if (d <= step) { p.vx = vx; p.vz = vz; } else { p.vx += dx / d * step; p.vz += dz / d * step; }
    }
    turn(p, to, step) { p.face = wrap(p.face + clamp(wrap(to - p.face), -step, step)); }

    collide() {
      const [a, b] = this.p;
      if (a.down || b.down || a.y > 0.35 || b.y > 0.35) return;
      const dx = b.x - a.x, dz = b.z - a.z, d = hypot(dx, dz) || 0.001, deep = C.move.bodyR * 2 - d, gap = Math.min(deep, 0.06); // ease apart, never jump
      if (deep <= 0) return;
      // The man with the ball gives more ground than a set defender.
      const wa = (this.has(a) ? 1.5 : 1) / a.stats.strength, wb = (this.has(b) ? 1.5 : 1) / b.stats.strength, s = wa + wb, nx = dx / d, nz = dz / d;
      a.x -= nx * gap * wa / s; a.z -= nz * gap * wa / s; b.x += nx * gap * wb / s; b.z += nz * gap * wb / s;
      const into = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
      if (into > 0) { a.vx -= nx * into * wa / s; a.vz -= nz * into * wa / s; b.vx += nx * into * wb / s; b.vz += nz * into * wb / s; if (into > 4) this.emit('bump', a.i); }
      for (const p of this.p) this.fence(p);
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
      this.fill(p, C.meter.trick * (fresh ? C.meter.fresh : 0.6) * near * (kind === 'dome' ? 1.8 : 1));
      this.emit('trick', p.i, { kind, pts, combo: p.combo });
    }
    do_trick(p, inp, dt) {
      const a = p.act, foe = this.other(p), k = p.t / a.time;
      const push = smooth(0, 0.12, p.t) * (1 - smooth(a.time - 0.12, a.time, p.t) * 0.45);
      this.steer(p, a.vx * push, a.vz * push, 60 * dt);
      p.spin = a.kind === 'spin' ? a.dir * 2 * PI * smooth(0.05, 0.92, k) : 0;
      this.turn(p, atan2(-p.x, -p.z), 14 * dt);
      if (!a.checked && p.t > 0.14) { a.checked = true; this.checkAnkles(p, foe, a); }
      if (p.t >= a.time * 0.5 && !a.bounced) { a.bounced = true; p.hand = a.to; this.emit(a.kind === 'dome' ? 'dome' : 'dribble', p.i, { x: this.ball.x, z: this.ball.z }); }
      if (k >= 1) { p.spin = 0; p.phase = 0.05; p.set('move'); }
    }
    checkAnkles(p, foe, a) {
      const A = C.ankles, d = hypot(p.x - foe.x, p.z - foe.z);
      if (d > A.range || foe.y > 0.1 || foe.down) return;
      if (a.kind === 'dome') { if (foe.free) { foe.set('frozen', { time: 0.75 }); foe.vx = foe.vz = 0; } return; }
      let c = A.base * p.stats.handles + min(p.combo - 1, 4) * A.combo;
      const caught = foe.state === 'steal' || foe.whiff > 0; if (caught) c += A.whiff;
      const s = hypot(a.vx, a.vz); if (s > 1 && (foe.vx * a.vx + foe.vz * a.vz) / s < -1.2) c += A.wrongWay;
      if (a.kind === 'legs') c *= 0.5; if (a.tired) c *= 0.5;
      if (this.rnd() < c) {
        const hard = caught || p.combo >= 4 || this.rnd() < 0.25;
        foe.set(hard ? 'fall' : 'stumble', { time: hard ? A.fall : A.stumble, why: 'ankles' });
        foe.vx = -a.vx * 0.45; foe.vz = -a.vz * 0.45;
        p.style += hard ? 1000 : 600; p.tally.ankles++; this.fill(p, C.meter.ankles);
        this.emit('ankles', p.i, { hard, pts: hard ? 1000 : 600 });
      }
    }
    do_stumble(p, i, dt) { this.slide(p, 5 * dt); if (p.t > p.act.time) p.set('move'); }
    do_fall(p, i, dt) { this.slide(p, 6 * dt); if (p.t > p.act.time) p.set('move'); }
    do_frozen(p, i, dt) { this.slide(p, 20 * dt); if (p.t > p.act.time) p.set('move'); }
    slide(p, step) { this.steer(p, 0, 0, step); }

    // ---------------------------------------------------------------- defence
    do_steal(p, inp, dt) {
      const S = C.steal, foe = this.other(p);
      this.slide(p, 10 * dt); this.turn(p, atan2(foe.x - p.x, foe.z - p.z), 8 * dt);
      if (!p.act.done && p.t >= S.hitAt) {
        p.act.done = true;
        const d = hypot(foe.x - p.x, foe.z - p.z), facing = cos(wrap(atan2(foe.x - p.x, foe.z - p.z) - p.face)) > 0.3;
        const safe = foe.state === 'trick' && foe.t > C.trick.safeFrom && foe.t < C.trick.safeTo && foe.act.kind !== 'dome';
        if (this.has(foe) && d < S.range && facing && !safe && foe.y < 0.1 && (foe.free || foe.state === 'trick' || (foe.state === 'shoot' && foe.t < C.shot.jumpAt))) {
          let c = S.chance * p.stats.steal / foe.stats.handles;
          if (foe.speed < 0.6) c += S.idle; if (foe.sprint) c += S.turbo;
          if (foe.state === 'trick' && foe.act.kind === 'dome') c += 0.35;
          if (this.rnd() < c) {
            p.tally.steals++; p.style += 300; this.fill(p, C.meter.steal); this.emit('steal', p.i, { pts: 300 });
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
    jump(p) { p.set('block', { swat: false }); p.vy = C.jump.v * lerp(1, p.stats.block, 0.4); p.vx *= 0.6; p.vz *= 0.6; this.emit('jump', p.i); }
    do_block(p, inp, dt) {
      this.turn(p, atan2(this.ball.x - p.x, this.ball.z - p.z), 9 * dt);
      if (p.y <= 0 && p.t > 0.2) { this.slide(p, 40 * dt); if (p.act.land === undefined) p.act.land = p.t; if (p.t - p.act.land > 0.14) p.set('move'); }
    }
    hands(p) { return { x: p.x + sin(p.face) * 0.3, y: p.y + C.jump.reach, z: p.z + cos(p.face) * 0.3 }; }
    // A defender in the air can swat a ball that is still in the shooter's hands.
    checkSwat(o) {
      const d = this.other(o);
      if (d.state !== 'block' || d.y < 0.15 || d.act.swat || !['shoot', 'dunk', 'layup'].includes(o.state) || o.y < 0.1) return;
      const h = this.hands(d), b = this.ball, q = hypot(h.x - b.x, (h.y - b.y) * 0.8, h.z - b.z);
      if (o.state === 'dunk') {
        if (q > 0.85 || o.t / o.act.time < 0.4) return;
        d.act.swat = true;
        const front = (d.x - o.x) * -o.x + (d.z - o.z) * -o.z > -0.2;
        if (front && this.rnd() < C.dunk.block * d.stats.block / o.stats.dunk * (o.gb ? 0.5 : 1)) { this.swat(d); o.set('fall', { time: 1.2, why: 'block' }); o.vy = 0; }
        return;
      }
      if (q < 0.46 || (q < 0.62 && this.rnd() < 0.03)) { d.act.swat = true; this.swat(d); o.set('follow'); }
    }
    swat(d) {
      const o = this.p[1 - d.i], a = atan2(this.ball.x, this.ball.z) + (this.rnd() - 0.5) * 1.5, v = 4.5 + this.rnd() * 2;
      this.knock(sin(a) * v, 1.5 + this.rnd() * 1.5, cos(a) * v, d);
      d.tally.blocks++; d.style += 500; this.fill(d, C.meter.block); if (o.gb) this.dropGamebreaker(o);
      this.emit('block', d.i, { pts: 500, x: this.ball.x, y: this.ball.y, z: this.ball.z });
    }
    knock(vx, vy, vz) {
      const b = this.ball; if (b.mode === 'held') { const o = this.p[b.owner]; b.last = b.owner; if (o.gb) this.dropGamebreaker(o); o.cool = 0.25; }
      Object.assign(b, { mode: 'loose', owner: -1, vx, vy, vz, shot: null, loose: 0 });
    }

    // ---------------------------------------------------------------- scoring
    startShot(p, turbo) {
      if (this.needClear) { this.emit('needClear', p.i); return; }
      const d = this.distHoop(p), to = d > 0.01 ? (p.vx * -p.x + p.vz * -p.z) / d : 0, D = C.dunk;
      const behind = p.z < -0.35;
      const range = p.gb ? D.gbRange : turbo ? D.turboRange * lerp(1, p.stats.dunk, 0.6) : D.range;
      p.tally.shots++;
      const value = d > C.court.arc ? 2 : 1;
      if (!behind && d < range && d > 0.35 && (to > 1 || d < D.range || p.gb)) {
        const ux = p.x / d, uz = max(0.3, p.z / d), n = hypot(ux, uz), sx = ux / n * 0.56, sz = uz / n * 0.56;
        p.buffer = {}; p.set('dunk', { x0: p.x, z0: p.z, x1: sx, z1: sz, time: 0.56 + max(0, d - 0.8) * 0.1, level: p.gb ? 2 : 0, flip: this.rnd() < 0.5, two: this.rnd() < 0.4 });
        p.vx = p.vz = 0; this.emit('dunkStart', p.i, { d }); return;
      }
      if (!behind && d < C.layup.range && to > 1.2) {
        const s = p.x > 0.15 ? 1 : p.x < -0.15 ? -1 : p.hand;
        p.set('layup', { x0: p.x, z0: p.z, x1: s * 0.62, z1: 0.5, time: C.layup.time, value }); p.vx = p.vz = 0; this.emit('jump', p.i); return;
      }
      p.set('shoot', { value, d, speed: p.speed, up: false, let: null }); this.emit('gather', p.i);
    }
    do_shoot(p, inp, dt) {
      const S = C.shot, a = p.act;
      this.turn(p, atan2(-p.x, -p.z), 16 * dt); this.slide(p, (a.up ? 4 : 18) * dt);
      if (!a.up && p.t >= S.jumpAt) { a.up = true; p.vy = S.jumpV; this.emit('jump', p.i); }
      if (a.let === null && !inp.shoot) a.let = p.t;
      if (a.let === null && p.t >= S.latest) a.let = p.t;
      if (a.let !== null && p.t >= S.jumpAt + 0.14) this.release(p, a.let - S.ideal);
    }
    contest(p) {
      const d = this.other(p); if (d.down) return { amount: 0, air: false };
      const q = hypot(d.x - p.x, d.z - p.z), S = C.shot, h = hypot(p.x, p.z) || 1;
      const front = q > 0.01 ? ((d.x - p.x) * -p.x + (d.z - p.z) * -p.z) / (q * h) : 1;
      return { amount: clamp(1 - (q - 0.75) / (S.contestRange - 0.75), 0, 1) * lerp(0.35, 1, clamp(front * 0.5 + 0.5, 0, 1)), air: d.state === 'block' && d.y > 0.2 };
    }
    release(p, timing) {
      const a = p.act, c = this.contest(p), chance = shotChance({ dist: a.d, timing, contest: c.amount, air: c.air, speed: a.speed, gb: p.gb, stat: p.stats.shot });
      const e = abs(timing), grade = e <= C.shot.perfect ? 'perfect' : e <= C.shot.good ? 'good' : timing < 0 ? 'early' : 'late';
      this.launch(p, { value: a.value, kind: 'jumper', make: this.rnd() < chance, short: timing < 0, apex: max(4.35, 3.95 + a.d * 0.13) });
      p.set('follow'); this.emit('shot', p.i, { grade, value: a.value, chance, contested: c.amount > 0.45 });
    }
    do_follow(p, inp, dt) { this.slide(p, 6 * dt); if (p.y <= 0 && p.t > 0.3) p.set('move'); }
    do_layup(p, inp, dt) {
      const a = p.act, k = min(1, p.t / a.time);
      p.x = lerp(a.x0, a.x1, smooth(0, 1.15, k)); p.z = lerp(a.z0, a.z1, smooth(0, 1.15, k)); p.y = C.layup.height * (1 - (1 - k / 0.8) ** 2); p.y = max(0, p.y);
      this.turn(p, atan2(-p.x, -p.z), 12 * dt);
      if (k >= 0.86) {
        const c = this.contest(p), chance = clamp(C.layup.base - c.amount * C.layup.contest * (c.air ? 1.2 : 0.8) + (p.gb ? 0.2 : 0), 0.1, 0.97);
        this.launch(p, { value: 1, kind: 'layup', make: this.rnd() < chance, short: false, apex: 3.62 });
        p.set('follow'); p.vy = -0.5; this.emit('shot', p.i, { grade: 'layup', value: 1, chance });
      }
    }
    // Send the ball on an arc. Makes aim at the middle, misses at the iron.
    launch(p, { value, kind, make, short, apex }) {
      const b = this.ball, r = C.rim, g = C.gravity;
      let tx = (this.rnd() - 0.5) * 0.07, tz = (this.rnd() - 0.5) * 0.07;
      if (!make) {
        const a = atan2(p.x, p.z) + (short ? 0 : PI) + (this.rnd() - 0.5) * 1.9, off = r.r + 0.025 + this.rnd() * 0.1;
        tx = sin(a) * off; tz = cos(a) * off;
      }
      apex = max(apex, b.y + 0.12); const up = sqrt(2 * g * (apex - b.y)), T = up / g + sqrt(2 * (apex - r.y) / g);
      Object.assign(b, { mode: 'flight', owner: -1, last: p.i, vx: (tx - b.x) / T, vy: up, vz: (tz - b.z) / T, loose: 0, shot: { by: p.i, value, kind, sure: make, gb: p.gb, touched: false } });
      p.cool = 0.45;
    }
    do_dunk(p, inp, dt) {
      const a = p.act, D = C.dunk, foe = this.other(p), k = min(1, p.t / a.time);
      if (inp.trick && !p.prev.trick && k < 0.6 && a.level < (p.gb ? 3 : 2)) { a.level++; a.time += 0.07; this.emit('dunkUp', p.i, { level: a.level }); }
      const e = smooth(-0.15, 1.08, k), e0 = smooth(-0.15, 1.08, 0), m = (e - e0) / (1 - e0);
      p.x = lerp(a.x0, a.x1, m); p.z = lerp(a.z0, a.z1, m); p.y = D.height * (p.gb ? 1.12 : 1) * max(0, 1 - (1 - k / 0.72) ** 2 * (k < 0.72 ? 1 : 0.9));
      this.turn(p, atan2(-p.x, -p.z), 12 * dt);
      p.spin = a.level >= 2 ? (a.flip ? 1 : -1) * 2 * PI * smooth(0.12, 0.86, k) : 0;
      if (!a.met && k > 0.5 && foe.y < 0.3 && !foe.down && hypot(foe.x - p.x, foe.z - p.z) < 0.95) { a.met = true; if (p.gb || this.rnd() < D.poster) this.posterize(p, foe); else a.crowd = true; }
      if (k >= 1) {
        p.spin = 0;
        if (this.rnd() < (p.gb ? 0 : D.miss + (a.crowd ? D.crowded : 0)) + D.missPerLevel * max(0, a.level - (p.gb ? 2 : 0))) {
          const ang = atan2(p.x, p.z) + (this.rnd() - 0.5); this.knock(sin(ang) * 3.4, 4, cos(ang) * 3.4); p.set('follow'); this.emit('clank', p.i, { dunk: true }); return;
        }
        if (foe.state === 'block' && !a.hit && hypot(foe.x - p.x, foe.z - p.z) < 1.1 && this.rnd() < D.poster) this.posterize(p, foe);
        const pts = 500 + a.level * 750 + (a.hit ? 1000 : 0) + (p.gb ? 1500 : 0), level = a.level, hit = !!a.hit;
        Object.assign(this.ball, { x: 0, y: C.rim.y - 0.06, z: 0, vx: 0, vy: -5.5, vz: 0.3, mode: 'flight', owner: -1, last: p.i, shot: null });
        p.tally.dunks++; p.set('hang', { level }); this.fill(p, C.meter.dunk + level * C.meter.dunkLevel + (hit ? C.meter.poster : 0));
        this.basket(p, 1, 'dunk', { level, poster: hit, pts });
      }
    }
    posterize(p, foe) { p.act.hit = true; foe.set('fall', { time: 1.9, why: 'poster' }); foe.vx = foe.x * 0.5 - p.x * 0.5; foe.vz = 1.6; foe.vy = 0; this.emit('contact', p.i); }
    do_hang(p, inp, dt) {
      const H = C.dunk.hang;
      if (p.t < H) { p.vx = p.vz = p.vy = 0; } else if (p.y > 0) { p.vy -= C.gravity * dt; p.y = max(0, p.y + p.vy * dt); if (!p.y) { p.vy = 0; this.emit('land', p.i); } } else p.set('move');
    }

    basket(p, value, kind, o = {}) {
      const foe = this.other(p), gb = p.gb, G = C.gamebreaker;
      const worth = value + (gb ? G.bonus : 0);
      p.score += worth; if (gb) foe.score = max(0, foe.score - G.penalty);
      p.tally.makes++; p.style += o.pts || value * 200;
      if (kind !== 'dunk') this.fill(p, value === 2 ? C.meter.two : C.meter.basket);
      p.gb = false; this.phase = 'scored'; this.phaseT = 0; this.next = foe.i; this.needClear = false;
      if (p.score >= this.target) this.winner = p.i;
      this.emit('score', p.i, Object.assign({ value: worth, kind, gb, win: this.winner >= 0 }, o));
    }
    fill(p, v) { const was = p.meter; p.meter = clamp(p.meter + (p.gb && v > 0 ? 0 : v), 0, 1); if (was < 1 && p.meter >= 1) this.emit('meterFull', p.i); }
    startGamebreaker(p) {
      if (p.meter < 1 || p.gb) return;
      p.meter = 0; p.gb = true; p.gbT = C.gamebreaker.time; p.turbo = 1; this.emit('gamebreaker', p.i);
    }
    dropGamebreaker(p) { if (p.gb) { p.gb = false; this.emit('gbLost', p.i); } }

    // ---------------------------------------------------------------- ball
    give(p) {
      const b = this.ball, turned = b.last !== p.i, foe = this.other(p);
      if (foe.gb) this.dropGamebreaker(foe);
      if (p.gb && turned) this.dropGamebreaker(p);
      this.needClear = turned ? hypot(p.x, p.z) <= C.court.arc + 0.15 : this.needClear;
      Object.assign(b, { mode: 'held', owner: p.i, last: p.i, shot: null, loose: 0 }); p.phase = 0.05; p.combo = 0;
      this.emit('possession', p.i, { turned, needClear: this.needClear });
    }
    pickup(dt) {
      const b = this.ball; b.loose += dt;
      if (this.phase !== 'live') return;
      if (b.loose > 9) { this.emit('swap', b.last); this.check(1 - b.last); return; }
      let best = null, bd = 9;
      for (const p of this.p) {
        const air = p.state === 'block'; if (p.cool > 0 || !(p.free || air)) continue;
        const h = air ? this.hands(p) : null, flat = hypot(p.x - b.x, p.z - b.z);
        // Shots still on the way up or towards the rim can be swatted, not caught.
        if (b.mode === 'flight' && b.shot && !b.shot.touched) {
          if (air && p.i !== b.shot.by && p.y > 0.15 && !p.act.swat && (b.vy > 0 || hypot(b.x, b.z) > 0.6) && hypot(h.x - b.x, h.y - b.y, h.z - b.z) < 0.46) { p.act.swat = true; this.swat(p); return; }
          continue;
        }
        const ok = air ? hypot(h.x - b.x, (h.y - b.y) * 0.6, h.z - b.z) < 0.62 : flat < 0.72 && b.y < 2.3 + p.y;
        if (ok && flat < bd) { bd = flat; best = p; }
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
        else if (a.kind === 'legs') put(sx * 0.9, low, 0.08);
        else if (a.kind === 'behind') put(sx * 1.05, low * 0.9 + 0.1, -0.3);
        else if (a.kind === 'stepback') put(h * 0.4, 0.3 + 0.6 * v, 0.22);
        else if (a.kind === 'spin') { put(h * 0.34, 0.86, 0.3); yaw += p.spin; }
        else { // off the dome
          const f = this.other(p), hx = f.x - sin(f.face) * -0.12, hz = f.z - cos(f.face) * -0.12, w = 1 - abs(2 * k - 1), q = smooth(0, 1, w);
          const x0 = p.x + sin(p.face) * 0.42, z0 = p.z + cos(p.face) * 0.42;
          b.x = lerp(x0, hx, q); b.z = lerp(z0, hz, q); b.y = lerp(1.35, 2.1, q) + sin(PI * min(1, w * 1.02)) * 0.12; return;
        }
      } else if (p.state === 'shoot') {
        const k = smooth(0, C.shot.jumpAt + 0.1, p.t); put(h * -0.05 * k + h * 0.3 * (1 - k), p.y + lerp(1.0, 2.18, k), lerp(0.36, 0.2, k));
      } else if (p.state === 'layup') {
        const k = clamp(p.t / a.time, 0, 1); put(h * 0.24, p.y + lerp(1.05, 2.42, smooth(0.1, 0.85, k)), 0.34);
      } else if (p.state === 'dunk') {
        const k = clamp(p.t / a.time, 0, 1), up = smooth(0.02, 0.5, k); yaw += p.spin;
        if (a.level === 1) { const w = smooth(0.2, 0.82, k) * 2 * PI; put(h * 0.42, p.y + 1.62 + 0.72 * cos(w + PI) * -1 * up + (1 - up) * -0.5, 0.05 + 0.5 * sin(w) + 0.2 * smooth(0.8, 1, k)); }
        else put(a.two ? 0 : h * 0.26, p.y + lerp(1.0, 2.36, up), lerp(0.36, a.two ? -0.12 : 0.08, smooth(0.25, 0.6, k)) + 0.3 * smooth(0.7, 1, k));
        b.x = p.x + cos(yaw) * lx + sin(yaw) * lz; b.z = p.z - sin(yaw) * lx + cos(yaw) * lz; b.y = y;
        const s = smooth(0.8, 1, k); b.x = lerp(b.x, 0, s); b.z = lerp(b.z, 0, s); b.y = lerp(b.y, C.rim.y + 0.2, s); return;
      }
      b.x = p.x + cos(yaw) * lx + sin(yaw) * lz; b.z = p.z - sin(yaw) * lx + cos(yaw) * lz; b.y = y;
    }
  }

  SH.Game = Game; SH.STATS = STATS; SH.shotChance = shotChance; SH.math = { clamp, lerp, smooth, wrap };
  if (typeof module !== 'undefined') module.exports = { Game, STATS, shotChance, config: C };
})(typeof window !== 'undefined' ? window : globalThis);
