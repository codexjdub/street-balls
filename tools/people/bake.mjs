// Turns people from the Rocketbox library into the game's players and fans: node tools/people/bake.mjs path/to/Microsoft-Rocketbox [tempo crowd ...]
import * as T from 'three'; import fs from 'fs'; import os from 'os'; import path from 'path'; import { spawn } from 'child_process'; import { fileURLToPath } from 'url';
import { person, R, V, sst } from './person.mjs'; import { players, crowd, LEGS } from './cast.mjs'; import { bodice, panels, heels } from './qipao.mjs'; import { updo, features } from './updo.mjs'; import { copy, mid, sort, slim, thighs, chest, cheeks, calm, sew, fringe, round, muscle, armholes, longHair, neckDown } from './shape.mjs';
const B = R.B, here = path.dirname(fileURLToPath(import.meta.url)), models = path.join(here, '../../assets/models'), [lib, ...only] = process.argv.slice(2), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'people-')); if (!lib) { console.log('Where is the library? node tools/people/bake.mjs path/to/Microsoft-Rocketbox'); process.exit(1); }

// ---------------------------------------------------------------- tailoring
const depth = t => 1 - Math.max(...t.v.map(q => q.v)), isLeg = t => t.part === 'leg' && (t.low || depth(t) < 0.5), isShoe = t => (t.part === 'leg' || t.part === 'shoe') && !isLeg(t), LEGBONES = ['thighL', 'thighR', 'calfL', 'calfR', 'footL', 'footR'].map(k => B[k]);
function cutAt(list, y1) { // keeps what is above y1; every cut edge is remembered as t.rim
  const out = []; for (const t of list) {
    const up = t.v.map(q => q.p.y >= y1), n = up.filter(Boolean).length; if (n === 3) out.push({ ...t, v: t.v.map(copy) }); if (n === 3 || !n) continue;
    const i = n === 1 ? up.indexOf(true) : up.indexOf(false), [a, b, c] = [0, 1, 2].map(j => t.v[(i + j) % 3]), ab = mid(a, b, (a.p.y - y1) / (a.p.y - b.p.y)), ac = mid(a, c, (a.p.y - y1) / (a.p.y - c.p.y));
    if (n === 1) out.push({ ...t, v: [copy(a), ab, ac], rim: [ab, ac] }); else out.push({ ...t, v: [ab, copy(b), copy(c)] }, { ...t, v: [copy(ab), copy(c), ac], rim: [ac, null] });
  }
  for (const t of out) if (t.rim && !t.rim[1]) t.rim[1] = t.v[0]; return out;
}
// Loose pieces of a mesh, the largest first.
function pieces(list) {
  const par = new Map(), key = q => [q.p.x, q.p.y, q.p.z].map(v => v.toFixed(4)).join(), find = k => { while (par.get(k) !== k) k = par.get(k); return k; }, G = new Map();
  for (const t of list) { const ks = t.v.map(key); for (const k of ks) if (!par.has(k)) par.set(k, k); for (const k of ks.slice(1)) par.set(find(k), find(ks[0])); }
  for (const t of list) { const r = find(key(t.v[0])); (G.get(r) || G.set(r, []).get(r)).push(t); } return [...G.values()].sort((a, b) => b.length - a.length);
}
// Somebody else's face under her own hair. The library draws every head on the same layout, so a point with the same place on the picture is the same point of the face.
function newFace(heads, hair, theirs, slender = 0, also = null) {
  const key = q => q.u.toFixed(3) + ',' + q.v.toFixed(3) + (1 - q.v > 0.6 && q.u < 0.37 ? Math.sign(Math.round(q.p.x * 2000)) : ''), other = new Map(theirs.flatMap(t => t.v.map(q => [key(q), q]))), third = also && new Map(also.flatMap(t => t.v.map(q => [key(q), q]))), all = [...new Set(heads.flatMap(t => t.v))];
  const eye = q => Math.hypot(q.u - 0.265, 1 - q.v - 0.93) < 0.07 && q.p.z > 0.04, part = q => eye(q) || 1 - q.v > 0.62 && q.u < 0.145 ? 1 : 1 - q.v > 0.6 ? 0 : 1 - sst(0.8, 1.28, Math.hypot((q.u - 0.5) / 0.205, (1 - q.v - 0.36) / (q.v > 0.64 ? 0.13 : 0.23)));
  const known = all.filter(q => part(q) > 0 && other.has(key(q))).map(q => ({ q, d: (third && third.has(key(q)) ? other.get(key(q)).p.clone().lerp(third.get(key(q)).p, 0.5) : other.get(key(q)).p.clone()).sub(q.p), n: other.get(key(q)).n })), old = new Map(known.map(k => [k, k.q.p.clone()]));
  const guess = q => { const l = known.filter(k => !eye(q) || k.q.p.x * q.p.x > 0).map(k => [k, (k.q.u - q.u) ** 2 + (k.q.v - q.v) ** 2 + 4 * k.q.p.distanceToSquared(q.p)]).sort((a, b) => a[1] - b[1]).slice(0, 5), d = new THREE.Vector3(), n = new THREE.Vector3(); let s = 0; for (const [k, e] of l) { const w = 1 / (e + 1e-7); d.addScaledVector(k.d, w); n.addScaledVector(k.n, w); s += w; } return { q, d: d.divideScalar(s), n: n.normalize() }; }; // between the points that are known
  const near = (list, f) => { let b, e = 9; for (const k of list) { const c = f(k); if (c < e) { e = c; b = k; } } return [b, e]; };
  const moves = all.map(q => { const w = part(q); if (!w) return null; const k = known.find(k => k.q === q) || guess(q); return [q, k, w]; }).filter(Boolean);
  const locks = [...new Set(hair.flatMap(t => t.v))].map(q => { const [k, e] = near(known, k => k.q.p.distanceTo(q.p)); return e < 0.016 && [q, k, part(k.q) * (1 - sst(0.006, 0.016, e))]; }).filter(Boolean);
  const was = new Map(all.map(q => [q, q.p.clone()]));
  for (const [q, k, w] of moves) { q.p.addScaledVector(k.d, w); q.n.lerp(k.n, w).normalize(); }
  const front = moves.filter(([q]) => 1 - q.v < 0.6), even = front.map(([q, , w]) => { const [b, e] = near(front.map(m => m[0]), k => Math.hypot(k.u - 1 + q.u, k.v - q.v)); return e < 0.006 ? [q, new THREE.Vector3((q.p.x - b.p.x) / 2, (q.p.y + b.p.y) / 2, (q.p.z + b.p.z) / 2), w] : null; }).filter(Boolean);
  for (const [q, p, w] of even) q.p.lerp(p, 0.95 * w);
  const carry = (list, by) => { const d = new THREE.Vector3(); for (const [q] of by) d.add(q.p).sub(was.get(q)); if (by.length) d.divideScalar(by.length); for (const [q] of list) { q.p.copy(was.get(q)).add(d); } }; // the eyeballs and the inside of the mouth go along in one piece
  const mouth = moves.filter(([q]) => !eye(q) && 1 - q.v > 0.62); carry(mouth, front.filter(([q]) => Math.abs(q.u - 0.5) < 0.07 && Math.abs(1 - q.v - 0.415) < 0.03));
  for (const s of [1, -1]) { // bigger eyes: the lids open wider, the eyeball grows a little behind them
    const pair = moves.filter(([q]) => eye(q) && was.get(q).x * s > 0), ball = pair.map(m => m[0]), at0 = new THREE.Box3().setFromPoints(ball.map(q => was.get(q))).getCenter(new THREE.Vector3()); carry(pair, front.filter(([q]) => { const w = was.get(q); return Math.hypot(w.x - at0.x, w.y - at0.y) < 0.019 && w.z > at0.z; }));
    const box = new THREE.Box3().setFromPoints(ball.map(q => q.p)), c = box.getCenter(new THREE.Vector3()); for (const q of ball) { q.p.sub(c).multiplyScalar(1.15).add(c); q.p.z += 0.0002; }
    const open = q => { const dx = q.p.x - c.x, dy = q.p.y - c.y, d = Math.hypot(dx, dy * 1.15), k = 1 - sst(0.012, 0.034, d); if (q.p.z > c.z - 0.012) { q.p.x += dx * 0.2 * k; q.p.y += dy * 0.35 * k + 0.0009 * k * sst(0, 0.016, dx * s); q.p.z += 0.0018 * k; } };
    for (const [q] of front) if (q.p.x * s > 0) open(q); for (const [q] of locks) if (q.p.x * s > 0) q.lid = [open, s];
  }
  const eyes = moves.filter(([q]) => eye(q)).map(([q]) => q.p.y), ey = (Math.min(...eyes) + Math.max(...eyes)) / 2; for (const [q, , w] of front) q.p.x *= 1 - slender * w * sst(ey, ey - 0.075, q.p.y); for (const [q, , w] of front) { const at = ey - q.p.y, nose = sst(-0.012, 0.03, at) * (1 - sst(0.044, 0.056, at)) * (1 - sst(0.012, 0.03, Math.abs(q.p.x))), lips = sst(0.054, 0.062, at) * (1 - sst(0.078, 0.088, at)); q.p.x *= 1 - w * (0.12 * nose + 0.07 * lips); q.p.z -= 0.0010 * w * sst(-0.03, 0, at) * (1 - sst(0.006, 0.036, at)) * (1 - sst(0.0, 0.018, Math.abs(q.p.x))); q.p.y += 0.0022 * w * lips * sst(0.012, 0.024, Math.abs(q.p.x)); }
  const spot = new Map(), link = new Map(), rim = q => 1 - q.v < 0.62 ? sst(0.62, 0.95, Math.hypot((q.u - 0.5) / 0.205, (1 - q.v - 0.36) / (q.v > 0.64 ? 0.13 : 0.23))) * (1 - sst(1.5, 2, Math.hypot((q.u - 0.5) / 0.205, (1 - q.v - 0.36) / 0.23))) * sst(0.17, 0.2, 1 - q.v) : 0;
  for (const q of all) { const k = was.get(q).toArray().map(v => Math.round(v * 2e4)).join(); q.at = k; if (!spot.has(k)) { spot.set(k, { list: [], d: new THREE.Vector3(), n: new THREE.Vector3() }); link.set(k, new Set()); } spot.get(k).list.push(q); }
  for (const s of spot.values()) { for (const q of s.list) s.d.add(q.p).sub(was.get(q)); s.d.divideScalar(s.list.length); s.rim = Math.min(...s.list.map(rim)); }
  for (const t of heads) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (t.v[i].at !== t.v[j].at) link.get(t.v[i].at).add(t.v[j].at);
  for (let n = 0; n < 60; n++) { const next = []; for (const [k, s] of spot) if (s.rim > 0 && link.get(k).size) { const m = new THREE.Vector3(); for (const o of link.get(k)) m.add(spot.get(o).d); next.push([s, s.d.clone().lerp(m.divideScalar(link.get(k).size), 0.6 * s.rim)]); } for (const [s, d] of next) s.d.copy(d); } // one head runs smoothly into the other
  for (const s of spot.values()) if (s.rim > 0) for (const q of s.list) q.p.copy(was.get(q)).add(s.d);
  for (const t of heads) { const a = t.v[1].p.clone().sub(t.v[0].p).cross(t.v[2].p.clone().sub(t.v[0].p)); for (const q of t.v) spot.get(q.at).n.add(a); }
  for (const s of spot.values()) if (s.rim > 0 && s.n.lengthSq() > 0) { s.n.normalize(); for (const q of s.list) if (s.n.dot(q.n) > 0) q.n.lerp(s.n, s.rim).normalize(); } // and the light follows the new shape
  for (const [q, k, w] of locks) { q.p.addScaledVector(k.d, w); if (q.lid) q.lid[0](q); }
}
function dress(id, o) {
  const me = person(lib, o.from, o), donor = o.shorts || o.sneakers || o.bareChest ? person(lib, LEGS, o) : null, org = me.org, tris = [], add = (list, pic) => { for (const t of list) tris.push({ ...t, pic }); };
  const axis = (s, y) => { const c = s > 0 ? 'L' : 'R', a = org('thigh' + c), k = org('calf' + c), f = org('foot' + c); return y > k.y ? a.lerp(k, (a.y - y) / (a.y - k.y)) : k.lerp(f, (k.y - y) / (k.y - f.y)); }, around = (q, k) => { const a = axis(q.p.x > 0 ? 1 : -1, q.p.y); q.p.x = a.x + (q.p.x - a.x) * k; q.p.z = a.z + (q.p.z - a.z) * k; };
  if (o.slim) sort(me.tris); if (o.skirt) for (const t of me.tris) if (t.kind === 'body' && t.part === 'top' && t.v.every(q => q.p.y < 0.93)) { t.part = 'leg'; t.low = true; } const under = o.slim ? slim(me.tris, lib, o, isLeg, axis) : null;
  const hang = q => { const s = q.p.x > 0 ? 'L' : 'R'; let sum = 0; for (const b of LEGBONES) { sum += q.w.get(b) || 0; q.w.delete(b); } const c = 0.95 * sst(0.2, 0.46, org('thigh' + s).y - q.p.y); q.w.set(B['thigh' + s], sum * (1 - c)); q.w.set(B['cuff' + s], sum * c); }; // cloth follows the thigh, then hangs halfway between it and the shin
  const flare = (q, wide, y1) => around(q, 1 + (wide - 1) * sst(org('thighL').y - 0.06, y1, q.p.y)), tuck = (list, y1, by = 0.1) => { for (const t of list) for (const q of t.v) if (q.p.y > y1 - 0.02) around(q, 1 - by * sst(y1 - 0.02, y1 + 0.05, q.p.y)); return list; }; // legs stay clear of the cloth
  const hem = (cloth, y1, wide, tight) => { // the cut-off trousers get their width, a rim and an inside
    for (const t of cloth) for (const q of t.v) { flare(q, wide, y1); if (!tight) hang(q); } const inside = q => { const r = copy(q); r.p.addScaledVector(q.n, -0.007); r.n.negate(); return r; }, more = [];
    for (const t of cloth) if (t.v.every(q => q.p.y < y1 + 0.2)) { more.push({ v: [t.v[0], t.v[2], t.v[1]].map(inside), dim: 0.3 }); if (t.rim) { const [a, b] = t.rim, c = inside(a), d = inside(b); c.n.set(0, -1, 0); d.n.set(0, -1, 0); more.push({ v: [copy(a), c, copy(b)], dim: 0.8 }, { v: [copy(b), c, d], dim: 0.8 }); } }
    return [...cloth, ...more]; };
  let body = me.tris.filter(t => t.kind === 'body'); if (o.gown) body = [...bodice(person(lib, o.gown, o), me.tris.filter(t => t.kind === 'head'), org('neck').z), ...body.filter(t => isLeg(t) || isShoe(t))]; let theirs = donor && donor.tris.filter(t => t.kind === 'body');
  // Bare arms: the sleeves come off at the seam, and the arms and shoulders of the one with the bare legs go in, a little sunk under the cloth.
  const arm = t => t.part === 'hand' || t.part === 'top' && t.v.every(q => q.v < 0.58) && (Math.max(...t.v.map(q => q.u)) < 0.31 || Math.min(...t.v.map(q => q.u)) > 0.69), strap = [[0.29, 0.34], [0.303, 0.38], [0.34, 0.415], [0.42, 0.432], [0.52, 0.428], [0.57, 0.41], [0.597, 0.375], [0.606, 0.34]]; // where that shirt ends on the picture: height, distance from the side
  const shoulder = t => { const v = 1 - (t.v[0].v + t.v[1].v + t.v[2].v) / 3, u = (t.v[0].u + t.v[1].u + t.v[2].u) / 3, x = Math.min(u, 1 - u), i = strap.findIndex(p => p[0] > v); if (t.part !== 'top' || t.v[0].p.y < 1.2 || i < 1 || x < 0.3) return false; const [a, b] = [strap[i - 1], strap[i]]; return x < a[1] + (b[1] - a[1]) * (v - a[0]) / (b[0] - a[0]) + 0.004; };
  if (o.vest) { const bare = theirs.filter(t => arm(t) || shoulder(t)), done = new Set(), off = body.filter(arm); body = body.filter(t => !arm(t)); muscle(bare, org, o.muscles); for (const t of bare) if (!arm(t)) for (const q of t.v) if (!done.has(q)) { done.add(q); q.p.addScaledVector(q.n, -0.018 * sst(0.402, 0.43, Math.min(q.u, 1 - q.u))); } add(armholes(body.filter(t => t.part === 'top'), off), 'body'); add(bare, 'legs'); }
  if (o.bareChest) {
    const { to, wide } = o.longer, all = theirs.map(t => ({ ...t, v: t.v.map(copy) })), low = Math.min(...all.filter(t => isLeg(t) && depth(t) < 0.17).flatMap(t => t.v.map(q => q.p.y))), y0 = org('thighL').y - 0.075, k = (y0 - to) / (y0 - low), isCloth = t => t.part === 'top' && t.v.every(q => q.p.y < 0.98) || isLeg(t) && depth(t) < 0.187 && Math.max(...t.v.map(q => 1 - q.v)) < 0.2, cloth = all.filter(isCloth), legs = all.filter(t => (isLeg(t) || isShoe(t)) && !isCloth(t));
    for (const t of cloth) { t.part = 'cloth'; for (const q of t.v) { if (q.p.y < y0) q.p.y = y0 - (y0 - q.p.y) * k; flare(q, wide, to); if (q.p.y < y0) hang(q); const s = 1 + 0.03 * sst(0.96, 1.05, q.p.y), rise = 0.045 * sst(0.96, 1.09, q.p.y); q.p.x *= s; q.p.z *= s; q.p.y += rise; } }
    add(tuck(legs.filter(t => !(isLeg(t) && t.v.every(q => q.p.y > to + 0.24))), to), 'legs'); add(cloth, 'legs');
    const zn = org('neck').z, lean = s => t => ({ ...t, v: t.v.map(q => { const r = copy(q), z = 0.41 * (q.p.z - zn); r.p.y = s > 0 ? -(r.p.y + z) : -r.p.y - z; return r; }) }), nape = cutAt(me.tris.filter(t => t.kind === 'head').map(lean(1)), -o.nape).map(lean(-1)).map(t => ({ v: t.v, kind: 'body', part: 'top' })); for (const t of nape) for (const q of t.v) { q.u = 0.005 + 0.295 * q.u; q.v = 1 - (0.15 + 0.31 * (1 - q.v - 0.38) / 0.57); } // his neck and collarbones get a corner of the body's picture
    body = [...body.filter(t => !isShoe(t) && !(isLeg(t) && t.v.every(q => q.p.y < 1.02))).map(t => ({ ...t, v: t.v.map(copy), part: t.part === 'hand' ? 'hand' : 'top' })), ...nape]; muscle(body.filter(t => arm(t)), org, o.muscles); for (const t of body) for (const q of t.v) if (t.part === 'top' && Math.abs(q.p.x) < 0.25) { const s = 1 - 0.09 * sst(1.15, 1.11, q.p.y); q.p.x *= s; q.p.z *= s; } add(body, 'body'); theirs.splice(0, theirs.length, ...cloth, ...legs);
  }
  else if (o.bareLegs) { // her tights end at this height, over the bare legs they were fitted to
    const cut = o.bareLegs, low = q => { const r = copy(q); r.p.y = -r.p.y; return r; }; thighs([...body.filter(isLeg), ...under], org('thighL'), o); if (o.gown) for (const p of ['gown', 'body']) add(body.filter(t => !isLeg(t) && !isShoe(t) && t.pic === p), p); else add(body.filter(t => !isLeg(t) && !isShoe(t)), 'body');
    const over = cutAt(body.filter(isLeg), cut); for (const t of over) for (const q of t.v) if (q.p.y < cut + 0.3) { // tight cloth always sits just outside the leg
      const a = axis(q.p.x > 0 ? 1 : -1, q.p.y), d = new THREE.Vector3(q.p.x - a.x, 0, q.p.z - a.z), r = d.length(), ray = new THREE.Ray(new THREE.Vector3(a.x, q.p.y, a.z), d.normalize()), at = new THREE.Vector3(); let far = 0; for (const s of under) if (s.v[0].p.x * a.x > 0 && ray.intersectTriangle(s.v[0].p, s.v[1].p, s.v[2].p, false, at)) far = Math.max(far, at.distanceTo(ray.origin)); if (far < r + 0.05 && far + 0.01 > r) around(q, 1 + ((far + 0.01) / r - 1) * sst(cut + 0.3, cut + 0.2, q.p.y)); }
    add(hem(over, cut, 1, true).map(t => ({ ...t, part: 'cloth', low: false, v: t.v.map(q => o.gown ? { ...q, u: 0.5, v: 0.1 } : q) })), 'body'); const bare = (o.heels ? cutAt(under, 0.212) : under).filter(t => t.v.some(q => q.p.y < cut + 0.2) && t.v.some(q => q.p.y > 0.12)).map(t => ({ ...t, part: 'bare', v: t.v.map(q => { const r = copy(q); r.v = 1 - (1 - q.v - 0.66) / 0.34 * 0.4; return r; }) }));
    add(tuck(cutAt(bare.map(t => ({ ...t, v: t.v.map(low) })), -cut - 0.006).map(t => ({ part: 'bare', kind: 'body', v: t.v.map(low) })), cut, 0.12), 'legs'); const sock = by => cutAt(under.filter(t => t.v.some(q => q.p.y < 0.3) && t.v.every(q => q.p.y > 0.07)).map(t => ({ ...t, v: t.v.map(low) })), -0.205).map(t => ({ part: 'sock', kind: 'body', v: t.v.map(low).map(q => { const a = axis(q.p.x > 0 ? 1 : -1, q.p.y); around(q, 1 - 0.06 * sst(cut - 0.02, cut + 0.05, q.p.y)); q.u = 0.02 + 0.27 * Math.abs(Math.atan2(q.p.x - a.x, q.p.z - a.z)) / Math.PI; q.v = 1 - (0.42 + 0.07 * sst(0.21, 0.07, q.p.y)); q.p.addScaledVector(q.n, by); return q; }) })), socks = sock(0.006);
    if (o.heels) { const flip = t => ({ ...t, v: t.v.map(low) }); theirs = [...cutAt(heels(person(lib, o.heels, o).tris, under, axis, 0.224).map(flip), -0.224).map(flip), ...bare]; add(theirs.filter(t => t.part === 'pump'), 'legs'); }
    else { add([...theirs.filter(isShoe), ...socks], 'legs'); theirs.splice(0, theirs.length, ...theirs.filter(isShoe), ...socks, ...bare); }
  }
  else if (o.shorts) { const { cut, wide } = o.shorts; add(body.filter(t => !isLeg(t) && !isShoe(t)), 'body'); add(hem(cutAt(body.filter(isLeg), cut), cut, wide), 'body'); add(tuck(theirs.filter(t => isShoe(t) || isLeg(t) && depth(t) > 0.185 && t.v.some(q => q.p.y < cut + 0.22)), cut), 'legs'); }
  else if (o.sneakers) { add(body.filter(t => !isShoe(t)), 'body'); add(tuck(theirs.filter(t => isShoe(t) || isLeg(t) && t.v.some(q => q.p.y < (o.slim ? 0.13 : 0.36))), o.slim ? 0.1 : 0.26, o.slim ? 0.3 : 0.22), 'legs'); }
  else if (o.longer) { // short shorts made long, and the shirt let out to hang over them
    const cloth = [], rest = [], low = Math.min(...body.filter(t => isLeg(t) && depth(t) < 0.17).flatMap(t => t.v.map(q => q.p.y))), y0 = org('thighL').y - 0.075, k = (y0 - o.longer.to) / (y0 - low);
    for (const t of body) (t.part === 'top' && t.v.every(q => q.p.y < 0.98) || isLeg(t) && depth(t) < 0.187 && Math.max(...t.v.map(q => 1 - q.v)) < 0.2 ? cloth : rest).push({ ...t, v: t.v.map(copy) });
    for (const t of cloth) for (const q of t.v) { if (q.p.y < y0) q.p.y = y0 - (y0 - q.p.y) * k; flare(q, o.longer.wide, o.longer.to); if (q.p.y < y0) hang(q); const s = 1 - 0.1 * sst(0.9, 0.97, q.p.y); q.p.x *= s; q.p.z *= s; }
    for (const t of rest) if (t.part === 'top' && !arm(t)) for (const q of t.v) if (q.p.y < 1.2) { const s = 1 + 0.07 * sst(1.2, 1.04, q.p.y); q.p.y -= (1.2 - q.p.y) * 0.32; q.p.x *= s; q.p.z *= s; }
    const legs = rest.filter(t => isLeg(t) || isShoe(t)); add(tuck(legs.filter(t => !(isLeg(t) && t.v.every(q => q.p.y > o.longer.to + 0.24))), o.longer.to), 'body'); add(rest.filter(t => !legs.includes(t)), 'body'); add(cloth, 'body'); // only the legs are tucked in, never the arms
  } else add(body, 'body');
  // The head may be somebody else's. Its neck widens to fill the collar.
  const headed = o.head ? person(lib, o.head, o) : me, crown = org('head'), hair = (o.hairOf ? person(lib, o.hairOf, o) : headed).tris.filter(t => t.kind === 'hair' && (!o.hairOf || t.v.every(q => q.p.z > 0))); let heads = headed.tris.filter(t => t.kind === 'head');
  if (o.face) newFace(heads, hair, person(lib, o.face, o).tris.filter(t => t.kind === 'head'), o.slender, o.partly && person(lib, o.partly, o).tris.filter(t => t.kind === 'head'));
  if (o.updo) features(heads, hair);
  if (o.bare) heads = pieces(heads).filter((g, i) => !i || g.every(t => t.v.every(q => q.u > 0.2 && q.u < 0.33 && q.v < 0.14))).flat(); // the head itself and both eyes
  if (o.puff && o.locs) { const M = JSON.parse(fs.readFileSync(path.join(tmp, id + '-puff.json'))); for (const t of heads) for (const q of t.v) { const k = M[Math.min(255, Math.floor((1 - q.v) * 256)) * 256 + Math.min(255, Math.floor(q.u * 256))] / 255; q.p.addScaledVector(q.p.clone().sub(crown).normalize(), o.puff * k * (0.45 + 0.9 * sst(1.8, 1.95, q.p.y))); } }
  if (o.head && o.neck !== 0) { const z = org('neck').z, by = o.neck || 0.42; for (const t of heads) for (const q of t.v) { const k = sst(1.72, 1.63, q.p.y); q.p.x *= 1 + by * k; q.p.z = z + (q.p.z - z) * (1 + by * k); q.p.y -= 0.035 * k; if (o.sink && q.p.z > 0) q.p.z -= o.sink * sst(1.69, 1.61, q.p.y); } }
  if (o.neckDown) neckDown(heads, org('neck').z, o.neckDown);
  let strip = []; if (o.slim && o.head) { if (!o.bareLegs) thighs([...body.filter(isLeg), ...under], org('thighL'), o); chest(body, heads, o.bust); cheeks(heads, o.cheeks); strip = sew(heads, body, org('neck').z); if (o.calm) calm([...body, ...heads, ...strip]); add([...strip, ...strip.map(t => ({ ...t, v: [t.v[0], t.v[2], t.v[1]] }))], 'body'); }
  if (o.bareChest) { strip = sew(heads, body, org('neck').z, true); add([...strip, ...strip.map(t => ({ ...t, v: [t.v[0], t.v[2], t.v[1]] }))], 'body'); }
  // Hair is loose sheets, seen from both sides. Lit as if it were one round shape, it looks like a head of hair.
  const scalp = new Set(); if (o.curls) { const M = JSON.parse(fs.readFileSync(path.join(tmp, id + '-scalp.json'))), dark = q => { const d = 1 - q.v; return d < 0.47 && M[Math.min(127, Math.floor(d * 128)) * 128 + Math.min(127, Math.floor(q.u * 128))]; }, fold = v => { v = ((v % 2) + 2) % 2; return v > 1 ? 2 - v : v; }; for (const t of heads) if (t.v.every(dark)) { scalp.add(t); hair.push({ ...t, v: t.v.map(v => { const q = copy(v); q.u = (108 + 95 * fold(v.u * 7)) / 640; q.v = 1 - (347 + 95 * fold((1 - v.v) * 7)) / 640; return q; }) }); } }
  // The hair painted on the scalp joins the loose hair, which has the top half of the hair picture.
  if (o.locs) { const M = JSON.parse(fs.readFileSync(path.join(tmp, id + '-scalp.json'))), dark = q => M[Math.min(255, Math.floor((1 - q.v) * 256)) * 256 + Math.min(255, Math.floor(q.u * 256))]; for (const t of hair) for (const q of t.v) q.v = 0.5 + q.v * 0.5; for (const t of heads) if (t.v.every(dark)) { scalp.add(t); hair.push({ ...t, v: t.v.map(v => { const q = copy(v); q.v = v.v * 0.5; return q; }) }); } }
  if (o.fringe && fs.existsSync(path.join(tmp, id + '-scalp.json'))) fringe(heads, hair, scalp, JSON.parse(fs.readFileSync(path.join(tmp, id + '-scalp.json'))), crown);
  if (o.longHair) longHair(heads, hair, scalp, person(lib, o.longHair, o).tris, JSON.parse(fs.readFileSync(path.join(tmp, id + '-hair.json'))), crown, o.hairFit, body);
  if (o.updo && fs.existsSync(path.join(tmp, id + '-scalp.json'))) updo(heads, hair, scalp, JSON.parse(fs.readFileSync(path.join(tmp, id + '-scalp.json')))); else for (const t of hair) for (const q of t.v) if (o.longHair) q.n.set(q.p.x, Math.max(q.p.y - crown.y, -0.02), q.p.z - (crown.z - 0.02)).normalize(); else q.n.copy(q.p).sub(crown).normalize(); add(heads.filter(t => !scalp.has(t)), 'face'); add(hair.flatMap(t => [t, { ...t, v: [t.v[0], t.v[2], t.v[1]] }]).map(t => ({ ...t, loose: true })), 'hair');
  if (o.slim) { const face = t => t.pic === 'legs' || t.pic === 'face' && t.v.every(q => q.p.z > 0.05 && Math.abs(q.p.x) < 0.052), skin = tris.filter(t => !t.loose && t.part !== 'hand' && t.part !== 'cloth'), rest = tris.filter(t => t.loose || t.part === 'hand' || t.part === 'cloth'), still = skin.filter(face), keep = [...still, ...rest.filter(t => !t.loose)]; tris.splice(0, tris.length, ...round(round(skin.filter(t => !face(t)), keep, 0.27, 0.024), keep, 0.27, 0.026), ...still, ...rest); }
  if (o.skirt) add(panels(tris, org, o.skirt), 'skirt');
  return { tris, rig: me.rig, body, theirs, under: o.bareLegs ? null : under, heads, strip, seam: o.bareLegs && body.filter(isLeg).map(t => t.v.flatMap(q => { const a = axis(q.p.x > 0 ? 1 : -1, q.p.y); return [q.u, 1 - q.v, 1 + (q.p.x - a.x) * Math.sign(q.p.x), q.p.y, q.p.z - a.z]; })) };
}
// Outlines of each piece on the surface pictures, so paint.py can change the colours piece by piece.
function outlines(id, d, o) { const out = {}, put = (pic, k, t) => ((out[pic] = out[pic] || {})[k] = out[pic][k] || []).push(t.v.flatMap(q => [+q.u.toFixed(4), +(1 - q.v).toFixed(4)])); for (const t of d.body) put('body', isLeg(t) ? depth(t) > 0.185 && o.from === LEGS ? 'skin' : 'pants' : isShoe(t) ? 'shoe' : t.part, t); for (const t of d.theirs || []) put('legs', ['cloth', 'bare', 'sock'].includes(t.part) ? t.part : isLeg(t) ? 'skin' : isShoe(t) ? 'shoe' : 'other', t); if (o.slim || o.bareChest) { const at = t => t.v.flatMap(q => [q.u, 1 - q.v, ...q.p.toArray()].map(v => +v.toFixed(4))); out.at = [...d.body.filter(t => t.part === 'top'), ...d.strip].map(at); out.headAt = d.heads.map(at); if (d.seam) out.seam = d.seam; } if (o.gown) for (const p of ['gown', 'skirt', 'body', 'legs']) out[p + 'At'] = d.tris.filter(t => t.pic === p && !t.dim).map(t => t.v.flatMap(q => [q.u, 1 - q.v, ...q.p.toArray()].map(v => +v.toFixed(4)))); fs.writeFileSync(path.join(tmp, id + '.json'), JSON.stringify(out)); }

