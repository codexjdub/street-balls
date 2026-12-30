// Shaping for a player whose clothes are tight and whose head was borrowed for bare shoulders: used by bake.mjs.
import * as T from 'three'; import { person, R, V, sst } from './person.mjs'; const B = R.B;
export const copy = q => ({ ...q, p: q.p.clone(), n: q.n.clone(), w: new Map(q.w) }), mid = (a, b, k) => { const w = new Map(); for (const [m, q] of [[a.w, 1 - k], [b.w, k]]) for (const [i, x] of m) w.set(i, (w.get(i) || 0) + x * q); return { p: a.p.clone().lerp(b.p, k), n: a.n.clone().lerp(b.n, k).normalize(), u: a.u + (b.u - a.u) * k, v: a.v + (b.v - a.v) * k, w }; };
const at4 = q => q.p.toArray().map(v => v.toFixed(4)).join(), pair = (a, b) => { const ka = at4(a), kb = at4(b); return ka < kb ? ka + '|' + kb : kb + '|' + ka; }, lerp = (a, b, k) => a + (b - a) * k;

// Tells the trousers from the shirt on a body whose picture has the trousers in its lower half.
export function sort(tris) { for (const t of tris) if (t.kind === 'body' && t.part !== 'hand') { const u = t.v.map(q => q.u), d = t.v.map(q => 1 - q.v), y = t.v[0].y0; if (Math.min(...d) > 0.51 && (Math.max(...u) < 0.327 || Math.min(...u) > 0.673) && y < 1.2) { t.part = 'leg'; t.low = true; } else if (Math.max(...d) < 0.32 && y < 0.35) t.part = 'shoe'; else t.part = 'top'; } }

// Tight trousers: each point moves onto the leg of somebody with bare legs, plus the thickness of the cloth. Gives back the bare legs.
export function slim(tris, lib, o, isLeg, axis) {
  const leg = person(lib, o.slim, o).tris.filter(t => t.kind === 'body' && t.v.every(q => q.p.y < 1.06 && q.p.y > 0.03)), ray = new T.Ray(), hit = V(), done = new Map();
  for (const t of tris) if (t.kind === 'body' && isLeg(t)) for (const q of t.v) {
    const id = q.p.toArray().map(v => v.toFixed(5)).join(), y = q.p.y, k = 1 - sst(0.85, 0.95, y); if (k <= 0) continue; let r = done.get(id);
    if (!r) {
      const s = q.p.x > 0 ? 1 : -1, a = axis(s, y), d = V(q.p.x - a.x, 0, q.p.z - a.z), len = d.length(); d.normalize(); let far = 0, nn; ray.set(V(a.x, Math.max(y, 0.1), a.z), d);
      for (const m of leg) { if (m.v.every(p => p.p.x * s <= 0)) continue; if (ray.intersectTriangle(m.v[0].p, m.v[1].p, m.v[2].p, false, hit) && hit.distanceTo(ray.origin) > far) { far = hit.distanceTo(ray.origin); nn = T.Triangle.getInterpolation(hit, m.v[0].p, m.v[1].p, m.v[2].p, m.v[0].n, m.v[1].n, m.v[2].n, V()).normalize(); } }
      far = far && far < 0.2 ? far + 0.005 : len; if (y < 0.13) far = Math.min(far, 0.05); r = V(a.x, y, a.z).addScaledVector(d, len + (far - len) * k); r.nn = nn; done.set(id, r);
    }
    q.p.copy(r); if (r.nn && y > 0.13) q.n.lerp(r.nn, k).normalize();
  }
  return leg;
}

// Full thighs grow outwards more than towards each other.
export function thighs(list, h, o) {
  const k = Math.abs(h.x), less = Math.min(0.34, (o.thigh - 1.28) * 1.05);
  for (const t of list) for (const q of t.v) { const L = (q.w.get(B.thighL) || 0) + (q.w.get(B.calfL) || 0), R = (q.w.get(B.thighR) || 0) + (q.w.get(B.calfR) || 0), m = (L > R ? 1 : -1) * Math.sign(h.x), x = q.p.x * m, c = k * 1.02; if (Math.abs(L - R) > 0.3 && x < c) q.p.x = m * (c - (c - x) * (1 - less * sst(0.45, 0.6, q.p.y) * (1 - sst(0.79, 0.92, q.p.y)))); }
}

