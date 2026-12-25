// Moves the characters. Nothing here is a canned clip: each frame picks where
// hands, feet, hips and chest want to be, from what the player is doing, and
// the skeleton solver does the rest. Local space: +x is the player's left,
// +z is ahead, feet at y=0.
(function () {
  const SH = window.SH, T = THREE, R = SH.rig, O = R.OFF, C = SH.config;
  const { sin, cos, abs, min, max, PI, hypot, exp, sqrt } = Math, { clamp, lerp, smooth } = SH.math;
  const set = (p, k, x, y, z) => { const o = O[k]; p[o] = x; p[o + 1] = y; p[o + 2] = z; };
  const BALL = C.ballR + 0.017, PALM = 0.115, TAU = PI * 2;
  const damp = (rate, dt) => 1 - exp(-rate * dt);
  const ARMS = [O.aLt, O.lLt], LEGS = [O.lLt, O.curl];

  class Animator {
    constructor(body, player) {
      this.body = body; this.p = player; this.cur = R.pose({ pel: [0, 0.96, 0] }); this.tgt = R.pose(); this.stride = 0; this.time = player.i * 3.7; this.world = new T.Matrix4(); this.inv = new T.Matrix4();
      this.hem = new T.Vector3(); this.hemV = new T.Vector3(); this.tails = [0, 1, 2].map(i => ({ p: new T.Vector3(0, 1.4 - i * 0.13, -0.1), v: new T.Vector3() })); this.fresh = true; this.v1 = new T.Vector3(); this.v2 = new T.Vector3(); this.ball = new T.Vector3(); this.held = new T.Vector3(); this.lastV = [0, 0]; this.acc = [0, 0]; this.lean = [0, 0]; this.mood = null;
    }
    snap() { this.fresh = true; }

    // Put a hand on the ball: n is the way the palm faces, d the way the fingers point.
    grip(c, b, n, d, curl = 0.45) {
      const p = this.tgt, nl = hypot(...n), dl = hypot(...d), pel = O.pel; for (let i = 0; i < 3; i++) { n[i] /= nl; d[i] /= dl; }
      set(p, `a${c}t`, b.x - n[0] * BALL - d[0] * PALM - p[pel], b.y - n[1] * BALL - d[1] * PALM - p[pel + 1], b.z - n[2] * BALL - d[2] * PALM - p[pel + 2]);
      set(p, `a${c}n`, ...n); set(p, `a${c}d`, ...d); p[O.curl + (c === 'L' ? 0 : 1)] = curl;
    }
    arm(c, to, pole, n, d = [0, 0, 0], curl = 0.4) { const p = this.tgt, s = c === 'L' ? 1 : -1; set(p, `a${c}t`, s * to[0], to[1], to[2]); set(p, `a${c}p`, s * pole[0], pole[1], pole[2]); set(p, `a${c}n`, s * n[0], n[1], n[2]); set(p, `a${c}d`, s * d[0], d[1], d[2]); p[O.curl + (c === 'L' ? 0 : 1)] = curl; }
    leg(c, to, pole, dir) { const p = this.tgt, s = c === 'L' ? 1 : -1; set(p, `l${c}t`, s * to[0], to[1], to[2]); set(p, `l${c}p`, s * pole[0], pole[1], pole[2]); set(p, `l${c}d`, s * dir[0], dir[1], dir[2]); }
    twist(sho, hip) { set(this.tgt, 'sho', cos(sho), 0, sin(sho)); set(this.tgt, 'hip', cos(hip), 0, sin(hip)); }

    // Walking, running and sliding in any direction relative to where the chest faces.
    locomotion(lx, lz, sp, o) {
      const p = this.tgt, run = smooth(1.2, 4.6, sp), f = 0.95 + 0.215 * sp, duty = lerp(0.62, 0.37, run), travel = min(1.05, sp * duty / f), ux = sp > 0.05 ? lx / sp : 0, uz = sp > 0.05 ? lz / sp : 1, fwd = max(0, uz), go = smooth(0.15, 0.7, sp);
      this.f = f; const wide = lerp(o.wide, 0.1, run * fwd), foot = [0, 0];
      for (let i = 0; i < 2; i++) {
        const c = i ? 'R' : 'L', s = i ? -1 : 1; let ph = (this.stride + i * 0.5) % 1, off, lift = 0, pitch = 0;
        if (ph < duty) { const k = ph / duty; off = 0.5 - k; pitch = -0.7 * smooth(0.72, 1, k) * run * fwd; } else { const k = (ph - duty) / (1 - duty); off = -0.5 + smooth(0, 1, k); lift = sin(PI * k) ** 0.8 * lerp(0.07, 0.17, run) + (sin(PI * min(1, k * 1.5)) * 0.24 * run * fwd * (k < 0.667 ? 1 : 0)); pitch = (-1.15 * sin(PI * min(1, k * 1.25)) * (k < 0.8 ? 1 : 0) + 0.35 * smooth(0.75, 1, k)) * run * fwd; }
        off *= travel * go; lift *= go; foot[i] = travel ? off / travel : 0; const lead = o.split * s;
        set(p, `l${c}t`, s * wide + ux * off, 0.105 + lift + 0.15 * max(0, -pitch) * go, uz * off + 0.02 + lead * (1 - go) + 0.06 * run * fwd); set(p, `l${c}p`, s * lerp(0.35, 0.1, run * fwd), 0, 1); set(p, `l${c}d`, s * lerp(0.32, 0.08, run), pitch * go, 1);
      }
      const bob = cos(this.stride * 2 * TAU + 0.6) * 0.028 * go;
      set(p, 'pel', 0, lerp(o.high, 0.93, run) + bob + (1 - go) * 0.006 * sin(this.time * 2.4), 0); this.foot = foot; this.run = run;
      const tw = (foot[0] - foot[1]) * 0.3 * go; this.twist(o.turn * (1 - run) - tw * (0.5 + run * 0.6), tw * 0.45);
      set(p, 'neck', this.lean[0], 0.55, lerp(o.lean, 0.1, run) + this.lean[1]); set(p, 'hu', 0, 1, 0.02);
    }

    update(g, dt, world) {
      const p = this.p, b = g.ball, foe = g.other(p), has = g.has(p), t = this.tgt, c = p.hand > 0 ? 'L' : 'R', off = p.hand > 0 ? 'R' : 'L', a = p.act || {}, yaw = p.face + p.spin;
      this.time += dt; const cy = cos(yaw), sy = sin(yaw), W = this.world.makeRotationY(yaw).setPosition(p.x, p.y, p.z); this.inv.copy(W).invert();
      const lx = p.vx * cy - p.vz * sy, lz = p.vx * sy + p.vz * cy, sp = hypot(lx, lz), k0 = damp(9, dt);
      const ax = dt ? (p.vx - this.lastV[0]) / dt : 0, az = dt ? (p.vz - this.lastV[1]) / dt : 0; this.lastV = [p.vx, p.vz]; const lax = ax * cy - az * sy, laz = ax * sy + az * cy;
      this.lean[0] += (clamp(lx * 0.012 + lax * 0.006, -0.16, 0.16) - this.lean[0]) * k0; this.lean[1] += (clamp(lz * 0.026 + laz * 0.007, -0.16, 0.24) - this.lean[1]) * k0;
      const ball = this.ball.set(b.x, b.y, b.z).applyMatrix4(this.inv), foeL = this.v1.set(foe.x, foe.y + 1.5, foe.z).applyMatrix4(this.inv);
      let torso = 14, legs = 30, arms = 20, yell = false; const live = g.phase === 'live', guard = live && !has && b.mode === 'held';

      this.locomotion(lx, lz, sp, guard ? { wide: 0.34, split: 0.05, high: 0.83, lean: 0.24, turn: 0 } : has && live ? { wide: 0.24, split: 0.13 * -p.hand, high: 0.87, lean: 0.2, turn: 0.3 * -p.hand } : { wide: 0.19, split: 0.04, high: 0.96, lean: 0.06, turn: 0 });
      this.stride = (this.stride + (sp > 0.25 ? this.f * dt : 0)) % 1;
      const look = has ? (guard ? foeL : this.v2.set(-p.x, 2.6, -p.z).set(...this.toLocal(0, 2.6, 0))) : ball; // eyes
      this.gaze(has && live ? (sp > 2 ? look : foeL) : look, 0.75);
      // free arms swing with the legs
      for (const q of ['L', 'R']) { const w = this.foot[q === 'L' ? 1 : 0] * this.run, i = sin(this.time * 1.9 + (q === 'L' ? 0 : 2)) * 0.012; this.arm(q, [lerp(0.33, 0.27, this.run), lerp(0.1, 0.27, this.run) + abs(w) * 0.1 + i, 0.12 + w * 0.62], [0.5, -0.25, -1], [-1, -0.2, 0.1], [-0.1, -0.1, 0.35], 0.75); }

      if (g.phase === 'check') this.check(p, has, ball);
      else if (p.state === 'move') {
        if (has) { this.dribble(c, off, ball, foeL, sp); arms = 34; }
        else if (guard) this.guard(foeL, ball);
        else if (live) { const d = hypot(ball.x, ball.z); if (d < 1.8) this.reach(ball, 0.6 * smooth(1.8, 0.6, d)); }
      } else if (p.state === 'trick') { this.trick(p, a, ball, foeL, c, off); arms = 36; torso = 18; }
      else if (p.state === 'shoot') { this.shoot(p, a, ball, c, off); arms = 26; }
      else if (p.state === 'follow') { this.follow(p, a, c, off); arms = 24; }
      else if (p.state === 'layup') { this.layup(p, a, ball, c, off); arms = 26; torso = 16; }
      else if (p.state === 'dunk') { this.dunk(p, a, ball, c, off); arms = 30; torso = 16; legs = 14; yell = p.t / a.time > 0.45; }
      else if (p.state === 'hang') { this.hang(p, a, c, off); arms = 40; legs = 9; torso = 10; yell = true; }
      else if (p.state === 'block') { this.block(p, ball); arms = 24; legs = 14; yell = p.y > 0.2; }
      else if (p.state === 'steal') { this.steal(p, ball); arms = 30; }
      else if (p.state === 'stumble') { this.stumble(p, a); torso = 11; legs = 16; arms = 13; yell = true; }
      else if (p.state === 'fall') { this.fall(p, a); torso = 10; legs = 10; arms = 12; yell = p.t < 1; }
      else if (p.state === 'frozen') { this.frozen(p, a); yell = true; }
      if ((g.phase === 'scored' || g.phase === 'over') && p.state === 'move') { yell = this.react(p, g) || yell; torso = 8; arms = 10; }
      if (p.gb && has) yell = true;

      // Chase the targets, so nothing ever snaps.
      const cur = this.cur, kt = this.fresh ? 1 : damp(torso, dt), ka = this.fresh ? 1 : damp(arms, dt), kl = this.fresh ? 1 : damp(legs, dt);
      for (let i = 0; i < R.SIZE; i++) cur[i] += (t[i] - cur[i]) * (i >= LEGS[0] && i < LEGS[1] ? kl : i >= ARMS[0] && i < ARMS[1] ? ka : i >= O.curl ? ka : kt);
      this.body.face(yell); this.cloth(dt, lx, lz, p); this.body.draw(cur, W, this.body.soft);
      // Where a held ball touches the hand after the arm has done its best.
      this.gripped = has && g.phase !== 'check' && ['shoot', 'layup', 'dunk'].includes(p.state) && p.t > 0.12;
      if (this.gripped) { const f = this.body.frames[R.B['hand' + c]], n = this.v1.setFromMatrixColumn(f, 2), d = this.v2.setFromMatrixColumn(f, 1); this.held.setFromMatrixPosition(f).addScaledVector(d, PALM).addScaledVector(n, BALL).applyMatrix4(W); }
      this.fresh = false;
    }
    toLocal(x, y, z) { const q = this.v2.set(x, y, z).applyMatrix4(this.inv); return [q.x, q.y, q.z]; }
    gaze(at, amount) { const y = 1.62, x = clamp(at.x, -3, 3), z = at.z, d = hypot(x, z) || 1, a = clamp(Math.atan2(x, z), -1.1, 1.1) * amount, up = clamp((at.y - y) / max(1, d), -0.45, 0.6); set(this.tgt, 'hd', sin(a), up, cos(a)); this.body.look.value.set(clamp(Math.atan2(x, z) * 0.35, -0.22, 0.22), clamp(up * 0.3, -0.12, 0.12)); }

    // ---------------------------------------------------------------- moves
    check(p, has, ball) {
      if (!has) { this.guard(this.v1, ball); return; }
      this.grip('L', ball, [-1, 0.05, 0.1], [0.15, 0.35, 0.9], 0.35); this.grip('R', ball, [1, 0.05, 0.1], [-0.15, 0.35, 0.9], 0.35); set(this.tgt, 'aLp', 0.9, -0.6, -0.5); set(this.tgt, 'aRp', -0.9, -0.6, -0.5);
    }
    dribble(c, off, ball, foe, sp) {
      const s = c === 'L' ? 1 : -1, y = max(ball.y, 0.66 + sp * 0.012), w = smooth(0.45, 0.8, ball.y);
      this.grip(c, { x: ball.x, y, z: ball.z - 0.02 }, [-0.12 * s, -1, 0.12], [-0.1 * s, -0.25 - 0.25 * (1 - w), 0.9], 0.4); set(this.tgt, `a${c}p`, s * 0.7, 0.15, -0.9);
      // the other arm keeps the defender off
      if (this.run < 0.8) { const r = 1 - this.run; this.arm(off, [lerp(0.27, 0.42, r), lerp(0.27, 0.34, r), lerp(0.1, 0.38, r)], [0.9, -0.3, -0.5], [-0.1, -0.7, 0.6], [-0.4, 0.2, 0.5], 0.45); }
      const o = O.pel; this.tgt[o + 1] -= 0.02 * w * (1 - this.run);
    }
    guard(foe, ball) {
      const side = ball.x > 0 ? 'L' : 'R', o = side === 'L' ? 'R' : 'L', i = sin(this.time * 5) * 0.03, k = 1 - 0.7 * this.run;
      this.arm(side, [0.5 + 0.1 * k, 0.3 + i, 0.42], [0.7, -0.7, -0.5], [-0.2, -0.2, 1], [0.3, 0.75, 0.3], 0.2); this.arm(o, [0.62 * k + 0.2, 0.02 - i, 0.34], [0.8, -0.3, -0.6], [-0.3, 0.5, 0.8], [0.5, -0.2, 0.5], 0.25);
    }
    reach(ball, k) { for (const c of ['L', 'R']) { const s = c === 'L' ? 1 : -1, o = O[`a${c}t`], p = this.tgt, e = O.pel; for (let i = 0; i < 3; i++) p[o + i] = lerp(p[o + i], [ball.x + s * 0.13, ball.y, ball.z - 0.12][i] - p[e + i], k); set(p, `a${c}n`, -s, 0, 0.3); } if (ball.y < 0.6 && k > 0.2) { this.tgt[O.pel + 1] -= 0.2 * k; this.tgt[O.neck + 2] += 0.2 * k; } }
    trick(p, a, ball, foe, c, off) {
      const k = p.t / a.time, t = this.tgt, dip = sin(PI * clamp(k * 1.1, 0, 1)), from = a.from > 0 ? 'L' : 'R', to = a.to > 0 ? 'L' : 'R', d = a.to - a.from;
      t[O.pel + 1] = 0.9 - 0.16 * dip; t[O.neck] += -0.1 * (a.to || 0) * dip; t[O.neck + 2] = 0.17 + 0.14 * dip; const now = k < 0.5 ? from : to, idle = now === 'L' ? 'R' : 'L', s = now === 'L' ? 1 : -1;
      if (a.kind === 'dome') {
        const push = smooth(0.0, 0.18, k) * (1 - smooth(0.7, 1, k)); t[O.pel + 1] = 0.94; for (const q of ['L', 'R']) this.arm(q, [0.16, 0.42 + 0.1 * push, 0.34 + 0.24 * push], [0.9, -0.5, -0.4], [-0.35, 0.1, 1], [0, 0.6, 0.5], 0.25); if (k > 0.75) this.reach(ball, smooth(0.75, 0.95, k)); return;
      }
      const y = max(ball.y, 0.6); this.grip(now, { x: ball.x, y, z: ball.z }, a.kind === 'behind' ? [-0.7 * s, -0.7, 0.2] : [-0.55 * s, -0.8, 0.1], a.kind === 'behind' ? [0.2 * s, -0.8, -0.3] : [-0.2 * s, -0.5, 0.8], 0.4); set(t, `a${now}p`, s * 0.8, 0.2, -0.8);
      if (d && a.kind !== 'spin') this.arm(idle, [0.4, 0.05, a.kind === 'behind' ? 0.05 : 0.36], [0.8, 0, -0.7], [-0.6, -0.7, 0.2], [0, -0.3, 0.7], 0.35); else this.arm(idle, [0.44, 0.36, 0.3], [0.9, -0.3, -0.5], [-0.1, -0.6, 0.7], [-0.3, 0.2, 0.5], 0.45);
      if (a.kind === 'legs') { this.leg(from, [0.26, 0.105, -0.36], [0.3, 0, 1], [0.3, -0.25, 1]); this.leg(to, [0.22, 0.105, 0.42], [0.35, 0, 1], [0.2, 0, 1]); }
      else if (a.kind === 'stepback') { const q = smooth(0.1, 0.5, k); this.leg('L', [0.24, 0.105 + 0.12 * sin(PI * q), 0.35 - 0.3 * q], [0.3, 0, 1], [0.2, -0.2, 1]); this.leg('R', [0.24, 0.105, 0.3 - 0.45 * q], [0.3, 0, 1], [0.2, -0.3, 1]); t[O.neck + 2] = 0.05; }
      else if (a.kind === 'spin') { const lf = a.dir > 0 ? 'R' : 'L', o = lf === 'L' ? 'R' : 'L'; this.leg(lf, [0.24, 0.13 + 0.12 * dip, -0.2], [0.4, 0, 1], [0.4, -0.5, 1]); this.leg(o, [0.12, 0.105, 0.06], [0.3, 0, 1], [0.2, -0.1, 1]); }
      else { const lead = a.dir > 0 ? 'L' : 'R', o = lead === 'L' ? 'R' : 'L', q = smooth(0, 0.6, k); this.leg(lead, [0.22 + 0.26 * q, 0.105 + 0.08 * sin(PI * q), 0.16], [0.6, 0, 1], [0.35, 0, 1]); this.leg(o, [0.32, 0.105, -0.16], [0.5, 0, 1], [0.2, -0.35, 1]); this.twist(0.3 * a.dir * (k < 0.5 ? -1 : 1), 0.1 * a.dir); }
    }
    shoot(p, a, ball, c, off) {
      const k = smooth(0, C.shot.jumpAt, p.t), up = smooth(0, 0.25, p.y), s = c === 'L' ? 1 : -1, t = this.tgt; t[O.pel + 1] = lerp(0.97 - 0.16 * sin(PI * min(1, p.t / (C.shot.jumpAt + 0.02))), 1.03, up); set(t, 'neck', 0, 0.56, lerp(0.14, 0.0, k)); this.twist(-0.22 * s * k, -0.1 * s);
      const h = lerp(1, 0, k); this.grip(c, ball, [-0.25 * s * h, lerp(0.1, 0.75, k), lerp(0.4, 0.7, k)], [-0.1 * s, lerp(0.5, 0.75, k), lerp(0.7, -0.35, k)], 0.3); set(t, `a${c}p`, s * 0.35, -0.7, 0.4 + 0.4 * k);
      this.grip(off, ball, [s, 0.1, 0.15], [0.1 * s, 0.85, 0.25], 0.25); set(t, `a${off}p`, -s * 0.9, -0.5, 0.2); this.legsAir(up, 0.05); this.gaze(this.v2.set(...this.toLocal(0, 3, 0)), 1);
    }
    legsAir(k, tuck) { if (k <= 0) return; const t = this.tgt; for (const c of ['L', 'R']) { const s = c === 'L' ? 1 : -1, o = O[`l${c}t`]; const q = [s * 0.13, 0.12 + tuck + (c === 'R' ? 0.06 : 0), -0.05 - tuck * 0.8 - (c === 'R' ? 0.06 : 0)]; for (let i = 0; i < 3; i++) t[o + i] = lerp(t[o + i], q[i], k); set(t, `l${c}d`, s * 0.1, -1.1 * k, 1); } }
    follow(p, a, c, off) {
      const s = c === 'L' ? 1 : -1, k = 1 - smooth(0.35, 0.7, p.t), up = smooth(0, 0.2, p.y); if (k > 0) { this.arm(c, [0.17, 0.4 + 0.62 * k, 0.34 + 0.05 * k], [0.4, -0.6, 0.4], [0, -0.95, -0.3], [0, -0.5 * k, 0.9], 0.45); this.arm(off, [0.24, 0.3 + 0.45 * k, 0.32], [0.9, -0.4, 0], [-0.9, 0, 0.3], [0, 0.6, 0.3], 0.3); }
      this.tgt[O.pel + 1] = lerp(0.9, 1.02, up); set(this.tgt, 'neck', 0, 0.56, 0.03); this.legsAir(up, 0.02); this.gaze(this.v2.set(...this.toLocal(0, 3, 0)), 1); void s;
    }
    layup(p, a, ball, c, off) {
      const k = p.t / a.time, s = c === 'L' ? 1 : -1, t = this.tgt, up = smooth(0.05, 0.3, k); t[O.pel + 1] = lerp(0.9, 1.05, up); set(t, 'neck', 0, 0.56, 0.08); this.twist(0.35 * s * up, 0.1 * s);
      this.grip(c, ball, [0, lerp(-0.2, 0.95, up), lerp(1, 0.3, up)], [0, lerp(0.3, 0.45, up), 0.8], 0.3); set(t, `a${c}p`, s * 0.5, -0.5, 0.7); this.arm(off, [0.36, 0.28, 0.3], [0.9, -0.3, -0.4], [-0.3, -0.5, 0.8], [-0.2, 0.4, 0.5], 0.5);
      this.leg(c, [0.13, 0.62 * up + 0.105, 0.2], [0.2, 0.3, 1], [0.05, -0.5, 1]); this.leg(off, [0.12, 0.13, -0.18 * up], [0.1, 0, 1], [0.05, -1.4, 1]); this.gaze(this.v2.set(...this.toLocal(0, 3.1, 0)), 1);
    }
    dunk(p, a, ball, c, off) {
      const k = p.t / a.time, s = c === 'L' ? 1 : -1, t = this.tgt, up = smooth(0.02, 0.3, k), slam = smooth(0.78, 1, k), two = a.two && a.level !== 1;
      t[O.pel + 1] = lerp(0.88, 1.0, up); t[O.pel + 2] = 0.12 * slam; set(t, 'neck', 0.04 * s * up, 0.55, lerp(0.16, -0.04, up) + 0.34 * slam); set(t, 'sho', cos(0.4), two ? 0 : 0.3 * s * up, sin((two ? 0 : 0.32) * s * (slam * 2 - 1) * up)); set(t, 'hip', 1, 0, -0.15 * s * up);
      const n = [0, lerp(0.1, -0.35, up) - 0.7 * slam, lerp(0.7, 0.95, up)], d = [-0.05 * s, lerp(0.4, 0.95, up) - 0.7 * slam, 0.3 + 0.3 * slam];
      if (a.level === 1) { n[1] = -0.2; n[2] = 0.8; d[1] = ball.y > 1.7 ? 0.9 : -0.5; }
      if (two) { this.grip('L', ball, [-0.75, n[1], 0.55], [0.1, d[1], d[2]], 0.35); this.grip('R', ball, [0.75, n[1], 0.55], [-0.1, d[1], d[2]], 0.35); set(t, 'aLp', 1, -0.1, -0.4); set(t, 'aRp', -1, -0.1, -0.4); }
      else { this.grip(c, ball, n, d, 0.6); set(t, `a${c}p`, s * 0.8, -0.2, -0.6); this.arm(off, [0.6, 0.22 + 0.12 * up, 0.12 - 0.2 * slam], [0.2, -0.7, -0.6], [0.1, -1, 0.2], [0.4, 0, 0.3], 0.45); }
      const style = a.level >= 2 ? 1 : 0; // legs: one knee driving, or both tucked
      this.leg(off, [0.17 + 0.05 * style, lerp(0.12, 0.6, up), 0.12 - 0.1 * style], [0.22, 0.3, 1], [0.05, -0.8, 0.7]); this.leg(c, [0.16 + 0.1 * style, lerp(0.12, 0.3 + 0.22 * style, up), -0.42 * up], [0.25, -0.1, 1], [0.05, -1.3, 0.4]); this.gaze(this.v2.set(...this.toLocal(0, 3.05, 0)), 1);
    }
    hang(p, a, c, off) {
      const s = c === 'L' ? 1 : -1, t = this.tgt; if (p.t < C.dunk.hang) {
        const r = this.toLocal(0, C.rim.y + 0.03, 0), L = hypot(r[0], r[2]) || 1, w = sin(p.t * 11) * 0.5 + 0.5; r[0] -= r[0] / L * C.rim.r; r[2] -= r[2] / L * C.rim.r;
        set(t, 'pel', r[0] * 0.4, 0.98, r[2] * 0.35 - 0.05 + 0.08 * w); set(t, 'neck', r[0] * 0.15, 0.55, 0.1); this.twist(0, 0);
        for (const q of a.level === 1 ? [c] : ['L', 'R']) { const u = q === 'L' ? 1 : -1, o = O.pel; set(t, `a${q}t`, r[0] + u * 0.12 - t[o], r[1] - t[o + 1] + 0.01, r[2] - 0.06 - t[o + 2]); set(t, `a${q}p`, u, -0.4, 0); set(t, `a${q}n`, 0, -0.7, 0.7); set(t, `a${q}d`, 0, 0.75, 0.8); t[O.curl + (q === 'L' ? 0 : 1)] = 1.4; }
        this.leg('L', [0.2, 0.42 + 0.1 * w, 0.18 * w], [0.3, 0.2, 1], [0.1, -1, 0.7]); this.leg('R', [0.2, 0.36 + 0.1 * w, -0.12 + 0.2 * w], [0.3, 0.2, 1], [0.1, -1, 0.7]);
      } else { t[O.pel + 1] = 0.96; for (const q of ['L', 'R']) this.arm(q, [0.62, 0.42, 0.05], [0.3, -0.6, -0.7], [0, -1, 0.2], [0.4, 0, 0.2], 0.4); this.leg('L', [0.2, 0.16, 0.12], [0.3, 0, 1], [0.1, -0.7, 1]); this.leg('R', [0.2, 0.2, -0.08], [0.3, 0, 1], [0.1, -0.7, 1]); }
    }
    block(p, ball) {
      const c = ball.x > 0 ? 'L' : 'R', o = c === 'L' ? 'R' : 'L', up = smooth(0, 0.35, p.y), t = this.tgt; t[O.pel + 1] = lerp(0.8, 1.04, up); set(t, 'neck', 0, 0.57, lerp(0.15, -0.02, up)); set(t, 'sho', 1, (c === 'L' ? 0.4 : -0.4) * up, 0.1);
      this.arm(c, [lerp(0.35, 0.2, up), lerp(0.4, 1.16, up), 0.26], [0.7, -0.1, -0.3], [-0.1, -0.1, 1], [-0.05, 0.9, 0.2], 0.12); this.arm(o, [0.5, lerp(0.2, 0.5, up), 0.22], [0.5, -0.6, -0.5], [-0.2, -0.3, 1], [0.3, 0.5, 0.3], 0.25);
      if (up > 0) { this.leg('L', [0.2, 0.14 + 0.12 * up, -0.2 * up], [0.3, 0, 1], [0.15, -1 * up, 1]); this.leg('R', [0.2, 0.13, 0.05], [0.3, 0, 1], [0.15, -0.9 * up, 1]); }
    }
    steal(p, ball) {
      const k = sin(PI * clamp(p.t / C.steal.time * 1.15, 0, 1)), t = this.tgt, c = ball.x > 0 ? 'L' : 'R', s = c === 'L' ? 1 : -1; t[O.pel + 1] = 0.86 - 0.14 * k; t[O.pel + 2] = 0.16 * k; set(t, 'neck', ball.x * 0.2 * k, 0.5, 0.22 + 0.22 * k); this.twist(0.5 * s * k, 0.15 * s * k);
      const e = O.pel; set(t, `a${c}t`, lerp(s * 0.3, clamp(ball.x, -0.6, 0.6), k) - t[e], clamp(ball.y, 0.45, 1) - t[e + 1], lerp(0.4, 0.75, k) - t[e + 2]); set(t, `a${c}p`, s * 0.8, 0, -0.6); set(t, `a${c}n`, -s * 0.8, -0.3, 0.3); set(t, `a${c}d`, 0, -0.1, 0.9);
      this.leg(c, [0.24, 0.105 + 0.05 * k, 0.45 * k], [0.3, 0, 1], [0.15, 0.1, 1]); this.leg(c === 'L' ? 'R' : 'L', [0.28, 0.105, -0.35 * k], [0.4, 0, 1], [0.3, -0.5 * k, 1]);
    }
    stumble(p, a) {
      const k = sin(PI * clamp(p.t / a.time, 0, 1)), q = this.time * 13, t = this.tgt, s = p.i ? 1 : -1; t[O.pel + 1] = 0.95 - 0.36 * k; t[O.pel] = 0.12 * s * k; set(t, 'neck', 0.24 * s * k, 0.5, -0.12 * k + 0.1 * sin(q * 0.5) * k); set(t, 'sho', 1, -0.35 * s * k, 0.2 * sin(q * 0.4));
      const lo = s > 0 ? 'L' : 'R', hi = s > 0 ? 'R' : 'L'; this.arm(lo, [0.62, 0.0 - 0.36 * k, -0.05], [0.6, 0.4, -0.6], [0, -1, 0], [0.5, -0.6, 0], 0.2); this.arm(hi, [0.6, 0.5 + 0.15 * sin(q) * k, 0.2], [0.3, -0.6, -0.6], [0, -0.2, 1], [0.3, 0.6, 0], 0.2);
      this.leg(lo, [0.42 * k + 0.16, 0.105, 0.1 + 0.12 * sin(q) * k], [0.7, 0.1, 1], [0.6, 0, 1]); this.leg(hi, [0.32 * k + 0.16, 0.105 + 0.12 * k * max(0, sin(q)), 0.3 * k], [0.4, 0.1, 1], [0.2, 0.35 * k, 1]);
    }
    fall(p, a) {
      const t = this.tgt, flat = a.why !== 'ankles', down = smooth(0, 0.3, p.t), rise = smooth(a.time - 0.5, a.time, p.t), k = down * (1 - rise);
      t[O.pel + 1] = lerp(0.92, 0.17, k) - 0.1 * sin(PI * rise) * 0; set(t, 'neck', 0.05, lerp(0.55, flat ? 0.2 : 0.42, k), lerp(0.1, flat ? -0.5 : -0.34, k)); set(t, 'hu', 0, 1, lerp(0, flat ? -0.8 : -0.25, k)); set(t, 'hd', 0, flat ? 0.6 * k : 0.1, 1); this.twist(0, 0);
      for (const c of ['L', 'R']) { const l = c === 'L'; this.arm(c, [lerp(0.4, flat ? 0.62 : 0.4, k), lerp(0.2, -0.07, k), lerp(0.2, flat ? -0.3 : -0.42, k)], [0.7, 0.3, -0.8], [0, -1, 0], [0.4, -0.05, -0.5], 0.15); this.leg(c, [lerp(0.2, l ? 0.36 : 0.27, k), 0.105 + k * (flat ? (p.t < 0.6 ? 0.45 : l ? 0.12 : 0.02) : l ? 0.0 : 0.04), k * (l ? 0.62 : 0.74)], [0.4, 1.2 * k, 1], [0.35, 1.1 * k, 1]); }
    }
    frozen(p, a) { const k = smooth(0, 0.12, p.t) * (1 - smooth(a.time - 0.2, a.time, p.t)), t = this.tgt, h = p.t > 0.25 ? 1 : 0; t[O.pel + 1] = 0.92; set(t, 'neck', 0, 0.56, 0.06 - 0.12 * k * h); set(t, 'hu', 0, 1, -0.4 * k * h); set(t, 'hd', 0, 0.5 * k, 1); for (const c of ['L', 'R']) this.arm(c, [0.3, 0.52 * k + 0.1, 0.32], [0.9, -0.5, -0.2], [-0.3, 0, -1], [-0.3, 0.7, 0], 0.4); }

    // After a basket.
    react(p, g) {
      const s = g.scorer, t = this.tgt, q = this.time, over = g.phase === 'over'; if (s === undefined) return false;
      if (s === p.i) {
        const kind = (p.score + p.tally.dunks) % 3; set(t, 'neck', 0, 0.56, 0.0); this.gaze(this.v2.set(0, 1.7, 5), 0);
        if (kind === 0 || over) { const b = abs(sin(q * 6)); for (const c of ['L', 'R']) this.arm(c, [0.42, 0.98 + 0.1 * b, 0.12], [1, 0.1, -0.3], [0, 0, 1], [0.1, 0.9, 0.1], 0.2); this.tgt[O.pel + 1] = 0.96 + 0.04 * b; }
        else if (kind === 1) for (const c of ['L', 'R']) this.arm(c, [0.44, 0.62, 0.12], [1, 0.1, -0.1], [-0.6, 0, -0.8], [-0.35, 0.9, 0], 1.4);
        else { this.arm('R', [0.26, 0.62 + 0.03 * sin(q * 12), 0.3], [0.8, -0.8, 0], [-0.6, 0, 0.6], [-0.1, 0.4, 0.7], 1.2); this.arm('L', [0.3, 0.0, 0.18], [1, 0, -0.7], [-1, 0, 0], [-0.4, -0.4, 0.3], 0.7); }
        return true;
      }
      if (p.i) for (const c of ['L', 'R']) this.arm(c, [0.16, 0.84, 0.03], [1, 0.35, 0.1], [-1, -0.3, 0], [-0.7, 0.5, -0.1], 0.5); else for (const c of ['L', 'R']) this.arm(c, [0.24, 0.03, 0.02], [1, 0.1, -0.6], [-0.8, -0.5, 0], [-0.5, -0.4, 0.2], 0.6);
      set(t, 'hd', 0.25 * sin(q * 2.2), -0.35, 1); set(t, 'neck', 0, 0.55, 0.12); return false;
    }

    // Jersey, chain and braids lag behind the body.
    cloth(dt, lx, lz, p) {
      const h = this.hem, v = this.hemV, soft = this.body.soft, n = max(1, Math.ceil(dt / 0.012)), d = dt / n; if (this.fresh) { h.set(0, 0, 0); v.set(0, 0, 0); }
      const tx = clamp(-lx * 0.05, -0.32, 0.32), tz = clamp(-lz * 0.05, -0.34, 0.26), flap = 0.05 * sin(this.time * 17) * this.run;
      for (let i = 0; i < n; i++) { v.x += ((tx - h.x) * 130 - v.x * 13) * d; v.z += ((tz + flap - h.z) * 130 - v.z * 13) * d; h.addScaledVector(v, d); }
      soft.hem.copy(h); soft.chain.set(h.x * 1.2, 0, max(-0.05, h.z * 0.6) + 0.1 * abs(h.x));
      if (!this.body.meshes.misc || this.body.frames.joints === undefined) return;
      const root = this.v1.copy(this.body.frames.joints.tail || this.v1.set(0, 1.6, -0.1)).applyMatrix4(this.world), hc = this.v2; const back = [-sin(p.face + p.spin), -cos(p.face + p.spin)];
      if (this.fresh) this.tails.forEach((q, i) => { q.p.set(root.x + back[0] * 0.03 * (i + 1), root.y - 0.13 * (i + 1), root.z + back[1] * 0.03 * (i + 1)); q.v.set(0, 0, 0); });
      for (let s = 0; s < n; s++) {
        let up = root; this.tails.forEach((q, i) => {
          q.v.y -= 13 * d; const k = 7 * d; q.v.x += (p.vx * 0.72 - q.v.x) * k; q.v.y += (0 - q.v.y) * k * 0.6; q.v.z += (p.vz * 0.72 - q.v.z) * k; hc.copy(q.p); q.p.addScaledVector(q.v, d);
          const out = (q.p.x - p.x) * back[0] + (q.p.z - p.z) * back[1], want = 0.13 + 0.02 * i - (this.cur[O.neck + 2] - 0.02) * (1 - i * 0.22); if (out < want) { q.p.x += back[0] * (want - out); q.p.z += back[1] * (want - out); }
          q.p.sub(up).setLength(0.13).add(up); q.v.copy(q.p).sub(hc).divideScalar(d || 1); if (q.v.length() > 7.5) q.v.setLength(7.5); up = q.p;
        });
      }
      this.tails.forEach((q, i) => soft.tail[i].copy(q.p).applyMatrix4(this.inv));
    }
  }
  SH.Animator = Animator;

  // ------------------------------------------------------------------ crowd
  const arms = { up: ['L', 0.42, 1.1, 0.12, 'R', 0.4, 1.13, 0.06], point: ['L', 0.32, 0.72, 0.62, 'R', 0.27, 0.05, 0.12], fist: ['L', 0.3, 1.0, 0.3, 'R', 0.27, 0.08, 0.2], head: ['L', 0.17, 0.86, 0, 'R', 0.17, 0.86, 0], clap: ['L', 0.05, 0.42, 0.4, 'R', 0.05, 0.42, 0.4], rest: ['L', 0.3, 0.02, 0.1, 'R', 0.3, 0.02, 0.1], hips: ['L', 0.24, 0.05, 0.0, 'R', 0.24, 0.05, 0.0] };
  class Fan {
    constructor(body, x, z, i) { this.body = body; this.x = x; this.z = z; this.i = i; this.cur = R.pose({ pel: [0, 1.0, 0] }); this.tgt = R.pose(); this.t = i * 1.7; this.mood = 'rest'; this.next = 0; this.world = new T.Matrix4(); this.jump = 0; this.yaw = -x * 0.09; }
    cheer(kind, secs) { const o = kind === 'shock' ? ['head', 'head', 'point', 'up'] : ['up', 'fist', 'clap', 'up', 'point']; this.mood = o[(this.i * 7 + Math.floor(this.t * 3)) % o.length]; this.next = this.t + secs * (0.7 + 0.6 * ((this.i * 0.37) % 1)); this.hype = kind === 'shock' ? 0.3 : 1; }
    update(dt, ball) {
      this.t += dt; const t = this.tgt, q = this.t; if (q > this.next) { this.mood = ['rest', 'hips', 'clap', 'rest', 'hips'][(this.i + Math.floor(q / 3)) % 5]; this.next = q + 2.5 + this.i % 3; this.hype = 0; }
      const m = arms[this.mood], h = this.hype || 0, beat = sin(q * (h ? 9 : 2.2) + this.i), clap = this.mood === 'clap' ? 0.1 + 0.1 * abs(sin(q * 8 + this.i)) : 0; this.jump = h ? max(0, sin(q * 8.5 + this.i * 2)) * 0.16 * h : 0;
      for (const o of [0, 4]) { const c = m[o], s = c === 'L' ? 1 : -1, over = m[o + 2] > 0.8, hd = this.mood === 'head'; set(t, `a${c}t`, s * (m[o + 1] + clap), m[o + 2] + beat * (over && !hd ? 0.05 : 0.01), m[o + 3]); set(t, `a${c}p`, s, over ? 0.15 : -0.3, over ? 0 : -0.7); set(t, `a${c}n`, ...(hd || !over ? [-s, -0.2, 0] : [0, 0, 1])); set(t, `a${c}d`, ...(hd ? [-0.7 * s, 0.5, -0.1] : [0, 0, 0])); }
      const w = sin(q * 1.3 + this.i * 2) * 0.05; set(t, 'pel', w, 0.99 - (h ? 0.05 * (beat * 0.5 + 0.5) : 0), 0); set(t, 'neck', w * 0.6, 0.56, 0.05 + 0.05 * h); set(t, 'sho', 1, w, 0); set(t, 'lLt', 0.17, 0.105, 0.03); set(t, 'lRt', -0.17, 0.105, 0); set(t, 'lLd', 0.35, 0, 1); set(t, 'lRd', -0.35, 0, 1);
      const dx = ball.x - this.x, dz = max(0.8, ball.z - this.z), a = clamp(Math.atan2(dx, dz) - this.yaw, -0.9, 0.9) * 0.8; set(t, 'hd', sin(a), clamp((ball.y - 1.7) / hypot(dx, dz), -0.2, 0.5), cos(a)); t[O.curl] = t[O.curl + 1] = this.mood === 'fist' ? 1.2 : 0.3;
      const k = damp(9, dt); for (let i = 0; i < R.SIZE; i++) this.cur[i] += (t[i] - this.cur[i]) * k; this.world.makeRotationY(this.yaw).setPosition(this.x, this.jump, this.z); this.body.draw(this.cur, this.world);
    }
  }
  SH.Fan = Fan;
})();
