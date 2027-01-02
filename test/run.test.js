// The street run: who you meet, who joins you, and picking up a saved run. Run with: node --test
const test = require('node:test'), assert = require('node:assert/strict'), { Game, STATS } = require('../js/game.js'), run = require('../js/run.js');

test('whoever you are, a run goes past the eight others: five alone, then the last three together', () => {
  assert.deepEqual([...run.ORDER].sort(), Object.keys(STATS).sort());
  for (const who of run.ORDER) {
    const r = run.fresh(who), met = []; for (let i = 0; i < 5; i++) { const g = run.game(r); assert.deepEqual([g.players.length, g.players[0], g.target], [2, who, 7]); met.push(g.players[1]); assert.deepEqual(run.crew(r), met.slice(0, i)); assert.equal(run.win(r), g.players[1]); }
    const g = run.game(r); assert.deepEqual([g.players.length, g.target, g.level], [6, 11, 'legend']); assert.equal(g.players[0], who); assert.ok(g.players.slice(1, 3).every(k => met.includes(k))); assert.equal(new Set([who, ...met, ...g.players.slice(3)]).size, 9); assert.ok(new Game(g).trio); assert.equal(run.win(r), null); assert.equal(run.check(r), null);
  }
});
test('it never gets easier on the way', () => { const hard = ['rookie', 'baller', 'legend'].indexOf.bind(['rookie', 'baller', 'legend']); assert.equal(run.LEVELS.length, run.GAMES); run.LEVELS.forEach((l, i) => assert.ok(hard(l) >= (i ? hard(run.LEVELS[i - 1]) : 0))); });
test('a saved run goes on where it was, and a broken one is left behind', () => {
  const at = JSON.parse(JSON.stringify({ who: 'ghost', won: 3, mates: [] })); assert.deepEqual(run.check(at), at); const end = { who: 'tempo', won: 5, mates: ['rain', 'echo'] }; assert.deepEqual(run.check(end), end);
  assert.deepEqual(run.check({ who: 'tempo', won: 5, mates: ['rain', 'moose'] }).mates, ['breeze', 'echo']); assert.deepEqual(run.check({ who: 'tempo', won: 5 }).mates, ['breeze', 'echo']);
  for (const bad of [null, undefined, 7, 'x', {}, { who: 'brick', won: 1 }, { who: 'sky' }, { who: 'sky', won: 6 }, { who: 'sky', won: -1 }, { who: 'sky', won: 1.5 }]) assert.equal(run.check(bad), null);
});

test('a run moves from court to court, from noon to night', () => {
  const R = run, r = R.fresh('tempo'), seen = []; for (let i = 0; i < R.GAMES; i++) { seen.push(R.game(r).court); R.win(r); }
  assert.deepEqual(seen, R.COURTS); assert.equal(R.COURTS.length, R.GAMES); assert.equal(new Set(seen).size, 5); assert.equal(seen[0], 'block'); assert.equal(seen.at(-1), 'night');
});