// Shoulders and straps in one soft light: every point there takes the average direction of the skin and cloth around it, so the small ledges between them don't catch the sun.
export function calm(tris, reach = 0.016) {
  const at = q => q.p.y > 1.36 && q.p.y < 1.68 && Math.abs(q.p.x) < 0.25, near = tris.filter(t => t.part !== 'hand' && t.part !== 'leg' && t.v.some(at)), a = V(), b = V(), done = new Map(), now = [];
  const flat = near.map(t => { const n = a.copy(t.v[1].p).sub(t.v[0].p).cross(b.copy(t.v[2].p).sub(t.v[0].p)).clone(), m = V(); for (const q of t.v) m.add(q.n); if (n.dot(m) < 0) n.negate(); return { n, up: (Math.hypot(n.x, n.z) / (n.length() || 1)) ** 6, v: t.v.map(q => q.p) }; }); // up: a ledge that lies flat counts for little at the neckline
  const tri = new T.Triangle(), c = V();
  for (const t of near) for (const q of t.v) if (at(q)) { const k = at4(q); let n = done.get(k); if (!n) { n = V(); const low = q.p.y < 1.54 && Math.abs(q.p.x) < 0.13; for (const f of flat) { if (Math.abs(f.v[0].y - q.p.y) > 0.2) continue; tri.set(...f.v); const d = tri.closestPointToPoint(q.p, c).distanceTo(q.p); if (d < reach) n.addScaledVector(f.n, (1 - d / reach) * (low ? f.up : 1)); } done.set(k, n.normalize()); } now.push([q, n]); }
  for (const [q, n] of now) if (n.lengthSq() > 0.5) q.n.copy(n);
}

// A fuller chest and nothing else: the front of the ribcage swells smoothly.
export function chest(body, heads, by) {
  let top = null; for (const t of body) if (t.part === 'top') for (const q of t.v) if (q.p.y > 1.3 && q.p.y < 1.56 && Math.abs(q.p.x) < 0.14 && (!top || q.p.z > top.z)) top = q.p.clone();
  const y0 = top.y - 0.012, x0 = Math.abs(top.x) * 0.95, sy = 0.068, sx = 0.062, e = 0.004, seen = new Set(), f = (x, y) => Math.exp(-(((y - y0) / (y > y0 ? sy * 1.05 : sy)) ** 2)) * Math.min(1, Math.exp(-(((x - x0) / sx) ** 2)) + Math.exp(-(((x + x0) / sx) ** 2)));
  for (const t of [...body, ...heads]) if (t.part !== 'hand' && t.part !== 'leg') for (const q of t.v) {
    if (seen.has(q) || q.p.y > 1.64 || q.p.y < 1.15 || Math.abs(q.p.x) > 0.19) continue; seen.add(q);
    const front = sst(top.z - 0.17, top.z - 0.05, q.p.z), { x, y } = q.p, w = f(x, y) * front, gx = (f(x + e, y) - f(x - e, y)) / (2 * e) * front, gy = (f(x, y + e) - f(x, y - e)) / (2 * e) * front;
    q.p.z += by * w; q.p.x += Math.sign(x) * by * 0.3 * w * sst(0.03, 0.09, Math.abs(x)); q.n.x -= by * gx * Math.max(0, q.n.z); q.n.y -= by * gy * Math.max(0, q.n.z); q.n.normalize();
  }
}

// Fuller cheeks and jaw.
export function cheeks(heads, by) { for (const t of heads) for (const q of t.v) { const k = Math.exp(-(((q.p.y - 1.768) / 0.042) ** 2)), side = sst(0.012, 0.05, Math.abs(q.p.x)); q.p.x *= 1 + by * k * side; q.p.z += 0.05 * by * k * side * sst(0.02, 0.09, q.p.z); q.p.y -= 0.03 * by * sst(0.035, 0, Math.abs(q.p.y - 1.725)); } }

