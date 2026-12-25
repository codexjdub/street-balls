// Every number worth tuning lives here. Distances are metres, times are seconds.
(function (root) {
  const SH = root.SH = root.SH || {};
  SH.config = {
    step: 1 / 60,
    gravity: 9.8,
    buffer: 0.16,
    court: { arc: 6.5, x: 7.9, zMin: -2.9, zMax: 11.6, checkZ: 7.9 },
    rim: { y: 3.05, r: 0.232, tube: 0.0125 },
    board: { z: -0.4, halfW: 0.92, y0: 2.84, y1: 3.98 },
    ballR: 0.124,

    move: { run: 4.472, turbo: 6.656, withBall: 0.93, accel: 24.3, turn: 13.94, bodyR: 0.45 },
    turbo: { drain: 0.3, regen: 0.2, idleRegen: 0.34 },

    shot: {
      jumpAt: 0.16, jumpV: 3.5, ideal: 0.47, perfect: 0.06, good: 0.15, latest: 0.72,
      base: [[0, 0.72], [3, 0.64], [5, 0.56], [6.6, 0.47], [8, 0.3], [11, 0.1]],
      perfectBonus: 0.34, goodBonus: 0.14, badTiming: 0.26,
      contestRange: 1.9, contest: 0.26, contestAir: 0.4, moving: 0.07, gamebreaker: 0.3,
    },
    layup: { range: 2.7, time: 0.5, height: 0.62, base: 0.86, contest: 0.36 },
    dunk: { range: 2, turboRange: 3.875, gbRange: 6.5, height: 1.666, miss: 0.04, missPerLevel: 0.08, block: 0.403, poster: 0.77, crowded: 0.3, hang: 0.5 },
    jump: { v: 4.0, reach: 2.45 },

    steal: { time: 0.46, hitAt: 0.12, range: 1.3, chance: 0.26, idle: 0.1, turbo: 0.14 },
    trick: { time: 0.42, cost: 0.09, speed: 6.05, safeFrom: 0.03, safeTo: 0.36, comboWindow: 2.4 },
    ankles: { range: 2.1, base: 0.0512, whiff: 0.416, wrongWay: 0.128, combo: 0.04, stumble: 0.9, fall: 1.6 },

    meter: { trick: 0.03, fresh: 1.5, ankles: 0.15, steal: 0.12, block: 0.15, dunk: 0.08, dunkLevel: 0.06, poster: 0.1, two: 0.1, basket: 0.05, lose: 0.08 },
    gamebreaker: { time: 12, bonus: 1, penalty: 1 },

    show: { slow: 1.35, impact: 1.8, near: 1.1 }, // big plays: slow motion, hit-stop and shake; how close the camera stays
    phase: { check: 0.85, scored: 2.125, swap: 1.7425 },
  };
  if (typeof module !== 'undefined') module.exports = SH.config;
})(typeof window !== 'undefined' ? window : globalThis);
