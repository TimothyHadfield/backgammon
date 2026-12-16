/* Rules tests on real positions, each worked out by hand from the standard rules (docs/rules-check.md).
   Run: node --test tests/     BG_RULES=<path> points the tests at another copy (tools/mutants.js uses it). */
const test = require('node:test');
const assert = require('node:assert');
const R = require(process.env.BG_RULES || '../js/rules.js');

// a position from two { point: count } maps in each side's own numbering; the rest of the 15 are borne off
function mk(a, b) {
  const side = m => { const x = new Array(26).fill(0); let n = 0; for (const k in m) { x[k] = m[k]; n += m[k]; } x[0] = 15 - n; return x; };
  return { p: [side(a), side(b)] };
}
const START = R.newPos();
const moves = plays => plays.map(p => p.steps.map(s => s.from + '/' + s.to).join(' ')).sort();

test('start position: 15 checkers each, 167 pips each', () => {
  for (const s of [0, 1]) {
    assert.equal(START.p[s].reduce((a, b) => a + b, 0), 15);
    assert.equal(R.pips(START, s), 167);
  }
  assert.deepEqual([START.p[0][24], START.p[0][13], START.p[0][8], START.p[0][6]], [2, 5, 3, 5]);
});

test('opening 6-5: the back checker can run 24/18/13; 24/18 is open, 24/19 is blocked by the 6-point', () => {
  const plays = R.legalPlays(START, 0, 6, 5);
  assert.ok(moves(plays).includes('24/18 18/13'));
  assert.ok(plays.every(p => !p.steps.some(s => s.from === 24 && s.to === 19)));
  assert.ok(plays.every(p => p.steps.length === 2));
});

test('opening 5-5: four checkers move, none from the 24-point (their 6-point is made)', () => {
  const plays = R.legalPlays(START, 0, 5, 5);
  assert.ok(plays.length > 0);
  for (const p of plays) { assert.equal(p.steps.length, 4); assert.ok(p.steps.every(s => s.from !== 24)); }
  // only 13/8, 8/3 and 6/1 exist; e.g. two from the mid-point and two on to the 3-point
  assert.ok(moves(plays).includes('13/8 13/8 8/3 8/3'));
});

test('opening 6-6: 13/7 and 24/18 are open, 18/12 and 7/1 are blocked', () => {
  const plays = R.legalPlays(START, 0, 6, 6);
  assert.ok(moves(plays).includes('24/18 24/18 13/7 13/7'));
  assert.ok(plays.every(p => !p.steps.some(s => s.to === 12 || s.to === 1)));
});

test('a hit sends the blot to the bar', () => {
  // my checker on my 8, their blot on my 5 (their 20-point)
  const pos = mk({ 8: 1, 6: 2 }, { 20: 1, 6: 2 });
  const play = R.legalPlays(pos, 0, 3, 1).find(p => p.steps[0].from === 8 && p.steps[0].to === 5);
  assert.ok(play && play.steps[0].hit);
  assert.equal(play.pos.p[1][25], 1);
  assert.equal(play.pos.p[1][20], 0);
});

test('from the bar: nothing else moves first, and a closed board means no play', () => {
  // I am on the bar; they hold their 6, 5 and 4 points
  const pos = mk({ 25: 1, 13: 2, 6: 2 }, { 6: 2, 5: 2, 4: 2, 13: 2 });
  assert.deepEqual(R.legalPlays(pos, 0, 6, 4), []);                       // both numbers blocked: the turn is lost
  const p63 = R.legalPlays(pos, 0, 6, 3);
  assert.ok(p63.length > 0);
  for (const p of p63) {                                                   // the 3 comes in (bar/22), then the 6 is played
    assert.ok(p.steps.some(s => s.from === 25 && s.to === 22 && s.die === 3));
    assert.equal(p.steps.length, 2);
  }
  assert.equal(R.stepTo(pos.p[0], pos.p[1], 13, 3), -1);                   // a checker on the bar: nothing else may move
});