// A borrowed head on bare shoulders: the edge of its neck is sewn to the edge of the body, all the way round, with a strip that has its own place on the body's picture.
export function sew(heads, body, z0, bare) {
  const turn = q => Math.atan2(q.p.x, q.p.z - z0), loop = list => { // the open edge round the neck, starting at the front
    const E = new Map(); for (const t of list) for (let i = 0; i < 3; i++) { const a = t.v[i], b = t.v[(i + 1) % 3], k = pair(a, b); E.set(k, E.has(k) ? null : [a, b]); }
    const next = new Map(); for (const e of E.values()) if (e && e[0].p.y > 1.3 && e[0].p.y < 1.72) for (const [a, b] of [e, [e[1], e[0]]]) (next.get(at4(a)) || next.set(at4(a), { q: a, to: [] }).get(at4(a))).to.push(at4(b));
    let k = [...next.keys()].sort((a, b) => Math.abs(turn(next.get(a).q)) - Math.abs(turn(next.get(b).q)))[0]; const out = [], seen = new Set(); while (k && !seen.has(k)) { seen.add(k); out.push(next.get(k).q); k = next.get(k).to.find(n => !seen.has(n)); }
    if (turn(out[Math.round(out.length / 4)]) < 0) out.push(out.shift()), out.reverse(); return out; };
  const A = loop(heads), C = loop(body); { let b = 0; C.forEach((q, i) => { if (q.p.distanceTo(A[0].p) < C[b].p.distanceTo(A[0].p)) b = i; }); C.push(...C.splice(0, b)); }
  const along = L => { const s = [0]; for (let i = 1; i <= L.length; i++) s.push(s[i - 1] + L[i % L.length].p.distanceTo(L[i - 1].p)); return s.map(v => v / s[L.length]); }, sa = along(A), sc = along(C), put = (q, s, d) => { const r = copy(q); r.u = 0.345 + 0.31 * s; r.v = 1 - d; return r; };
  { // the light runs on smoothly from the neck
    const near = (q, r) => { let b, d = r; for (const a of A) { const e = a.p.distanceTo(q.p); if (e < d) { d = e; b = a; } } return b && [b, d]; };
    for (const t of body) if (t.part === 'top') for (const q of t.v) if (q.p.y > 1.5) { const h = near(q, 0.03); if (h) q.n.lerp(h[0].n, 1 - h[1] / 0.03).normalize(); } for (const q of C) { const h = near(q, 0.05); if (h) q.n.copy(h[0].n); }
    // The hem of the old neckline lies flat: it takes the light of the cloth around it, or it would show as a bright line.
    const at = new Map(); if (!bare) for (const q of [...body.filter(t => t.part === 'top').flatMap(t => t.v), ...C]) if (q.p.y > 1.34 && q.p.y < 1.62 && q.p.z > 0 && Math.abs(q.p.x) < 0.135) { const k = at4(q); (at.get(k) || at.set(k, { p: q.p, n: V(), all: [] }).get(k)).all.push(q); }
    for (const r of at.values()) for (const q of r.all) r.n.add(q.n); const list = [...at.values()]; for (const r of list) r.n.normalize();
    for (let turn = 0; turn < 3; turn++) { for (const r of list) { r.m = V(); for (const e of list) { const d = e.p.distanceTo(r.p); if (d < 0.035) r.m.addScaledVector(e.n, (1 - d / 0.035) ** 2 * Math.max(0.02, e.n.dot(r.n))); } r.m.normalize(); } for (const r of list) r.n.copy(r.m); }
    for (const r of list) for (const q of r.all) q.n.lerp(r.n, sst(1.34, 1.38, q.p.y) * sst(0, 0.03, q.p.z)).normalize();
  }
  // Of all ways to sew the two edges together, the one with the least cloth.
  const nA = A.length, nC = C.length, size = (a, b, c) => V().crossVectors(b.p.clone().sub(a.p), c.p.clone().sub(a.p)).length() + 0.02 * b.p.distanceTo(c.p), cost = Array.from({ length: nA + 1 }, () => new Float64Array(nC + 1).fill(Infinity)), way = Array.from({ length: nA + 1 }, () => new Int8Array(nC + 1)); cost[0][0] = 0;
  for (let i = 0; i <= nA; i++) for (let k = 0; k <= nC; k++) { if (i) { const c = cost[i - 1][k] + size(A[i - 1], A[i % nA], C[k % nC]); if (c < cost[i][k]) { cost[i][k] = c; way[i][k] = 1; } } if (k) { const c = cost[i][k - 1] + size(C[k - 1], C[k % nC], A[i % nA]); if (c < cost[i][k]) { cost[i][k] = c; way[i][k] = 2; } } }
  const strip = []; for (let i = nA, k = nC; i || k;) { const a = put(A[i % nA], sa[i], 0.823), c = put(C[k % nC], sc[k], 0.862), t = way[i][k] === 1 ? [a, c, put(A[--i], sa[i], 0.823)] : [a, c, put(C[--k], sc[k], 0.862)]; strip.push({ v: t, part: 'top', kind: 'body' }); }
  // Behind the seam runs a narrow band, so that nothing shows through between the two pictures.
  const band = A.map((q, i) => { const out = V().crossVectors(A[(i + 1) % nA].p.clone().sub(A[(i + nA - 1) % nA].p), q.n).normalize().multiplyScalar(0.002); return [1, -1].map(s => { const r = put(q, sa[i], s > 0 ? 0.823 : 0.829); r.p.addScaledVector(out, s).addScaledVector(q.n, -0.001); return r; }); });
  for (let i = 0; i < nA; i++) { const [a, b] = band[i], [c, d] = band[(i + 1) % nA].map(q => copy(q)); if (i === nA - 1) { c.u = 0.655; d.u = 0.655; } strip.push({ v: [a, c, b], part: 'top', kind: 'body' }, { v: [b, c, d], part: 'top', kind: 'body' }); }
  return strip;
}

