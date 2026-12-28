// The computer opponent. It only ever returns a set of buttons, so it plays by
// exactly the same rules as a person.
(function (root) {
  const SH = root.SH = root.SH || {};
  const C = SH.config || require('./config.js');
  const { sin, cos, hypot, abs, min, max, PI, atan2 } = Math;

  const LEVELS = {
    rookie: { react: 0.34, block: 0.182, steal: 0.12, trick: 0.45, aim: 0.13, sharp: 0.55, turbo: 0.45, gap: 1.7 },
    baller: { react: 0.2, block: 0.312, steal: 0.24, trick: 0.8, aim: 0.075, sharp: 0.8, turbo: 0.75, gap: 1.4 },
    legend: { react: 0.11, block: 0.455, steal: 0.34, trick: 1.15, aim: 0.045, sharp: 1, turbo: 1, gap: 1.25 },
  };

  class AI {
    constructor(i, level = 'baller', seed = 99) {
      this.i = i; this.L = LEVELS[level]; this.seed = seed; this.out = { x: 0, z: 0 };
      this.plan = null; this.planT = 0; this.seen = { x: 0, z: 0, vx: 0, vz: 0 }; this.tapT = 0; this.saw = null; this.stuck = 0; this.hold = null;
    }
    rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
    gauss() { return (this.rnd() + this.rnd() + this.rnd() - 1.5) * 1.15; }

    think(g, dt) {
      const me = g.p[this.i], foe = g.p[1 - this.i], b = g.ball, o = this.out = { x: 0, z: 0, turbo: false, shoot: false, trick: false, gb: false };
      // What it sees lags behind what is happening.
      const k = min(1, dt / this.L.react); for (const q of ['x', 'z', 'vx', 'vz']) this.seen[q] += (foe[q] - this.seen[q]) * k;
      this.tapT = max(0, this.tapT - dt); this.planT -= dt;
      if (g.phase !== 'live') { this.plan = null; this.saw = null; this.hold = null; return o; }
      if (g.has(me)) this.attack(g, me, foe, o, dt); else if (b.mode === 'held') this.defend(g, me, foe, o, dt); else this.chase(g, me, foe, b, o, dt);
      return o;
    }
    go(me, x, z, o, near = 0.12) { const dx = x - me.x, dz = z - me.z, d = hypot(dx, dz); if (d > near) { const m = min(1, d / 0.5); o.x = dx / d * m; o.z = dz / d * m; } return d; }
    tap(o, key, wait) { if (this.tapT > 0) return false; o[key] = true; this.tapT = wait; return true; }

    chase(g, me, foe, b, o, dt) {
      this.plan = null; this.hold = null; this.saw = null;
      let x = b.x, z = b.z;
      if (b.mode === 'flight' && b.shot) { // head for where a miss would come off
        const a = atan2(foe.x + b.vx * -0.4, foe.z + 1.2); x = sin(a) * 1.5; z = max(0.6, cos(a) * 1.5);
      } else { const t = min(0.7, max(0, b.y - 1) * 0.35 + this.L.react * 0.6); x += b.vx * t; z += b.vz * t; }
      const d = this.go(me, x, z, o, 0.05); o.turbo = d > 1.2 && this.L.turbo > this.rnd() * 0.9;
      const flat = hypot(b.x - me.x, b.z - me.z), live = !b.shot || b.shot.touched;
      if (me.free && live && flat < 0.8 && b.y > 2.35 && b.y < 3.35 && b.vy < 0.5 && this.rnd() < this.L.sharp * dt * 9) this.tap(o, 'shoot', 0.7);
    }

    defend(g, me, foe, o, dt) {
      this.plan = null; this.hold = null; const L = this.L, s = this.seen, r = hypot(s.x, s.z) || 1;
      const px = s.x + s.vx * 0.18, pz = s.z + s.vz * 0.18, pr = hypot(px, pz) || 1;
      let gap = r > 8 ? 2.1 : r > 6.7 ? L.gap + 0.25 : L.gap * 0.85; if (g.needClear) gap = max(gap, 1.6); gap = min(gap, pr * 0.55);
      const d = this.go(me, px - px / pr * gap, pz - pz / pr * gap, o, 0.1);
      const beaten = hypot(me.x, me.z) > r - 0.2; o.turbo = (d > 1.1 || beaten) && L.turbo > 0.3;
      const away = hypot(foe.x - me.x, foe.z - me.z);
      // Contest shots after a human-sized delay.
      const up = foe.state === 'shoot' || foe.state === 'dunk' || foe.state === 'layup';
      if (!up) this.saw = null; else if (!this.saw) this.saw = { t: 0, go: this.rnd() < L.block, wait: foe.state === 'shoot' ? C.shot.jumpAt + L.react * 0.7 + this.rnd() * 0.1 : L.react * 0.55 + abs(this.gauss()) * L.react * 0.7 };
      if (this.saw) {
        this.saw.t += dt; if (away > 1) { this.go(me, foe.x * 0.86, foe.z * 0.86, o); o.turbo = true; }
        if (this.saw.go && this.saw.t > this.saw.wait && away < 2) { this.saw.go = false; o.shoot = true; }
        return;
      }
      if (me.free && away < 1.25 && foe.y < 0.1 && this.rnd() < L.steal * dt * (foe.state === 'trick' ? 0.6 : 1.5) * (foe.speed < 0.6 ? 1.8 : 1) * (g.reads(me, foe) ? 1.4 : 1)) this.tap(o, 'trick', 0.9);
    }

    attack(g, me, foe, o, dt) {
      const L = this.L, r = hypot(me.x, me.z) || 0.01, fx = -me.x / r, fz = -me.z / r, sx = fz, sz = -fx; // s = my left
      const dx = foe.x - me.x, dz = foe.z - me.z, away = hypot(dx, dz), ahead = dx * fx + dz * fz, off = dx * sx + dz * sz;
      const blocked = ahead > 0 && ahead < 2 && abs(off) < 0.9 && !foe.down;
      const open = foe.down ? 5 : away * (ahead > -0.3 ? 1 : 1.5);
      if (me.state === 'shoot') { if (!this.hold) this.hold = C.shot.ideal + this.gauss() * L.aim; o.shoot = me.t < this.hold; return; }
      this.hold = null;
      if (me.state === 'dunk') { if (me.act.level < 1 && me.t > 0.12 && this.rnd() < L.sharp * dt * 2.2) this.tap(o, 'trick', 0.3); return; }
      if (me.state === 'trick' && me.act.kind === 'cross' && away < 2 && me.t > 0.1 && me.t < C.double.mid - 0.02 && this.rnd() < L.trick * dt * 1.8) { this.tapT = 0; this.tap(o, 'trick', 0.45); return; } // and back again
      if (me.state !== 'move') return;

      if (g.needClear) { // take it back past the arc, away from the defender
        const a = atan2(me.x, me.z), q = Math.max(-1.25, min(1.25, a + (off > 0 ? 0.35 : -0.35) * (blocked ? 0 : 1) * (away < 2 ? 1 : 0))), R = C.court.arc + 0.9;
        this.go(me, sin(q) * R, Math.max(2.5, cos(q) * R), o); o.turbo = L.turbo > 0.4 && away < 2.6;
        if (away < 1.2 && this.rnd() < L.trick * dt) this.tap(o, 'trick', 0.6); return;
      }
      if (me.meter >= 1 && !me.gb && this.rnd() < L.sharp * dt * 3) { this.tap(o, 'gb', 0.3); this.plan = 'drive'; this.planT = 4; }
      if (!this.plan || this.planT <= 0) {
        const q = this.rnd(); this.plan = me.gb || foe.down ? 'drive' : q < 0.42 ? 'drive' : q < 0.7 ? 'dance' : 'pull';
        this.planT = 0.9 + this.rnd() * 1.6; this.side = this.rnd() < 0.5 ? 1 : -1;
      }
      if (foe.down) this.plan = 'drive';
      const inDunk = r < (me.gb ? C.dunk.gbRange - 0.5 : C.dunk.turboRange - 0.25), canTurbo = me.turbo > 0.12 && L.turbo > 0.3;
      if (this.plan === 'drive') {
        let ax = fx, az = fz; if (blocked) { const w = off > 0 ? -1 : 1, k = 1.15 * (1 - abs(off) / 1.6); ax += sx * w * k; az += sz * w * k; }
        const n = hypot(ax, az) || 1; o.x = ax / n; o.z = az / n; o.turbo = canTurbo && (L.turbo > 0.6 || r < 5 || !blocked);
        this.stuck = blocked && away < 1.25 ? this.stuck + dt : max(0, this.stuck - dt);
        if (blocked && !me.gb && away > 0.8 && away < 1.9 && r > 1.5 && r < 3.4 && me.z > 0.4 && me.speed > 1.8 && this.rnd() < L.sharp * dt * 2.6) { const w = off > 0 ? -1 : 1; o.x = sx * w * 0.85 + fx * 0.5; o.z = sz * w * 0.85 + fz * 0.5; o.turbo = false; this.tap(o, 'shoot', 0.5); return; } // step around them
        if (inDunk && r > 0.7 && me.z > -0.2 && (!blocked || away > 1.5 || this.stuck > 0.5 || me.gb) && this.rnd() < dt * 9) { this.tap(o, 'shoot', 0.4); return; }
        if (blocked && away < 1.7 && this.rnd() < L.trick * dt * 3.2) { const w = off > 0 ? -1 : 1; if (this.rnd() < 0.7) { o.x = sx * w; o.z = sz * w; } this.tap(o, 'trick', 0.45); return; }
        if (this.stuck > 1.1) { this.stuck = 0; this.plan = this.rnd() < 0.5 ? 'pull' : 'dance'; this.planT = 1; }
      } else if (this.plan === 'dance') {
        o.x = sx * this.side * 0.7 + fx * 0.25; o.z = sz * this.side * 0.7 + fz * 0.25;
        if (this.rnd() < L.trick * dt * 3.4) { const q = this.rnd(); if (q < 0.3) { o.x = o.z = 0; } else if (q < 0.45) { o.x = -fx; o.z = -fz; } else { this.side *= -1; o.x = sx * this.side; o.z = sz * this.side; } this.tap(o, 'trick', 0.42); }
        if (open > 2.3 && r < 7.6 && this.rnd() < dt * 2) this.tap(o, 'shoot', 0.5);
      } else { // pull up
        const want = this.side > 0 ? 7.0 : 4.6; const a = atan2(me.x, me.z) + this.side * 0.25; this.go(me, sin(a) * want, Math.max(1, cos(a) * want), o); o.turbo = away < 1.6 && canTurbo;
        if (r > 2.4 && r < 6.6 && away < 1.6 && this.rnd() < L.sharp * (this.taste ? this.taste.shoot : 1) * dt * 0.7) { o.x = -fx; o.z = -fz; o.turbo = false; this.tap(o, 'shoot', 0.5); return; } // no room: lean away from them
        if (r < 7.9 && (open > 1.75 || this.planT < 0.15) && this.rnd() < dt * 5) { o.x = o.z = 0; this.tap(o, 'shoot', 0.5); }
      }
    }
  }
  SH.AI = AI; SH.LEVELS = LEVELS;
  if (typeof module !== 'undefined') module.exports = { AI, LEVELS };
})(typeof window !== 'undefined' ? window : globalThis);