test('both dice must be played when there is a way: 5-2 where only 2-then-5 works', () => {
  // one checker on my 12; they hold my 7-point (their 18), so 12/7 is blocked but 12/10/5 is open
  const pos = mk({ 12: 1 }, { 18: 2 });
  const plays = R.legalPlays(pos, 0, 5, 2);
  assert.deepEqual(moves(plays), ['12/10 10/5']);
  const need = R.turnNeed(pos, 0, 5, 2);
  assert.equal(need.need, 2);
  assert.deepEqual(R.legalSteps(pos, 0, [5, 2], 2, 0).map(s => s.from + '/' + s.to), ['12/10']);
});

test('when either die can be played but not both, the larger one must be played', () => {
  // one checker on my 10; they hold my 3-point (their 22): 10/6 and 10/7 are both open, then 6/3 and 7/3 are blocked
  const pos = mk({ 10: 1 }, { 22: 2 });
  assert.deepEqual(moves(R.legalPlays(pos, 0, 4, 3)), ['10/6']);
  const need = R.turnNeed(pos, 0, 4, 3);
  assert.deepEqual([need.need, need.die], [1, 4]);
  assert.deepEqual(R.legalSteps(pos, 0, [4, 3], 1, 4).map(s => s.from + '/' + s.to), ['10/6']);
});

test('when only the smaller die can be played, it is played', () => {
  // one checker on my 10; they hold my 6-point and my 3-point: 10/6 blocked, 10/7 open, then 7/3 blocked
  const pos = mk({ 10: 1 }, { 19: 2, 22: 2 });
  assert.deepEqual(moves(R.legalPlays(pos, 0, 4, 3)), ['10/7']);
});

test('bearing off: not before all 15 are home', () => {
  const pos = mk({ 7: 1, 6: 2 }, { 6: 2 });
  assert.equal(R.stepTo(pos.p[0], pos.p[1], 6, 6), -1);
  const home = mk({ 6: 3 }, { 6: 2 });
  assert.equal(R.stepTo(home.p[0], home.p[1], 6, 6), 0);
});

test('bearing off: a bigger die takes off only the rearmost checker', () => {
  // two on my 5, one on my 3. Roll 6-4: the 6 takes one off the 5-point; the 4 cannot take off the 3 while a
  // checker is still on the 5, so it plays 5/1. One position results.
  const pos = mk({ 5: 2, 3: 1 }, { 6: 2 });
  const plays = R.legalPlays(pos, 0, 6, 4);
  assert.equal(plays.length, 1);
  assert.deepEqual(plays[0].pos.p[0].slice(0, 7), [13, 1, 0, 1, 0, 0, 0]);
  assert.equal(R.stepTo(pos.p[0], pos.p[1], 3, 4), -1);
});

test('bearing off 3-1 from the 4 and the 2: two different results', () => {
  const pos = mk({ 4: 1, 2: 1 }, { 6: 2 });
  const plays = R.legalPlays(pos, 0, 3, 1);
  const ends = plays.map(p => p.pos.p[0].slice(0, 5).join('')).sort();
  assert.deepEqual(ends, ['13' + '2000', '14' + '0100'].sort());   // both on the 1-point, or one off and one left on the 2
});

test('doubles are played four times, or as many as can be', () => {
  const pos = mk({ 4: 1, 2: 1 }, { 6: 2 });
  const plays = R.legalPlays(pos, 0, 6, 6);                          // two checkers: both come off, two sixes unused
  assert.equal(plays.length, 1);
  assert.equal(plays[0].steps.length, 2);
  assert.equal(plays[0].pos.p[0][0], 15);
});

test('single game, gammon and backgammon', () => {
  const done = b => { const pos = mk({}, b); return R.result(pos); };
  assert.equal(R.result(mk({ 1: 1 }, { 6: 2 })), null);
  assert.deepEqual(done({ 6: 2 }), { winner: 0, points: 1, kind: 'single' });                 // they have borne off 13
  assert.deepEqual(done({ 6: 5, 5: 5, 4: 5 }), { winner: 0, points: 2, kind: 'gammon' });      // none off, all home
  assert.deepEqual(done({ 6: 5, 5: 5, 4: 4, 20: 1 }), { winner: 0, points: 3, kind: 'backgammon' }); // one in my home board
  assert.deepEqual(done({ 6: 5, 5: 5, 4: 4, 25: 1 }), { winner: 0, points: 3, kind: 'backgammon' }); // one on the bar
  assert.deepEqual(done({ 6: 5, 5: 5, 4: 4, 18: 1 }), { winner: 0, points: 2, kind: 'gammon' });     // outside my home: gammon only
});