// A fringe swept to one side: sheets of combed strands from the parting down over the brow.
// The hair picture has five parts from the top: two for the loose hair, two for the hair painted on the scalp, one for the strands.
export function fringe(heads, hair, scalp, M, crown) {
  for (const t of hair) for (const q of t.v) q.v = (3 + 2 * q.v) / 5;
  const red = q => M[Math.min(255, Math.floor((1 - q.v) * 256)) * 256 + Math.min(255, Math.floor(q.u * 256))]; // where the scalp has hair; at its edge a second skin shows the hairline
  for (const t of heads) { const all = t.v.every(red), some = t.v.some(red) || red({ u: (t.v[0].u + t.v[1].u + t.v[2].u) / 3, v: (t.v[0].v + t.v[1].v + t.v[2].v) / 3 }); if (all) scalp.add(t); if (some) hair.push({ ...t, v: t.v.map(v => { const q = copy(v); if (!all) q.p.addScaledVector(q.p.clone().sub(crown).normalize(), 0.0012); q.v = (1 + 2 * Math.min(v.v, 0.99)) / 5; return q; }) }); }
  const c = V(0, 1.862, 0.03), ray = new T.Ray(), hit = V(), nc = 22, nr = 10, skull = d => { ray.set(c, d); let far = 0; for (const t of heads) if (ray.intersectTriangle(t.v[0].p, t.v[1].p, t.v[2].p, false, hit)) far = Math.max(far, hit.distanceTo(c)); return far; };
  const tip = (deg, y) => { const a = deg * Math.PI / 180; return V(Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.1).add(V(0, y - c.y, 0)).normalize(); }, root = (x, y, z) => V(x, y, z).sub(c).normalize();
  // f runs across a sheet, from her right to her left: where a strand starts, where it ends.
  const sheets = [[f => root(0.024 + 0.024 * f, 1.95, lerp(0.052, 0.088, f)), f => tip(lerp(-84, 26, f), lerp(1.79, 1.86, sst(-1, 0.1, 2 * f - 1)))], [f => root(0.034 + 0.024 * f, 1.945, lerp(0.085, 0.05, f)), f => tip(lerp(44, 82, f), lerp(1.868, 1.8, f))]];
  for (const [from, to] of sheets) for (let layer = 0; layer < 2; layer++) {
    const G = []; for (let i = 0; i <= nc; i++) { const f = 0.5 + (i / nc - 0.5) * (layer ? 0.93 : 1), a = from(f), b = to(f), w = a.angleTo(b); G.push(Array.from({ length: nr + 1 }, (_, j) => { const t = j / nr, d = a.clone().multiplyScalar(Math.sin((1 - t) * w)).addScaledVector(b, Math.sin(t * w)).normalize(); return [d, skull(d), t, i / nc]; })); }
    const far = (i, j) => { let m = 0; for (let x = -2; x <= 2; x++) for (let y = -1; y <= 1; y++) m += G[Math.min(nc, Math.max(0, i + x))][Math.min(nr, Math.max(0, j + y))][1]; return Math.max(G[i][j][1], m / 15); };
    const Q = G.map((col, i) => col.map(([d, , t, f], j) => ({ p: c.clone().addScaledVector(d, far(i, j) + (0.001 + 0.012 * sst(0, 0.35, t) - 0.004 * sst(0.6, 1, t)) * (0.6 + 0.4 * Math.sin(f * Math.PI)) + layer * 0.0035 * sst(0, 0.25, t)), n: d.clone(), u: layer ? 1 - f : f, v: ((1 - t) * 0.98 + 0.01) / 5, w: new Map([[B.head, 1]]) })));
    for (let i = 0; i < nc; i++) for (let j = 0; j < nr; j++) for (const v of [[Q[i][j], Q[i][j + 1], Q[i + 1][j]], [Q[i + 1][j], Q[i][j + 1], Q[i + 1][j + 1]]]) hair.push({ part: 'head', kind: 'hair', v: v.map(copy) });
  }
}

