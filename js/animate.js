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
  const SPRING = new Uint8Array(R.SIZE); for (const [k, w] of [['aLt', 2], ['aRt', 2], ['pel', 3], ['neck', 1], ['sho', 1], ['hip', 1]]) for (let i = 0; i < 3; i++) SPRING[O[k] + i] = w;

  class Animator {
    constructor(body, player) {
      this.body = body; this.p = player; this.cur = R.pose({ pel: [0, 0.96, 0] }); this.tgt = R.pose(); this.stride = 0; this.time = player.i * 3.7; this.world = new T.Matrix4(); this.inv = new T.Matrix4();
      this.hem = new T.Vector3(); this.hemV = new T.Vector3(); this.tails = [0, 1, 2].map(i => ({ p: new T.Vector3(0, 1.4 - i * 0.13, -0.1), v: new T.Vector3() })); this.fresh = true; this.v1 = new T.Vector3(); this.v2 = new T.Vector3(); this.ball = new T.Vector3(); this.held = new T.Vector3(); this.lastV = [0, 0]; this.acc = [0, 0]; this.lean = [0, 0]; this.mood = null;
      // Feet live in the world, not on the body: a planted foot stays put until it steps.
      this.ft = [0, 1].map(() => ({ x: 0, y: 0.105, z: 0, yaw: 0, pitch: 0, sw: null, cyc: -1, rest: 0 })); this.yaw = 0; this.yawV = 0; this.hips = 0; this.back = false; this.going = false; this.vel = new Float32Array(R.SIZE); this.sink = 0; this.sinkV = 0; this.wasY = 0; this.fallV = 0; this.gait = {};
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

    spring(i, w, z, dt) { const n = max(1, Math.ceil(dt * w / 0.35)), d = dt / n; let x = this.cur[i], v = this.vel[i]; const to = this.tgt[i]; for (let q = 0; q < n; q++) { v += ((to - x) * w * w - 2 * z * w * v) * d; x += v * d; } this.cur[i] = x; this.vel[i] = v; }
    // Foot placement and posture for what the player is doing. shift nudges each foot: [Lx, Lz, Rx, Rz].
    style(p, a, guard, ball, near, c) {
      const S = { wide: 0.15, split: 0.03, high: 0.965, lean: 0.05, turn: 0, toe: 0.22, square: 0.3, ease: 1, step: 0.22 }, k = a.time ? clamp(p.t / a.time, 0, 1) : 0;
      if (p.state === 'trick') { Object.assign(S, { wide: 0.24, high: 0.84, lean: 0.2, square: 1.5, ease: 0, step: 0.13, quick: a.kind === 'spin' ? 2.6 : a.kind === 'legs' ? 1.45 : 1.9 }); if (a.kind === 'legs') S.split = (a.to > 0 ? 1 : -1) * 0.3; if (a.kind === 'dome') Object.assign(S, { high: 0.93, quick: 0 }); return S; }
      if (p.state === 'steal') { const l = sin(PI * clamp(p.t / C.steal.time * 1.15, 0, 1)), L = this.ball.x > 0; return Object.assign(S, { wide: 0.24, high: 0.84, lean: 0.24, ease: 0, step: 0.12, shift: L ? [0, 0.38 * l, 0, -0.2 * l] : [0, -0.2 * l, 0, 0.38 * l] }); }
      if (p.state === 'stumble') { const q = p.t * 15, l = sin(PI * k); return Object.assign(S, { wide: 0.2 + 0.16 * l, high: 0.9, ease: 0, step: 0.13, hop: 0.05, shift: [0.12 * sin(q) * l, 0.3 * cos(q * 0.6) * l - 0.08, 0.12 * cos(q) * l, -0.3 * cos(q * 0.6) * l - 0.08] }); }
      if (p.state === 'shoot' || p.state === 'block' || p.state === 'follow') return Object.assign(S, { wide: 0.16, high: 0.92, ease: 0, step: 0.12, split: 0.05 * -p.hand });
      if (guard) return Object.assign(S, { wide: 0.27 + 0.05 * near, split: 0.05, high: 0.88 - 0.045 * near, lean: 0.17 + 0.05 * near, toe: 0.32, square: 1.9, ease: 0.8, step: 0.17 });
      if (ball) return Object.assign(S, { wide: 0.19 + 0.05 * near, split: (0.07 + 0.05 * near) * -p.hand, high: 0.92 - 0.05 * near, lean: 0.12 + 0.07 * near, turn: 0.28 * p.hand * near, square: 0.6, ease: 1.2, step: 0.19 });
      return S;
    }
    // Which way the hips and chest point, and how the legs should be moving.
    stance(p, vx, vz, sp, o, dt) {
      const t = this.tgt, wrap = SH.math.wrap, m = sp > 0.3 ? wrap(Math.atan2(vx, vz) - this.yaw) : 0, am = abs(m);
      if (this.back ? am < 1.6 : am > 2.05) this.back = !this.back;
      // Hips turn towards the run; going backwards they square up instead.
      const turn = sp > 0.3 ? (this.back ? clamp(m - PI * Math.sign(m), -0.6, 0.6) : clamp(m, -1.15, 1.15)) * smooth(o.square, o.square + 2, sp) : 0;
      this.hips += (turn - this.hips) * damp(11, dt); const along = cos(m - this.hips), fwd = max(0, along), run = smooth(1.4, 4, sp) * smooth(0.35, 0.8, fwd), go = smooth(0.2, 0.9, sp);
      const f = o.quick || lerp(1.25 + 0.27 * min(sp, 5), 0.92 + 0.165 * sp, smooth(0.4, 0.9, fwd)), duty = lerp(0.6, 0.34, smooth(1.5, 5, sp)); Object.assign(this.gait, { f, duty, run, go, fwd, sp });
      this.run = run; const hy = this.hips, L = this.ft[0], Q = this.ft[1], dx = sin(this.yaw + hy), dz = cos(this.yaw + hy), swing = clamp(((L.x - Q.x) * dx + (L.z - Q.z) * dz) / 0.85, -1, 1) * go; this.swing = swing;
      const chest = hy * 0.32 + swing * lerp(0.1, 0.3, run) + o.turn * (1 - run), hip = hy - swing * 0.14 * (0.4 + run);
      // Rise and fall: highest in the air when running, over the straight leg when walking.
      const beat = cos((this.stride - duty / 2) * 2 * TAU), bob = go * beat * lerp(fwd > 0.5 ? 0.014 : -0.02, -0.034, run), idle = 1 - go;
      const px = [0, 0]; let n = 0; for (const q of [L, Q]) if (!q.sw) { px[0] += q.x - p.x; px[1] += q.z - p.z; n++; } const cy = cos(this.yaw + p.spin), sy = sin(this.yaw + p.spin), bx = n ? (px[0] * cy - px[1] * sy) / n : 0, bz = n ? (px[0] * sy + px[1] * cy) / n : 0;
      const sway = (sin(this.time * 1.5) * 0.7 + sin(this.time * 0.63 + 1) * 0.5) * 0.045 * idle * o.ease; set(t, 'pel', clamp(bx * 0.3, -0.07, 0.07) * (1 - run * 0.6) + sway, lerp(o.high, 0.975, run) + bob + idle * 0.007 * sin(this.time * 2.3) - clamp(-this.brake * 0.006, 0, 0.1), clamp(bz * 0.22, -0.06, 0.06) * (1 - run));
      set(t, 'sho', cos(chest), sway * 1.4 + 0.03 * swing * run, -sin(chest)); set(t, 'hip', cos(hip), (n === 1 ? (L.sw ? -0.05 : 0.05) : 0) * go - sway * 1.2, -sin(hip));
      set(t, 'neck', this.lean[0] - sway * 0.5, 0.55, lerp(o.lean, 0.13, run) + this.lean[1]); set(t, 'hu', 0, 1, 0.02);
    }

    // Plant and step. Runs after the hips have settled for this frame, and writes straight to the drawn pose.
    walk(p, vx, vz, sp, o, dt) {
      const G = this.gait, F = this.ft, hy = this.yaw + p.spin + this.hips, ch = cos(hy), sh = sin(hy), wide = lerp(o.wide, 0.075, G.run), moving = sp > 0.45, swT = moving ? (1 - G.duty) / G.f : o.step || 0.2, half = moving ? min(0.46, sp * G.duty / G.f / 2) : 0, inv = sp > 0.01 ? 1 / sp : 0, ux = vx * inv, uz = vz * inv;
      const home = i => { const s = i ? -1 : 1, x = s * wide + (o.shift ? o.shift[i * 2] : 0), z = o.split * s * (1 - G.run) + (o.shift ? o.shift[i * 2 + 1] : 0) + 0.02; return [p.x + x * ch + z * sh, p.z - x * sh + z * ch]; };
      const lift = (q, i) => { q.sw = { k: 0, x: q.x, z: q.z, y: q.y, yaw: q.yaw, pitch: q.pitch }; q.cyc = Math.floor(this.stride + i * 0.5); };
      if (moving && !this.going) { // first step: push off the back foot, or lead with the near foot when shuffling
        const a = F.map(q => (q.x - p.x) * ux + (q.z - p.z) * uz), i = (G.fwd > 0.6 ? a[0] < a[1] : a[0] > a[1]) ? 0 : 1; this.stride = Math.floor(this.stride) + 2 + G.duty - i * 0.5 - 0.001; F.forEach(q => { q.cyc = -1; });
      }
      this.going = moving; if (moving) this.stride += G.f * dt;
      const err = [0, 0];
      F.forEach((q, i) => {
        const h = home(i), s = i ? -1 : 1; q.rest += dt;
        if (!q.sw) {
          err[i] = hypot(q.x - h[0], q.z - h[1]) + abs(SH.math.wrap(q.yaw - hy - s * o.toe)) * 0.28;
          if (moving) { const at = this.stride + i * 0.5, behind = -((q.x - p.x) * ux + (q.z - p.z) * uz); if ((at % 1 >= G.duty && Math.floor(at) !== q.cyc) || behind > 0.66 || err[i] > 0.85 || (abs(SH.math.wrap(q.yaw - hy)) > 1.15 && !F[1 - i].sw)) lift(q, i); }
        }
      });
      if (!moving && !F[0].sw && !F[1].sw) { const i = err[0] > err[1] ? 0 : 1; if (err[i] > (F[i].rest > 0.5 ? 0.09 : 0.15)) lift(F[i], i); }
      F.forEach((q, i) => {
        const s = i ? -1 : 1;
        if (q.sw) {
          const w = q.sw; w.k = min(1, w.k + dt / swT); const k = w.k, left = (1 - k) * swT, h = home(i); let x = h[0] + vx * left + ux * half, z = h[1] + vz * left + uz * half;
          x -= this.brakeX * 0.012; z -= this.brakeZ * 0.012; // stopping: put the foot out in front
          { const rx = x - p.x - vx * left, rz = z - p.z - vz * left, lx = rx * ch - rz * sh, need = lerp(0.13, 0.05, G.run) - s * lx; if (need > 0) { x += s * need * ch; z -= s * need * sh; } } // never cross the legs
          if (w.tx === undefined) { w.tx = x; w.tz = z; } else { const c = damp(16, dt); w.tx += (x - w.tx) * c; w.tz += (z - w.tz) * c; } x = w.tx; z = w.tz; // a change of mind bends the step, it does not teleport the foot
          const e = k * k * (3 - 2 * k), up = sin(PI * k ** 0.85); q.x = lerp(w.x, x, e); q.z = lerp(w.z, z, e); q.y = lerp(w.y, 0.105, smooth(0, 0.6, k)) + up * (lerp(moving ? 0.075 : 0.06, 0.13, G.run) + (o.hop || 0)) + sin(PI * min(1, k * 1.45)) * 0.2 * G.run; q.yaw += SH.math.wrap(hy + s * lerp(o.toe, 0.05, G.run) - q.yaw) * damp(26, dt);
          q.pitch = lerp(w.pitch, 0, smooth(0, 0.5, k)) - sin(PI * min(1, k * 1.35)) * 0.95 * G.run + 0.3 * smooth(0.6, 0.95, k) * (1 - smooth(0.95, 1, k) * 0.4) * G.run; if (k >= 1) { q.sw = null; q.rest = 0; }
        } else { q.y += (0.105 - q.y) * damp(28, dt); q.pitch += (0 - q.pitch) * damp(26, dt); }
      });
      this.drawLegs(p, hy);
    }
    drawLegs(p, hy) {
      const c = this.cur, yaw = this.yaw + p.spin, cy = cos(yaw), sy = sin(yaw), e = O.pel, h = O.hip, w = this.body.rig && this.body.rig.W || 1; let drop = 0; const need = [];
      this.ft.forEach((q, i) => { // heel comes up when the leg runs out; whatever is left lowers the hips
        const s = i ? -1 : 1, dx = q.x - p.x, dz = q.z - p.z, lx = dx * cy - dz * sy, lz = dx * sy + dz * cy, jx = c[e] + s * 0.1 * w * c[h], jz = c[e + 2] + s * 0.1 * w * c[h + 2], jy = c[e + 1] - 0.045 + s * 0.1 * w * c[h + 1], d = hypot(lx - jx, lz - jz), at = jy - sqrt(max(0.02, 0.868 - d * d)); need[i] = [lx, lz, at]; if (!q.sw) drop = max(drop, at - 0.105 - 0.13);
      });
      this.drop = this.fresh ? 0 : (this.drop || 0) + (min(drop, 0.3) - (this.drop || 0)) * damp(24, this.dt); drop = this.drop; c[e + 1] -= drop;
      this.ft.forEach((q, i) => {
        const k = i ? 'R' : 'L', s = i ? -1 : 1, [lx, lz, at0] = need[i], heel = q.sw ? 0 : clamp(at0 - drop - 0.105, 0, 0.14); q.heel = q.sw ? 0 : heel; const y = q.y + heel - p.y, a = clamp(SH.math.wrap(q.yaw - yaw), -1.5, 1.5), hp = SH.math.wrap(hy - yaw) * 0.6 + a * 0.4;
        set(c, `l${k}t`, lx, y, lz); set(c, `l${k}d`, sin(a), q.pitch - heel * 5.5, cos(a)); set(c, `l${k}p`, sin(hp) + cos(hp) * s * lerp(0.3, 0.08, this.run), 0, cos(hp) - sin(hp) * s * 0.3); set(this.tgt, `l${k}t`, lx, y, lz);
      });
    }
    // After a jump or a fall, pick the feet up from wherever the body left them.
    findFeet(p) { const c = this.cur, yaw = this.yaw + p.spin, cy = cos(yaw), sy = sin(yaw); this.ft.forEach((q, i) => { const o = O[i ? 'lRt' : 'lLt'], d = O[i ? 'lRd' : 'lLd'], x = c[o], z = c[o + 2]; q.x = p.x + x * cy + z * sy; q.z = p.z - x * sy + z * cy; q.y = max(0.105, c[o + 1] + p.y); q.pitch = c[d + 1]; q.yaw = yaw + Math.atan2(c[d], c[d + 2]); q.sw = null; q.rest = 0; q.cyc = -1; }); this.going = false; }
    placeFeet(p, o) { this.ft.forEach((q, i) => { const s = i ? -1 : 1, x = s * o.wide, z = o.split * s, cy = cos(this.yaw), sy = sin(this.yaw); q.x = p.x + x * cy + z * sy; q.z = p.z - x * sy + z * cy; q.y = 0.105; q.pitch = 0; q.yaw = this.yaw + s * o.toe; q.sw = null; q.rest = 1; q.cyc = -1; }); this.going = false; }
    // Keep a held ball on the drawn body, and ease it over whenever the rules move it in one go. Only the picture changes.
    carry(g, p, b, has, dt) {
      const key = has ? p.state + (p.act && p.act.kind || '') + g.phase : '', B = this.bl = this.bl || { w: [0, 0, 0], r: [0, 0, 0], t: 1, T: 1, key: '' }, cy = cos(this.yaw), sy = sin(this.yaw);
      if (has) {
        const k = p.state === 'dunk' ? 1 - smooth(0.2, 0.6, p.t / p.act.time) : p.act && p.act.kind === 'dome' ? 0 : 1, d = SH.math.wrap(this.yaw - p.face) * k, c = cos(d), s = sin(d), dx = b.x - p.x, dz = b.z - p.z; b.x = p.x + dx * c + dz * s; b.z = p.z - dx * s + dz * c;
        const raw = [b.x - p.x, b.y, b.z - p.z], leap = B.raw ? hypot(raw[0] - B.raw[0], raw[1] - B.raw[1], raw[2] - B.raw[2]) : 0; B.raw = raw;
        if (this.fresh) B.t = B.T; else if (key !== B.key || leap > 0.3) { const x = B.w[0] + p.vx * dt - b.x, z = B.w[2] + p.vz * dt - b.z; B.r = [x * cy - z * sy, B.w[1] - b.y, x * sy + z * cy]; const n = hypot(...B.r); B.t = 0; B.T = n > 4 ? 0.001 : clamp(n * 0.2, 0.05, 0.3); }
        B.t = min(B.T, B.t + dt); const e = 1 - smooth(0, B.T, B.t); b.x += (B.r[0] * cy + B.r[2] * sy) * e; b.y = max(C.ballR, b.y + B.r[1] * e); b.z += (B.r[2] * cy - B.r[0] * sy) * e;
      }
      else B.raw = null;
      B.key = key; B.w[0] = b.x; B.w[1] = b.y; B.w[2] = b.z;
    }
    // Where the chest should face. Smoother than the rules, which can flip in an instant.
    facing(g, p, has, sp, dt) {
      const wrap = SH.math.wrap; let to = p.face, w = 11;
      if (p.state === 'move' && g.phase === 'live' && has) { const hoop = Math.atan2(-p.x, -p.z), run = Math.atan2(p.vx, p.vz); to = hoop + wrap(run - hoop) * smooth(0.5, 2.6, sp) * lerp(0.62, 1, smooth(3.6, 5.4, sp)); }
      if (this.fresh) { this.yaw = p.face; this.yawV = 0; return; } if (['shoot', 'dunk', 'layup'].includes(p.state)) w = 17;
      const n = max(1, Math.ceil(dt / 0.017)), d = dt / n; for (let i = 0; i < n; i++) { this.yawV += (wrap(to - this.yaw) * w * w - this.yawV * 2 * w) * d; this.yawV = clamp(this.yawV, -9, 9); this.yaw = wrap(this.yaw + this.yawV * d); }
    }

    update(g, dt, world) {
      const p = this.p, b = g.ball, foe = g.other(p), has = g.has(p), t = this.tgt, c = p.hand > 0 ? 'L' : 'R', off = p.hand > 0 ? 'R' : 'L', a = p.act || {}; this.facing(g, p, has, hypot(p.vx, p.vz), dt); this.carry(g, p, b, has, dt); const yaw = this.yaw + p.spin;
      this.dt = dt; this.time += dt; const cy = cos(yaw), sy = sin(yaw), W = this.world.makeRotationY(yaw).setPosition(p.x, p.y, p.z); this.inv.copy(W).invert();
      const lx = p.vx * cy - p.vz * sy, lz = p.vx * sy + p.vz * cy, sp = hypot(lx, lz), k0 = damp(9, dt);
      const ax = dt ? (p.vx - this.lastV[0]) / dt : 0, az = dt ? (p.vz - this.lastV[1]) / dt : 0; this.lastV = [p.vx, p.vz]; const lax = ax * cy - az * sy, laz = ax * sy + az * cy; { const k = damp(18, dt), slow = sp > 0.2 ? min(0, (ax * p.vx + az * p.vz) / sp) : 0; this.brake = (this.brake || 0) + (slow - (this.brake || 0)) * k; this.brakeX = (this.brakeX || 0) + ((slow < -4 ? ax : 0) - (this.brakeX || 0)) * k; this.brakeZ = (this.brakeZ || 0) + ((slow < -4 ? az : 0) - (this.brakeZ || 0)) * k; }
      this.lean[0] += (clamp(lx * 0.012 + lax * 0.006, -0.16, 0.16) - this.lean[0]) * k0; this.lean[1] += (clamp(lz * 0.026 + laz * 0.007, -0.16, 0.24) - this.lean[1]) * k0;
      const ball = this.ball.set(b.x, b.y, b.z).applyMatrix4(this.inv), foeL = this.v1.set(foe.x, foe.y + 1.5, foe.z).applyMatrix4(this.inv);
      let torso = 14, legs = 30, arms = 20, yell = false; const live = g.phase === 'live', guard = live && !has && b.mode === 'held';

      const near = 1 - smooth(1.6, 3.2, hypot(foe.x - p.x, foe.z - p.z)); this.near = near;
      const o = this.style(p, a, guard, has && live, near, c); this.stance(p, p.vx, p.vz, sp, o, dt);
      const look = has ? (guard ? foeL : this.v2.set(-p.x, 2.6, -p.z).set(...this.toLocal(0, 2.6, 0))) : ball; // eyes
      this.gaze(has && live ? (sp > 2 ? look : foeL) : look, 0.75);
      // free arms swing against the legs, elbows bent when running
      for (const q of ['L', 'R']) { const w = (q === 'L' ? -1 : 1) * this.swing, u = this.run, i = sin(this.time * 1.9 + (q === 'L' ? 0 : 2)) * 0.012, h = w * 0.5 + 0.5; this.arm(q, [lerp(0.31, lerp(0.35, 0.19, h), u), lerp(0.03 + abs(w) * 0.03, lerp(0.13, 0.29, h), u) + i, lerp(0.08 + w * 0.24, lerp(-0.26, 0.37, h), u)], [0.5, -0.35 * u - 0.1, -1], [-1, -0.2, 0.1], [-0.1 * u, lerp(-0.15, 0.3, u * h), 0.5], lerp(0.5, 0.95, u)); }

      if (g.phase === 'check') this.check(p, has, ball);
      else if (p.state === 'move') {
        if (has) { this.dribble(c, off, ball, foeL, sp); arms = lerp(22, 34, smooth(0, 0.15, p.t)); }
        else if (guard) this.guard(foeL, ball);
        else if (live) { const d = hypot(ball.x, ball.z); if (d < 1.8) this.reach(ball, 0.6 * smooth(1.8, 0.6, d)); }
      } else if (p.state === 'trick') { this.trick(p, a, ball, foeL, c, off); arms = lerp(20, 36, smooth(0, 0.12, p.t)); torso = 18; }
      else if (p.state === 'shoot') { this.shoot(p, a, ball, c, off); arms = 26; }
      else if (p.state === 'follow') { this.follow(p, a, c, off); arms = 24; }
      else if (p.state === 'layup') { this.layup(p, a, ball, c, off); arms = 26; torso = 16; }
      else if (p.state === 'dunk') { this.dunk(p, a, ball, c, off); arms = 30; torso = 16; legs = 14; yell = p.t / a.time > 0.45; }
      else if (p.state === 'hang') { this.hang(p, a, c, off); arms = p.t < C.dunk.hang ? 34 : 15; legs = 9; torso = 10; yell = true; }
      else if (p.state === 'block') { this.block(p, ball); arms = 24; legs = 14; yell = p.y > 0.2; }
      else if (p.state === 'steal') { this.steal(p, ball); arms = 30; }
      else if (p.state === 'stumble') { this.stumble(p, a); torso = 11; legs = 16; arms = 13; yell = true; }
      else if (p.state === 'fall') { this.fall(p, a); torso = 10; legs = 10; arms = 12; yell = p.t < 1; }
      else if (p.state === 'frozen') { this.frozen(p, a); yell = true; }
      if ((g.phase === 'scored' || g.phase === 'over') && p.state === 'move') { yell = this.react(p, g) || yell; torso = 8; arms = 10; }
      if (p.gb && has) yell = true;

      // Chase the targets. Hands, hips and chest have weight, so they swing through a little.
      const A0 = this.was = this.was || new Float32Array(R.SIZE); A0.set(this.cur); const cur = this.cur, V = this.vel, kt = this.fresh ? 1 : damp(torso, dt), ka = this.fresh ? 1 : damp(arms, dt), kl = this.fresh ? 1 : damp(legs, dt), grip = has && arms > 19 && g.phase !== 'check';
      for (let i = 0; i < R.SIZE; i++) if (!this.fresh && SPRING[i]) this.spring(i, SPRING[i] === 2 ? arms * (grip ? 1.5 : 1.05) : SPRING[i] === 3 ? 21 : torso * 1.15, SPRING[i] === 2 ? (grip ? 0.95 : 0.72) : 0.8, dt); else { V[i] = 0; cur[i] += (t[i] - cur[i]) * (i >= LEGS[0] && i < LEGS[1] ? kl : i >= ARMS[0] && i < ARMS[1] ? ka : i >= O.curl ? ka : kt); }
      if (!this.fresh && dt) { const cap = (['dunk', 'hang'].includes(p.state) ? 15 : 10.5) * dt; for (const o of [O.aLt, O.aRt]) { const x = cur[o] - A0[o], y = cur[o + 1] - A0[o + 1], z = cur[o + 2] - A0[o + 2], n = hypot(x, y, z); if (n > cap) { const q = cap / n; cur[o] = A0[o] + x * q; cur[o + 1] = A0[o + 1] + y * q; cur[o + 2] = A0[o + 2] + z * q; for (let i = 0; i < 3; i++) V[o + i] *= q; } } }
      // Knees soak up a landing.
      if (p.y <= 0 && this.wasY > 0.02) this.sinkV -= min(1.5, 0.45 + this.fallV * 0.3); if (p.y > 0) this.fallV = dt ? max(0, (this.wasY - p.y) / dt) : this.fallV || 0; this.wasY = p.y;
      { const n = max(1, Math.ceil(dt / 0.012)), d = dt / n; for (let i = 0; i < n; i++) { this.sinkV += (-this.sink * 170 - this.sinkV * 17) * d; this.sink += this.sinkV * d; } }
      const ground = p.y <= 0.001 && !['dunk', 'layup', 'hang', 'fall'].includes(p.state), keep = cur[O.pel + 1];
      if (this.fresh) { this.placeFeet(p, o); this.sink = this.sinkV = 0; } if (ground) { if (!this.ground && !this.fresh) this.findFeet(p); cur[O.pel + 1] += clamp(this.sink, -0.24, 0.05); this.walk(p, p.vx, p.vz, sp, o, dt); } this.ground = ground;
      this.body.face(yell); this.cloth(dt, lx, lz, p); this.body.draw(cur, W, this.body.soft); if (ground) cur[O.pel + 1] = keep;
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
      // The other arm shields the ball when a defender is close, and just swings when not. The body rides the bounce.
      const r = (1 - this.run) * this.near, q = this.run < 0.98 ? 1 - this.run : 0, u = smooth(0.35, 0.95, ball.y); if (q > 0) this.arm(off, [lerp(0.29, 0.34, r), lerp(lerp(0.12, 0.3, this.run), 0.27, r) + 0.03 * u, lerp(0.14 + this.swing * (off === 'L' ? -0.2 : 0.2), 0.34, r)], [0.8, -0.45, -0.6], [-0.3, -0.6, 0.6], [-0.35, 0.25, 0.6], 0.5);
      const o = O.pel, h = O.sho; this.tgt[o + 1] += (0.05 * u - 0.035) * q; this.tgt[h + 1] += s * (0.16 * u - 0.15) * (0.35 + 0.65 * q); this.tgt[h + 2] += -s * 0.12 * (1 - u) * q; this.tgt[O.neck] += s * (0.035 - 0.05 * u) * q; this.tgt[O.neck + 2] += 0.05 * (1 - u) * q;
    }
    guard(foe, ball) {
      this.sideT = (this.sideT || 0) + (clamp(ball.x * 4, -1, 1) - (this.sideT || 0)) * damp(7, this.dt); const side = this.sideT > 0 ? 'L' : 'R', o = side === 'L' ? 'R' : 'L', i = sin(this.time * 5.3) * 0.03, k = (1 - 0.75 * this.run) * (0.55 + 0.45 * this.near), b = abs(sin(this.time * 5.3)) * (1 - this.run) * this.near; this.tgt[O.pel + 1] += 0.022 * b - 0.01;
      const w = this.swing * this.run * 0.28, y = clamp(ball.y - 0.7, -0.3, 0.5) * 0.25; // hands follow the ball, and pump when chasing
      this.arm(side, [0.3 + 0.24 * k, 0.2 + 0.12 * k + i + y, 0.3 + 0.12 * k + (side === 'L' ? -w : w)], [0.7, -0.7, -0.5], [-0.2, -0.2, 1], [0.3, 0.75, 0.3], 0.25); this.arm(o, [0.3 + 0.42 * k, 0.12 - 0.08 * k - i + y * 0.6, 0.24 + 0.1 * k + (side === 'L' ? w : -w)], [0.8, -0.4, -0.6], [-0.3, 0.4, 0.8], [0.4, 0.1, 0.55], 0.3);
    }
    reach(ball, k) { for (const c of ['L', 'R']) { const s = c === 'L' ? 1 : -1, o = O[`a${c}t`], p = this.tgt, e = O.pel; for (let i = 0; i < 3; i++) p[o + i] = lerp(p[o + i], [ball.x + s * 0.13, ball.y, ball.z - 0.12][i] - p[e + i], k); set(p, `a${c}n`, -s, 0, 0.3); } if (ball.y < 0.6 && k > 0.2) { this.tgt[O.pel + 1] -= 0.2 * k; this.tgt[O.neck + 2] += 0.2 * k; } }
    trick(p, a, ball, foe, c, off) {
      const k = p.t / a.time, t = this.tgt, dip = sin(PI * clamp(k * 1.1, 0, 1)), from = a.from > 0 ? 'L' : 'R', to = a.to > 0 ? 'L' : 'R', d = a.to - a.from;
      t[O.pel + 1] = 0.9 - 0.13 * dip; t[O.neck] += -0.09 * (a.to || 0) * dip; t[O.neck + 2] = 0.17 + 0.1 * dip; const now = k < 0.5 ? from : to, idle = now === 'L' ? 'R' : 'L', s = now === 'L' ? 1 : -1;
      if (a.kind === 'dome') {
        const push = smooth(0.0, 0.18, k) * (1 - smooth(0.7, 1, k)); t[O.pel + 1] = 0.94; for (const q of ['L', 'R']) this.arm(q, [0.16, 0.42 + 0.1 * push, 0.34 + 0.24 * push], [0.9, -0.5, -0.4], [-0.35, 0.1, 1], [0, 0.6, 0.5], 0.25); if (k > 0.75) this.reach(ball, smooth(0.75, 0.95, k)); return;
      }
      const y = max(ball.y, 0.6); this.grip(now, { x: ball.x, y, z: ball.z }, a.kind === 'behind' ? [-0.7 * s, -0.7, 0.2] : [-0.55 * s, -0.8, 0.1], a.kind === 'behind' ? [0.2 * s, -0.8, -0.3] : [-0.2 * s, -0.5, 0.8], 0.4); set(t, `a${now}p`, s * 0.8, 0.2, -0.8);
      if (d && a.kind !== 'spin') this.arm(idle, [0.4, 0.05, a.kind === 'behind' ? 0.05 : 0.36], [0.8, 0, -0.7], [-0.6, -0.7, 0.2], [0, -0.3, 0.7], 0.35); else this.arm(idle, [0.44, 0.36, 0.3], [0.9, -0.3, -0.5], [-0.1, -0.6, 0.7], [-0.3, 0.2, 0.5], 0.45);
      const w = a.kind === 'spin' ? 0 : sin(TAU * clamp(k, 0, 1)) * 0.3 * (a.dir || -d || 0); if (a.kind !== 'stepback') { const h = this.hips * 0.3 - w; set(t, 'sho', cos(h), -0.12 * dip * s, -sin(h)); } else t[O.neck + 2] = 0.08 - 0.1 * dip; // sell it with the shoulders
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
    }
    stumble(p, a) {
      const k = sin(PI * clamp(p.t / a.time, 0, 1)), t = this.tgt, s = p.i ? 1 : -1; t[O.pel + 1] = 0.95 - 0.25 * k; t[O.pel] = 0.12 * s * k; const w = p.t * 11; set(t, 'neck', (0.2 * s + 0.12 * sin(w)) * k, 0.5, (-0.1 + 0.2 * cos(w * 0.8)) * k); set(t, 'sho', 1, (-0.2 * s + 0.28 * sin(w + 0.6)) * k, 0.35 * sin(w * 0.7) * k);
      const lo = s > 0 ? 'L' : 'R', hi = s > 0 ? 'R' : 'L'; this.arm(lo, [0.56 + 0.1 * cos(w), 0.12 - 0.3 * k + 0.24 * sin(w) * k, 0.26 * cos(w) * k], [0.6, 0.2, -0.6], [0, -1, 0], [0.5, -0.4, 0], 0.15); this.arm(hi, [0.56, 0.4 + 0.24 * sin(w + 2.2) * k, 0.1 + 0.3 * cos(w + 2.2) * k], [0.3, -0.6, -0.6], [0, -0.2, 1], [0.3, 0.6, 0], 0.15); // arms wheel for balance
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
          q.p.y = min(q.p.y, up.y - 0.02 + 0.03 * i); q.p.sub(up).setLength(0.13).add(up); q.v.copy(q.p).sub(hc).divideScalar(d || 1); if (q.v.length() > 7.5) q.v.setLength(7.5); up = q.p;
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
