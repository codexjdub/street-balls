// Runs a whole side in three on three: where to stand, when to cut, who to help,
// when to pass. Like the solo opponent it only ever presses buttons.
(function (root) {
  const SH = root.SH = root.SH || {};
  const C = SH.config || require('./config.js'), { AI, LEVELS } = SH.AI ? SH : require('./ai.js');
  const { sin, cos, hypot, abs, min, max, atan2 } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, dist = (a, b) => hypot(a.x - b.x, a.z - b.z);

  // Places worth standing without the ball. in: for players who live near the rim; out: for shooters.
  const SPOTS = [[6.4, 2.1, 'out'], [-6.4, 2.1, 'out'], [5.3, 5.3, 'out'], [-5.3, 5.3, 'out'], [0, 7.5, 'out'], [3.1, 1.3, 'in'], [-3.1, 1.3, 'in'], [2.9, 3.9, 'mid'], [-2.9, 3.9, 'mid']];
  // What each player likes. near and far: rim or arc; cut: how often they dart to the rim; dish: how readily they pass; shoot: how much they fancy a jumper; lob: how much they like throwing one up; flash: how often a pass is a no-look.
  const TASTE = {
    tempo: { near: 0, far: 0.5, cut: 0.8, dish: 1, shoot: 1, lob: 1.1, flash: 0.35 }, sky: { near: 0.4, far: 0.2, cut: 1.7, dish: 0.9, shoot: 0.7, lob: 0.7, flash: 0.15 }, moose: { near: 1.3, far: -1, cut: 0.7, dish: 1.1, shoot: 0.35, lob: 0.5, flash: 0.04 },
    ghost: { near: 0.2, far: 0.1, cut: 1.5, dish: 1, shoot: 0.8, lob: 0.8, flash: 0.2 }, wonder: { near: 0.2, far: 0.3, cut: 1.2, dish: 1, shoot: 0.9, lob: 1, flash: 0.35 },
    echo: { near: 0, far: 0.4, cut: 1.1, dish: 1.2, shoot: 0.95, lob: 1, flash: 0.3 },
    breeze: { near: 0, far: 0.6, cut: 1, dish: 1, shoot: 1.1, lob: 0.9, flash: 0.2 }, dime: { near: 0, far: 0.4, cut: 0.9, dish: 1.6, shoot: 0.9, lob: 1.5, flash: 0.45 }, rain: { near: -0.7, far: 1.3, cut: 0.6, dish: 0.8, shoot: 1.7, lob: 0.7, flash: 0.1 },
  };

  const SHARE = 0.45; // how hard a team works to keep the shots even, in points per shot

  class Mate extends AI {
    constructor(i, level, seed) { super(i, level, seed); this.spot = null; this.spotT = 0; this.cutT = 1 + this.rnd() * 2; this.cutting = 0; this.eye = this.rnd() * 0.3; this.help = 0; this.throwing = 0; this.lob = this.flash = false; this.rim = null; this.crash = null; this.lag = { x: 0, z: 0, vx: 0, vz: 0 }; }
    get taste() { return TASTE[this.id] || TASTE.tempo; }

    play(g, dt) {
      const me = g.p[this.i], b = g.ball, o = this.out = { x: 0, z: 0, turbo: false, shoot: false, trick: false, gb: false, pass: false }; this.id = me.id;
      const foe = g.other(me); if (foe !== this.foe) { this.foe = foe; Object.assign(this.seen, { x: foe.x, z: foe.z, vx: foe.vx, vz: foe.vz }); }
      const k = min(1, dt / this.L.react); for (const q of ['x', 'z', 'vx', 'vz']) this.seen[q] += (foe[q] - this.seen[q]) * k;
      this.tapT = max(0, this.tapT - dt); this.planT -= dt; if (g.phase !== 'live') { this.plan = null; this.saw = null; this.hold = null; this.spot = null; this.cutting = 0; return o; }
      const held = b.mode === 'held' ? g.p[b.owner] : null, ours = held ? held.team === me.team : b.mode === 'pass' && b.from.team === me.team;
      if (!(b.mode === 'pass' && b.lob)) this.rim = null;
      if (held === me) { this.spot = null; this.cutting = 0; this.handle(g, me, foe, o, dt); }
      else if (this.kept = 0, b.mode === 'pass' && b.to === me.i) { if (b.lob) this.finish(g, me, b, o, dt); else this.meet(g, me, b, o); }
      else if (ours) this.roam(g, me, held || g.p[b.to], o, dt);
      else if (held || b.mode === 'pass') this.guard(g, me, foe, held, o, dt);
      else this.loose(g, me, b, o, dt);
      return o;
    }

    // ---------------------------------------------------------------- with the ball
    // Rough worth of a shot from here, in points.
    worth(g, p, open) {
      const r = hypot(p.x, p.z), t = TASTE[p.id] || TASTE.tempo, gap = clamp((open - 0.7) / 1.5, 0, 1); if (p.down) return 0;
      if (r < 3.4 && p.z > -0.3) return 0.55 + 0.4 * gap; const two = r > C.court.arc; const B = C.shot.base; let c = 0; for (let i = 1; i < B.length; i++) if (r <= B[i][0]) { c = B[i - 1][1] + (B[i][1] - B[i - 1][1]) * (r - B[i - 1][0]) / (B[i][0] - B[i - 1][0]); break; }
      return (c * g.touch(p) + 0.2 * this.L.sharp - 0.26 * (1 - gap)) * (two ? 1.6 : 1) * (0.7 + 0.3 * min(1.2, t.shoot));
    }
    // How far ahead of an even share of the shots somebody is, -1 to 1. Good teams keep everybody fed.
    ahead(g, p) { const T = g.p.filter(q => q.team === p.team), n = T.reduce((t, q) => t + q.tally.shots, 0) / T.length; return clamp((p.tally.shots - n) / (n + 1.5), -1, 1); }
    handle(g, me, foe, o, dt) {
      this.eye -= dt; this.kept = (this.kept || 0) + dt; const L = this.L;
      if (me.state === 'pass') { o.pass = this.lob; return; } // keep it down for a lob
      if (this.throwing > 0) { this.throwing -= dt; const q = g.p[this.mark]; if (me.state === 'move' && q) { const d = dist(me, q) || 1; o.x = (q.x - me.x) / d; o.z = (q.z - me.z) / d; o.turbo = this.flash; o.pass = me.aim === q.i && !me.prev.pass; if (o.pass) this.throwing = 0; return; } }
      if (me.state === 'move' && this.eye <= 0) {
        this.eye = 0.12 + L.react * (0.6 + this.rnd()); const r = hypot(me.x, me.z), space = g.open(me), mine = g.needClear ? 0 : this.worth(g, me, space) + (r < 5 && space > 1.6 ? 0.15 : 0) - SHARE * this.ahead(g, me), tight = (space < 1.35 ? 0.16 : 0) + clamp((this.kept - 1.6) * 0.1, 0, 0.3); let best = null, top = -9;
        for (const q of g.mates(me)) {
          const lane = g.lane(me, q), out = g.open(q), d = dist(me, q); if (q.down || !q.free || lane < 0.55 + d * 0.03 || d < 1.6 || d > 12.5) continue; let v = (this.worth(g, q, out) - SHARE * this.ahead(g, q)) * (0.55 + 0.45 * clamp((lane - 0.5) / 0.9, 0, 1));
          if (g.needClear) v = hypot(q.x, q.z) > C.court.arc + 0.2 ? 0.5 + min(out, 3) * 0.12 : 0; if (q.z < me.z && hypot(q.x, q.z) < 3.4 && out > 1.3) v += 0.2; if (v > top) { top = v; best = q; }
        }
        // Somebody with a clear run at the rim? Throw it up.
        if (!g.needClear && me.speed < 6.2) for (const q of g.mates(me)) {
          const odds = g.lobOdds(me, q), going = q.vx * -q.x + q.vz * -q.z > 1 || hypot(q.x, q.z) < 3.4; if (odds < 0.62 || (!going && this.rnd() < 0.6) || g.open(q) < 0.9) continue;
          if (this.rnd() < (odds - 0.45) * 0.7 * this.taste.lob * (0.35 + 0.65 * L.sharp) * (q.id === 'sky' ? 1.4 : 1) * (me.gb ? 1.6 : 1)) { this.mark = q.i; this.throwing = 0.35; this.lob = true; this.flash = this.rnd() < this.taste.flash * 0.5; return; }
        }
        const eager = this.taste.dish * (0.45 + 0.55 * L.sharp); if (best && !me.gb && top + tight * eager > mine + 0.12 / eager && this.rnd() < 0.5 * eager + tight) { this.mark = best.i; this.throwing = 0.35; this.lob = false; this.flash = me.turbo > 0.4 && this.rnd() < this.taste.flash * 0.6 * (0.3 + 0.7 * L.sharp); return; }
      }
      if (this.plan === 'pull' && this.taste.shoot < 0.6 && this.planT > 0 && this.rnd() < dt * 4) this.plan = 'drive'; if (this.taste.shoot > 1.4 && this.plan === 'drive' && hypot(me.x, me.z) > 6 && this.rnd() < dt * 0.9) { this.plan = 'pull'; this.side = 1; this.planT = 1; }
      this.attack(g, me, g.nearest(me), o, dt);
    }
    // Up for a lob: press as the ball gets there, the way a person would, and now and then spin first.
    finish(g, me, b, o, dt) {
      if (this.rim !== b.from) { this.rim = b.from; this.press = max(0.01, 0.05 + this.gauss() * this.L.aim * 1.5); this.show = this.rnd() < 0.22 * this.L.sharp * me.stats.dunk; }
      if (me.state === 'dunk') { if (this.show && me.t > 0.08) { this.show = false; o.trick = true; } if (b.T - b.t < this.press) o.shoot = true; }
    }
    meet(g, me, b, o) { const d = hypot(b.x - me.x, b.z - me.z); if (this.cutting > 0 || d < 1) { o.x = me.vx / 5; o.z = me.vz / 5; return; } o.x = (b.x - me.x) / d * 0.35; o.z = (b.z - me.z) / d * 0.35; } // step to it, or keep running

    // ---------------------------------------------------------------- without the ball
    roam(g, me, ball, o, dt) {
      this.plan = this.saw = this.hold = null; this.spotT -= dt; this.cutT -= dt * this.taste.cut; const mates = g.mates(me).filter(q => q !== ball), man = g.p.find(q => q.mark === me.i && q.team !== me.team) || g.nearest(me), r = hypot(me.x, me.z), br = hypot(ball.x, ball.z);
      if (this.cutting > 0) {
        this.cutting -= dt; const e = this.end; const d = this.go(me, e[0], e[1], o, 0.3); o.turbo = me.turbo > 0.1; if (d < 0.5 || g.needClear) { this.cutting = 0; this.spot = null; this.cutT = 2.2 + this.rnd() * 3; } return;
      }
      // Cut when the way to the rim is open, or their man has stopped paying attention.
      if (this.cutT <= 0 && !g.needClear && me.turbo > 0.3) {
        const behind = hypot(man.x, man.z) > r - 0.5, clear = !mates.some(q => hypot(q.x, q.z) < 2.8) && br > 3.6, far = dist(man, me) > 1.7;
        if (clear && r > 2.6 && (behind || far || this.rnd() < dt * 0.9)) { const s = me.x > ball.x ? 1 : -1; this.end = [s * 0.9, 0.75]; this.cutting = 1.7; return; } if (this.cutT < -3) this.cutT = 1;
      }
      const crowd = this.spot && br < 4.5 && hypot(this.spot[0] - ball.x, this.spot[1] - ball.z) < 2.3;
      if (!this.spot || this.spotT <= 0 || crowd) {
        let best = null, top = -9; const t = this.taste;
        for (const s of SPOTS) {
          const p = { x: s[0], z: s[1] }; if (g.needClear && s[2] === 'in') continue; let v = (s[2] === 'in' ? t.near : s[2] === 'out' ? t.far : 0.1) + this.rnd() * 0.5 - dist(p, me) * 0.09 + (s === this.spot && !crowd ? 0.35 : 0);
          const bd = dist(p, ball); v -= bd < 3.4 ? (3.4 - bd) * 0.8 : bd > 8.5 ? (bd - 8.5) * 0.4 : 0; for (const q of mates) { const w = q.want || q, d = min(dist(p, q), hypot(p.x - (w[0] ?? w.x), p.z - (w[1] ?? w.z))); if (d < 4) v -= (4 - d) * 0.6; } if (s[0] * ball.x < 0) v += 0.15;
          if (g.needClear && s[2] === 'out') v += 0.6; if (v > top) { top = v; best = s; }
        }
        this.spot = best; this.spotT = 1.8 + this.rnd() * 2.2;
      }
      me.want = this.spot; let x = this.spot[0], z = this.spot[1]; const near = g.nearest(me), gap = dist(near, me);
      if (gap < 1.5 && this.spot[2] !== 'in') { const a = (me.x - near.x) * 0.5, c = (me.z - near.z) * 0.5; x += a; z += c; } // drift off a tight man
      const d = this.go(me, x, z, o, 0.35); o.turbo = d > 4 && me.turbo > 0.5; if (d < 1.5) { o.x *= 0.7; o.z *= 0.7; }
    }

    // ---------------------------------------------------------------- defence
    guard(g, me, foe, held, o, dt) {
      const b = g.ball, L = this.L; if (held && me.mark === held.i && !this.lost(g, me, held)) { this.help = 0; return this.defend(g, me, held, o, dt); }
      if (held && me.mark !== held.i && this.helper(g, me, held)) { this.help += dt; if (this.help > 0.12 + L.react) { this.stop(g, me, held, o, dt); return; } } else this.help = max(0, this.help - dt * 2);
      if (held && me.mark === held.i) { this.help = 0; return this.defend(g, me, held, o, dt); }
      this.plan = this.hold = null; const m = g.p[me.mark] || foe, k = min(1, dt / L.react), s = this.lag; if (this.on !== m.i) { this.on = m.i; Object.assign(s, { x: m.x, z: m.z, vx: m.vx, vz: m.vz }); } for (const q of ['x', 'z', 'vx', 'vz']) s[q] += (m[q] - s[q]) * k;
      if (b.mode === 'pass' && b.lob) { // the two nearest get under it, and go up when it comes down
        const x = b.lob.x * 1.9, z = b.lob.z * 1.9, k = g.p.filter(q => q.team === me.team && !q.down).sort((p, q) => hypot(p.x - x, p.z - z) - hypot(q.x - x, q.z - z)).indexOf(me), left = b.T - b.t, d = hypot(me.x - x, me.z - z);
        if (this.rim !== b.from) { this.rim = b.from; this.leap = this.rnd() < L.block * 1.5 * me.stats.block; this.off = 0.3 + this.gauss() * L.react * 0.45; }
        if (k > 1 || b.t < L.react) return; if (me.state === 'move') this.go(me, x, z, o, 0.1); o.turbo = d > 0.6; if (k === 0 && this.leap && left < this.off && d < 1.3) { this.leap = false; o.shoot = true; } return;
      }
      if (b.mode === 'pass') { // jump the lane when it is close enough to matter
        const q = g.p[b.to], left = max(0, b.T - b.t), tx = q.x + q.vx * left, tz = q.z + q.vz * left, dx = tx - b.x, dz = tz - b.z, l = dx * dx + dz * dz || 1, u = clamp(((me.x - b.x) * dx + (me.z - b.z) * dz) / l, 0, 1), px = b.x + dx * u, pz = b.z + dz * u;
        if (hypot(px - me.x, pz - me.z) < 1.5 && u > 0.1 && b.t > L.react * 0.6 && this.lunge !== b.from) { if (this.rnd() < L.steal * 1.1) { this.go(me, px, pz, o, 0.05); o.turbo = true; if (hypot(b.x - me.x, b.z - me.z) < 1.5) this.tap(o, 'trick', 0.9); return; } this.lunge = b.from; }
        if (me.mark === q.i) { this.go(me, tx * 0.88, tz * 0.88, o, 0.1); o.turbo = true; return; }
      } else this.lunge = null;
      // Between your man and the rim, sliding towards the ball the further away your man is.
      const px = s.x + s.vx * 0.2, pz = s.z + s.vz * 0.2, bx = b.x, bz = b.z, md = hypot(px - bx, pz - bz), r = hypot(px, pz) || 1, sag = clamp((md - 3) / 6, 0, 0.42) * (r > 3.2 ? 1 : 0.35), gap = min(r * 0.45, L.gap * 0.8 + sag * 1.4);
      const x = px - px / r * gap, z = pz - pz / r * gap, w = sag * 0.55, d = this.go(me, x + (bx * 0.55 - x) * w, z + (bz * 0.55 - z) * w, o, 0.15); o.turbo = (d > 1.6 || hypot(me.x, me.z) > r + 0.2) && L.turbo > this.rnd() * 0.6;
      if (m.state === 'shoot') this.defend(g, me, m, o, dt);
    }
    // Has the player with the ball got past the one guarding them?
    lost(g, me, h) { const r = hypot(h.x, h.z), mr = hypot(me.x, me.z); return me.down || (r < 6 && mr > r + 0.25 && dist(me, h) > 0.8); }
    // Is it this player's job to step in? Only the closest to the rim, and only when the ball is loose on goal.
    helper(g, me, h) {
      const on = g.p.find(q => q.mark === h.i && q.team === me.team), r = hypot(h.x, h.z); if (r > 5.6 || (on && !this.lost(g, on, h) && !(r < 2.4 && h.state !== 'move'))) return false;
      let best = null, bd = 9e9; for (const q of g.p) if (q.team === me.team && q !== on && !q.down) { const d = hypot(q.x - h.x * 0.45, q.z - h.z * 0.45); if (d < bd) { bd = d; best = q; } } return best === me && bd < 4.2;
    }
    stop(g, me, h, o, dt) {
      const r = hypot(h.x, h.z) || 1, d = dist(me, h), up = h.state === 'dunk' || h.state === 'layup' || h.state === 'shoot'; this.go(me, h.x * max(0.3, 1 - 1 / r), h.z * max(0.3, 1 - 1 / r), o, 0.1); o.turbo = true;
      if (!up) this.saw = null; else if (!this.saw) this.saw = { t: 0, go: this.rnd() < this.L.block * 1.15, wait: this.L.react * (0.4 + this.rnd() * 0.7) }; if (this.saw) { this.saw.t += dt; if (this.saw.go && this.saw.t > this.saw.wait && d < 1.9) { this.saw.go = false; o.shoot = true; } }
      if (this.help > 0.9 && d < 1.6 && me.mark !== h.i) { const on = g.p.find(q => q.mark === h.i && q.team === me.team); if (on) { on.mark = me.mark; me.mark = h.i; this.help = 0; } } // got there: trade men
    }

    // ---------------------------------------------------------------- nobody's ball
    // Under your own side's miss: go up and put it back, if awake enough.
    boards(g, me, b, o, dt) {
      if (g.board !== me.team || !me.free || !g.waiting(me)) { if (g.board !== me.team) this.crash = null; return false; }
      if (!this.crash) this.crash = { go: this.rnd() < (0.25 + 0.5 * this.L.sharp) * me.stats.dunk * min(1.2, me.stats.board || 0.85) * 1.1, wait: this.L.react * (0.4 + this.rnd() * 0.8) }; if (b.shot && !b.shot.touched) return false;
      this.crash.wait -= dt; if (this.crash.go && this.crash.wait <= 0) { o.shoot = true; return true; } return false;
    }
    loose(g, me, b, o, dt) {
      if (this.boards(g, me, b, o, dt)) return; const shot = b.mode === 'flight' && b.shot, own = g.p.slice(me.team * g.size, me.team * g.size + g.size), t = min(0.6, max(0, b.y - 1) * 0.3), x = b.x + b.vx * t, z = b.z + b.vz * t, order = own.slice().sort((p, q) => hypot(p.x - x, p.z - z) / (p.stats.board || 1) + (p.down ? 9 : 0) - hypot(q.x - x, q.z - z) / (q.stats.board || 1) - (q.down ? 9 : 0)), k = order.indexOf(me); this.spot = null; this.cutting = 0;
      if (shot && !b.shot.touched) { // crash the boards; one attacker hangs back
        const mine = g.p[b.shot.by].team === me.team; if (mine && k === 2) { this.go(me, me.x > 0 ? 2.5 : -2.5, 7, o); return; }
        const a = atan2(g.p[b.shot.by].x, g.p[b.shot.by].z) + [0.3, -0.7, 1.1][k], R = [1.3, 1.7, 2.3][k]; const d = this.go(me, -sin(a) * R * 0.8, max(0.5, abs(cos(a)) * R), o, 0.15); o.turbo = d > 1.5; return;
      }
      if (k < 1 || (k === 1 && hypot(b.x - me.x, b.z - me.z) < 3.4)) return this.chase(g, me, g.nearest(me), b, o, dt);
      this.plan = this.hold = this.saw = null; const m = g.p[me.mark]; if (m) this.go(me, (m.x + b.x) * 0.45, (m.z + b.z) * 0.45, o, 0.5);
    }
  }

  class Team {
    constructor(team, level = 'baller', seed = 99, size = 3) { this.team = team; this.size = size; this.ai = Array.from({ length: size }, (_, k) => new Mate(team * size + k, level, seed + k * 131)); }
    // Buttons for all three, in player order. skip: the one a person is steering.
    think(g, dt, out, skip = -1) { for (const a of this.ai) if (a.i !== skip) out[a.i] = a.play(g, dt); return out; }
  }
  SH.Team = Team; if (typeof module !== 'undefined') module.exports = { Team, Mate, SPOTS, LEVELS };
})(typeof window !== 'undefined' ? window : globalThis);
