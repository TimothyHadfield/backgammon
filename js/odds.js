/* The numbers shown while you play. Everything here is counted from the rules (js/rules.js), not from a
   rule-of-thumb table:
   - shots: for each blot, how many of the opponent's 36 dice outcomes have at least one legal play that hits it
     (all 21 different rolls are played out through BgRules.legalPlays; a non-double counts twice).
   - entry: how many of the 36 outcomes bring at least one checker in from the bar.
   - race: only when the sides can no longer touch. Kleinman's formula (Danny Kleinman, "Vision Laughs at
     Counting", Vol. 1, 1980: bkgm.com/articles/Kleinman/NormalRaceTakes/ ; bkgm.com glossary "Kleinman Doubling
     Formula"): with D = the other side's pips minus the roller's (the roller's lead) and S = both pip counts
     added, P(roller wins) = Phi((D + 4) / sqrt(2 (S - 4))). Kleinman gives a table; the Phi form is written out
     in Ross, Benjamin and Munson, "Estimating Winning Probabilities in Backgammon Races". An estimate, not
     exact: tests/odds.test.js measures it against played-out races. Sources read 2026-12-15: docs/ai-strength.md. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./rules.js'));
  else root.BgOdds = factory(root.BgRules);
})(typeof self !== 'undefined' ? self : this, function (R) {
  'use strict';
  function phi(x) {
    const t = 1 / (1 + 0.2316419 * Math.abs(x));
    const d = 0.3989422804014327 * Math.exp(-x * x / 2);
    const p = d * t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    return x >= 0 ? 1 - p : p;
  }
  /** { blots: [points], by: { point: n of 36 }, any: n of 36 } for the blots of `victim` (points in the victim's
   *  own numbering) if the other side rolls next. */
  function shots(pos, victim) {
    const me = pos.p[victim], blots = [], by = {};
    for (let i = 1; i <= 24; i++) if (me[i] === 1) { blots.push(i); by[i] = 0; }
    let any = 0;
    if (!blots.length) return { blots, by, any };
    for (const r of R.ROLLS) {
      const plays = R.legalPlays(pos, 1 - victim, r.a, r.b);
      let some = false;
      for (const i of blots) {
        if (plays.some(pl => pl.pos.p[victim][i] === 0)) { by[i] += r.n; some = true; }
      }
      if (some) any += r.n;
    }
    return { blots, by, any };
  }
  /** null when `side` has nothing on the bar, else { n: outcomes of 36 that bring a checker in, open: open points }. */
  function entry(pos, side) {
    if (!pos.p[side][25]) return null;
    const op = pos.p[1 - side];
    let open = 0;
    for (let d = 1; d <= 6; d++) if (op[d] < 2) open++;   // die d comes in on the other side's d-point
    return { n: 36 - (6 - open) * (6 - open), open };
  }
  /** null unless it is a pure race, else the chance (0..1) that `onRoll` wins, by Kleinman's formula. */
  function race(pos, onRoll) {
    if (!R.isRace(pos)) return null;
    const a = R.pips(pos, onRoll), b = R.pips(pos, 1 - onRoll);
    if (a <= 0) return 1;
    if (b <= 0) return 0;
    const S = Math.max(a + b - 4, 1);
    return phi((b - a + 4) / Math.sqrt(2 * S));
  }
  function pipInfo(pos) { const a = R.pips(pos, 0), b = R.pips(pos, 1); return { pips: [a, b], lead: b - a }; }
  return { shots, entry, race, pipInfo, phi };
});
