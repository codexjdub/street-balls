// The recorded movement: loads, reads and searches the library, and plays whole games through the animator.
const test = require('node:test'), assert = require('node:assert'), path = require('path');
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
function game(seed, trio) {
  const body = W => ({ frames: R.frames(), soft: { hem: new T.Vector3(), chain: new T.Vector3(), tail: [0, 1, 2].map(() => new T.Vector3()) }, meshes: {}, look: { value: new T.Vector2() }, face() {}, rig: { W }, draw(c, m, s) { R.solve(c, this.rig, this.frames, s); } });
  const g = new SH.Game({ seed, players: trio ? ['tempo', 'sky', 'moose', 'dime', 'rain', 'brick'] : ['tempo', 'brick'], target: trio ? 21 : 11 }), ai = trio ? [new SH.Team(0, 'baller', 1), new SH.Team(1, 'baller', 2)] : [new SH.AI(0, 'baller', 1), new SH.AI(1, 'baller', 2)], an = g.p.map(p => new SH.Animator(Object.assign(body(p.id === 'brick' ? 1.22 : 1), { size: p.stats.size }), p)), think = () => { if (!trio) return ai.map(a => a.think(g, 1 / 60)); const o = []; for (const t of ai) t.think(g, 1 / 60, o); return o; }, v = Object.create(g); v.ball = Object.create(g.ball);
  return { play(secs, each) {
    for (let i = 0; i < 60 * secs && g.phase !== 'over'; i++) {
      g.update(1 / 60, think()); let swap = false; for (const e of g.drain()) { if (e.type === 'score') g.scorer = e.who; if (e.type === 'swap') { swap = true; an.forEach(a => a.snap()); } }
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
    if (a.gripped && p.t > 0.2) { const h = F[R.B['hand' + (p.hand > 0 ? 'L' : 'R')]]; n.held++; gap = Math.max(gap, new T.Vector3().setFromMatrixPosition(h).applyMatrix4(a.world).distanceTo(a.held)); }
  });
  assert.ok(n.bent / n.frames < 0.005, `${n.bent} bent wrists in ${n.frames}`); assert.ok(turn < 35, `a hand turned ${turn.toFixed(0)} degrees in one frame`); assert.ok(n.held > 50 && gap < 0.25, `the ball was ${gap.toFixed(2)} m from the wrist over ${n.held} frames`);
});
}
