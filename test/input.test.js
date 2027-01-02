// A pretend controller, pressed and let go, and what the game makes of it.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm');
const { Game, config: C } = require('../js/game.js'); const code = fs.readFileSync(path.join(__dirname, '../js/input.js'), 'utf8');

function setup({ id = 'Xbox Wireless Controller Extended Gamepad', coarse = false } = {}) {
  const make = (index, id, mapping = 'standard') => ({ index, id, mapping, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ value: 0 })) });
  const w = { t: 0, pads: [make(0, id)], heard: [], on: {} }, listen = (n, f) => { (w.on[n] = w.on[n] || []).push(f); };
  const window = { SH: {} }; vm.runInNewContext(code, { window, navigator: { getGamepads: () => w.pads }, matchMedia: () => ({ matches: coarse }), addEventListener: listen, performance: { now: () => w.t }, Math, Object, console });
  const I = w.input = new window.SH.Input(); I.joy = (a, held) => { w.heard.push(held ? a + '+' : a); if (w.then) w.then(a); };
  w.make = make; w.set = (i, v, p = 0) => { w.pads[p].buttons[i].value = v; }; w.tick = (n = 1) => { for (let i = 0; i < n; i++) { w.t += 16; I.poll(); } return w; }; w.read = () => I.read({ x: 0, z: -1 }); w.said = () => w.heard.splice(0).join(' '); return w; // facing up the screen
}
const play = o => { const w = setup(o); w.input.playing = true; w.input.clear(); w.tick(); return w; }, used = o => { const w = play(o); w.set(8, 1); w.tick(); w.set(8, 0); w.tick(); w.read(); return w; }; // used: already picked up

test('controller: A does tricks, B passes, X shoots and Y breaks the game', () => {
  const w = play(), does = i => { w.set(i, 1); w.tick(); const o = w.read(); w.set(i, 0); w.tick(); w.read(); return ['shoot', 'pass', 'trick', 'gb', 'turbo'].filter(k => o[k]).join(); };
  assert.deepEqual([0, 1, 2, 3, 7, 5].map(does), ['trick', 'pass', 'shoot', 'gb', 'turbo', 'turbo']);
});

test('keyboard: C or L passes and V or Q breaks the game', () => {
  const w = play(), e = code => ({ code, preventDefault() {} }), does = code => { w.on.keydown.forEach(f => f(e(code))); const o = w.read(); w.on.keyup.forEach(f => f(e(code))); w.read(); return ['shoot', 'pass', 'trick', 'gb'].filter(k => o[k]).join(); };
  assert.deepEqual(['KeyC', 'KeyL', 'KeyV', 'KeyQ', 'KeyX', 'KeyZ', 'KeyJ', 'KeyK'].map(does), ['pass', 'pass', 'gb', 'gb', 'shoot', 'trick', 'shoot', 'trick']);
});

