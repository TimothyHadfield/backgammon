/* The computer's judgement on real positions, and that it only ever plays legal moves.
   node --test tests/ai.test.js        (BG_AI=<path> runs the same tests against another copy of ai.js:
   that is how each test was seen failing against a deliberately broken copy, see docs/ai-strength.md) */
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const R = require('../js/rules.js');
const AI = require(process.env.BG_AI ? path.resolve(process.env.BG_AI) : '../js/ai.js');

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** A position from point lists: { 6: 5, 8: 3, bar: 1, off: 2 } per side, each in that side's own numbering. */
function P(a, b) {
  const mk = o => {
    const x = new Array(26).fill(0);
    for (const k of Object.keys(o)) x[k === 'bar' ? 25 : k === 'off' ? 0 : +k] = o[k];
    assert.strictEqual(x.reduce((s, n) => s + n, 0), 15, 'a side must have 15 checkers');
    return x;
  };
  return { p: [mk(a), mk(b)] };
}
const mirror = pos => ({ p: [pos.p[1].slice(), pos.p[0].slice()] });
/** Positions met in real play: games played by picking random legal plays, sampled with the roll that came next. */
function samplePositions(count, seed) {
  const rng = mulberry32(seed), out = [];
  const die = () => 1 + Math.floor(rng() * 6);
  while (out.length < count) {
    let pos = R.newPos(), turn = rng() < 0.5 ? 0 : 1;
    for (let ply = 0; ply < 400 && !R.result(pos); ply++) {
      const a = die(), b = die();
      if (rng() < 0.25 && out.length < count) out.push({ pos, turn, a, b });
      const plays = R.legalPlays(pos, turn, a, b);
      if (plays.length) pos = plays[Math.floor(rng() * plays.length)].pos;
      turn = 1 - turn;
    }
  }
  return out;
}
const LEVELS = Object.keys(AI.CFG).map(Number);
const STRONG = LEVELS.filter(l => !AI.CFG[l].simple);

test('the search walks exactly the legal plays (its own fast generator against BgRules.legalPlays)', () => {
  let rolls = 0;
  for (const { pos, turn } of samplePositions(250, 11)) {
    for (const r of R.ROLLS) {
      const want = new Set(R.legalPlays(pos, turn, r.a, r.b).map(p => R.posKey(p.pos)));
      if (!want.size) want.add(R.posKey(pos));               // no play: the position stays as it is
      const got = new Set(AI._afterKeys(pos, turn, r.a, r.b));
      assert.deepStrictEqual([...got].sort(), [...want].sort(), `roll ${r.a}-${r.b}, side ${turn}, ${R.posKey(pos)}`);
      rolls++;
    }
  }
  assert.strictEqual(rolls, 250 * 21);
});

test('a finished game is scored exactly: single 1, gammon 2, backgammon 3', () => {
  const single = P({ off: 15 }, { off: 3, 6: 6, 5: 6 });
  const gammon = P({ off: 15 }, { 6: 5, 8: 5, 13: 5 });
  const backg = P({ off: 15 }, { 6: 5, 8: 5, 13: 4, bar: 1 });
  const backg2 = P({ off: 15 }, { 6: 5, 8: 5, 13: 4, 20: 1 });   // still in the winner's home board
  for (const [pos, pts] of [[single, 1], [gammon, 2], [backg, 3], [backg2, 3]]) {
    assert.deepStrictEqual(AI.evaluate(pos, 0), { equity: pts, win: 1 });
    assert.deepStrictEqual(AI.evaluate(pos, 1), { equity: -pts, win: 0 });
    assert.strictEqual(R.result(pos).points, pts);
  }
});

test('pure race: a clear pip lead is a clear favourite, the mirror agrees, the roller gains from being on roll', () => {
  // side 0 has just moved and leads 70 pips to 96; side 1 is on roll
  const pos = P({ 6: 5, 5: 4, 4: 3, 3: 2, 2: 1 }, { 6: 5, 5: 3, 4: 2, 8: 3, 10: 1, 9: 1 });
  assert.ok(R.isRace(pos));
  assert.strictEqual(R.pips(pos, 0), 70);
  assert.strictEqual(R.pips(pos, 1), 96);
  const lead = AI.evaluate(pos, 0), trail = AI.evaluate(pos, 1);
  assert.ok(lead.win > 0.8 && lead.win < 1, 'leader after moving: ' + lead.win);
  assert.ok(trail.win < 0.35 && trail.win > 0, 'trailer after moving: ' + trail.win);
  // Kleinman by hand for the plain pip counts: roller's lead D = 70 - 96 = -26, S = 166: Phi((D+4)/sqrt(2(S-4))) = Phi(-1.222) = 0.111
  assert.ok(Math.abs((1 - lead.win) - 0.111) < 0.06, 'close to Kleinman on raw pips: ' + (1 - lead.win));
  const m = AI.evaluate(mirror(pos), 1);
  assert.ok(Math.abs(m.win - lead.win) < 1e-12 && Math.abs(m.equity - lead.equity) < 1e-12, 'mirror image scores the same');
  // the same checkers for both sides: whoever is on roll is ahead, by the same amount either way round
  const even = P({ 6: 5, 5: 4, 4: 3, 3: 2, 2: 1 }, { 6: 5, 5: 4, 4: 3, 3: 2, 2: 1 });
  const e0 = AI.evaluate(even, 0), e1 = AI.evaluate(even, 1);
  assert.ok(e0.win < 0.5 && e0.win > 0.3, 'side not on roll is the underdog: ' + e0.win);
  assert.ok(Math.abs(e0.win - e1.win) < 1e-12);
  assert.ok(Math.abs(AI.phi(0) - 0.5) < 1e-7 && Math.abs(AI.phi(1.96) - 0.975) < 1e-4);
});

