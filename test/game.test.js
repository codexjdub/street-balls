// Run with: node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const { Game, STATS, shotChance, config: C } = require('../js/game.js');
const { AI } = require('../js/ai.js');

const DT = C.step;
const live = (opts = {}) => { const g = new Game(opts); while (g.phase !== 'live') g.update(DT, [{}, {}]); g.drain(); return g; };
const run = (g, secs, a = {}, b = {}, stop = () => false) => {
  const all = [];
  for (let t = 0; t < secs; t += DT) { g.update(DT, [typeof a === 'function' ? a(g) : a, typeof b === 'function' ? b(g) : b]); all.push(...g.drain()); if (stop(all)) break; }
  return all;
};
const put = (p, x, z) => { p.x = x; p.z = z; p.vx = p.vz = 0; };
const park = g => put(g.p[1], 7, 11); // defender out of the way
const seen = (ev, type) => ev.find(e => e.type === type);
const shoot = (g, hold = C.shot.ideal) => run(g, 4, G => ({ shoot: G.p[0].state === 'move' ? G.time > 0 && !G.did : G.p[0].t < hold && (G.did = true) }), {}, ev => seen(ev, 'score') || seen(ev, 'miss'));

test('a game starts with the first player holding the ball at the top', () => {
  const g = new Game({ first: 1 });
  assert.equal(g.phase, 'check'); assert.equal(g.ball.owner, 1); assert.ok(g.p[1].z > C.court.arc);
});

test('shots inside the arc are worth 1, beyond it 2', () => {
  for (const [z, value] of [[4, 1], [7.4, 2]]) {
    let g, ev; for (let seed = 1; seed < 60; seed++) { g = live({ seed }); park(g); put(g.p[0], 0.5, z); ev = shoot(g); if (seen(ev, 'score')) break; }
    assert.equal(seen(ev, 'score').value, value); assert.equal(g.p[0].score, value);
  }
});

test('a shot the dice call good always drops, from anywhere on the court', () => {
  let n = 0;
  for (let x = -7; x <= 7; x += 1) for (let z = -1; z <= 11; z += 1) {
    if (Math.hypot(x, z) < 1.2) continue;
    const g = live({ seed: 5 }); park(g); const p = g.p[0]; put(p, x, z); g.placeBall(p); g.ball.y = 2.6;
    g.launch(p, { value: 1, kind: 'jumper', make: true, apex: 4.6 });
    assert.ok(seen(run(g, 4, {}, {}, ev => seen(ev, 'score')), 'score'), `missed from ${x}, ${z}`); n++;
  }
  assert.ok(n > 150);
});

test('called misses rarely sneak in', () => {
  let inn = 0; const N = 200;
  for (let seed = 1; seed <= N; seed++) { const g = live({ seed }); park(g); const p = g.p[0]; put(p, (seed % 13) - 6, 3 + seed % 6); g.placeBall(p); g.ball.y = 2.6; p.cool = 9; g.launch(p, { value: 1, kind: 'jumper', make: false, apex: 4.6 }); p.cool = 9; if (seen(run(g, 4, {}, {}, ev => seen(ev, 'score') || seen(ev, 'miss')), 'score')) inn++; }
  assert.ok(inn / N < 0.2, `${inn} of ${N} went in`);
});

test('good timing helps, a hand in the face hurts', () => {
  const at = o => shotChance({ dist: 6, timing: 0, ...o });
  assert.ok(at() > at({ timing: 0.08 })); assert.ok(at({ timing: 0.08 }) > at({ timing: 0.2 }));
  assert.ok(at() > at({ contest: 1 })); assert.ok(at({ contest: 1 }) > at({ contest: 1, air: true }));
  assert.ok(at({ dist: 3 }) > at({ dist: 9 })); assert.ok(at({ gb: true, timing: 0.2 }) > at({ timing: 0.2 }));
});

test('the player who was scored on gets the ball next', () => {
  const g = live(); g.basket(g.p[0], 1, 'jumper'); run(g, g.rest - 0.1); assert.equal(g.phase, 'scored'); run(g, 0.2);
  assert.equal(g.phase, 'check'); assert.equal(g.ball.owner, 1);
});

test('the break after a dunk is longer, so that the dunker has time to land and celebrate', () => {
  const g = live(); g.basket(g.p[0], 1, 'jumper'); const shot = g.rest; g.basket(g.p[0], 1, 'dunk'); assert.ok(shot > C.phase.swap && g.rest > shot);
});

