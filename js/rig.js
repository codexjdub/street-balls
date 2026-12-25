// The skeleton. A pose is a flat list of targets (where the hands and feet
// should be, which way the chest faces); solve() turns it into bone matrices.
// The same solver is used by the tool that bakes the models and by the game.
(function (root) {
  const SH = root.SH = root.SH || {};
  const T = root.THREE || require('../vendor/three.min.js');
  const { max, min, sqrt, cos, sin, abs } = Math;

  const FIELDS = ['pel', 'neck', 'sho', 'hip', 'hd', 'hu', 'aLt', 'aLp', 'aLn', 'aLd', 'aRt', 'aRp', 'aRn', 'aRd', 'lLt', 'lLp', 'lLd', 'lRt', 'lRp', 'lRd', 'curl'];
  const OFF = {}; FIELDS.forEach((f, i) => OFF[f] = i * 3);
  const SIZE = FIELDS.length * 3;
  const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'clavL', 'armL', 'foreL', 'handL', 'fingL', 'clavR', 'armR', 'foreR', 'handR', 'fingR', 'thighL', 'calfL', 'footL', 'cuffL', 'thighR', 'calfR', 'footR', 'cuffR', 'hem', 'tail1', 'tail2', 'tail3', 'chain'];
  const B = {}; BONES.forEach((b, i) => B[b] = i);
  const LEN = { neck: 0.56, arm: 0.325, fore: 0.3, thigh: 0.47, calf: 0.47, ankle: 0.105, stand: 0.98 };

  // Standing, arms out and down. Models are sculpted and weighted in this pose.
  const BIND = {
    pel: [0, 1.06, 0], neck: [0, 0.56, 0.02], sho: [1, 0, 0], hip: [1, 0, 0], hd: [0, 0, 1], hu: [0, 1, 0],
    aLt: [0.715, 0.13, 0.03], aLp: [0.1, -0.1, -1], aLn: [-0.5, -0.8, 0.15], aLd: [0, 0, 0],
    aRt: [-0.715, 0.13, 0.03], aRp: [-0.1, -0.1, -1], aRn: [0.5, -0.8, 0.15], aRd: [0, 0, 0],
    lLt: [0.165, 0.105, 0], lLp: [0.12, 0, 1], lLd: [0.16, 0, 1], lRt: [-0.165, 0.105, 0], lRp: [-0.12, 0, 1], lRd: [-0.16, 0, 1],
    curl: [0.25, 0.25, 0],
  };
  function pose(def, base) {
    const p = base ? Float32Array.from(base) : new Float32Array(SIZE);
    if (!base) for (const k in BIND) p.set(BIND[k], OFF[k]);
    for (const k in def) p.set(def[k], OFF[k]);
    return p;
  }

  // Scratch vectors, recycled every solve so playing makes no garbage.
  const pool = Array.from({ length: 400 }, () => new T.Vector3()); let np = 0;
  const v = (x = 0, y = 0, z = 0) => pool[np++].set(x, y, z);
  const get = (p, k) => { const o = OFF[k]; return v(p[o], p[o + 1], p[o + 2]); };
  const flat = (a, n) => a.addScaledVector(n, -a.dot(n));
  const cross = (a, b) => v().crossVectors(a, b);
  const mixv = (a, b, t) => v().lerpVectors(a, b, t);
  // Y along the bone, Z towards the hint.
  const aim = (m, o, dir, hint) => { const y = v().copy(dir).normalize(), z = flat(v().copy(hint), y); if (z.lengthSq() < 1e-8) z.set(y.y, y.z, y.x), flat(z, y); z.normalize(); return m.makeBasis(cross(y, z), y, z).setPosition(o); };
  const basis = (m, x, y, z, o) => m.makeBasis(x, y, z).setPosition(o);

  // rig: { W build width }. out: array of Matrix4, one per bone. extra: { hem, tail }
  function solve(p, rig, out, extra) {
    np = 0; const W = rig.W || 1, L = LEN;
    const pel = get(p, 'pel'), nk = get(p, 'neck'), up = v().copy(nk).normalize(), neck = v().copy(up).multiplyScalar(L.neck).add(pel);
    const shoDir = get(p, 'sho').normalize(), sh = flat(v().copy(shoDir), up).normalize(), fw = cross(sh, up).normalize();
    const hip = get(p, 'hip').normalize(), hup = flat(v(0, 1, 0).add(up), hip).normalize(), hf = cross(hip, hup).normalize();
    const at = (t, f = 0, s = 0) => v().copy(pel).addScaledVector(up, t * L.neck).addScaledVector(fw, f).addScaledVector(sh, s);
    basis(out[B.hips], hip, hup, hf, pel);
    const ms = mixv(hip, sh, 0.5).normalize(), mu = flat(mixv(hup, up, 0.6), ms).normalize(); basis(out[B.spine], ms, mu, cross(ms, mu), at(0.25));
    basis(out[B.chest], sh, up, fw, at(0.6));
    const hu = get(p, 'hu').normalize(), hd = flat(get(p, 'hd'), hu).normalize(), hx = cross(hu, hd), K = rig.K || 1.06;
    const hc = v().copy(neck).addScaledVector(up, 0.03).addScaledVector(hu, 0.125 * K).addScaledVector(hd, 0.022);
    basis(out[B.head], hx, hu, hd, hc);
    const nx = mixv(sh, hx, 0.5).normalize(), nu = flat(mixv(up, hu, 0.5), nx).normalize(); basis(out[B.neck], nx, nu, cross(nx, nu), at(1.0));
    const joints = out.joints || (out.joints = {}); joints.head = (joints.head || new T.Vector3()).copy(hc);

    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, c = i ? 'R' : 'L';
      // The shoulder rides up as the arm goes overhead.
      const to = get(p, 'a' + c + 't').add(pel), sj = at(0.9, -0.005).addScaledVector(shoDir, s * 0.205 * W), lift = max(0, min(1, (to.y - sj.y) / 0.5));
      sj.addScaledVector(up, 0.06 * lift).addScaledVector(shoDir, -s * 0.03 * lift);
      const root0 = at(0.97, -0.01, s * 0.045); aim(out[B['clav' + c]], root0, v().copy(sj).sub(root0), fw);
      const pole = get(p, 'a' + c + 'p'), d = v().copy(to).sub(sj); let len = d.length(); const reach = (L.arm + L.fore) * 0.995; if (len > reach) { d.multiplyScalar(reach / len); len = reach; } if (len < 0.12) { d.multiplyScalar(0.12 / (len || 1)); len = d.length() || 0.12; }
      const u = v().copy(d).normalize(), x = (L.arm * L.arm - L.fore * L.fore + len * len) / (2 * len), h = sqrt(max(0, L.arm * L.arm - x * x)), po = flat(v().copy(pole), u).normalize();
      const mid = v().copy(sj).addScaledVector(u, x).addScaledVector(po, h), end = v().copy(sj).add(d), ua = v().copy(mid).sub(sj).normalize(), fa = v().copy(end).sub(mid).normalize(), inner = v().copy(po).multiplyScalar(-1);
      aim(out[B['arm' + c]], sj, ua, inner);
      const dir = get(p, 'a' + c + 'd'), dl = dir.length(), hdir = v().copy(fa).multiplyScalar(max(0, 1 - dl)).add(dir).normalize(), palm = flat(get(p, 'a' + c + 'n'), hdir).normalize();
      // Share the wrist's twist with the forearm so the skin does not wring.
      const fz = flat(v().copy(inner), fa).normalize(), pz = flat(v().copy(palm), fa), side = cross(fa, fz);
      const rest = i ? rig.restR : rig.restL; // palm angle around the forearm in the bind pose
      let ang = Math.atan2(pz.dot(side), pz.dot(fz)); if (rest !== undefined) { ang -= rest; ang = Math.atan2(sin(ang), cos(ang)); } else (out.rest || (out.rest = {}))[c] = ang;
      const tw = rest === undefined ? 0 : ang * 0.5; aim(out[B['fore' + c]], mid, fa, v().copy(fz).multiplyScalar(cos(tw)).addScaledVector(side, sin(tw)));
      const hm = aim(out[B['hand' + c]], end, hdir, palm);
      const curl = p[OFF.curl + i], k = 1.14 * (rig.hands || 1), px = v().setFromMatrixColumn(hm, 0), kp = v().copy(end).addScaledVector(hdir, 0.09 * k), ca = cos(curl - 0.25), sa = sin(curl - 0.25);
      basis(out[B['fing' + c]], px, v().copy(hdir).multiplyScalar(ca).addScaledVector(palm, sa), v().copy(palm).multiplyScalar(ca).addScaledVector(hdir, -sa), kp);
      joints['hand' + c] = (joints['hand' + c] || new T.Vector3()).copy(end).addScaledVector(hdir, 0.1 * k); joints['sh' + c] = (joints['sh' + c] || new T.Vector3()).copy(sj);
    }
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, c = i ? 'R' : 'L', to = get(p, 'l' + c + 't'), j = v().copy(pel).addScaledVector(hup, -0.045).addScaledVector(hip, s * 0.1 * W), pole = get(p, 'l' + c + 'p');
      const d = v().copy(to).sub(j); let len = d.length(); const reach = (L.thigh + L.calf) * 0.998; if (len > reach) { d.multiplyScalar(reach / len); len = reach; } if (len < 0.3) { d.multiplyScalar(0.3 / (len || 1)); len = 0.3; }
      const u = v().copy(d).normalize(), x = len / 2, h = sqrt(max(0, L.thigh * L.thigh - x * x)), po = flat(v().copy(pole), u).normalize();
      const mid = v().copy(j).addScaledVector(u, x).addScaledVector(po, h), end = v().copy(j).add(d), th = v().copy(mid).sub(j).normalize(), sn = v().copy(end).sub(mid).normalize();
      aim(out[B['thigh' + c]], j, th, po); aim(out[B['calf' + c]], mid, sn, po);
      aim(out[B['cuff' + c]], mid, mixv(th, sn, 0.42).normalize(), po);
      const fd = get(p, 'l' + c + 'd').normalize(), fu = flat(v().copy(sn).multiplyScalar(-1), fd).normalize(); basis(out[B['foot' + c]], cross(fu, fd), fu, fd, end);
      joints['foot' + c] = (joints['foot' + c] || new T.Vector3()).copy(end); joints['knee' + c] = (joints['knee' + c] || new T.Vector3()).copy(mid);
    }
    // Loose cloth and hair get swung by the animator.
    const e = extra || {}, hy = v().copy(up); if (e.hem) hy.addScaledVector(e.hem, -1); hy.normalize(); const hs = flat(v().copy(ms), hy).normalize(); basis(out[B.hem], hs, hy, cross(hs, hy), at(0.1));
    const cy = v().copy(up); if (e.chain) cy.addScaledVector(e.chain, -1); cy.normalize(); const cs = flat(v().copy(sh), cy).normalize(); basis(out[B.chain], cs, cy, cross(cs, cy), at(0.98, 0.04));
    const tr = v().copy(hc).addScaledVector(hd, -0.1 * K).addScaledVector(hu, -0.02); joints.tail = (joints.tail || new T.Vector3()).copy(tr);
    let q = tr; for (let i = 0; i < 3; i++) { const dn = e.tail ? v().copy(e.tail[i]).sub(q) : v(0, -1, -0.12); aim(out[B['tail' + (i + 1)]], q, dn, v().copy(hd).multiplyScalar(-1)); q = e.tail ? v().copy(e.tail[i]) : v().copy(q).addScaledVector(dn.normalize(), 0.13); }
    return out;
  }
  const frames = () => Array.from({ length: BONES.length }, () => new T.Matrix4());
  SH.rig = { FIELDS, OFF, SIZE, BONES, B, LEN, BIND, pose, solve, frames };
  if (typeof module !== 'undefined') module.exports = SH.rig;
})(typeof window !== 'undefined' ? window : globalThis);
