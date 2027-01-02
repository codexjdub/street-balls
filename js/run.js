// The street run: beat five players one on one, first to 7. Everybody you beat joins your crew. Then you and two of them play the last three, first to 11.
// A run is plain data, so it can be saved: who you are, how many games you have won, and the two you take to the final.
(function (root) {
  const SH = root.SH = root.SH || {};
  const ORDER = ['rain', 'dime', 'tempo', 'sky', 'breeze', 'echo', 'ghost', 'moose', 'wonder']; // easiest first, going by many games between computer players
  const LEVELS = ['rookie', 'rookie', 'baller', 'baller', 'legend', 'legend'], SOLO = 5, GAMES = SOLO + 1;
  const COURTS = ['block', 'beach', 'rainbow', 'roof', 'night', 'night']; // one day, from noon to night, and back home for the end of it

  const others = who => ORDER.filter(k => k !== who), foes = who => others(who).slice(0, SOLO), last = who => others(who).slice(SOLO);
  const fresh = who => ({ who, won: 0, mates: [] }), crew = r => foes(r.who).slice(0, r.won);
  // Who plays the next game, you first, how hard it is and how long it goes.
  const game = r => ({ players: r.won < SOLO ? [r.who, foes(r.who)[r.won]] : [r.who, ...r.mates, ...last(r.who)], level: LEVELS[r.won], target: r.won < SOLO ? 7 : 11, court: COURTS[r.won] });
  // One more game won. Gives back who joins you, or null when that was the final. Until you pick, the last two who joined go to the final.
  function win(r) { r.won++; if (r.won === SOLO) r.mates = crew(r).slice(-2); return r.won < GAMES ? foes(r.who)[r.won - 1] : null; }
  // A run as it was saved, or null if there is none to go on with.
  function check(r) {
    if (!r || !ORDER.includes(r.who) || !Number.isInteger(r.won) || r.won < 0 || r.won >= GAMES) return null; const good = Array.isArray(r.mates) && r.mates.length === 2 && r.mates[0] !== r.mates[1] && r.mates.every(k => crew(r).includes(k));
    return { who: r.who, won: r.won, mates: r.won < SOLO ? [] : good ? r.mates.slice() : crew(r).slice(-2) };
  }
  SH.run = { ORDER, LEVELS, COURTS, SOLO, GAMES, foes, last, fresh, crew, game, win, check };
  if (typeof module !== 'undefined') module.exports = SH.run;
})(typeof window !== 'undefined' ? window : globalThis);
