// Sculpts every character and writes assets/models/*.js, using all CPU cores.
//   node tools/bake.js [name ...]
// assets/models/lite holds the same characters with fewer triangles, for phones.
// Parts that have not changed since the last run come from a cache.
const { Worker, isMainThread, parentPort } = require('node:worker_threads');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { createHash } = require('node:crypto');
const { V, mesh, occlusion, box } = require('./sdf.js');
const { sculpt } = require('./sculpt.js'), simplify = require('./simplify.js');
const cast = require('./cast.js'), LITE = 0.42, SHADE = 0.11; // how much of the detail phones and shadows get

const root = path.join(__dirname, '..'), cache = process.env.BAKE_CACHE || path.join(os.tmpdir(), 'street-hoops-bake');
const files = { tempo: [['tempo', cast.tempo]], brick: [['brick', cast.brick]], ...Object.fromEntries(['sky', 'moose', 'dime', 'rain'].map(n => [n, [[n, cast[n]]]])), crowd: cast.crowd.map((c, i) => ['fan' + i, c, true]) };
const all = Object.values(files).flat(), spec = n => { const c = all.find(a => a[0] === n); return sculpt(c[1], c[2]); };

// One part -> welded, weighted, quantised triangles, three times over: as sculpted,
// a lighter copy for phones, and a rough one that is only ever seen as a shadow.
function bakePart(S, i) {
  const o = S.parts[i], solids = S.parts.filter(p => p.f && !p.noAO).map(p => ({ f: p.f, lo: p.box.min, hi: p.box.max })), size = o.box ? o.box.max.clone().sub(o.box.min).length() : 0;
  const cut = h => {
    const g = o.geo || mesh(o.f, o.box.min, o.box.max, h); if (!o.covers || !o.covers.length) return g; // drop skin and cloth nobody can see
    const deep = Array.from({ length: g.P.length / 3 }, (_, k) => o.covers.some(c => c && c.f(g.P[k * 3], g.P[k * 3 + 1], g.P[k * 3 + 2]) < -o.hide)), idx = g.idx, keep = []; for (let t = 0; t < idx.length; t += 3) if (!(deep[idx[t]] && deep[idx[t + 1]] && deep[idx[t + 2]])) keep.push(idx[t], idx[t + 1], idx[t + 2]); return { P: g.P, N: g.N, L: g.L, idx: keep };
  };
  const thin = (g, part, reach, tuck, shrink) => { // thin out the flat areas, then settle what is left back onto the true surface
    const idx = g.idx, pts = Array.from({ length: g.P.length / 3 }, (_, k) => V(g.P[k * 3], g.P[k * 3 + 1], g.P[k * 3 + 2])), nor = pts.map((_, k) => V(g.N[k * 3], g.N[k * 3 + 1], g.N[k * 3 + 2])); if (!o.f || part >= 1) return { g, pts, nor, idx };
    const s = simplify(g.P, idx, idx.length / 3 * part, reach), e = o.h * 0.5;
    for (const v of new Set(s.idx)) { let x = s.P[v * 3], y = s.P[v * 3 + 1], z = s.P[v * 3 + 2]; for (let k = 0; k < 2; k++) { const a = o.f(x + e, y, z) - o.f(x - e, y, z), b = o.f(x, y + e, z) - o.f(x, y - e, z), c = o.f(x, y, z + e) - o.f(x, y, z - e), l = Math.hypot(a, b, c) || 1; if (k) { nor[v].set(a / l, b / l, c / l); break; } const d = Math.max(-o.h * 0.4, Math.min(o.h * 0.4, o.f(x, y, z) / Math.max(0.5, l / (2 * e)))); const under = shrink || (o.covers && o.covers.some(q => q && q.f(x, y, z) < -0.001) ? o.h * tuck : 0) + (o.sink ? o.sink(V(x, y, z)) : 0); x -= a / l * (d + under); y -= b / l * (d + under); z -= c / l * (d + under); pts[v].set(x, y, z); } } // skin under cloth sits a little deeper, or the bigger triangles poke through
    return { g, pts, nor, idx: s.idx };
  };
  const pack = ({ g, pts, nor, idx }, plain) => {
    const map = new Int32Array(pts.length).fill(-1), order = []; for (const v of idx) if (map[v] < 0) { map[v] = order.length; order.push(v); } idx = idx.map(v => map[v]);
    const P = [], N = [], L = [], C = [], J = [], X = []; for (const v of order) { P.push(...pts[v]); N.push(...nor[v]); }
    const A = plain ? [] : occlusion(P, N, solids);
    order.forEach((v, k) => {
      const p = pts[v]; if (!plain) { const l = g.L ? V(g.L[v * 3], g.L[v * 3 + 1], g.L[v * 3 + 2]) : o.loc ? o.loc(p) : p; L.push(l.x, l.y, l.z); C.push(...o.tint(p, l)); if (o.light) A[k] = Math.max(A[k], o.light(p)); if (o.dark && o.dark(p, nor[v])) A[k] = 0; }
      const m = new Map(); for (const [b, w] of o.weights(p)) if (w > 0) m.set(b, (m.get(b) || 0) + w);
      const top = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4), s = top.reduce((t, w) => t + w[1], 0); const left = 255, q = top.map(w => Math.round(w[1] / s * 255)); q[0] += left - q.reduce((a, b) => a + b, 0);
      for (let j = 0; j < 4; j++) { J.push(top[j] ? top[j][0] : 0); X.push(q[j] || 0); }
    });
    return { group: o.group, name: o.name, P, N, L, C, A, J, X, idx };
  };
  const keep = o.keep || 0.36, g = cut(o.h), solid = o.f && o.group !== 'head1' && size > 0.12 && !/piping|band|eyes|mouth/.test(o.name);
  return { full: pack(thin(g, keep, o.h * 4, 0.6)), lite: pack(thin(o.geoLite || g, o.lite || keep * LITE, o.h * 7, 1)), shade: solid ? pack(thin(cut(o.h * 2.5), SHADE, 0.09, 0, 0.006), true) : null };
}

