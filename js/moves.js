// How the ball is handled, street style: low and wide with a defender close, real steps in every
// trick, a jump shot of their own for everybody, and one knee up on a lay-up.
// This is only the picture. Speeds, timing and chances are in js/game.js.
// Local space as in js/animate.js: +x is the player's left, +z is ahead. L is +1, R is -1.
(function () {
  const SH = window.SH, O = SH.rig.OFF, C = SH.config, { sin, cos, abs, min, max, PI, hypot, sqrt } = Math, { clamp, lerp, smooth } = SH.math;
  const T = C.trick.time, D = C.double, UP = C.shot.jumpAt, GROUND = C.ballR + 0.001, ANKLE = 0.105;
  const OUT = 0.11, IN = T - OUT; // the ball leaves one hand and reaches the other. Halfway through the trick it bounces.
  const set = (t, k, x, y, z) => { const o = O[k]; t[o] = x; t[o + 1] = y; t[o + 2] = z; }, mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k)), side = s => s > 0 ? 'L' : 'R';
  // A list of moments, each a time and then numbers: the numbers at time u.
  const at = (K, u) => { let i = 0; while (i < K.length - 2 && u > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], k = smooth(a[0], b[0], u); return a.slice(1).map((v, j) => lerp(v, b[j + 1], k)); };

  // deep, wide: how far down they go with the ball, and how far apart the feet are. Less in a dress.
  // The jump shot. set: the ball from the shoulders before it goes (out, up, ahead); top: the same when they wait long. mine, other: the foot on the shooting side
  // and the other one in the air (out, up, ahead), toes: how far they point down. back: how far they lean back. turn: the shooting shoulder leads.
  // low: how much of the jump they leave out. end: where the shooting hand stays; off: what the other hand does meanwhile.
  const WAYS = {
    tempo: { deep: 1, wide: 1, shot: { set: [0.15, 0.42, 0.2], top: [0.14, 0.6, 0.18], mine: [0.1, 0.06, 0.2], other: [0.12, 0.2, -0.26], toes: 0.7, back: 0.02, turn: 0.2, end: [0.18, 1.03, 0.24], off: 'up' } }, // quick, feet like scissors
    breeze: { deep: 0.5, wide: 0.5, shot: { set: [0.1, 0.47, 0.17], top: [0.12, 0.63, 0.16], mine: [0.09, 0.0, 0.02], other: [0.1, 0.36, -0.36], toes: 0.8, back: 0.04, turn: 0.12, end: [0.16, 1.05, 0.2], off: 'wide' } }, // one heel up behind her
    sky: { deep: 0.95, wide: 1, shot: { set: [0.1, 0.55, 0.1], top: [0.12, 0.66, 0.12], mine: [0.12, 0.3, -0.3], other: [0.13, 0.36, -0.34], toes: 0.85, back: 0.1, turn: 0.1, end: [0.16, 1.06, 0.18], off: 'up' } }, // way up, both legs tucked under him
    moose: { deep: 0.8, wide: 1.1, shot: { set: [0.03, 0.27, 0.34], top: [0.03, 0.46, 0.32], mine: [0.2, 0, 0.03], other: [0.2, 0, 0.03], toes: 0.55, back: -0.04, turn: 0, low: 0.37, two: true, end: [0.17, 0.92, 0.42], off: 'push' } }, // barely leaves the ground: a push with both hands
    dime: { deep: 1.05, wide: 1, shot: { set: [0.18, 0.38, 0.22], top: [0.16, 0.58, 0.2], mine: [0.13, 0.2, 0.3], other: [0.1, 0.02, -0.08], toes: 0.5, back: 0.1, turn: 0.42, end: [0.2, 1.0, 0.26], off: 'down' } }, // half turned, kicks a leg out
    wonder: { deep: 0.85, wide: 0.85, shot: { set: [0.08, 0.5, 0.16], top: [0.1, 0.65, 0.15], mine: [0.06, 0.0, -0.1], other: [0.06, 0.01, -0.12], toes: 0.95, back: 0.07, turn: 0.05, end: [0.12, 1.07, 0.18], off: 'wide' } }, // one long line, toes together
    ghost: { deep: 1, wide: 1.05, shot: { set: [0.13, 0.48, 0.1], top: [0.13, 0.63, 0.12], mine: [0.17, 0.32, -0.46], other: [0.17, 0.4, -0.5], toes: 0.9, back: 0.16, turn: 0.15, end: [0.17, 1.05, 0.16], off: 'up' } }, // kicks both legs back
    echo: { deep: 0.6, wide: 0.6, shot: { set: [0.12, 0.45, 0.14], top: [0.12, 0.62, 0.12], mine: [0.08, 0.05, 0.2], other: [0.08, 0.08, 0.22], toes: 0.6, back: 0.17, turn: 0.1, end: [0.14, 1.05, 0.14], off: 'down' } }, // leans away, feet in front
    rain: { deep: 0.9, wide: 0.95, shot: { set: [0.12, 0.47, 0.19], top: [0.13, 0.64, 0.17], mine: [0.13, 0.03, 0.05], other: [0.13, 0.03, 0.03], toes: 0.6, back: 0, turn: 0.12, end: [0.17, 1.06, 0.26], off: 'up' } }, // by the book
  };
  // A hand on the ball: n is the way the palm faces, d the way the fingers point, made square to it.
  const hold = (A, c, b, n, d, curl, spread) => { const l = n[0] * n[0] + n[1] * n[1] + n[2] * n[2], k = (n[0] * d[0] + n[1] * d[1] + n[2] * d[2]) / l; A.grip(c, b, n.slice(), d.map((v, i) => v - n[i] * k), curl, spread); };
  const way = p => WAYS[p.id], stands = y => max(0.62, y);

  // Tricks drawn here from head to toe. The spin keeps its recording, and off the forehead is made in js/animate.js.
  const own = p => p.state === 'trick' && !!STEPS[p.act.kind];

  // ------------------------------------------------------------- the ball
  // In one hand, let go, caught by the other, and carried on: out to that side, up, ahead.
  const PATHS = {
    cross: [[0.5, 0.6, 0.34], [0.58, 0.47, 0.42], [0.54, 0.46, 0.42], [0.5, 0.74, 0.32]],
    behind: [[0.46, 0.7, 0.1], [0.36, 0.55, -0.26], [0.36, 0.5, -0.22], [0.46, 0.74, 0.1]],
    legs: [[0.5, 0.62, 0.26], [0.44, 0.47, 0.21], [0.42, 0.46, 0.02], [0.48, 0.72, 0.18]],
    stepback: [[0.5, 0.66, 0.24], [0.53, 0.52, 0.25], [0.56, 0.52, 0.25], [0.5, 0.8, 0.28]],
  };
  const drop = (a, b, u) => { const v = mix(a, b, u), y = lerp(a[1], b[1], u); v[1] = GROUND + (y - GROUND) * abs(2 * u - 1) ** 0.9; return v; };
  function path(a, t, w) { // a ball from behind the back swings wide of the leg
    const kind = a.kind === 'double' ? a.wrap ? 'behind' : 'cross' : a.kind, s = a.from, n = kind === 'stepback' ? s : -s, on = (v, s) => [v[0] * s * (kind === 'behind' ? 1 : lerp(1, w, 0.2)), v[1], v[2]], [p0, p1, p2, p3] = PATHS[kind];
    if (t < OUT) return mix(on(p0, s), on(p1, s), smooth(0, OUT, t)); if (t < IN) { const u = (t - OUT) / (IN - OUT), v = drop(on(p1, s), on(p2, n), u); if (a.kind === 'double' && a.wrap) v[0] += n * 0.2 * sin(PI * 0.25) * u * u; return v; } if (a.kind !== 'double') return mix(on(p2, n), on(p3, n), smooth(IN, T, t));
    const c = PATHS.cross, b = (D.mid + D.time) / 2, c1 = a.wrap ? [0.6, 0.47, 0.3] : c[1], o = b - (b - IN) * 0.6, i = b * 2 - o; if (t < o) { const u = smooth(IN, o, t), v = mix(on(p2, n), on(c1, n), u); if (a.wrap) v[0] += n * 0.2 * sin(PI * max(0.25, u)); return v; } if (t < i) return drop(on(c1, n), on(c[2], s), (t - o) / (i - o)); return mix(on(c[2], s), on([0.5, 0.68, 0.36], s), smooth(i, D.time, t));
  }
  // The same moment for the hands: which one has the ball, or is about to.
  function turns(a, t) {
    if (a.kind === 'stepback') return { from: a.from, to: a.from, on: a.from }; if (a.kind !== 'double' || t < IN) return { from: a.from, to: a.to, on: t < OUT + 0.012 ? a.from : t > IN - 0.035 ? a.to : 0, wait: smooth(0.04, 0.2, t) };
    const b = (D.mid + D.time) / 2, o = b - (b - IN) * 0.6, i = b * 2 - o; return { from: a.to, to: a.from, on: t < o + 0.012 ? a.to : t > i - 0.035 ? a.from : 0, wait: smooth(IN, b, t) };
  }
  // v: the ball in local space, as the rules have it. Lower, wider and beside the back foot when they are down low.
  function ball(A, p, v) {
    const q = way(p), k = A.low || 0;
    if (own(p)) { const b = path(p.act, p.t, q.wide); for (let i = 0; i < 3; i++) v[i] = b[i]; }
    else if (p.state === 'move' && k > 0.001) { v[0] = lerp(v[0], p.hand * lerp(0.47, 0.58, q.wide), k); v[2] = lerp(v[2], 0.03, k); v[1] = GROUND + (v[1] - GROUND) * lerp(1, 0.56, k * q.deep); }
    else if (p.state === 'trick' && p.act.kind === 'spin') { const u = p.t / p.act.time; v[0] = p.hand * 0.31; v[1] = lerp(0.74, 0.84, u); v[2] = 0.24; } // hugged close all the way round
  }

  // -------------------------------------------------- dribbling: the body
  // sp: speed. A.low: how much of the low stance there is, all of it with somebody close and no way to go.
  function low(A, p, sp, on, dt) { const to = on ? lerp(0.45, 1, A.near || 0) * (1 - smooth(0.5, 2, sp)) : 0; A.low = A.fresh ? to : (A.low || 0) + (to - (A.low || 0)) * (1 - Math.exp(-(to > (A.low || 0) ? 8 : 11) * dt)); }
  function stance(A, p, t, b, sp) {
    const q = way(p), s = p.hand, k = A.low, d = k * q.deep, w = lerp(0.62, 1, k) * q.wide, h = clamp((b.y - GROUND) / 0.6, 0, 1), beat = (h - 0.55) * (1 - 0.6 * smooth(2, 5, sp)); // beat: the body goes with the bounce
    const still = smooth(0, 1, A.still || 0); if (k > 0.01) {
      const u = smooth(0, 1, k), leg = max(u, still), to = (f, x, y, z, e = u) => { const o = O[f]; t[o] = lerp(t[o], x, e); t[o + 1] = lerp(t[o + 1], y, e); t[o + 2] = lerp(t[o + 2], z, e); };
      to('pel', -s * 0.03, stands(lerp(0.94, 0.72, d)), -0.05 - 0.09 * d); to('neck', -s * 0.05, lerp(0.54, 0.455, d), lerp(0.12, 0.32, d)); to('sho', 1, -s * 0.05, -s * 0.46 * d); to('hip', 1, 0, -s * 0.32 * d);
      const f = side(-s), r = side(s); to(`l${f}t`, -s * 0.33 * w, ANKLE, 0.31 * w, leg); to(`l${f}d`, -s * 0.32, 0, 1, leg); to(`l${f}p`, -s * 0.5, 0, 1, leg); to(`l${r}t`, s * 0.35 * w, ANKLE, -0.28 * w, leg); to(`l${r}d`, s * 0.62, 0, 1, leg); to(`l${r}p`, s * 0.75, 0, 1, leg);
      if (max(k, still) > 0.55) A.info.L = A.info.R = 1;
    }
    t[O.pel + 1] += 0.022 * beat; t[O.neck] += s * 0.02 * beat; t[O.neck + 2] -= 0.025 * beat; t[O.sho + 1] += s * 0.16 * beat;
  }
  // The free arm: a bar between the ball and whoever is close, loose and bent otherwise.
  function bar(A, p, c) {
    const s = side(1) === c ? 1 : -1, t = A.tgt, k = max((A.near || 0) * lerp(1, 0.55, A.run), 0.8 * (A.low || 0), lerp(0.7, 0.45, A.run)), n = A.near || 0;
    const v = [mix([0.33, 0.12, 0.3], [0.37, 0.24, 0.45], n), mix([-0.85, -0.3, 0.2], [-0.35, -0.3, 0.9], n), mix([-0.05, 0, 0.3], [-0.1, 0.2, 0.3], n), mix([0.7, -0.6, -0.6], [0.9, -0.55, -0.25], n)];
    ['t', 'n', 'd', 'p'].forEach((f, i) => { const o = O[`a${c}${f}`]; for (let j = 0; j < 3; j++) t[o + j] = lerp(t[o + j], v[i][j] * (j ? 1 : s), k); }); A.fingers(c, 0.3, 0.55); A.uses[c] = 'near';
  }

  // ------------------------------------------------------- tricks: the steps
  // Each step: which foot, when it lands, when it leaves again, and where it lands from the hips. m: the side they travel to. s: the hand that starts.
  const STEPS = {
    cross: (m, w) => [[-m, 0.07, 0.175, -m * 0.37 * w, 0.02], [m, 0.2, 0.38, m * 0.55 * w, 0.12], [-m, 0.4, 9, -m * 0.14, 0.18]],
    behind: (m, w) => [[-m, 0.07, 0.175, -m * 0.35 * w, 0], [m, 0.2, 0.38, m * 0.52 * w, 0.18], [-m, 0.4, 9, -m * 0.14, 0.16]],
    double: (m, w) => [[-m, 0.07, 0.175, -m * 0.37 * w, 0.02], [m, 0.2, 0.42, m * 0.56 * w, 0.1], [-m, 0.33, 0.365, -m * 0.16, 0.02], [-m, 0.48, 0.61, -m * 0.5 * w, 0.12], [m, 0.64, 9, m * 0.1, 0.2]],
    legs: (m, w, s) => [[-s, 0.12, 9, -s * 0.2, 0.26 + 0.26 * w], [s, 0.15, 9, s * 0.27, -0.23 - 0.23 * w]],
    stepback: (m, w, s) => [[-s, 0.06, 0.17, -s * 0.17, 0.27], [s, 0.24, 0.37, s * 0.28 * w, -0.34], [-s, 0.39, 9, -s * 0.26 * w, -0.1]],
  };
  // How far they will travel between two moments of the trick, as the rules push them.
  function ahead(a, t0, t1) {
    let x = 0, z = 0; const n = 6, h = (t1 - t0) / n, two = a.kind === 'double', len = two ? D.time : T; if (h <= 0) return [0, 0];
    for (let i = 0; i < n; i++) { const t = t0 + (i + 0.5) * h, k = smooth(0, 0.12, t) * (1 - smooth(len - 0.12, len, t) * 0.45), w = two ? smooth(D.mid - 0.07, D.mid + 0.09, t) : 1; x += (two ? lerp(a.wx, a.vx, w) : a.vx) * k * h; z += (two ? lerp(a.wz, a.vz, w) : a.vz) * k * h; } return [x, z];
  }
  function walk(A, p, t, yaw) {
    const a = p.act, now = p.t, q = way(p), S = A.S, cy = cos(yaw), sy = sin(yaw), world = (x, z) => [p.x + (x * cy + z * sy) * S, p.z + (z * cy - x * sy) * S]; let G = A.steps;
    if (!G || G.act !== a) { G = A.steps = { act: a, kind: '', feet: ['L', 'R'].map(c => { const o = O[`l${c}t`]; return { p: world(A.cur[o], A.cur[o + 2]), y: A.cur[o + 1], down: false, i: 0 }; }) }; for (const f of G.feet) { f.from = f.p; f.t0 = 0; f.y0 = f.y; } }
    if (G.kind !== a.kind) { G.kind = a.kind; const all = STEPS[a.kind](a.kind === 'double' ? -a.dir : a.dir, q.wide, a.from); G.feet.forEach((f, i) => { f.plan = all.filter(e => e[0] === (i ? -1 : 1)); if (!f.down) { f.from = f.p; f.t0 = now; f.y0 = f.y; } }); }
    G.feet.forEach((f, i) => {
      const s = i ? -1 : 1, c = side(s), go = e => { const d = ahead(a, now, e[1]), o = world(e[3], e[4]); return [o[0] + d[0], o[1] + d[1]]; };
      if (f.down && now >= f.plan[f.i][2]) { f.down = false; f.i++; f.from = f.p; f.t0 = now; f.y0 = ANKLE; } const e = f.plan[f.i]; let lift = 0;
      if (!f.down && e) { const u = clamp((now - f.t0) / max(0.001, e[1] - f.t0), 0, 1), k = smooth(0, 0.9, u); f.p = mix(f.from, go(e), k); lift = sin(PI * u); f.y = lerp(f.y0, ANKLE, smooth(0, 1, u)) + (a.kind === 'legs' ? 0.06 : 0.035 + 0.45 * max(0, e[1] - f.t0 - 0.06)) * lift; if (u >= 1) { f.down = true; f.y = ANKLE; } }
      const dx = (f.p[0] - p.x) / S, dz = (f.p[1] - p.z) / S, out = s * (a.kind === 'legs' ? s === a.from ? 0.6 : 0.2 : 0.38); set(t, `l${c}t`, dx * cy - dz * sy, f.y, dx * sy + dz * cy); set(t, `l${c}d`, out, -0.4 * lift, 1); set(t, `l${c}p`, out * 1.35, 0, 1); A.info[c] = f.down ? 1 : 0;
    });
  }
  // The body sells it: down and the wrong way first, then all of it the right way.
  function trick(A, p, t, yaw) {
    const a = p.act, u = p.t, q = way(p), d = q.deep, s = a.from, two = a.kind === 'double', m = two ? -a.dir : a.dir, len = two ? D.time : T, rise = smooth(len - 0.1, len, u), y = v => stands(lerp(0.93, v, d)), low = smooth(0, 0.1, u);
    if (a.kind === 'legs') { const w = smooth(0, 0.14, u); set(t, 'pel', 0, lerp(y(0.9), y(0.69), w) + 0.03 * sin(PI * clamp(u / 0.13, 0, 1)), 0); set(t, 'neck', s * 0.05 * (1 - smooth(0.15, 0.3, u)), lerp(0.5, 0.445, d * w), lerp(0.18, 0.34, d * w)); set(t, 'sho', 1, s * 0.12, -s * 0.5 * w); set(t, 'hip', 1, 0, -s * 0.5 * w); }
    else if (a.kind === 'stepback') { const [py, nz, pz] = at([[0, 0.86, 0.2, -0.04], [0.1, 0.72, 0.34, 0.02], [0.24, 0.82, 0.02, 0.06], [0.34, 0.76, 0.16, 0], [T, 0.84, 0.18, 0]], u); set(t, 'pel', 0, y(py), pz); set(t, 'neck', -s * 0.04, sqrt(max(0.1, 0.3 - nz * nz)), nz); set(t, 'sho', 1, -s * 0.06, -s * 0.3); set(t, 'hip', 1, 0, -s * 0.2); }
    else {
      const wrong = smooth(0, 0.08, u) * (1 - smooth(0.1, 0.22, u)), right = smooth(0.1, 0.26, u), back = two ? smooth(0.35, 0.52, u) : 0, lean = m * (right - 2 * back) * (1 - 0.7 * rise), b = a.kind === 'behind' || two && a.wrap && u < IN ? 1 : 0, deepest = lerp(lerp(0.88, b ? 0.72 : 0.67, low), 0.84, rise);
      set(t, 'pel', -m * 0.07 * wrong + 0.03 * lean, y(deepest), -0.1 + 0.08 * b); set(t, 'neck', lerp(0.6, 1, d) * (0.22 * lean - m * 0.17 * wrong), lerp(0.52, 0.45, d * low), lerp(0.16, b ? 0.24 : 0.33, d * low)); set(t, 'sho', 1, m * 0.16 * wrong - 0.27 * lean, (b ? 0.25 * m : -0.4 * lean) * right); set(t, 'hip', 1, 0.02 * lean, -0.18 * lean);
    }
    walk(A, p, t, yaw);
  }
  function hands(A, p, ball) {
    const a = p.act, u = p.t, t = A.tgt, back = a.kind === 'behind' || a.kind === 'double' && a.wrap && u < IN, legs = a.kind === 'legs', w = turns(a, u), py = t[O.pel + 1], b = back ? 1 : 0;
    if (a.kind === 'stepback') { hold(A, side(a.from), { x: ball.x, y: max(ball.y, 0.47), z: ball.z }, [-0.2 * a.from, -1, 0.1], [0, -0.35, 0.9], 0.38, 0.7); set(t, `a${side(a.from)}p`, a.from * 0.6, 0.15, -0.8); bar(A, p, side(-a.from)); return; }
    const wait = side(w.to), let_ = side(w.from), have = s => { const c = side(s); hold(A, c, { x: ball.x, y: max(ball.y, 0.4), z: ball.z }, [lerp(-0.6, -0.7, b) * s, -0.8, lerp(0.05, 0.25, b)], [lerp(-0.2, 0.15, b) * s, -0.5, lerp(0.8, -0.1, b)], 0.36, 0.7); set(t, `a${c}p`, s * 0.8, 0.25, -0.75); };
    // An open hand where the ball will come up, and the other one following through.
    const ready = [back ? 0.44 : legs ? 0.5 : 0.56, 0.5 - py, back ? -0.14 : legs ? 0 : 0.38], gone = [back ? 0.2 : 0.2, 0.52 - py, back ? -0.24 : legs ? 0.1 : 0.44];
    if (w.on !== w.to) A.arm(wait, mix([0.4, 0.16, 0.3], ready, w.wait), [0.85, 0.15, -0.65], [-0.88, -0.35, 0], [-0.05, -0.65, 0.55], 0.25);
    if (w.on !== w.from) { const k = w.on ? smooth(a.kind === 'double' && u > D.mid ? D.time - 0.06 : IN, len(a), u) : 0; A.arm(let_, mix(gone, [0.36, 0.2, 0.42], k), [0.8, 0.2 - 0.5 * k, -0.55], mix([-0.9, -0.4, 0.1], [-0.3, -0.3, 0.9], k), mix([-0.4, -0.7, 0.4], [-0.3, 0.4, 0.5], k), 0.22); }
    if (w.on) have(w.on);
  }
  const len = a => a.kind === 'double' ? D.time : T;

  // ---------------------------------------------------------- the jump shot
  // Some leave part of the jump out: up on their toes first, a short hop after that.
  const less = (A, p) => A.from === 'jumper' && (p.state === 'shoot' || p.state === 'follow') || p.state === 'shoot' ? way(p).shot.low || 0 : 0;
  // The chest: its middle between the shoulders, across, up and ahead.
  function chest(t) {
    const n = [0, 1, 2].map(i => t[O.neck + i]), l = hypot(...n) || 1, up = n.map(v => v / l), a = [0, 1, 2].map(i => t[O.sho + i]), d = a[0] * up[0] + a[1] * up[1] + a[2] * up[2], h = a.map((v, i) => v - up[i] * d), hl = hypot(...h) || 1, sh = h.map(v => v / hl), fw = [sh[1] * up[2] - sh[2] * up[1], sh[2] * up[0] - sh[0] * up[2], sh[0] * up[1] - sh[1] * up[0]];
    const c = up.map((v, i) => t[O.pel + i] + v * 0.504); return { up, sh, fw, on: (x, y, z) => c.map((v, i) => v + sh[i] * x + up[i] * y + fw[i] * z), dir: v => [0, 1, 2].map(i => sh[i] * v[0] + up[i] * v[1] + fw[i] * v[2]) };
  }
  const tilt = (t, a) => { const c = cos(a), n = sin(a); for (const f of ['neck', 'sho']) { const o = O[f], y = t[o + 1], z = t[o + 2]; t[o + 1] = y * c - z * n; t[o + 2] = z * c + y * n; } }; // forward about the hips
  // Legs and back in the air. The crouch before it and the landing are recorded.
  function rise(A, p, t, c) {
    const S = way(p).shot, s = c === 'L' ? 1 : -1, k = (p.state === 'shoot' ? smooth(0.02, 0.2, p.t - UP) : 1) * smooth(0.05, 0.24, A.toLand(p)) * A.hop, fade = A.fade || 0;
    const turn = S.turn * (p.state === 'shoot' ? smooth(0.05, 0.25, p.t) : smooth(0.02, 0.25, A.toLand(p))); t[O.sho + 2] += s * turn; t[O.hip + 2] += s * turn * 0.5; if (k <= 0) return;
    tilt(t, -S.back * k * (1 - fade)); t[O.pel + 2] += 0.25 * S.back * k * (1 - fade);
    for (const [q, f] of [[c, S.mine], [side(-s), S.other]]) { const e = q === 'L' ? 1 : -1, o = O[`l${q}t`], j = k * (1 - 0.8 * fade), v = [t[O.pel] + e * f[0], t[O.pel + 1] - 0.915 + f[1], t[O.pel + 2] + f[2]]; for (let i = 0; i < 3; i++) t[o + i] = lerp(t[o + i], v[i], j); const g = O[`l${q}d`], dv = [e * 0.06, -S.toes, sqrt(max(0.05, 1 - S.toes * S.toes))], pv = [e * 0.12, 0, 1]; for (let i = 0; i < 3; i++) { t[g + i] = lerp(t[g + i], dv[i], j); t[O[`l${q}p`] + i] = lerp(t[O[`l${q}p`] + i], pv[i], j); } }
  }
  // The other hand comes to the ball from wherever it was: k from 0 to 1.
  const ARM = ['t', 'n', 'd', 'p'];
  function join(A, p, c, k, draw) {
    const J = A.join; if (!J || J.act !== p.act) A.join = { act: p.act, v: ARM.map(f => [0, 1, 2].map(i => A.cur[O[`a${c}${f}`] + i])) }; draw(); if (k >= 1) return;
    ARM.forEach((f, j) => { const o = O[`a${c}${f}`], v = A.join.v[j], n = j && j < 3 ? hypot(A.tgt[o], A.tgt[o + 1], A.tgt[o + 2]) / (hypot(...v) || 1) : 1; for (let i = 0; i < 3; i++) A.tgt[o + i] = lerp(v[i] * n, A.tgt[o + i], k); }); A.uses[c] = 'near';
  }
  // Up from the dribble with both hands, past the chin to where they shoot from, elbow bent, and slowly up from there until it goes.
  function shoot(A, p, ball, c, off) {
    const S = way(p).shot, t = A.tgt, s = c === 'L' ? 1 : -1, B = chest(t), u = p.t, [x, y, z] = at([[0, 0.2, -0.46, 0.3], [0.09, 0.15, -0.38, 0.33], [0.19, lerp(0.12, S.set[0], 0.5), 0.0, 0.38], [0.31, ...S.set], [C.shot.ideal, ...mix(S.set, S.top, 0.62)], [C.shot.latest, ...S.top]], u), g = smooth(0, 0.1, u), b = B.on(s * x, y, z).map((v, i) => lerp([ball.x, ball.y, ball.z][i], v, g)), at_ = { x: b[0], y: b[1], z: b[2] };
    const k = smooth(0.1, 0.3, u), both = S.two, n = both ? mix([-s * 0.75, 0, 0.55], [-s * 0.7, 0.3, 0.65], k) : mix([-s * 0.65, -0.1, 0.65], [-s * 0.05, 0.6, 0.8], k), d = both ? mix([0, 0.4, 0.9], [-s * 0.1, 0.95, 0.1], k) : mix([0, 0.5, 0.8], [0, 0.8, -0.6], k);
    hold(A, c, at_, B.dir(n), B.dir(d), 0.3, 0.75); const e = B.dir(both ? [s * 0.8, -0.7, 0.3] : [s * lerp(0.7, 0.3, k), -0.55, lerp(-0.3, 1, k)]); set(t, `a${c}p`, ...e);
    const m = mix([0.75, 0, 0.5], both ? [0.7, 0.3, 0.65] : [1, 0.05, 0.12], k); join(A, p, off, smooth(0, 0.17, u), () => { hold(A, off, at_, B.dir([s * m[0], m[1], m[2]]), B.dir(both ? [s * 0.1, 0.95, 0.1] : mix([0, 0.4, 0.9], [s * 0.05, 1, 0.12], k)), 0.26, 0.7); set(t, `a${off}p`, ...B.dir([-s * 0.9, -0.55, both ? 0.3 : 0.45])); });
  }
  // The hand goes on after the ball, wrist over, and stays there till they come down. Then it drops in front of the shoulder, clear of the face.
  function finish(A, p, c, off) {
    const S = way(p).shot, f = A.fade || 0, k = smooth(0, 0.2, p.t), d = 1 - smooth(0, 0.2, A.toLand(p)), end = mix([S.end[0], S.end[1] - 0.04 * f, S.end[2] - 0.26 * f], [0.36, 0.42, 0.46], d), n = mix([-0.1, -0.7, 0.7], [-0.5, -0.7, 0.4], d); end[0] += 0.2 * sin(PI * d); end[2] += 0.1 * sin(PI * d); A.arm(c, end, [0.6, -0.3, 0.2], n, [0, lerp(-0.5, 0.1, d), 0.85], 0.22);
    if (S.off === 'push') A.arm(off, end, [0.6, -0.3, 0.2], n, [0, lerp(-0.3, 0.1, d), 0.95], 0.2); else if (S.off === 'wide') A.arm(off, mix(mix([0.27, 0.66, 0.34], [0.44, 0.56, 0.3], k), [0.36, 0.3, 0.38], d), [0.7, -0.8, -0.3], mix(mix([-0.9, 0, 0.4], [-0.5, -0.1, 0.85], k), [-0.8, -0.4, 0.4], d), mix(mix([0, 0.8, 0.55], [0.35, 0.8, 0.3], k), [0, 0.3, 0.8], d), 0.28);
    else if (S.off === 'down') A.arm(off, mix([0.27, 0.66, 0.34], [0.34, 0.16, 0.3], k), [0.8, -0.5, -0.3], [-0.8, -0.2, 0.4], mix([0, 0.8, 0.55], [0, 0.2, 0.7], k), 0.35); else A.arm(off, mix([0.27, 0.66, 0.34 - 0.2 * f], [0.36, 0.3, 0.4], d), [0.8, -0.5, -0.1], mix([-0.9, 0, 0.4], [-0.8, -0.4, 0.4], d), [0, lerp(0.8, 0.3, d), 0.55 + 0.3 * d], 0.25);
  }

  // ------------------------------------------------------------- the lay-up
  const lift = p => { const l = p.act.lift || 0; return (p.t - l) / (p.act.time - l); };
  // Off one foot, the other knee up, long on the side of the ball. All of it fades into the recorded landing.
  function drive(A, p, t, c) {
    const up = p.state === 'layup' ? lift(p) : 1; if (up <= 0) return; const s = c === 'L' ? 1 : -1, k = p.state === 'layup' ? smooth(0, 0.16, up) : smooth(0.05, 0.3, A.toLand(p)), dress = way(p).wide < 0.7 ? 0.75 : 1; if (k <= 0) return;
    const to = (f, x, y, z, e = k) => { const o = O[f]; t[o] = lerp(t[o], x, e); t[o + 1] = lerp(t[o + 1], y, e); t[o + 2] = lerp(t[o + 2], z, e); }, long = smooth(0.25, 0.8, up), foot = ANKLE - p.y / A.S, [ky, kz] = at([[0, 0.24, -0.3], [0.34, 0.64, 0.17], [0.6, 0.72, 0.22], [1, 0.68, 0.2]], up), q = side(-s);
    to('pel', 0, lerp(0.9, 1.0, smooth(0, 0.25, up)), 0); to('neck', -s * 0.05 * long, 0.545, lerp(0.17, 0.07, long)); to('sho', 1, s * 0.4 * long, s * 0.36 * long); to('hip', 1, s * 0.12 * long, s * 0.14);
    to(`l${c}t`, s * 0.13, max(foot, 0.105 + (ky - 0.105) * dress), kz * dress); to(`l${c}d`, s * 0.06, -0.42, 0.9); to(`l${c}p`, s * 0.1, 0.35, 1);
    to(`l${q}t`, -s * 0.09, max(foot, 0.13), -0.05 - 0.22 * smooth(0, 0.4, up)); to(`l${q}d`, -s * 0.06, -0.85 * smooth(0.02, 0.2, up), 0.5); to(`l${q}p`, -s * 0.1, 0, 1);
  }
  // Both hands from the hip to the chest, and then one: under the ball with nobody near, behind it otherwise.
  function lay(A, p, ball, c, off) {
    const t = A.tgt, s = c === 'L' ? 1 : -1, B = chest(t), u = lift(p), roll = p.act.roll, [x, y, z] = at([[0, 0.26, -0.44, 0.3], [0.14, 0.24, -0.34, 0.34], [0.36, 0.2, 0.0, 0.4], [0.6, 0.2, 0.36, roll ? 0.42 : 0.34], [0.86, 0.16, roll ? 0.62 : 0.66, roll ? 0.38 : 0.3], [1, 0.16, 0.66, 0.34]], u), g = smooth(0, 0.2, u), b = B.on(s * x, y, z).map((v, i) => lerp([ball.x, ball.y, ball.z][i], v, g)), at_ = { x: b[0], y: b[1], z: b[2] };
    const k = smooth(0.2, 0.5, u), n = mix([-s * 0.7, 0.1, 0.55], roll ? [-s * 0.05, 1, 0.1] : [-s * 0.05, 0.55, 0.85], k), d = mix([0, 0.2, 0.95], roll ? [0, -0.05, 1] : [0, 0.85, -0.5], k); hold(A, c, at_, n, d, lerp(0.35, 0.2, k), 0.7); set(t, `a${c}p`, s * 0.65, -0.4, lerp(-0.2, 0.55, k));
    if (u < 0.42) join(A, p, off, p.act.euro ? 1 : smooth(0, 0.4, u), () => { hold(A, off, at_, [s * 0.8, 0.1, 0.5], [0, 0.35, 0.9], 0.3, 0.7); set(t, `a${off}p`, -s * 0.9, -0.55, -0.2); }); else A.arm(off, mix([0.24, 0.36, 0.42], [0.42, 0.42, 0.26], smooth(0.42, 0.75, u)), [0.9, -0.5, -0.3], [-0.3, -0.25, 0.9], [-0.1, 0.65, 0.5], 0.3); // the free arm keeps the way clear
  }

  SH.moves = { WAYS, own, ball, low, stance, bar, trick, hands, less, rise, shoot, finish, drive, lay };
})();