test('after a change of possession the ball must be cleared before shooting', () => {
  const g = live(); put(g.p[0], 0, 3); park(g); g.ball.last = 1; g.give(g.p[0]);
  assert.equal(g.needClear, true);
  let ev = run(g, 0.3, { shoot: true }); assert.ok(seen(ev, 'needClear')); assert.equal(g.p[0].state, 'move');
  ev = run(g, 3, { z: 1 }, {}, e => seen(e, 'cleared')); assert.ok(seen(ev, 'cleared')); assert.equal(g.needClear, false);
});

test('your own rebound does not need clearing', () => {
  const g = live(); put(g.p[0], 0, 2); g.ball.last = 0; g.give(g.p[0]); assert.equal(g.needClear, false);
});

test('a steal takes the ball and whiffing leaves you open', () => {
  let stole = 0, whiffed = 0;
  for (let seed = 1; seed < 120; seed++) { const g = live({ seed }); put(g.p[0], 0, 5); put(g.p[1], 0, 4.1); g.p[1].face = 0; const ev = run(g, 0.3, {}, { trick: true }); if (seen(ev, 'steal')) stole++; else if (g.p[1].whiff > 0) whiffed++; }
  assert.ok(stole > 20 && stole < 70, `stole ${stole}`); assert.ok(whiffed > 40);
});

test('driving with turbo and pressing shoot is a dunk worth 1', () => {
  let made = 0;
  for (let seed = 1; seed < 40; seed++) { const g = live({ seed }); park(g); put(g.p[0], 1, 5); const ev = run(g, 4, G => ({ x: -G.p[0].x / 5, z: -1, turbo: true, shoot: Math.hypot(G.p[0].x, G.p[0].z) < 2.9 }), {}, e => seen(e, 'score')); const s = seen(ev, 'score'); if (s) { assert.equal(s.kind, 'dunk'); assert.equal(s.value, 1); made++; } }
  assert.ok(made > 32, `made ${made}`);
});

test('a defender in the air at the right moment blocks a jumper', () => {
  let blocks = 0;
  for (let seed = 1; seed < 40; seed++) { const g = live({ seed }); put(g.p[0], 0, 5); put(g.p[1], 0, 4.15); g.p[1].face = 0; const ev = run(g, 1.2, { shoot: true }, G => ({ shoot: G.p[0].state === 'shoot' && G.p[0].t > 0.12 }), e => seen(e, 'block')); if (seen(ev, 'block')) blocks++; }
  assert.ok(blocks > 25, `blocked ${blocks}`);
});

test('a Gamebreaker adds a point and takes one away', () => {
  const g = live(); g.p[0].meter = 1; g.p[1].score = 3;
  assert.ok(seen(run(g, 0.05, { gb: true }), 'gamebreaker')); assert.equal(g.p[0].meter, 0); assert.equal(g.p[0].gb, true);
  g.basket(g.p[0], 2, 'jumper'); assert.equal(g.p[0].score, 3); assert.equal(g.p[1].score, 2);
});

test('a Gamebreaker cannot push a score below zero, and dies with a turnover', () => {
  const g = live(); g.p[0].gb = true; g.p[0].gbT = 9; g.basket(g.p[0], 1, 'dunk'); assert.equal(g.p[1].score, 0);
  const h = live(); h.p[0].gb = true; h.p[0].gbT = 9; h.give(h.p[1]); assert.equal(h.p[0].gb, false);
});

test('repeating one trick pays less than mixing them up', () => {
  const g = live(), p = g.p[0]; park(g);
  g.startTrick(p, { x: 1 }, 1); const a = p.style; p.comboT = 0; p.combo = 0; p.recent = ['cross', 'cross']; p.hand = -p.act.dir || 1; g.drain();
  p.recent = ['cross', 'behind']; g.startTrick(p, { x: 1 }, 1); assert.ok(p.style - a < a * 1.5);
});

test('reaching the target ends the game', () => {
  const g = live({ target: 11 }); g.p[0].score = 10; g.basket(g.p[0], 1, 'layup'); const ev = run(g, 2.5);
  assert.equal(seen(ev, 'over').who, 0); assert.equal(g.phase, 'over');
});

test('computer games always finish, stay in bounds, and harder levels win more', () => {
  const wins = [0, 0];
  for (let seed = 1; seed <= 24; seed++) {
    const g = new Game({ seed: seed * 31, first: seed % 2 }), ai = [new AI(0, 'legend', seed), new AI(1, 'rookie', seed + 500)];
    for (let i = 0; i < 60 * 900 && g.phase !== 'over'; i++) {
      g.update(DT, ai.map(a => a.think(g, DT))); g.drain();
      for (const p of g.p) assert.ok(Math.abs(p.x) <= C.court.x + 1e-6 && p.z >= C.court.zMin - 1e-6 && p.z <= C.court.zMax + 1e-6 && p.y >= 0 && p.y < 2.5);
      assert.ok(Number.isFinite(g.ball.x + g.ball.y + g.ball.z) && g.ball.y > 0 && g.ball.y < 12);
    }
    assert.equal(g.phase, 'over', `seed ${seed} never finished`); wins[g.winner]++;
  }
  assert.ok(wins[0] >= 18, `legend won ${wins[0]} of 24`);
});

