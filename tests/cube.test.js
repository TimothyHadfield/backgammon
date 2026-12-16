/* The computers' cube judgement (js/cube.js) on real positions.
     node --test tests/cube.test.js
   BG_CUBE=<path> runs the same tests against another copy of cube.js: that is how each test was seen failing
   (copies broken in one place: always doubles, never doubles, always takes, never takes, no dead-cube check,
   no "too good" check, no match rules, one take line, one doubling threshold, outlook sign flipped, rules ignored). Positions are written as { point: checkers } in each side's OWN
   numbering; side 0 is on roll in all of them. */
const test = require('node:test');
const assert = require('node:assert');
const R = require('../js/rules.js');
const C = require(process.env.BG_CUBE || '../js/cube.js');

function mk(a, b) {
  const f = m => { const x = new Array(26).fill(0); let n = 0; for (const k in m) { x[k] = m[k]; n += m[k]; } x[0] = 15 - n; return x; };
  return { p: [f(a), f(b)] };
}
// a game with the cube on, side 0 about to roll
function game(pos, opts) {
  const st = R.newGame(Object.assign({ cube: true, turn: 0, pos }, opts || {}));
  if (opts && opts.cubeAt) st.cube = Object.assign({ on: true }, opts.cubeAt);
  return st;
}
const doubled = st => R.act(st, 0, { type: 'double' });

const OPENING = R.newPos();
// pure races, pips counted by hand and checked below
const FAR = mk({ 6: 3, 5: 3, 4: 3, 3: 3, 2: 2, 1: 1 }, { 8: 3, 7: 3, 6: 4, 5: 3, 4: 2 });           // 59 against 92
const LEVEL = mk({ 12: 2, 8: 3, 6: 5, 5: 3, 4: 2 }, { 12: 2, 8: 3, 6: 5, 5: 3, 4: 2 });              // 101 against 101
const EDGE = mk({ 12: 2, 8: 3, 6: 5, 5: 3, 4: 2 }, { 12: 2, 9: 2, 8: 2, 6: 5, 5: 3, 4: 1 });         // 101 against 107
// side 0 has three checkers left and side 1 has not borne one off and cannot before side 0 is done: a sure gammon
const GAMMON = mk({ 1: 2, 2: 1 }, { 18: 5, 17: 5, 16: 5 });
// contact: side 1 holds side 0's 5-point (its own 20-point) and trails 105 to 127
const HOLDING = mk({ 13: 3, 8: 3, 6: 4, 4: 3, 3: 2 }, { 20: 2, 13: 2, 8: 2, 6: 4, 5: 3, 4: 1, 2: 1 });

test('the positions are what the comments say', () => {
  assert.deepStrictEqual([R.pips(FAR, 0), R.pips(FAR, 1), R.isRace(FAR)], [59, 92, true]);
  assert.deepStrictEqual([R.pips(LEVEL, 0), R.pips(LEVEL, 1), R.isRace(LEVEL)], [101, 101, true]);
  assert.deepStrictEqual([R.pips(EDGE, 0), R.pips(EDGE, 1), R.isRace(EDGE)], [101, 107, true]);
  assert.deepStrictEqual([R.pips(HOLDING, 0), R.pips(HOLDING, 1), R.isRace(HOLDING)], [105, 127, false]);
  for (const p of [OPENING, FAR, LEVEL, EDGE, GAMMON, HOLDING]) for (const s of [0, 1]) {
    assert.strictEqual(p.p[s].reduce((a, b) => a + b, 0), 15);
    for (let i = 1; i <= 24; i++) assert.ok(!(p.p[s][i] && p.p[1 - s][25 - i]), 'no point holds both colours');
  }
});

test('outlook speaks for the side on roll', () => {
  const a = C.outlook(FAR, 0), b = C.outlook(FAR, 1);
  assert.ok(a.win > 0.95 && a.equity > 0.9, 'far ahead and on roll: ' + JSON.stringify(a));
  assert.ok(b.win < 0.1 && b.equity < -0.8, 'far behind and on roll: ' + JSON.stringify(b));
  const o = C.outlook(OPENING, 0);
  assert.ok(o.win > 0.5 && o.win < 0.6, 'the opening position is a small edge for the roller: ' + o.win);
  const g = C.outlook(GAMMON, 0);
  assert.ok(g.win === 1 && Math.abs(g.equity - 2) < 1e-9, 'a sure gammon is worth exactly 2');
});

