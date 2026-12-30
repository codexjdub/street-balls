// Echo's hair, tied up loosely: brushed back to a bun, thin bangs over the brow, longer pieces swept to both sides and loose locks by the ears.
// Every piece is a sheet of painted strands (updo.py). The picture: brushed hair on the left, full locks in the middle, thin locks on the right, her lashes in the corner below.
import * as T from 'three'; import { R, V, sst } from './person.mjs'; import { copy } from './shape.mjs';
const B = R.B, PI = Math.PI, lerp = (a, b, t) => a + (b - a) * t, BRUSHED = [0.004, 0.456, 0.01, 0.99], FULL = [0.484, 0.696, 0.01, 0.99], THIN = [0.724, 0.996, 0.01, 0.8];
const isTail = t => t.part !== 'top' && t.v.every(q => 1 - q.v > 0.604 && q.u > 0.46 && q.p.z < -0.05);
const some = ([a, b, c, d], k, n = 1) => [lerp(a, b, k / 4), lerp(a, b, (k + n) / 4), c, d]; // only n of the four points of a lock

// Her features, moved a little: larger eyes, a smaller nose, fuller lips, a softer jaw, ears closer to the head.
export function features(heads, hair) {
  const seen = new Set(), eye = { x: 0.0335, y: 1.8065 };
  for (const t of [...heads, ...hair.filter(t => t.v.every(q => q.p.z > 0.05))]) for (const q of t.v) {
    if (seen.has(q)) continue; seen.add(q); const p = q.p, s = Math.sign(p.x) || 1, X = Math.abs(p.x); if (p.y < 1.66 || isTail(t)) continue; const inside = 1 - q.v > 0.6; let x = X, y = p.y, z = p.z;
    if (z > 0.05) {
      const e = 1 - sst(0.014, 0.036, Math.hypot(X - eye.x, (p.y - eye.y) * 1.25)); x += (X - eye.x) * 0.1 * e; y += (p.y - eye.y) * 0.2 * e;
      if (!inside) {
        const nose = (1 - sst(0.012, 0.03, X)) * sst(1.748, 1.757, p.y) * (1 - sst(1.785, 1.81, p.y)); x *= 1 - 0.17 * nose; z -= 0.0035 * nose * sst(0.115, 0.14, p.z);
        const lips = (1 - sst(0.02, 0.036, X)) * (1 - sst(0.006, 0.017, Math.abs(p.y - 1.738))); x *= 1 - 0.09 * lips; y += (p.y - 1.738) * 0.1 * lips; z += 0.0008 * lips * (1 - sst(0.012, 0.024, X));
      }
    }
    if (!inside) { const low = sst(1.765, 1.7, p.y) * sst(-0.02, 0.03, p.z); x *= 1 - 0.07 * low; y += 0.006 * sst(1.725, 1.69, p.y) * sst(0.02, 0.08, p.z); x += 0.0022 * (1 - sst(0.012, 0.034, Math.hypot(p.y - 1.768, (X - 0.056)))) * sst(0.02, 0.05, p.z); }
    if (inside && q.u < 0.145) z -= 0.004;
    if (X > 0.076 && p.y < 1.85 && p.y > 1.73 && p.z < 0.045) x = 0.076 + (X - 0.076) * 0.62;
    p.set(s * x, y, z);
  }
}

