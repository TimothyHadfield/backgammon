/* Headless arena: two computer levels play whole games against each other.
     node tests/arena.mjs <levelA> <levelB> <games> [seed]        e.g.  node tests/arena.mjs 3 4 400 7
     node tests/arena.mjs time                                    ms per move for every level
   Games come in pairs with the same dice (same seed) and the sides swapped, so luck with the dice largely
   cancels. Dice come from a seeded mulberry32, the weak levels' noise from a second one. Every play goes
   through BgRules.legalPlays (inside BgAI.choose) and the result through BgRules.result.
   Prints wins, win rate with a 95% interval (normal approximation) and net points per game
   (gammon 2, backgammon 3), then one JSON line to copy into MEASURED in js/levels.js. */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const R = require('../js/rules.js');
const AI = require(process.env.BG_AI || '../js/ai.js');
// Tuning: BG_TUNE_B='{"sdc":1.2}' gives the SECOND level named its own copy of the computer with those weights
// changed (BgAI.K), so one setting can be played against another at the same level: node tests/arena.mjs 3 3 2000
let AI_B = AI;
if (process.env.BG_TUNE_B) {
  const file = require.resolve(process.env.BG_AI || '../js/ai.js');
  delete require.cache[file];
  AI_B = require(file);
  Object.assign(AI_B.K, JSON.parse(process.env.BG_TUNE_B));
}

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const die = rng => 1 + Math.floor(rng() * 6);

/** One game. levels = [level of side 0, level of side 1]. Returns { winner, points, plies, ms: [a, b], moves: [a, b] }. */
export function playGame(levels, diceRng, noiseRng, timing, ais) {
  let pos = R.newPos();
  let a, b;
  do { a = die(diceRng); b = die(diceRng); } while (a === b);     // opening roll: higher die starts, with both dice
  let turn = a > b ? 0 : 1, first = true, plies = 0;
  for (;;) {
    if (!first) { a = die(diceRng); b = die(diceRng); }
    first = false;
    const t0 = timing ? performance.now() : 0;
    const play = (ais ? ais[turn] : AI).choose(pos, turn, a, b, levels[turn], noiseRng);
    if (timing) { timing.ms[turn] += performance.now() - t0; timing.moves[turn]++; }
    if (play) pos = play.pos;
    plies++;
    const res = R.result(pos);
    if (res) return { winner: res.winner, points: res.points, plies };
    if (plies > 4000) throw new Error('game did not end');
    turn = 1 - turn;
  }
}

function match(la, lb, games, seed) {
  // A = the first level named. Game 2k: A sits on side 0; game 2k+1: same dice, A on side 1.
  const s = { games: 0, wA: 0, ptsA: 0, ptsB: 0, gamA: 0, gamB: 0, plies: 0 };
  const timing = { ms: [0, 0], moves: [0, 0] };
  const noise = mulberry32(seed * 7919 + 13);
  const t0 = Date.now();
  for (let g = 0; g < games; g++) {
    const pairSeed = seed * 1000003 + (g >> 1);
    const aSide = g & 1;
    const lv = aSide === 0 ? [la, lb] : [lb, la];
    const tm = { ms: [0, 0], moves: [0, 0] };
    const r = playGame(lv, mulberry32(pairSeed), noise, tm, aSide === 0 ? [AI, AI_B] : [AI_B, AI]);
    timing.ms[0] += tm.ms[aSide]; timing.ms[1] += tm.ms[1 - aSide];
    timing.moves[0] += tm.moves[aSide]; timing.moves[1] += tm.moves[1 - aSide];
    s.games++; s.plies += r.plies;
    if (r.winner === aSide) { s.wA++; s.ptsA += r.points; if (r.points > 1) s.gamA++; }
    else { s.ptsB += r.points; if (r.points > 1) s.gamB++; }
  }
  const n = s.games, p = s.wA / n, half = 1.96 * Math.sqrt(p * (1 - p) / n);
  const pct = x => (100 * x).toFixed(1) + '%';
  console.log(`Level ${la} vs level ${lb}: ${n} games (seed ${seed}, ${((Date.now() - t0) / 1000).toFixed(0)} s, ${(s.plies / n).toFixed(0)} turns per game)`);
  console.log(`  level ${la} won ${s.wA} (${pct(p)}, 95% interval ${pct(p - half)} to ${pct(p + half)}), level ${lb} won ${n - s.wA}`);
  console.log(`  points: level ${la} ${s.ptsA} (${s.gamA} gammons or better), level ${lb} ${s.ptsB} (${s.gamB}); net per game for level ${lb}: ${((s.ptsB - s.ptsA) / n).toFixed(3)}`);
  console.log(`  ms per move: level ${la} ${(timing.ms[0] / timing.moves[0]).toFixed(2)}, level ${lb} ${(timing.ms[1] / timing.moves[1]).toFixed(2)}`);
  const lo = Math.min(la, lb), hi = Math.max(la, lb);
  const wLo = la === lo ? s.wA : n - s.wA, ptsLo = la === lo ? s.ptsA : s.ptsB, ptsHi = la === lo ? s.ptsB : s.ptsA;
  const q = wLo / n;
  console.log(JSON.stringify({ [lo + 'v' + hi]: { games: n, w: wLo, l: n - wLo, score: +q.toFixed(3), ci: +(1.96 * Math.sqrt(q * (1 - q) / n)).toFixed(3), ppg: +((ptsHi - ptsLo) / n).toFixed(3), seed } }));
}

function timeLevels() {
  for (const lv of Object.keys(AI.CFG).map(Number)) {
    const tm = { ms: [0, 0], moves: [0, 0] };
    const games = lv >= 5 ? 3 : lv >= 4 ? 10 : 100;
    for (let g = 0; g < games; g++) playGame([lv, lv], mulberry32(1000 + g), mulberry32(5), tm);
    const mv = tm.moves[0] + tm.moves[1];
    console.log(`level ${lv}: ${((tm.ms[0] + tm.ms[1]) / mv).toFixed(3)} ms per move (${mv} moves, ${games} games against itself)`);
  }
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('tests/arena.mjs')) {
  const [, , x, y, n, sd] = process.argv;
  if (x === 'time') timeLevels();
  else if (x && y) match(+x, +y, +(n || 200), +(sd || 1));
  else console.log('usage: node tests/arena.mjs <levelA> <levelB> <games> [seed]   |   node tests/arena.mjs time');
}
