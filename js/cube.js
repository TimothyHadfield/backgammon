/* The computers' doubling-cube judgement: when to double, and whether to take or drop. Plain UMD, shared by the
   page and the node tests. Nothing here rolls dice or changes a position.

   How it decides (money-game cube theory with fixed thresholds; no match-equity table, no rollouts):
   - outlook(pos, roller): the roller's cubeless chance to win and expected points before rolling = the average
     over the 21 different rolls of the roller's best play as Medium's evaluation scores it (js/ai.js, level 3).
   - Double when that win chance is at least T.first (cube in the middle) or T.re (a redouble hands the cube
     over, so it needs more), unless the position is "too good": the other side would drop and the roller's
     expected points are above T.tooGood, so playing on for the gammon is worth more than cashing 1 point.
   - Take when the taker's expected points are no worse than T.take in a pure race. With no gammons that is a
     win chance of 22.5%: the classic 25% take point, a little lower because the taker then owns the cube.
     While the sides can still hit each other the line is T.takeContact, much lower: MEASURED, not theory. Our
     evaluation overrates the leader in contact positions, and with the race line used everywhere the computer
     dropped 83% of the doubles it faced and lost 0.08 points a game to a copy of itself that took everything
     (4,000 games); with the two lines below it beat that copy by 0.13 (4,000 games, 95% interval 0.09 to
     0.16). Gammons count through the expected points.
   - In a match: never double when the points still needed are no more than the cube already shows (it cannot
     help); when the other side is one point from winning the match and the cube is allowed (so after the
     Crawford game), double at the first chance; always take when dropping would lose the match anyway.
   The win chances come from our own hand-built evaluation, so the cube is only as good as that judgement.
   Measured against never doubling in tests/cube-arena.mjs. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./rules.js'), require(process.env.BG_AI || './ai.js'));
  else root.BgCube = factory(root.BgRules, root.BgAI);
})(typeof self !== 'undefined' ? self : this, function (R, AI) {
  'use strict';
  /* first / re: the roller's win chance needed for a first double / a redouble. take / takeContact: the taker's
     lowest expected points (cubeless, in units of the cube before the double) in a pure race / with contact.
     tooGood: above this the roller plays on.
     gate: the quick look (no look-ahead) may be this far under the threshold before the full look is skipped. */
  const T = { first: 0.68, re: 0.72, take: -0.55, takeContact: -0.95, tooGood: 1.0, gate: 0.12 };

  /** The roller's { win, equity } with no look-ahead (one evaluation). */
  function quick(pos, roller) {
    const e = AI.evaluate(pos, 1 - roller);       // evaluate() speaks for the side that has just moved
    return { win: 1 - e.win, equity: -e.equity };
  }
  const memo = { key: '', val: null };
  /** The roller's cubeless { win, equity } before rolling: its best play for each of the 21 rolls, averaged. */
  function outlook(pos, roller) {
    const key = roller + ':' + R.posKey(pos);
    if (memo.key === key) return memo.val;
    let win = 0, equity = 0;
    for (const r of R.ROLLS) {
      const ranked = AI.rank(pos, roller, r.a, r.b, 3);
      const v = ranked.length ? ranked[0] : AI.evaluate(pos, roller);   // no legal play: the position stays
      win += r.n * v.win; equity += r.n * v.equity;
    }
    memo.key = key; memo.val = { win: win / 36, equity: equity / 36 };
    return memo.val;
  }
  const wouldTake = (pos, doubler) => -outlook(pos, doubler).equity >= (R.isRace(pos) ? T.take : T.takeContact);

  /** Should `side` (on roll, before rolling) double? Always false when the rules do not allow it. */
  function shouldDouble(st, side) {
    if (!R.canDouble(st, side)) return false;
    const m = st.match, v = st.cube.value;
    if (m && m.to) {
      if (m.to - m.score[side] <= v) return false;           // the cube already covers the points I need
      if (m.to - m.score[1 - side] === 1) return true;        // they are one point from the match: nothing to lose
    }
    const need = st.cube.owner === side ? T.re : T.first;
    if (quick(st.pos, side).win < need - T.gate) return false;
    const o = outlook(st.pos, side);
    if (o.win < need) return false;
    if (o.equity > T.tooGood && !wouldTake(st.pos, side)) return false;   // too good: play on for the gammon
    return true;
  }
  /** `side` has been doubled (st.phase === 'cube'): take (true) or drop (false)? */
  function shouldTake(st, side) {
    const doubler = 1 - side, m = st.match;
    if (m && m.to && m.to - m.score[doubler] <= st.cube.value) return true;   // dropping loses the match anyway
    return wouldTake(st.pos, doubler);
  }

  return { outlook, quick, shouldDouble, shouldTake, T };
});
