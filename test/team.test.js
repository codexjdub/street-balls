// Three on three: passing, team mates, team defence and the shared score. Run with: node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const { Game, STATS, against, config: C } = require('../js/game.js');
const { Team } = require('../js/team.js');

const DT = C.step, SIX = ['tempo', 'sky', 'moose', 'dime', 'rain', 'breeze'];
const live = (opts = {}) => { const g = new Game({ players: SIX, first: 0, ...opts }); while (g.phase !== 'live') g.update(DT, []); g.drain(); return g; };
const put = (p, x, z, face) => { p.x = x; p.z = z; p.vx = p.vz = 0; if (face !== undefined) p.face = face; };
const park = (g, team) => g.p.filter(p => p.team === team).forEach((p, i) => put(p, -7 + i * 1.2, -1.5)); // out of the way
const run = (g, secs, press = () => [], stop = () => false) => { const all = []; for (let t = 0; t < secs; t += DT) { g.update(DT, press(g, t)); all.push(...g.drain()); if (stop(all)) break; } return all; };
const tap = (i, b, extra = {}) => (g, t) => { const o = []; o[i] = { x: 0, z: 0, ...extra, [b]: t < 0.05 }; return o; };
const seen = (ev, type) => ev.find(e => e.type === type);
const spread = g => { put(g.p[0], 0, 8); put(g.p[1], 5, 5); put(g.p[2], -5, 5); };