test('players who end up inside each other ease apart instead of jumping', () => {
  const g = live(); put(g.p[0], 1, 5); put(g.p[1], 1.1, 5);
  let widest = 0; for (let i = 0; i < 40; i++) { const was = g.p.map(p => [p.x, p.z]); g.update(DT, [{}, {}]); g.p.forEach((p, j) => { widest = Math.max(widest, Math.hypot(p.x - was[j][0], p.z - was[j][1])); }); }
  assert.ok(widest <= 0.07, `moved ${widest} m in one step`); assert.ok(Math.hypot(g.p[0].x - g.p[1].x, g.p[0].z - g.p[1].z) > C.move.bodyR * 2 - 0.02);
});

test('the same seed and inputs replay the same game', () => {
  const play = () => { const g = new Game({ seed: 7 }), ai = [new AI(0, 'baller', 1), new AI(1, 'baller', 2)]; for (let i = 0; i < 3600; i++) g.update(DT, ai.map(a => a.think(g, DT))); return JSON.stringify([g.p.map(p => [p.x, p.z, p.score, p.style]), g.ball.x]); };
  assert.equal(play(), play());
});

test('one tap in the air is the player\'s own dunk, two is a 360', () => {
  const seenKinds = new Set();
  for (const id of ['tempo', 'breeze', 'sky', 'moose', 'dime', 'rain', 'ghost', 'wonder', 'echo']) for (const taps of [1, 2]) {
    const g = live({ players: [id, id === 'tempo' ? 'breeze' : 'tempo'], seed: 4 }); park(g); put(g.p[0], 0, 5);
    const ev = run(g, 3, G => { const p = G.p[0], t = p.t; return p.state === 'dunk' ? { trick: (t > 0.08 && t < 0.12) || (taps > 1 && t > 0.18 && t < 0.22) } : { z: -1, turbo: true, shoot: Math.hypot(p.x, p.z) < 3.4 }; }, {}, e => seen(e, 'score') || seen(e, 'clank'));
    const up = ev.filter(e => e.type === 'dunkUp'); assert.equal(up.length, taps, id); assert.equal(up[0].sig, g.p[0].stats.dunks); seenKinds.add(up[0].sig);
    const s = seen(ev, 'score'); if (s) { assert.equal(s.level, taps); assert.equal(s.sig, taps === 1 ? g.p[0].stats.dunks : undefined); }
  }
  assert.equal(seenKinds.size, 9);
});
test('Echo steals more often right after a trick, and only then, and nobody else does', () => {
  const rate = (id, ago, trio) => { let n = 0; for (let seed = 1; seed <= 400; seed++) { const g = live({ players: trio ? ['tempo', 'sky', 'moose', id, 'rain', 'wonder'] : ['tempo', id], seed }), p = g.p[0], q = g.p[trio ? 3 : 1]; g.p.forEach((o, k) => { if (o !== p && o !== q) put(o, k % 2 ? 6 : -6, 9 + k * 0.4); }); g.ball.owner = 0; put(p, 0, 6); put(q, 0, 5.1); q.face = 0; p.tricked = g.time - ago; q.set('steal'); const s = seen(run(g, 0.2), 'steal'); if (s) { n++; assert.equal(!!s.eyes, id === 'echo' && ago < 1); } } return n / 400; };
  for (const [trio, more] of [[true, 1.5], [false, 1.1]]) { // worth more in a team, where she gets fewer chances
    const after = rate('echo', 0.3, trio), later = rate('echo', 3, trio); assert.ok(later > 0.05 && after > later * more, `${after} after a trick, ${later} later`); assert.ok(after < 0.8); assert.equal(rate('dime', 0.3, trio), rate('dime', 3, trio)); }
  const g = live({ players: ['tempo', 'echo'] }), [p, q] = g.p; put(q, 5, 9); assert.equal(g.reads(q, p), false); g.startTrick(p, { x: 1 }, 1); run(g, 0.7); assert.equal(p.state, 'move'); assert.equal(g.reads(q, p), true); assert.equal(g.reads(p, q), false); run(g, 1.2); assert.equal(g.reads(q, p), false);
});
test('the elbow hang lasts longer than the others and is over before the next ball', () => {
  const hung = id => { for (let seed = 1; seed < 20; seed++) { const g = live({ players: [id, 'moose'], seed }); park(g); put(g.p[0], 0, 5); let t = 0, high = 0, down = false; run(g, 5, G => { const p = G.p[0]; if (p.state === 'hang') { t += DT; if (p.t < p.act.hold) high = Math.max(high, p.t); } else if (t) down = down || p.state === 'move' && p.y === 0 && G.phase === 'scored'; return p.state === 'dunk' ? { trick: p.t > 0.08 && p.t < 0.12 } : { z: -1, turbo: true, shoot: Math.hypot(p.x, p.z) < 3.4 }; }, {}, e => seen(e, 'check')); if (t) { assert.ok(down, `${id} is back on the ground`); return high; } } };
  const echo = hung('echo'), sky = hung('sky'); assert.ok(echo > sky + 0.3, `${echo} and ${sky}`); assert.ok(Math.abs(sky - C.dunk.hang) < 0.03);
});
test('Breeze shoots better once somebody is close to winning, and nobody else does', () => {
  for (const players of [['breeze', 'tempo'], ['sky', 'breeze', 'moose', 'tempo', 'dime', 'rain']]) for (const side of [0, 1]) {
    const g = new Game({ players, target: 11 }), b = g.p.find(p => p.id === 'breeze'), lead = g.lead(side); lead.score = 6; g.basket(lead, 1, 'jumper'); assert.equal(g.late, false); assert.equal(g.touch(b), b.stats.shot); assert.ok(!seen(g.drain(), 'clutch'));
    g.basket(lead, 1, 'jumper'); assert.equal(g.late, true); assert.ok(g.touch(b) > b.stats.shot * 1.1); for (const q of g.p) if (q !== b) assert.equal(g.touch(q), q.stats.shot);
    assert.equal(seen(g.drain(), 'clutch').who, b.i); g.basket(lead, 1, 'jumper'); assert.ok(!seen(g.drain(), 'clutch'), 'said once');
  }
});
test('off the glass the ball goes to the backboard and back without a jump, however late the tap', () => {
  for (const at of [0.02, 0.15, 0.3, 0.45, 0.56]) for (const x of [-2.4, 0, 2.4]) {
    const g = live({ players: ['breeze', 'tempo'], seed: 4 }); park(g); put(g.p[0], x, 4.4); let was = null, body = null, wall = 0, near = 9, done = null; const p = g.p[0], types = [];
    for (let i = 0; i < 240 && !done; i++) {
      const up = p.state === 'dunk', r = Math.hypot(p.x, p.z); g.update(DT, [up ? { trick: p.t / p.act.time > at && p.act.level < 1 } : { x: -p.x / r, z: -p.z / r, turbo: true, shoot: r < 3.5 }, {}]); const ev = g.drain(), b = g.ball; types.push(...ev.map(e => e.type + (e.toss ? ' toss' : '')));
      if (p.state === 'dunk' && p.act.level === 1) { if (was) { assert.ok(Math.hypot(b.x - was[0], b.y - was[1], b.z - was[2]) < 0.45, `ball moved ${Math.hypot(b.x - was[0], b.y - was[1], b.z - was[2]).toFixed(2)} m at ${(p.t / p.act.time).toFixed(2)}, tapped at ${at}`); assert.ok(Math.hypot(p.x - body[0], p.y - body[1], p.z - body[2]) < 0.2); } was = [b.x, b.y, b.z]; body = [p.x, p.y, p.z]; near = Math.min(near, b.z - C.board.z); if (b.z - C.board.z - C.ballR < 0.16) { wall++; assert.ok(Math.abs(b.x) < C.board.halfW && b.y > C.board.y0 && b.y < C.board.y1); } assert.ok(b.z > C.board.z + C.ballR - 0.001); }
      done = ev.find(e => e.type === 'score' || e.type === 'clank');
    }
    assert.ok(done, 'finished'); assert.ok(wall > 0, `closest ${near.toFixed(2)}`); assert.deepEqual(types.filter(t => /toss/.test(t)), ['toss', 'board toss', 'catch toss']); if (done.type === 'score') assert.equal(done.sig, 'glass');
  }
});
test('Wonder fills the Gamebreaker faster with tricks, steals and dunks, and with nothing else', () => {
  for (const [players, spark] of [[['wonder', 'tempo'], 0.115], [['wonder', 'sky', 'moose', 'tempo', 'dime', 'rain'], 0.15]]) { // half as fast again in a team, less on her own
    const g = new Game({ players }), w = g.p[0], t = g.p.find(p => p.id === 'tempo'), gain = (p, how, v) => { p.meter = 0.3; g[how](p, v); return p.meter - 0.3; }; g.drain();
    assert.ok(Math.abs(gain(w, 'flair', 0.1) - spark) < 1e-9); assert.ok(Math.abs(gain(t, 'flair', 0.1) - 0.1) < 1e-9); assert.ok(Math.abs(gain(w, 'fill', 0.1) - 0.1) < 1e-9); assert.ok(Math.abs(gain(w, 'fill', -0.1) + 0.1) < 1e-9);
    assert.deepEqual(g.drain().filter(e => e.type === 'spark').map(e => e.who), [0]);
  }
});