// Rounds a mesh off: an edge that bends too much gets a new point on the curve between its ends. Both sides of an edge agree on it. Edges shared with `keep` get none, or a slit would open there.
export function round(tris, keep, bend, least) {
  const N = new Map(), cut = new Map(), out = []; for (const t of tris) for (const q of t.v) (N.get(at4(q)) || N.set(at4(q), V()).get(at4(q))).add(q.n); for (const n of N.values()) n.normalize();
  for (const t of keep) for (let i = 0; i < 3; i++) cut.set(pair(t.v[i], t.v[(i + 1) % 3]), null);
  const edge = (a, b) => { const k = pair(a, b); if (cut.has(k)) return cut.get(k); const na = N.get(at4(a)), nb = N.get(at4(b)), d = b.p.clone().sub(a.p), len = d.length(); let r = null; if (len > least && na.dot(nb) < Math.cos(bend) && na.dot(nb) > -0.2) { const m = a.p.clone().add(b.p).multiplyScalar(0.5), e = na.clone().multiplyScalar(-d.dot(na)).addScaledVector(nb, d.dot(nb)).multiplyScalar(0.125); if (e.length() < len * 0.25) r = m.add(e); } cut.set(k, r); return r; };
  for (const t of tris) {
    const v = t.v, m = [0, 1, 2].map(i => { const p = v[i], q = v[(i + 1) % 3], at = edge(p, q); if (!at) return null; const r = mid(p, q, 0.5); r.p.copy(at); return r; }), n = m.filter(Boolean).length, add = (...c) => out.push({ ...t, v: c.map(copy) });
    if (!n) out.push(t); else if (n === 3) { add(v[0], m[0], m[2]); add(m[0], v[1], m[1]); add(m[2], m[1], v[2]); add(m[0], m[1], m[2]); }
    else { const i = m.findIndex(x => !!x === (n === 1)), p = v[i], q = v[(i + 1) % 3], r = v[(i + 2) % 3]; if (n === 1) { add(p, m[i], r); add(m[i], q, r); } else { const x = m[(i + 1) % 3], y = m[(i + 2) % 3]; add(x, r, y); if (p.p.distanceTo(x.p) < q.p.distanceTo(y.p)) { add(p, q, x); add(p, x, y); } else { add(p, q, y); add(q, x, y); } } }
  }
  return out;
}

