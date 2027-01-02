// Moves the characters. The body plays recorded movement (js/motion.js): several
// times a second it looks up the recorded moment that best continues what the
// player is doing, and special moves play a chosen take in step with the rules.
// On top of that, feet that are down stay put, and hands go where the ball is.
// Local space: +x is the player's left, +z is ahead, feet at y=0.
(function () {
  const SH = window.SH, T = THREE, R = SH.rig, O = R.OFF, C = SH.config, M = SH.motion, MV = SH.moves, N = M.N;
  const { sin, cos, abs, min, max, PI, hypot, exp, sqrt, atan2 } = Math, { clamp, lerp, smooth, wrap } = SH.math;
  const set = (p, k, x, y, z) => { const o = O[k]; p[o] = x; p[o + 1] = y; p[o + 2] = z; };
  const BALL = C.ballR + 0.017, PALM = 0.115, TOE = 0.15, SOLE = 0.085, TAU = PI * 2;
  const damp = (rate, dt) => 1 - exp(-rate * dt);
  // Parts of a pose that switch between recordings and hand-made poses on their own.
  const PARTS = { body: [0, O.aLt], L: [O.aLt, O.aRt], R: [O.aRt, O.lLt], legs: [O.lLt, N] };
  const DIRS = new Uint8Array(N); for (const f of ['hd', 'hu', 'aLp', 'aLn', 'aLd', 'aRp', 'aRn', 'aRd', 'lLp', 'lLd', 'lRp', 'lRd']) DIRS.fill(1, O[f], O[f] + 3);
  const BACK = ['neck', 'sho', 'aLt', 'aLp', 'aLn', 'aLd', 'aRt', 'aRp', 'aRn', 'aRd'];
  const OFFS = ['ox', 'oz', 'oy', 'oyaw'], HOLD = [1.5, 1.2]; // stay with a recording unless another is this much better
  // How far a hand may turn and bend, in radians, and how quickly it follows: forearm turn (+ = palm towards the ground), bend towards the palm, bend towards the thumb.
  const WRIST = { rest: { turn: [-0.2, 0.75], flex: [-0.35, 0.35], side: [-0.12, 0.2], rate: 9, ease: 0.5 }, free: { turn: [-1.0, 1.1], flex: [-0.7, 0.7], side: [-0.25, 0.25], rate: 16, ease: 1 }, ball: { turn: [-1.35, 1.5], flex: [-1.0, 1.0], side: [-0.3, 0.25], rate: 26, ease: 1 }, show: { turn: [-1.5, 1.6], flex: [-1.0, 1.0], side: [-0.45, 0.35], rate: 22, ease: 1 } };
  // Dunks: moment, ball from the shoulders (out, up, ahead), palm (out, up, ahead), elbow (out, up, ahead).
  const KEYS = {
    one: [[0, 0.16, -0.42, 0.36, -0.6, 0.2, 0.7, 0.8, -0.5, -0.5], [0.2, 0.14, -0.2, 0.4, -0.7, 0.35, 0.6, 0.9, -0.5, -0.3], [0.36, 0.34, 0.16, 0.34, -0.4, 0.4, 0.8, 1, -0.4, 0], [0.54, 0.36, 0.42, -0.16, -0.1, 0.5, 0.85, 1, 0, 0.1], [0.74, 0.24, 0.68, 0.1, 0, 0.05, 1, 0.9, 0, 0.5], [1, 0.1, 0.5, 0.5, 0, -0.55, 0.85, 0.8, 0.3, 0.2]],
    two: [[0, 0.06, -0.42, 0.36, 0, 0.1, 0.5, 0.9, -0.5, -0.4], [0.2, 0, -0.18, 0.42, 0, 0.2, 0.5, 1, -0.5, -0.2], [0.38, 0, 0.24, 0.42, 0, 0.2, 0.5, 0.8, -0.8, 0.3], [0.56, 0, 0.54, -0.04, 0, 0.25, 0.6, 0.6, -0.1, 0.9], [0.76, 0, 0.68, 0.14, 0, 0, 0.5, 0.6, -0.1, 0.8], [1, 0, 0.5, 0.5, 0, -0.4, 0.5, 0.9, 0.2, 0.2]],
    mill: [[0, 0.16, -0.42, 0.36, -0.6, 0.2, 0.7, 0.8, -0.5, -0.5], [0.16, 0.14, -0.26, 0.4, -0.7, 0.2, 0.6, 0.9, -0.4, -0.4], [0.3, 0.4, -0.52, 0.16, -0.9, 0, 0.3, 0.7, 0.1, -0.7], [0.44, 0.52, -0.24, -0.4, -0.85, 0.15, -0.3, 0.8, 0.5, -0.2], [0.6, 0.5, 0.26, -0.38, -0.4, 0.5, 0.7, 1, 0.1, 0.1], [0.78, 0.28, 0.68, 0.06, 0, 0.05, 1, 0.9, 0, 0.4], [1, 0.1, 0.5, 0.5, 0, -0.55, 0.85, 0.8, 0.3, 0.2]],
    // Signature dunks. Tomahawk: way back behind the head, and down like a hammer.
    hammer: [[0, 0.16, -0.42, 0.36, -0.6, 0.2, 0.7, 0.8, -0.5, -0.5], [0.18, 0.14, -0.16, 0.42, -0.7, 0.3, 0.6, 0.9, -0.4, -0.3], [0.32, 0.36, 0.34, 0.2, -0.3, 0.2, 0.9, 1, 0, 0.1], [0.46, 0.27, 0.27, -0.3, -0.1, 0.1, 1, 0.7, 0.9, 0.3], [0.64, 0.25, 0.22, -0.36, -0.1, 0.1, 1, 0.6, 1, 0.4], [0.78, 0.24, 0.68, 0.06, 0, 0, 1, 0.8, 0.3, 0.5], [1, 0.1, 0.5, 0.5, 0, -0.55, 0.85, 0.8, 0.3, 0.2]],
    // Off the glass: both hands push it up at the backboard, wait for it above the head and throw it down. The third key is the throw, the fifth the catch.
    glass: [[0, 0.06, -0.42, 0.36, 0, 0.1, 0.5, 0.9, -0.5, -0.4], [0.18, 0, -0.04, 0.34, 0, 0.1, 0.7, 1, -0.5, -0.1], [0.3, 0, 0.5, 0.46, 0, 0.1, 0.9, 0.9, -0.3, 0.3], [0.5, 0, 0.64, 0.24, 0, 0.3, 0.6, 0.8, -0.1, 0.6], [0.8, 0, 0.7, 0.06, 0, 0.1, 0.5, 0.6, 0, 0.8], [1, 0, 0.5, 0.5, 0, -0.4, 0.5, 0.9, 0.2, 0.2]],
    // Reverse: held low through the turn, then over the head and back.
    reverse: [[0, 0.06, -0.42, 0.36, 0, 0.1, 0.5, 0.9, -0.5, -0.4], [0.2, 0, -0.2, 0.42, 0, 0.2, 0.5, 1, -0.4, 0], [0.42, 0, -0.36, 0.38, 0, 0.3, 0.4, 1, -0.3, -0.2], [0.58, 0, 0.1, 0.42, 0, 0.3, 0.3, 1, -0.2, 0.2], [0.72, 0, 0.6, 0.22, 0, 0.2, -0.3, 0.9, 0.1, 0.6], [0.84, 0, 0.7, -0.1, 0, -0.1, -0.6, 0.9, 0.2, 0.6], [1, 0, 0.5, -0.4, 0, -0.5, -0.6, 0.9, 0.3, 0.4]],
    // Cradle: tucked into the forearm, across the belly, down and round the outside.
    cradle: [[0, 0.16, -0.42, 0.36, -0.6, 0.2, 0.7, 0.8, -0.5, -0.5], [0.16, 0.06, -0.22, 0.42, -0.4, 0.5, 0.1, 0.9, -0.4, -0.3], [0.32, -0.14, -0.36, 0.36, -0.3, 0.6, -0.6, 1, -0.2, 0.1], [0.46, 0.26, -0.58, 0.28, -0.3, 0.7, -0.5, 1, 0.1, -0.5], [0.58, 0.56, -0.3, -0.04, -0.7, 0.6, 0.1, 0.8, 0.1, -0.8], [0.69, 0.52, 0.2, -0.14, -0.6, 0.3, 0.7, 0.9, -0.2, -0.4], [0.8, 0.28, 0.68, 0.08, 0, 0.05, 1, 0.9, 0, 0.4], [1, 0.1, 0.5, 0.5, 0, -0.55, 0.85, 0.8, 0.3, 0.2]],
    // Elbow hang: straight up beside the head, then down through the rim as far as the arm goes.
    elbow: [[0, 0.16, -0.42, 0.36, -0.6, 0.2, 0.7, 0.8, -0.5, -0.5], [0.18, 0.16, -0.14, 0.42, -0.7, 0.35, 0.6, 0.9, -0.5, -0.3], [0.34, 0.28, 0.34, 0.3, -0.3, 0.3, 0.9, 1, -0.2, 0], [0.5, 0.24, 0.66, 0.02, -0.1, 0.3, 0.95, 1, 0.1, 0.1], [0.74, 0.2, 0.78, 0.1, 0, 0, 1, 0.8, 0.4, 0.2], [1, 0.1, 0.3, 0.42, 0, -0.95, 0.3, 0.2, 1, 0]],
    // Split: the ball reached up and out ahead on a straight arm, and held there while the legs are wide apart.
    split: [[0, 0.16, -0.42, 0.36, -0.6, 0.2, 0.7, 0.8, -0.5, -0.5], [0.2, 0.18, -0.12, 0.42, -0.7, 0.35, 0.6, 0.9, -0.5, -0.3], [0.32, 0.17, 0.4, 0.46, -0.2, 0.25, 0.9, 1, -0.2, 0.1], [0.42, 0.12, 0.62, 0.44, 0, 0.1, 1, 1, 0, 0.2], [0.77, 0.12, 0.65, 0.4, 0, 0.1, 1, 1, 0, 0.2], [1, 0.1, 0.5, 0.5, 0, -0.55, 0.85, 0.8, 0.3, 0.2]],
    // Statue of Liberty: up at once, and held straight up like a torch all the way.
    statue: [[0, 0.16, -0.42, 0.36, -0.6, 0.2, 0.7, 0.8, -0.5, -0.5], [0.16, 0.26, 0.02, 0.42, -0.5, 0.5, 0.6, 0.9, -0.5, -0.2], [0.29, 0.27, 0.6, 0.24, -0.1, 0.6, 0.7, 1, -0.1, 0.2], [0.4, 0.21, 0.79, 0.08, 0, 0.62, 0.78, 1, 0, 0.1], [0.78, 0.19, 0.8, 0.08, 0, 0.5, 0.86, 1, 0, 0.2], [1, 0.1, 0.5, 0.5, 0, -0.55, 0.85, 0.8, 0.3, 0.2]],
    // Between the legs, measured from the hips: down in the other hand, under the raised thigh, and round the outside.
    legs: [[0, 0.16, 0.08, 0.36, -0.6, 0.2, 0.7, 0.8, -0.5, -0.5], [0.17, -0.04, 0.26, 0.42, -0.5, 0.3, 0.4, 0.9, -0.4, -0.3], [0.3, -0.16, -0.02, 0.4, -0.8, 0.3, 0, 0.9, 0, -0.5], [0.41, 0.02, -0.22, 0.24, -0.9, 0.3, 0.1, 0.9, 0.1, -0.6], [0.51, 0.3, -0.2, 0.16, -0.9, 0.35, 0.2, 0.9, 0.1, -0.6], [0.63, 0.52, 0.2, 0.08, -0.6, 0.3, 0.7, 0.9, -0.2, -0.5], [0.75, 0.42, 0.86, 0.0, -0.1, 0.1, 1, 0.9, 0, 0.3], [0.84, 0.26, 1.16, 0.1, 0, 0, 1, 0.9, 0, 0.4], [1, 0.1, 1, 0.5, 0, -0.55, 0.85, 0.8, 0.3, 0.2]],
    whirl: [[0, 0.12, -0.4, 0.36, -0.6, 0.2, 0.7, 0.8, -0.5, -0.5], [0.2, 0.05, -0.2, 0.4, -0.7, 0.2, 0.6, 0.9, -0.5, -0.3], [0.4, 0.06, -0.16, 0.4, -0.7, 0.25, 0.6, 0.9, -0.5, -0.3], [0.54, 0.34, 0.16, 0.36, -0.4, 0.4, 0.8, 1, -0.4, 0], [0.67, 0.36, 0.46, -0.08, -0.1, 0.45, 0.85, 1, 0, 0.1], [0.82, 0.24, 0.68, 0.12, 0, 0.05, 1, 0.9, 0, 0.5], [1, 0.1, 0.5, 0.5, 0, -0.55, 0.85, 0.8, 0.3, 0.2]],
  };
  const turnXZ = (p, o, c, s) => { const x = p[o], z = p[o + 2]; p[o] = x * c + z * s; p[o + 2] = z * c - x * s; };

  // How each player stands around on the team screen. An arm is [out, up, ahead] from the hips, where the elbow points, where the palm faces, where the fingers point and how far they curl. side: the leg that takes the weight.
  const EASY = [[0.255, -0.12, 0.075], [0.4, 0, -1], [-0.9, 0, -0.45], [-0.12, -1, 0.2], 0.55], DOWN = [[0.245, -0.14, 0.05], [0.3, 0, -1], [-1, 0, -0.2], [-0.1, -1, 0.12], 0.5], POCKET = [[0.185, 0, 0.045], [1, 0, -0.75], [-1, 0, 0], [-0.2, -1, 0.1], 0.6], HIP = [[0.25, 0.1, -0.02], [1, 0, -0.55], [-0.5, -0.7, -0.4], [-0.45, -0.35, 0.8], 0.35];
  const STANCES = {
    moose: { side: 1, lean: 0.03, turn: 0.16, wide: 0.03, L: [[-0.15, 0.25, 0.17], [1, -0.7, 0.25], [0, 0.1, -1], [-1, 0.15, -0.25], 0.5], R: [[-0.13, 0.31, 0.24], [1, -0.7, 0.25], [0, 0, -1], [-1, 0.1, -0.3], 0.5] }, // arms folded
    tempo: { side: -1, lean: 0.05, turn: 0.22, L: EASY, R: [[0.44, 0.0, 0.1], [1, 0.2, -0.8], [-0.9, 0.2, -0.45], [-0.45, -0.4, 0.8], 0.5] }, // the ball rests on his hip
    sky: { side: 1, lean: 0.06, turn: -0.12, L: EASY, R: POCKET },
    breeze: { side: -1, lean: 0.03, turn: 0.1, L: HIP, R: HIP },
    echo: { side: -1, lean: 0.05, turn: 0.14, L: EASY, R: HIP },
    ghost: { side: -1, lean: 0.05, turn: 0.14, L: DOWN, R: EASY },
    wonder: { side: -1, lean: 0.05, turn: 0.16, L: [[0.225, 0.1, -0.01], [1, 0, -0.6], ...HIP.slice(2)], R: EASY },
    dime: { side: 1, lean: 0.055, turn: -0.2, L: POCKET, R: POCKET },
    rain: { side: -1, lean: 0.045, turn: -0.26, L: EASY, R: DOWN },
  };

  class Animator {
    constructor(body, player) {
      this.body = body; this.p = player; this.S = body.size || 1; this.sv = new T.Vector3(this.S, this.S, this.S); // some are taller than others
      this.cur = R.pose({ pel: [0, 0.96, 0] }); this.tgt = R.pose(); this.time = player.i * 3.7; this.world = new T.Matrix4(); this.inv = new T.Matrix4();
      this.fresh = true; this.v1 = new T.Vector3(); this.v2 = new T.Vector3(); this.ball = new T.Vector3(); this.held = new T.Vector3();
      this.src = new Float32Array(N); this.next = new Float32Array(N); this.off = new Float32Array(N); this.offV = new Float32Array(N); this.pre = new Float32Array(N); this.preV = new Float32Array(N); this.modes = {}; this.half = {}; this.info = {}; this.play = null; this.look = 0; this.trail = [];
      this.ft = [0, 1].map(() => ({ on: false, x: 0, z: 0, yaw: 0, ox: 0, oz: 0, oy: 0, oyaw: 0, v: [0, 0, 0, 0], wait: false })); this.yaw = 0; this.yawV = 0; this.k = 1; this.veer = 0; this.sink = this.sinkV = this.drop = 0; this.run = 0; this.curl = [0.45, 0.45]; this.spr = [0.2, 0.2]; this.q = { p: this.pre, fv: new Float32Array(6), v: [0, 0], back: [0, 0], path: new Float32Array(6), turn: [0, 0, 0], low: 1 }; this.vel = [0, 0]; this.acc = [0, 0]; this.eye = [0, 0, 1];
    }
    snap() { this.fresh = true; }
    guarding(g, p, has) { const b = g.ball; return g.phase === 'live' && !has && (b.mode === 'held' ? g.p[b.owner].team !== p.team : b.mode === 'pass' && b.from.team !== p.team); }

    // Put a hand on the ball: n is the way the palm faces, d the way the fingers point.
    grip(c, b, n, d, curl = 0.45, spread = 0.7) {
      const p = this.tgt, nl = hypot(...n), pel = O.pel; for (let i = 0; i < 3; i++) n[i] /= nl;
      if (!d[0] && !d[1] && !d[2]) { // no finger direction given: let the hand carry on from the forearm
        const i = c === 'L' ? 0 : 1, F = this.fore || (this.fore = new Float32Array(6)), W = this.body.rig && (this.body.rig.S || this.body.rig.W) || 1; d[1] = 1; for (let k = 0; k < 3; k++) { set(p, `a${c}t`, b.x - n[0] * BALL - d[0] * PALM - p[pel], b.y - n[1] * BALL - d[1] * PALM - p[pel + 1], b.z - n[2] * BALL - d[2] * PALM - p[pel + 2]); R.forearm(p, i, W, F); const q = F[0] * n[0] + F[1] * n[1] + F[2] * n[2]; const u = this.wr && this.wr[c].h || F; for (let j = 0; j < 3; j++) d[j] = F[j] - n[j] * q + 0.3 * u[j]; const w = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; for (let j = 0; j < 3; j++) d[j] -= n[j] * w; const l = hypot(...d) || 1; for (let j = 0; j < 3; j++) d[j] /= l; }
      }
      const dl = hypot(...d); for (let i = 0; i < 3; i++) d[i] /= dl;
      set(p, `a${c}t`, b.x - n[0] * BALL - d[0] * PALM - p[pel], b.y - n[1] * BALL - d[1] * PALM - p[pel + 1], b.z - n[2] * BALL - d[2] * PALM - p[pel + 2]);
      set(p, `a${c}n`, ...n); set(p, `a${c}d`, ...d); this.fingers(c, curl, spread); this.uses[c] = 'ball';
    }
    arm(c, to, pole, n, d = [0, 0, 0], curl = 0.4) { const p = this.tgt, s = c === 'L' ? 1 : -1; set(p, `a${c}t`, s * to[0], to[1], to[2]); set(p, `a${c}p`, s * pole[0], pole[1], pole[2]); set(p, `a${c}n`, s * n[0], n[1], n[2]); set(p, `a${c}d`, s * d[0], d[1], d[2]); this.fingers(c, curl, 0.35); this.uses[c] = 'free'; }
    fingers(c, curl, spread) { const i = c === 'L' ? 0 : 1; this.tgt[O.curl + i] = curl; this.tgt[O.spr + i] = spread; if (i) this.tgt[O.curl + 2] = 0; }

    // Keep a held ball on the drawn body, and ease it over whenever the rules move it in one go. Only the picture changes.
    carry(g, p, b, has, dt) {
      const key = has ? p.state + (p.act && p.act.kind || '') + g.phase : '', B = this.bl = this.bl || { w: [0, 0, 0], r: [0, 0, 0], t: 1, T: 1, key: '' }, cy = cos(this.yaw), sy = sin(this.yaw);
      if (has) {
        const k = p.state === 'dunk' ? p.act.level === 1 && p.act.toss && p.act.toss.b0 ? 0 : 1 - smooth(0.2, 0.6, p.t / p.act.time) : p.act && p.act.kind === 'dome' ? 0 : 1, d = wrap(this.yaw - p.face - (this.whirl ? p.spin : 0)) * k, c = cos(d), s = sin(d), dx = b.x - p.x, dz = b.z - p.z; b.x = p.x + dx * c + dz * s; b.z = p.z - dx * s + dz * c;
        if (this.pull && !this.fresh) { const u = this.pull; if (p.state !== 'move') { u[0] *= 0.85; u[1] *= 0.85; } b.x -= u[0] * cy + u[1] * sy; b.z -= u[1] * cy - u[0] * sy; }
        if (g.phase === 'check') b.y -= 0.2; // held lower, in a crouch
        else if (g.phase === 'live' && (p.state === 'move' || p.state === 'trick')) { const v = this.lb || (this.lb = [0, 0, 0]), S = this.S, x = b.x - p.x, z = b.z - p.z; v[0] = (x * cy - z * sy) / S; v[1] = b.y / S; v[2] = (x * sy + z * cy) / S; MV.ball(this, p, v); b.x = p.x + (v[0] * cy + v[2] * sy) * S; b.y = max(C.ballR, v[1] * S); b.z = p.z + (v[2] * cy - v[0] * sy) * S; }
        const raw = [b.x - p.x, b.y, b.z - p.z], leap = B.raw ? hypot(raw[0] - B.raw[0], raw[1] - B.raw[1], raw[2] - B.raw[2]) : 0; B.raw = raw;
        if (this.fresh) B.t = B.T; else if (key !== B.key || leap > 0.3) { const x = B.w[0] + p.vx * dt - b.x, z = B.w[2] + p.vz * dt - b.z; B.r = [x * cy - z * sy, B.w[1] - b.y, x * sy + z * cy]; const n = hypot(...B.r); B.t = 0; B.T = n > 4 ? 0.001 : clamp(n * 0.22, 0.05, 0.38); }
        B.t = min(B.T, B.t + dt); const e = 1 - smooth(0, B.T, B.t); b.x += (B.r[0] * cy + B.r[2] * sy) * e; b.y = max(C.ballR, b.y + B.r[1] * e); b.z += (B.r[2] * cy - B.r[0] * sy) * e;
      }
      else B.raw = null;
      B.key = key; B.w[0] = b.x; B.w[1] = b.y; B.w[2] = b.z;
    }
    // Where the chest should face. Smoother than the rules, which can flip in an instant.
    facing(g, p, has, sp, dt) {
      let to = p.face, w = 11; const live = g.phase === 'live', run = atan2(p.vx, p.vz), a = p.act;
      if (p.state === 'trick' && a.kind === 'spin' && !this.fresh) { // turn as the recording does, measured from the way the player travels
        const was = this.yaw, way = atan2(a.vx, a.vz) - (a.dir > 0 ? -PI / 2 : PI / 2), at = u => { M.sample(M.clips.spin, u, a.dir > 0 ? 1 : 0, this.next, this.info2 || (this.info2 = {})); return way + this.info2.yaw; };
        if (this.whirl !== a) { this.whirl = a; let best = 9; this.spin0 = 0.03; for (let u = 0; u < 0.32; u += 1 / 30) { const e = M.sample(M.clips.spin, u, a.dir > 0 ? 1 : 0, this.next), d = u * 0.5 + ['lLt', 'lRt'].reduce((n, f) => n + hypot(e[O[f]] - this.pre[O[f]], e[O[f] + 1] - this.pre[O[f] + 1], e[O[f] + 2] - this.pre[O[f] + 2]), 0); if (d < best) { best = d; this.spin0 = u; } } // start where the feet already are
          this.whirl0 = wrap(this.yaw - at(this.spinAt({ t: 0, act: a }))); } this.yaw = wrap(at(this.spinAt(p)) + this.whirl0 * (1 - smooth(0, 0.7, p.t / a.time))); if (dt) this.yawV = clamp(wrap(this.yaw - was) / dt, -9, 9); return;
      }
      if (this.show) { const S = this.show, m = g.p[g.scorer]; to = S.key === 'mate' ? p.face + clamp(wrap(atan2(m.x - p.x, m.z - p.z) - p.face), -0.8, 0.8) : S.key === 'win' ? this.lane + (S.A.yaw || 0) : p.face; }
      this.whirl = null; if (p.state === 'hang' && a.sig === 'reverse' && this.turned !== a) { this.turned = a; this.yaw = wrap(this.yaw + PI); } // the turn is now simply the way they face
      if (p.state === 'move' && live && has) { const hoop = atan2(-p.x, -p.z); to = hoop + wrap(run - hoop) * smooth(0.5, 2.6, sp) * lerp(0.62, 1, smooth(3.6, 5.4, sp)); }
      else if (p.state === 'move' && live && g.ball.mode === 'held' && sp > 0.5) { // defending: shuffle when slow, turn and run when fast
        let d = wrap(run - to); if (abs(d) > 2.2 && d * (this.side || 1) < 0) d += TAU * (this.side || 1); this.side = d < 0 ? -1 : 1; to += d * 0.82 * smooth(2.7, 4.3, sp);
      }
      if (this.fresh) { this.yaw = p.face; this.yawV = 0; return; } if (['shoot', 'dunk', 'layup'].includes(p.state)) w = 17; else if (live && !has && p.state === 'move' && sp < 1) w = lerp(7, 11, sp);
      const n = max(1, Math.ceil(dt / 0.017)), d = dt / n; for (let i = 0; i < n; i++) { this.yawV += (wrap(to - this.yaw) * w * w - this.yawV * 2 * w) * d; this.yawV = clamp(this.yawV, -9, 9); this.yaw = wrap(this.yaw + this.yawV * d); }
    }

    // -------------------------------------------------------- which recording
    // Special moves: a take, and the moment of it that belongs to this moment of the rules.
    take(p, g, has) {
      const a = p.act || {}, c = M.clips, hand = p.hand, flip = clip => clip.hand && clip.hand !== hand ? 1 : 0, line = (x, ...pts) => { for (let i = 2; i < pts.length; i += 2) if (x <= pts[i] || i === pts.length - 2) return lerp(pts[i - 1], pts[i + 1], clamp((x - pts[i - 2]) / (pts[i] - pts[i - 2]), 0, 1)); };
      const S = C.shot; switch (p.state) {
        case 'shoot': this.from = 'jumper'; return { c: c.jumper, mir: flip(c.jumper), t: line(p.t, 0, 0.72, S.jumpAt, 0.95, S.ideal, 1.1, S.latest, 1.13), half: 0.06 };
        case 'layup': this.from = 'layup'; if (a.euro) return p.t < a.lift ? { c: c.layup, mir: flip(c.layup), key: 'euro', t: 0.5, half: 0.05 } : { c: c.layup, mir: flip(c.layup), key: 'up', t: line((p.t - a.lift) / (a.time - a.lift), -0.2, 0.6, 0.12, 0.7, 0.86, 0.88), half: 0.08 }; return { c: c.layup, mir: flip(c.layup), t: line(p.t / a.time, 0, 0.56, 0.12, 0.7, 0.86, 0.88), half: 0.07 };
        case 'follow': { // ride the rest of the jump down
          if (this.from === 'dunk') return this.drops(p, c); const lay = this.from === 'layup', clip = lay ? c.layup : c.jumper, let_ = lay ? 0.88 : 1.12, down = lay ? 1.36 : 1.5; if (p.t < 0.03 || this.fall0 === undefined) this.fall0 = max(0.05, this.toLand(p));
          const left = this.toLand(p); if (p.y > 0) this.landT = p.t; return { c: clip, mir: flip(clip), key: 'shot', t: p.y > 0 ? lerp(down, let_, clamp(left / this.fall0, 0, 1)) : down + (p.t - (this.landT || 0)) * 1.1 };
        }
        case 'dunk': { // one foot, the other knee driving up; a long one stretches out, a spinning one tucks
          this.from = 'dunk'; const k = p.t / a.time, own = a.level === 1 && a.sig !== 'mill' ? a.sig : '', far = hypot(a.x0 - a.x1, a.z0 - a.z1) > 1.7, clip = a.level >= 2 || own === 'reverse' ? c.tuck : far && a.level !== 1 ? c.leap : c.soar;
          return { c: clip, mir: flip(clip), key: 'dunk' + clip.name + own, t: clip === c.tuck ? line(k, 0, 0.19, 0.14, 0.31, 0.72, 0.5, 1, 0.62) : far && a.level !== 1 ? line(k, 0, 0.17, 0.14, 0.29, 0.72, 0.5, 1, 0.6) : line(k, 0, 0.13, 0.14, 0.26, 0.72, 0.56, 1, 0.68), half: 0.06 };
        }
        case 'hang': if (p.t < p.act.hold) return { c: c.swing, mir: 0, key: 'hang', t: 0.45 + 0.2 * sin(PI * p.t / p.act.hold), half: 0.14 }; return this.drops(p, c);
        case 'block': { const mir = this.reachSide > 0 ? 1 : 0; if (p.y > 0) this.landT = p.t; const up = C.jump.v / C.gravity; return { c: c.layup, mir, t: p.y > 0 ? line(p.t, 0, 0.6, up * 0.5, 0.8, up, 0.95, up * 2, 1.36) : 1.36 + (p.t - (this.landT || 0)), half: 0.05 }; }
        case 'trick': if (a.kind === 'spin') return { c: c.spin, mir: a.dir > 0 ? 1 : 0, t: this.spinAt(p), half: 0.06 }; if (!MV.own(p)) return null; if (this.doing !== a) { this.doing = a; this.done = (this.done || 0) + 1; } return { c: c.ready, mir: 0, key: 'made' + this.done, t: 1, half: 0.045 };
        case 'stumble': return { c: c.stagger, mir: p.i & 1, t: line(p.t / a.time, 0, 0.3, 1, 1.5), half: 0.08 };
        case 'fall': { const up = a.time - 0.8; return p.t < up ? { c: c.slip, mir: p.i & 1, key: 'down', t: 0.24 + p.t * 1.1, half: 0.06 } : { c: c.getup, mir: p.i & 1, key: 'rise', t: 0.12 + (p.t - up) * 1.45, half: 0.13 }; }
      }
      if (this.show) { this.landed = 9; return { c: c.wait1, mir: 0, t: 1, key: this.show.key, half: 0.11 }; }
      if (p.state === 'move' && this.landed < 0.6 && hypot(p.vx, p.vz) < 1.2) return this.drops(p, c); this.landed = 9;
      if (g.phase === 'check' && p.state === 'move') return { c: c.ready, mir: p.i & 1, key: 'set', t: 0.4 + p.i * 0.93 + g.phaseT, half: 0.2 };
      // Off the ball with nowhere to go: settle into a ready stance.
      const v = hypot(p.vx, p.vz), off = g.phase === 'live' && p.state === 'move' && !has && !this.guarding(g, p, has) && v < (this.settled > 0.18 ? 0.5 : 0.12); this.settled = off ? (this.settled || 0) + this.dt : 0; if (this.settled > 0.18) return { c: c.ready, mir: p.i & 1, key: 'stand', t: 0.4 + abs((this.time + p.i) % 11 - 5.5), half: 0.17 }; return null;
    }
    won(g, p) { return g.scorer !== undefined && g.p[g.scorer].team === p.team; }
    // After a basket, as soon as they stand: the scorer has a celebration of their own (js/party.js), team mates cheer, the other side takes it each in their own way. On the last screen every winner celebrates.
    showing(g, p, dt) {
      const on = (g.phase === 'scored' || g.phase === 'over') && g.scorer !== undefined && p.state === 'move' && p.y <= 0 && !(this.landed < 0.3) && (this.show || hypot(p.vx, p.vz) < 0.5) && (g.phase === 'over' || p.i !== g.scorer || g.phaseT > C.phase.bow); /* the scorer waits for the camera */ if (!on) return this.show = null;
      const P = SH.party, won = this.won(g, p), key = !won ? 'lose' : g.final || !g.trio || p.i === g.scorer ? 'win' : 'mate', eye = g.lens, way = () => eye ? atan2(eye.x - p.x, eye.z - p.z) : p.face;
      if (this.fresh || !this.show || this.show.key !== key) { this.partyT = 0; const l = this.lane = way(), sx = sin(l), sz = cos(l); this.room = g.p.some(q => { const x = q.x - p.x, z = q.z - p.z, f = clamp(x * sx + z * sz, 0, 0.9); return q !== p && q.i !== p.i && hypot(x - sx * f, z - sz * f) < 0.75; }) ? 0 : 1; } else this.partyT += dt;
      const A = key === 'mate' ? P.mate(this.partyT, p.i) : P[key][p.id](this.partyT, !!g.final, this.room); if (A.walk === undefined) this.lane = way(); else { p.x += sin(this.lane) * A.walk; p.z += cos(this.lane) * A.walk; } return this.show = { A, key };
    }
    // Coming down from the rim: legs reach for the ground, and the knees take the landing.
    drops(p, c) { const left = this.toLand(p); if (p.y > 0) { if (!(this.landed < 0)) this.fall0 = max(0.05, left); this.landed = -1; } else this.landed = this.landed < 0 ? 0 : this.landed + this.dt; return p.y > 0 ? { c: c.soar, mir: p.i & 1, key: 'down', t: lerp(0.8, 0.56, clamp(left / this.fall0, 0, 1)), half: 0.12 } : { c: c.drop, mir: p.i & 1, key: 'land', t: 0.37 + this.landed, half: 0.08 }; }
    spinAt(p) { return lerp(this.spin0, 1.08, clamp(p.t / p.act.time, 0, 1)); }
    toLand(p) { return (p.vy + sqrt(max(0, p.vy * p.vy + 2 * C.gravity * p.y))) / C.gravity; }

    // Everything else: keep playing the current recording, and jump to a better moment when there is one.
    follow(p, g, has, dt, yaw) {
      const q = this.q, live = g.phase === 'live', sp = hypot(p.vx, p.vz) / this.S, guard = this.guarding(g, p, has), cy = cos(yaw), sy = sin(yaw), P = this.play, trick = p.state === 'trick';
      const tags = has && live ? 'db' : guard ? (sp > 3 ? 'gbr' : 'g') : 'wri', hand = has && live ? p.hand : 0, key = tags[0] + hand + (sp > 3); this.look -= dt; let go = !P || P.key || this.fresh || !M.fits(P, tags, hand);
      if (!go) { const v = M.motion(P.c, P.t, P.mir, this.tmp || (this.tmp = [])), cs = hypot(v[0], v[1]), r = cs > 0.7 && sp > 0.7 ? clamp(sp / cs, 0.85, 1.22) : 1; P.rate += (r - P.rate) * damp(8, dt); P.t += dt * P.rate; if (P.t > P.c.len - 0.12) go = true; }
      if (this.look <= 0 || go || key !== this.tagKey) {
        // Where the player is heading, in its own frame: the speed it has, plus a share of what it is gaining.
        const Z = this.S, lx = (p.vx * cy - p.vz * sy) / Z, lz = (p.vx * sy + p.vz * cy) / Z, ax = (this.acc[0] * cy - this.acc[1] * sy) / Z, az = (this.acc[0] * sy + this.acc[1] * cy) / Z; q.v[0] = lx; q.v[1] = lz;
        M.AHEAD.forEach((t, i) => { const u = (1 - exp(-9 * t)) / 9, w = t - u; q.path[i * 2] = lx * t + ax * w / 9; q.path[i * 2 + 1] = lz * t + az * w / 9; q.turn[i] = clamp(this.yawV * 0.12, -0.9, 0.9); });
        const old = this.trail.find(e => this.time - e[0] <= M.BACK) || [0, p.x, p.z], bx = old[1] - p.x, bz = old[2] - p.z, far = hypot(bx, bz) > 2.5 ? 0 : 1; q.back[0] = (bx * cy - bz * sy) * far; q.back[1] = (bx * sy + bz * cy) * far;
        const close = this.near; q.low = guard ? 0.92 - 0.05 * close : trick ? 0.88 : has && live ? 0.99 - 0.06 * close : 1.05; if (this.fresh) M.sample(live ? M.clips.ready : M.clips.wait1, 1, 0, this.pre);
        const m = M.match(q, tags, hand, go ? null : P, c => (guard || has && live) && sp < 0.6 && c !== M.clips.ready ? 1.5 : guard && !(c.bits & 32) ? 0.7 : 0), hold = m && P && !go && (m.own < m.cost * HOLD[0] + HOLD[1] || this.time - (this.since || 0) < (has ? 0.16 : 0.3) || (m.c === P.c && m.mir === P.mir && abs(m.t - P.t) < 0.25));
        if (m && !hold) { this.play = { c: m.c, t: m.t, mir: m.mir, rate: P && !P.key ? P.rate : 1, id0: this.since = this.time, id: (this.ids = (this.ids || 0) + 1) }; } this.look = 0.1; this.tagKey = key;
      }
      return this.play;
    }
    // Blend out the jump between two sources instead of cutting: keep the difference and let it die away.
    ease(part, mode, half, src, vel) {
      const [a, b] = PARTS[part], x = this.off, v = this.offV, dt = this.dt;
      if (this.modes[part] !== mode) { this.modes[part] = mode; this.half[part] = half; for (let i = a; i < b; i++) { x[i] = this.fresh ? 0 : this.pre[i] - src[i]; const m = DIRS[i] ? 1.5 : 6; v[i] = this.fresh ? 0 : clamp(this.preV[i] - (vel ? vel[i] : 0), -m, m); } }
      const y = 2 * 0.6931 / this.half[part], e = exp(-y * dt); for (let i = a; i < b; i++) { const j = v[i] + x[i] * y; x[i] = e * (x[i] + j * dt); v[i] = e * (v[i] - j * y * dt); src[i] += x[i]; }
    }

    // The team screen: standing easy, breathing, a look around now and then.
    pose(dt) {
      const p = this.p, t = this.tgt, q = this.time += dt, A = STANCES[p.id], s = A.side, x = A.lean * s + 0.008 * sin(q * 0.7), air = 0.005 * sin(q * 1.7), big = 0.205 * ((this.body.rig.S || 1) - 1), look = 0.4 * sin(q * 0.41 + p.i * 2.1) ** 7 - atan2(p.x, 9) - A.turn - p.face; this.uses = { L: '', R: '' };
      set(t, 'pel', x, 1.055, 0); set(t, 'hip', 1, 0.07 * s, 0); set(t, 'neck', -0.55 * x, 0.56, 0.015 + air); set(t, 'sho', 1, -0.05 * s, 0); set(t, 'hd', sin(look), 0.02 + air, cos(look)); set(t, 'hu', -0.05 * s, 1, 0);
      for (const c of ['L', 'R']) { const [to, ...rest] = A[c], k = c === 'L' ? 1 : -1, free = k !== s; this.arm(c, [to[0] + (to[0] > 0.2 ? big : 0), to[1] + air, to[2]], ...rest); set(t, `l${c}t`, k * (0.11 + (A.wide || 0) + (free ? 0.05 : 0)), 0.105, free ? 0.13 : -0.01); set(t, `l${c}p`, k * (free ? 0.35 : 0.15), 0, 1); set(t, `l${c}d`, k * (free ? 0.45 : 0.22), 0, 1); }
      this.body.draw(t, this.world.makeRotationY(p.face + A.turn).scale(this.sv).setPosition(p.x, 0, p.z));
    }

    update(g, dt) {
      if (g.posing) return this.pose(dt); const p = this.p, y = p.y, less = y > 0 ? MV.less(this, p) : 0; if (less) p.y = max(0, y - less); this.hop = less ? smooth(0, 0.14, p.y) : +(p.y > 0); this.animate(g, dt); if (less) p.y = y;
    }
    animate(g, dt) {
      const p = this.p, b = g.ball, foe = g.other(p), has = g.has(p), t = this.tgt, c = p.hand > 0 ? 'L' : 'R', off = p.hand > 0 ? 'R' : 'L', a = p.act || {}, sp = hypot(p.vx, p.vz), live = g.phase === 'live', guard = this.guarding(g, p, has), due = live && b.mode === 'pass' && b.to === p.i; this.dt = dt; this.time += dt;
      this.landed = this.landed === undefined ? 9 : this.landed; const show = this.showing(g, p, dt); this.facing(g, p, has, sp, dt); MV.low(this, p, sp / this.S, has && live && p.state === 'move', dt); this.carry(g, p, b, has, dt); const yaw = this.yaw + (this.whirl ? 0 : p.spin), W = this.world.makeRotationY(yaw).scale(this.sv).setPosition(p.x, p.y, p.z), cy = cos(yaw), sy = sin(yaw); this.head = yaw; this.inv.copy(W).invert();
      const lx = (p.vx * cy - p.vz * sy) / this.S, lz = (p.vx * sy + p.vz * cy) / this.S, k0 = damp(14, dt); if (dt) for (const i of [0, 1]) { const v = i ? p.vz : p.vx; this.acc[i] += (clamp((v - this.vel[i]) / dt, -30, 30) - this.acc[i]) * k0; this.vel[i] = v; }
      if (this.fresh) { this.trail.length = 0; this.acc[0] = this.acc[1] = 0; this.vel = [p.vx, p.vz]; } this.trail.unshift([this.time, p.x, p.z]); if (this.trail.length > 40) this.trail.length = 40;
      const ball = this.ball.set(b.x, b.y, b.z).applyMatrix4(this.inv), foeL = this.v1.set(foe.x, foe.y + 1.5, foe.z).applyMatrix4(this.inv); this.near = 1 - smooth(1.6, 3.2, hypot(foe.x - p.x, foe.z - p.z)); this.run = smooth(2.2, 4.5, sp); if (p.state !== 'block') this.reachSide = ball.x > 0 ? 1 : -1;

      // 1. The body, from a recording.
      const made = p.state === 'dunk' || p.state === 'hang', S = this.take(p, g, has); let half = 0.09;
      if (S) { S.key = S.key || p.state + (a.kind || ''); half = S.half || 0.09; this.play = S; this.tagKey = ''; S.id = S.key; S.rate = 1; } else this.follow(p, g, has, dt, yaw);
      const P = this.play, src = this.src, I = this.info, V = this.tmp2 || (this.tmp2 = [0, 0, 0]); M.sample(P.c, P.t, P.mir, src, I); M.sample(P.c, P.t + 1 / 30, P.mir, this.next); const dv = this.dv || (this.dv = new Float32Array(N)); for (let i = 0; i < N; i++) dv[i] = (this.next[i] - src[i]) * 30;
      M.motion(P.c, P.t, P.mir, V); this.warp(src, lx, lz, V[0] * P.rate, V[1] * P.rate, sp / this.S, !S, dt);
      const w = (this.body.rig && this.body.rig.W || 1) - 1, ws = (this.body.rig && (this.body.rig.S || this.body.rig.W) || 1) - 1; if (w || ws) { for (const [q, s] of [['L', 1], ['R', -1]]) for (let i = 0; i < 3; i++) { src[O[`a${q}t`] + i] += s * 0.205 * ws * src[O.sho + i]; src[O[`l${q}t`] + i] += s * 0.1 * w * src[O.hip + i]; } }
      t.set(src); if (!made && p.state !== 'fall' && p.state !== 'stumble') this.upright(t, has && live && p.state === 'move' ? 0.07 * this.near * (1 - this.run) + 0.52 * smooth(2.6, 6.2, sp / this.S) : 0); this.uses = { L: '', R: '' }; for (const q of ['L', 'R']) this.fingers(q, guard ? 0.2 : lerp(0.42, 0.75, this.run), guard ? 0.75 : 0.25);
      if (p.state === 'layup' && a.euro) this.sidestep(p, a, t);
      if (p.state === 'dunk') { this.dunk(p, a, ball, c, off); } else if (p.state === 'hang') { this.hang(p, a, c, off); }
      const set_ = S && S.key === 'set', off_ = live && !has && !guard && !due && (p.state === 'move'); this.idle = this.fresh ? (off_ ? 1 - smooth(0.2, 1.4, sp) : 0) : (this.idle || 0) + ((off_ ? 1 - smooth(0.2, 1.4, sp) : 0) - (this.idle || 0)) * damp(6, dt); const pose = set_ && !has && g.trio && p.stats.strength > 1.1 && hypot(p.x - b.x, p.z - b.z) > 3.4;
      const duck = set_ ? pose ? 0 : has ? 0.07 : 0.05 : S && S.key === 'stand' ? 0.035 : S || !live ? 0 : 0.05 * this.idle + (guard ? 0.05 + 0.05 * this.near : has ? 0.02 + 0.06 * this.near : 0) * (1 - 0.8 * this.run) + (p.state === 'trick' ? 0.05 : 0); this.duck = this.fresh ? duck : (this.duck || 0) + (duck - (this.duck || 0)) * damp(9, dt); t[O.pel + 1] -= this.duck; t[O.neck + 2] += this.duck * 0.7; { const n = made || !live || MV.own(p) ? 0 : 1 - smooth(0.8, 1.35, hypot(foe.x - p.x, foe.z - p.z)), f = wrap(atan2(foe.x - p.x, foe.z - p.z) - yaw); this.press = this.fresh ? n : (this.press || 0) + (n - (this.press || 0)) * damp(8, dt); const m = this.press * (guard ? 1 : 0.6); t[O.pel] -= 0.1 * m * sin(f); t[O.pel + 2] -= 0.1 * m * cos(f); t[O.neck] -= 0.12 * m * sin(f); t[O.neck + 2] -= 0.12 * m * cos(f); }
      if (pose) { const b = sin(this.time * 3.6) * 0.012; t[O.pel + 1] = min(t[O.pel + 1], 0.86) + b; t[O.pel + 2] -= 0.1; set(t, 'neck', 0, 0.42 + b, 0.38); set(t, 'sho', 1, 0, 0); } if (this.modes.body === 'set' && P.id !== 'set') half = 0.16;
      if (this.from === 'jumper' && (p.state === 'shoot' || p.state === 'follow')) { if (p.state === 'shoot') this.fade = a.fade ? smooth(0.02, 0.24, p.t) : 0; else this.fade *= exp(-(p.y > 0 ? 1 : 9) * dt); this.spring(p, t, c); MV.rise(this, p, t, c); if (this.fade > 0.01) this.leanBack(p, t, c, this.fade); }
      else if (this.from === 'layup' && (p.state === 'layup' || p.state === 'follow' && p.y > 0)) MV.drive(this, p, t, c);
      this.dangle(p, t, dt); this.steady(p, t, guard, has, live && (!S || S.key === 'stand') && !show && p.state === 'move', sp, dt);
      if (MV.own(p)) MV.trick(this, p, t, yaw); else if (has && live && p.state === 'move') MV.stance(this, p, t, ball, sp);
      const cam = show && g.lens ? wrap(atan2(g.lens.x - p.x, g.lens.z - p.z) - yaw) : 0; if (show) SH.party.body(this, show.A, cam);
      this.ease('body', P.id, half, t, made || show ? null : dv); this.ease('legs', P.id, half, t, made || show ? null : dv);
      if (made || p.state === 'follow' && this.from === 'dunk') { const u = smooth(0.02, 0.22, p.y); if (u > 0) for (const q of ['L', 'R']) this.toes(q, 112, u, a.sig === 'split' ? 25 : 40); } // while one pose turns into the next as well

      // 2. Feet that are down stay where they are.
      const flat = !made && p.y <= 0.001; for (let i = 0; i < N; i++) this.preV[i] = dt ? (i < O.aLt || i >= O.lLt ? (t[i] - this.pre[i]) / dt : this.preV[i]) : 0; for (let i = 0; i < N; i++) if (i < O.aLt || i >= O.lLt) this.pre[i] = t[i];
      if (p.y <= 0 && this.wasY > 0.02 && this.high > 0.5 && this.wasMade) this.sinkV -= min(1.5, 0.45 + this.fallV * 0.3); else if (p.y <= 0 && this.wasY > 0.02 && this.from === 'jumper' && (p.state === 'follow' || p.state === 'move')) this.sinkV -= 3.1; if (p.y > 0) { this.fallV = dt ? max(0, (this.wasY - p.y) / dt) : this.fallV || 0; this.high = max(this.high || 0, p.y); this.wasMade = this.wasMade || made; } else { this.high = 0; this.wasMade = false; } this.wasY = p.y;
      { const n = max(1, Math.ceil(dt / 0.012)), d = dt / n; for (let i = 0; i < n; i++) { this.sinkV += (-this.sink * 170 - this.sinkV * 17) * d; this.sink += this.sinkV * d; } } if (this.fresh) this.sink = this.sinkV = this.drop = 0;
      const hip0 = t[O.pel + 1]; if (flat) t[O.pel + 1] += clamp(this.sink, -0.24, 0.05); if (p.state === 'steal') this.steal(p, ball); this.plain = flat && p.state === 'move' && !show; /* not a celebration: those cross their feet on purpose */ this.feet(p, t, yaw, flat, dt);

      // 3. Eyes and hands.
      const star = show && show.key === 'mate' && g.p[g.scorer], look = star ? this.v2.set(...this.toLocal(star.x, star.y + 1.6, star.z)) : has ? this.v2.set(...this.toLocal(0, 2.6, 0)) : ball, gaze = p.state === 'fall' || show && !star ? 0 : a.kind === 'spin' ? 0.25 : p.state === 'stumble' ? 0.3 : 0.8;
      if (p.state === 'pass' && a.fancy && p.t < (a.gone || 1) + 0.14) this.gaze(this.v2.set(-a.side * 3, 1.75, 1.3), 1, dt); // a no-look: eyes on somebody else
      else this.gaze(has && live && sp < 2 && p.state === 'move' ? foeL : look, gaze, dt);
      if (g.phase === 'check') this.check(g, p, has, ball, pose);
      else if (p.state === 'move') { if (has) { this.dribble(c, ball, sp); if (live) MV.bar(this, p, off); } else if (due) this.await(ball); else if (guard) this.ward(ball); else if (live && this.idle > 0.02 && !(b.mode !== 'held' && hypot(ball.x, ball.z) < 1.5)) this.ready(this.idle, 0); else if (live && b.mode !== 'held') { const d = hypot(ball.x, ball.z); if (d < 1.5 && ball.y < 2.4) this.reach(ball, smooth(1.5, 0.5, d)); } }
      else if (p.state === 'trick') this.trick(p, a, ball, c, off);
      else if (p.state === 'pass') this.pass(p, a, ball, has);
      else if (p.state === 'shoot' || p.state === 'layup') this.gather(p, ball, c, off);
      else if (p.state === 'follow' && this.from === 'jumper') { if (p.t < 0.03) this.sent = !!b.shot; if (this.sent) MV.finish(this, p, c, off); } else if (p.state === 'follow' && this.from === 'layup') { this.letGo(p, c); this.settle(smooth(0.34, 0.08, this.toLand(p)) * smooth(0.1, 0.3, p.t)); } else if (p.state === 'block') this.settle(p.vy < 0 || p.y <= 0 ? smooth(0.34, 0.08, this.toLand(p)) : 0);
      else if (p.state === 'steal') this.swipe(p, ball);
      else if (p.state === 'frozen') this.frozen(p, a); if ((p.state === 'hang' && p.t >= a.hold || p.state === 'follow' && this.from === 'dunk' || p.state === 'move' && !show && !has && S && S.key === 'land') && !guard) this.settle(p.state === 'hang' ? smooth(a.hold, a.hold + 0.22, p.t) : 1);
      if (p.state === 'fall') for (const q of ['L', 'R']) this.fingers(q, 0.25, 0.6);
      if (show) SH.party.arms(this, show.A, cam);
      if ((p.state === 'move' || p.state === 'oop') && live) this.tuck(t, w + 1);
      const act = made ? p.state + (a.level === 1 ? a.sig : '') + (p.state === 'hang' && p.t >= a.hold ? 2 : '') : show ? show.key : p.state === 'move' || p.state === 'oop' ? '' : p.state, top = (made ? 15 : 12) * dt;
      for (const q of ['L', 'R']) {
        const use = this.uses[q]; this.ease(q, use === 'ball' ? 'ball' + act : use === 'free' || use === 'rim' ? use + act : 'c' + use + act + P.id, use === 'ball' ? 0.05 : use ? 0.07 : half + 0.015, t, use ? null : dv);
        const o = O[`a${q}t`], pr = this.pre, x = t[o] - pr[o], y = t[o + 1] - pr[o + 1], z = t[o + 2] - pr[o + 2], n = hypot(x, y, z); if (n > top && !this.fresh && dt) for (let i = 0; i < 3; i++) { const e = (t[o + i] - pr[o + i]) * (1 - top / n); t[o + i] -= e; }
      }
      for (let i = O.aLt; i < O.lLt; i++) { this.preV[i] = dt ? (t[i] - this.pre[i]) / dt : 0; this.pre[i] = t[i]; }

      // 4. Draw.
      const cur = this.cur, kf = this.fresh ? 1 : damp(18, dt); for (let i = 0; i < N; i++) cur[i] = t[i]; for (let i = N; i < R.SIZE; i++) cur[i] += (t[i] - cur[i]) * kf; this.clear(cur, w); this.wrists(cur, dt);
      this.body.draw(cur, W); t[O.pel + 1] = hip0; this.coin = show && show.A.coin >= 0 ? this.flip(show.A.coin, W) : null;
      // In a shot the ball sits in the shooting hand.
      this.gripped = has && g.phase !== 'check' && ['shoot', 'layup', 'dunk'].includes(p.state);
      if (this.gripped) { const f = this.body.frames[R.B['hand' + c]], n = this.v1.setFromMatrixColumn(f, 2), d = this.v2.setFromMatrixColumn(f, 1); this.held.setFromMatrixPosition(f).addScaledVector(d, PALM).addScaledVector(n, BALL).applyMatrix4(W); if (p.state === 'dunk' && a.level === 1 && a.sig === 'legs') { const u = smooth(0.42, 0.5, p.t / a.time), o = this.body.frames[R.B['hand' + off]], q = this.v3 || (this.v3 = new T.Vector3()), from = smooth(a.from, a.from + 0.12, p.t / a.time); if (u < 1) { q.setFromMatrixPosition(o).addScaledVector(d.setFromMatrixColumn(o, 1), PALM).addScaledVector(n.setFromMatrixColumn(o, 2), BALL).applyMatrix4(W); this.held.lerp(q, (1 - u) * from); } } this.v1.set(b.x, b.y, b.z);
        if (p.state === 'dunk' && a.level === 1 && a.toss && a.toss.b0) { const G = a.toss, k = p.t / a.time; this.held.lerp(this.v1.set(b.x, b.y, b.z), smooth(G.at, G.at + 0.05, k) * (1 - smooth(G.got - 0.05, G.got + 0.03, k))); } // off the glass it flies on its own
        this.v1.set(b.x, b.y, b.z);
        if (this.holdKey !== p.act) { this.holdKey = p.act; this.holdT = clamp(0.06 + 0.16 * this.held.distanceTo(this.v1), 0.07, 0.17); } // a ball caught low takes longer to come up
        this.held.lerp(this.v1, 1 - smooth(0, this.holdT, p.t)); } else this.holdKey = null;
      this.fresh = false;
    }

    // In the air for a shot or a block the legs hang nearly straight under the hips. A stumble keeps its feet low.
    dangle(p, t, dt) {
      const E = O.pel, block = p.state === 'block' || p.state === 'follow' && !!this.blocked, shot = p.state === 'shoot' || p.state === 'follow' && this.from !== 'dunk'; this.blocked = block && p.y > 0;
      if (p.state === 'stumble') { for (const q of ['L', 'R']) { const o = O[`l${q}t`]; if (t[o + 1] > 0.24) t[o + 1] = 0.24 + (t[o + 1] - 0.24) * 0.25; const x = t[o] - t[E], z = t[o + 2] - t[E + 2], n = hypot(x, z); if (n > 0.38) { const m = (0.38 + (n - 0.38) * 0.35) / n; t[o] = t[E] + x * m; t[o + 2] = t[E + 2] + z * m; } } return; }
      const k = (block || shot) && p.y > 0 ? smooth(0.05, 0.32, p.y) * (block ? 0.85 : 0.72) : 0; if (k <= 0) return; const down = p.vy < 0 ? smooth(0.3, 0.06, this.toLand(p)) : 0;
      for (const [q, s] of [['L', 1], ['R', -1]]) {
        const o = O[`l${q}t`], d = O[`l${q}d`], e = O[`l${q}p`], a = s * (p.i & 1 ? 1 : -1), to = [t[E] + s * 0.125, t[E + 1] - lerp(0.875, 0.84, down) + 0.03 * a, t[E + 2] + lerp(-0.05, 0.05, down) + 0.06 * a], dir = [s * 0.2, lerp(-0.75, -0.2, down), 1]; const l = hypot(t[d], t[d + 1], t[d + 2]) || 1;
        for (let j = 0; j < 3; j++) { t[o + j] = lerp(t[o + j], to[j], k); t[d + j] = lerp(t[d + j] / l, dir[j], k); } t[e] = lerp(t[e], s * 0.2, k); t[e + 1] = lerp(t[e + 1], 0, k); t[e + 2] = lerp(t[e + 2], 1, k);
      }
      if (block) { t[O.neck + 2] = lerp(t[O.neck + 2], 0.07, k * 0.8); t[E + 2] = lerp(t[E + 2], 0, k * 0.8); }
    }
    // Legs that make sense: nobody stops on one leg, stands with the feet together, or lifts a foot higher than the speed asks for.
    steady(p, t, guard, has, on, sp, dt) {
      const v = hypot(p.vx, p.vz), gain = v > 0.2 ? (this.acc[0] * p.vx + this.acc[1] * p.vz) / v : 0, soon = max(0, sp + clamp(gain, -30, 30) * (gain < 0 ? 0.1 : 0.07)) / this.S; // the speed they will have in a moment
      const to = on ? 1 - smooth(0.5, 2.2, soon) : 0; this.still = this.fresh ? to : (this.still || 0) + (to - (this.still || 0)) * damp(to > (this.still || 0) ? 13 : 16, dt); const k = on ? smooth(0, 1, this.still) : 0, E = O.pel; if (!on) return;
      const go = smooth(0.8, 4.8, soon), cap = lerp(0.17, 0.62, go), H = O.hip, h = hypot(t[H], t[H + 2]) || 1, hx = t[H] / h, hz = t[H + 2] / h, gap = guard ? 0.1 : lerp(0.1, 0.045, go), w = this.body.rig && this.body.rig.W || 1;
      for (const [q, s] of [['L', 1], ['R', -1]]) {
        const o = O[`l${q}t`], d = O[`l${q}d`], e = O[`l${q}p`]; if (t[o + 1] > cap) { t[o + 1] = cap + (t[o + 1] - cap) * 0.2; }
        const side = s * ((t[o] - t[E]) * hx + (t[o + 2] - t[E + 2]) * hz), push = gap * w - side; if (push > 0) { t[o] += s * push * hx; t[o + 2] += s * push * hz; }
        if (!has && k > 0) { const A = guard ? [0.29, 0.1, 0.5] : [0.165, 0.06, 0.28], z = (p.i & 1 ? 1 : -1) * s * A[1]; t[o] = lerp(t[o], s * A[0] * w, k); t[o + 1] = lerp(t[o + 1], 0.105, k); t[o + 2] = lerp(t[o + 2], z, k); const l = hypot(t[d], t[d + 1], t[d + 2]) || 1; t[d] = lerp(t[d] / l, s * A[2], k); t[d + 1] = lerp(t[d + 1] / l, 0, k); t[d + 2] = lerp(t[d + 2] / l, 1, k); }
        const a = hypot(t[d], t[d + 2]) || 1, b = hypot(t[e], t[e + 1], t[e + 2]) || 1, r = 0.65; t[e] = lerp(t[e] / b, t[d] / a + s * 0.24 * hx, r); t[e + 1] = lerp(t[e + 1] / b, 0, r); t[e + 2] = lerp(t[e + 2] / b, t[d + 2] / a + s * 0.24 * hz, r); // knees go the way the toes do
      }
      if (!has && k > 0) { const u = k * 0.9, sway = 0.012 * sin(this.time * 1.3 + p.i * 2); t[E] = lerp(t[E], sway, u); t[E + 1] = lerp(t[E + 1], guard ? 0.9 : 1.045 - 0.13 * smooth(0.1, 0.42, max(this.ft[0].off || 0, this.ft[1].off || 0)), u); t[E + 2] = lerp(t[E + 2], guard ? -0.06 : -0.01, u); t[O.neck] = lerp(t[O.neck], 0, u); t[O.neck + 1] = lerp(t[O.neck + 1], guard ? 0.52 : 0.56, u); t[O.neck + 2] = lerp(t[O.neck + 2], guard ? 0.2 : 0.07, u); t[H] = lerp(t[H], 1, u); t[H + 1] = lerp(t[H + 1], 0, u); t[H + 2] = lerp(t[H + 2], 0, u); }
      if (k > 0.5) this.info.L = this.info.R = 1;
    }
    // The rules run faster or slower than the recording, or a little to one side of it: stretch and turn the steps to fit.
    warp(s, gx, gz, cx, cz, sp, on, dt) {
      const cs = hypot(cx, cz), k = on ? clamp((sp + 0.35) / (cs + 0.35), 0.3, 1.75) : 1, v = on && sp > 0.8 && cs > 0.8 ? clamp(wrap(atan2(gx, gz) - atan2(cx, cz)), -0.95, 0.95) : 0, r = this.fresh ? 1 : damp(16, dt); this.k += (k - this.k) * r; this.veer += (v - this.veer) * r;
      const ux = cs > 0.05 ? cx / cs : 0, uz = cs > 0.05 ? cz / cs : 1, px = s[O.pel], pz = s[O.pel + 2], c = cos(this.veer), n = sin(this.veer);
      for (const q of ['L', 'R']) { const o = O[`l${q}t`]; let x = s[o] - px, z = s[o + 2] - pz; const a = (x * ux + z * uz) * (this.k - 1); x += a * ux; z += a * uz; s[o] = px + x * c + z * n; s[o + 2] = pz + z * c - x * n; turnXZ(s, O[`l${q}p`], c, n); turnXZ(s, O[`l${q}d`], c, n); }
      const h = this.veer * 0.55; turnXZ(s, O.hip, cos(h), sin(h));
    }
    // Where a foot touches the ground, under the ball of the foot, from its ankle.
    sole(p, q, out) { const t = O[`l${q}t`], o = O[`l${q}d`], n = hypot(p[o], p[o + 1], p[o + 2]) || 1, x = p[o] / n, y = p[o + 1] / n, z = p[o + 2] / n, h = sqrt(max(0.0001, 1 - y * y)); out[0] = p[t] + x * TOE + x * y / h * SOLE; out[1] = p[t + 1] + y * TOE - h * SOLE; out[2] = p[t + 2] + z * TOE + z * y / h * SOLE; return out; }
    ankle(p, q, at) { const t = O[`l${q}t`], o = O[`l${q}d`], n = hypot(p[o], p[o + 1], p[o + 2]) || 1, x = p[o] / n, y = p[o + 1] / n, z = p[o + 2] / n, h = sqrt(max(0.0001, 1 - y * y)); p[t] = at[0] - x * TOE - x * y / h * SOLE; p[t + 1] = at[1] - y * TOE + h * SOLE; p[t + 2] = at[2] - z * TOE - z * y / h * SOLE; }
    feet(p, s, yaw, flat, dt) {
      const cy = cos(yaw), sy = sin(yaw), at = this.at || (this.at = [0, 0, 0]), w = this.body.rig && this.body.rig.W || 1, H = O.hip, E = O.pel; let need = 0;
      this.ft.forEach((f, i) => {
        const q = i ? 'R' : 'L', d = O[`l${q}d`], down = flat && this.info[q] && p.state !== 'fall'; this.sole(s, q, at); const Z = this.S, wx = p.x + (at[0] * cy + at[2] * sy) * Z, wz = p.z + (at[2] * cy - at[0] * sy) * Z, ty = atan2(s[d], s[d + 2]) + yaw, r = exp(-21 * dt);
        if (this.fresh) { f.on = f.wait = false; f.ox = f.oz = f.oy = f.oyaw = 0; f.v = [0, 0, 0, 0]; } else if (!f.on) OFFS.forEach((k, j) => { const a = f.v[j] + f[k] * 21; f[k] = r * (f[k] + a * dt); f.v[j] = r * (f.v[j] - a * 21 * dt); }); // swing over to where the recording has it, from rest
        if (f.wait && (!down || (f.up > 0.17 && hypot(f.ox, f.oz) < 0.06))) f.wait = false; // let go too soon: finish the step before planting again
        if (down && !f.on && !f.wait) { f.on = true; f.x = wx + (f.ox || 0); f.z = wz + (f.oz || 0); f.yaw = ty + (f.oyaw || 0); f.y0 = at[1] + (f.oy || 0); }
        // Standing on the wrong spot, or turned on the spot: take a small step.
        const calm = hypot(p.vx, p.vz) < 0.6; if (f.on && f.step === undefined && calm && down && (this.ft[1 - i].step === undefined || this.ft[1 - i].step[0] > 0.7) && (f.age = (f.age || 0) + dt) > 0.1 && (hypot(f.x - wx, f.z - wz) > 0.11 || abs(wrap(ty - f.yaw)) > 0.4)) f.step = [0, f.x, f.z, f.yaw];
        if (!f.on) { f.step = undefined; f.age = 0; } else if (f.step !== undefined) { const u = f.step; u[0] = min(1, u[0] + dt / 0.22); if (!u[4]) { const e = smooth(0.08, 0.8, u[0]); f.x = lerp(u[1], wx, e); f.z = lerp(u[2], wz, e); f.yaw = u[3] + wrap(ty - u[3]) * e; u[4] = e >= 1; } f.lift = sin(PI * u[0] ** 0.8) * 0.075; if (u[0] >= 1) { f.step = undefined; f.age = 0; f.lift = 0; } } else f.lift = 0;
        const err = f.off = f.on ? hypot(f.x - wx, f.z - wz) : 0; const over = f.on && p.state === 'move' && this.ft[1 - i].on && (i ? -1 : 1) * (((f.x - p.x) * cy - (f.z - p.z) * sy) * s[H] + ((f.x - p.x) * sy + (f.z - p.z) * cy) * s[H + 2] - s[E] * s[H] - s[E + 2] * s[H + 2]) < -0.02; const mine = (i ? -1 : 1) * (((f.x - p.x) * cy - (f.z - p.z) * sy) * s[H] / this.S + ((f.x - p.x) * sy + (f.z - p.z) * cy) * s[H + 2] / this.S - s[E] * s[H] - s[E + 2] * s[H + 2]), lost = f.on && this.plain && mine < -0.06 && err > 0.14; // left behind on the other foot's side: the body has turned away from it
        if (f.on && (!down || err > 0.42 || over && err > 0.1 || lost)) { f.on = false; f.wait = down; f.v = [0, 0, 0, 0]; f.ox = clamp(f.x - wx, -0.5, 0.5); f.oz = clamp(f.z - wz, -0.5, 0.5); f.oy = f.y0 - at[1]; f.oyaw = wrap(f.yaw - ty); f.up = 0; f.hop = min(0.085, 0.02 + 0.22 * hypot(f.ox, f.oz)); }
        if (!f.on) f.up = (f.up || 0) + dt; const hop = f.on || !f.hop ? 0 : f.hop * sin(PI * min(1, f.up / 0.2)); // a foot let go picks up instead of scraping
        let x, y, z, turn; if (f.on) { f.y0 += (0.012 - f.y0) * damp(22, dt); const e = wrap(ty - f.yaw); if (abs(e) > 0.45) f.yaw += (e - Math.sign(e) * 0.45) * damp(20, dt); x = f.x; z = f.z; y = f.y0 + (f.lift || 0); turn = wrap(f.yaw - ty); } else { x = wx + f.ox; z = wz + f.oz; y = at[1] + f.oy + hop; turn = f.oyaw; }
        const dx = (x - p.x) / Z, dz = (z - p.z) / Z; at[0] = dx * cy - dz * sy; at[2] = dx * sy + dz * cy;
        if (!f.on && this.plain) { const k = i ? -1 : 1, in_ = 0.05 * w - k * ((at[0] - s[E]) * s[H] + (at[2] - s[E + 2]) * s[H + 2]); if (in_ > 0) { const e = in_ * smooth(0, 0.09, f.up); at[0] += k * e * s[H]; at[2] += k * e * s[H + 2]; } } // a foot on its way goes round the other one, not through it
        at[1] = flat || p.state === 'fall' ? max(f.on || p.state === 'fall' ? 0.008 : 0.012 + 0.036 * min(1, f.up / 0.045), y) : y; turnXZ(s, d, cos(turn), sin(turn));
        this.ankle(s, q, at); if (s[O[`l${q}t`] + 1] < 0.1 && p.y < 0.01) { s[O[`l${q}t`] + 1] = 0.1; } // heels do not sink in
        // Too far for the leg: come up on the toes first, then let the hips sink a little.
        const sd = i ? -1 : 1, jx = s[E] + sd * 0.1 * w * s[H], jy = s[E + 1] - 0.045 + sd * 0.1 * w * s[H + 1], jz = s[E + 2] + sd * 0.1 * w * s[H + 2], o = O[`l${q}t`], far = () => hypot(s[o] - jx, s[o + 1] - jy, s[o + 2] - jz) - 0.932;
        if (f.on) { let m = far(); if (m > 0) { const n = hypot(s[d], s[d + 1], s[d + 2]) || 1, pitch = Math.asin(clamp(s[d + 1] / n, -1, 1)), h = hypot(s[d], s[d + 2]) || 1, bx = s[d] / h, bz = s[d + 2] / h; let a = pitch; for (let k = 0; k < 6 && m > 0 && a > -1.05; k++) { a -= 0.16; s[d] = bx * cos(a); s[d + 1] = sin(a); s[d + 2] = bz * cos(a); this.ankle(s, q, at); m = far(); } } if (m > 0) { const fx = hypot(s[o] - jx, s[o + 2] - jz), low = jy - s[o + 1] - sqrt(max(0.02, 0.868 - fx * fx)); need = max(need, low); if (fx > 0.84 || low - this.drop > 0.03) { f.on = false; f.wait = true; f.v = [0, 0, 0, 0]; f.ox = f.x - wx; f.oz = f.z - wz; f.oy = 0; f.oyaw = wrap(f.yaw - ty); f.up = 0; f.hop = min(0.085, 0.02 + 0.22 * hypot(f.ox, f.oz)); } } }
      });
      if (p.state !== 'fall') { const h = hypot(s[H], s[H + 2]) || 1, x = -s[H + 2] / h, z = s[H] / h; for (const q of ['L', 'R']) { const k = O[`l${q}p`], e = 0.2 - s[k] * x - s[k + 2] * z; if (e > 0) { s[k] += x * e; s[k + 2] += z * e; } } } // knees never bend backwards
      if (this.plain) for (const [q, d] of [['L', 1], ['R', -1]]) this.knee(s, q, d, w);
      this.drop += (clamp(need, 0, 0.22) - this.drop) * damp(need > this.drop ? 48 : 9, dt); s[E + 1] -= this.drop;
    }
    // A knee stays over its own foot or outside it. Which way it bends, seen from the front: turn that outwards until it does.
    knee(s, q, d, w) {
      const E = O.pel, H = O.hip, o = O[`l${q}t`], k = O[`l${q}p`], ax = [0, 1, 2].map(i => s[o + i] - s[E + i] - d * 0.1 * w * s[H + i]), l = hypot(...ax) || 1, dot = (ax[0] * s[k] + ax[1] * s[k + 1] + ax[2] * s[k + 2]) / l, v = [0, 1, 2].map(i => s[k + i] - ax[i] / l * dot), n = hypot(...v) || 1, side = d * (v[0] * s[H] + v[1] * s[H + 1] + v[2] * s[H + 2]) / n, more = 0.06 - side;
      if (more > 0) for (let i = 0; i < 3; i++) s[k + i] += d * more * n * 1.1 * s[H + i];
    }
    // The recorded backs lean away behind the hips, which reads as a belly stuck out. Take most of that away, and lean into a run with the ball (ahead): turn the
    // chest and arms forward about the hips, and move the hips back under them. The head keeps looking where it did.
    upright(t, ahead = 0) {
      const h = hypot(t[O.hip], t[O.hip + 2]) || 1, hx = t[O.hip] / h, hz = t[O.hip + 2] / h, fx = -hz, fz = hx, lean = atan2(t[O.neck] * fx + t[O.neck + 2] * fz, t[O.neck + 1]), over = ahead - 0.03 - lean; if (over <= 0) return;
      const a = min(0.46, over * 0.75), c = cos(a), n = sin(a); for (const k of BACK) { const o = O[k], y = t[o + 1], f = t[o] * fx + t[o + 2] * fz, g = f * c + y * n - f; t[o + 1] = y * c - f * n; t[o] += fx * g; t[o + 2] += fz * g; }
      t[O.pel] -= fx * 0.28 * n; t[O.pel + 2] -= fz * 0.28 * n;
    }
    // Recorded arms that swing wide are drawn in, so that elbows stay bent and hands stay beside the body.
    tuck(t, w) {
      const y = t[O.sho] || 1; for (const q of ['L', 'R']) { if (this.uses[q]) continue; const s = q === 'L' ? 1 : -1, o = O[`a${q}t`], e = O[`a${q}p`], sx = t[O.neck] * 0.9 + s * 0.205 * w * y, sz = t[O.neck + 2] * 0.9 + s * 0.205 * w * t[O.sho + 2], out = s * (t[o] - sx) - 0.1, back = sz - 0.2 - t[o + 2]; if (out > 0) t[o] -= s * out * 0.6; if (back > 0) t[o + 2] += back * 0.5; const l = hypot(t[e], t[e + 1], t[e + 2]) || 1, wide = s * t[e] / l - 0.45; if (wide > 0) { t[e] -= s * wide * 0.7 * l; t[e + 1] -= wide * 0.3 * l; } }
    }
    // Hands do not pass through the hips or the belly.
    clear(s, w) { const a = 0.2 + 0.16 * w + 0.035, b = 0.17 + 0.12 * w; for (const q of ['L', 'R']) { const o = O[`a${q}t`], y = s[o + 1]; if (y > 0.5 || y < -0.35) continue; const n = s[O.neck] * y / 0.56, m = s[O.neck + 2] * y / 0.56, x = s[o] - n, z = s[o + 2] - m, r = hypot(x / a, z / b); if (r < 1 && r > 0.01) { s[o] = n + x / r; s[o + 2] = m + z / r; } } }
    // Hands turn and bend only as far as a real forearm and wrist allow, and never twitch. A hand on the ball keeps its palm on it.
    wrists(s, dt) {
      const W = this.body.rig && (this.body.rig.S || this.body.rig.W) || 1, F = this.fore || (this.fore = new Float32Array(6)), dot = (a, i, b, j) => a[i] * b[j] + a[i + 1] * b[j + 1] + a[i + 2] * b[j + 2];
      ['L', 'R'].forEach((c, i) => {
        const use = this.uses[c], on = use === 'ball', L = on || use === 'rim' ? WRIST.ball : this.show ? WRIST.show : use ? WRIST.free : WRIST.rest, sg = i ? -1 : 1, o = O[`a${c}t`], on_ = O[`a${c}n`], od = O[`a${c}d`], m = (this.wr = this.wr || {})[c] || (this.wr[c] = { a: [0, 0, 0] }), h = m.h || (m.h = [0, 0, 0]), n = m.n || (m.n = [0, 0, 0]), P = m.p || (m.p = [0, 0, 0]);
        m.on = this.fresh ? +on : clamp((m.on || 0) + (on ? dt : -dt) / 0.1, 0, 1); // a hand settles onto the ball, it does not jump there
        for (let pass = 0; pass < (on ? 3 : 1); pass++) {
          R.forearm(s, i, W, F); // F: forearm direction, then the palm of an unturned hand
          if (!pass) { // read the hand as three angles, hold them to what a wrist can do, and follow them smoothly
            const dl = hypot(s[od], s[od + 1], s[od + 2]), k = max(0, 1 - dl); for (let j = 0; j < 3; j++) h[j] = F[j] * k + s[od + j]; const hl = hypot(...h) || 1; for (let j = 0; j < 3; j++) h[j] /= hl; const u = dot(s, on_, h, 0); for (let j = 0; j < 3; j++) n[j] = s[on_ + j] - h[j] * u; const nl = hypot(...n) || 1; for (let j = 0; j < 3; j++) { n[j] /= nl; P[j] = s[o + j] + h[j] * PALM + n[j] * BALL; }
            const q = dot(n, 0, F, 0), z = [n[0] - F[0] * q, n[1] - F[1] * q, n[2] - F[2] * q], zl = hypot(...z) || 1; for (let j = 0; j < 3; j++) z[j] /= zl; const cx = F[4] * z[2] - F[5] * z[1], cy = F[5] * z[0] - F[3] * z[2], cz = F[3] * z[1] - F[4] * z[0], x = [sg * (z[1] * F[2] - z[2] * F[1]), sg * (z[2] * F[0] - z[0] * F[2]), sg * (z[0] * F[1] - z[1] * F[0])];
            const want = [sg * atan2(cx * F[0] + cy * F[1] + cz * F[2], dot(z, 0, F, 3)), atan2(dot(h, 0, z, 0), dot(h, 0, F, 0)), Math.asin(clamp(dot(h, 0, x, 0), -1, 1))], mid = [L.turn, L.flex, L.side], r = this.fresh || !dt ? 1 : damp(L.rate, dt);
            if (want[0] < -2.4) want[0] += TAU; for (let j = 0; j < 3; j++) { const [lo, hi] = mid[j], e = (lo + hi) / 2, to = clamp(e + (want[j] - e) * L.ease, lo, hi); m.a[j] += (to - m.a[j]) * r; }
          }
          const [turn, flex, side] = m.a, ct = cos(turn), st = sg * sin(turn), z = [0, 1, 2].map(j => F[3 + j] * ct + (F[(j + 1) % 3] * F[3 + (j + 2) % 3] - F[(j + 2) % 3] * F[3 + (j + 1) % 3]) * st), cf = cos(flex), sf = sin(flex), cs = cos(side), ss = sg * sin(side);
          for (let j = 0; j < 3; j++) { const x = z[(j + 1) % 3] * F[(j + 2) % 3] - z[(j + 2) % 3] * F[(j + 1) % 3]; h[j] = (F[j] * cf + z[j] * sf) * cs + x * ss; n[j] = z[j] * cf - F[j] * sf; }
          if (m.was && !this.fresh && dt) { const a = max(Math.acos(clamp(dot(h, 0, m.was, 0), -1, 1)), Math.acos(clamp(dot(n, 0, m.was, 3), -1, 1))), top = 24 * dt; if (a > top) { const e = top / a; for (let j = 0; j < 3; j++) { h[j] = lerp(m.was[j], h[j], e); n[j] = lerp(m.was[3 + j], n[j], e); } const hl = hypot(...h) || 1; for (let j = 0; j < 3; j++) h[j] /= hl; const u = dot(n, 0, h, 0); for (let j = 0; j < 3; j++) n[j] -= h[j] * u; const nl = hypot(...n) || 1; for (let j = 0; j < 3; j++) n[j] /= nl; } }
          for (let j = 0; j < 3; j++) { s[od + j] = h[j]; s[on_ + j] = n[j]; if (on) s[o + j] = lerp(s[o + j], P[j] - h[j] * PALM - n[j] * BALL, m.on); }
        }
        m.was = m.was || [0, 0, 0, 0, 0, 0]; for (let j = 0; j < 3; j++) { m.was[j] = h[j]; m.was[3 + j] = n[j]; }
      });
    }
    toLocal(x, y, z) { const q = this.v2.set(x, y, z).applyMatrix4(this.inv); return [q.x, q.y, q.z]; }
    gaze(at, amount, dt) {
      const y = 1.62, x = clamp(at.x, -3, 3), z = at.z, d = hypot(x, z) || 1, a = clamp(atan2(x, z), -1.15, 1.15), up = clamp((at.y - y) / max(1, d), -0.45, 0.6), e = this.eye, k = this.fresh ? 1 : damp(9, dt), t = this.tgt, o = O.hd, n = hypot(t[o], t[o + 1], t[o + 2]) || 1; this.see = this.fresh ? amount : (this.see || 0) + (amount - (this.see || 0)) * k;
      e[0] += (sin(a) - e[0]) * k; e[1] += (up - e[1]) * k; e[2] += (cos(a) - e[2]) * k; for (let i = 0; i < 3; i++) t[o + i] = lerp(t[o + i] / n, e[i], this.see * 0.85);
      { const u = O.hu, l = t[o] ** 2 + t[o + 1] ** 2 + t[o + 2] ** 2 || 1, k2 = (t[u] * t[o] + t[u + 1] * t[o + 1] + t[u + 2] * t[o + 2]) / l; for (let i = 0; i < 3; i++) t[u + i] -= t[o + i] * k2; } // tip the head as well as turn it: the people in the recordings watched the floor
    }

    // ------------------------------------------------- hands, and hand-made poses
    check(g, p, has, ball, pose) {
      if (has) { this.grip('L', ball, [-0.9, 0.1, 0.35], [0, 0, 0], 0.35); this.grip('R', ball, [0.9, 0.1, 0.35], [0, 0, 0], 0.35); set(this.tgt, 'aLp', 0.6, -0.9, -0.5); set(this.tgt, 'aRp', -0.6, -0.9, -0.5); return; }
      if (pose) this.rest(); else if (g.p[g.ball.owner] && g.p[g.ball.owner].team !== p.team) this.ward(ball); else this.ready(1, p.i % 3 === 1 ? (ball.x > 0 ? 1 : -1) : 0);
    }
    // Off the ball: elbows bent and hands in front, ready for a pass. call: that hand goes up to ask for it.
    ready(k, call) {
      const t = this.tgt, i = sin(this.time * 3.1) * 0.015; for (const c of ['L', 'R']) { const s = c === 'L' ? 1 : -1, up = call === s ? 1 : 0, to = up ? [s * 0.34, 0.86 + i, 0.24] : [s * 0.24, 0.1 + i * s, 0.36], n = up ? [-0.2 * s, 0.1, 1] : [-0.8 * s, 0.1, 0.5], d = up ? [0.1 * s, 1, 0.1] : [-0.1 * s, 0.35, 0.9], e = [s * 0.8, up ? -0.2 : -0.6, up ? 0.1 : -0.5];
        for (let j = 0; j < 3; j++) { const o = O[`a${c}t`] + j, q = O[`a${c}n`] + j, r = O[`a${c}d`] + j, u = O[`a${c}p`] + j; t[o] = lerp(t[o], to[j], k); t[q] = lerp(t[q], n[j], k); t[r] = lerp(t[r], d[j], k); t[u] = lerp(t[u], e[j], k); } this.fingers(c, 0.25, 0.7); this.uses[c] = 'near'; }
    }
    // Catching a breath: bent over, hands on the knees.
    rest() {
      const t = this.tgt, e = O.pel;
      for (const c of ['L', 'R']) { const s = c === 'L' ? 1 : -1, f = O[`l${c}t`], h = [t[e] + s * 0.1, t[e + 1] - 0.045, t[e + 2]], m = [0, 1, 2].map(i => (h[i] + t[f + i]) / 2), q = [0, 1, 2].map(i => t[O[`l${c}p`] + i]), l = hypot(...q) || 1, half = hypot(h[0] - t[f], h[1] - t[f + 1], h[2] - t[f + 2]) / 2, out = sqrt(max(0.002, 0.2 - half * half)), k = m.map((v, i) => v + q[i] / l * out); // where the knee will be
        this.arm(c, [0, 0, 0], [0.8, 0.1, -0.7], [-0.1, -0.75, -0.6], [-0.15, -0.5, 0.8], 0.3); set(t, `a${c}t`, lerp(k[0], h[0], 0.12) - t[e] + s * 0.045, lerp(k[1], h[1], 0.12) - t[e + 1] + 0.135, lerp(k[2], h[2], 0.12) - t[e + 2] + 0.05); }
    }
    dribble(c, ball, sp) {
      const s = c === 'L' ? 1 : -1, low = (this.low || 0) * MV.WAYS[this.p.id].deep, y = max(ball.y, lerp(0.66 + sp * 0.012, 0.42, low)), w = smooth(lerp(0.45, 0.2, low), lerp(0.8, 0.5, low), ball.y); this.grip(c, { x: ball.x, y, z: ball.z - 0.02 }, [-0.12 * s, -1, 0.12], [-0.1 * s, -0.25 - 0.25 * (1 - w), 0.9], 0.38, 0.75); set(this.tgt, `a${c}p`, s * 0.45, 0.05, -0.9);
      // Running, the ball may be a little too far ahead for this body: remember by how much, and draw it closer.
      const t = this.tgt, o = O[`a${c}t`], W = this.body.rig && (this.body.rig.S || this.body.rig.W) || 1, d = [0, 1, 2].map(i => t[o + i] - t[O.neck + i] * 0.9 - s * 0.205 * W * t[O.sho + i]), n = hypot(...d), over = ball.y > 0.62 ? max(0, n - 0.6) : 0, h = hypot(d[0], d[2]) || 1, pull = this.pull = this.pull || [0, 0], k = damp(over > 0 ? 16 : 2, this.dt); pull[0] += (d[0] / h * over * 1.15 - (over > 0 ? 0 : pull[0])) * k; pull[1] += (d[2] / h * over * 1.15 - (over > 0 ? 0 : pull[1])) * k; const m = hypot(...pull); if (m > 0.4) { pull[0] *= 0.4 / m; pull[1] *= 0.4 / m; }
    }
    // On defence, hands out and wide when the ball is close: the near one towards it, the other in the passing lane.
    ward(ball) {
      const run = this.run, k = lerp(0.75, 1, this.near) * (1 - 0.3 * run), t = this.tgt; const i = sin(this.time * 4.1) * 0.025, y = clamp(ball.y - 0.7, -0.4, 0.5) * 0.22; this.sideT = (this.sideT || 0) + (clamp(ball.x * 4, -1, 1) - (this.sideT || 0)) * damp(6, this.dt);
      for (const c of ['L', 'R']) { const s = c === 'L' ? 1 : -1, m = 0.5 + 0.5 * s * this.sideT, to = [s * lerp(lerp(0.5, 0.44, m), 0.36, run), lerp(lerp(0.46, 0.06, m), 0.2, run) + i * s + y * m, lerp(0.34, 0.4, m)], n = [s * lerp(-0.3, -0.2, m), lerp(0, 0.35, m), 1], d = [s * lerp(0.15, 0.4, m), lerp(0.85, -0.25, m), lerp(0.25, 0.45, m)], e = [s * 0.6, lerp(-1, -0.6, m), -0.45], w = k * 0.95; for (let j = 0; j < 3; j++) { const o = O[`a${c}t`] + j, q = O[`a${c}n`] + j, r = O[`a${c}d`] + j, u = O[`a${c}p`] + j; t[o] = lerp(t[o], to[j], w); t[q] = lerp(t[q], n[j], w); t[r] = lerp(t[r], d[j], w); t[u] = lerp(t[u], e[j], w); } this.fingers(c, 0.16, 0.85); this.uses[c] = 'guard'; }
    }
    // Coming down: arms bent and a little out for balance, hands loose in front.
    settle(k) {
      if (k <= 0.01) return; const t = this.tgt; for (const c of ['L', 'R']) { const s = c === 'L' ? 1 : -1, v = [[s * 0.36, 0.14, 0.27], [-0.65 * s, -0.55, 0.3], [s * 0.1, 0.05, 1], [s * 0.75, -0.6, -0.5]]; ['t', 'n', 'd', 'p'].forEach((f, i) => { const o = O[`a${c}${f}`]; for (let j = 0; j < 3; j++) t[o + j] = lerp(t[o + j], v[i][j], k); }); this.fingers(c, 0.35, 0.4); this.uses[c] = 'near'; }
    }
    reach(ball, k) { for (const c of ['L', 'R']) { const s = c === 'L' ? 1 : -1, o = O[`a${c}t`], p = this.tgt, e = O.pel; for (let i = 0; i < 3; i++) p[o + i] = lerp(p[o + i], [ball.x + s * 0.13, ball.y, ball.z - 0.12][i] - p[e + i], k); set(p, `a${c}n`, -s, 0, 0.3); set(p, `a${c}d`, 0, 0, 0); this.fingers(c, 0.25, 0.8); this.uses[c] = 'near'; } }
    // Two hands on the ball, push it off the chest, and leave the fingers pointing after it.
    pass(p, a, ball, has) {
      const t = this.tgt, up = a.up ? smooth(C.pass.windup * 0.8, C.pass.hold, p.t) : 0;
      if (a.fancy && !a.up) { // one hand, off the hip or round the back
        const c = p.hand > 0 ? 'L' : 'R', s = p.hand, q = c === 'L' ? 'R' : 'L', d = a.side, round = d !== s;
        if (has) { const k = smooth(0, a.wind, p.t); this.grip(c, ball, round ? [d * 0.6 - s * 0.3 * (1 - k), 0.1, lerp(0.5, 0.75, k)] : [d * 0.5, -0.45, -0.2], [0, 0, 0], 0.4, 0.8); set(t, `a${c}p`, s * 0.8, -0.1, -0.8); this.arm(q, [0.34, 0.02, 0.24], [0.8, -0.3, -0.6], [-0.6, -0.4, 0.4], [0, -0.2, 0.6], 0.35); return; }
        const k = 1 - smooth(0.1, 0.24, p.t - a.gone); if (round) { this.arm(c, [-0.02, -0.02, -0.26], [0.85, -0.1, -0.75], [-0.4, 0.1, 0.8], [-0.7, 0, -0.1], 0.2); if (k < 0.5) this.uses[c] = ''; } else this.arm(c, [lerp(0.38, 0.66, k), lerp(0, 0.16, k), 0.2], [0.5, -0.6, -0.6], [0.2, -0.6, 0.5], [0.95, 0.1, 0.2], 0.18);
        this.arm(q, [0.34, 0.04, 0.22], [0.8, -0.3, -0.6], [-0.6, -0.4, 0.4], [0, -0.2, 0.6], 0.35); return;
      }
      if (has) { const k = smooth(0, C.pass.windup, p.t); for (const c of ['L', 'R']) { const s = c === 'L' ? 1 : -1; this.grip(c, ball, [-0.85 * s, 0, lerp(0.1, 0.5, k)], [0, 0, 0], 0.4, 0.8); set(t, `a${c}p`, s, lerp(-0.55, 0, up), lerp(-0.4, 0.4, up)); } return; }
      const k = 1 - smooth(0.09, 0.23, p.t - a.gone); if (a.lob) { for (const c of ['L', 'R']) this.arm(c, [0.17, lerp(0.35, 0.78, k), lerp(0.36, 0.3, k)], [0.8, -0.1, 0.5], [-0.25, -0.55, 0.8], [0.05, 0.75, 0.55], 0.16); return; }
      for (const c of ['L', 'R']) this.arm(c, [0.19, lerp(0.2, 0.44, k), lerp(0.36, 0.6, k)], [0.95, -0.4, -0.3], [-0.35, -0.75, 0.5], [0.12, 0.25, 0.95], 0.18);
    }
    // Hands up in front of the chest until the ball gets there.
    await(ball) {
      const d = hypot(ball.x, ball.z), to = clamp(atan2(ball.x, ball.z), -0.9, 0.9), c0 = cos(to), s0 = sin(to); for (const c of ['L', 'R']) { const s = c === 'L' ? 1 : -1, x = s * 0.17, z = 0.42; this.arm(c, [0, 0, 0], [0.95, -0.6, -0.3], [-0.3, 0.05, 1], [0, 0.75, 0.45], 0.2); set(this.tgt, `a${c}t`, x * c0 + z * s0, 0.36, z * c0 - x * s0); }
      if (d < 1.3) this.reach(ball, smooth(1.3, 0.45, d));
    }
    trick(p, a, ball, c, off) {
      const k = p.t / a.time, t = this.tgt;
      if (a.kind === 'dome') {
        const push = smooth(0.0, 0.18, k) * (1 - smooth(0.7, 1, k)); for (const q of ['L', 'R']) this.arm(q, [0.16, 0.42 + 0.1 * push, 0.34 + 0.24 * push], [0.9, -0.5, -0.4], [-0.35, 0.1, 1], [0, 0.6, 0.5], 0.25); if (k > 0.75) this.reach(ball, smooth(0.75, 0.95, k)); return;
      }
      if (MV.own(p)) return MV.hands(this, p, ball);
      const s = c === 'L' ? 1 : -1; this.grip(c, { x: ball.x, y: max(ball.y, 0.6), z: ball.z }, [-0.55 * s, -0.8, 0.1], [-0.2 * s, -0.5, 0.8], 0.38, 0.7); set(t, `a${c}p`, s * 0.8, 0.2, -0.8); // a spin: the same hand keeps it close
    }
    gather(p, ball, c, off) {
      if (p.act.euro && p.t < p.act.lift) { for (const q of ['L', 'R']) { const e = q === 'L' ? 1 : -1; this.grip(q, ball, [-0.85 * e, 0.15, 0.3], [0, 0, 0], 0.4, 0.8); set(this.tgt, `a${q}p`, e, -0.5, -0.5); } return; }
      if (p.state === 'shoot') MV.shoot(this, p, ball, c, off); else MV.lay(this, p, ball, c, off);
    }
    spring(p, t, c) {
      const e = O.pel, shoot = p.state === 'shoot', d = shoot ? sin(PI * min(1, p.t / 0.15) ** 0.8) : 0; t[e + 1] -= max(0, t[e + 1] - 0.74) * 0.9 * d; t[O.neck + 2] += 0.08 * d; if (p.y <= 0) return;
      const a = (shoot ? smooth(0.03, 0.2, p.t - C.shot.jumpAt) : 1) * smooth(0.04, 0.22, this.toLand(p)) * this.hop;
      for (const q of ['L', 'R']) { const back = q === c ? 0.45 : 1, o = O[`l${q}t`], f = O[`l${q}d`], n = hypot(t[f], t[f + 1], t[f + 2]) || 1, h = hypot(t[f], t[f + 2]) / n || 1, y = lerp(t[f + 1] / n, -0.5 - 0.35 * back, a), w = sqrt(1 - y * y) / h / n; t[o + 1] += 0.19 * back * a; t[o + 2] -= 0.24 * back * a; t[f] *= w; t[f + 1] = y; t[f + 2] *= w; }
    }
    // Falling away: chest back, the knee on the shooting side up in front, the other leg trailing.
    leanBack(p, t, c, k) {
      const a = -0.3 * k, C0 = cos(a), S0 = sin(a); for (const f of BACK) { const o = O[f], y = t[o + 1], z = t[o + 2]; t[o + 1] = y * C0 - z * S0; t[o + 2] = z * C0 + y * S0; } t[O.pel + 2] += 0.07 * k;
      if (p.y <= 0) return; const s = c === 'L' ? 1 : -1, u = k * smooth(0.02, 0.2, p.state === 'shoot' ? p.t - C.shot.jumpAt : 1) * smooth(0.05, 0.3, this.toLand(p)) * this.hop, o = O[`l${c}t`], q = O[`l${c}p`], w = c === 'L' ? 'R' : 'L', h = [t[O.pel] + s * 0.15, t[O.pel + 1] - 0.5, t[O.pel + 2] + 0.34]; for (let i = 0; i < 3; i++) { t[o + i] = lerp(t[o + i], h[i], u); t[q + i] = lerp(t[q + i], [s * 0.1, 0.35, 1][i], u); } t[O[`l${w}t`] + 2] += 0.16 * u;
    }
    // A eurostep: the shoulders and the ball go over the foot that lands, first one way, then the other.
    // Each foot goes to its mark and stays there while the body passes over it; the first then drives its knee up for the jump.
    sidestep(p, a, t) {
      const e = O.pel, s = a.euro, u = p.t / a.time * 3, up = a.lift / a.time * 3; if (u >= up) return this.over(p, a, t);
      if (this.stepping !== a) { this.stepping = a; this.took = ['L', 'R'].map(q => { const o = O[`l${q}t`], v = new T.Vector3(this.pre[o], this.pre[o + 1], this.pre[o + 2]).applyMatrix4(this.world); return [v.x, v.y, v.z]; }); }
      this.over(p, a, t); t[e + 1] = lerp(0.93, 0.86, sin(PI * clamp(u / 0.95, 0, 1)) + (u > 0.95 ? sin(PI * clamp((u - 0.95) / 0.7, 0, 1)) : 0)); t[O.neck + 2] = max(t[O.neck + 2], 0.13);
      const walk = (i, to, a0, a1, lift) => { const q = i ? 'R' : 'L', k = smooth(a0, a1, u), w = this.took[i], g = 0.105, y = lerp(w[1], g, k) + lift * sin(PI * clamp((u - a0) / (a1 - a0), 0, 1)); set(t, `l${q}t`, ...this.toLocal(lerp(w[0], to[0], k), y, lerp(w[2], to[1], k))); set(t, `l${q}p`, (i ? -1 : 1) * 0.12, 0.1, 1); set(t, `l${q}d`, (i ? -1 : 1) * 0.18, u < a1 ? -0.25 * (1 - k) : 0, 1); this.info[q] = u >= a1; return q; };
      const one = s > 0 ? 1 : 0, q = walk(one, a.plant[0], 0, 0.3, 0.1); walk(1 - one, a.plant[1], 0.2, 0.98, 0.2);
      const k = smooth(0.86, up, u); if (k > 0) { this.info[q] = false; const o = O[`l${q}t`], r = one ? -1 : 1, to = [t[e] + r * 0.13, t[e + 1] - 0.42, t[e + 2] + 0.26]; for (let i = 0; i < 3; i++) t[o + i] = lerp(t[o + i], to[i], k); t[o + 1] += 0.12 * sin(PI * k); set(t, `l${q}d`, 0, -0.35 * sin(PI * k), 1); }
    }
    over(p, a, t) { const u = p.t / a.time * 3, w = u < 1 ? -smooth(0.1, 0.8, u) : u < 2 ? lerp(-1, 1, smooth(0.05, 0.7, u - 1)) : 1 - smooth(0, 0.9, u - 2); t[O.neck] += 0.17 * a.euro * w; t[O.pel] += 0.05 * a.euro * w; t[O.pel + 1] -= 0.02 * (1 - smooth(1.4, 2, u)) * smooth(0, 0.4, u); t[O.neck + 2] += 0.04 * (1 - smooth(1.4, 2.2, u)); }
    // After a finger roll the hand stays out, palm up, fingers opening.
    letGo(p, c) { const k = 1 - smooth(0.16, 0.42, p.t); if (k > 0.02) this.arm(c, [0.2, lerp(0.4, 1.02, k), lerp(0.3, 0.4, k)], [0.7, -0.3, 0.3], p.act.roll ? [-0.1, 0.8, -0.35 - 0.3 * (1 - k)] : [-0.1, -0.5, 0.85], p.act.roll ? [0, 0.55, 0.85] : [0, 0.1, 1], 0.12); }
    // The shooting hand stays up with the wrist dropped, the other comes away, until the feet are down.
    shift(x, y, z) { const t = this.tgt; for (const k of ['pel', 'lLt', 'lRt']) { const o = O[k]; t[o] += x; t[o + 1] += y; t[o + 2] += z; } }
    // The jump is recorded. The arms are drawn as keys around the shoulders: both hands gather the ball, it goes back behind the head, up, and down through the rim.
    dunk(p, a, ball, c, off) {
      const k = p.t / a.time, s = c === 'L' ? 1 : -1, t = this.tgt, up = smooth(0.02, 0.3, k), slam = smooth(0.74, 1, k), sig = a.level === 1 ? a.sig : '', two = sig ? sig === 'glass' || sig === 'reverse' : a.two, G = sig === 'glass' && a.toss, mill = sig === 'mill', W = this.body.rig && (this.body.rig.S || this.body.rig.W) || 1;
      const rim = this.toLocal(0, C.rim.y, 0), cock = smooth(0.3, 0.52, k) * (1 - smooth(0.62, 0.86, k)), wind = two ? 0 : -0.34 * s * (slam * 2 - 1) * up;
      // The hips drop as the arm goes over the top, so that the shoulders finish under the rim and the arm reaches it.
      const tall = lerp(min(0.95, t[O.pel + 1]), 1.03, smooth(0, 0.3, k)); this.shift(0, lerp(tall, clamp(rim[1] - (sig === 'elbow' ? 0.72 : 0.88), 0.5, sig === 'elbow' ? 1.2 : 1.03), smooth(0.66, 1, k)) - t[O.pel + 1], -0.06 * slam); for (const q of ['L', 'R']) { const o = O[`l${q}t`] + 1; t[o] = max(t[o], 0.105 - p.y); }
      t[O.neck] += 0.04 * s * up; t[O.neck + 2] += -0.05 * up - 0.12 * cock + 0.12 * slam; turnXZ(t, O.sho, cos(wind), sin(wind)); if (!two) t[O.sho + 1] += 0.25 * s * up * (1 - 0.5 * cock);
      if (sig && !mill) this.own(p, a, sig, k, t, c, off, slam);
      const cx = t[O.pel] + t[O.neck] * 0.9, cy = t[O.pel + 1] + t[O.neck + 1] * 0.9, cz = t[O.pel + 2] + t[O.neck + 2] * 0.9, side = 0.205 * (W - 1);
      // Keys: moment, where the ball is from the shoulders (out, up, ahead), which way the palm faces, which way the elbow points.
      const K = KEYS[sig ? sig : a.level >= 2 ? 'whirl' : two ? 'two' : 'one'], f = this.key(K, !G || k > G.got ? k : k < G.at ? k / G.at * 0.3 : 0.3 + (k - G.at) / (G.got - G.at) * 0.5, this.kf || (this.kf = [])), hit = smooth(0.8, 1, k), b = this.dk || (this.dk = [0, 0, 0]), from = 1 - smooth(0, 0.18, k), at = sig === 'legs' ? [t[O.pel] + s * f[0], t[O.pel + 1] + f[1], t[O.pel + 2] + f[2]] : [cx + s * (f[0] + side * min(1, abs(f[0]) * 5)), cy + f[1], cz + f[2]], end = [rim[0], rim[1] + lerp(0.34, sig === 'elbow' ? -0.14 : 0.05, smooth(0.86, 1, k)), rim[2]];
      const air = a.oop || a.putback, w = air ? a.got === undefined ? 1 : 1 - smooth(0, 0.13, p.t - a.got) : G ? smooth(G.at, G.at + 0.08, k) * (1 - smooth(G.got, G.got + 0.08, k)) : 0; // up for a lob, a miss or the glass: both hands above the head until the ball is in them
      for (let i = 0; i < 3; i++) b[i] = lerp(lerp(at[i], end[i], hit), [ball.x, ball.y, ball.z][i], air ? 0 : from);
      if (w > 0) { const up = smooth(0, 0.34, k), r = [cx + (ball.x - cx) * 0.35, cy + lerp(0.1, 0.72, up), cz + lerp(0.34, 0.14, up)], n = hypot(ball.x - r[0], ball.y - r[1], ball.z - r[2]), near = smooth(0.75, 0.15, n) * up; for (let i = 0; i < 3; i++) b[i] = lerp(b[i], lerp(r[i], [ball.x, ball.y, ball.z][i], near), w); }
      const B = { x: b[0], y: b[1], z: b[2] };
      const hold = q => { const e = q === 'L' ? 1 : -1; this.grip(q, B, [-0.8 * e, f[4], f[5]], [0, 0, 0], 0.4, 0.8); set(t, `a${q}p`, e * f[6], f[7], f[8]); };
      if (two || w > 0.35) { hold('L'); hold('R'); return; }
      if (sig === 'legs' && k < 0.62) { // the other hand takes it down and under; this one waits outside the thigh, and carries it on
        const u = smooth(0.42, 0.52, k); if (k < 0.52) { this.grip(off, B, [s * lerp(0.6, 0.9, smooth(0.2, 0.4, k)), 0.3, lerp(0.4, 0, smooth(0.2, 0.4, k))], [0, 0, 0], 0.42, 0.8); set(t, `a${off}p`, -s * 0.9, 0.1, -0.5); } else this.arm(off, [lerp(0.1, 0.42, smooth(0.52, 0.62, k)), lerp(-0.1, 0.16, smooth(0.52, 0.62, k)), 0.34], [0.8, 0, -0.6], [-0.6, -0.4, 0.4], [0, 0, 0], 0.4);
        if (k < 0.2) { this.grip(c, B, [s * f[3], f[4], f[5]], [0, 0, 0], 0.5, 0.85); set(t, `a${c}p`, s * f[6], f[7], f[8]); }
        else { const R0 = [t[O.pel] + s * 0.42, t[O.pel + 1] - 0.12, t[O.pel + 2] + 0.16], g = smooth(0.34, 0.47, k); this.grip(c, { x: lerp(R0[0], B.x, g), y: lerp(R0[1], B.y, g), z: lerp(R0[2], B.z, g) }, [-s * 0.9, 0.35, lerp(0.1, 0.5, u)], [0, 0, 0], 0.42, 0.85); set(t, `a${c}p`, s * 0.95, 0.1, -0.5); } return;
      }
      this.grip(c, B, [s * f[3], f[4], f[5]], [0, 0, 0], 0.5, 0.85); set(t, `a${c}p`, s * f[6], f[7], f[8]);
      // The other hand helps with the gather, then swings out and back for balance.
      if (sig === 'hammer' && k > 0.24) { const u = smooth(0.24, 0.42, k), d = smooth(0.7, 0.95, k); this.arm(off, [lerp(0.2, 0.3, u) + 0.06 * d, lerp(0.05, 0.44, u) - 0.5 * d, lerp(0.42, 0.48, u) - 0.3 * d], [0.8, -0.4, -0.3], [-0.5, -0.7, 0.3], [0, 0.35, 0.8], 0.2); return; }
      if (sig === 'split' && k > 0.22) { const u = smooth(0.22, 0.54, k), d = smooth(0.8, 1, k), w = sin(PI * u); this.arm(off, [0.35 + 0.12 * w + side, lerp(0.06, 0.22, u) - 0.14 * w, lerp(0.3, -0.55, u) + 0.35 * d], [0.4, -0.7 + 0.5 * w, -0.4 - 0.4 * w], [-0.3 - 0.6 * w, -0.9 * (1 - w), 0.3], [0, 0, 0], 0.2); return; } // the other arm swings down past the hip and right out behind
      if (sig === 'statue' && k > 0.2) { const u = smooth(0.2, 0.4, k), d = smooth(0.8, 1, k); this.arm(off, [lerp(0.34, 0.2, u) + side + 0.24 * d, lerp(0.02, 0.24, u) - 0.05 * d, lerp(0.36, 0.25, u) - 0.12 * d], [0.75, -0.75, -0.45], [-0.85, 0, -0.5], [-0.1, 0.75, 0.6], 0.35); return; } // the other arm holds the book
      const help = 1 - smooth(...(a.level >= 2 ? [0.38, 0.5] : [0.2, 0.34]), k); if (help > 0.5) { this.grip(off, B, [s * 0.85, 0.15, 0.4], [0, 0, 0], 0.35, 0.7); set(t, `a${off}p`, -s, -0.6, -0.4); return; }
      const r = smooth(0.3, 0.6, k); this.arm(off, [0.4 + 0.08 * r + side - 0.05 * slam, lerp(0.2, 0.34, r) - 0.3 * slam, lerp(0.34, 0.24, r) - 0.24 * slam], [0.75, -0.35, -0.75], [-0.7, -0.6, 0.2], [0, 0, 0], 0.42);
    }
    // What the rest of the body does in a player's own dunk.
    own(p, a, sig, k, t, c, off, slam) {
      const s = c === 'L' ? 1 : -1, e = O.pel, high = smooth(0.1, 0.4, p.y), foot = (q, to, pole, u) => { const o = O[`l${q}t`], r = O[`l${q}p`]; for (let i = 0; i < 3; i++) { t[o + i] = lerp(t[o + i], t[e + i] + to[i], u); t[r + i] = lerp(t[r + i], pole[i], u); } }, spine = (y, z, u) => { t[O.neck + 1] = lerp(t[O.neck + 1], y, u); t[O.neck + 2] = lerp(t[O.neck + 2], z, u); };
      if (sig === 'hammer') { const u = smooth(0.26, 0.5, k) * (1 - smooth(0.66, 0.84, k)) * high; spine(0.52, -0.2, u); t[e + 2] += 0.06 * u; foot(c, [s * 0.14, -0.5, -0.42], [0, 0.1, 1], u); foot(off, [-s * 0.14, -0.62, -0.36], [0, 0.1, 1], u); const d = smooth(0.8, 1, k) * high; spine(0.5, 0.22, d); }
      if (sig === 'glass' && a.toss) { const G = a.toss, u = smooth(G.at - 0.12, G.at + 0.1, k) * (1 - smooth(0.84, 0.97, k)) * high; spine(0.54, -0.08, u); foot(c, [s * 0.14, -0.74, -0.3], [0, 0, 1], u); foot(off, [-s * 0.13, -0.5, 0.18], [-s * 0.2, 0.3, 1], u); } // leaning back to look up at it, one knee raised
      if (sig === 'reverse') { const u = smooth(a.from, a.from + 0.2, k) * (1 - smooth(0.62, 0.8, k)) * high; foot(c, [s * 0.15, -0.46, 0.14], [s * 0.2, 0.3, 1], u); foot(off, [-s * 0.13, -0.66, -0.2], [0, 0, 1], u); spine(0.52, 0.16, u); const d = smooth(0.68, 0.88, k) * high; spine(0.53, -0.17, d); for (const q of ['L', 'R']) { const r = q === 'L' ? 1 : -1; foot(q, [r * 0.15, -0.8, -0.26], [0, 0, 1], d * 0.85); } }
      if (sig === 'cradle') { const u = smooth(0.2, 0.36, k) * (1 - smooth(0.6, 0.76, k)) * high, w = lerp(-1, 1, smooth(0.32, 0.6, k)); spine(0.5, 0.18, u); t[O.neck] += 0.1 * s * w * u; turnXZ(t, O.sho, cos(-0.35 * s * w * u), sin(-0.35 * s * w * u)); foot(off, [-s * 0.14, -0.5, 0.22], [-s * 0.2, 0.3, 1], u); foot(c, [s * 0.15, -0.72, -0.3], [0, 0, 1], u); }
      if (sig === 'split') { const w = max(0.16, a.from + 0.04), u = smooth(w, w + 0.3, k) * (1 - smooth(0.68, 0.94, k)) * high; t[O.neck] *= 1 - u; spine(0.55, 0.05, u); turnXZ(t, O.sho, cos(0.32 * s * u), sin(0.32 * s * u)); foot(off, [-s * 0.16, -0.33, 0.885], [s * 0.1, 1, 0.3], u); foot(c, [s * 0.16, -0.47, -0.83], [s * 0.2, -0.9, 0.4], u); } // open like scissors, seen from the side, where the camera is: one straight leg out in front, one behind, the chest upright
      if (sig === 'elbow') { const u = smooth(0.24, 0.48, k) * (1 - smooth(0.76, 0.96, k)) * high; spine(0.55, -0.03, u); foot(c, [s * 0.14, -0.6, -0.36], [0, 0.1, 1], u); foot(off, [-s * 0.13, -0.46, 0.1], [-s * 0.2, 0.3, 1], u); } // both knees up, so that the whole body gets above the rim
      if (sig === 'statue') { const u = smooth(0.2, 0.4, k) * (1 - smooth(0.8, 0.95, k)) * high; spine(0.54, 0.01, u); foot(c, [s * 0.1, -0.97, -0.07], [0, 0, 1], u); foot(off, [-s * 0.09, -0.9, -0.24], [0, 0, 1], u); } // tall and straight, one foot a little behind
      if (sig === 'legs') { const u = smooth(0.18, 0.36, k) * (1 - smooth(0.54, 0.7, k)) * high; spine(0.47, 0.29, u); t[O.neck] -= 0.03 * s * u; foot(c, [s * 0.2, -0.34, 0.45], [s * 0.05, 0.85, 0.5], u); foot(off, [-s * 0.14, -0.78, -0.2], [0, 0, 1], u); }
      if (sig !== 'legs') for (const q of ['L', 'R']) { const w = max(0.16, a.from + 0.04), open = sig === 'split' ? smooth(w, w + 0.3, k) * (1 - smooth(0.68, 0.94, k)) : 0, [least, most] = q === off ? [80, 85] : [26, 30]; this.toes(q, lerp(sig === 'split' ? 50 : 65, most, open), smooth(a.from, a.from + 0.16, k) * smooth(0.05, 0.3, p.y), lerp(40, least, open)); } // from the moment of the tap, ahead of the legs. In the split the front toes are pulled up like a hurdler's, the back ones point away
    }
    // A foot in the air goes with its leg: the toes point the way the knee does, and hang down from the shin. least, most: degrees between toes and shin, 90 is a flat foot.
    toes(q, most, u, least = 40) {
      const t = this.tgt, o = O[`l${q}d`], F = R.shin(t, q === 'L' ? 0 : 1, this.body.rig && this.body.rig.W || 1, this.fs || (this.fs = new Float32Array(6))), n = hypot(t[o], t[o + 1], t[o + 2]) || 1, d = clamp((t[o] * F[0] + t[o + 1] * F[1] + t[o + 2] * F[2]) / n, -1, 1), rad = PI / 180, w = sqrt(max(1e-4, 1 - d * d)), b = Math.acos(d), a = lerp(b, clamp(b, least * rad, most * rad), u), T = this.tv || (this.tv = [0, 0, 0]);
      for (let i = 0; i < 3; i++) T[i] = lerp((t[o + i] / n - F[i] * d) / w, F[i + 3], u); const m = hypot(...T) || 1; for (let i = 0; i < 3; i++) t[o + i] = F[i] * cos(a) + T[i] / m * sin(a);
    }
    // Smooth curve through keys: [moment, ...values].
    key(K, k, out) { let i = 0; while (i < K.length - 2 && k > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], p = K[max(0, i - 1)], n = K[min(K.length - 1, i + 2)], d = b[0] - a[0], u = clamp((k - a[0]) / d, 0, 1), u2 = u * u, u3 = u2 * u; for (let j = 1; j < a.length; j++) { const m0 = i ? (b[j] - p[j]) / (b[0] - p[0]) * d : 0, m1 = n === b ? 0 : (n[j] - a[j]) / (n[0] - a[0]) * d; out[j - 1] = (2 * u3 - 3 * u2 + 1) * a[j] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * b[j] + (u3 - u2) * m1; } return out; }
    // A recorded swing on a bar, moved so that its hands are on the rim.
    hang(p, a, c, off) {
      const s = c === 'L' ? 1 : -1, t = this.tgt; if (p.t >= a.hold) { for (const q of ['L', 'R']) this.fingers(q, 0.3, 0.5); return; } if (a.level === 1 && a.sig === 'elbow') { this.hook(c, off, s, t); return; }
      const r = this.toLocal(0, C.rim.y - 0.115, 0), L = hypot(r[0], r[2]) || 1, e = O.pel, one = a.level === 1 && a.sig !== 'glass' && a.sig !== 'reverse', back = r[2] < 0 ? -1 : 1, by = back < 0 ? 0.01 : 0.06; r[0] -= r[0] / L * C.rim.r; r[2] -= r[2] / L * C.rim.r; const at = u => [r[0] + (one ? 0 : u * 0.12), r[1], r[2] - by];
      const [l, m] = [O.aLt, O.aRt]; this.shift(r[0] - t[e] - (t[l] + t[m]) / 2, r[1] - t[e + 1] - (t[l + 1] + t[m + 1]) / 2, r[2] - by - t[e + 2] - (t[l + 2] + t[m + 2]) / 2);
      for (const q of one ? [c] : ['L', 'R']) { const h = at(q === 'L' ? 1 : -1); set(t, `a${q}t`, h[0] - t[e], h[1] - t[e + 1], h[2] - t[e + 2]); set(t, `a${q}n`, 0, -0.25, 0.95 * back); set(t, `a${q}d`, 0, 0.95, 0.25 * back); set(t, `a${q}p`, q === 'L' ? 1 : -1, -0.2, 0.3); this.fingers(q, 1.4, 0.1); this.uses[q] = 'rim'; }
      if (one) this.arm(off, [0.52, 0.12, 0.1], [0.4, -0.5, -0.7], [-0.6, -0.6, 0.2], [0.4, -0.5, 0.3], 0.4);
    }
    // The whole forearm is down through the hoop: the elbow hooks over the near edge and carries the body beside the rim.
    hook(c, off, s, t) {
      const e = O.pel, r = this.toLocal(0, C.rim.y + 0.045, 0), l = hypot(r[0], r[2]) || 1, ax = r[0] / l, az = r[2] / l, unit = o => { const n = hypot(t[o], t[o + 1], t[o + 2]) || 1; return [t[o] / n, t[o + 1] / n, t[o + 2] / n]; }, up = unit(O.neck), sh = unit(O.sho), w = s * 0.205 * (this.body.rig && (this.body.rig.S || this.body.rig.W) || 1);
      const E = [r[0] - ax * C.rim.r, r[1], r[2] - az * C.rim.r], to = E.map((v, i) => v - [ax * 0.2, 0.255, az * 0.2][i] - t[e + i] - up[i] * 0.504 - sh[i] * w); this.shift(...to); // so that the shoulder is an upper arm's length below and outside
      set(t, `a${c}t`, E[0] + ax * 0.09 - t[e], E[1] - 0.285 - t[e + 1], E[2] + az * 0.09 - t[e + 2]); set(t, `a${c}p`, ax * 0.1, 1, az * 0.1); set(t, `a${c}n`, -ax, 0, -az); set(t, `a${c}d`, 0, 0, 0); this.fingers(c, 0.6, 0.3); this.uses[c] = 'free';
      this.arm(off, [0.36, 0.0, 0.05], [0.5, 0, -1], [-1, 0, -0.1], [0, 0, 0], 0.45);
      for (const q of ['L', 'R']) { const o = O[`l${q}t`], f = (t[o] - t[e]) * ax + (t[o + 2] - t[e + 2]) * az, m = max(0, f - 0.12) * 0.7; t[o] -= ax * m; t[o + 2] -= az * m; } // the legs swing less, clear of the net
    }
    // Lean in and stab at the ball.
    steal(p) { const k = sin(PI * clamp(p.t / C.steal.time * 1.15, 0, 1)), t = this.tgt; t[O.pel + 1] -= 0.1 * k; t[O.pel + 2] += 0.12 * k; t[O.neck + 2] += 0.2 * k; }
    swipe(p, ball) {
      const k = sin(PI * clamp(p.t / C.steal.time * 1.15, 0, 1)), t = this.tgt, c = ball.x > 0 ? 'L' : 'R', s = c === 'L' ? 1 : -1, e = O.pel, o = O[`a${c}t`], to = [clamp(ball.x, -0.6, 0.6) - t[e], clamp(ball.y, 0.45, 1) - t[e + 1], 0.75 - t[e + 2]];
      for (let i = 0; i < 3; i++) t[o + i] = lerp(t[o + i], to[i], k); set(t, `a${c}n`, -s * 0.8, -0.3, 0.3); set(t, `a${c}d`, 0, -0.1, 0.9); this.fingers(c, 0.15, 0.9); this.uses[c] = 'near';
    }
    // Dime's coin: up from the open hand and back into it, wherever that is by now. u: how far through the air.
    flip(u, W) {
      const f = this.body.frames[R.B.handR], at = this.palm = this.palm || new T.Vector3(), q = this.v3 || (this.v3 = new T.Vector3()); q.setFromMatrixPosition(f).addScaledVector(this.v1.setFromMatrixColumn(f, 1), PALM).addScaledVector(this.v2.setFromMatrixColumn(f, 2), 0.03).applyMatrix4(W);
      if (!this.coin) at.copy(q); const c = this.flown = this.flown || new T.Vector3(); c.lerpVectors(at, q, u); c.y += 3.1 * u * (1 - u); return c;
    }
    frozen(p, a) { const k = smooth(0, 0.12, p.t) * (1 - smooth(a.time - 0.2, a.time, p.t)); for (const c of ['L', 'R']) this.arm(c, [0.3, 0.52 * k + 0.1, 0.32], [0.9, -0.5, -0.2], [-0.9, 0, -0.4], [0, 0, 0], 0.35); }
  }
  SH.Animator = Animator;

  // ------------------------------------------------------------------ crowd
  // Where the left and right hands go from the hips (out, up, ahead), and which way the fingers point.
  const UP = [0, 1, 0.1], ARMS = {
    rest: [[0.29, 0.02, 0.1], [0.29, 0.02, 0.1]], hips: [[0.24, 0.05, 0], [0.24, 0.05, 0]], pockets: [[0.22, -0.02, 0.12], [0.22, -0.02, 0.12]], cross: [[-0.1, 0.32, 0.25], [-0.13, 0.25, 0.29]], chin: [[-0.1, 0.26, 0.26], [0.04, 0.56, 0.24, UP]], bend: [[0.19, -0.16, 0.3], [0.19, -0.16, 0.3]],
    clap: [[0.05, 0.4, 0.36, [0, 0.75, 0.6]], [0.05, 0.4, 0.36, [0, 0.75, 0.6]]], cup: [[0.1, 0.72, 0.21, UP], [0.1, 0.72, 0.21, UP]], groove: [[0.26, 0.24, 0.3], [0.26, 0.24, 0.3]], wave: [[0.42, 1.02, 0.1, UP], [0.29, 0.02, 0.1]], pump: [[0.27, 0.08, 0.2], [0.3, 0.98, 0.25, UP]],
    up: [[0.42, 1.1, 0.12, UP], [0.4, 1.13, 0.06, UP]], point: [[0.32, 0.72, 0.62], [0.27, 0.05, 0.12]], head: [[0.17, 0.86, 0, [-0.7, 0.5, -0.1]], [0.17, 0.86, 0, [-0.7, 0.5, -0.1]]] };
  // Everybody has habits: what they do between plays, after a big one, and when somebody gets embarrassed.
  const HABITS = [[['groove', 'clap', 'groove', 'hips'], ['up', 'clap'], ['head', 'point']], [['pockets', 'cross', 'pockets', 'cup'], ['cup', 'pump'], ['head', 'cup']], [['cross', 'rest', 'chin'], ['clap', 'up'], ['bend', 'head']], [['cross', 'chin', 'cross', 'hips'], ['clap', 'pump'], ['point', 'cross']], [['clap', 'pockets', 'groove'], ['up', 'wave'], ['head', 'up']], [['groove', 'pump', 'groove', 'clap'], ['up', 'pump'], ['bend', 'head']], [['hips', 'bend', 'rest'], ['cup', 'up'], ['head', 'point']], [['bend', 'hips', 'wave', 'pockets'], ['wave', 'up'], ['point', 'head']]];
  class Fan {
    constructor(body, x, z, i) { this.body = body; this.x = x; this.z = z; this.i = i; this.cur = R.pose({ pel: [0, 1.0, 0] }); this.tgt = R.pose(); this.t = i * 1.7; this.k = i; this.mood = HABITS[i % 8][0][0]; this.next = this.t + 1 + i * 0.7 % 3; this.world = new T.Matrix4(); this.jump = 0; this.yaw = -x * 0.09; this.hype = 0; this.go = null; this.side = i & 1 ? 1 : -1; const h = body.rig.tall || 1; this.tall = new T.Vector3(h, h, h); }
    luck(n) { const v = sin(++this.k * 91.7 + this.i * 37.3) * 4375.5; return (v - Math.floor(v)) * n; }
    cheer(kind, secs) { const o = HABITS[this.i % 8][kind === 'shock' ? 2 : 1]; this.go = { at: this.t + this.luck(0.35), mood: o[Math.floor(this.luck(o.length))], secs: secs * (0.7 + this.luck(0.6)), hype: kind === 'shock' ? 0.3 : 0.6 + this.luck(0.5) }; } // some are quicker than others
    update(dt, ball) {
      this.t += dt; const t = this.tgt, q = this.t; if (this.go && q > this.go.at) { this.mood = this.go.mood; this.hype = this.go.hype; this.next = q + this.go.secs; this.go = null; }
      if (q > this.next) { const o = HABITS[this.i % 8][0]; this.mood = o[Math.floor(this.luck(o.length))]; this.next = q + 2.5 + this.luck(4); this.hype = 0; this.side = this.luck(1) < 0.5 ? -1 : 1; this.chat = this.luck(1) < 0.3 ? q + 1.6 : 0; }
      const m = ARMS[this.mood], h = this.hype, beat = q * 4.9 + this.i, b2 = sin(beat), b4 = abs(sin(beat)), dance = this.mood === 'groove' ? 1 : 0, bend = this.mood === 'bend' ? 1 : 0, fast = sin(q * 9 + this.i * 2); this.jump = h > 0.3 ? max(0, sin(q * (7.6 + this.i * 0.31) + this.i * 2)) * 0.17 * h : 0;
      [0, 1].forEach(k => {
        const c = k ? 'R' : 'L', s = k ? -1 : 1, [x, y, z, d] = m[k], hi = y > 0.6, sw = dance * b2 * s; let X = x, Y = y + fast * (hi && this.mood !== 'head' && this.mood !== 'cup' ? 0.04 : 0.006), Z = z; if (this.mood === 'clap') X += 0.09 * abs(sin(q * (h ? 9 : 5.5) + this.i)); if (dance) { Y += 0.1 * sw; Z += 0.1 * sw; } if (this.mood === 'pump' && k) Y += 0.13 * fast; if (this.mood === 'wave' && !k) X += 0.16 * fast;
        set(t, `a${c}t`, s * X, Y, Z); const tuck = { cross: 0.7, clap: 1.6, groove: 1.4, pockets: 0.4 }[this.mood]; set(t, `a${c}p`, s * (this.mood === 'pockets' ? 0.35 : 1), hi ? 0.15 : -(tuck || 0.3), hi ? 0 : -0.7); set(t, `a${c}n`, ...(hi && this.mood !== 'head' && this.mood !== 'cup' && this.mood !== 'chin' ? [0, 0, 1] : bend ? [0, -1, -0.3] : [-s, -0.2, 0])); set(t, `a${c}d`, ...(d ? [d[0] * s, d[1], d[2]] : [0, 0, 0]));
      });
      const lean = this.side * (h || dance || bend ? 0 : 0.055) + sin(q * 1.1 + this.i * 2) * 0.02, step = dance * 0.07 * b2; // weight on one leg, or side to side with the music
      set(t, 'pel', lean + step, 0.99 - 0.13 * bend - dance * 0.045 * b4 - (h ? 0.05 * (fast * 0.5 + 0.5) : 0), -0.1 * bend); set(t, 'neck', lean * -0.5 + step * 0.4, 0.56 - 0.13 * bend, 0.04 + 0.05 * h + 0.32 * bend + dance * 0.03 * b2); set(t, 'sho', 1, -lean * 0.8 + step * 0.9, dance * 0.12 * b2);
      for (const [c, s] of [['L', 1], ['R', -1]]) { const free = !h && !dance && !bend && s !== this.side ? 1 : 0; set(t, `l${c}t`, s * (0.16 + 0.05 * bend + 0.03 * free + 0.02 * dance), 0.105 + dance * 0.05 * max(0, -s * b2), 0.02 + 0.09 * free); set(t, `l${c}d`, s * (0.35 + 0.25 * free), 0, 1); }
      const look = this.chat > q ? this.x + (this.i & 1 ? 3 : -3) : ball.x, dx = look - this.x, dz = this.chat > q ? 0.9 : max(0.8, ball.z - this.z), a = clamp(Math.atan2(dx, dz) - this.yaw, -0.9, 0.9) * 0.8; set(t, 'hd', sin(a), clamp((ball.y - 1.7) / hypot(dx, dz), -0.2, 0.5) - dance * 0.12 * b4, cos(a)); t[O.curl] = t[O.curl + 1] = this.mood === 'pump' ? 1.2 : this.mood === 'cross' || this.mood === 'pockets' ? 0.8 : 0.3;
      const k = damp(9, dt); for (let i = 0; i < R.SIZE; i++) this.cur[i] += (t[i] - this.cur[i]) * k; this.world.makeRotationY(this.yaw).scale(this.tall).setPosition(this.x, this.jump, this.z); this.body.draw(this.cur, this.world);
    }
  }
  SH.Fan = Fan;
})();