test('a whole game through act(): opening roll decides who starts, an illegal play is refused', () => {
  let st = R.newGame({});
  st = R.act(st, 0, { type: 'open', dice: [3, 3] });
  assert.equal(st.phase, 'open');                                    // equal dice: roll again
  st = R.act(st, 0, { type: 'open', dice: [2, 5] });
  assert.equal(st.turn, 1); assert.deepEqual(st.dice, [2, 5]); assert.equal(st.phase, 'move');
  assert.throws(() => R.act(st, 1, { type: 'play', steps: [{ from: 13, die: 5 }] }));            // one die only
  assert.throws(() => R.act(st, 1, { type: 'play', steps: [{ from: 24, die: 5 }, { from: 13, die: 2 }] })); // 24/19 is blocked
  assert.throws(() => R.act(st, 0, { type: 'play', steps: [] }));                                 // not your move
  st = R.act(st, 1, { type: 'play', steps: [{ from: 13, die: 5 }, { from: 13, die: 2 }] });
  assert.equal(st.turn, 0); assert.equal(st.phase, 'roll');
  assert.equal(R.pips(st.pos, 1), 160);
});

test('the step-by-step moves the page offers reach exactly the legal plays (2,000 random positions)', () => {
  let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const d6 = () => 1 + Math.floor(rnd() * 6);
  let pos = R.newPos(), side = 0, checked = 0, games = 0;
  while (checked < 2000) {
    const d1 = d6(), d2 = d6();
    const plays = R.legalPlays(pos, side, d1, d2);
    const want = new Set(plays.map(p => R.posKey(p.pos)));
    const need = R.turnNeed(pos, side, d1, d2), got = new Set();
    (function walk(p, left, n) {
      if (n === need.need) { got.add(R.posKey(p)); return; }
      const steps = R.legalSteps(p, side, left, need.need - n, need.die);
      assert.ok(steps.length > 0, 'stuck part-way through a turn');
      for (const s of steps) { const l2 = left.slice(); l2.splice(l2.indexOf(s.die), 1); walk(R.applyStep(p, side, s.from, s.die).pos, l2, n + 1); }
    })(pos, d1 === d2 ? [d1, d1, d1, d1] : [d1, d2], 0);
    if (plays.length) assert.deepEqual([...got].sort(), [...want].sort()); else assert.equal(need.need, 0);
    checked++;
    if (plays.length) pos = plays[Math.floor(rnd() * plays.length)].pos;
    for (const s of [0, 1]) assert.equal(pos.p[s].reduce((a, b) => a + b, 0), 15);
    if (R.result(pos)) { pos = R.newPos(); games++; }
    side = 1 - side;
  }
  assert.ok(games >= 1);
});

test('match play: Crawford game has no cube, the game after it does', () => {
  let st = R.newGame({ cube: true, turn: 0, match: { to: 3, score: [0, 0], crawford: false } });
  assert.ok(R.canDouble(st, 0));
  st = R.act(st, 0, { type: 'double' });
  st = R.act(st, 1, { type: 'take' });
  assert.equal(st.cube.value, 2); assert.equal(st.cube.owner, 1);
  assert.ok(!R.canDouble(st, 0));                                    // the cube is on the other side now
  st = R.act(st, 1, { type: 'resign' });                             // side 0 wins 1 x 2 = 2 points: match point
  assert.deepEqual(st.match.score, [2, 0]);
  const g2 = R.nextGame(st);
  assert.ok(g2.match.crawford); assert.ok(!g2.cube.on);
  let g2o = R.act(Object.assign({}, g2, { phase: 'roll', turn: 1 }), 0, { type: 'resign' });  // side 1 wins a point
  const g3 = R.nextGame(g2o);
  assert.ok(!g3.match.crawford); assert.ok(g3.cube.on);
});
