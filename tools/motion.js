// Turns motion-capture recordings (BVH, 120 fps) into assets/motion.js.
//   node tools/motion.js <folder of .bvh files> [--info]
// Recordings: Carnegie Mellon University Graphics Lab Motion Capture Database, mocap.cs.cmu.edu.
// The database was created with funding from NSF EIA-0196217. The .bvh files are not kept here.
const fs = require('fs'), path = require('path');
const T = global.THREE = require('../vendor/three.min.js'), R = require('../js/rig.js'), O = R.OFF;
const { clips } = require('./motion-clips.js');
const FIELDS = O.curl, HZ = 30; // hands get their curl from the game
const V = (x, y, z) => new T.Vector3(x, y, z);

function load(file) {
  const t = fs.readFileSync(file, 'latin1').split(/\s+/), J = [], st = []; let i = 0, cur = null;
  while (t[i] !== 'MOTION') {
    const w = t[i++];
    if (w === 'ROOT' || w === 'JOINT') { const n = { name: t[i++], par: cur, off: null, ch: [] }; J.push(n); st.push(cur); cur = n; }
    else if (w === 'End') { i++; const n = { name: cur.name + 'End', par: cur, ch: [] }; J.push(n); st.push(cur); cur = n; }
    else if (w === 'OFFSET') { cur.off = V(+t[i], +t[i + 1], +t[i + 2]); i += 3; }
    else if (w === 'CHANNELS') { const n = +t[i++]; cur.ch = t.slice(i, i + n); i += n; }
    else if (w === '}') cur = st.pop();
  }
  i++; const n = +t[i + 1]; i += 2; while (!/^\.?\d/.test(t[i])) i++; const dt = +t[i++], nc = J.reduce((a, j) => a + j.ch.length, 0), fr = [];
  for (let k = 0; k < n; k++) { fr.push(Float64Array.from(t.slice(i, i + nc), Number)); i += nc; }
  return { J, fr, dt };
}
const AX = { X: V(1, 0, 0), Y: V(0, 1, 0), Z: V(0, 0, 1) };
function joints(b, f) {
  const d = b.fr[f], out = {}, q = new T.Quaternion(); let c = 0;
  for (const j of b.J) {
    const p = j.off.clone(), r = new T.Quaternion();
    for (const h of j.ch) { const v = d[c++]; if (h[1] === 'p') p[h[0].toLowerCase()] += v; else r.multiply(q.clone().setFromAxisAngle(AX[h[0]], v * Math.PI / 180)); }
    const P = j.par && out[j.par.name]; if (P) { p.applyQuaternion(P.q).add(P.p); r.premultiply(P.q); }
    out[j.name] = { p, q: r };
  }
  return out;
}

