/* Headless arena for the doubling cube: two CUBE policies play money games against each other while both
   sides move their checkers at the same level, so any difference in points comes from the cube alone.
     node tests/cube-arena.mjs <policyA> <policyB> <games> [seed] [level]     e.g.  node tests/cube-arena.mjs cube none 2000 1 3
   Policies:
     cube   js/cube.js (what the computers on the page use)
     none   never doubles, always takes: the same as playing without the cube when both sides use it
     naive  doubles whenever its quick win chance is over 50%, always takes
     drop   never doubles, always drops
     taker / dropper   double like "cube" but take / drop every double (they test the take decision alone)
   Games come in pairs with the same dice and the sides swapped (dice from a seeded mulberry32, as in
   tests/arena.mjs). The checker plays do not depend on the cube, so every game is also played to its end
   without the cube: that "cubeless" result is printed beside the real one (for levels 2 and up it is exactly 0
   over a pair, which is the check that the pairing works). No double on the opening roll; the cube stops at 64.
   The interval is 95%, from the spread of the pairs' net points.
   BG_CUBE_T='{"first":0.7}' changes policy "cube"'s thresholds for one run. */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const R = require('../js/rules.js');
const AI = require(process.env.BG_AI || '../js/ai.js');
const C = require(process.env.BG_CUBE || '../js/cube.js');
if (process.env.BG_CUBE_T) Object.assign(C.T, JSON.parse(process.env.BG_CUBE_T));

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const die = rng => 1 + Math.floor(rng() * 6);

const POLICIES = {
  cube: { double: (st, s) => C.shouldDouble(st, s), take: (st, s) => C.shouldTake(st, s) },
  none: { double: () => false, take: () => true },
  naive: { double: (st, s) => 1 - AI.evaluate(st.pos, 1 - s).win > 0.5, take: () => true },
  drop: { double: () => false, take: () => false },
  taker: { double: (st, s) => C.shouldDouble(st, s), take: () => true },      // doubles like "cube", takes everything
  dropper: { double: (st, s) => C.shouldDouble(st, s), take: () => false },   // doubles like "cube", drops everything
};

/** One money game. pol = [side 0's cube policy, side 1's]. Returns the result with the cube and without it. */
export function playGame(level, pol, diceRng, noiseRng, count) {
  let pos = R.newPos();
  let a, b;
  do { a = die(diceRng); b = die(diceRng); } while (a === b);
  let turn = a > b ? 0 : 1, first = true, plies = 0, value = 1, owner = -1, cubed = null;
  for (;;) {
    if (!first) {
      if (!cubed && value < 64 && (owner === -1 || owner === turn)) {
        const st = { pos, turn, phase: 'roll', cube: { on: true, value, owner }, match: { to: 0, score: [0, 0], crawford: false } };
        if (pol[turn].double(st, turn)) {
          count.doubles[turn]++;
          st.phase = 'cube';
          if (pol[1 - turn].take(st, 1 - turn)) { count.takes[1 - turn]++; value *= 2; owner = 1 - turn; }
          else { count.drops[1 - turn]++; cubed = { winner: turn, points: value }; }   // the game goes on only for the cubeless result
        }
      }
      a = die(diceRng); b = die(diceRng);
    }
    first = false;
    const play = AI.choose(pos, turn, a, b, level, noiseRng);
    if (play) pos = play.pos;
    plies++;
    const res = R.result(pos);
    if (res) return { cubeless: { winner: res.winner, points: res.points }, cubed: cubed || { winner: res.winner, points: res.points * value }, value };
    if (plies > 4000) throw new Error('game did not end');
    turn = 1 - turn;
  }
}

function match(pa, pb, games, seed, level) {
  if (!POLICIES[pa] || !POLICIES[pb]) throw new Error('policies: ' + Object.keys(POLICIES).join(', '));
  games -= games % 2;
  const noise = mulberry32(seed * 7919 + 13);
  const cnt = { doubles: [0, 0], takes: [0, 0], drops: [0, 0] };      // index 0 = policy A, 1 = policy B
  const pairs = [];
  let net = 0, flat = 0, wins = 0, sumValue = 0, pair = 0;
  const t0 = Date.now();
  for (let g = 0; g < games; g++) {
    const aSide = g & 1;
    const c = { doubles: [0, 0], takes: [0, 0], drops: [0, 0] };
    const pol = aSide === 0 ? [POLICIES[pa], POLICIES[pb]] : [POLICIES[pb], POLICIES[pa]];
    const r = playGame(level, pol, mulberry32(seed * 1000003 + (g >> 1)), noise, c);
    for (const k of Object.keys(cnt)) { cnt[k][0] += c[k][aSide]; cnt[k][1] += c[k][1 - aSide]; }
    const mine = r.cubed.winner === aSide ? r.cubed.points : -r.cubed.points;
    net += mine; pair += mine; sumValue += r.value;
    if (r.cubed.winner === aSide) wins++;
    flat += r.cubeless.winner === aSide ? r.cubeless.points : -r.cubeless.points;
    if (aSide === 1) { pairs.push(pair); pair = 0; }
  }
  const n = pairs.length, mean = net / games;
  const mp = pairs.reduce((x, y) => x + y, 0) / n;
  const sd = Math.sqrt(pairs.reduce((x, y) => x + (y - mp) * (y - mp), 0) / (n - 1));
  const half = 1.96 * sd / Math.sqrt(n) / 2;                         // per game: a pair is two games
  const secs = ((Date.now() - t0) / 1000).toFixed(0);
  console.log(`Cube policy "${pa}" vs "${pb}": ${games} money games, checkers at level ${level} on both sides (seed ${seed}, ${secs} s)`);
  console.log(`  "${pa}" net points per game: ${mean >= 0 ? '+' : ''}${mean.toFixed(3)} (95% interval ${(mean - half).toFixed(3)} to ${(mean + half).toFixed(3)}); it won ${wins} of ${games} games`);
  console.log(`  the same games without the cube: ${(flat / games).toFixed(3)} per game`);
  console.log(`  "${pa}": ${cnt.doubles[0]} doubles (${cnt.takes[1]} taken, ${cnt.drops[1]} dropped by "${pb}"); "${pb}": ${cnt.doubles[1]} doubles (${cnt.takes[0]} taken, ${cnt.drops[0]} dropped by "${pa}"); average cube at the end ${(sumValue / games).toFixed(2)}`);
  console.log(JSON.stringify({ a: pa, b: pb, level, games, seed, net: +mean.toFixed(3), ci: +half.toFixed(3), cubeless: +(flat / games).toFixed(3), doublesA: cnt.doubles[0], takenByB: cnt.takes[1], droppedByB: cnt.drops[1], doublesB: cnt.doubles[1], takenByA: cnt.takes[0], droppedByA: cnt.drops[0], T: pa === 'cube' || pb === 'cube' ? C.T : undefined }));
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('tests/cube-arena.mjs')) {
  const [, , pa, pb, n, sd, lv] = process.argv;
  if (pa && pb) match(pa, pb, +(n || 400), +(sd || 1), +(lv || 3));
  else console.log('usage: node tests/cube-arena.mjs <policyA> <policyB> <games> [seed] [level]   policies: ' + Object.keys(POLICIES).join(', '));
}