test('opening position: no double, and a take if doubled anyway', () => {
  const st = game(OPENING);
  assert.strictEqual(C.shouldDouble(st, 0), false);
  assert.strictEqual(C.shouldTake(doubled(st), 1), true);
});

test('a race far ahead (59 pips against 92): double, and the other side drops', () => {
  const st = game(FAR);
  assert.strictEqual(C.shouldDouble(st, 0), true);
  assert.strictEqual(C.shouldTake(doubled(st), 1), false);
});

test('a level race (101 against 101): no double, and a take if doubled anyway', () => {
  const st = game(LEVEL);
  assert.strictEqual(C.shouldDouble(st, 0), false);
  assert.strictEqual(C.shouldTake(doubled(st), 1), true);
});

test('a 6-pip lead in a 100-pip race: a first double and a take, but not a redouble', () => {
  const w = C.outlook(EDGE, 0).win;
  assert.ok(w >= C.T.first && w < C.T.re, 'the position sits between the two thresholds: ' + w);
  assert.strictEqual(C.shouldDouble(game(EDGE), 0), true);
  assert.strictEqual(C.shouldTake(doubled(game(EDGE)), 1), true);
  assert.strictEqual(C.shouldDouble(game(EDGE, { cubeAt: { value: 2, owner: 0 } }), 0), false);
});

test('a holding game 22 pips behind (105 against 127, anchor on the 20-point): doubled, and taken', () => {
  // with contact the take line is lower than in a race (measured in tests/cube-arena.mjs, see js/cube.js)
  const e = -C.outlook(HOLDING, 0).equity;
  assert.ok(e < C.T.take && e >= C.T.takeContact, 'between the race line and the contact line: ' + e);
  assert.strictEqual(C.shouldDouble(game(HOLDING), 0), true);
  assert.strictEqual(C.shouldTake(doubled(game(HOLDING)), 1), true);
});

test('a sure gammon is too good to double; doubled anyway, it is a drop', () => {
  const st = game(GAMMON);
  assert.strictEqual(C.shouldDouble(st, 0), false);
  assert.strictEqual(C.shouldTake(doubled(st), 1), false);
});

test('match: no double when the cube already covers the points still needed', () => {
  // to 5, 3-0 up, holding the cube on 2: winning this game already wins the match
  const st = game(FAR, { match: { to: 5, score: [3, 0], crawford: false }, cubeAt: { value: 2, owner: 0 } });
  assert.strictEqual(R.canDouble(st, 0), true);
  assert.strictEqual(C.shouldDouble(st, 0), false);
  // the same position one point further from the match: the redouble is right again
  const st2 = game(FAR, { match: { to: 5, score: [2, 0], crawford: false }, cubeAt: { value: 2, owner: 0 } });
  assert.strictEqual(C.shouldDouble(st2, 0), true);
});

test('match: after the Crawford game the trailer doubles at once, and the leader takes', () => {
  const st = game(OPENING, { match: { to: 3, score: [0, 2], crawford: false }, crawfordPlayed: true });
  assert.strictEqual(R.canDouble(st, 0), true);
  assert.strictEqual(C.shouldDouble(st, 0), true);
  assert.strictEqual(C.shouldTake(doubled(st), 1), true);
});

test('match: the Crawford game has no cube', () => {
  const st = game(FAR, { match: { to: 3, score: [0, 2], crawford: true } });
  assert.strictEqual(R.canDouble(st, 0), false);
  assert.strictEqual(C.shouldDouble(st, 0), false);
});

test('the cube on the other side of the board cannot be turned', () => {
  const st = game(FAR, { cubeAt: { value: 2, owner: 1 } });
  assert.strictEqual(C.shouldDouble(st, 0), false);
  assert.strictEqual(C.shouldDouble(game(FAR, { cubeAt: { value: 64, owner: 0 } }), 0), false);   // 64 is the top
});

test('match: a double that would win the match if dropped is always taken', () => {
  // to 3, the doubler is 2-0 up after the Crawford game: dropping gives the last point away
  const st = doubled(game(FAR, { match: { to: 3, score: [2, 0], crawford: false }, crawfordPlayed: true }));
  assert.strictEqual(C.shouldTake(st, 1), true);
});
