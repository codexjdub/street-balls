// The recorded movement: loads, reads and searches the library, and plays whole games through the animator.
const test = require('node:test'), assert = require('node:assert'), path = require('path'), fs = require('fs');
const at = f => path.join(__dirname, '..', f), warn = console.warn; console.warn = () => {};
global.window = global; const T = global.THREE = require(at('vendor/three.min.js')); console.warn = warn;
for (const f of ['js/config.js', 'js/game.js', 'js/ai.js', 'js/team.js', 'js/rig.js', 'assets/motion.js', 'js/motion.js', 'js/party.js', 'js/moves.js', 'js/animate.js']) require(at(f));
const SH = global.SH, M = SH.motion, R = SH.rig, O = R.OFF;
const ask = (vx, vz, low = 1) => { const p = new Float32Array(M.N); M.sample(M.clips.ready, 1, 0, p); return { p, fv: new Float32Array(6), v: [vx, vz], back: [-vx * M.BACK, -vz * M.BACK], path: M.AHEAD.flatMap(t => [vx * t, vz * t]), turn: [0, 0, 0], low }; };
const speed = m => M.motion(m.c, m.t, m.mir, []);

test('every recording reads as a sane pose, mirrored or not', () => {
  const p = new Float32Array(M.N); for (const c of Object.values(M.clips)) for (const mir of [0, 1]) for (let t = 0; t <= c.len; t += 0.2) { M.sample(c, t, mir, p); assert.ok(p.every(Number.isFinite), c.name); assert.ok(p[1] > 0.05 && p[1] < 1.35, `${c.name} hips at ${p[1]}`); }
});
test('mirroring swaps the sides', () => {
  const a = new Float32Array(M.N), b = new Float32Array(M.N); M.sample(M.clips.run05, 0.4, 0, a); M.sample(M.clips.run05, 0.4, 1, b); assert.equal(a[O.lLt], -b[O.lRt]); assert.equal(a[O.aRt + 1], b[O.aLt + 1]); assert.ok(b[O.sho] > 0.5 && b[O.hip] > 0.5);
});
test('a search finds movement that goes the same way', () => {
  assert.ok(speed(M.match(ask(0, 5), 'db', 0, null))[1] > 3); assert.ok(speed(M.match(ask(3, 0), 'g', 0, null))[0] > 1.2); assert.ok(speed(M.match(ask(-3, 0), 'g', 0, null))[0] < -1.2); assert.ok(Math.hypot(...speed(M.match(ask(0, 0), 'i', 0, null)).slice(0, 2)) < 0.3);
});
// Computer players, one or three a side, drawn by the animator without a screen.
function game(seed, trio, players = trio ? ['tempo', 'sky', 'moose', 'dime', 'rain', 'breeze'] : ['tempo', 'breeze'], tap) {
  const body = W => ({ frames: R.frames(), soft: { hem: new T.Vector3(), chain: new T.Vector3(), tail: [0, 1, 2].map(() => new T.Vector3()) }, meshes: {}, look: { value: new T.Vector2() }, face() {}, rig: { W }, draw(c, m, s) { R.solve(c, this.rig, this.frames, s); } });
  const g = new SH.Game({ seed, players, target: trio ? 21 : 11 }), ai = trio ? [new SH.Team(0, 'baller', 1), new SH.Team(1, 'baller', 2)] : [new SH.AI(0, 'baller', 1), new SH.AI(1, 'baller', 2)], an = g.p.map(p => new SH.Animator(Object.assign(body(p.id === 'moose' ? 1.22 : 1), { size: p.stats.size }), p)), think = () => { if (!trio) return ai.map(a => a.think(g, 1 / 60)); const o = []; for (const t of ai) t.think(g, 1 / 60, o); return o; }, v = Object.create(g); v.ball = Object.create(g.ball);
  return { play(secs, each) {
    for (let i = 0; i < 60 * secs && g.phase !== 'over'; i++) {
      const o = think(); if (tap) g.p.forEach((p, k) => tap(p, o[k])); g.update(1 / 60, o); let swap = false; for (const e of g.drain()) { if (e.type === 'score') g.scorer = e.who; if (e.type === 'swap') { swap = true; an.forEach(a => a.snap()); } }
      Object.assign(v.ball, { x: g.ball.x, y: g.ball.y, z: g.ball.z }); const q = g.ball.mode === 'held' ? g.ball.owner : 0; for (const k of [q, ...an.keys()].filter((k, j) => !j || k !== q)) an[k].update(v, 1 / 60); an.forEach((a, k) => each(a, k, g.p[k], swap, i));
    }
  } };
}
for (const [who, trio] of [['one on one', false], ['three on three', true]]) {
test(`${who}: computer players can play a game through the animator without a broken pose`, () => {
  game(4, trio).play(trio ? 50 : 120, (a, k, p, swap, i) => { for (const m of a.body.frames) assert.ok(m.elements.every(Number.isFinite), `frame ${i}`); });
});
test(`${who}: feet that are down stay put, and limbs do not jump, through a whole game`, () => {
  const toe = new T.Vector3(), g = game(8, trio), last = [{}, {}, {}, {}, {}, {}], n = { down: 0, slide: 0, frames: 0, jumps: 0 };
  g.play(trio ? 50 : 120, (a, i, p, swap) => ['L', 'R'].forEach(q => {
    const hand = a.body.frames.joints['hand' + q].clone(), foot = a.body.frames.joints['foot' + q].clone(), t = toe.set(0, -0.085, 0.15).applyMatrix4(a.body.frames[R.B['foot' + q]]).applyMatrix4(a.world).clone(), o = last[i][q]; last[i][q] = { t, hand, foot }; if (!o || swap) return;
    n.frames++; if (hand.distanceTo(o.hand) > 0.22 || foot.distanceTo(o.foot) > 0.22) n.jumps++;
    if (p.y < 0.02 && p.state !== 'fall' && t.y < 0.035 && o.t.y < 0.035) { n.down++; n.slide += Math.hypot(t.x - o.t.x, t.z - o.t.z) * 60; }
  }));
  assert.ok(n.slide / n.down < 0.08, `planted feet slide ${(n.slide / n.down).toFixed(2)} m/s`); assert.ok(n.jumps / n.frames < 0.006, `${n.jumps} jumps in ${n.frames} frames`);
});
test(`${who}: hands bend like real wrists, never whip round, and hold the ball they carry`, () => {
  const y = m => new T.Vector3().setFromMatrixColumn(m, 1).normalize(), z = m => new T.Vector3().setFromMatrixColumn(m, 2).normalize(), last = [{}, {}, {}, {}, {}, {}], g = game(21, trio), deg = 180 / Math.PI, n = { frames: 0, bent: 0, held: 0 }; let turn = 0, gap = 0;
  g.play(trio ? 50 : 100, (a, i, p, swap) => {
    if (swap) last[i] = {}; const F = a.body.frames;
    for (const q of ['L', 'R']) { const h = F[R.B['hand' + q]], now = [y(h), z(h)], o = last[i][q]; last[i][q] = now; n.frames++; if (now[0].angleTo(y(F[R.B['fore' + q]])) * deg > 70) n.bent++; if (o && !swap) turn = Math.max(turn, now[0].angleTo(o[0]) * deg, now[1].angleTo(o[1]) * deg); }
    const G = p.state === 'dunk' && p.act.toss, k = G && p.t / p.act.time; if (a.gripped && p.t > 0.2 && !(G && k > G.at && k < G.got)) { // off the glass the ball is on its own for a while
      const h = F[R.B['hand' + (p.hand > 0 ? 'L' : 'R')]]; n.held++; gap = Math.max(gap, new T.Vector3().setFromMatrixPosition(h).applyMatrix4(a.world).distanceTo(a.held)); }
  });
  assert.ok(n.bent / n.frames < 0.005, `${n.bent} bent wrists in ${n.frames}`); assert.ok(turn < 35, `a hand turned ${turn.toFixed(0)} degrees in one frame`); assert.ok(n.held > 50 && gap < 0.25, `the ball was ${gap.toFixed(2)} m from the wrist over ${n.held} frames`);
});
}
test('in every trick a hand is on the ball when it leaves and when it comes back, and on the shot all the way up', () => {
  const moves = { cross: [-1, 0], behind: [1, 0], legs: [0, 0], stepback: [0, 1], double: [-1, 0], shoot: [0, 0] }, V = () => new T.Vector3();
  for (const id of Object.keys(SH.STATS)) for (const hand of [-1, 1]) for (const kind in moves) {
    const g = new SH.Game({ seed: 5, players: [id, id === 'moose' ? 'sky' : 'moose'] }), [p, f] = g.p, [x, z] = moves[kind], v = Object.create(g), name = `${id} ${kind} ${hand > 0 ? 'left' : 'right'}`, last = {}; v.ball = Object.create(g.ball); let n = 0, seen = '';
    const a = new SH.Animator({ size: p.stats.size, frames: R.frames(), soft: { hem: V(), chain: V(), tail: [0, 1, 2].map(V) }, meshes: {}, look: { value: new T.Vector2() }, face() {}, rig: { W: 1 }, draw(c, m, s) { R.solve(c, this.rig, this.frames, s); } }, p);
    p.place(0.3, 6, Math.atan2(-0.3, -6)); p.hand = hand; g.phase = 'live'; Object.assign(g.ball, { mode: 'held', owner: 0 }); g.needClear = false; p.turbo = 1;
    for (let i = 0; i < 110; i++) {
      const back = kind === 'double' && i > 71 ? -1 : 1, on = i >= 60 && i < 64 || kind === 'double' && i >= 72 && i < 76, go = i >= 60; Object.assign(f, { x: p.x, z: p.z - 2, vx: 0, vz: 0 }); g.shot = 24;
      g.update(1 / 60, [{ x: go ? -x * hand * back : 0, z: go ? z : 0, trick: on && kind !== 'shoot', shoot: go && i < 88 && kind === 'shoot' }, { x: 0, z: 0 }]); g.drain(); if (g.phase !== 'live' || g.ball.mode !== 'held') break;
      Object.assign(v.ball, { x: g.ball.x, y: g.ball.y, z: g.ball.z }); a.update(v, 1 / 60); if (p.state !== 'trick' && p.state !== 'shoot') continue; seen = p.state === 'trick' ? p.act.kind : p.state; const J = a.body.frames.joints, b = a.gripped ? a.held : V().copy(v.ball), len = p.act.time;
      const [l, r] = ['L', 'R'].map(q => { const h = J['hand' + q].clone().applyMatrix4(a.world), o = last[q]; last[q] = h; if (o) assert.ok(h.distanceTo(o) < 0.36, `${name}: a hand jumps ${h.distanceTo(o).toFixed(2)} m`); return h.distanceTo(b); });
      if (seen === 'shoot' || p.t < 0.1 || p.t > len - 0.06) { n++; assert.ok(Math.min(l, r) < 0.24, `${name}: the nearest hand is ${Math.min(l, r).toFixed(2)} m from the ball at ${p.t.toFixed(2)} s`); }
    }
    assert.equal(seen, kind, name); assert.ok(n > 6, name);
  }
});
test('in every special dunk the feet go with the legs: never folded up, turned round or whipped about', () => {
  const x = (m, i) => new T.Vector3().setFromMatrixColumn(m, i).normalize(), deg = 180 / Math.PI, seen = new Set(), last = {};
  const tap = (p, o) => { if (p.state === 'dunk' && !p.act.oop && !p.act.putback && p.act.level < 1) o.trick = p.t > 0.1; };
  for (const [seed, ...ids] of [[13, 'tempo', 'wonder', 'moose', 'dime', 'ghost', 'breeze'], [108, 'sky', 'wonder', 'echo', 'rain', 'ghost', 'dime']]) game(seed, true, ids, tap).play(110, (a, i, p, swap) => {
    if (swap || p.state !== 'dunk' || p.act.level !== 1 || p.y < 0.3) { delete last[i]; return; } const F = a.body.frames, l = last[i], now = last[i] = {}, k = p.t / p.act.time; seen.add(p.act.sig);
    for (const q of ['L', 'R']) { const toe = now[q] = x(F[R.B['foot' + q]], 2), shin = x(F[R.B['calf' + q]], 1), knee = x(F[R.B['calf' + q]], 2), bend = toe.angleTo(shin) * deg, way = toe.clone().addScaledVector(shin, -toe.dot(shin)); if (l) assert.ok(toe.angleTo(l[q]) * deg < 35, `${p.act.sig}: a foot turned ${(toe.angleTo(l[q]) * deg).toFixed(0)} degrees in one frame`);
      if (k > p.act.from + 0.16) { assert.ok(bend > 30 && bend < 120, `${p.act.sig}: ankle at ${bend.toFixed(0)} degrees`); if (way.length() > 0.35) assert.ok(way.angleTo(knee) * deg < 50, `${p.act.sig}: foot turned ${(way.angleTo(knee) * deg).toFixed(0)} degrees from the knee`); } }
  });
  assert.equal(seen.size, 9, [...seen].join());
});
test('everybody has their own celebration and their own way to take it, and stands on the floor with real wrists all through it', () => {
  const y = m => new T.Vector3().setFromMatrixColumn(m, 1).normalize(), deg = 180 / Math.PI, ids = Object.keys(SH.STATS); assert.deepEqual(Object.keys(SH.party.win).sort(), [...ids].sort()); assert.deepEqual(Object.keys(SH.party.lose).sort(), [...ids].sort());
  for (const final of [false, true]) for (const id of ids) for (const [scorer, me] of [[0, 0], [3, 0], [1, 0]]) { // the scorer, somebody on the other side, a team mate of the scorer
    const g = new SH.Game({ seed: 1, players: [id, ...ids.filter(k => k !== id).slice(0, 5)] }), a = new SH.Animator({ frames: R.frames(), soft: {}, meshes: {}, rig: { W: 1 }, size: 1, draw(c) { R.solve(c, this.rig, this.frames); } }, g.p[me]), p = g.p[me], x = p.x, z = p.z; g.phase = 'scored'; g.phaseT = 1; g.scorer = scorer; g.ball.mode = 'loose'; g.ball.owner = -1; g.final = final; g.lens = { x: x + 1.5, y: 1.35, z: z + 3.9 }; const last = {}, name = `${id} ${scorer}${final ? ' last screen' : ''}`;
    for (let i = 0; i < 60 * (final ? 12 : 2.8); i++) { p.x = x; p.z = z; a.update(g, 1 / 60); const F = a.body.frames; assert.equal(a.show.key, scorer === 3 ? 'lose' : scorer === 0 || final ? 'win' : 'mate', name); assert.ok(F.every(m => m.elements.every(Number.isFinite)), name);
      for (const q of ['L', 'R']) { const h = y(F[R.B['hand' + q]]), bend = h.angleTo(y(F[R.B['fore' + q]])) * deg, foot = F[R.B['foot' + q]].elements[13], at = F.joints['hand' + q].clone(); assert.ok(bend < 72, `${name}: wrist bent ${bend.toFixed(0)} degrees`); assert.ok(foot > 0.07 && foot < 0.3, `${name}: ankle at ${foot.toFixed(2)} m`); if (last[q]) assert.ok(at.distanceTo(last[q]) < 0.2, `${name}: a hand jumped`); last[q] = at; } }
    if (id === 'breeze' && scorer === 0 && !final) { const F = a.body.frames, d = y(F[R.B.f0bR]).transformDirection(a.world), to = new T.Vector3(g.lens.x, 1.3, g.lens.z).sub(F.joints.handR.clone().applyMatrix4(a.world)).normalize(); assert.ok(d.angleTo(to) * deg < 16, `points ${(d.angleTo(to) * deg).toFixed(0)} degrees past the camera`); assert.ok(Math.cos(a.yaw - Math.atan2(to.x, to.z)) < -0.3, 'has turned away'); }
  }
});
test('every player has hands that sit on the wrists, so the fingers bend at the knuckles', () => {
  const dir = path.join(__dirname, '../assets/models'), buf = s => Uint8Array.from(Buffer.from(s, 'base64')), hand = /^(hand|th[ab]|f\d[ab])([LR])$/;
  for (const set of ['', 'lite']) for (const id of Object.keys(SH.STATS)) {
    const box = {}; new Function('window', fs.readFileSync(path.join(dir, set, id + '.js'), 'utf8'))(box); const m = box.SH.models[id], F = R.frames(), sum = {}; R.solve(R.pose(), m.rig, F);
    for (const g of Object.values(m.groups)) { const P = new Uint16Array(buf(g.pos).buffer), J = buf(g.bone), X = buf(g.wt), [lo, hi] = g.pb;
      for (let i = 0; i < g.n; i++) { let b = 0; for (let j = 1; j < 4; j++) if (X[i * 4 + j] > X[i * 4 + b]) b = j; const k = hand.exec(R.BONES[J[i * 4 + b]]); if (!k) continue; const v = new T.Vector3(...lo.map((l, j) => l + P[i * 3 + j] / 65535 * (hi[j] - l))).applyMatrix4(F[J[i * 4 + b]].clone().invert()), s = sum[k[0]] = sum[k[0]] || [0, 0, 0]; s[0] += v.x; s[1] += v.z; s[2]++; } }
    assert.equal(Object.keys(sum).length, 22, `${id} ${set}: ${Object.keys(sum)}`); for (const k in sum) { const [x, z, n] = sum[k], off = Math.hypot(x, z) / n; assert.ok(off < 0.022, `${id} ${set}: ${k} is drawn ${(off * 100).toFixed(1)} cm beside its bone`); }
  }
});
