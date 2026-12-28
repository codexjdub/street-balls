// The recorded movement: loads, reads and searches the library, and plays whole games through the animator.
const test = require('node:test'), assert = require('node:assert'), path = require('path'), fs = require('fs');
const at = f => path.join(__dirname, '..', f), warn = console.warn; console.warn = () => {};
global.window = global; const T = global.THREE = require(at('vendor/three.min.js')); console.warn = warn;
for (const f of ['js/config.js', 'js/game.js', 'js/ai.js', 'js/team.js', 'js/rig.js', 'assets/motion.js', 'js/motion.js', 'js/animate.js']) require(at(f));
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
test('in every special dunk the feet go with the legs: never folded up, turned round or whipped about', () => {
  const x = (m, i) => new T.Vector3().setFromMatrixColumn(m, i).normalize(), deg = 180 / Math.PI, seen = new Set(), last = {};
  const tap = (p, o) => { if (p.state === 'dunk' && !p.act.oop && !p.act.putback && p.act.level < 1) o.trick = p.t > 0.1; };
  for (const [seed, ...ids] of [[67, 'tempo', 'wonder', 'moose', 'dime', 'ghost', 'breeze'], [20, 'sky', 'wonder', 'echo', 'rain', 'ghost', 'dime']]) game(seed, true, ids, tap).play(110, (a, i, p, swap) => {
    if (swap || p.state !== 'dunk' || p.act.level !== 1 || p.y < 0.3) { delete last[i]; return; } const F = a.body.frames, l = last[i], now = last[i] = {}, k = p.t / p.act.time; seen.add(p.act.sig);
    for (const q of ['L', 'R']) { const toe = now[q] = x(F[R.B['foot' + q]], 2), shin = x(F[R.B['calf' + q]], 1), knee = x(F[R.B['calf' + q]], 2), bend = toe.angleTo(shin) * deg, way = toe.clone().addScaledVector(shin, -toe.dot(shin)); if (l) assert.ok(toe.angleTo(l[q]) * deg < 35, `${p.act.sig}: a foot turned ${(toe.angleTo(l[q]) * deg).toFixed(0)} degrees in one frame`);
      if (k > p.act.from + 0.16) { assert.ok(bend > 30 && bend < 120, `${p.act.sig}: ankle at ${bend.toFixed(0)} degrees`); if (way.length() > 0.35) assert.ok(way.angleTo(knee) * deg < 50, `${p.act.sig}: foot turned ${(way.angleTo(knee) * deg).toFixed(0)} degrees from the knee`); } }
  });
  assert.equal(seen.size, 9, [...seen].join());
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
