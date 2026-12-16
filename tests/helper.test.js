/* node --test tests/helper.test.js   (BG_HELPER=<path> runs it against another copy, to see each test fail) */
const test = require('node:test');
const assert = require('node:assert');
const H = require(process.env.BG_HELPER || '../js/helper.js');
const R = require('../js/rules.js');
const O = require('../js/odds.js');

function build(list) {            // [[side, key, count], ...]
  let pos = H.emptyPos();
  for (const [s, k, n] of list) for (let i = 0; i < n; i++) { const r = H.add(pos, s, k); assert.ok(r.ok, 'add ' + s + ' ' + k); pos = r.pos; }
  return pos;
}
// the opening position as drawn: light 24, 13, 8, 6; dark on light's 1, 12, 17, 19
const START = [[0, 24, 2], [0, 13, 5], [0, 8, 3], [0, 6, 5], [1, 1, 2], [1, 12, 5], [1, 17, 3], [1, 19, 5]];

test('tapping in the opening position gives exactly the rules\' opening position', () => {
  assert.strictEqual(R.posKey(build(START)), R.posKey(R.newPos()));
  const info = O.pipInfo(build(START));
  assert.deepStrictEqual(info.pips, [167, 167]);
});
test('checkers not on the board count as borne off, and a 16th is refused', () => {
  let pos = build([[0, 6, 3], [1, 19, 2]]);
  assert.strictEqual(pos.p[0][0], 12); assert.strictEqual(pos.p[1][0], 13);
  assert.strictEqual(pos.p[1][6], 2, 'dark on drawn point 19 is its own 6-point');
  pos = build(START);
  const r = H.add(pos, 0, 5);
  assert.strictEqual(r.ok, false); assert.strictEqual(r.why, 'all15');
});
test('a point holds one colour only; the bar holds both', () => {
  let pos = build([[0, 6, 1]]);
  const r = H.add(pos, 1, 6);
  assert.strictEqual(r.ok, false); assert.strictEqual(r.why, 'taken');
  pos = H.add(H.add(pos, 0, 'bar').pos, 1, 'bar').pos;
  assert.strictEqual(pos.p[0][25], 1); assert.strictEqual(pos.p[1][25], 1);
  assert.strictEqual(pos.p[0][0], 13);
});
test('remove takes one checker off and gives it back to "off"', () => {
  let pos = build(START);
  pos = H.remove(pos, 24).pos;
  assert.strictEqual(pos.p[0][24], 1); assert.strictEqual(pos.p[0][0], 1);
  pos = H.remove(pos, 1).pos;
  assert.strictEqual(pos.p[1][24], 1); assert.strictEqual(pos.p[1][0], 1);
  assert.strictEqual(H.remove(pos, 2).ok, false);
});
test('a set-up blot gets the known shot counts: 6 away = 17 of 36, 1 away = 11 of 36', () => {
  // light blot on 10, one dark checker 6 pips behind it (drawn 4) and nothing in between: 11 direct + 6 combination = 17
  let pos = build([[0, 10, 1], [1, 4, 2], [0, 1, 2]]);
  assert.strictEqual(O.shots(pos, 0).by[10], 17);
  pos = build([[0, 10, 1], [1, 9, 2], [0, 1, 2]]);
  assert.strictEqual(O.shots(pos, 0).by[10], 11);
});
test('score sheet: points are result times cube, running score kept', () => {
  const s = H.sheet(7, [{ w: 0, k: 1, cube: 2 }, { w: 1, k: 2, cube: 1 }, { w: 0, k: 3, cube: 1 }]);
  assert.deepStrictEqual(s.score, [5, 2]);
  assert.deepStrictEqual(s.rows.map(r => r.pts), [2, 2, 3]);
  assert.strictEqual(s.winner, -1); assert.strictEqual(s.crawford, false);
});
test('Crawford: the game after a player gets to one away, once only; its cube does not count', () => {
  let s = H.sheet(5, [{ w: 0, k: 2, cube: 2 }]);                     // 4-0: next game is the Crawford game
  assert.strictEqual(s.crawford, true);
  s = H.sheet(5, [{ w: 0, k: 2, cube: 2 }, { w: 1, k: 1, cube: 4 }]);  // Crawford game played: cube ignored, 4-1
  assert.deepStrictEqual(s.score, [4, 1]);
  assert.strictEqual(s.rows[1].crawford, true); assert.strictEqual(s.rows[1].cube, 1);
  assert.strictEqual(s.crawford, false, 'after the Crawford game the cube is back');
  s = H.sheet(5, [{ w: 0, k: 2, cube: 2 }, { w: 1, k: 1, cube: 1 }, { w: 1, k: 1, cube: 2 }]);
  assert.deepStrictEqual(s.score, [4, 3]);
  assert.strictEqual(s.crawford, false, 'light is still one away, but the Crawford game has been played');
  s = H.sheet(5, [{ w: 0, k: 2, cube: 2 }, { w: 1, k: 1, cube: 1 }, { w: 1, k: 1, cube: 2 }, { w: 1, k: 1, cube: 2 }]);
  assert.deepStrictEqual(s.score, [4, 5]);                             // the cube counts again in the later games
  assert.strictEqual(s.winner, 1);
});
test('the match ends when someone reaches the target, and money play (0) never ends', () => {
  let s = H.sheet(3, [{ w: 1, k: 2, cube: 2 }, { w: 0, k: 1, cube: 1 }]);
  assert.strictEqual(s.winner, 1); assert.strictEqual(s.rows.length, 1); assert.strictEqual(s.crawford, false);
  s = H.sheet(0, [{ w: 1, k: 3, cube: 8 }, { w: 0, k: 1, cube: 1 }]);
  assert.strictEqual(s.winner, -1); assert.deepStrictEqual(s.score, [1, 24]); assert.strictEqual(s.crawford, false);
});
