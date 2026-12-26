// Builds one character out of blended shapes, standing in the skeleton's rest
// pose. Returns a list of parts; bake.js turns each one into triangles.
const { T, V, mix, smin, smax, sst, noise, ridge, cone, frame, frameOf, aim, inF, ell, rbox, U, sub, prof, box } = require('./sdf.js');
const rig = require('../js/rig.js');
const { sqrt, abs, min, max, sin, cos, PI, atan2, exp } = Math;
const B = rig.B, UP = V(0, 1, 0);

const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const lin = v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const glc = h => `vec3(${hex(h).map(v => lin(v).toFixed(4)).join(',')})`;
const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

function sculpt(sp, fan = false) {
  const parts = [], mats = {}, W = sp.build || 1, M = sp.muscle || 1, q = fan ? 2.1 : 1, K = (sp.head || 1) * 1.06, TL = rig.LEN.neck;
  const bones = rig.frames(); rig.solve(rig.pose(), { W, K, hands: sp.hands }, bones);
  const F = {}; rig.BONES.forEach((b, i) => { F[b] = frameOf(bones[i]); });
  const pel = F.hips.o, up = V(...rig.BIND.neck).normalize(), sh = V(1, 0, 0), fw = sh.clone().cross(up).normalize();
  const TF = frame(pel, sh, up, fw), HF = F.hips, FH = F.head, hc = FH.o, hu = FH.Y, hd = FH.Z, at = (t, f = 0, s = 0) => TF.at(s, t * TL, f);

  // part({ name, group, f, box, h, loc, weights, tint, color, ... })
  const part = o => { if (fan) o.group = 'all'; if (!o.tint) { const c = hex(o.color || '#ffffff'); o.tint = () => c; } o.h = (o.h || 0.01) * q; parts.push(o); return o; };

  // ------------------------------------------------------------- body
  const A = ['L', 'R'].map((c, i) => {
    const s = i ? -1 : 1, UF = F['arm' + c], FF = F['fore' + c], HM = F['hand' + c], sj = UF.o, mid = FF.o, end = HM.o, m = (sp.arms || 1) * M;
    const f = U(0.035, cone(sj.clone().addScaledVector(sh, -s * 0.03), sj, 0.06 * m, 0.07 * m), ell(UF, 0, 0.045, -0.004, 0.071 * m, 0.105 * m, 0.074 * m), cone(sj, mid, 0.056 * m, 0.04 * m),
      ell(UF, 0, 0.19, 0.026 * m, 0.043 * m, 0.095 * m, 0.041 * m), ell(UF, s * 0.012, 0.165, -0.03 * m, 0.045 * m, 0.105 * m, 0.036 * m), cone(mid, end, 0.041 * m, 0.0285 * m),
      ell(FF, 0.012, 0.07, 0.006, 0.05 * m, 0.105 * m, 0.043 * m), ell(FF, -0.014, 0.085, -0.008, 0.036 * m, 0.095 * m, 0.034 * m));
    return { c, s, UF, FF, HM, sj, mid, end, f, m };
  });
  const Lg = ['L', 'R'].map((c, i) => {
    const s = i ? -1 : 1, TFm = F['thigh' + c], SF = F['calf' + c], j = TFm.o, mid = SF.o, end = F['foot' + c].o;
    const f = U(0.03, cone(j, mid, 0.098, 0.056, 0.006), cone(mid, end, 0.05, 0.036), ell(SF, s * 0.006, 0.12, -0.03, 0.052, 0.12, 0.046), ell(TFm, 0, 0.455, 0.018, 0.046, 0.05, 0.036));
    return { c, s, TFm, SF, j, mid, end, f };
  });
  const chestS = ell(TF, 0, 0.7 * TL, 0, 0.18 * W, 0.165, 0.118 * W), waistS = ell(TF, 0, 0.36 * TL, 0, 0.148 * W, 0.17, 0.104 * W), hipS = ell(HF, 0, -0.02, 0, 0.158 * W, 0.12, 0.12 * W);
  const traps = A.map(a => cone(at(1.02, -0.02), a.sj, 0.052, 0.05));
  const torso = U(0.07, chestS, waistS, hipS, ell(TF, 0.078, 0.76 * TL, 0.07, 0.088 * W, 0.062, 0.045), ell(TF, -0.078, 0.76 * TL, 0.07, 0.088 * W, 0.062, 0.045), ...traps);
  const h = (x, y, z) => FH.at(x * K, y * K, z * K), e = (x, y, z, a, b, c) => ell(FH, x * K, y * K, z * K, a * K, b * K, c * K), thick = sp.thick || 1;
  const throat = U(0.03, cone(at(0.95, -0.012), hc.clone().addScaledVector(hu, -0.04).addScaledVector(hd, -0.018), 0.062 * thick, 0.0495 * thick), cone(at(0.98, 0.05, 0.03), h(0.05, -0.04, -0.005), 0.018, 0.02), cone(at(0.98, 0.05, -0.03), h(-0.05, -0.04, -0.005), 0.018, 0.02));

  // ------------------------------------------------------------- weights
  const segs = [[B.chest, chestS], [B.spine, waistS], [B.hips, hipS], [B.neck, cone(at(1.0, -0.01), at(1.12, 0), 0.06 * thick, 0.058 * thick)]];
  A.forEach((a, i) => segs.push([B['clav' + a.c], cone(at(1.0, -0.02, a.s * 0.05), a.sj, 0.05, 0.048)], [B['arm' + a.c], cone(a.sj, a.mid, 0.066 * a.m, 0.042 * a.m)], [B['fore' + a.c], cone(a.mid, a.end, 0.044 * a.m, 0.03 * a.m)]));
  Lg.forEach(l => segs.push([B['thigh' + l.c], cone(l.j, l.mid, 0.098, 0.056)], [B['calf' + l.c], cone(l.mid, l.end, 0.052, 0.036)]));
  const handK = rig.HAND.scale({ hands: sp.hands }), HB = A.map(a => [...[0, 1, 2, 3].map(f => 'f' + f), 'th'].map((n, f) => { const N = F[n + 'a' + a.c], T2 = F[n + 'b' + a.c], l = (f < 4 ? rig.HAND.fingers[f][4] : rig.HAND.thumb[2]) * handK; return { n, N, T: T2, tip: T2.at(0, l, 0), l0: N.o.distanceTo(T2.o) }; }));
  const skinW = p => {
    const out = [], H = FH.loc(p), hw = sst(-0.135, -0.065, H.y / K + 0.6 * H.z / K) * (p.distanceTo(hc) < 0.4 ? 1 : 0); let rest = 1 - hw; if (hw) out.push([B.head, hw]);
    for (const a of A) {
      const L = a.HM.loc(p); if (L.length() > 0.3 || L.y < -0.05) continue;
      const w = sst(-0.05, 0.004, L.y), hs = HB[A.indexOf(a)], d = hs.map(h => min(cone(h.N.o, h.T.o, 0.0095 * handK, 0.009 * handK)(p.x, p.y, p.z), cone(h.T.o, h.tip, 0.009 * handK, 0.007 * handK)(p.x, p.y, p.z))), m = min(...d), q = d.map(v => exp((m - v) / 0.0025)), t = q.reduce((a, b) => a + b, 0);
      let palm = 1; hs.forEach((h, i) => { const y = h.N.loc(p).y / handK, z = h.T.loc(p).y / handK, up = q[i] / t * (i < 4 ? sst(-0.012, 0.012, y) : sst(-0.004, 0.03, y)), far = sst(-0.009, 0.009, z); palm -= up; out.push([B[h.n + 'a' + a.c], w * up * (1 - far) * rest], [B[h.n + 'b' + a.c], w * up * far * rest]); });
      out.push([B['hand' + a.c], w * palm * rest]); rest *= 1 - w;
    }
    const d = segs.map(s => s[1](p.x, p.y, p.z)), m = min(...d); let t = 0; const w = d.map(v => { const k = exp((m - v) / 0.016); t += k; return k; });
    w.forEach((v, i) => { const a = A.find(a => segs[i][0] === B['fore' + a.c]), q = a ? sst(0.05, 0.24, a.FF.loc(p).y) : 0; out.push([segs[i][0], v / t * rest * (1 - q)]); if (q) out.push([B['wrist' + a.c], v / t * rest * q]); }); return out;
  };
  // Clothes hang from the chest and hips, and give a little when a knee comes up.
  // Sleeves follow the arms, a sleeveless jersey hardly does, and nor does what is under it.
  const topW = p => {
    const pull = !sp.jersey ? 1 : !sp.tee ? 0.12 : 0.12 + 0.88 * sst(-0.004, 0.045, cover[cover.length - 1].f(p.x, p.y, p.z));
    const L = TF.loc(p), out = [], arms = A.map(a => { const l = a.UF.loc(p), da = cone(a.sj, a.mid, 0.08 * a.m, 0.06 * a.m)(p.x, p.y, p.z), dt = min(chestS(p.x, p.y, p.z), waistS(p.x, p.y, p.z)); return pull * sst(-0.05, 0.1, l.y) * (1 / (1 + exp((da - dt) / 0.022))); });
    let rest = 1; A.forEach((a, i) => { out.push([B['arm' + a.c], arms[i]]); rest -= arms[i]; });
    const cl = 0.9 * sst(0.05, 0.17, abs(L.x)) * sst(0.36, 0.48, L.y); out.push([B[L.x > 0 ? 'clavL' : 'clavR'], cl * rest]); rest *= 1 - cl;
    const chest = sst(0.2, 0.38, L.y), spine = (1 - chest) * sst(-0.02, 0.16, L.y), low = 1 - chest - spine, th = 0.5 * sst(0.02, -0.2, L.y), l = sst(-0.06, 0.06, L.x);
    out.push([B.chest, chest * rest], [B.spine, spine * rest], [B.hem, low * (1 - th) * rest], [B.thighL, low * th * l * rest], [B.thighR, low * th * (1 - l) * rest]); return out;
  };
  const legW = jeans => p => {
    const l = sst(-0.035, 0.035, p.x), out = [];
    Lg.forEach((g, i) => { const side = i ? 1 - l : l, t = g.TFm.loc(p).y, u = g.SF.loc(p).y, hip = sst(0.13, -0.07, t), low = jeans ? sst(-0.07, 0.07, u) : 0.95 * sst(0.24, 0.46, t); out.push([B.hips, side * hip], [B['thigh' + g.c], side * (1 - hip) * (1 - low)], [B[(jeans ? 'calf' : 'cuff') + g.c], side * (1 - hip) * low]); });
    return out;
  };
  const only = b => () => [[b, 1]], headW = only(B.head);

  // ------------------------------------------------------------- skin
  const skinRGB = hex(sp.skin), hairRGB = hex(sp.hair), armLoc = p => {
    let b = null, d = 0.01; for (const a of A) { const v = abs(a.f(p.x, p.y, p.z)); if (v < d) { d = v; const L = a.FF.loc(p), M2 = a.UF.loc(p); b = L.y > 0 ? V(L.x, L.y + 0.33, L.z) : M2; } } return b || V(0, -1, 0);
  };
  const mottle = 'float bl=fb(L.xy*18.+L.z*9.);C*=.93+.14*bl;';
  mats.skin = { color: sp.skin, rough: 0.47, skin: true, code: mottle + (sp.tattoo ? 'if(L.y>-.5){float a=atan(L.z,L.x),t=L.y,k=0.;if(t>.02&&t<.30){vec2 u=vec2(a*2.2,t*26.);float z=abs(fract(u.y+.35*sin(u.x*2.))-.5);k=smoothstep(.16,.1,z)*step(.06,t)*step(t,.27);k*=smoothstep(.35,.55,nn(u*vec2(1.3,.5)));}C=mix(C,C*.32+vec3(0.,.006,.012),k*.75);}' : '') };
  const bodyF = U(0.03, torso, throat, ...A.map(a => a.f), ...Lg.map(l => l.f)), body = (x, y, z) => bodyF(x, y, z) + 0.004 * sst(-0.15, -0.12, ((x - hc.x) * hu.x + (y - hc.y) * hu.y + (z - hc.z) * hu.z) / K);
  const skinPart = part({ name: 'body', group: 'skin', f: body, box: box([...A.flatMap(a => [a.sj, a.mid, a.end]), ...Lg.flatMap(l => [l.j, l.mid, l.end]), at(1)], 0.13), h: 0.0112, loc: armLoc, weights: skinW, color: sp.skin, hide: 0.018 });

  for (const a of A) {
    const k = handK, ts = -a.s, H = a.HM, P = (x, y, z) => H.at(ts * x * k, y * k, z * k), hs = HB[A.indexOf(a)], E = (x, y, z, a, b, c) => ell(H, ts * x * k, y * k, z * k, a * k, b * k, c * k);
    const digits = hs.slice(0, 4).map((h, i) => { const R = [0.0094, 0.0097, 0.0092, 0.0081][i] * k, m = mix(h.T.o, h.tip, 0.56); return U(0.004, cone(h.N.at(0, -0.012 * k, 0), h.T.o, R * 1.1, R * 0.98), ell(h.T, 0, 0, -0.001 * k, R * 1.04, R * 1.05, R * 1.03), cone(h.T.o, m, R * 0.97, R * 0.88), cone(m, h.tip, R * 0.88, R * 0.74)); });
    const th = hs[4], thumb = U(0.006, cone(th.N.o, th.T.o, 0.0135 * k, 0.0108 * k), cone(th.T.o, mix(th.T.o, th.tip, 0.6), 0.0112 * k, 0.0106 * k), cone(mix(th.T.o, th.tip, 0.6), th.tip, 0.0106 * k, 0.0082 * k));
    // Palm: a flat wedge, wider at the knuckles, with the pads of the thumb and little finger.
    const palm = U(0.014, rbox(H, 0, 0.062 * k, -0.001 * k, 0.0385 * k, 0.034 * k, 0.0115 * k, 0.011 * k), cone(P(0, -0.03, 0), P(0, 0.022, 0), 0.0275 * a.m, 0.0235 * k), E(0.021, 0.034, 0.008, 0.017, 0.027, 0.0135), E(-0.022, 0.034, 0.006, 0.0145, 0.03, 0.012), E(0, 0.083, 0.004, 0.036, 0.0105, 0.0105));
    const knuckles = hs.slice(0, 4).map(h => ell(h.N, 0, -0.002 * k, -0.004 * k, 0.0095 * k, 0.0105 * k, 0.0085 * k)), fist = U(0.007, palm, ...knuckles), hand = U(0.02, (x, y, z) => { let d = fist(x, y, z), f = 9; for (const g of digits) f = f === 9 ? g(x, y, z) : smin(f, g(x, y, z), 0.0025); d = smin(d, f, 0.009); return smin(d, thumb(x, y, z), 0.012); }, a.f);
    part({ name: 'hand' + a.c, group: 'skin', f: hand, box: box([P(-0.03, -0.05, 0), P(0.03, -0.05, 0), ...hs.flatMap(h => [h.N.o, h.T.o, h.tip])], 0.03 * k), h: fan ? 0.0052 : 0.0042, loc: armLoc, weights: skinW, color: sp.skin });
    if (sp['band' + a.c]) {
      const c0 = mix(a.mid, a.end, 0.72), c1 = mix(a.mid, a.end, 0.96), bF = aim(c0, a.FF.Y, a.FF.Z), L = c1.distanceTo(c0);
      const f = inF(bF, (x, y, z) => { const r = sqrt(x * x + z * z) - 0.0415 * a.m, g = max(r + 0.006, 0), w = max(abs(y - L / 2) - L / 2 + 0.006, 0); return sqrt(g * g + w * w) + min(max(r, abs(y - L / 2) - L / 2) + 0.006, 0) - 0.006; });
      part({ name: 'band' + a.c, group: 'misc', f, box: box([c0, c1], 0.07), h: 0.0065, weights: skinW, color: sp['band' + a.c] });
    }
  }

  // ------------------------------------------------------------- head
  const heads = [], Eo = 0.0335, Ey = 0.004, Ez = 0.072, br = sp.brow || 0, two = f => [f(1), f(-1)];
  const hats = [], headBox = box([h(-0.1, -0.15, -0.13), h(0.1, 0.17, 0.13), h(-0.1, 0.17, -0.13), h(0.1, -0.15, 0.13), h(0, -0.165, 0.05)], 0.012), cap = g => e(0, 0.05, -0.018, 0.077 + g, 0.083 + g, 0.097 + g);
  // What makes one face different from the next. 1 (or 0) is the middle of the road.
  const fc = Object.assign({ jaw: 1, chin: 1, nose: 1, lips: 1, brow: 1, lid: 0.4, cheek: 1, lean: 0.4, long: 0, smile: 0.1, slant: 0.1, beard: sp.beard ? (sp.beard > 0.7 ? 'full' : 'goatee') : '' }, sp.face), full = fc.beard === 'full' ? 1 : 0;
  const makeHead = (mo, group) => {
    const j = mo * 0.02, open = mo > 0.05, mw = 0.0255 + mo * 0.004, mh = 0.0012 + j * 0.78, my = -0.0505 - j * 0.55 - fc.long * 0.4, lo = j + fc.long, jx = 0.0445 * fc.jaw, sp2 = sst(0, 1, fc.lid);
    // Skull, forehead and the middle of the face.
    let f = U(0.028 * K, e(0, 0.05, -0.018, 0.077, 0.083, 0.097), e(0, 0.034, 0.023, 0.0635, 0.062, 0.0615), e(0, -0.02, 0.021, 0.0565, 0.058, 0.0635));
    // Jaw: down from the ear, round the corner, along to the chin.
    const jaw = U(0.012 * K, ...two(s => cone(h(s * 0.0555, -0.018, -0.006), h(s * jx, -0.063 - lo * 0.6, 0.006), 0.0125 * K, 0.0145 * K)), ...two(s => cone(h(s * jx, -0.063 - lo * 0.6, 0.006), h(s * 0.0145 * fc.chin, -0.098 - lo, 0.064 - j * 0.3), 0.0145 * K, 0.0145 * K)), e(0, -0.099 - lo, 0.0715 - j * 0.3, 0.0215 * fc.chin, 0.0165, 0.0172));
    f = U(0.017 * K, f, jaw, e(0, -0.064 - lo * 0.6, 0.027, 0.042 * fc.jaw, 0.036, 0.047), e(0, -0.05 - lo * 0.4, 0.0635, 0.031, 0.031 + j * 0.5, 0.0255));
    f = U(0.03 * K, f, ...two(s => e(s * 0.0375, -0.0165, 0.0535, 0.0255 * fc.cheek, 0.0185, 0.0265)));
    if (fc.lean) f = sub(f, U(0.004, ...two(s => e(s * 0.071, -0.05 - lo * 0.3, 0.056, 0.0175 * (0.7 + 0.3 * fc.lean), 0.02, 0.022))), 0.026 * K);
    // Brow ridge and eye sockets.
    f = U(0.011 * K, f, ...two(s => U(0.004, cone(h(s * 0.011, 0.0245, 0.0885), h(s * 0.031, 0.0285, 0.0835), 0.0078 * fc.brow * K, 0.0078 * fc.brow * K), cone(h(s * 0.031, 0.0285, 0.0835), h(s * 0.0515, 0.0195, 0.064), 0.0078 * fc.brow * K, 0.0068 * K))));
    f = sub(f, U(0.006, ...two(s => e(s * 0.0325, 0.0055, 0.1015, 0.0195, 0.0118, 0.0175))), 0.013 * K);
    // Nose: bridge, tip, wings.
    f = U(0.0085 * K, f, cone(h(0, 0.019, 0.0885), h(0, -0.0125, 0.1055), 0.0066 * K, 0.0082 * K), e(0, -0.0178, 0.1075, 0.0112 * fc.nose, 0.0095, 0.0098));
    f = U(0.0085 * K, f, ...two(s => e(s * 0.0128 * fc.nose, -0.0218, 0.0975, 0.0068 * fc.nose, 0.0066, 0.0095)));
    f = sub(f, U(0.002, ...two(s => e(s * 0.0076 * fc.nose, -0.031, 0.1045, 0.0042, 0.0045, 0.0062))), 0.003 * K);
    // Eyelids: a ball with an almond cut in it. The upper lid sits over the top of the iris.
    const EW = 0.0152, eU = 0.0062 - 0.0042 * sp2, eD = 0.0046, tilt = fc.slant;
    f = U(0.0055 * K, f, ...two(s => e(s * Eo, Ey, Ez, 0.0174, 0.016, 0.0166)));
    f = sub(f, inF(FH, (x, y, z) => { x = abs(x / K) - Eo; y = y / K - Ey - tilt * x; z /= K; const t = 1 - (x / EW) ** 2; return max(y - eU * t, -eD * t - y, Ez + 0.003 - z) * K; }), 0.0012 * K);
    // Mouth: two lips closed, or a ring around an open one.
    const lips = open ? inF(FH, (x, y, z) => {
      x /= K; y /= K; z /= K; const zc = 0.0935 - x * x * 13 - j * 0.12, yy = y - my, a = atan2(yy / mh, x / mw), r = sqrt((x / mw) ** 2 + (yy / mh) ** 2), dx = x - (r > 1 ? cos(a) * mw : x), dy = yy - sin(a) * mh;
      return (sqrt(dx * dx + dy * dy + (z - zc) * (z - zc) * 0.55) - (0.0062 * fc.lips - 0.0026 * min(1, (x / mw) ** 2) + (yy < 0 ? 0.0012 : 0))) * K * 0.8;
    }) : U(0.0012 * K, U(0.004 * K, ...two(s => e(s * 0.0088, my + 0.0049 * fc.lips, 0.0885, 0.0145, 0.0052 * fc.lips, 0.0084))), e(0, my - 0.0062 * fc.lips, 0.0868, 0.0182, 0.0066 * fc.lips, 0.0092));
    f = U((open ? 0.009 : 0.0055) * K, f, lips); if (open) f = sub(f, e(0, my, 0.095, mw - 0.002, mh * 0.92, 0.035), 0.004 * K);
    // Ears: a rim round a hollow, and a lobe.
    f = U(0.006 * K, f, ...two(s => U(0.004, sub(e(s * 0.0725, 0.003, -0.013, 0.0105, 0.029, 0.0185), e(s * 0.0835, 0.005, -0.009, 0.0085, 0.0195, 0.0115), 0.004), e(s * 0.0695, -0.0245, -0.004, 0.0072, 0.0085, 0.0085))));
    if (full) { // a full beard has body to it
      const hairy = U(0.012 * K, ...two(s => cone(h(s * 0.0555, -0.034, 0.01), h(s * jx, -0.066 - lo * 0.6, 0.013), 0.0135 * K, 0.0185 * K)), ...two(s => cone(h(s * jx, -0.066 - lo * 0.6, 0.012), h(s * 0.017, -0.104 - lo, 0.064 - j * 0.3), 0.0185 * K, 0.0205 * K)), e(0, -0.106 - lo, 0.071 - j * 0.3, 0.026, 0.0225, 0.0225));
      f = U(0.007 * K, f, inF(FH, (x, y, z) => { const p = FH.at(x, y, z); return hairy(p.x, p.y, p.z) + (0.0016 - 0.0032 * noise(x * 190 / K, y * 150 / K, z * 190 / K)) * K; }));
    }
    const fl = sp.fadeLow ?? -0.02, n = (v, d = 4) => { const t = v.toFixed(d); return v < 0 ? `(${t})` : t; }, HC = glc(sp.hair);
    const hairline = sp.hairline ? `{float line=.072-.05*smoothstep(.05,.078,xx)+.0016*(nn(F.xz*900.)-.5),side=smoothstep(0.,-.02,F.z-.045),top=smoothstep(line,line+.004,F.y),back=side*smoothstep(${n(fl)},${n(fl + 0.055)},F.y+.012*(nn(F.yz*700.)-.5));C=mix(C,${HC},max(top,back)*(.74+.26*nn(L.xy*800.+L.z*620.))*${n(sp.hairAmt ?? 0.93)});}` : '';
    // Beards: cheek line from the sideburn to the mouth, neck line under the jaw, both feathered.
    const cheek = `(-.03+.036*smoothstep(.036,.074,xx)-.012*smoothstep(.03,.05,xx)*smoothstep(.074,.052,xx)${lo > 0 ? '-' + n(lo * 0.3) : ''})`, lipOut = `length(vec2(xx/${n(0.0305 + mo * 0.004)},(F.y-${n(my)})/${n(open ? mh + 0.0085 : 0.0125 * fc.lips)}))`;
    const masks = {
      full: `float b=smoothstep(.005,-.004,F.y-${cheek}+.005*(fz-.5))*smoothstep(-.012,.01,F.z+F.y*.22+.012*(fz-.5));`,
      goatee: `float ht=nn(vec2(L.x*1400.,L.y*420.)),gy=F.y-${n(my)},gw=.0285+.004*smoothstep(-.012,-.03,gy)-.012*smoothstep(-.034,-.056,gy);float b=smoothstep(gw+.0045,gw-.003,xx+.004*(ht-.5))*smoothstep(${n(-0.0325 - fc.long * 0.3)},${n(-0.0375 - fc.long * 0.3)},F.y+.002*(ht-.5)+xx*xx*5.);b*=.5+.5*max(smoothstep(.45,.75,ht),smoothstep(-.02,-.03,gy));b=max(b,.38*(.5+.5*ht)*smoothstep(.014,-.016,F.y-(-.073-F.z*.34)-.008*(fz-.5))*smoothstep(-.01,.03,F.z));`,
      chin: `float ht=nn(vec2(L.x*1400.,L.y*420.)),gy=F.y-${n(my)};float b=max(smoothstep(.0035+.013*smoothstep(-.016,-.034,gy)+.003,.0035+.013*smoothstep(-.016,-.034,gy)-.002,xx+.004*(ht-.5))*smoothstep(-.012,-.0155,gy),.8*smoothstep(.028,.021,xx)*smoothstep(${n(-0.0332 - fc.long * 0.3)},${n(-0.0368 - fc.long * 0.3)},F.y+.002*(ht-.5)+xx*xx*6.)*step(0.,gy))*(.62+.38*ht);b=max(b,.3*ht*smoothstep(.012,-.014,F.y-(-.073-F.z*.34))*smoothstep(-.01,.03,F.z));`,
      stubble: `float b=.5*smoothstep(.01,-.01,F.y-${cheek}+.006*(fz-.5))*smoothstep(-.01,.016,F.z+F.y*.22)*(.55+.45*nn(L.xy*1500.+L.z*900.));`,
    };
    const beard = fc.beard && masks[fc.beard] ? `{float fz=nn(L.xy*420.+L.z*380.);${masks[fc.beard]}b*=smoothstep(.97,1.1,${lipOut})*step(.0,F.z+.03)*smoothstep(${n(-0.142 - lo)},${n(-0.122 - lo)},F.y);C=mix(C,${HC}*(.75+.7*nn(vec2(L.x*900.+L.z*700.,L.y*260.))),b*${n(sp.beard || 0.8)});}` : '';
    const smile = n(fc.smile * 5, 3), LW = n(open ? 0.0315 + mo * 0.004 : 0.0268);
    const lipArt = open ? `float lp=smoothstep(1.1,.94,length(vec2(F.x/${LW},(F.y-${n(my)})/${n(0.0072 + j * 0.8)})));C=mix(C,C*vec3(.86,.6,.57)+vec3(.03,.004,.004),lp*.85*step(.072,F.z));`
      : `if(F.z>.07&&xx<.031){float q=xx/${LW},ym=${n(my)}+${smile}*xx*xx+.0009*smoothstep(.007,.0,xx),up=ym+${n(0.0098 * fc.lips)}*(1.-q*q)*(1.-.16*smoothstep(.0045,.0,xx)),dn=ym-${n(0.0118 * fc.lips)}*pow(max(0.,1.-q*q),.8),lp=smoothstep(0.,.0014,up-F.y)*smoothstep(0.,.0016,F.y-dn)*step(q,1.),lw=smoothstep(.0012,-.0012,F.y-ym);C=mix(C,mix(C*vec3(.78,.55,.53)+vec3(.012,0.,0.),C*vec3(.98,.68,.64)+vec3(.045,.012,.012),lw),lp*.9);C*=1.-.82*smoothstep(.0014,.0003,abs(F.y-ym))*smoothstep(1.12,.98,q);C*=1.-.22*smoothstep(.006,.0,abs(F.y-dn+.0045))*smoothstep(.016,.004,xx);}`;
    mats[group] = { color: sp.skin, rough: 0.6, skin: true, rcode: `if(L.x>2.5)roughnessFactor=.1;else if(L.y>2.5)roughnessFactor=.35;else{vec3 F=L/${n(K)};float xx=abs(F.x);roughnessFactor-=.1*smoothstep(.03,.0,xx)*smoothstep(.07,.1,F.z);${full ? `roughnessFactor=mix(roughnessFactor,.95,smoothstep(.004,-.004,F.y-(${cheek}))*smoothstep(-.01,.01,F.z+F.y*.22));` : ''}}`, code:
      `if(L.x>2.5){vec2 E=vec2(L.x-5.,L.y)-look*step(0.,L.z);float r=length(E),ld=${n(eU / 0.0146)};C=mix(vec3(.72,.66,.6),vec3(.42,.26,.22),smoothstep(.45,1.,abs(L.x-5.)));C=mix(C,vec3(.012,.007,.005),smoothstep(.55,.49,r));C=mix(C,${glc(sp.iris || '#4a2a16')}*(.75+.9*r),smoothstep(.47,.42,r));C=mix(C,vec3(.002),smoothstep(.25,.21,r));C+=vec3(.75)*smoothstep(.095,.05,length(E-vec2(.12,.12)));C*=mix(.3,1.,smoothstep(ld+.06,ld-.26,L.y));}else if(L.y>7.)C=vec3(.022,.003,.004);else if(L.y>2.5)C=vec3(.78,.73,.64)*(.75+.25*smoothstep(.03,0.,abs(L.x)));else{${mottle}` +
      `const float K=${n(K)};vec3 F=L/K;float xx=abs(F.x);if(F.z>.03){C*=1.+vec3(.1,-.02,-.04)*smoothstep(.022,.0,length(vec2(xx*.8,F.y+.018)));` +
      // eyes: lash line, crease, shade in the socket
      `float ex=xx-${n(Eo)},et=ex/${n(EW)},e1=1.-et*et,ey=F.y-${n(Ey)}-${n(tilt)}*ex,yu=${n(eU)}*e1,yd=-${n(eD)}*e1;C*=1.-.13*smoothstep(1.5,.6,length(vec2(et*.85,(ey-.004)/.0165)));C*=1.-.9*smoothstep(.0024,.0006,abs(ey-yu-.0004))*smoothstep(1.16,.98,abs(et));C*=1.-.4*smoothstep(.0014,.0003,abs(ey-yd+.0003))*smoothstep(1.05,.8,abs(et));C*=1.-.5*smoothstep(.0015,.0,abs(ey-yu-${n(0.0036 + 0.0026 * sp2)}))*smoothstep(1.15,.75,abs(et));` +
      // eyebrows, drawn in short strokes
      `float bt=clamp((xx-.0105)/.043,0.,1.),by=.0245+${n(-br * 0.0045)}+(xx-.0105)*${n(0.17 + br * 0.3)}-.0125*pow(max(0.,bt-.62)/.38,1.6),bw=${n(0.0047 * fc.brow)}*(1.-.62*bt*bt)*(.78+.22*smoothstep(0.,.18,bt)),hs=nn(vec2(xx*620.-F.y*900.,F.y*260.+xx*200.)),b0=smoothstep(bw,bw*.45,abs(F.y-by)+.0011*(hs-.5))*smoothstep(-.004,.004,xx-.0105)*smoothstep(.0545,.049,xx);C=mix(C,${HC},b0*(.7+.3*hs));` +
      // folds beside the mouth, nostrils
      `vec2 na=vec2(xx,F.y)-vec2(.0195,-.0245),nb=vec2(.0145,${n(-0.027 - lo * 0.4)});float nh=clamp(dot(na,nb)/dot(nb,nb),0.,1.);C*=1.-.17*smoothstep(.0042,.0,length(na-nb*nh))*smoothstep(1.,.55,nh)*smoothstep(0.,.12,nh+.03);C*=1.-.75*smoothstep(1.,.55,length(vec2((xx-${n(0.0078 * fc.nose)})/.0044,(F.y+.0295)/.0028)))*step(.088,F.z);` +
      `${lipArt}}${hairline}${beard}}` };
    // The same colouring, per vertex, for the crowd.
    const tint = (p, L) => {
      const x = abs(L.x / K), y = L.y / K, z = L.z / K; let c = skinRGB;
      if (z > 0.05) { const by = 0.0265 - br * 0.005 + (x - 0.012) * (0.12 + br * 0.32); c = blend(c, hairRGB, 0.8 * sst(0.008, 0.003, abs(y - by)) * sst(0.004, 0.013, x) * sst(0.06, 0.05, x)); c = blend(c, [c[0] * 0.85, c[1] * 0.62, c[2] * 0.6], 0.8 * sst(1.2, 0.9, sqrt((x / (0.0315 + mo * 0.004)) ** 2 + ((y - my) / (0.0085 + j * 0.8)) ** 2)) * (z > 0.072 ? 1 : 0)); }
      if (sp.hairline || sp.style === 'fro') { const line = 0.072 - 0.05 * sst(0.05, 0.078, x); c = blend(c, hairRGB, 0.88 * max(sst(line, line + 0.012, y), sst(0, -0.02, z - 0.045) * sst(fl, fl + 0.05, y))); }
      if (sp.beard) { const tp = -0.0365 + 0.034 * sst(0.04, 0.078, x); c = blend(c, hairRGB, sp.beard * 0.85 * sst(0.006, -0.006, y - tp) * sst(-0.012, 0.012, z) * sst(0.95, 1.2, sqrt((x / 0.034) ** 2 + ((y - my) / (0.011 + j * 0.8)) ** 2)) * sst(-0.14 - j, -0.12 - j, y)); }
      return c;
    };
    heads.push(U(0.03, f, throat)); part({ name: group, group, f: heads[heads.length - 1], box: headBox, h: fan ? 0.0036 : 0.0038, loc: p => FH.loc(p), weights: skinW, tint, hide: 0.007, covers: hats });
    const eye = { P: [], N: [], idx: [], L: [] }, R = 0.0146 * K, NU = 16, NV = 9;
    for (const s of [1, -1]) { const c = h(s * Eo, Ey, Ez), b0 = eye.P.length / 3; for (let i = 0; i <= NV; i++) for (let u = 0; u < NU; u++) { const th = i / NV * 1.75, a = u / NU * 2 * PI, n0 = V(sin(th) * cos(a), sin(th) * sin(a), cos(th)), n1 = V().addScaledVector(FH.X, n0.x).addScaledVector(FH.Y, n0.y).addScaledVector(FH.Z, n0.z), p = c.clone().addScaledVector(n1, R); eye.P.push(p.x, p.y, p.z); eye.N.push(n1.x, n1.y, n1.z); eye.L.push(5 + n0.x, n0.y, n0.z); if (i < NV) { const q0 = b0 + i * NU + u, q1 = b0 + i * NU + (u + 1) % NU; eye.idx.push(q0, q0 + NU, q1, q1, q0 + NU, q1 + NU); } } }
    part({ name: 'eyes', group, geo: eye, weights: headW, tint: (p, L) => sqrt((L.x - 5) ** 2 + L.y ** 2) < 0.5 ? [0.06, 0.03, 0.02] : [0.9, 0.86, 0.8] });
    if (mo > 0.05) {
      const put = (g, x, y, z, tag, c) => { g.applyMatrix4(new T.Matrix4().makeBasis(FH.X, FH.Y, FH.Z).setPosition(h(x, y, z))); const P = [...g.attributes.position.array], N = [...g.attributes.normal.array], L = []; for (let i = 0; i < P.length; i += 3) L.push((P[i] - hc.x) / K, tag, 0); part({ name: 'mouth', group, geo: { P, N, idx: [...g.index.array], L }, weights: headW, color: c }); };
      put(new T.SphereGeometry(1, 14, 10).scale(0.028 * K, (mh + 0.006) * K, 0.014 * K), 0, my, 0.064, 10, '#24080a');
      put(new T.CylinderGeometry(0.03 * K, 0.029 * K, 0.0095 * K, 14, 1, true, -(0.55 + mo * 0.6), 2 * (0.55 + mo * 0.6)), 0, my + mh * 0.92 - 0.0035, 0.0585, 5, '#e8e0d2');
      put(new T.CylinderGeometry(0.027 * K, 0.027 * K, 0.008 * K, 14, 1, true, -(0.5 + mo * 0.5), 2 * (0.5 + mo * 0.5)), 0, my - mh * 0.95 + 0.0025, 0.0585, 5, '#d9d0c0');
    }
  };
  if (fan) makeHead(sp.mouth, 'head0'); else { makeHead(0.04, 'head0'); makeHead(0.8, 'head1'); }

  // hair and headwear
  if (!fan) mats.misc = { color: '#ffffff', rough: 0.88, tint: true, code: 'C*=.88+.2*nn(L.xy*420.+L.z*300.);' };
  const local = f => inF(FH, (x, y, z) => f(x / K, y / K, z / K) * K), hairBox = box([h(-0.13, -0.1, -0.2), h(0.13, 0.2, 0.2)], 0.01);
  const worn = (name, f, c, hh = 0.0062, o = {}) => { const p = part({ name, group: 'misc', f, box: hairBox, h: hh, weights: headW, color: c, hide: 0.003, covers: [{ f: heads[0] }], ...o }); hats.push(p); return p; };
  if (sp.style === 'rows' || sp.style === 'braids') {
    const c0 = cap(0.003), rows = local((x, y, z) => { const lane = x * (1 + 0.9 * max(0, -z)), r = abs(((lane / 0.0175) % 1 + 1.5) % 1 - 0.5) * 2; return -0.0085 * sqrt(max(0, 1 - r * r)) - 0.0007 * sin(z * 260 + y * 180); });
    const line = local((x, y, z) => max((0.07 - 0.055 * sst(0.052, 0.078, abs(x)) * (z > 0 ? 1 : 1.5) - (z < 0 ? 0.09 * sst(0, -0.08, z) : 0)) - y) * 0.8);
    worn('rows', (x, y, z) => max(c0(x, y, z) + rows(x, y, z), line(x, y, z)), sp.hair, 0.005);
  }
  if (sp.style === 'braids') {
    const g = { P: [], N: [], idx: [], L: [] }, n = 9, st = 24, sd = 7, wts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1) - 0.5) * 2, len = 0.3 + 0.06 * (i % 3), path = []; let p = h(a * 0.062, -0.005 - 0.012 * (1 - a * a), -0.098 + 0.035 * a * a);
      for (let s = 0; s <= st; s++) { path.push(p.clone()); const k = s / st; p = p.clone().add(V(a * 0.35 * (1 - k) + 0.1 * sin(i * 3.1), -1, -0.35 * (1 - k) * (1 - k) - 0.08 + 0.1 * cos(i * 1.9)).normalize().multiplyScalar(len / st)); }
      const b0 = g.P.length / 3;
      for (let s = 0; s <= st; s++) for (let u = 0; u < sd; u++) {
        const d = path[min(st, s + 1)].clone().sub(path[max(0, s - 1)]).normalize(), x = V(1, 0, 0).cross(d).normalize(), y = d.clone().cross(x), an = u / sd * 2 * PI + s * 0.25, r = (s === st ? 0.002 : (0.0105 - 0.0042 * s / st) * (s % 3 === 0 ? 0.78 : 1.06)) * K, n1 = x.multiplyScalar(cos(an)).addScaledVector(y, sin(an)), q1 = path[s].clone().addScaledVector(n1, r);
        g.P.push(q1.x, q1.y, q1.z); g.N.push(n1.x, n1.y, n1.z); g.L.push(q1.x, q1.y, q1.z); if (s < st) { const q0 = b0 + s * sd + u, q2 = b0 + s * sd + (u + 1) % sd; g.idx.push(q0, q2, q0 + sd, q2, q2 + sd, q0 + sd); }
      }
    }
    const top = F.tail1.o.y, tailW = p => { const t = top - p.y, a = sst(0.0, 0.05, t), b = sst(0.09, 0.17, t), c = sst(0.22, 0.3, t); return [[B.head, 1 - a], [B.tail1, a * (1 - b)], [B.tail2, b * (1 - c)], [B.tail3, c]]; };
    part({ name: 'braids', group: 'misc', geo: g, weights: tailW, color: sp.hair });
  }
  if (sp.style === 'fro') { const c0 = e(0, 0.078, -0.03, 0.118, 0.108, 0.12), face = local((x, y, z) => ((sp.headband ? 0.074 - 0.05 * sst(0.045, 0.082, abs(x)) : 0.052 - 0.03 * sst(0.03, 0.08, abs(x))) - (z < 0.02 ? 0.12 * sst(0.02, -0.06, z) : 0) - y) * 0.8); worn('fro', (x, y, z) => smax(c0(x, y, z) - 0.013 * noise(x * 80, y * 80, z * 80), face(x, y, z), 0.02), sp.hair, 0.0062); }
  if (sp.style === 'cap') {
    const c0 = cap(0.0095), bs = sp.capBack ? -1 : 1, seam = local((x, y, z) => { const a = atan2(x, z + 0.018), k = abs(((a / (PI / 3)) % 1 + 1.5) % 1 - 0.5) * 1.05; return 0.0012 * exp(-((k * sqrt(x * x + (z + 0.018) ** 2) / 0.0016) ** 2)); });
    const crown = local((x, y, z) => 0.044 - 0.012 * sst(0.02, 0.085, abs(x)) - 0.05 * max(0, -z) - y), bill = local((x, y, z) => { z *= bs; return max(sqrt(x * x * 1.1 + (z - 0.06) ** 2) - 0.088, abs(y - (0.045 - 1.6 * x * x - (z - 0.06) * 0.3)) - 0.0045, 0.03 - z); });
    const gap = local((x, y, z) => bs > 0 ? 9 : max(sqrt((x / 1.25) ** 2 + (y - 0.0585) ** 2) - 0.0175, 0.0565 - y, 0.03 - z)), knob = e(0, 0.1435, -0.018, 0.008, 0.005, 0.008);
    worn('cap', (x, y, z) => smin(smin(smax(smax(c0(x, y, z) + seam(x, y, z), crown(x, y, z), 0.003), -gap(x, y, z), 0.002), bill(x, y, z), 0.004), knob(x, y, z), 0.003), sp.capColor, 0.0048);
  }
  if (sp.style === 'beanie') { const c0 = cap(0.012), cuff = local((x, y) => 0.032 - y); worn('beanie', (x, y, z) => { const p = FH.loc(V(x, y, z)), r = p.y / K; return max(c0(x, y, z) - 0.0015 * sin(atan2(p.x, p.z) * 40) - (r < 0.07 && r > 0.032 ? 0.005 : 0), cuff(x, y, z)); }, sp.capColor); }
  if (sp.headband) { const c0 = cap(0.0125), c1 = e(0, 0.008, 0.022, 0.077, 0.095, 0.078), lim = local((x, y, z) => abs(y - (0.062 - (z < 0 ? 0.14 * -z : -0.06 * z))) - 0.017); worn('headband', (x, y, z) => smax(smin(c0(x, y, z), c1(x, y, z), 0.02), lim(x, y, z), 0.006), sp.headband, 0.006); }

  // ------------------------------------------------------------- shirts
  const trunk = U(0.03, torso, throat); // the body without its arms: cloth in the armpit is seen when they go up
  const shirt = (o, group, under0) => {
    const gr = o.grow || 0, hem = o.hem, pr = prof([[-0.32, 0.278 * W], [-0.14, 0.252 * W], [0.04, 0.226 * W], [0.2, 0.2 * W], [0.32, 0.198 * W], [0.44, 0.214 * W], [0.52, 0.2 * W], [0.6, 0.13 * W], [0.66, 0.08 * W]]);
    const tube = (x, y, z) => {
      const w = sst(0.35, -0.3, y), qz = 0.7 + 0.1 * w, r = sqrt(x * x + z * z / (qz * qz)), a = atan2(z / qz, x), R = pr(y) + gr;
      const f1 = ridge(cos(a) * 2.1 + y * 1.3 + 3.1, sin(a) * 2.1 - y * 1.1, y * 3.2 + a * 0.25), f2 = ridge(cos(a) * 3.6 + 7, sin(a) * 3.6 + y * 2.2, y * 5.5), amp = 0.011 + 0.019 * w;
      return [(r - R - amp * (f1 - 0.42) - amp * 0.4 * (f2 - 0.4)) * 0.74, hem + 0.012 * sin(a * 2 + 1) + 0.06 * max(0, 1 - 1.12 * (r / R) ** 2) - y];
    };
    const col = inF(TF, (x, y, z) => { const [d, low] = tube(x, y, z); return max(smax(d, low, 0.02), y - TL * 1.07); });
    const inside = inF(TF, (x, y, z) => tube(x, y, z)[0] + 0.014 - 1.6 * max(0, hem + 0.02 - y) - 3 * max(0, abs(x) - 0.165 * W) * sst(0.1, 0.24, y));
    const under = U(0.05, torso), base0 = (x, y, z) => smin(col(x, y, z), max(under(x, y, z) - 0.012 - gr, 0.42 * TL - ((x - pel.x) * up.x + (y - pel.y) * up.y + (z - pel.z) * up.z)), 0.03);
    let base = base0, cuts;
    const collar = (d, w) => U(0.02, cone(at(0.99, 0.05), at(1.35, 0.12), w, w * 1.3), cone(at(1, -0.03), at(1.35, -0.03), w * 0.85, w * 1.3), ell(TF, 0, TL - d * 0.35, 0.13, w * 0.75, d, 0.1));
    if (o.sleeves) {
      const L = o.sleeves, sl = A.map(a => { const e0 = a.sj.clone().addScaledVector(a.UF.Y, L).add(V(0, -0.012, 0)), c = cone(a.sj.clone().addScaledVector(sh, -a.s * 0.03), e0, 0.092 * a.m, 0.108 * a.m); return (x, y, z) => { const p = a.UF.loc(V(x, y, z)), r = sqrt(p.x * p.x + p.z * p.z) / (0.105 * a.m); return smax(c(x, y, z) - ridge(x * 9 + 2, y * 9, z * 9) * 0.016 + 0.008, p.y - L + 0.05 * max(0, 1 - 1.15 * r * r), 0.02); }; });
      base = (x, y, z) => smin(base0(x, y, z), smin(sl[0](x, y, z), sl[1](x, y, z), 0.01), 0.05); cuts = [collar(0.05, 0.075)];
    } else cuts = [...A.map(a => cone(at(0.86).addScaledVector(sh, a.s * 0.155 * W), a.sj.clone().addScaledVector(sh, a.s * 0.25).addScaledVector(up, 0.02), 0.088 * o.arm * 0.9, 0.088 * o.arm * 1.25)), collar(o.v, 0.082)];
    const cut = (x, y, z) => { let d = 9; for (const c of cuts) d = min(d, c(x, y, z)); return d; }, f0 = (x, y, z) => smax(base(x, y, z), -cut(x, y, z), 0.008), f = under0 ? (x, y, z) => smax(f0(x, y, z), under0(x, y, z), 0.01) : f0;
    const bx = box([at(1.12, 0.24, 0.27 * W), at(1.12, -0.24, -0.27 * W), TF.at(0.3 * W, hem, 0.26), TF.at(-0.3 * W, hem, -0.26), ...(o.sleeves ? A.map(a => a.sj.clone().addScaledVector(a.UF.Y, o.sleeves + 0.06)) : [])], 0.03);
    // Undersides are painted black so the solid shape reads as open cloth.
    const dark = (p, n) => { const y = TF.loc(p).y; if (y < hem + 0.09 && n.dot(up) < -0.35) return true; return !!o.sleeves && A.some(a => { const q = a.UF.loc(p); return q.y > o.sleeves - 0.07 && n.dot(a.UF.Y) > 0.45 && Math.hypot(q.x, q.z) < 0.1 * a.m; }); };
    const piped = o.trim && !o.sleeves; // the trim under the arms is also painted on the cloth, by distance from the arm holes (L.z), so its edge stays clean
    const top = TL * 1.08 - hem, base1 = hex(o.color), trim = hex(o.trim || o.color);
    mats[group] = { color: o.color, rough: 0.72, art: o.art, code: (o.art ? `vec2 u=vec2((vON.z>0.?L.x:-L.x)/.6+.5,(L.y-(${hem.toFixed(3)}))/${top.toFixed(3)});u.x=clamp(u.x,.002,.998)*.5+(vON.z>0.?0.:.5);vec2 k=vec2(vON.z>0.?1.:-1.,1.)/vec2(1.2,${top.toFixed(3)});vec4 t=texture2DGradEXT(art,u,dFdx(L.xy)*k,dFdy(L.xy)*k);C=mix(C,t.rgb,t.a);` : '') + (o.trim ? `if(L.y<${(hem + 0.034).toFixed(3)}${piped ? '||L.z<.0235' : ''})C=${glc(o.trim)};` : '') + 'C*=.92+.1*nn(L.xy*260.);' };
    const pt = part({ name: group, group, f, box: bx, h: 0.0135, loc: p => { const L = TF.loc(p); if (piped) L.z = min(0.1, cuts[0](p.x, p.y, p.z), cuts[1](p.x, p.y, p.z)) + 0.012 * max(...A.map(a => sst(-0.03, 0.02, p.clone().sub(a.sj).dot(up)))); return L; }, weights: topW, dark, hide: 0.012, covers: [{ f: trunk }], tint: (p, L) => o.trim && L.y < hem + 0.034 ? trim : base1 });
    if (piped) part({ name: 'piping', group: 'misc', f: (x, y, z) => smax(base(x, y, z) - 0.006, abs(cut(x, y, z) - 0.012) - 0.0125, 0.012), box: bx, h: 0.0078, weights: topW, color: o.trim, noAO: true, hide: 0.003, covers: [{ f }, { f: trunk }] });
    pt.inside = inside; return pt;
  };
  const cover = []; if (sp.jersey) cover.push(shirt(sp.jersey, 'top')); if (sp.tee) cover.unshift(shirt(sp.tee, 'tee', cover[0] && cover[0].inside));
  const outer = cover[cover.length - 1];

  // ------------------------------------------------------------- shorts or jeans
  const b = sp.bottom, waist = U(0.05, ell(HF, 0, 0, 0, 0.183 * W, 0.13, 0.142 * W)), shortEnd = 1.05 * 0.47;
  const legs = Lg.map((l, side) => {
    if (b.jeans) {
      const e1 = l.end.clone().addScaledVector(l.SF.Y, -0.012), a1 = cone(l.j, l.mid, 0.125 * W * b.fit, 0.108 * b.fit), a2 = cone(l.mid, e1, 0.106 * b.fit, 0.128 * b.fit), L = l.mid.distanceTo(e1);
      return (x, y, z) => { const p = l.SF.loc(V(x, y, z)), t = p.y, st = sst(0.1, 0.42, t), kn = exp(-t * t * 90), rg = ridge(p.x * 5 + p.z * 4, t * 15 + p.x * 4, p.z * 5 + 2), rg2 = ridge(x * 8 + 4, y * 4, z * 8), r = sqrt(p.x * p.x + p.z * p.z) / (0.128 * b.fit); const split = -0.12 + 0.134 * sst(-0.36, -0.24, t); // two separate legs, or the cloth webs between them in a wide stance
        return smax(smax((smin(a1(x, y, z), a2(x, y, z), 0.05) - (rg * (0.012 + 0.026 * st + 0.014 * kn) + rg2 * 0.014) + 0.014) * 0.8, split - (side ? -x : x), 0.03), t - L + 0.04 * max(0, 1 - 1.15 * r * r), 0.018); };
    }
    const kEnd = l.j.clone().addScaledVector(l.TFm.Y, shortEnd), a1 = cone(l.j, kEnd, 0.128 * W, 0.17 * b.fit);
    return (x, y, z) => {
      const p = l.TFm.loc(V(x, y, z)), t = p.y - shortEnd, lo = sst(-0.42, 0, t), an = atan2(p.z, p.x), r = sqrt(p.x * p.x + p.z * p.z) / (0.17 * b.fit);
      const n = ridge(cos(an) * 1.7 + l.s * 3, sin(an) * 1.7 + t * 1.1, t * 2.4 + 5) * (0.012 + 0.03 * lo) + ridge(cos(an) * 3.1, sin(an) * 3.1 + t * 2.5, t * 4 + l.s) * (0.006 + 0.01 * lo) + ridge(x * 7, y * 13, z * 7 + 4) * 0.01 * (1 - lo);
      const split = -0.12 + 0.137 * sst(-0.37, -0.26, t); // keep the two legs apart below the crotch, or shorts read as a skirt
      return smax(smax((a1(x, y, z) - n + 0.016) * 0.8, split - (side ? -x : x), 0.05), t + 0.01 * sin(an * 2 + 1) + 0.055 * max(0, 1 - 1.12 * r * r), 0.02);
    };
  });
  const bottomF = (x, y, z) => smax(smin(smin(legs[0](x, y, z), legs[1](x, y, z), 0.018), waist(x, y, z) - ridge(x * 8, y * 5, z * 8) * 0.012 + 0.006, 0.06), cover[0].inside(x, y, z), 0.012);
  const legLoc = p => { const l = Lg[p.x > 0 ? 0 : 1], v = l.TFm.loc(p); return V(v.x * Math.sign(l.TFm.X.x) * l.s, v.y, v.z); };
  mats.bottom = { color: b.color, rough: b.jeans ? 0.92 : 0.66, code: b.jeans
    ? 'float wv=nn(L.xy*vec2(700.,120.))*.5+nn(L.zy*vec2(700.,120.))*.5,wear=smoothstep(.16,0.,abs(L.z-.1))*smoothstep(.1,.5,L.y)*smoothstep(.75,.45,L.y);C=mix(C,C*1.9+vec3(.03,.035,.04),wear*.55);C*=.8+.34*wv;'
    : `float a=abs(L.z);if(L.x>0.&&L.y>-.12){if(a<.055)C=${glc(b.trim)};if(a<.034)C=${glc(b.trim2 || b.color)};}C*=.92+.1*nn(L.xy*260.);` };
  const bRGB = hex(b.color), tRGB = hex(b.trim || b.color);
  const bottom = part({ name: 'bottom', group: 'bottom', f: bottomF, box: box([...Lg.flatMap(l => [l.j, l.mid, ...(b.jeans ? [l.end] : [])]), HF.at(0, 0.1, 0)], 0.19), h: 0.0135, loc: legLoc, weights: legW(b.jeans), hide: 0.02, covers: [outer], tint: (p, L) => !b.jeans && L.x > 0 && L.y > -0.12 && abs(L.z) < 0.05 ? tRGB : bRGB,
    dark: (p, n) => { const l = Lg[p.x > 0 ? 0 : 1], ax = b.jeans ? l.SF : l.TFm, t = ax.loc(p).y; return n.dot(ax.Y) > 0.4 && t > (b.jeans ? 0.38 : shortEnd - 0.09); } });

  // ------------------------------------------------------------- feet
  const shoes = Lg.map(l => {
    const s = sp.shoe, k = 1.13, F0 = F['foot' + l.c], E = (x, y, z, a, bb, c) => ell(F0, x * k, y * k, z * k, a * k, bb * k, c * k), boot = s.boot, hi = boot ? 0.13 : 0.085, at0 = (x, y, z) => F0.at(x * k, y * k, z * k);
    const upper = U(0.032 * k, E(0, -0.028, -0.035, 0.043, 0.05, 0.05), E(0, -0.03, 0.04, 0.045, 0.047, 0.085), E(l.s * -0.004, -0.05, 0.145, boot ? 0.054 : 0.05, boot ? 0.04 : 0.031, 0.062), cone(at0(0, -0.02, -0.012), at0(0, hi, -0.02), 0.049 * k, (boot ? 0.066 : 0.056) * k));
    const sole = inF(F0, (x, y, z) => { x /= k; y /= k; z /= k; const t = max(0, min(1, (z + 0.05) / 0.2)), cx = l.s * -0.006 * t, r = 0.046 + 0.012 * sst(0.3, 1, t) - 0.007 * sin(t * PI) * 0.8, dz = z - (-0.05 + 0.2 * t), d = sqrt((x - cx) ** 2 + dz * dz) - r - (boot ? 0.007 : 0.004), top = -0.062 + 0.012 * sst(0.8, 1, t) + 0.004 * sst(0.2, 0, t), th = boot ? 0.036 : 0.03, yy = abs(y - (top - th / 2)) - th / 2, g = max(d + 0.008, 0), w = max(yy + 0.008, 0); return (sqrt(g * g + w * w) + min(max(d, yy) + 0.008, 0) - 0.008) * k; });
    const collar = boot ? E(0, hi, -0.02, 0.072, 0.022, 0.075) : E(0, hi, -0.02, 0.058, 0.016, 0.062), tongue = cone(at0(0, -0.01, 0.095), at0(0, hi + 0.02, 0.03), 0.024 * k, 0.027 * k), lace = [];
    for (let i = 0; i < 6; i++) { const t = i / 5, z = 0.092 - 0.115 * t, y = boot ? 0.004 + 0.115 * t * t + 0.02 * t : -0.006 + 0.085 * t * t + 0.012 * t; lace.push(cone(at0(-0.022, y, z), at0(0.022, y + 0.002, z - 0.004), 0.0052 * k, 0.0052 * k)); }
    mats.shoes = { color: '#ffffff', rough: boot ? 0.9 : 0.45, code: `vec3 F=L/${k};float so=step(F.y,-.058+.012*smoothstep(.1,.16,F.z));vec3 U2=${glc(s.c2)};C=${glc(s.color)};` + (boot ? 'C*=.86+.22*fb(F.xz*40.);if(F.y>.108)C=U2;' : `C=mix(C,U2,step(F.z,-.012-.35*(F.y+.02))*step(F.y,.06));if(F.z>.112)C=mix(C,U2,smoothstep(0.,.006,F.z-.118+F.y*.2));C=mix(C,${glc(s.c3 || s.c2)},step(abs(F.y+.028-(F.z-.02)*.35),.008)*step(-.03,F.z)*step(F.z,.085));if(F.y>.074)C=U2;`) +
      `float ls=0.;for(int i=0;i<6;i++){float t=float(i)/5.,z=.092-.115*t,y=${boot ? '.004+.115*t*t+.02*t' : '-.006+.085*t*t+.012*t'};if(abs(F.x)<.026&&length(vec2(F.z-z,F.y-y))<.0085)ls=1.;}C=mix(C,${glc(s.lace || '#ffffff')},ls);C=mix(C,${glc(s.sole)},so);${boot ? '' : `if(F.y<-.084)C=${glc(s.out || s.c2)};if(so>.5&&abs(F.y+.074)<.0022)C*=.6;`}C*=.93+.1*nn(F.xy*220.);` };
    const cU = hex(s.color), c2 = hex(s.c2), cS = hex(s.sole);
    const shoe = part({ name: 'shoe' + l.c, group: 'shoes', f: U(0.004 * k, U(0.01 * k, upper, tongue), sole, collar, ...lace), box: box([at0(0, -0.1, -0.1), at0(0, -0.1, 0.21), at0(0, hi + 0.03, -0.08), at0(0, hi + 0.03, 0.05)], 0.065), h: fan ? 0.0072 : 0.0078, loc: p => F0.loc(p), hide: b.jeans ? 0.02 : 0, covers: b.jeans ? [bottom] : [],
      weights: p => { const w = b.jeans ? 0 : 0.5 * sst(0.05, 0.12, F0.loc(p).y); return [[B['foot' + l.c], 1 - w], [B['calf' + l.c], w]]; }, tint: (p, L) => { const y = L.y / k, z = L.z / k; return y < -0.056 ? cS : y > 0.074 || (!boot && (z > 0.118 || z < -0.012 - 0.35 * (y + 0.02))) ? c2 : cU; } });
    if (!b.jeans) {
      const sF = aim(l.end, l.SF.Y.clone().multiplyScalar(-1), l.SF.Z), H1 = 0.21, white = hex('#f4f2ee'), stripe = hex(s.sockT || '#f4f2ee');
      part({ name: 'sock' + l.c, group: 'misc', f: (x, y, z) => { const t = (x - l.end.x) * sF.Y.x + (y - l.end.y) * sF.Y.y + (z - l.end.z) * sF.Y.z; return max(l.f(x, y, z) - 0.0065 - 0.002 * ridge(x * 20, t * 60, z * 20), t - H1, -t); }, box: box([l.end, l.end.clone().addScaledVector(sF.Y, H1)], 0.08), h: 0.0085, hide: 0.008, covers: [shoe], weights: p => { const w = sst(0.1, 0.01, sF.loc(p).y); return [[B['foot' + l.c], w], [B['calf' + l.c], 1 - w]]; }, tint: p => { const y = sF.loc(p).y; return y > H1 - 0.045 && y < H1 - 0.02 ? stripe : white; } });
    }
    return shoe;
  });
  // Skin under a shirt, and the armpit at the edge of it, moves with the shirt, or it folds out through the side when the arms go up.
  // The armpit also sits a little deeper, and is painted for a raised arm: nobody sees it otherwise.
  const under = p => min(...cover.map(c => c.f(p.x, p.y, p.z))), pit = p => p.distanceTo(hc) < 0.15 ? 0 : max(...A.map(a => { const q = p.clone().sub(a.sj); return q.length() > 0.2 ? 0 : sst(0.1, 0.045, a.UF.loc(p).y) * sst(0.01, -0.03, q.dot(up)); })) * sst(0.08, 0.13, abs(TF.loc(p).x));
  skinPart.weights = p => { const d = under(p), k = max(sst(0, -0.01, d), pit(p) * sst(0.032, 0.008, d)), w = skinW(p); return k ? [...w.map(([b, v]) => [b, v * (1 - k)]), ...topW(p).map(([b, v]) => [b, v * k])] : w; };
  skinPart.sink = p => 0.007 * pit(p) * sst(0.032, 0.008, under(p)) + (sp.tee ? 0.016 * sst(0, -0.012, under(p)) : 0); skinPart.light = p => 0.5 * pit(p); if (sp.tee && sp.jersey) cover[0].sink = p => 0.02 * sst(0.018, 0.003, outer.f(p.x, p.y, p.z));
  if (sp.tee && sp.jersey) for (const c of cover) c.light = p => 0.7 * max(...A.map(a => sst(0.3, 0.2, p.distanceTo(a.sj)) * sst(0.05, 0.1, a.s * TF.loc(p).x))) * sst(0.02, -0.03, TF.loc(p).y - TF.loc(A[0].sj).y);
  skinPart.covers = [outer, bottom, ...shoes]; if (cover.length > 1) { cover[0].covers.push(outer, bottom); skinPart.covers.push(cover[0]); }

  // ------------------------------------------------------------- chain
  if (sp.chain) {
    const n = 74, g = { P: [], N: [], idx: [], L: [] }, tor = new T.TorusGeometry(0.0082, 0.0029, 5, 9), pt = t => { const a = t * PI * 2 - PI / 2, v = sin(a); return at(0.93).addScaledVector(sh, -cos(a) * 0.1).addScaledVector(fw, v < 0 ? -0.07 : 0.14 + 0.07 * v).addScaledVector(up, v < 0 ? 0.05 : 0.05 - 0.2 * v * sp.chain); };
    for (let i = 0; i < n; i++) {
      const o = new T.Object3D(); o.position.copy(pt(i / n)); o.quaternion.setFromUnitVectors(V(1, 0, 0), pt(i / n + 0.004).sub(o.position).normalize()); o.rotateX(i % 2 ? 0 : PI / 2); o.updateMatrix(); const k = tor.clone().applyMatrix4(o.matrix), b0 = g.P.length / 3;
      g.P.push(...k.attributes.position.array); g.N.push(...k.attributes.normal.array); g.idx.push(...[...k.index.array].map(v => v + b0));
    }
    g.L = g.P.slice(); mats.chain = { color: '#ffc44d', rough: 0.24, metal: 1, code: '' };
    part({ name: 'chain', group: 'chain', geo: g, weights: p => { const w = sst(0.5, 0.38, TF.loc(p).y); return [[B.chain, w], [B.chest, 1 - w]]; }, color: '#ffc44d' });
  }
  if (fan) for (const k in mats) delete mats[k]; if (fan) mats.all = { color: '#ffffff', rough: 0.78, tint: true, code: '' };
  return { parts, mats, rig: { W, K } };
}
module.exports = { sculpt };