// One recorded body to one of our poses, scaled so that legs and arms keep their bend.
function convert(s, k, ka) {
  const p = R.pose(), put = (n, v) => { p[O[n]] = v.x; p[O[n] + 1] = v.y; p[O[n] + 2] = v.z; }, at = (n, x, y, z) => V(x, y, z).applyQuaternion(s[n].q);
  const hipL = s.LeftUpLeg.p, hipR = s.RightUpLeg.p, hip = hipL.clone().sub(hipR).normalize(), shL = s.LeftArm.p, shR = s.RightArm.p, sho = shL.clone().sub(shR).normalize();
  const mid = hipL.clone().add(hipR).multiplyScalar(0.5), top = shL.clone().add(shR).multiplyScalar(0.5), up = top.clone().sub(mid).normalize();
  const hup = V(0, 1, 0).add(up).addScaledVector(hip, -hip.y - up.dot(hip)).normalize(), pel = mid.clone().multiplyScalar(k).addScaledVector(hup, 0.045);
  put('pel', pel); put('neck', up.clone().multiplyScalar(R.LEN.neck)); put('sho', sho); put('hip', hip); put('hd', at('Head', 0, 0, 1)); put('hu', at('Head', 0, 1, 0));
  const sh = sho.clone().addScaledVector(up, -sho.dot(up)).normalize(), fw = V().crossVectors(sh, up).normalize();
  for (const [c, n, q] of [['L', 'Left', 1], ['R', 'Right', -1]]) {
    const a = s[n + 'Arm'].p, e = s[n + 'ForeArm'].p, h = s[n + 'Hand'].p, d = h.clone().sub(a).multiplyScalar(ka);
    const sj = up.clone().multiplyScalar(0.9 * R.LEN.neck).addScaledVector(fw, -0.005).addScaledVector(sho, q * 0.205), t = sj.clone().add(d), lift = Math.max(0, Math.min(1, (t.y - sj.y) / 0.5));
    put(`a${c}t`, t.addScaledVector(up, 0.06 * lift).addScaledVector(sho, -q * 0.03 * lift));
    const u = h.clone().sub(a).normalize(), po = e.clone().sub(a); po.addScaledVector(u, -po.dot(u)); put(`a${c}p`, po.normalize());
    put(`a${c}n`, at(n + 'Hand', 0, -1, 0)); put(`a${c}d`, at(n + 'Hand', q, 0, 0));
    const H = s[n + 'UpLeg'].p, K = s[n + 'Leg'].p, F = s[n + 'Foot'].p, j = pel.clone().addScaledVector(hup, -0.045).addScaledVector(hip, q * 0.1);
    put(`l${c}t`, F.clone().sub(H).multiplyScalar(k).add(j)); const lu = F.clone().sub(H).normalize(), kp = K.clone().sub(H); kp.addScaledVector(lu, -kp.dot(lu)); if (kp.length() < 0.12) kp.copy(at(n + 'UpLeg', 0, 0, 1));
    put(`l${c}p`, kp.normalize()); put(`l${c}d`, at(n + 'Foot', 0, 0, 1));
  }
  return p;
}
// The two ends of a foot that touch the ground, from an ankle and the way the foot points.
const sole = (p, c, f) => { const t = O[`l${c}t`], d = V(p[O[`l${c}d`]], p[O[`l${c}d`] + 1], p[O[`l${c}d`] + 2]).normalize(), u = V(0, 1, 0).addScaledVector(d, -d.y).normalize(); return V(p[t], p[t + 1], p[t + 2]).addScaledVector(d, f).addScaledVector(u, -0.085); };
const gauss = (a, sec, hz) => { const s = sec * hz, n = Math.ceil(s * 2.6), w = []; for (let i = -n; i <= n; i++) w.push(Math.exp(-i * i / (2 * s * s))); const N = a.length, at = i => i < 0 ? 2 * a[0] - a[Math.min(N - 1, -i)] : i >= N ? 2 * a[N - 1] - a[Math.max(0, 2 * N - 2 - i)] : a[i]; return a.map((_, i) => { let x = 0, z = 0; w.forEach((q, j) => { x += q * at(i + j - n); z += q; }); return x / z; }); };