// Bare arms: shoulder cap, biceps and triceps stand out from the bone, with the hollow between them, and the forearm swells below the elbow.
export function muscle(list, org, k) {
  const hill = (x, a, w) => Math.exp(-(((x - a) / w) ** 2)), seen = new Set();
  for (const t of list) for (const q of t.v) { if (seen.has(q)) continue; seen.add(q); const c = q.p.x > 0 ? 'L' : 'R', sh = org('arm' + c), el = org('fore' + c), wr = org('hand' + c), up = q.p.distanceTo(sh) + 0.02 < q.p.distanceTo(wr) || q.p.y > el.y;
    const a = up ? sh : el, b = up ? el : wr, d = b.clone().sub(a), l = d.length(); d.normalize(); const s = q.p.clone().sub(a).dot(d), x = s / l, r = q.p.clone().sub(a).addScaledVector(d, -s), n = r.length(); if (n < 1e-4 || x < -0.35 || x > 1.05) continue; const f = r.clone().divideScalar(n), front = f.z, out = f.x * (c === 'L' ? 1 : -1);
    const g = up ? 0.2 * hill(x, 0.12, 0.17) * Math.max(0, 0.35 + 0.65 * out) + 0.24 * hill(x, 0.6, 0.2) * Math.max(0, front) + 0.2 * hill(x, 0.47, 0.22) * Math.max(0, -front) - 0.07 * hill(x, 0.36, 0.07) * Math.max(0, 0.3 + 0.7 * out) - 0.05 * hill(x, 0.97, 0.1) : 0.16 * hill(x, 0.22, 0.2) * (0.6 + 0.4 * Math.max(0, out)) - 0.05 * hill(x, 0.85, 0.15);
    q.p.addScaledVector(f, n * g * k); }
}
// The seam where a sleeve was: a folded edge, and cloth on the inside.
export function armholes(body, sleeves) {
  const key = q => q.p.toArray().map(v => v.toFixed(4)).join(), edge = (a, b) => [key(a), key(b)].sort().join('|'), cut = new Set(sleeves.flatMap(t => [0, 1, 2].map(i => edge(t.v[i], t.v[(i + 1) % 3])))), rim = [], more = [];
  for (const t of body) for (let i = 0; i < 3; i++) if (cut.has(edge(t.v[i], t.v[(i + 1) % 3]))) rim.push([t.v[i], t.v[(i + 1) % 3]]);
  const inside = q => { const r = copy(q); r.p.addScaledVector(q.n, -0.008); r.n.negate(); return r; }, near = q => rim.some(([a]) => a.p.distanceTo(q.p) < 0.09);
  for (const t of body) if (t.v.some(near)) more.push({ ...t, v: [t.v[0], t.v[2], t.v[1]].map(inside), dim: 0.35 });
  for (const [a, b] of rim) { const c = inside(a), d = inside(b); c.n.copy(a.n); d.n.copy(b.n); more.push({ v: [copy(b), copy(a), c], dim: 0.9 }, { v: [copy(b), c, d], dim: 0.9 }); }
  return more;
}

