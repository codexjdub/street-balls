// The skeleton. A pose is a flat list of targets (where the hands and feet
// should be, which way the chest faces); solve() turns it into bone matrices.
// The same solver is used by the tool that bakes the models and by the game.
(function (root) {
  const SH = root.SH = root.SH || {};
  const T = root.THREE || require('../vendor/three.min.js');
  const { max, min, sqrt, cos, sin, abs } = Math;

  const FIELDS = ['pel', 'neck', 'sho', 'hip', 'hd', 'hu', 'aLt', 'aLp', 'aLn', 'aLd', 'aRt', 'aRp', 'aRn', 'aRd', 'lLt', 'lLp', 'lLd', 'lRt', 'lRp', 'lRd', 'curl', 'spr'];
  // The third number of curl points the right index finger: 1 is straight, whatever the others do.
  const OFF = {}; FIELDS.forEach((f, i) => OFF[f] = i * 3);
  const SIZE = FIELDS.length * 3;
  const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'clavL', 'armL', 'foreL', 'handL', 'wristL', 'clavR', 'armR', 'foreR', 'handR', 'wristR', 'thighL', 'calfL', 'footL', 'cuffL', 'thighR', 'calfR', 'footR', 'cuffR'];
  // Index, middle, ring and little finger: near and far halves. Then the thumb.
  for (const c of ['L', 'R']) for (const k of ['f0', 'f1', 'f2', 'f3', 'th']) BONES.push(k + 'a' + c, k + 'b' + c);
  BONES.push('skirtF', 'skirtB'); // the front and the back of a skirt
  const B = {}; BONES.forEach((b, i) => B[b] = i);
  const LEN = { neck: 0.56, arm: 0.325, fore: 0.3, thigh: 0.47, calf: 0.47, ankle: 0.105, stand: 0.98 };

  // Standing, arms out and down. Models are fitted to the skeleton in this pose.
  const BIND = {
    pel: [0, 1.06, 0], neck: [0, 0.56, 0.02], sho: [1, 0, 0], hip: [1, 0, 0], hd: [0, 0, 1], hu: [0, 1, 0],
    aLt: [0.715, 0.13, 0.03], aLp: [0.1, -0.1, -1], aLn: [-0.5, -0.8, 0.15], aLd: [0, 0, 0],
    aRt: [-0.715, 0.13, 0.03], aRp: [-0.1, -0.1, -1], aRn: [0.5, -0.8, 0.15], aRd: [0, 0, 0],
    lLt: [0.165, 0.105, 0], lLp: [0.12, 0, 1], lLd: [0.16, 0, 1], lRt: [-0.165, 0.105, 0], lRp: [-0.12, 0, 1], lRd: [-0.16, 0, 1],
    curl: [0.14, 0.14, 0], spr: [0.8, 0.8, 0],
  };
  // The hand, in hand space (x towards the thumb, y along the fingers, z out of the palm): where each
  // finger starts, how long its near and far halves are, and how it fans out.
  const HAND = {
    fingers: [[0.0325, 0.089, 0, 0.041, 0.038, 0.10], [0.0108, 0.0935, -0.001, 0.045, 0.042, 0.02], [-0.0108, 0.09, -0.001, 0.042, 0.039, -0.07], [-0.0315, 0.081, 0.001, 0.034, 0.031, -0.18]],
    thumb: [[0.021, 0.022, 0.006], 0.047, 0.05],
    scale: rig => 1.12 * (rig.hands || 1),
  };
  function pose(def, base) {
    const p = base ? Float32Array.from(base) : new Float32Array(SIZE);
    if (!base) for (const k in BIND) p.set(BIND[k], OFF[k]);
    for (const k in def) p.set(def[k], OFF[k]);
    return p;
  }

  // Scratch vectors, recycled every solve so playing makes no garbage.
  const pool = Array.from({ length: 700 }, () => new T.Vector3()); let np = 0;
  const v = (x = 0, y = 0, z = 0) => pool[np++].set(x, y, z);
  const get = (p, k) => { const o = OFF[k]; return v(p[o], p[o + 1], p[o + 2]); };
  const flat = (a, n) => a.addScaledVector(n, -a.dot(n));
  const cross = (a, b) => v().crossVectors(a, b);
  const mixv = (a, b, t) => v().lerpVectors(a, b, t);
  // Y along the bone, Z towards the hint.
  const aim = (m, o, dir, hint) => { const y = v().copy(dir).normalize(), z = flat(v().copy(hint), y); if (z.lengthSq() < 1e-8) z.set(y.y, y.z, y.x), flat(z, y); z.normalize(); return m.makeBasis(cross(y, z), y, z).setPosition(o); };
  const basis = (m, x, y, z, o) => m.makeBasis(x, y, z).setPosition(o);

  // The chest: which way is up, across and ahead of it.
  function torso(p) {
    const pel = get(p, 'pel'), up = get(p, 'neck').normalize(), shoDir = get(p, 'sho').normalize(), sh = flat(v().copy(shoDir), up).normalize(), fw = cross(sh, up).normalize();
    return { pel, up, shoDir, sh, fw, at: (t, f = 0, s = 0) => v().copy(pel).addScaledVector(up, t * LEN.neck).addScaledVector(fw, f).addScaledVector(sh, s) };
  }
  // One arm: shoulder, elbow and wrist, and the directions of its two bones.
  function limb(p, i, W, { pel, up, shoDir, at }) {
    const L = LEN, s = i ? -1 : 1, c = i ? 'R' : 'L', to = get(p, 'a' + c + 't').add(pel), sj = at(0.9, -0.005).addScaledVector(shoDir, s * 0.205 * W), lift = max(0, min(1, (to.y - sj.y) / 0.5));
    sj.addScaledVector(up, 0.12 * lift).addScaledVector(shoDir, -s * 0.01 * lift); // the shoulder rides up as the arm goes overhead
    const pole = get(p, 'a' + c + 'p'), d = v().copy(to).sub(sj); let len = d.length(); const reach = (L.arm + L.fore) * 0.995; if (len > reach) { d.multiplyScalar(reach / len); len = reach; } if (len < 0.12) { d.multiplyScalar(0.12 / (len || 1)); len = d.length() || 0.12; }
    const u = v().copy(d).normalize(), x = (L.arm * L.arm - L.fore * L.fore + len * len) / (2 * len), h = sqrt(max(0, L.arm * L.arm - x * x)), po = flat(v().copy(pole), u).normalize();
    const mid = v().copy(sj).addScaledVector(u, x).addScaledVector(po, h), end = v().copy(sj).add(d); return { sj, mid, end, u, po, ua: v().copy(mid).sub(sj).normalize(), fa: v().copy(end).sub(mid).normalize() };
  }
  // For the animator: the forearm's direction, and the way the palm faces when the forearm is not turned (thumb up when the elbow is bent in front).
  function forearm(p, i, W, out) { np = 0; const a = limb(p, i, W, torso(p)), n = cross(a.po, a.u).multiplyScalar(i ? -1 : 1).normalize(); flat(n, a.fa).normalize(); out[0] = a.fa.x; out[1] = a.fa.y; out[2] = a.fa.z; out[3] = n.x; out[4] = n.y; out[5] = n.z; return out; }
  // One leg: knee and ankle, the directions of its two bones, and the way the knee points.
  const hips = (p, up) => { const hip = get(p, 'hip').normalize(); return { hip, hup: flat(v(0, 1, 0).add(up), hip).normalize() }; };
  function leg(p, i, W, { pel, up }, { hip, hup } = hips(p, up)) {
    const L = LEN, s = i ? -1 : 1, c = i ? 'R' : 'L', to = get(p, 'l' + c + 't'), j = v().copy(pel).addScaledVector(hup, -0.045).addScaledVector(hip, s * 0.1 * W), pole = get(p, 'l' + c + 'p');
    const d = v().copy(to).sub(j); let len = d.length(); const reach = (L.thigh + L.calf) * 0.998; if (len > reach) { d.multiplyScalar(reach / len); len = reach; } if (len < 0.3) { d.multiplyScalar(0.3 / (len || 1)); len = 0.3; }
    const u = v().copy(d).normalize(), x = len / 2, h = sqrt(max(0, L.thigh * L.thigh - x * x)), po = flat(v().copy(pole), u).normalize();
    const mid = v().copy(j).addScaledVector(u, x).addScaledVector(po, h), end = v().copy(j).add(d); return { to, j, mid, end, po, th: v().copy(mid).sub(j).normalize(), sn: v().copy(end).sub(mid).normalize() };
  }
  // For the animator: the shin's direction, and the way the shin bone faces, which is where the toes go.
  function shin(p, i, W, out) { np = 0; const a = leg(p, i, W, torso(p)), f = flat(a.po, a.sn).normalize(); out[0] = a.sn.x; out[1] = a.sn.y; out[2] = a.sn.z; out[3] = f.x; out[4] = f.y; out[5] = f.z; return out; }

  // Which way the upper arm's skin faces. A turn of the arm about itself is shared between the shoulder and the elbow, so that neither is wrung: k is how much of it the shoulder is spared.
  const Q = new T.Quaternion();
  function unwrung({ sh, up, fw }, s, ua, inner, k) {
    const from = v().addScaledVector(sh, s * 0.79).addScaledVector(up, -0.61).normalize(), n = v().copy(fw).applyQuaternion(Q.setFromUnitVectors(from, ua)), x = cross(ua, n), turn = Math.atan2(inner.dot(x), inner.dot(n)), a = turn - k * sin(turn);
    return n.multiplyScalar(cos(a)).addScaledVector(x, sin(a));
  }

  // rig: { W build width, S shoulder width if it is not the same }. out: array of Matrix4, one per bone.
  function solve(p, rig, out) {
    np = 0; const W = rig.W || 1, S = rig.S || W, L = LEN, body = torso(p), { pel, up, shoDir, sh, fw, at } = body, neck = v().copy(up).multiplyScalar(L.neck).add(pel);
    const H = hips(p, up), { hip, hup } = H, hf = cross(hip, hup).normalize();
    basis(out[B.hips], hip, hup, hf, pel);
    const ms = mixv(hip, sh, 0.5).normalize(), mu = flat(mixv(hup, up, 0.6), ms).normalize(); basis(out[B.spine], ms, mu, cross(ms, mu), at(0.25));
    basis(out[B.chest], sh, up, fw, at(0.6));
    const hu = get(p, 'hu').normalize(), hd = flat(get(p, 'hd'), hu).normalize(), hx = cross(hu, hd), K = rig.K || 1.06;
    const hc = v().copy(neck).addScaledVector(up, 0.03).addScaledVector(hu, 0.125 * K).addScaledVector(hd, 0.022);
    basis(out[B.head], hx, hu, hd, hc);
    const nx = mixv(sh, hx, 0.5).normalize(), nu = flat(mixv(up, hu, 0.5), nx).normalize(); basis(out[B.neck], nx, nu, cross(nx, nu), at(1.0));
    const joints = out.joints || (out.joints = {}); joints.head = (joints.head || new T.Vector3()).copy(hc);

    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, c = i ? 'R' : 'L', { sj, mid, end, u, po, ua, fa } = limb(p, i, S, body), inner = v().copy(po).multiplyScalar(-1);
      const root0 = at(0.97, -0.01, s * 0.045); aim(out[B['clav' + c]], root0, v().copy(sj).sub(root0).addScaledVector(up, 0.03 * max(0, min(1, ua.dot(up) + 0.35))), fw);
      aim(out[B['arm' + c]], sj, ua, unwrung(body, s, ua, inner, 0.8));
      const dir = get(p, 'a' + c + 'd'), dl = dir.length(), hdir = v().copy(fa).multiplyScalar(max(0, 1 - dl)).add(dir).normalize(), palm = flat(get(p, 'a' + c + 'n'), hdir).normalize();
      // Share the wrist's twist along the forearm so the skin does not wring. Measured from the plane the arm bends in, which holds still even when the arm is folded up.
      const fz = cross(cross(po, u), fa).normalize(), pz = flat(v().copy(palm), fa), side = cross(fa, fz);
      const rest = i ? rig.restR : rig.restL; // palm angle around the forearm in the bind pose
      let ang = Math.atan2(pz.dot(side), pz.dot(fz)); if (rest !== undefined) { ang -= rest; ang = Math.atan2(sin(ang), cos(ang)); } else (out.rest || (out.rest = {}))[c] = ang;
      const tw = rest === undefined ? 0 : ang; for (const [b, q, o] of [['fore', 0.2, mid], ['wrist', 0.85, mid]]) aim(out[B[b + c]], o, fa, v().copy(fz).multiplyScalar(cos(tw * q)).addScaledVector(side, sin(tw * q)));
      const hm = aim(out[B['hand' + c]], end, hdir, palm), k = HAND.scale(rig), X = v().setFromMatrixColumn(hm, 0).multiplyScalar(-s), cl = p[OFF.curl + i], sp = p[OFF.spr + i];
      const bend = (b, o, along, a) => { const d = v().copy(along).multiplyScalar(cos(a)).addScaledVector(palm, sin(a)), z = v().copy(palm).multiplyScalar(cos(a)).addScaledVector(along, -sin(a)); basis(out[B[b + c]], cross(d, z), d, z, o); return d; };
      HAND.fingers.forEach(([x, y, z, l0, , fan], f) => {
        const cf = i && !f ? cl * (1 - p[OFF.curl + 2]) : cl, a = cf * (0.72 + 0.13 * f) - 0.05 * sp, e = a + cf * (1.15 + 0.08 * f) + 0.06, w = fan * (0.35 + 0.95 * sp) * max(0.15, 1 - cl * 0.6), o = v().copy(end).addScaledVector(X, x * k).addScaledVector(hdir, y * k).addScaledVector(palm, z * k), al = v().copy(hdir).multiplyScalar(cos(w)).addScaledVector(X, sin(w));
        const d = bend('f' + f + 'a', o, al, a); bend('f' + f + 'b', v().copy(o).addScaledVector(d, l0 * k), al, e);
      });
      { const [[x, y, z], l0] = HAND.thumb, q = max(0, min(1, 0.25 + cl * 0.6 - sp * 0.3)), o = v().copy(end).addScaledVector(X, x * k).addScaledVector(hdir, y * k).addScaledVector(palm, z * k);
        const d = v().copy(X).multiplyScalar(0.72 - 0.4 * q).addScaledVector(hdir, 0.68).addScaledVector(palm, 0.18 + 0.55 * q).normalize(), n = v().copy(X).multiplyScalar(-0.55).addScaledVector(palm, 0.75).addScaledVector(hdir, 0.3);
        aim(out[B['tha' + c]], o, d, n); aim(out[B['thb' + c]], v().copy(o).addScaledVector(d, l0 * k), v().copy(d).addScaledVector(hdir, 0.28 + 0.1 * q).addScaledVector(X, -0.1 - 0.5 * q * cl).addScaledVector(palm, 0.1 * q), n); }
      joints['hand' + c] = (joints['hand' + c] || new T.Vector3()).copy(end).addScaledVector(hdir, 0.1 * k); joints['sh' + c] = (joints['sh' + c] || new T.Vector3()).copy(sj);
    }
    const legs = [];
    for (let i = 0; i < 2; i++) {
      const c = i ? 'R' : 'L', { to, j, mid, end, po, th, sn } = legs[i] = leg(p, i, W, body, H);
      aim(out[B['thigh' + c]], j, th, po); aim(out[B['calf' + c]], mid, sn, po);
      aim(out[B['cuff' + c]], mid, mixv(th, sn, 0.42).normalize(), po);
      const fd = get(p, 'l' + c + 'd').normalize(), tip = (1 - 0.6 * max(0, min(1, (to.y - 0.25) / 0.35))) * max(0, min(1, (-sn.y - 0.45) / 0.35)), fu = flat(cross(v().setFromMatrixColumn(out[B['calf' + c]], 0), fd).multiplyScalar(1 - tip).add(v(0, tip, 0)), fd).normalize(); /* soles stay level near the ground, and go with the shin when the leg is stretched out flat */ basis(out[B['foot' + c]], cross(fu, fd), fu, fd, end);
      joints['foot' + c] = (joints['foot' + c] || new T.Vector3()).copy(end); joints['knee' + c] = (joints['knee' + c] || new T.Vector3()).copy(mid);
    }
    // The front of a skirt goes with the leg that is further forward, the back with the one that is further back.
    const [l, r] = legs, a = legs.map(q => Math.atan2(q.th.dot(hf), -q.th.dot(hup))), gap = sqrt((a[0] - a[1]) ** 2 + 0.01) / 2, x = (l.th.dot(hip) + r.th.dot(hip)) / 2, mid = v().copy(l.j).add(r.j).multiplyScalar(0.5);
    for (const [b, s] of [['skirtF', 1], ['skirtB', -1]]) { const t = (a[0] + a[1]) / 2 + s * gap, k = sqrt(1 - x * x); aim(out[B[b]], mid, v().copy(hf).multiplyScalar(sin(t) * k).addScaledVector(hup, -cos(t) * k).addScaledVector(hip, x), v().copy(hf).multiplyScalar(cos(t)).addScaledVector(hup, sin(t))); }
    return out;
  }
  const frames = () => Array.from({ length: BONES.length }, () => new T.Matrix4());
  SH.rig = { HAND, FIELDS, OFF, SIZE, BONES, B, LEN, BIND, pose, solve, forearm, shin, frames };
  if (typeof module !== 'undefined') module.exports = SH.rig;
})(typeof window !== 'undefined' ? window : globalThis);
