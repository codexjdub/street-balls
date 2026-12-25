// The library of recorded movement (assets/motion.js): read a moment of a
// recording as a pose, and find the moment that best continues what a player
// is doing now. Every recording can also be played mirrored.
(function () {
  const SH = window.SH, R = SH.rig, O = R.OFF, M = SH.motionData, N = O.curl, { sin, cos, hypot, max, min, floor, PI } = Math;
  const raw = atob(M.data), buf = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) buf[i] = raw.charCodeAt(i); M.data = null;
  const D = new Int16Array(buf.buffer), W = M.width, HZ = M.hz, clips = M.clips, by = {}; clips.forEach((c, i) => { c.i = i; c.len = (c.n - 1) / HZ; by[c.name] = c; });
  // Mirroring: swap left and right, and flip sideways. The two axes that point left flip the other way.
  const from = new Uint8Array(N), sign = new Float32Array(N);
  for (const f of R.FIELDS) { const o = O[f]; if (o >= N) continue; const g = /^[al][LR]/.test(f) ? f[0] + (f[1] === 'L' ? 'R' : 'L') + f.slice(2) : f, axis = f === 'sho' || f === 'hip'; for (let i = 0; i < 3; i++) { from[o + i] = O[g] + i; sign[o + i] = (i === 0) !== axis ? -1 : 1; } }

  // Read clip c at t seconds. info gets the root's place and heading, air height, and which feet are down.
  function sample(c, t, mir, out, info) {
    const x = max(0, min(c.n - 1.001, t * HZ)), k = floor(x), f = x - k, a = (c.start + k) * W, b = a + (c.n > 1 ? W : 0), s = 1 / 8000;
    if (mir) for (let i = 0; i < N; i++) { const j = 5 + from[i], u = D[a + j]; out[i] = (u + (D[b + j] - u) * f) * s * sign[i]; }
    else for (let i = 0; i < N; i++) { const j = 5 + i, u = D[a + j]; out[i] = (u + (D[b + j] - u) * f) * s; }
    if (info) { const m = mir ? -1 : 1, q = i => D[a + i] + (D[b + i] - D[a + i]) * f, d = D[(f > 0.5 ? b : a) + 4]; info.x = q(0) / 1000 * m; info.z = q(1) / 1000; info.yaw = q(2) / 1000 * m; info.air = q(3) * s; info.L = mir ? d >> 1 & 1 : d & 1; info.R = mir ? d & 1 : d >> 1 & 1; }
    return out;
  }
  // Root speed in the root's own frame (left, ahead) and turning speed.
  function motion(c, t, mir, out) {
    const k = max(1, min(c.n - 2, Math.round(t * HZ))), a = (c.start + k - 1) * W, b = (c.start + k + 1) * W, y = D[(c.start + k) * W + 2] / 1000, r = HZ / 2 / 1000, vx = (D[b] - D[a]) * r, vz = (D[b + 1] - D[a + 1]) * r, m = mir ? -1 : 1;
    out[0] = (vx * cos(y) - vz * sin(y)) * m; out[1] = vx * sin(y) + vz * cos(y); out[2] = (D[b + 2] - D[a + 2]) * r * m; return out;
  }

  // What makes two moments alike: where the feet are and how they move, how fast the body goes,
  // where it came from and where it is heading, how low it is, and roughly where the hands are.
  const AHEAD = [0.2, 0.4, 0.65], BACK = 0.25;
  const K = { foot: 2.6, footV: 0.3, vel: 0.55, back: 1.3, path: [2, 1.6, 1.1], turn: [0.7, 0.8, 0.7], low: 5, hand: 0.35 };
  const SPAN = 6 + 6 + 2 + 2 + 6 + 6 + 1 + 6;
  function features(o, i, q) { // q: { p pose, fv foot speeds, v root speed, back, path[], turn[] }
    const p = q.p; for (const f of [O.lLt, O.lRt]) for (let j = 0; j < 3; j++) o[i++] = p[f + j] * K.foot; for (let j = 0; j < 6; j++) o[i++] = q.fv[j] * K.footV;
    o[i++] = q.v[0] * K.vel; o[i++] = q.v[1] * K.vel; o[i++] = q.back[0] * K.back; o[i++] = q.back[1] * K.back;
    for (let j = 0; j < 3; j++) { o[i++] = q.path[j * 2] * K.path[j]; o[i++] = q.path[j * 2 + 1] * K.path[j]; } for (let j = 0; j < 3; j++) { o[i++] = sin(q.turn[j]) * K.turn[j]; o[i++] = cos(q.turn[j]) * K.turn[j]; }
    o[i++] = q.low * K.low; for (const f of [O.aLt, O.aRt]) for (let j = 0; j < 3; j++) o[i++] = p[f + j] * K.hand;
  }
  const BIT = {}; 'dfbrwgi'.split('').forEach((t, i) => BIT[t] = 1 << i);
  const rows = []; for (const c of clips) { if (!c.tags) continue; let bits = 0; for (const t of c.tags) bits |= BIT[t]; c.bits = bits; for (let m = 0; m < 2; m++) for (let k = 1; k < c.n - 6; k++) rows.push([c, k, m]); }
  const F = new Float32Array(rows.length * SPAN);
  { const p = new Float32Array(N), a = new Float32Array(N), b = new Float32Array(N), I = {}, q = { p, fv: new Float32Array(6), v: [0, 0, 0], back: [0, 0], path: new Float32Array(6), turn: [0, 0, 0], low: 0 };
    const place = (c, t, m) => { const e = (c.n - 1) / HZ, u = max(0, min(e, t)); const at = o => { const x = u * HZ, k = min(c.n - 2, floor(x)), f = x - k, i = (c.start + k) * W + o; return (D[i] + (D[i + W] - D[i]) * f) / 1000; }; let x = at(0), z = at(1), y = at(2); if (u !== t) { const e = u ? c.n - 4 : 0, i = (c.start + e) * W, j = i + 3 * W, r = HZ / 3 / 1000 * (t - u); x += (D[j] - D[i]) * r; z += (D[j + 1] - D[i + 1]) * r; } return [x * (m ? -1 : 1), z, y * (m ? -1 : 1)]; };
    rows.forEach(([c, k, m], r) => {
      const t = k / HZ, o = place(c, t, m), cy = cos(o[2]), sy = sin(o[2]), rel = u => { const e = place(c, t + u, m), x = e[0] - o[0], z = e[1] - o[1]; return [x * cy - z * sy, x * sy + z * cy, e[2] - o[2]]; };
      sample(c, t, m, p, I); sample(c, t - 1 / HZ, m, a); sample(c, t + 1 / HZ, m, b); [O.lLt, O.lRt].forEach((f, i) => { for (let j = 0; j < 3; j++) q.fv[i * 3 + j] = (b[f + j] - a[f + j]) * HZ / 2; });
      motion(c, t, m, q.v); q.back = rel(-BACK); AHEAD.forEach((u, i) => { const e = rel(u); q.path[i * 2] = e[0]; q.path[i * 2 + 1] = e[1]; q.turn[i] = e[2]; }); q.low = p[1]; features(F, r * SPAN, q);
    });
  }
  const want = new Float32Array(SPAN);
  // Best moment for q among clips with any of the tags. hand: only recordings dribbling with that hand.
  // here: { c, t, mir } being played now, which wins ties so that movement flows on.
  function match(q, tags, hand, here, bias) {
    features(want, 0, q); let best = 1e9, at = -1, own = 1e9, bits = 0; for (const t of tags) bits |= BIT[t]; const hk = here ? Math.round(here.t * HZ) : 0;
    for (let r = 0, o = 0; r < rows.length; r++, o += SPAN) {
      const w = rows[r], c = w[0]; if (!(c.bits & bits) || (hand && c.hand && c.hand * (w[2] ? -1 : 1) !== hand)) continue;
      const mine = here && c === here.c && w[2] === here.mir && w[1] === hk, cap = mine ? 1e9 : best; const rest = (c.n - 1 - w[1]) / HZ; let s = (bias ? bias(c) : 0) + (rest < 0.6 && !mine ? (0.6 - rest) * 4 : 0); for (let j = 0; j < SPAN && s < cap; j++) { const d = F[o + j] - want[j]; s += d * d; }
      if (mine) own = s; if (s < best) { best = s; at = r; }
    }
    if (at < 0) return null; const w = rows[at]; return { c: w[0], t: w[1] / HZ, mir: w[2], cost: best, own };
  }
  // The moment a clip has turned through a fraction f of all its turning.
  function turned(c, f) { const a = D[c.start * W + 2], b = D[(c.start + c.n - 1) * W + 2]; let k = 0; while (k < c.n - 2 && (D[(c.start + k + 1) * W + 2] - a) / (b - a) < f) k++; const u = (D[(c.start + k) * W + 2] - a) / (b - a), v = (D[(c.start + k + 1) * W + 2] - a) / (b - a); return (k + max(0, min(1, (f - u) / (v - u || 1)))) / HZ; }
  const fits = (e, tags, hand) => { let bits = 0; for (const t of tags) bits |= BIT[t]; return !!(e.c.bits & bits) && !(hand && e.c.hand && e.c.hand * (e.mir ? -1 : 1) !== hand); };
  SH.motion = { fits, clips: by, N, AHEAD, BACK, sample, motion, match, turned, rows: rows.length };
})();