test('a second quick tap crosses back over, whichever way the first one went', () => {
  for (const x of [1, -1]) {
    const g = live(), p = g.p[0]; park(g); put(p, 0, 6); const hand = p.hand; let far = 0;
    const ev = run(g, 1, (G) => ({ x, trick: p.state === 'move' ? !far : p.state === 'trick' && p.t > 0.12 && p.t < 0.18 }), {}, () => { far = Math.max(far, x * p.x); return far > 0 && p.state === 'move'; });
    assert.deepEqual(ev.filter(e => e.type === 'trick').map(e => e.kind).slice(1), ['double']); assert.ok(far > 0.6, `went ${far}`); assert.ok(x * p.x < far - 0.4, 'came back'); assert.equal(p.hand, hand);
  }
});

test('pushing sideways up close steps around a defender, and only if there is one', () => {
  const drive = seed => { const g = live({ seed }); put(g.p[0], 0, 4.6); return g; }, go = g => run(g, 3, G => { const p = G.p[0]; return p.state === 'move' && G.has(p) ? { x: Math.hypot(p.x, p.z) < 3.6 ? 0.8 : 0, z: -0.7, shoot: Math.hypot(p.x, p.z) < 3.3 } : {}; }, {}, e => seen(e, 'score') || seen(e, 'miss'));
  let g = drive(3); park(g); assert.ok(!seen(go(g), 'euro'));
  let made = 0; for (let seed = 1; seed <= 20; seed++) { g = drive(seed); put(g.p[1], 0, 2); const ev = go(g); assert.ok(seen(ev, 'euro'), `seed ${seed}`); const s = seen(ev, 'score'); if (s) { made++; assert.equal(s.value, 1); assert.equal(s.kind, 'layup'); } }
  assert.ok(made > 6 && made < 20, `${made} of 20 went in`);
});