// ---------------------------------------------------------------- shading and writing
// How much of the sky each point sees.
function shade(P, N, all, many) {
  const nt = all.length / 3, E = new Float32Array(nt * 9), C = new Float32Array(nt * 4), A = [], reach = 0.35; for (let t = 0; t < nt; t++) { const a = all.slice(t * 3, t * 3 + 3).map(k => V(P[k * 3], P[k * 3 + 1], P[k * 3 + 2])), c = a[0].clone().add(a[1]).add(a[2]).divideScalar(3); E.set([...a[0], ...a[1].clone().sub(a[0]), ...a[2].clone().sub(a[0])], t * 9); C.set([...c, Math.max(...a.map(v => v.distanceTo(c)))], t * 4); }
  const dirs = Array.from({ length: 40 }, (_, i) => { const y = 1 - (i + 0.5) / 20, r = Math.sqrt(1 - y * y), f = i * 2.39996; return [Math.cos(f) * r, y, Math.sin(f) * r]; });
  for (let i = 0; i < many; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], a = N[i * 3], b = N[i * 3 + 1], c = N[i * 3 + 2], ox = x + a * 0.004, oy = y + b * 0.004, oz = z + c * 0.004, near = []; for (let t = 0; t < nt; t++) { const dx = C[t * 4] - x, dy = C[t * 4 + 1] - y, dz = C[t * 4 + 2] - z, r = reach + C[t * 4 + 3]; if (dx * dx + dy * dy + dz * dz < r * r && dx * a + dy * b + dz * c > -C[t * 4 + 3]) near.push(t * 9); }
    let see = 0, tot = 0; for (const [dx, dy, dz] of dirs) {
      const w = dx * a + dy * b + dz * c; if (w < 0.05) continue; tot += w; let hit = 0;
      for (const k of near) { const e1x = E[k + 3], e1y = E[k + 4], e1z = E[k + 5], e2x = E[k + 6], e2y = E[k + 7], e2z = E[k + 8], px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-12) continue; const iv = 1 / det, tx = ox - E[k], ty = oy - E[k + 1], tz = oz - E[k + 2], u = (tx * px + ty * py + tz * pz) * iv; if (u < 0 || u > 1) continue; const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) * iv; if (v < 0 || u + v > 1) continue; const d = (e2x * qx + e2y * qy + e2z * qz) * iv; if (d > 0.002 && d < reach) { hit = 1 - d / reach * 0.5; break; } }
      see += w * (1 - hit);
    }
    A.push(Math.min(1, 0.12 + 0.95 * see / (tot || 1)));
  }
  return A;
}
const enc = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64'), picture = (f, set) => { for (const e of ['jpeg', 'webp']) { const p = path.join(tmp, `${f}.${set}.${e}`); if (fs.existsSync(p)) return `data:image/${e};base64,` + fs.readFileSync(p).toString('base64'); } };
// A fan's body, head and hair share one picture, so each fan is drawn in one go: body on the left, head top right, hair below it.
const SHEET = { body: [0, 0, 2 / 3, 1], face: [2 / 3, 0, 1 / 3, 0.5], hair: [2 / 3, 0.5, 1 / 3, 0.5] };
function pack(id, { tris, rig, under }, fan) {
  if (fan) tris = tris.map(t => { const [x, y, w, h] = SHEET[t.pic]; return { ...t, pic: 'all', v: t.v.map(q => ({ ...q, u: x + Math.min(0.998, Math.max(0.002, q.u)) * w, v: 1 - y - Math.min(0.998, Math.max(0.002, 1 - q.v)) * h })) }; });
  const P = [], N = [], U = [], J = [], X = [], D = [], E = [], map = new Map(), G = {}, solid = [];
  for (const t of tris) for (const q of t.v) {
    const { loose } = t, key = [t.pic, loose ? 'h' : t.dim || 1, ...q.p.toArray().map(v => v.toFixed(5)), ...q.n.toArray().map(v => v.toFixed(2)), q.u.toFixed(5), q.v.toFixed(5)].join(); let k = map.get(key);
    if (k === undefined) { k = P.length / 3; map.set(key, k); P.push(...q.p); N.push(...q.n); U.push(q.u, q.v); D.push(loose ? 0 : t.dim || 1); E.push(t.light || 0); const top = [...q.w].filter(w => w[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 4), s = top.reduce((a, w) => a + w[1], 0), r = top.map(w => Math.round(w[1] / s * 255)); r[0] += 255 - r.reduce((a, b) => a + b, 0); for (let j = 0; j < 4; j++) { J.push(top[j] ? top[j][0] : 0); X.push(r[j] || 0); } }
    (G[t.pic] = G[t.pic] || []).push(k); if (!loose && !t.low) solid.push(k);
  }
  const many = P.length / 3, P2 = [...P]; if (under) for (const t of under) for (const q of t.v) { solid.push(P2.length / 3); P2.push(...q.p); } // pockets lie flat under tight cloth: the bare leg gives the shadows
  const A = shade(P2, N, solid, many).map((a, i) => D[i] ? Math.max(a * D[i], E[i]) : 0.6), groups = {};
  for (const k in G) {
    const at = new Map(), idx = G[k].map(v => { if (!at.has(v)) at.set(v, at.size); return at.get(v); }), vs = [...at.keys()], pick = (a, w) => vs.flatMap(v => a.slice(v * w, v * w + w)), p = pick(P, 3), lo = [0, 1, 2].map(j => Math.min(...p.filter((_, i) => i % 3 === j))), hi = [0, 1, 2].map(j => Math.max(...p.filter((_, i) => i % 3 === j)));
    groups[k] = { n: vs.length, pb: [lo, hi].map(b => b.map(v => +v.toFixed(5))), pos: enc(Uint16Array.from(p, (v, i) => Math.round((v - lo[i % 3]) / (hi[i % 3] - lo[i % 3]) * 65535))), nor: enc(Int8Array.from(pick(N, 3), v => Math.round(v * 127))), ao: enc(Uint8Array.from(pick(A, 1), v => Math.round(v * 255))), bone: enc(Uint8Array.from(pick(J, 4))), wt: enc(Uint8Array.from(pick(X, 4))), uv: enc(Uint16Array.from(pick(U, 2), v => Math.round(Math.min(1, Math.max(0, v)) * 65535))), idx: enc(Uint16Array.from(idx)) };
  }
  const kind = { gown: { rough: 0.5, bumpy: 0.7, sun: 0.25 }, skirt: { rough: 0.5, bumpy: 0.7, sun: 0.25 }, face: { rough: players[id]?.face ? 0.92 : 0.62, bumpy: 0.8 }, legs: { rough: 0.7, bumpy: 1 }, body: { rough: 0.86, bumpy: 1, sun: players[id]?.sun }, hair: { rough: 1, hair: true }, all: { rough: 0.85, cut: true } }; console.log(id, tris.length, 'triangles in', Object.keys(G).join(', '));
  return set => ({ rig, groups: Object.fromEntries(Object.entries(groups).map(([k, g]) => [k, { mat: { ...kind[k], map: picture(`${id}-${k}_color`, set), nmap: picture(`${id}-${k}_normal`, set) }, ...g }])) });
}
const paint = id => new Promise((ok, no) => { const o = players[id] || crowd[+id.slice(3)]; spawn('python3', [path.join(here, 'paint.py'), lib, tmp, id, o.gown || o.from, o.head || o.from, LEGS, o.hairOf || o.head || o.from, o.face || ''], { stdio: 'inherit' }).on('exit', c => c ? no(new Error(`paint.py failed for ${id}`)) : ok()); });
async function make(id, o) { fs.existsSync(tmp) || fs.mkdirSync(tmp); outlines(id, dress(id, { ...o, curls: false, locs: false, longHair: false }), o); await paint(id); return pack(id, dress(id, o), !players[id]); }
const write = (name, what) => { for (const set of ['full', 'lite']) { const f = path.join(models, set === 'lite' ? 'lite' : '', name + '.js'), js = `(window.SH=window.SH||{}).models=Object.assign(window.SH.models||{},{${name}:${JSON.stringify(what(set))}});\n`; fs.writeFileSync(f, js); console.log(`  ${set} ${name}: ${(js.length / 1e6).toFixed(2)} MB`); } };
try {
  const want = only.length ? only : [...Object.keys(players), 'crowd'];
  for (const id of want) if (players[id]) write(id, await make(id, players[id]));
  if (want.includes('crowd')) { const all = await Promise.all(crowd.map((o, i) => make('fan' + i, o))); write('crowd', set => all.map((f, i) => set === 'full' || crowd[i].lite ? f(set) : null)); }
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