// The long hair of somebody else on her own face. Their hair is partly loose sheets and partly the top of their head, so masks painted from the pictures say which is which: long (theirs), own and tail (hers, pressed flat or taken away).
export function longHair(heads, hair, scalp, them, masks, crown, { from, down }, body) {
  const at = (m, u, v) => m[Math.min(255, Math.max(0, Math.floor((1 - v) * 256))) * 256 + Math.min(255, Math.max(0, Math.floor(u * 256)))], spots = [[.34, .33, .33], [.6, .2, .2], [.2, .6, .2], [.2, .2, .6], [.45, .45, .1], [.1, .45, .45], [.45, .1, .45]];
  const isHair = ({ v: [a, b, c] }, m, no) => spots.reduce((n, [i, j, k]) => n + [no, 1, 0][at(m, a.u * i + b.u * j + c.u * k, a.v * i + b.v * j + c.v * k)], 0) > 0;
  for (const t of heads) if (t.v.every(q => 1 - q.v > 0.58) && isHair(t, masks.tail, -1)) scalp.add(t);
  const done = new Set(); for (const q of heads.flatMap(t => t.v)) if (!done.has(q)) { done.add(q); q.p.lerp(crown, 0.16 * at(masks.own, q.u, q.v) / 255); }
  hair.length = 0; const take = (t, v0) => hair.push({ ...t, v: t.v.map(q => { const r = copy(q); r.v = v0 + q.v * 0.5; return r; }) });
  for (const t of them) if (t.kind === 'hair') take(t, 0.5); else if (t.kind === 'head' && isHair(t, masks.long, 0) && !(t.v.every(q => q.p.y < 1.69) && t.v.some(q => q.p.z > -0.02 && Math.abs(q.p.x) < 0.1))) take(t, 0);
  for (const t of hair) for (const q of t.v) { if (q.p.y > 1.6) q.p.x *= 1.012; if (q.p.y < from) q.p.y = from - (from - q.p.y) * down; }
  const ray = new T.Ray(), hit = V(), back = body.filter(t => t.part === 'top' && t.v.some(q => q.p.y > 1.2 && q.p.z < 0)), high = (x, y) => { ray.set(V(x, y, -1), V(0, 0, 1)); let z = 9; for (const t of back) if (ray.intersectTriangle(t.v[0].p, t.v[1].p, t.v[2].p, false, hit)) z = Math.min(z, hit.z); return z; };
  for (const t of hair) for (const q of t.v) if (q.p.z < 0 && q.p.y < 1.7) q.p.z = Math.min(q.p.z, high(q.p.x, q.p.y) - 0.027); // it lies on her back, not in it
  for (let k = 0; k < 2; k++) { const push = new Map(), key = q => q.p.toArray().map(v => v.toFixed(4)).join(); // nor does a shoulder come through between two points of it
    for (const { v } of hair) if (v.every(q => q.p.z < 0.01 && q.p.y < 1.72)) { let by = 0; for (const [i, j, l] of spots) { const p = V().addScaledVector(v[0].p, i).addScaledVector(v[1].p, j).addScaledVector(v[2].p, l), z = high(p.x, p.y); if (z < 1 && p.z - z < 0.02) by = Math.max(by, p.z - z + 0.007); } if (by) for (const q of v) push.set(key(q), Math.max(by, push.get(key(q)) || 0)); }
    for (const q of hair.flatMap(t => t.v)) q.p.z -= push.get(key(q)) || 0; }
}
// Open edges of a mesh inside a box, as loops, the longest first.
export function loops(list, ok) {
  const E = new Map(); for (const t of list) for (let i = 0; i < 3; i++) { const a = t.v[i], b = t.v[(i + 1) % 3], k = pair(a, b); if (at4(a) !== at4(b)) E.set(k, E.has(k) ? null : [a, b]); }
  const next = new Map(), put = (a, b) => (next.get(at4(a)) || next.set(at4(a), { q: a, to: new Set() }).get(at4(a))).to.add(at4(b)); for (const e of E.values()) if (e && ok(e[0]) && ok(e[1])) { put(...e); put(e[1], e[0]); }
  const out = [], seen = new Set(); for (const s of [...next.keys()].sort((a, b) => next.get(a).to.size - next.get(b).to.size)) { if (seen.has(s)) continue; const l = []; let k = s; while (k && !seen.has(k)) { seen.add(k); l.push(next.get(k).q); k = [...next.get(k).to].find(n => !seen.has(n)); } l.closed = l.length > 2 && next.get(at4(l[l.length - 1])).to.has(at4(l[0])); out.push(l); }
  return out.sort((a, b) => b.length - a.length);
}
// The neck goes further down, so no gap shows inside a wide collar.
export function neckDown(heads, z0, by = 0.07) { const L = loops(heads, q => q.p.y > 1.4 && q.p.y < 1.74)[0]; if (!L) return; const n = L.length, low = L.map(q => { const r = copy(q); r.p.y -= by; r.p.x *= 1.12; r.p.z = z0 + (r.p.z - z0) * 1.12; return r; }), round = L.closed || L[0].p.distanceTo(L[n - 1].p) < 0.03; for (let i = 0; i < (round ? n : n - 1); i++) { const j = (i + 1) % n; for (const v of [[L[i], low[i], L[j]], [L[j], low[i], low[j]]]) { heads.push({ kind: 'head', part: 'top', v: v.map(copy) }, { kind: 'head', part: 'top', v: [v[0], v[2], v[1]].map(copy) }); } } }