test('pushing away from the hoop is a fadeaway: it drifts back and is blocked less', () => {
  const blocks = [0, 0]; for (const away of [0, 1]) for (let seed = 1; seed <= 150; seed++) {
    const g = live({ seed }), p = g.p[0], q = g.p[1]; put(p, 0, 4.6); put(q, 0, 4.6 - 0.95 - seed % 5 * 0.06); const z = p.z;
    const ev = run(g, 1.6, () => ({ z: away, shoot: p.state === 'move' ? g.has(p) : p.t < C.shot.ideal }), () => ({ shoot: p.state === 'shoot' && p.t > 0.16 }), e => seen(e, 'shot') || seen(e, 'block'));
    assert.equal(!!seen(ev, 'fade'), !!away); if (seen(ev, 'block')) blocks[away]++; else if (away) assert.ok(p.z > z + 0.3, `drifted ${p.z - z}`); else assert.ok(Math.abs(p.z - z) < 0.3);
  }
  assert.ok(blocks[1] < blocks[0] * 0.7, `blocked ${blocks[1]} fadeaways and ${blocks[0]} straight jumpers of 150`);
});
test('any two players can play each other one on one, all the way to the end', () => {
  const ids = Object.keys(STATS); let n = 0;
  ids.forEach((a, i) => ids.slice(i + 1).forEach(b => {
    const g = new Game({ players: [a, b], target: 5, seed: 40 + n++ }), ai = [new AI(0, 'baller', n), new AI(1, 'baller', n + 50)]; let t = 0;
    for (; g.phase !== 'over' && t < 900; t += DT) { g.update(DT, ai.map(q => q.think(g, DT))); g.drain(); }
    assert.equal(g.phase, 'over', `${a} against ${b} never ended`); assert.ok(g.p.every(p => [p.x, p.y, p.z, p.score].every(Number.isFinite)), `${a} against ${b} went wrong`); assert.equal(g.p[g.winner].score >= 5, true);
  })); assert.equal(n, 36);
});