const dir = process.argv[2], info = process.argv.includes('--info'), files = {}, floors = {};
const find = f => { const sub = f.split('_')[0].padStart(3, '0'); return [path.join(dir, f + '.bvh'), path.join(dir, sub, f + '.bvh')].find(fs.existsSync); };
const rows = [], list = []; let total = 0;
for (const c of clips) {
  const b = files[c.src] || (files[c.src] = load(find(c.src))), len = n => b.J.find(j => j.name === n).off.length(), sum = (...a) => a.reduce((x, n) => x + len('Left' + n) + len('Right' + n), 0) / 2;
  const k = 0.94 / sum('Leg', 'Foot'), ka = 0.625 / sum('ForeArm', 'Hand'), step = Math.round(1 / 60 / b.dt);
  if (floors[c.src] === undefined) { const y = []; for (let f = 1; f < b.fr.length; f += 8) { const p = convert(joints(b, f), k, ka); y.push(Math.min(...['L', 'R'].flatMap(q => [sole(p, q, 0.15).y, sole(p, q, -0.06).y]))); } y.sort((x, z) => x - z); floors[c.src] = y[Math.floor(y.length * 0.12)] - 0.012; }
  let F = []; for (let f = Math.max(1, Math.round((c.from || 0) / b.dt)); f < Math.min(b.fr.length, Math.round((c.to || 999) / b.dt)); f += step) { const p = convert(joints(b, f), k, ka); for (const q of ['pel', 'lLt', 'lRt']) p[O[q] + 1] -= floors[c.src] + (c.floor || 0); F.push(p); }
  F = F.map((p, i) => { const a = F[Math.max(0, i - 1)], z = F[Math.min(F.length - 1, i + 1)]; return p.map((x, j) => x * 0.5 + (a[j] + z[j]) * 0.25); }); // take the shiver out
  // The root: where the body is over the ground and which way it faces, without the sway of each step.
  let last = 0; const yaw = gauss(F.map(p => { let y = Math.atan2(-p[O.hip + 2] - p[O.sho + 2], p[O.hip] + p[O.sho]); while (y - last > Math.PI) y -= 2 * Math.PI; while (y - last < -Math.PI) y += 2 * Math.PI; return last = y; }), c.turn || 0.12, 60);
  const X = gauss(F.map(p => p[O.pel]), c.sway || 0.18, 60), Z = gauss(F.map(p => p[O.pel + 2]), c.sway || 0.18, 60);
  const touch = ['L', 'R'].map(q => { const s = F.map(p => sole(p, q, 0.15)), on = s.map((a, i) => { const m = s[Math.max(0, i - 1)], n = s[Math.min(s.length - 1, i + 1)], v = m.distanceTo(n) * 30; return a.y < 0.07 && v < 0.75 ? 1 : 0; }); for (let i = 0; i < on.length;) { let j = i; while (j < on.length && on[j] === on[i]) j++; if (on[i] && j - i < 4 && i && j < on.length) for (let m = i; m < j; m++) on[m] = 0; i = j; } return on; });
  const air = gauss(F.map(p => Math.max(0, Math.min(...['L', 'R'].flatMap(q => [sole(p, q, 0.15).y, sole(p, q, -0.06).y])) - 0.03)), 0.02, 60);
  const start = rows.length; let work = [0, 0];
  F.forEach((p, i) => {
    if (i % 2) return; const cy = Math.cos(yaw[i]), sy = Math.sin(yaw[i]), row = [(X[i] - X[0]) * 1000, (Z[i] - Z[0]) * 1000, (yaw[i] - Math.round(yaw[0] / (2 * Math.PI)) * 2 * Math.PI) * 1000, air[i] * 8000, touch[0][i] | touch[1][i] << 1], h = c.jump ? air[i] : 0;
    for (let o = 0; o < FIELDS; o += 3) { let x = p[o], y = p[o + 1], z = p[o + 2]; if (o === O.pel || o === O.lLt || o === O.lRt) { x -= X[i]; z -= Z[i]; y -= h; } row.push((x * cy - z * sy) * 8000, y * 8000, (x * sy + z * cy) * 8000); }
    rows.push(row.map(x => { const v = Math.round(x); if (Math.abs(v) > 32767) throw Error('out of range in ' + c.name + ' ' + v); return v; }));
  });
  const n = rows.length - start, col = (q, w) => { let s = 0; for (let i = start + 1; i < rows.length; i++) s += Math.abs(rows[i][5 + O[q] + w] - rows[i - 1][5 + O[q] + w]); return s / 8000 / (n / HZ); };
  list.push({ name: c.name, tags: c.tags || '', hand: c.hand || 0, start, n }); total += n / HZ;
  if (info) { const Q = i => rows[start + Math.min(n - 1, Math.round(i * HZ))], out = []; for (let t = 0; t < n / HZ; t += c.info || Math.max(0.1, n / HZ / 12)) { const a = Q(Math.max(0, t - 0.05)), z = Q(t + 0.05), y = Q(t)[2] / 1000, vx = (z[0] - a[0]) / 100, vz = (z[1] - a[1]) / 100; out.push(`${t.toFixed(1)}:${(vx * Math.cos(y) - vz * Math.sin(y)).toFixed(1)},${(vx * Math.sin(y) + vz * Math.cos(y)).toFixed(1)}/${y.toFixed(1)}/${(Q(t)[5 + O.pel + 1] / 80).toFixed(0)}${Q(t)[3] > 200 ? '^' + (Q(t)[3] / 80).toFixed(0) : ''}`); }
    console.log(c.name.padEnd(10), c.src, c.tags || '-', (n / HZ).toFixed(1) + 's', 'hand travel L', col('aLt', 1).toFixed(1), 'R', col('aRt', 1).toFixed(1), out.join(' ')); }
}
const W = rows[0].length, data = new Int16Array(rows.length * W); rows.forEach((r, i) => data.set(r, i * W));
const text = `// Recorded movement for the players, made by tools/motion.js. Do not edit.
// The data used in this project was obtained from mocap.cs.cmu.edu.
// The database was created with funding from NSF EIA-0196217.
(window.SH = window.SH || {}).motionData = {"hz":${HZ},"width":${W},"clips":${JSON.stringify(list)},
"data":"${Buffer.from(data.buffer).toString('base64')}"};
`;
fs.writeFileSync(path.join(__dirname, '../assets/motion.js'), text);
console.log(`${clips.length} clips, ${total.toFixed(0)} s, ${(text.length / 1e6).toFixed(2)} MB`);
