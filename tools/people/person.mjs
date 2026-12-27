// Reads one person of the Rocketbox library and hands them back as loose triangles, already standing in the game's starting pose with the build we ask for.
import * as T from 'three'; import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
globalThis.window = globalThis.self = globalThis; globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(v) {} }) }; globalThis.THREE = T;
const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js'); export const R = createRequire(import.meta.url)('../../js/rig.js'); const B = R.B, LEN = R.LEN;
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), sst = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }; const lerp = (a, b, t) => a + (b - a) * t;
const load = file => { const b = fs.readFileSync(file), w = console.warn; console.warn = () => {}; try { const g = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ''); g.updateMatrixWorld(true); return g; } finally { console.warn = w; } };

export function person(lib, from, o) {
  const root = load(path.join(lib, 'Assets/Avatars', from, 'Export', from.split('/')[1] + '.fbx')), J = {}; let mesh; root.traverse(n => { if (n.isBone) J[n.name.replace('Bip01_', '')] = V().setFromMatrixPosition(n.matrixWorld).multiplyScalar(0.01); if (n.isSkinnedMesh && /hipoly/.test(n.name)) mesh = n; });
  const rig = { W: o.W, S: o.S, K: o.K || 1.06, hands: o.hands || 0.95 }; if (o.tall) rig.tall = o.tall; const F = R.frames(); R.solve(R.pose(), rig, F); const org = b => V().setFromMatrixPosition(F[B[b]]);
  // Every bone of theirs is laid over the matching bone of ours: turned, stretched to our length, and made as thick as the build says.
  const aim = (at, d, hint) => { const y = d.clone().normalize(), z = hint.clone().addScaledVector(y, -hint.dot(y)).normalize(); return new T.Matrix4().makeBasis(V().crossVectors(y, z), y, z).setPosition(at); };
  const warp = {}, put = (src, b, S, k) => { warp[src] = F[B[b]].clone().multiply(new T.Matrix4().makeScale(...k)).multiply(S.clone().invert()); };
  for (const c of ['L', 'R']) {
    const sh = J[c + '_UpperArm'], el = J[c + '_Forearm'], wr = J[c + '_Hand'], u = wr.clone().sub(sh).normalize(), po = el.clone().sub(sh); po.addScaledVector(u, -po.dot(u)); const inner = po.clone().negate();
    put(c + '_UpperArm', 'arm' + c, aim(sh, el.clone().sub(sh), inner), [o.arm, LEN.arm / el.distanceTo(sh), o.arm]); put(c + '_Forearm', 'fore' + c, aim(el, wr.clone().sub(el), inner), [o.fore, LEN.fore / wr.distanceTo(el), o.fore]);
    const f = k => J[`${c}_Finger${k}`], hd = f(2).clone().add(f(3)).multiplyScalar(0.5).sub(wr).normalize(), th = f(1).clone().sub(f(4)), palm = c === 'L' ? V().crossVectors(hd, th) : V().crossVectors(th, hd), hk = R.HAND.scale(rig); th.normalize(); palm.normalize();
    put(c + '_Hand', 'hand' + c, aim(wr, hd, palm), [o.hand, 0.0925 * hk / f(2).distanceTo(wr), o.hand]);
    for (let k = 1; k <= 4; k++) { const a = f(k), b = f(k + '1'), d = f(k + '2'), H = R.HAND.fingers[k - 1]; put(`${c}_Finger${k}`, `f${k - 1}a${c}`, aim(a, b.clone().sub(a), palm), [o.hand, H[3] * hk / a.distanceTo(b), o.hand]); put(`${c}_Finger${k}1`, `f${k - 1}b${c}`, aim(b, d.clone().sub(b), palm), [o.hand, H[4] * hk / (b.distanceTo(d) * 1.95), o.hand]); warp[`${c}_Finger${k}2`] = warp[`${c}_Finger${k}1`]; }
    { const a = f('0'), b = f('01'), d = f('02'), n = th.clone().multiplyScalar(-0.55).addScaledVector(palm, 0.75).addScaledVector(hd, 0.3), l0 = R.HAND.thumb[1] * hk, l1 = R.HAND.thumb[2] * hk; put(c + '_Finger0', 'tha' + c, aim(a, d.clone().sub(a), n), [o.hand, l0 / d.distanceTo(a), o.hand]); warp[c + '_Finger01'] = warp[c + '_Finger0']; put(c + '_Finger02', 'thb' + c, aim(d, d.clone().sub(b), n), [o.hand, l1 / (d.distanceTo(b) * 1.05), o.hand]); }
    const hp = J[c + '_Thigh'], kn = J[c + '_Calf'], an = J[c + '_Foot'], to = J[c + '_Toe0'], fw = V(0, 0, 1);
    put(c + '_Thigh', 'thigh' + c, aim(hp, kn.clone().sub(hp), fw), [o.thigh, LEN.thigh / kn.distanceTo(hp), o.thigh]); put(c + '_Calf', 'calf' + c, aim(kn, an.clone().sub(kn), fw), [o.calf, LEN.calf / an.distanceTo(kn), o.calf]);
    const td = to.clone().sub(an); td.y = 0; const z = td.normalize(), y = V(0, 1, 0); put(c + '_Foot', 'foot' + c, new T.Matrix4().makeBasis(V().crossVectors(y, z), y, z).setPosition(an), [o.foot, LEN.ankle / an.y, o.foot]); warp[c + '_Toe0'] = warp[c + '_Foot'];
  }
  // The trunk has no single bone to follow, so it is stretched between the hips and the shoulders.
  const hipS = J.L_Thigh, shS = J.L_UpperArm, hipG = org('thighL'), shG = org('armL');
  const trunk = p => { const t = (p.y - hipS.y) / (shS.y - hipS.y), q = Math.max(0, Math.min(1, t)), up = p.y > shS.y, a = sst(0, 0.1, p.y - shS.y), kx = up ? lerp(shG.x / shS.x, o.up, a) : lerp(hipG.x / hipS.x * o.waist, shG.x / shS.x, sst(0.1, 0.95, q)), y = up ? shG.y + (p.y - shS.y) * o.up : hipG.y + (p.y - hipS.y) * (shG.y - hipG.y) / (shS.y - hipS.y), c = 1 + ((o.chest || 1) - 1) * sst(0.3, 0.68, t) * (1 - sst(0.86, 1.08, t)) + ((o.belly || 1) - 1) * sst(0.02, 0.3, t) * (1 - sst(0.38, 0.72, t)); return V(p.x * kx * c, y, (p.z - lerp(hipS.z, shS.z, q)) * c * lerp(o.deep, o.up, up ? a : 0) + lerp(hipG.z, shG.z - 0.01, q)); };
  const W = (b, p) => warp[b] ? p.clone().applyMatrix4(warp[b]) : trunk(p), inv = { L: F[B.foreL].clone().invert(), R: F[B.foreR].clone().invert() };
  // Which of our bones moves a point that follows bone b of theirs.
  const follow = (b, p, w, out) => { const add = (k, q) => q > 0 && out.set(B[k], (out.get(B[k]) || 0) + w * q), c = b[0], n = b.slice(2); let m;
    if (n === 'UpperArm') add('arm' + c, 1); else if (n === 'Forearm') { const q = sst(0.05, 0.24, V().copy(p).applyMatrix4(inv[c]).y); add('fore' + c, 1 - q); add('wrist' + c, q); }
    else if (n === 'Hand') add('hand' + c, 1); else if (n === 'Thigh') add('thigh' + c, 1); else if (n === 'Calf') add('calf' + c, 1); else if (n === 'Foot' || n === 'Toe0') add('foot' + c, 1); else if (n === 'Clavicle') add('clav' + c, 1);
    else if (m = /^Finger(\d)(\d?)$/.exec(n)) { const k = +m[1]; add(k ? `f${k - 1}${m[2] ? 'b' : 'a'}${c}` : `th${m[2] === '2' ? 'b' : 'a'}${c}`, 1); }
    else if (b === 'Bip01' || b === 'Pelvis') add('hips', 1); else if (b === 'Spine') { add('hips', 0.45); add('spine', 0.55); } else if (b === 'Spine1') { add('spine', 0.6); add('chest', 0.4); } else if (b === 'Spine2') add('chest', 1); else if (b === 'Neck') add('neck', 1); else add('head', 1); };
  const g = mesh.geometry, at = g.attributes, bones = mesh.skeleton.bones.map(b => b.name.replace('Bip01_', '')), t1 = V(), t2 = V(), tris = [], names = [].concat(mesh.material).map(m => m.name); mesh.skeleton.update();
  const vert = i => {
    const p = V().fromBufferAttribute(at.position, i), n0 = V().fromBufferAttribute(at.normal, i), q = p.clone().addScaledVector(n0, 0.5); for (const v of [p, q]) { mesh.applyBoneTransform(i, v); v.applyMatrix4(mesh.matrixWorld).multiplyScalar(0.01); }
    const nm = q.sub(p).normalize(), ws = []; for (let j = 0; j < 4; j++) { const w = at.skinWeight.getComponent(i, j); if (w > 0.001) ws.push([bones[at.skinIndex.getComponent(i, j)], w]); } const tot = ws.reduce((a, b) => a + b[1], 0);
    const go = q => { const r = V(); for (const [b, w] of ws) r.addScaledVector(W(b, q), w / tot); return r; }; t1.crossVectors(nm, Math.abs(nm.y) < 0.9 ? V(0, 1, 0) : V(1, 0, 0)).normalize(); t2.crossVectors(nm, t1);
    const p0 = go(p), e = 0.0005, d1 = go(p.clone().addScaledVector(t1, e)).sub(p0), d2 = go(p.clone().addScaledVector(t2, e)).sub(p0), w = new Map(); for (const [b, k] of ws) follow(b, p0, k / tot, w);
    return { p: p0, n: V().crossVectors(d1, d2).normalize(), u: at.uv.getX(i), v: at.uv.getY(i), w, y0: p.y, top: ws.slice().sort((a, b) => b[1] - a[1])[0][0] };
  };
  for (const gr of g.groups.length ? g.groups : [{ start: 0, count: at.position.count, materialIndex: 0 }]) { const nm = names[gr.materialIndex], kind = /head/.test(nm) ? 'head' : /opac/.test(nm) ? 'hair' : 'body'; for (let i = gr.start; i < gr.start + gr.count; i += 3) tris.push({ v: [vert(i), vert(i + 1), vert(i + 2)], kind }); }
  // What each piece of the body picture is: a leg (trousers or skin), a hand, a shoe, or the top.
  for (const t of tris) if (t.kind === 'body') { const u = t.v.map(q => q.u), side = Math.max(...u) < 0.31 || Math.min(...u) > 0.69; t.part = t.v.some(q => /Hand|Finger/.test(q.top)) ? 'hand' : side && t.v.every(q => /Thigh|Calf|Pelvis|Spine$|Bip01|Foot/.test(q.top)) && t.v[0].y0 < 1.1 ? 'leg' : t.v.every(q => q.y0 < 0.35) ? 'shoe' : 'top'; }
  return { tris, rig, org };
}