export function updo(heads, hair, scalp, M) {
  for (const t of heads) if (isTail(t)) scalp.add(t);
  const lashes = hair.filter(t => t.v.every(q => q.p.z > 0.05) && !(t.v.every(q => q.p.y < 1.8065))), skin = heads.filter(t => !scalp.has(t)); hair.length = 0; hair.push(...lashes); for (const t of lashes) for (const q of t.v) q.n = q.p.clone().sub(V(0, 1.79, 0.03)).normalize();
  const c = V(0, 1.855, 0), ray = new T.Ray(), hit = V(), rnd = (i => () => (i = (i * 16807) % 2147483647) / 2147483647)(77), grown = q => M[Math.min(255, Math.floor((1 - q.v) * 256)) * 256 + Math.min(255, Math.floor(q.u * 256))];
  const look = (d, o = c) => { ray.set(o, d); let far = 0, on = null; for (const t of skin) if (ray.intersectTriangle(t.v[0].p, t.v[1].p, t.v[2].p, false, hit)) { const l = hit.distanceTo(o); if (l > far) { far = l; on = t; } } return [o !== c ? far : Math.max(far, 1 / Math.hypot(d.x / 0.079, d.y / 0.083, d.z / 0.1) * (d.y > -0.35 ? 1 : 0)), on]; }, skull = d => look(d)[0];
  const lay = (p, off) => { if (p.y < 1.79) { const o = V(0, p.y, 0.005), d = p.clone().sub(o), r = d.length(); d.divideScalar(r); return o.addScaledVector(d, Math.max(r, look(d, o)[0] + off)); } const d = p.clone().sub(c), r = d.length(); d.divideScalar(r); return c.clone().addScaledVector(d, Math.max(r, skull(d) + off)); };
  // A grid of points becomes a sheet. Its light: half as one round head, half as the sheet itself bends.
  const sheet = (G, part, { round = 0.55, from = c, u0 = 0, u1 = 1, v0 = 0, v1 = 1 } = {}) => {
    const nc = G.length - 1, nr = G[0].length - 1, [a, b, top, low] = part, at = (i, j) => G[Math.min(nc, Math.max(0, i))][Math.min(nr, Math.max(0, j))];
    const Q = G.map((col, i) => col.map((p, j) => { const n = V().crossVectors(at(i + 1, j).clone().sub(at(i - 1, j)), at(i, j + 1).clone().sub(at(i, j - 1))), out = p.clone().sub(from).normalize(); if (n.lengthSq() < 1e-14) n.copy(out); else n.normalize(); if (n.dot(out) < 0) n.negate(); let f = lerp(u0, u1, i / nc); f = Math.abs(((f + 1) % 2 + 2) % 2 - 1); n.lerp(out, round); if (n.y < -0.12) n.y = -0.12; return { p, n: n.normalize(), u: lerp(a, b, f), v: 1 - lerp(top, low, lerp(v0, v1, j / nr)), w: new Map([[B.head, 1]]) }; }));
    for (let i = 0; i < nc; i++) for (let j = 0; j < nr; j++) for (const v of [[Q[i][j], Q[i][j + 1], Q[i + 1][j]], [Q[i + 1][j], Q[i][j + 1], Q[i + 1][j + 1]]]) hair.push({ part: 'head', kind: 'hair', v: v.map(copy) });
  };
  const curve = pts => new T.CatmullRomCurve3(pts.map(p => V(...p)), false, 'centripetal'), mirror = (s, pts) => pts.map(([x, y, z]) => [x * s, y, z]);
  // Hair between two edges: from the inner one to the outer one, lying on the head.
  const drape = (inner, outer, part, { nc = 8, nr = 14, off = 0.005, bulge = 0.006, ...how } = {}) => { const A = curve(inner), Z = curve(outer), G = []; for (let i = 0; i <= nc; i++) { const f = i / nc; G.push(Array.from({ length: nr + 1 }, (_, j) => { const t = j / nr; const p = A.getPoint(t).lerp(Z.getPoint(t), f), d = p.clone().sub(c).normalize(), up = 1 - sst(0.55, 1, f) * (1 - sst(0.62, 0.8, t)); return lay(p, off + bulge * Math.sin(f * PI) + 0.004 * Math.sin(t * PI)).lerp(c.clone().addScaledVector(d, skull(d) + 0.001), 1 - up); })); } sheet(G, part, how); };
  // One lock along a curve; `across` says which way it is wide.
  const lock = (pts, wide, part, { nr = 12, nc = 2, off = 0.003, tip = 0.5, across = null, bend = 0.25, under = 0, ...how } = {}) => {
    const C = curve(pts), G = Array.from({ length: nc + 1 }, () => []); for (let j = 0; j <= nr; j++) { const t = j / nr, p = C.getPoint(t), go = C.getTangent(t), out = p.clone().sub(how.from || c).normalize(), side = across ? V(...across) : V().crossVectors(go, out); side.normalize(); const w = wide * lerp(1, tip, t * t) * (under ? lerp(0.3, 1, sst(0, under + 0.1, t)) : 1); for (let i = 0; i <= nc; i++) { const f = i / nc * 2 - 1, q = p.clone().addScaledVector(side, f * w / 2).addScaledVector(out, (1 - f * f) * w * bend); if (off === null) G[i].push(q); else if (under) { const k = sst(0, under, t), d = q.clone().sub(c).normalize(); G[i].push(lay(q, off).lerp(c.clone().addScaledVector(d, skull(d) + 0.001), 1 - k)); } else G[i].push(lay(q, off)); } } sheet(G, part, how);
  };

  // Brushed back: every strand runs from the hairline to the bun, with some height over the crown.
  const back = V(0, 0.3, -1).normalize(), up = V(0, 1, 0).addScaledVector(back, -back.y).normalize(), side = V().crossVectors(up, back).normalize(), way = (th, ph) => back.clone().multiplyScalar(Math.cos(th)).addScaledVector(up, Math.sin(th) * Math.cos(ph)).addScaledVector(side, Math.sin(th) * Math.sin(ph));
  const np = 72, nt = 16, edge = Array.from({ length: np }, (_, i) => { const ph = i / np * 2 * PI; let last = 0.6; for (let th = 0.5; th < 2.5; th += 0.03) { const [, t] = look(way(th, ph)); if (!t) { last = th; continue; } const u = (t.v[0].u + t.v[1].u + t.v[2].u) / 3, v = (t.v[0].v + t.v[1].v + t.v[2].v) / 3; if (!grown({ u, v }) && th > 0.9) break; last = th; } return last; });
  // Under it the head itself is hair too, in the same soft light.
  for (const t of skin) if (t.part !== 'top' && t.v.every(grown)) { scalp.add(t); hair.push({ ...t, v: t.v.map(v => { const q = copy(v), f = x => Math.abs(((x % 2) + 2) % 2 - 1); q.n = v.p.clone().sub(c).normalize(); q.n.y = Math.max(q.n.y, -0.12); q.n.normalize(); q.u = lerp(BRUSHED[0], BRUSHED[1], f(v.u * 5)); q.v = 1 - lerp(0.05, 0.5, f((1 - v.v) * 3)); return q; }) }); }
  const calm = edge.map((_, i) => { const l = [-3, -2, -1, 0, 1, 2, 3].map(k => edge[(i + k + np) % np]).sort((a, b) => a - b); return (l[2] + l[3] + l[4]) / 3; }), end = i => (calm[(i + np - 1) % np] + 2 * calm[i % np] + calm[(i + 1) % np]) / 4 + 0.03 - 0.07 * sst(-0.5, -0.9, Math.cos(i / np * 2 * PI));
  const G = []; for (let i = 0; i <= np; i++) { const ph = i / np * 2 * PI, far = Math.cos(ph), L = end(i % np); G.push(Array.from({ length: nt + 1 }, (_, j) => { const t = lerp(0.12, 1, j / nt), d = way(L * t, ph), high = Math.sin(PI * Math.min(1, t * 0.97)) ** 0.75; return c.clone().addScaledVector(d, skull(d) + 0.0022 + high * (0.0075 + 0.0085 * Math.max(0, far) + 0.0028 * Math.sin(ph * 11 + 1.7 * Math.sin(t * 4 + ph * 2)) + 0.0016 * Math.sin(ph * 23 + 2 * t)) - 0.004 * Math.exp(-((Math.min(ph, 2 * PI - ph) / 0.1) ** 2)) * sst(0.55, 0.85, t)); })); }
  sheet(G, BRUSHED, { round: 0.35, u1: 5, v0: 0.05 });
  // Strands that stand off the brushed hair.
  for (let k = 0; k < 36; k++) { const ph = (k + rnd() * 0.8) / 36 * 2 * PI, L = end(Math.round(ph / 2 / PI * np)), a = L * lerp(0.8, 0.95, rnd()), b = L * lerp(0.2, 0.35, rnd()), sw = (rnd() - 0.5) * 0.35, lift = 0.0105 + 0.005 * Math.max(0, Math.cos(ph)) + rnd() * 0.004, P = [0, 0.2, 0.5, 0.8, 1].map(t => { const d = way(lerp(a, b, t), ph + sw * t); return c.clone().addScaledVector(d, skull(d) + 0.001 + lift * Math.sin(PI * t) ** 0.7).toArray(); }); lock(P, 0.009 + rnd() * 0.007, some(k % 3 ? FULL : THIN, k % 3, 2), { nr: 12, tip: 0.5, off: null, bend: 0.15, round: 0.4 }); }

  // The bun: a ball of hair with locks wound around it, their ends sticking out.
  const bun = c.clone().addScaledVector(back, skull(back) + 0.021), ball = []; for (let i = 0; i <= 14; i++) ball.push(Array.from({ length: 9 }, (_, j) => { const a = i / 14 * 2 * PI, b = j / 8 * PI, d = V(Math.cos(a) * Math.sin(b), Math.sin(a) * Math.sin(b), 0).multiplyScalar(0.036).addScaledVector(V(0, 0, 1), -Math.cos(b) * 0.03); return bun.clone().add(d); })); sheet(ball, BRUSHED, { from: bun, round: 0.6, u1: 2, v0: 0.2, v1: 0.8 });
  for (let k = 0; k < 9; k++) { const spin = k / 9 * 2 * PI + rnd() * 0.4, lean = lerp(0.15, 1.05, (k * 0.37) % 1), ax = back.clone().multiplyScalar(Math.cos(lean)).addScaledVector(up, Math.sin(lean) * Math.cos(spin)).addScaledVector(side, Math.sin(lean) * Math.sin(spin)), e = V().crossVectors(ax, Math.abs(ax.y) < 0.8 ? V(0, 1, 0) : V(1, 0, 0)).normalize(), f = V().crossVectors(ax, e), r = 0.036 + rnd() * 0.007, a0 = rnd() * 6, n = 7, P = Array.from({ length: n }, (_, i) => { const t = i / (n - 1), a = a0 + t * (3.6 + rnd()), l = r * lerp(0.45, 1, sst(0, 0.3, t)) * lerp(1, 0.6, sst(0.75, 1, t)); return bun.clone().addScaledVector(e, Math.cos(a) * l).addScaledVector(f, Math.sin(a) * l).addScaledVector(ax, 0.012 * (i / (n - 1) - 0.4)).toArray(); }); lock(P, 0.021 + rnd() * 0.006, FULL, { nr: 16, tip: 0.55, off: null, from: bun, bend: 0.3, round: 0.35 }); }
  for (const [x, y, z, w, k] of [[0.05, 0.055, 0.0, 0.013], [-0.056, 0.05, 0.004, 0.012], [0.018, 0.07, -0.004, 0.011], [-0.022, 0.066, -0.01, 0.012], [0.038, -0.05, -0.006, 0.011], [-0.034, -0.052, -0.004, 0.012]].map((l, k) => [...l, k])) lock([[bun.x + x * 0.35, bun.y + y * 0.35, bun.z - 0.012], [bun.x + x * 0.75, bun.y + y * 0.75, bun.z - 0.018], [bun.x + x, bun.y + y - 0.002, bun.z + z], [bun.x + x * 1.14, bun.y + y * 1.0 - 0.012, bun.z + z + 0.012]], w * 0.8, some(k % 2 ? THIN : FULL, k % 4), { nr: 10, tip: 0.8, off: null, from: bun, across: [-y, x, 0] });

  for (const s of [1, -1]) {
    // The longer pieces, from the parting out over the temples, down to the cheekbones.
    const inner = [[0.004, 1.946, 0.058], [0.021, 1.925, 0.108], [0.04, 1.882, 0.12], [0.059, 1.836, 0.106], [0.076, 1.796, 0.082], [0.087, 1.768, 0.066]], outer = [[0.003, 1.952, 0.02], [0.05, 1.935, 0.045], [0.084, 1.885, 0.036], [0.095, 1.838, 0.026], [0.0975, 1.8, 0.018], [0.0985, 1.782, 0.012]];
    drape(mirror(s, inner), mirror(s, outer), BRUSHED, { off: 0.004, u0: s > 0 ? 0.1 : 1.2, u1: s > 0 ? 1.1 : 2.2, nc: 8 });
    drape(mirror(s, inner.map(([x, y, z], i) => [x + 0.001, y - (i > 3 ? 0.006 : 0), z + 0.002])), mirror(s, outer.map(([x, y, z], i) => [lerp(x, inner[i][0], 0.35), lerp(y, inner[i][1], 0.35) - (i > 3 ? 0.004 : 0), lerp(z, inner[i][2], 0.35)])), FULL, { off: 0.0075, nc: 6 });
    lock(mirror(s, [[0.006, 1.944, 0.075], [0.021, 1.92, 0.116], [0.035, 1.878, 0.126], [0.053, 1.833, 0.114], [0.068, 1.798, 0.094], [0.078, 1.776, 0.08]]), 0.011, some(FULL, 1, 2), { off: 0.006, nr: 14, under: 0.15 });
    lock(mirror(s, [[0.004, 1.945, 0.07], [0.018, 1.923, 0.114], [0.031, 1.88, 0.127], [0.045, 1.842, 0.12], [0.056, 1.816, 0.108]]), 0.007, some(THIN, 2), { off: 0.0055, nr: 12, under: 0.15 });
    // Loose locks: one in front of the ear down to the jaw, a shorter one that turns out, a thin one behind the ear.
    for (const [k, w, pts] of [
      [0, 0.0115, [[0.074, 1.9, 0.052], [0.0885, 1.85, 0.057], [0.092, 1.795, 0.06], [0.087, 1.75, 0.064], [0.075, 1.712, 0.071], [0.063, 1.692, 0.075]]], [2, 0.0105, [[0.075, 1.9, 0.046], [0.0905, 1.85, 0.05], [0.0945, 1.795, 0.052], [0.091, 1.755, 0.055], [0.082, 1.725, 0.06], [0.075, 1.709, 0.063]]],
      [5, 0.013, [[0.074, 1.895, 0.05], [0.091, 1.848, 0.054], [0.0965, 1.8, 0.056], [0.0945, 1.758, 0.058], [0.0885, 1.722, 0.06], [0.087, 1.695, 0.06]]], [1, 0.0095, [[0.078, 1.89, 0.036], [0.095, 1.84, 0.038], [0.0995, 1.795, 0.04], [0.096, 1.765, 0.042], [0.09, 1.742, 0.044], [0.0915, 1.728, 0.04]]],
      [7, 0.011, [[0.08, 1.88, 0.026], [0.097, 1.832, 0.027], [0.101, 1.788, 0.03], [0.097, 1.752, 0.032], [0.093, 1.728, 0.034], [0.097, 1.712, 0.03]]], [4, 0.009, [[0.074, 1.8, -0.03], [0.077, 1.765, -0.026], [0.07, 1.735, -0.02], [0.066, 1.705, -0.02]]]])
      lock(mirror(s, pts.map(([x, y, z], i) => [x + (rnd() - 0.5) * 0.003 * i / 5, y, z + (rnd() - 0.5) * 0.004 * i / 5])), w, some(k > 3 ? THIN : FULL, k % 4), { off: 0.0035 + 0.0008 * k, across: [0.5 * s, 0, -1], tip: 0.8, nr: 18, bend: 0.12, under: 0.25 });
  }
  // Thin bangs that let the brow show through: wisps of different lengths that lean apart and sometimes cross.
  for (let k = 0; k < 17; k++) {
    const f = (k + 0.5) / 17 * 2 - 1 + (rnd() - 0.5) * 0.12, wisp = k % 3 === 1, x0 = f * 0.034, x1 = f * 0.05 + (rnd() - 0.5) * 0.009, y1 = lerp(1.8125, 1.822, rnd()) + 0.004 * f * f + (wisp ? 0.004 : 0), sway = 0.004 * f + (rnd() - 0.5) * 0.005;
    lock([[x0 * 0.35, 1.943, 0.072], [x0 * 0.75, 1.93, 0.102], [lerp(x0, x1, 0.32), 1.9, 0.121], [lerp(x0, x1, 0.62) + sway, 1.862, 0.127], [lerp(x0, x1, 0.9) + sway * 0.7, 1.835, 0.127], [x1 - sway * 0.4, y1, 0.125]], wisp ? 0.009 : 0.0055 + rnd() * 0.0035, some(wisp ? THIN : FULL, k % 4), { off: 0.004 + 0.0025 * rnd(), tip: 0.9, nr: 16, across: [1, 0, 0], bend: 0.1, under: 0.12 });
  }
}
