/* Real-table helper: the pure parts (no page, no dice), shared by the page and the node tests.
   - a position you set up by tapping: add / remove a checker, with the rest of each side's 15 counted as borne off;
   - a match score sheet: points per game (1 single, 2 gammon, 3 backgammon, times the cube), the running score,
     and the Crawford rule (the first game after a player gets to one point from the match is played without the
     cube; later games have it again). Same rule as BgRules.nextGame. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BgHelper = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function emptyPos() { const a = new Array(26).fill(0), b = new Array(26).fill(0); a[0] = 15; b[0] = 15; return { p: [a, b] }; }
  const onBoard = a => { let n = 0; for (let i = 1; i <= 25; i++) n += a[i]; return n; };
  function norm(pos) { for (let s = 0; s < 2; s++) pos.p[s][0] = 15 - onBoard(pos.p[s]); return pos; }
  const copy = pos => ({ p: [pos.p[0].slice(), pos.p[1].slice()] });
  /** key = a point as drawn (side 0's numbering, 1..24) or 'bar'. Returns { pos, ok, why }. */
  function add(pos, side, key) {
    const np = copy(pos), me = np.p[side], op = np.p[1 - side];
    if (onBoard(me) >= 15) return { pos, ok: false, why: 'all15' };
    if (key === 'bar') { me[25]++; return { pos: norm(np), ok: true }; }
    const dp = +key;
    if (!(dp >= 1 && dp <= 24)) return { pos, ok: false, why: 'where' };
    const mine = side === 0 ? dp : 25 - dp;
    if (op[25 - mine] > 0) return { pos, ok: false, why: 'taken' };
    me[mine]++;
    return { pos: norm(np), ok: true };
  }
  /** Takes one checker off the point as drawn (or off the bar: `side` first, then the other side). */
  function remove(pos, key, side) {
    const np = copy(pos);
    if (key === 'bar') {
      const s = np.p[side || 0][25] > 0 ? (side || 0) : 1 - (side || 0);
      if (np.p[s][25] <= 0) return { pos, ok: false };
      np.p[s][25]--; return { pos: norm(np), ok: true };
    }
    const dp = +key;
    if (!(dp >= 1 && dp <= 24)) return { pos, ok: false };
    if (np.p[0][dp] > 0) np.p[0][dp]--; else if (np.p[1][25 - dp] > 0) np.p[1][25 - dp]--; else return { pos, ok: false };
    return { pos: norm(np), ok: true };
  }
  /** games = [{ w: 0 | 1, k: 1 | 2 | 3, cube }] in the order played; to = match length (0 = no limit).
   *  Returns { score, rows: [{ w, k, cube, pts, crawford, after }], crawford: the game about to be played is the
   *  Crawford game, winner: -1 or the side that has won the match }. A cube value given for a Crawford game is ignored. */
  function sheet(to, games) {
    const score = [0, 0], rows = [];
    let craw = false, done = false, winner = -1;
    for (const g of games || []) {
      if (winner >= 0) break;
      const cube = craw ? 1 : Math.max(1, g.cube || 1), pts = g.k * cube;
      score[g.w] += pts;
      rows.push({ w: g.w, k: g.k, cube, pts, crawford: craw, after: score.slice() });
      if (to && score[g.w] >= to) { winner = g.w; craw = false; break; }
      if (craw) craw = false;
      else if (to && !done) {
        const a = to - score[0], b = to - score[1];
        if ((a === 1 || b === 1) && a > 0 && b > 0) { craw = true; done = true; }
      }
    }
    return { score, rows, crawford: craw, winner };
  }
  return { emptyPos, norm, add, remove, sheet, onBoard };
});
