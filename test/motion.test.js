// The recorded movement: loads, reads and searches the library, and plays whole games through the animator.
const test = require('node:test'), assert = require('node:assert'), path = require('path');
const at = f => path.join(__dirname, '..', f), warn = console.warn; console.warn = () => {};
global.window = global; const T = global.THREE = require(at('vendor/three.min.js')); console.warn = warn;
for (const f of ['js/config.js', 'js/game.js', 'js/ai.js', 'js/rig.js', 'assets/motion.js', 'js/motion.js', 'js/animate.js']) require(at(f));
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
test('two computer players can play a game through the animator without a broken pose', () => {
  const body = W => ({ frames: R.frames(), soft: { hem: new T.Vector3(), chain: new T.Vector3(), tail: [0, 1, 2].map(() => new T.Vector3()) }, meshes: {}, look: { value: new T.Vector2() }, face() {}, rig: { W }, draw(c, m, s) { R.solve(c, this.rig, this.frames, s); } });
  const g = new SH.Game({ seed: 4, players: ['tempo', 'brick'], target: 11 }), ai = [new SH.AI(0, 'baller', 1), new SH.AI(1, 'baller', 2)], an = g.p.map((p, i) => new SH.Animator(body(i ? 1.22 : 1), p)), v = Object.create(g); v.ball = Object.create(g.ball);
  for (let i = 0; i < 60 * 120 && g.phase !== 'over'; i++) { g.update(1 / 60, ai.map(a => a.think(g, 1 / 60))); for (const e of g.drain()) { if (e.type === 'score') g.scorer = e.who; if (e.type === 'swap') an.forEach(a => a.snap()); } Object.assign(v.ball, { x: g.ball.x, y: g.ball.y, z: g.ball.z }); an.forEach(a => a.update(v, 1 / 60)); for (const a of an) for (const m of a.body.frames) assert.ok(m.elements.every(Number.isFinite), `frame ${i}`); }
});
