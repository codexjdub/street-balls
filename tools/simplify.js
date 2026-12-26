// Fewer triangles for the same shape. Repeatedly joins the pair of vertices whose
// loss changes the surface least (Garland and Heckbert's quadric error), many
// separate pairs at a time. Edges of an open mesh are never touched.
module.exports = function simplify(P0, idx0, target, maxLen) {
  let P = Float64Array.from(P0), T = Int32Array.from(idx0); const n = P.length / 3, Q = new Float64Array(n * 10);
  const plane = (a, b, c) => { const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2]; return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; };
  for (let t = 0; t < T.length; t += 3) {
    const [x, y, z] = plane(T[t], T[t + 1], T[t + 2]), l = Math.hypot(x, y, z); if (!l) continue; const a = x / l, b = y / l, c = z / l, d = -(a * P[T[t] * 3] + b * P[T[t] * 3 + 1] + c * P[T[t] * 3 + 2]), q = [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d];
    for (let k = 0; k < 3; k++) for (let j = 0; j < 10; j++) Q[T[t + k] * 10 + j] += q[j] * l;
  }
  const q = new Float64Array(10), err = (x, y, z) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
  for (let pass = 0; pass < 40 && T.length / 3 > target; pass++) {
    const start = new Int32Array(n + 1); for (const v of T) start[v + 1]++; for (let i = 0; i < n; i++) start[i + 1] += start[i]; const at = start.slice(), ring = new Int32Array(T.length); for (let i = 0; i < T.length; i++) ring[at[T[i]]++] = i / 3 | 0;
    const nb = v => { const s = new Map(); for (let i = start[v]; i < start[v + 1]; i++) for (let k = 0; k < 3; k++) { const w = T[ring[i] * 3 + k]; if (w !== v) s.set(w, (s.get(w) || 0) + 1); } return s; };
    const edges = [], cost = [], where = [], fixed = new Uint8Array(n), hoods = new Array(n);
    for (let v = 0; v < n; v++) if (start[v + 1] > start[v]) { const s = hoods[v] = nb(v); for (const c of s.values()) if (c !== 2) { fixed[v] = 1; break; } }
    for (let a = 0; a < n; a++) if (hoods[a] && !fixed[a]) for (const b of hoods[a].keys()) {
      if (b < a || fixed[b]) continue; const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2], bx = P[b * 3], by = P[b * 3 + 1], bz = P[b * 3 + 2], len = Math.hypot(ax - bx, ay - by, az - bz); if (len > maxLen) continue;
      for (let j = 0; j < 10; j++) q[j] = Q[a * 10 + j] + Q[b * 10 + j];
      let best = 1e9, w = null; const D = q[0] * (q[4] * q[7] - q[5] * q[5]) - q[1] * (q[1] * q[7] - q[5] * q[2]) + q[2] * (q[1] * q[5] - q[4] * q[2]), tries = [[(ax + bx) / 2, (ay + by) / 2, (az + bz) / 2], [ax, ay, az], [bx, by, bz]], tr = q[0] + q[4] + q[7];
      if (Math.abs(D) > 1e-4 * tr ** 3) { const X = -q[3], Y = -q[6], Z = -q[8], x = (X * (q[4] * q[7] - q[5] * q[5]) - q[1] * (Y * q[7] - q[5] * Z) + q[2] * (Y * q[5] - q[4] * Z)) / D, y = (q[0] * (Y * q[7] - q[5] * Z) - X * (q[1] * q[7] - q[5] * q[2]) + q[2] * (q[1] * Z - Y * q[2])) / D, z = (q[0] * (q[4] * Z - Y * q[5]) - q[1] * (q[1] * Z - Y * q[2]) + X * (q[1] * q[5] - q[4] * q[2])) / D; if (Math.hypot(x - tries[0][0], y - tries[0][1], z - tries[0][2]) < len) tries.push([x, y, z]); }
      for (const p of tries) { const e = err(...p); if (e < best - 1e-18) { best = e; w = p; } } edges.push(a, b); cost.push(best + tr * len * len * 2e-4); where.push(w);
    }
    const order = Array.from(cost.keys()).sort((i, j) => cost[i] - cost[j]), touched = new Uint8Array(n), into = new Int32Array(n).map((_, i) => i); let left = T.length / 3, done = 0; const most = Math.min(order.length, Math.max(1, order.length * 0.4));
    for (let o = 0; o < most && left > target; o++) {
      const e = order[o], a = edges[e * 2], b = edges[e * 2 + 1]; if (touched[a] || touched[b]) continue; const A = hoods[a], Bn = hoods[b]; let common = 0; for (const v of A.keys()) if (Bn.has(v)) common++; if (common !== 2) continue;
      const w = where[e], flips = v => { for (let i = start[v]; i < start[v + 1]; i++) { const t = ring[i] * 3, tri = [T[t], T[t + 1], T[t + 2]]; if (tri.includes(a) && tri.includes(b)) continue; const o3 = plane(...tri), k = v * 3, s = [P[k], P[k + 1], P[k + 2]]; P[k] = w[0]; P[k + 1] = w[1]; P[k + 2] = w[2]; const m = plane(...tri); P[k] = s[0]; P[k + 1] = s[1]; P[k + 2] = s[2]; const l = Math.hypot(...o3) * Math.hypot(...m); if (!(o3[0] * m[0] + o3[1] * m[1] + o3[2] * m[2] > 0.6 * l) || Math.hypot(...m) < 1e-10) return true; } return false; };
      if (flips(a) || flips(b)) continue;
      P[a * 3] = w[0]; P[a * 3 + 1] = w[1]; P[a * 3 + 2] = w[2]; for (let j = 0; j < 10; j++) Q[a * 10 + j] += Q[b * 10 + j]; into[b] = a; touched[a] = touched[b] = 1; for (const v of A.keys()) touched[v] = 1; for (const v of Bn.keys()) touched[v] = 1; left -= 2; done++;
    }
    if (!done) break; const out = []; for (let t = 0; t < T.length; t += 3) { const a = into[T[t]], b = into[T[t + 1]], c = into[T[t + 2]]; if (a !== b && b !== c && a !== c) out.push(a, b, c); } T = Int32Array.from(out);
  }
  return { P, idx: Array.from(T) };
};