if (!isMainThread) {
  const memo = {}; parentPort.on('message', ({ n, i, file }) => { const S = memo[n] || (memo[n] = spec(n)); fs.writeFileSync(file, JSON.stringify(bakePart(S, i))); parentPort.postMessage(1); });
} else {
  const t0 = Date.now(), want = process.argv.slice(2), names = Object.keys(files).filter(f => !want.length || want.includes(f)); fs.mkdirSync(cache, { recursive: true });
  const src = ['sdf.js', 'sculpt.js', 'simplify.js', 'bake.js', '../js/rig.js'].map(f => fs.readFileSync(path.join(__dirname, f), 'utf8')).join(''), jobs = [], specs = {};
  for (const f of names) for (const [n, c, fan] of files[f]) {
    const S = specs[n] = spec(n), key = createHash('md5').update(src + JSON.stringify(c)).digest('hex').slice(0, 12);
    S.files = S.parts.map((p, i) => path.join(cache, `${n}-${i}-${key}.json`)); S.parts.forEach((p, i) => { if (!fs.existsSync(S.files[i])) { const s = p.f ? p.box.max.clone().sub(p.box.min) : V(); jobs.push({ n, i, file: S.files[i], cost: s.x * s.y * s.z / p.h ** 3 }); } });
  }
  jobs.sort((a, b) => b.cost - a.cost); let live = Math.min(os.cpus().length, jobs.length); if (!live) write();
  for (let k = live; k > 0; k--) { const w = new Worker(__filename), next = () => { const j = jobs.shift(); if (j) return w.postMessage(j); w.terminate(); if (!--live) write(); }; w.on('message', next); w.on('error', e => { console.error(e); process.exit(1); }); next(); }

  function write() {
    fs.mkdirSync(path.join(root, 'assets/models/lite'), { recursive: true });
    for (const kind of ['full', 'lite']) for (const f of names) {
      const out = files[f].map(([n, c]) => {
        const S = specs[n], groups = {}, shade = { P: [], J: [], X: [], idx: [] }; let tris = 0;
        for (const file of S.files) { const all = JSON.parse(fs.readFileSync(file)), p = all[kind], q = all.shade; if (q) { const b = shade.P.length / 3; for (const k of 'PJX') for (const v of q[k]) shade[k].push(v); for (const v of q.idx) shade.idx.push(v + b); } const g = groups[p.group] || (groups[p.group] = { P: [], N: [], L: [], C: [], A: [], J: [], X: [], idx: [] }), b = g.P.length / 3; for (const k of 'PNLCAJX') for (const v of p[k]) g[k].push(v); for (const v of p.idx) g.idx.push(v + b); tris += p.idx.length / 3; if (process.env.VERBOSE) console.log(n, p.name, p.idx.length / 3); }
        const enc = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64'), box3 = a => { const lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9]; a.forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3], v); hi[i % 3] = Math.max(hi[i % 3], v); }); return [lo, hi]; };
        const q16 = (a, [lo, hi]) => enc(Uint16Array.from(a, (v, i) => Math.round((v - lo[i % 3]) / ((hi[i % 3] - lo[i % 3]) || 1) * 65535))), i8 = a => enc(Int8Array.from(a, v => Math.round(Math.max(-1, Math.min(1, v)) * 127))), u8 = a => enc(Uint8Array.from(a, v => Math.round(Math.max(0, Math.min(1, v)) * 255)));
        const G = {}; for (const k in groups) { const g = groups[k], pb = box3(g.P), lb = box3(g.L), m = S.mats[k]; G[k] = { mat: m, n: g.P.length / 3, pb, pos: q16(g.P, pb), nor: i8(g.N), ao: u8(g.A), bone: enc(Uint8Array.from(g.J)), wt: enc(Uint8Array.from(g.X)), idx: enc(g.P.length / 3 > 65535 ? Uint32Array.from(g.idx) : Uint16Array.from(g.idx)) }; if (m.code) { G[k].lb = lb; G[k].loc = q16(g.L, lb); } if (m.tint) G[k].tint = u8(g.C); }
        const sb = box3(shade.P); console.log(kind, n, Object.keys(G).length, 'draws', tris, 'triangles, shadow', shade.idx.length / 3); return { rig: S.rig, groups: G, shade: { n: shade.P.length / 3, pb: sb, pos: q16(shade.P, sb), bone: enc(Uint8Array.from(shade.J)), wt: enc(Uint8Array.from(shade.X)), idx: enc(Uint16Array.from(shade.idx)) } };
      });
      const file = path.join(root, 'assets/models', kind === 'lite' ? 'lite' : '', f + '.js'); fs.writeFileSync(file, `// Generated by tools/bake.js\n(window.SH=window.SH||{}).models=Object.assign(window.SH.models||{},{${f}:${JSON.stringify(f === 'crowd' ? out : out[0])}});\n`); console.log('wrote', path.relative(root, file), (fs.statSync(file).size / 1e6).toFixed(2) + ' MB');
    }
    console.log('done in', ((Date.now() - t0) / 1000).toFixed(1) + 's');
  }
}