test('bearing off: with 6-5 the full-evaluation levels take two checkers off instead of shuffling one down', () => {
  const pos = P({ off: 7, 6: 2, 5: 2, 4: 2, 2: 2 }, { off: 5, 6: 4, 5: 3, 3: 3 });
  const plays = R.legalPlays(pos, 0, 6, 5);
  assert.ok(plays.some(p => p.pos.p[0][0] === 8), 'shuffling 6/1 is legal here');
  for (const lv of STRONG) {
    const play = AI.choose(pos, 0, 6, 5, lv, mulberry32(1));
    assert.strictEqual(play.pos.p[0][0], 9, 'level ' + lv + ' bears off two');
  }
});

test('on the bar with 5-2: comes in on the 5 hitting the blot, at every full-evaluation level', () => {
  // side 1 has blots on its 5 and 4 points (side 0's 20 and 21); side 0 has one checker on the bar
  const pos = P({ bar: 1, 24: 1, 13: 5, 8: 3, 6: 5 }, { 24: 2, 13: 4, 8: 3, 6: 4, 5: 1, 4: 1 });
  for (const lv of STRONG) {
    const play = AI.choose(pos, 0, 5, 2, lv, mulberry32(1));
    assert.ok(play.steps.some(s => s.hit), 'level ' + lv + ' hits');
    assert.strictEqual(play.pos.p[1][25], 1, 'their checker is on the bar');
  }
});

test('a blot six pips in front of a lone checker is hit by 17 of 36 rolls, one pip away by 11, twelve away by 3', () => {
  const shot = gap => {
    // side 0's spare checker on its 20 point, side 1's blot `gap` pips in front of it; everything else out of the way
    const a = { 20: 1, 1: 7, 2: 7 };
    const bPoint = 25 - (20 - gap);
    const b = { off: 14 }; b[bPoint] = 1;
    return AI.shots(P(a, b), 0);
  };
  assert.strictEqual(shot(6), 17);
  assert.strictEqual(shot(1), 11);
  assert.strictEqual(shot(12), 3);
  assert.strictEqual(AI.shots(R.newPos(), 0), 0, 'no blots at the start');
});

test('shot counting agrees with playing out every roll through the rules', () => {
  let same = 0, n = 0;
  for (const { pos, turn } of samplePositions(300, 23)) {
    let exact = 0;
    for (const r of R.ROLLS) if (R.legalPlays(pos, turn, r.a, r.b).some(p => p.steps.some(s => s.hit))) exact += r.n;
    n++;
    if (AI.shots(pos, turn) === exact) same++;
    else assert.ok(AI.shots(pos, turn) >= exact, 'the quick count may only over-count (forced-dice cases)');
  }
  assert.ok(same / n >= 0.97, `agreed on ${same} of ${n}`);
});

test('rank lists exactly the legal plays, best first; choose always plays one of them', () => {
  const rng = mulberry32(99);
  const sample = samplePositions(200, 5);
  for (let i = 0; i < sample.length; i++) {
    const { pos, turn, a, b } = sample[i];
    const before = R.posKey(pos);
    const legal = new Set(R.legalPlays(pos, turn, a, b).map(p => R.posKey(p.pos)));
    for (const lv of LEVELS) {
      if (lv >= 4 && i % 8) continue;                         // the searching levels are slow: every 8th position
      const play = AI.choose(pos, turn, a, b, lv, rng);
      if (!legal.size) assert.strictEqual(play, null);
      else assert.ok(play && legal.has(R.posKey(play.pos)), 'level ' + lv + ' played a legal move');
      const ranked = AI.rank(pos, turn, a, b, lv);
      assert.deepStrictEqual(ranked.map(p => R.posKey(p.pos)).sort(), [...legal].sort());
      for (const p of ranked) assert.ok(Number.isFinite(p.equity) && p.win >= 0 && p.win <= 1 && p.equity >= -3 && p.equity <= 3);
      if (!AI.CFG[lv].simple) for (let k = 1; k < ranked.length; k++) assert.ok(ranked[k - 1].equity >= ranked[k].equity - 1e-12, 'best first');
    }
    assert.strictEqual(R.posKey(pos), before, 'the position passed in is not changed');
  }
});
