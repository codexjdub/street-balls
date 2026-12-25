// A small sculpting kit. Shapes are signed distance functions (negative inside)
// that blend into each other; mesh() turns the result into triangles.
const T = require('../vendor/three.min.js');
const { sqrt, abs, min, max, floor, ceil } = Math;
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const mix = (a, b, t) => a.clone().lerp(b, t);

const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
const sst = (a, b, x) => { x = (x - a) / (b - a); x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };

const hash = (x, y, z) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647 ^ 0x5bd1e995) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
function noise(x, y, z) {
  const i = floor(x), j = floor(y), k = floor(z); let u = x - i, v = y - j, w = z - k;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const l = (a, b, t) => a + (b - a) * t, row = (b, c) => l(hash(i, j + b, k + c), hash(i + 1, j + b, k + c), u);
  return l(l(row(0, 0), row(1, 0), v), l(row(0, 1), row(1, 1), v), w);
}
const ridge = (x, y, z) => { const n = 1 - abs(2 * noise(x, y, z) - 1); return n * n; };

// Rounded cone from a to b.
const cone = (a, b, ra, rb, bulge = 0) => {
  const ax = a.x, ay = a.y, az = a.z, dx = b.x - ax, dy = b.y - ay, dz = b.z - az, L = dx * dx + dy * dy + dz * dz || 1e-9;
  return (x, y, z) => {
    let t = ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / L; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const p = x - ax - dx * t, q = y - ay - dy * t, r = z - az - dz * t; return sqrt(p * p + q * q + r * r) - (ra + (rb - ra) * t + bulge * 4 * t * (1 - t));
  };
};
const frame = (o, X, Y, Z) => ({
  o, X, Y, Z,
  at: (x, y, z) => o.clone().addScaledVector(X, x).addScaledVector(Y, y).addScaledVector(Z, z),
  loc: p => { const d = p.clone().sub(o); return V(d.dot(X), d.dot(Y), d.dot(Z)); },
});
const frameOf = m => { const X = V(), Y = V(), Z = V(); m.extractBasis(X, Y, Z); return frame(V().setFromMatrixPosition(m), X, Y, Z); };
const aim = (o, dir, hint) => { const Y = dir.clone().normalize(), Z = hint.clone().addScaledVector(Y, -hint.dot(Y)).normalize(); return frame(o, Y.clone().cross(Z).normalize(), Y, Z); };
const inF = (F, f) => { const { o, X, Y, Z } = F; return (x, y, z) => { const a = x - o.x, b = y - o.y, c = z - o.z; return f(a * X.x + b * X.y + c * X.z, a * Y.x + b * Y.y + c * Y.z, a * Z.x + b * Z.y + c * Z.z); }; };
const ell = (F, cx, cy, cz, rx, ry, rz) => inF(F, (x, y, z) => {
  x -= cx; y -= cy; z -= cz;
  const k0 = sqrt(x * x / (rx * rx) + y * y / (ry * ry) + z * z / (rz * rz)), k1 = sqrt(x * x / rx ** 4 + y * y / ry ** 4 + z * z / rz ** 4);
  return k1 < 1e-6 ? -min(rx, ry, rz) : k0 * (k0 - 1) / k1;
});
const rbox = (F, cx, cy, cz, hx, hy, hz, r) => inF(F, (x, y, z) => {
  const a = abs(x - cx) - hx + r, b = abs(y - cy) - hy + r, c = abs(z - cz) - hz + r, p = max(a, 0), q = max(b, 0), s = max(c, 0);
  return sqrt(p * p + q * q + s * s) + min(max(a, b, c), 0) - r;
});
const U = (k, ...f) => (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) d = smin(d, f[i](x, y, z), k); return d; };
const sub = (f, g, k = 0.006) => (x, y, z) => smax(f(x, y, z), -g(x, y, z), k);
const prof = pts => y => {
  if (y <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (y <= pts[i][0]) { const a = pts[i - 1], b = pts[i]; return a[1] + (b[1] - a[1]) * sst(a[0], b[0], y); }
  return pts[pts.length - 1][1];
};
const box = (ps, r) => { const b = new T.Box3().setFromPoints(ps); b.expandByScalar(r); return b; };

// Naive surface nets, with vertices pulled onto the true surface.
function mesh(f, lo, hi, h) {
  const nx = ceil((hi.x - lo.x) / h) + 1, ny = ceil((hi.y - lo.y) / h) + 1, nz = ceil((hi.z - lo.z) / h) + 1, D = new Float32Array(nx * ny * nz), Bk = 4;
  const id = (i, j, k) => i + nx * (j + ny * k), R = Bk * h * 0.9 + 0.012;
  for (let k = 0; k < nz; k += Bk) for (let j = 0; j < ny; j += Bk) for (let i = 0; i < nx; i += Bk) {
    const c = f(lo.x + (i + 1.5) * h, lo.y + (j + 1.5) * h, lo.z + (k + 1.5) * h), far = abs(c) > R * 1.35;
    for (let c2 = k; c2 < min(nz, k + Bk); c2++) for (let b = j; b < min(ny, j + Bk); b++) for (let a = i; a < min(nx, i + Bk); a++) D[id(a, b, c2)] = far ? c : f(lo.x + a * h, lo.y + b * h, lo.z + c2 * h);
  }
  const vi = new Int32Array(nx * ny * nz).fill(-1), P = [], N = [], idx = [], c = new Float32Array(8), e = h * 0.55;
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const G = (x, y, z) => { const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), d = f(x, y, z + e) - f(x, y, z - e), l = sqrt(a * a + b * b + d * d) || 1; return [a / l, b / l, d / l, l / (2 * e)]; };
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0; for (let q = 0; q < 8; q++) { c[q] = D[id(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; if (c[q] < 0) m |= 1 << q; }
    if (m === 0 || m === 255) continue;
    let x = 0, y = 0, z = 0, n = 0;
    for (const [a, b] of E) { if ((c[a] < 0) === (c[b] < 0)) continue; const t = c[a] / (c[a] - c[b]); x += (a & 1) + t * ((b & 1) - (a & 1)); y += (a >> 1 & 1) + t * ((b >> 1 & 1) - (a >> 1 & 1)); z += (a >> 2) + t * ((b >> 2) - (a >> 2)); n++; }
    x = lo.x + (i + x / n) * h; y = lo.y + (j + y / n) * h; z = lo.z + (k + z / n) * h;
    let g = G(x, y, z); const d = max(-h * 0.6, min(h * 0.6, f(x, y, z) / max(0.5, g[3]))); x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; g = G(x, y, z);
    vi[id(i, j, k)] = P.length / 3; P.push(x, y, z); N.push(g[0], g[1], g[2]);
  }
  const quad = (a, b, c1, d, fl) => { if (a < 0 || b < 0 || c1 < 0 || d < 0) return; fl ? idx.push(a, b, c1, a, c1, d) : idx.push(a, c1, b, a, d, c1); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = D[id(i, j, k)] < 0;
    if (s !== D[id(i + 1, j, k)] < 0) quad(vi[id(i, j - 1, k - 1)], vi[id(i, j, k - 1)], vi[id(i, j, k)], vi[id(i, j - 1, k)], s);
    if (s !== D[id(i, j + 1, k)] < 0) quad(vi[id(i - 1, j, k - 1)], vi[id(i - 1, j, k)], vi[id(i, j, k)], vi[id(i, j, k - 1)], s);
    if (s !== D[id(i, j, k + 1)] < 0) quad(vi[id(i - 1, j - 1, k)], vi[id(i, j - 1, k)], vi[id(i, j, k)], vi[id(i - 1, j, k)], s);
  }
  return { P, N, idx };
}
// How boxed-in each point is by everything nearby, 1 = open.
function occlusion(P, N, all) {
  const A = [], hs = [0.012, 0.03, 0.065, 0.12, 0.2], w = [0.2, 0.24, 0.24, 0.18, 0.14];
  for (let i = 0; i < P.length; i += 3) {
    let o = 0;
    for (let s = 0; s < 5; s++) {
      const h = hs[s], x = P[i] + N[i] * h, y = P[i + 1] + N[i + 1] * h, z = P[i + 2] + N[i + 2] * h; let d = 9;
      for (const q of all) { if (x < q.lo.x - h || y < q.lo.y - h || z < q.lo.z - h || x > q.hi.x + h || y > q.hi.y + h || z > q.hi.z + h) continue; const v = q.f(x, y, z); if (v < d) d = v; }
      o += w[s] * max(0, min(1, 1 - d / h));
    }
    A.push(max(0, 1 - o));
  }
  return A;
}
module.exports = { T, V, mix, smin, smax, sst, noise, ridge, cone, frame, frameOf, aim, inF, ell, rbox, U, sub, prof, box, mesh, occlusion };
