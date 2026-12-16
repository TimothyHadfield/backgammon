/* Odds tests. Ground truth: the standard table of shots at a lone blot on an otherwise open board
   (11, 12, 14, 15, 15, 17 for 1 to 6 pips away; 6, 6, 5, 3, 2, 3 for 7 to 12), which is itself just a count of
   dice outcomes and can be checked by hand, and the entry chances 36 - (closed points)^2. */
const test = require('node:test');
const assert = require('node:assert');
const R = require('../js/rules.js');
const O = require(process.env.BG_ODDS || '../js/odds.js');

function mk(a, b) {
  const side = m => { const x = new Array(26).fill(0); let n = 0; for (const k in m) { x[k] = m[k]; n += m[k]; } x[0] = 15 - n; return x; };
  return { p: [side(a), side(b)] };
}

test('shots at a lone blot on an open board match the hand-counted table', () => {
  const table = { 1: 11, 2: 12, 3: 14, 4: 15, 5: 15, 6: 17, 7: 6, 8: 6, 9: 5, 10: 3, 11: 2, 12: 3 };
  for (const d in table) {
    // my blot on my 14-point (their 11); their one hitter is d pips behind it on their (11 + d)-point
    const pos = mk({ 14: 1 }, { [11 + +d]: 1, 1: 2 });
    const sh = O.shots(pos, 0);
    assert.equal(sh.by[14], table[d], 'blot ' + d + ' away');
    assert.equal(sh.any, table[d]);
  }
});

test('a made point in the way takes shots away: 6 away with the 3-away point blocked', () => {
  // hitter on their 17, my blot on their 11 (my 14); I hold their 14 (my 11), 3 pips in front of the hitter.
  // By hand: any 6 (11) + 5-1 (2) + 4-2 (2) + 2-2 (1) = 16; 3-3 is blocked
  const pos = mk({ 14: 1, 11: 2 }, { 17: 1, 1: 2 });
  assert.equal(O.shots(pos, 0).by[14], 16);
});

test('two blots: each is counted on its own and "any" is not the sum', () => {
  // hitter on their 17; my blots on their 11 (my 14, 6 away) and their 16 (my 9, 1 away)
  const pos = mk({ 14: 1, 9: 1 }, { 17: 1, 1: 2 });
  const sh = O.shots(pos, 0);
  assert.equal(sh.by[9], 11);
  assert.equal(sh.by[14], 17);
  // any 1 or any 6 (20 outcomes) + 4-2, 2-4, 3-3, 2-2 that reach the 6-away blot (4) = 24
  assert.equal(sh.any, 24);
});

test('a hitter on the bar must come in first: fewer shots', () => {
  // their checker on the bar, my blot on my 5-point (their 20): a 5 comes in on it = 11 outcomes, plus 4-1 and
  // 3-2 coming in and stepping on = 4. 1-1 comes in on their 24 and reaches their 21, not 20.
  const pos = mk({ 5: 1 }, { 25: 1, 1: 2 });
  assert.equal(O.shots(pos, 0).by[5], 15);
});

test('entry from the bar: 36 - closed^2', () => {
  const want = { 0: 36, 1: 35, 2: 32, 3: 27, 4: 20, 5: 11, 6: 0 };
  for (let closed = 0; closed <= 6; closed++) {
    const them = {}; for (let i = 1; i <= closed; i++) them[i] = 2;
    const pos = mk({ 25: 1 }, them);
    assert.equal(O.entry(pos, 0).n, want[closed]);
    // the same number by playing every roll out through the rules
    let n = 0;
    for (const r of R.ROLLS) if (R.legalPlays(pos, 0, r.a, r.b).length) n += r.n;
    assert.equal(n, want[closed]);
  }
  assert.equal(O.entry(mk({ 6: 2 }, { 6: 2 }), 0), null);
});

test('race chance: none while there is contact; even pips favour the roller; mirrored sides add to 1', () => {
  assert.equal(O.race(R.newPos(), 0), null);
  const pos = mk({ 6: 5, 5: 5, 4: 5 }, { 6: 5, 5: 5, 4: 5 });   // 75 pips each
  const p = O.race(pos, 0);
  assert.ok(p > 0.55 && p < 0.7, 'on roll with even pips: ' + p);
  const lead = mk({ 6: 5, 5: 5, 4: 5 }, { 8: 5, 7: 5, 6: 5 });   // 75 against 105
  assert.ok(Math.abs(p - 0.593) < 0.002);                       // by hand: D = 0, S = 150: Phi(4 / sqrt(292)) = Phi(0.234)
  assert.equal(O.race(pos, 1), p);                              // same pips: whoever rolls has the same chance
  assert.ok(O.race(lead, 0) > 0.95);
  assert.ok(Math.abs(O.race(lead, 1) - 0.083) < 0.002);         // 30 pips behind but on roll: Phi(-26 / sqrt(352))
});

test('Kleinman against played-out races (2,000 games each): within 4 points', () => {
  const AI = require('../js/ai.js');
  let seed = 11; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const d6 = () => 1 + Math.floor(rnd() * 6);
  const cases = [
    mk({ 12: 3, 8: 3, 6: 5, 5: 2, 4: 2 }, { 12: 2, 8: 4, 6: 5, 5: 2, 3: 2 }),   // 108 v 102, long race
    mk({ 8: 2, 6: 5, 5: 4, 4: 2, 3: 2 }, { 9: 2, 7: 2, 6: 4, 5: 4, 4: 3 }),     // 80 v 88
  ];
  for (const start of cases) {
    const est = O.race(start, 0);
    assert.ok(est != null, 'fixture must be a pure race');
    let wins = 0; const N = 2000;
    for (let g = 0; g < N; g++) {
      let pos = start, side = 0, res = null;
      while (!(res = R.result(pos))) {
        const play = AI.choose(pos, side, d6(), d6(), 3, rnd);
        if (play) pos = play.pos;
        side = 1 - side;
      }
      if (res.winner === 0) wins++;
    }
    const got = wins / N;
    assert.ok(Math.abs(got - est) < 0.04, 'Kleinman ' + est.toFixed(3) + ' vs played out ' + got.toFixed(3));
    console.log('  race ' + R.pips(start, 0) + ' v ' + R.pips(start, 1) + ': Kleinman ' + (100 * est).toFixed(1) + '%, played out ' + (100 * got).toFixed(1) + '% of ' + N);
  }
});