test('six players make two teams of three that share a score and a Gamebreaker', () => {
  const g = live(); assert.deepEqual(g.p.map(p => p.team), [0, 0, 0, 1, 1, 1]); g.p[1].score = 5; g.p[4].score = 2; assert.deepEqual(g.p.map(p => p.score), [5, 5, 5, 2, 2, 2]);
  g.fill(g.p[2], 0.3); assert.equal(g.p[0].meter, g.p[2].meter); assert.ok(g.p[0].meter > 0); assert.equal(g.p[5].meter, 0);
  for (const p of g.p) assert.notEqual(g.p[p.mark].team, p.team); assert.equal(new Set(g.p.map(p => p.mark)).size, 6);
});
test('a pass goes to the team mate you push towards, and control goes with it', () => {
  for (const [x, to] of [[1, 1], [-1, 2]]) { const g = live(); park(g, 1); spread(g); const ev = run(g, 1.5, tap(0, 'pass', { x }), e => seen(e, 'catch')); assert.equal(seen(ev, 'pass').to, to); assert.equal(seen(ev, 'catch').who, to); assert.equal(g.ball.owner, to); assert.equal(g.ctrl[0], to); }
});
test('a pass finds somebody who is running', () => {
  const g = live(); park(g, 1); spread(g); const ev = run(g, 2, (G, t) => { const o = []; o[0] = { x: 1, z: 0, pass: t < 0.05 }; o[1] = { x: 0, z: -1, turbo: true }; return o; }, e => seen(e, 'catch')); assert.equal(seen(ev, 'catch').who, 1); assert.ok(g.p[1].z < 4.2);
});
test('a pass through a defender gets picked off far more than a clear one', () => {
  const rate = (x, z) => { let n = 0; for (let seed = 1; seed <= 120; seed++) { const g = live({ seed }); park(g, 1); spread(g); if (x !== null) put(g.p[4], x, z, Math.atan2(-x, 8 - z)); if (seen(run(g, 1.2, tap(0, 'pass', { x: 1 }), e => seen(e, 'catch') || seen(e, 'steal')), 'steal')) n++; } return n / 120; };
  const clear = rate(null), lane = rate(3, 6.2), body = rate(0.9, 7.5); assert.equal(clear, 0); assert.ok(lane > 0.2 && lane < 0.5, `in the lane ${lane}`); assert.ok(body < lane / 1.5, `past the one in front ${body}`);
});
test('a stolen pass has to be cleared before the thieves can shoot', () => {
  let done = 0; for (let seed = 1; seed < 80 && !done; seed++) { const g = live({ seed }); park(g, 1); put(g.p[0], 0, 5); put(g.p[1], 4, 1); put(g.p[4], 2, 3, 0.8); const ev = run(g, 1.2, tap(0, 'pass', { x: 0.7, z: -0.7 }), e => seen(e, 'catch') || seen(e, 'steal')), s = seen(ev, 'steal'); if (!s || s.tip) continue; done = 1; assert.equal(g.ball.owner, 4); assert.equal(g.ctrl[1], 4); assert.ok(g.needClear); }
  assert.ok(done);
});
// Lobs, no-looks and put-backs.
const lob = (seed, { hold = 1, extra = {}, guard, press } = {}) => { const g = live({ seed }); park(g, 1); put(g.p[0], 0, 6.5, Math.PI); put(g.p[1], 3.2, 3); put(g.p[2], -6, 7); if (guard) guard(g); const ev = run(g, 3, (G, t) => { const o = []; o[0] = { x: 0.7, z: -0.7, pass: t < hold, ...extra }; if (press) o[1] = press(G); return o; }, e => seen(e, 'score') || seen(e, 'fumble') || seen(e, 'clank') || seen(e, 'steal') || seen(e, 'block')); return { g, ev }; };
test('a tap is a pass, holding the button is an alley-oop', () => {
  const a = lob(3, { hold: 0.05 }), b = lob(3); assert.ok(!seen(a.ev, 'pass').lob); assert.ok(seen(b.ev, 'pass').lob); assert.ok(!seen(b.ev, 'catch') || seen(b.ev, 'catch').oop);
});
test('an open alley-oop nearly always goes down, is caught above the rim, and counts as an assist and a dunk', () => {
  let made = 0; for (let seed = 1; seed <= 60; seed++) { const { g, ev } = lob(seed), s = seen(ev, 'score'); if (seen(ev, 'catch')) assert.equal(g.p[1].tally.shots, 1); if (!s) continue; made++; assert.equal(s.who, 1); assert.equal(s.assist, 0); assert.ok(s.oop); assert.deepEqual([g.p[1].tally.oops, g.p[1].tally.dunks, g.p[1].score], [1, 1, 1]); }
  assert.ok(made >= 48, `${made} of 60`); const g = live(); park(g, 1); put(g.p[0], 0, 6.5, Math.PI); put(g.p[1], 3.2, 3); let top = 0; run(g, 3, (G, t) => { if (G.p[1].state === 'dunk' && G.ball.mode === 'held') top = Math.max(top, G.ball.y); const o = []; o[0] = { x: 0.7, z: -0.7, pass: t < 1 }; return o; }, e => seen(e, 'score')); assert.ok(top > C.rim.y, `caught at ${top}`);
});
test('a defender in the air at the rim spoils most alley-oops', () => {
  const rate = guard => { let n = 0; for (let seed = 1; seed <= 60; seed++) if (seen(lob(seed, { guard }).ev, 'score')) n++; return n; };
  const up = () => { let n = 0; for (let seed = 1; seed <= 60; seed++) { const g = live({ seed }); park(g, 1); put(g.p[0], 0, 6.5, Math.PI); put(g.p[1], 3.2, 3); let jumped = 0; const ev = run(g, 3, (G, t) => { const o = [], b = G.ball, q = G.p[1], d = G.p[5]; o[0] = { x: 0.7, z: -0.7, pass: t < 1 }; if (b.lob) { put(d, q.x * 0.9, q.z * 0.9); if (b.T - b.t < 0.28 && !jumped) { jumped = 1; o[5] = { x: 0, z: 0, shoot: true }; } } return o; }, e => seen(e, 'score') || seen(e, 'fumble') || seen(e, 'clank') || seen(e, 'steal') || seen(e, 'block')); if (seen(ev, 'score')) n++; } return n; };
  const open = rate(), jump = up(); assert.ok(jump < open * 0.6, `open ${open}, contested ${jump}`);
});
test('pressing shoot as the lob arrives is perfect timing, and makes it safer and worth more', () => {
  const go = on => { let made = 0, sweet = 0, style = 0; for (let seed = 1; seed <= 150; seed++) { const { ev } = lob(seed, { press: G => ({ x: 0, z: 0, shoot: on && G.ball.lob && G.ball.T - G.ball.t < 0.05 }) }); if (seen(ev, 'sweet')) sweet++; const s = seen(ev, 'score'); if (s) { made++; style = s.pts; } } return { made, sweet, style }; };
  const a = go(false), b = go(true); assert.equal(a.sweet, 0); assert.ok(b.sweet > 140, `${b.sweet} timed`); assert.ok(b.made > a.made, `${a.made} to ${b.made}`); assert.ok(b.style > a.style);
});
test('no lob to somebody too far out, and none until the ball has been cleared', () => {
  const g = live(); park(g, 1); spread(g); const ev = run(g, 1, (G, t) => { const o = []; o[0] = { x: 1, z: 0, pass: t < 0.8 }; return o; }, e => seen(e, 'catch')); assert.ok(seen(ev, 'pass')); assert.ok(!seen(ev, 'pass').lob);
  const h = live(); put(h.p[1], 3, 3); assert.ok(h.canLob(h.p[0], h.p[1])); h.needClear = true; assert.ok(!h.canLob(h.p[0], h.p[1]));
});
test('turbo and pass is a no-look: it costs turbo, earns style once caught, and gets past hands more often', () => {
  const g = live(); park(g, 1); spread(g); const ev = run(g, 1.5, tap(0, 'pass', { x: 1, turbo: true }), e => seen(e, 'catch')), c = seen(ev, 'catch'); assert.ok(seen(ev, 'pass').fancy); assert.equal(c.pts, C.fancy.pts); assert.equal(g.p[0].style, C.fancy.pts); assert.ok(g.p[0].turbo < 1);
  const rate = turbo => { let n = 0; for (let seed = 1; seed <= 200; seed++) { const h = live({ seed }); park(h, 1); spread(h); put(h.p[4], 3, 6.2, Math.atan2(-3, 1.8)); if (seen(run(h, 1.2, tap(0, 'pass', { x: 1, turbo }), e => seen(e, 'catch') || seen(e, 'steal')), 'steal')) n++; } return n; }; const plain = rate(false), fancy = rate(true); assert.ok(fancy < plain * 0.8, `${plain} plain, ${fancy} no-look`);
});
test('holding shoot under your own miss puts it back, and defenders cannot do that', () => {
  const go = who => { let up = 0, put_ = 0; for (let seed = 1; seed <= 60; seed++) { const g = live({ seed }); park(g, 1); put(g.p[0], 0, 6.2, Math.PI); put(g.p[who], 1.1, 1.6); put(g.p[2], -6, 7); Object.assign(g.ball, { mode: 'flight', owner: -1, last: 0, x: 0, y: 3.9, z: 1.2, vx: 0.3, vy: -1, vz: -3.2, shot: { by: 0, value: 1, kind: 'jumper', sure: false, gb: false, touched: false } }); g.board = 0; const ev = run(g, 2, () => { const o = []; o[who] = { x: 0, z: 0, shoot: true }; return o; }, e => seen(e, 'score') || seen(e, 'rebound') && !seen(e, 'rebound').putback); if (ev.some(e => e.type === 'dunkStart' && e.putback)) up++; const s = seen(ev, 'score'); if (s && s.putback) { put_++; assert.equal(s.who, who); assert.equal(g.p[who].tally.putbacks, 1); } } return [up, put_]; };
  const [up, made] = go(1); assert.ok(up >= 30 && made >= 15, `${up} up, ${made} in`); assert.deepEqual(go(4), [0, 0]);
});
test('switching on defence takes the player nearest the ball, and does nothing on offence', () => {
  const g = live({ first: 1 }); put(g.p[3], 3, 6); put(g.p[0], -5, 2); put(g.p[1], 2.4, 4.8); put(g.p[2], 0, 2); g.ctrl[0] = 0; assert.equal(g.swapCtrl(0), 1); assert.equal(g.ctrl[0], 1); assert.equal(g.swapCtrl(1), -1); assert.equal(g.ctrl[1], 3);
});
test('a basket straight off a pass is an assist', () => {
  let ok = 0; for (let seed = 1; seed < 40 && !ok; seed++) { const g = live({ seed }); park(g, 1); spread(g); put(g.p[1], 2, 4); run(g, 1.5, tap(0, 'pass', { x: 0.5, z: -0.9 }), e => seen(e, 'catch')); let down = 0; const ev = run(g, 4, G => { const o = []; o[1] = { x: 0, z: 0, shoot: G.p[1].state === 'move' ? !down++ || down < 3 : G.p[1].t < C.shot.ideal }; return o; }, e => seen(e, 'score') || seen(e, 'miss')), s = seen(ev, 'score'); if (!s) continue; ok = 1; assert.equal(s.who, 1); assert.equal(s.assist, 0); assert.equal(g.p[0].tally.assists, 1); assert.equal(g.p[2].score, s.value); }
  assert.ok(ok);
});
test('computer teams always finish, stay on the court, pass, and harder teams win more', () => {
  let hard = 0, passes = 0, baskets = 0; for (let seed = 1; seed <= 8; seed++) {
    const g = new Game({ players: SIX, seed, target: 11, first: seed & 1 }), side = seed & 1, T = [0, 1].map(t => new Team(t, t === side ? 'legend' : 'rookie', seed + t)); let n = 0;
    for (; n < 60 * 600 && g.phase !== 'over'; n++) { const o = []; for (const t of T) t.think(g, DT, o); g.update(DT, o); for (const e of g.drain()) { if (e.type === 'pass') passes++; if (e.type === 'score') baskets++; } for (const p of g.p) assert.ok(Math.abs(p.x) <= 8 && p.z <= 11.7 && p.z >= -3 && p.y >= 0, `${p.id} left the court`); }
    assert.equal(g.phase, 'over', `seed ${seed} never finished`); if (g.p[g.winner].team === side) hard++;
  }
  assert.ok(hard >= 6, `legend won ${hard} of 8`); assert.ok(passes / baskets > 1, `${passes} passes for ${baskets} baskets`);
});
test('the same seed plays the same three on three', () => {
  const once = () => { const g = new Game({ players: SIX, seed: 5 }), T = [new Team(0, 'baller', 1), new Team(1, 'baller', 2)]; for (let i = 0; i < 3000; i++) { const o = []; for (const t of T) t.think(g, DT, o); g.update(DT, o); g.drain(); } return g.p.map(p => [p.x, p.z, p.score]).concat([g.ball.x, g.ball.z]).join(); }; assert.equal(once(), once());
});
test('any three can play any other three, all the way to the end', () => {
  const ids = Object.keys(STATS); for (let n = 0; n < 16; n++) { // over sixteen games everybody plays with and against everybody
    const a = ids.map((_, i) => ids[(i * [1, 3, 5, 7][n & 3] + (n >> 2)) % 8]), g = new Game({ players: [...a.slice(0, 3), ...against(a.slice(0, 3), a.slice(3, 6))], target: 5, seed: 60 + n, first: n & 1 }), T = [new Team(0, 'baller', n), new Team(1, 'baller', n + 50)]; let t = 0;
    for (; g.phase !== 'over' && t < 900; t += DT) { const o = []; for (const q of T) q.think(g, DT, o); g.update(DT, o); g.drain(); }
    assert.equal(g.phase, 'over', `${a} never ended`); assert.ok(g.p.every(p => [p.x, p.y, p.z, p.score].every(Number.isFinite)), `${a} went wrong`);
  }
});
test('players of the same build start out guarding each other, whatever order they were picked in', () => {
  assert.deepEqual(against(['moose', 'tempo', 'sky'], ['rain', 'dime', 'breeze']), ['rain', 'dime', 'breeze']); assert.deepEqual(against(['tempo', 'sky', 'moose'], ['rain', 'dime', 'breeze']), ['dime', 'breeze', 'rain']);
  const them = ['ghost', 'moose', 'wonder'], out = against(['rain', 'dime', 'breeze'], them); assert.equal(out[0], 'moose'); assert.deepEqual(out.slice().sort(), them.slice().sort()); assert.deepEqual(them, ['ghost', 'moose', 'wonder']);
});