test('one on one, the pass button changes nothing', () => {
  const run = pass => { const g = new Game({ seed: 4 }), o = []; for (let i = 0; i < 1500; i++) { const a = { x: Math.sin(i / 40), z: Math.cos(i / 55), shoot: i % 170 > 130 }; if (pass) a.pass = i % 20 < 8; g.update(C.step, [a, { x: -a.x, z: 0.2, pass: a.pass }]); o.push(g.ball.x, g.ball.y, ...g.p.map(p => p.state), g.side[0].score); } return o; };
  assert.deepEqual(run(true), run(false));
});
test('controller: the button that starts or resumes a game does nothing in it until it is pressed again', () => {
  const w = setup(); w.then = a => { if (a === 'ok') { w.input.playing = true; w.input.clear(); } }; w.set(0, 1); w.tick(30); assert.equal(w.said(), 'ok'); assert.equal(w.read().trick, false);
  w.set(0, 0); w.tick(); assert.equal(w.read().trick, false); w.set(0, 1); w.tick(); assert.equal(w.read().trick, true);
});
test('controller: a worn stick does not drift, a small push is slow and a full push is full speed', () => {
  const w = used(), at = x => { w.pads[0].axes[0] = x; w.tick(); const o = w.read(); return Math.hypot(o.x, o.z); };
  assert.equal(at(0.2), 0); assert.ok(at(0.28) > 0 && at(0.28) < 0.1); assert.ok(at(0.6) > 0.4 && at(0.6) < 0.6); assert.ok(at(0.97) > 0.999);
});
test('controller: a flick of the right stick is one trick that way, and straight back across is another', () => {
  const w = play(), S = (x, y) => { w.pads[0].axes[2] = x; w.pads[0].axes[3] = y; w.tick(); return w.read(); }; let o = S(0.9, 0); assert.ok(o.trick && Math.abs(o.flick.x) > 0.99, 'right'); const right = o.flick.x;
  o = S(1, 0.1); assert.ok(!o.trick && !o.flick, 'held is not a second one'); o = S(-0.9, 0); assert.ok(o.trick && o.flick.x === -right, 'across'); S(0, 0); o = S(0, -1); assert.ok(o.trick && o.flick.z < -0.99, 'up the screen');
});
test('controller: holding a direction in the menus steps once, waits, then runs', () => {
  const w = setup(); w.set(13, 1); w.tick(20); assert.equal(w.said(), 'down'); w.tick(20); assert.match(w.said(), /^down\+( down\+)+$/); w.set(13, 0); w.tick(5); w.said(); w.pads[0].axes[0] = -1; w.tick(3); assert.equal(w.said(), 'left'); w.pads[0].axes[0] = 0; w.tick();
  for (const [i, a] of [[0, 'ok'], [1, 'back'], [3, 'other'], [9, 'start']]) { w.set(i, 1); w.tick(3); w.set(i, 0); w.tick(); assert.equal(w.said(), a); }
});
test('controller: switched off, the game hears about it once, and picks it up again', () => {
  const w = play({ coarse: true }); w.set(2, 1); w.tick(); assert.equal(w.input.kind, 'pad'); const old = w.pads; w.pads = [null]; w.tick(5); assert.equal(w.said(), 'lost'); assert.equal(w.input.kind, 'touch'); assert.equal(w.read().shoot, true, 'the press before it went'); assert.equal(w.read().shoot, false);
  w.pads = old; w.tick(); assert.equal(w.input.kind, 'pad');
});
test('controller: the one pressed last is in use, and a spare or an odd device does no harm', () => {
  const w = play(); w.pads.push(w.make(1, 'DualSense Wireless Controller Extended Gamepad'), w.make(2, 'odd thing', '')); w.set(4, 1, 2); w.tick(3); assert.equal(w.input.using, -1, 'a button stuck down on something strange'); w.set(2, 1, 0); w.tick(); assert.equal(w.input.using, 0); assert.equal(w.input.maker, 'xbox'); w.set(2, 0, 0); w.tick(); w.set(1, 1, 1); w.tick(); assert.equal(w.input.using, 1); assert.equal(w.input.maker, 'sony');
  for (const [id, m] of [['Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)', 'sony'], ['DUALSHOCK 4 Wireless Controller Extended Gamepad', 'sony'], ['Xbox 360 Controller (XInput STANDARD GAMEPAD)', 'xbox'], ['045e-0b13-Xbox Wireless Controller', 'xbox']]) { const q = setup({ id }); q.set(0, 1); q.tick(); assert.equal(q.input.maker, m, id); }
});
test('controller: a tap brings the thumb buttons back, the next press hides them', () => {
  const w = play({ coarse: true }), tap = t => w.on.pointerdown.forEach(f => f({ pointerType: t })); w.set(2, 1); w.tick(); tap('touch'); assert.equal(w.input.kind, 'touch'); w.tick(3); assert.equal(w.input.kind, 'touch', 'still holding the same button'); w.set(3, 1); w.tick(); assert.equal(w.input.kind, 'pad');
  const d = play(); d.set(2, 1); d.tick(); d.on.pointerdown.forEach(f => f({ pointerType: 'mouse' })); assert.equal(d.input.kind, 'keys');
});
test('controller: shaking it is safe where nothing can shake', () => { const w = play(); w.input.buzz(100, 1, 1); w.set(2, 1); w.tick(); w.input.buzz(100, 1, 1); assert.equal(w.input.buzzes, false); w.pads[0].vibrationActuator = { playEffect: () => { throw new Error('no'); } }; w.input.buzz(100, 1, 1); assert.equal(w.input.buzzes, true); });

test('a flick picks the trick by itself, whichever way the player is running', () => {
  const kind = (flick, inp = {}) => { const g = new Game({}); while (g.phase !== 'live') g.update(C.step, [{}, {}]); g.p[1].x = 7; g.p[1].z = 11; const p = g.p[0]; p.x = 0; p.z = 8; g.update(C.step, [Object.assign({ trick: true, flick }, inp), {}]); return p.act.kind || p.state; }; // the hoop is towards -z
  assert.equal(kind({ x: 0, z: -1 }), 'spin'); assert.equal(kind({ x: 0, z: 1 }), 'stepback'); assert.match(kind({ x: 1, z: 0 }) + kind({ x: -1, z: 0 }), /^(crossbehind|behindcross)$/); assert.equal(kind({ x: 0, z: 1 }, { x: 0, z: -1, turbo: true }), 'stepback', 'running at the hoop'); assert.equal(kind(undefined), 'legs');
});
test('flicking back the other way doubles a crossover, flicking the same way again does not', () => {
  const second = same => { const g = new Game({}); while (g.phase !== 'live') g.update(C.step, [{}, {}]); g.p[1].x = 7; g.p[1].z = 11; const p = g.p[0]; p.x = 0; p.z = 8; g.update(C.step, [{ trick: true, flick: { x: 1, z: 0 } }, {}]); for (let i = 0; i < 4; i++) g.update(C.step, [{}, {}]); g.update(C.step, [{ trick: true, flick: { x: same ? 1 : -1, z: 0 } }, {}]); return p.act.kind; };
  assert.equal(second(false), 'double'); assert.notEqual(second(true), 'double');
});
