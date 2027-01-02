/* Computer levels. Strength comes from what a level looks at and how far it looks ahead over the dice
   (its "plies"), never from time, so a level plays the same on a phone and a laptop. How each level thinks is
   in js/ai.js (CFG, same ids). MEASURED is copied from tests/arena.mjs runs (head-to-head whole games, the
   same dice played twice with the sides swapped): only measured pairs are listed. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BgLevels = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const LEVELS = [
    { id: 1, name: 'Beginner', note: 'Half its moves are random' },
    { id: 2, name: 'Easy', note: 'Counts pips and blots' },
    { id: 3, name: 'Medium', note: 'Full evaluation, no look-ahead' },
    { id: 4, name: 'Hard', note: 'Looks at your next roll' },
    { id: 6, name: 'Expert', note: 'Trained neural network' },
  ];
  // Expert is not in js/ai.js: it is the program behind js/expert.js. There is no level 5 on the page: that number is
  // the 2-ply search of js/ai.js CFG, measured against Hard and not proven stronger (EXPERIMENTAL below).
  const EXPERT = 6;
  const byId = id => LEVELS.find(l => l.id === id) || LEVELS[2];
  /* score = the LOWER level's share of games won; ci = half-width of its 95% interval; ppg = the higher level's
     net points per game (gammon 2, backgammon 3, no cube). Run 2026-12-15 on the laptop,
     `node tests/arena.mjs <a> <b> <games> 1`. */
  const MEASURED = {
    date: '2026-12-15, Expert 2027-01-02',
    gamesPerPair: { '1v2': 4000, '2v3': 4000, '1v3': 2000, '3v4': 600, '4v6': 40000 },
    pairs: {
      '1v2': { games: 4000, w: 465, l: 3535, score: 0.116, ci: 0.01, ppg: 1.347 },
      '2v3': { games: 4000, w: 893, l: 3107, score: 0.223, ci: 0.013, ppg: 0.777 },
      '1v3': { games: 2000, w: 97, l: 1903, score: 0.049, ci: 0.009, ppg: 1.812 },
      '3v4': { games: 600, w: 257, l: 343, score: 0.428, ci: 0.04, ppg: 0.16 },
      // tests/wildbg-arena.mjs on GitHub, counted run 53279399719, seed 4127 (docs/wildbg-plan.md)
      '4v6': { games: 40000, w: 12967, l: 27033, score: 0.324, ci: 0.005, ppg: 0.516 },
    },
  };
  /* Hard (1-ply) against the 2-ply search, seeds 1 and 2 added up: 500 games, Hard won 238 = 47.6%
     (interval 43.2% to 52.0%), 2-ply +0.054 points per game. Not a proven difference, so not a level. */
  const EXPERIMENTAL = { '4v5': { games: 500, w: 238, l: 262, score: 0.476, ci: 0.044, ppg: 0.054 } };
  /* The doubling cube (js/cube.js), measured with tests/cube-arena.mjs: money games, the same checker play on
     both sides, the same dice played twice with the sides swapped, seed 1. ppg = net points per game for the
     side using the cube judgement, lo..hi its 95% interval. vsNone: against the same computer that never
     doubles and takes everything (the no-cube baseline). vsTaker: against one that doubles the same way but
     takes everything (so only the take / drop decision differs). */
  const CUBE = {
    date: '2026-12-15',
    vsNone: { level: 3, games: 4000, ppg: 0.335, lo: 0.320, hi: 0.350 },
    vsNoneHard: { level: 4, games: 300, ppg: 0.313, lo: 0.247, hi: 0.379 },
    vsTaker: { level: 3, games: 4000, ppg: 0.127, lo: 0.092, hi: 0.161 },
  };
  return { LEVELS, EXPERT, byId, MEASURED, EXPERIMENTAL, CUBE };
});
