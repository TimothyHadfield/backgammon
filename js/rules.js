/* Backgammon rules: the only source of truth for what is legal. Plain UMD, shared by the page and the node tests.
   A position is { p: [a, b] } where a[i] / b[i] = that side's checkers on ITS OWN i-point (1..24),
   [25] = its checkers on the bar, [0] = its checkers borne off. A side's point i is the other side's point 25 - i.
   Both sides move from high points to low points and bear off from points 1..6.
   Dice are never rolled in here: the caller passes them in (page: crypto, arena/tests: a seeded rng).
   Sources for the rules are listed in docs/rules-check.md. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BgRules = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function startPoints() {
    const a = new Array(26).fill(0);
    a[24] = 2; a[13] = 5; a[8] = 3; a[6] = 5;
    return a;
  }
  function newPos() { return { p: [startPoints(), startPoints()] }; }
  function clonePos(pos) { return { p: [pos.p[0].slice(), pos.p[1].slice()] }; }
  function posKey(pos) { return pos.p[0].join(',') + '|' + pos.p[1].join(','); }
  function pips(pos, side) { const a = pos.p[side]; let n = 0; for (let i = 1; i <= 25; i++) n += i * a[i]; return n; }
  function allHome(a) { for (let i = 7; i <= 25; i++) if (a[i]) return false; return true; }
  /** True when the two sides can no longer block or hit each other (a pure race). */
  function isRace(pos) {
    const a = pos.p[0], b = pos.p[1];
    if (a[25] || b[25]) return false;
    let hiA = 0, loB = 25; // side 0's rearmost point, and side 1's rearmost checker seen in side 0's numbering
    for (let i = 24; i >= 1; i--) if (a[i]) { hiA = i; break; }
    for (let i = 24; i >= 1; i--) if (b[i]) { loB = 25 - i; break; }
    return hiA < loB;
  }

  /** Where a checker on `from` lands with die d: 1..24, 0 = borne off, -1 = not allowed.
   *  (One checker, one die: the "use both dice" rule is applied by legalPlays / legalSteps.) */
  function stepTo(me, op, from, d) {
    if (me[from] <= 0) return -1;
    if (me[25] > 0 && from !== 25) return -1;            // checkers on the bar enter first
    const to = from - d;
    if (to > 0) return op[25 - to] >= 2 ? -1 : to;        // a point held by two or more is closed
    if (!allHome(me)) return -1;                          // bearing off needs all 15 in the home board
    if (to === 0) return 0;                               // exact roll
    for (let i = from + 1; i <= 6; i++) if (me[i]) return -1; // a bigger die only bears off the rearmost checker
    return 0;
  }
  function doStep(me, op, from, to) {
    me[from]--; me[to]++;
    if (to > 0 && op[25 - to] === 1) { op[25 - to] = 0; op[25]++; return true; }
    return false;
  }
  function undoStep(me, op, from, to, hit) {
    me[to]--; me[from]++;
    if (hit) { op[25]--; op[25 - to] = 1; }
  }

  /** The most dice that can be played from here with these dice left (any order). */
  function maxDice(me, op, dice) {
    if (!dice.length) return 0;
    if (dice.length >= 2 && dice[0] === dice[1]) return maxDbl(me, op, dice[0], dice.length, 25);
    if (dice.length === 1) return canUse(me, op, dice[0]) ? 1 : 0;
    let best = 0;
    for (let k = 0; k < 2 && best < 2; k++) {
      const d = dice[k], e = dice[1 - k];
      for (let from = 25; from >= 1 && best < 2; from--) {
        const to = stepTo(me, op, from, d);
        if (to < 0) continue;
        if (best < 1) best = 1;
        const hit = doStep(me, op, from, to);
        if (canUse(me, op, e)) best = 2;
        undoStep(me, op, from, to, hit);
      }
    }
    return best;
  }
  function canUse(me, op, d) {
    for (let from = 25; from >= 1; from--) if (stepTo(me, op, from, d) >= 0) return true;
    return false;
  }
  // doubles: the same die n times; checkers taken in non-increasing order of their point (complete, since moving
  // a lower checker first never frees a higher one)
  function maxDbl(me, op, d, n, top) {
    if (n === 0) return 0;
    let best = 0;
    for (let from = top; from >= 1 && best < n; from--) {
      const to = stepTo(me, op, from, d);
      if (to < 0) continue;
      const hit = doStep(me, op, from, to);
      const r = 1 + maxDbl(me, op, d, n - 1, from);
      undoStep(me, op, from, to, hit);
      if (r > best) best = r;
    }
    return best;
  }

  /** Every legal full play for a roll. Each is { steps: [{from, to, die, hit}], pos } with `pos` the position
   *  after it. Plays that reach the same position are listed once. Rules applied: as many dice as possible must
   *  be played; when only one of two different dice can be played, it must be the larger if that is possible.
   *  Returns [] when the roll cannot be played at all (the turn is lost). */
  function legalPlays(pos, side, d1, d2) {
    const me = pos.p[side].slice(), op = pos.p[1 - side].slice();
    const leaves = [];
    const seq = [];
    let maxLen = 0;
    function leaf() {
      if (seq.length < maxLen) return;
      if (seq.length > maxLen) { maxLen = seq.length; leaves.length = 0; }
      leaves.push({ steps: seq.map(s => ({ from: s.from, to: s.to, die: s.die, hit: s.hit })), me: me.slice(), op: op.slice() });
    }
    if (d1 === d2) {
      (function rec(n, top) {
        let any = false;
        if (n > 0) for (let from = top; from >= 1; from--) {
          const to = stepTo(me, op, from, d1);
          if (to < 0) continue;
          any = true;
          const hit = doStep(me, op, from, to);
          seq.push({ from, to, die: d1, hit });
          rec(n - 1, from);
          seq.pop();
          undoStep(me, op, from, to, hit);
        }
        if (!any) leaf();
      })(4, 25);
    } else {
      for (let k = 0; k < 2; k++) {
        const a = k ? d2 : d1, b = k ? d1 : d2;
        let anyA = false;
        for (let from = 25; from >= 1; from--) {
          const to = stepTo(me, op, from, a);
          if (to < 0) continue;
          anyA = true;
          const hit = doStep(me, op, from, to);
          seq.push({ from, to, die: a, hit });
          let anyB = false;
          for (let f2 = 25; f2 >= 1; f2--) {
            const t2 = stepTo(me, op, f2, b);
            if (t2 < 0) continue;
            anyB = true;
            const h2 = doStep(me, op, f2, t2);
            seq.push({ from: f2, to: t2, die: b, hit: h2 });
            leaf();
            seq.pop();
            undoStep(me, op, f2, t2, h2);
          }
          if (!anyB) leaf();
          seq.pop();
          undoStep(me, op, from, to, hit);
        }
        void anyA;
      }
    }
    if (maxLen === 0) return [];
    let keep = leaves;
    if (maxLen === 1 && d1 !== d2) {
      const hi = Math.max(d1, d2);
      if (keep.some(l => l.steps[0].die === hi)) keep = keep.filter(l => l.steps[0].die === hi);
    }
    const seen = new Set(), out = [];
    for (const l of keep) {
      const p = side === 0 ? [l.me, l.op] : [l.op, l.me];
      const key = p[0].join(',') + '|' + p[1].join(',');
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ steps: l.steps, pos: { p } });
    }
    return out;
  }

  /** What the turn must use: { need: how many dice must be played, die: the one die that must be used (or 0) }. */
  function turnNeed(pos, side, d1, d2) {
    const plays = legalPlays(pos, side, d1, d2);
    if (!plays.length) return { need: 0, die: 0 };
    const need = plays[0].steps.length;
    return { need, die: need === 1 && d1 !== d2 ? plays[0].steps[0].die : 0 };
  }

  /** The single checker moves allowed right now, part-way through a turn.
   *  diceLeft = dice not yet played; need = how many of them must still be played (turnNeed(...).need minus
   *  the steps already made); mustDie = turnNeed(...).die. A step is legal only if the rest of the dice that
   *  must be played can still be played after it. */
  function legalSteps(pos, side, diceLeft, need, mustDie) {
    const out = [];
    if (need <= 0 || !diceLeft.length) return out;
    const me = pos.p[side].slice(), op = pos.p[1 - side].slice();
    const tried = new Set();
    for (let k = 0; k < diceLeft.length; k++) {
      const d = diceLeft[k];
      if (tried.has(d)) continue;
      tried.add(d);
      if (mustDie && d !== mustDie) continue;
      const rest = diceLeft.slice(); rest.splice(k, 1);
      for (let from = 25; from >= 1; from--) {
        const to = stepTo(me, op, from, d);
        if (to < 0) continue;
        const hit = doStep(me, op, from, to);
        const ok = 1 + maxDice(me, op, rest) >= need;
        undoStep(me, op, from, to, hit);
        if (ok) out.push({ from, to, die: d, hit: to > 0 && op[25 - to] === 1 });
      }
    }
    return out;
  }

  /** A new position after one checker move (no legality check beyond stepTo). */
  function applyStep(pos, side, from, die) {
    const np = clonePos(pos), me = np.p[side], op = np.p[1 - side];
    const to = stepTo(me, op, from, die);
    if (to < 0) throw new Error('illegal step ' + from + ' with ' + die);
    const hit = doStep(me, op, from, to);
    return { pos: np, to, hit };
  }

  /** null while the game is on, else { winner, points: 1 single / 2 gammon / 3 backgammon, kind }. */
  function result(pos) {
    for (let w = 0; w < 2; w++) {
      if (pos.p[w][0] !== 15) continue;
      const l = pos.p[1 - w];
      if (l[0] > 0) return { winner: w, points: 1, kind: 'single' };
      let deep = l[25] > 0;                                // on the bar, or still in the winner's home board
      for (let i = 19; i <= 24 && !deep; i++) if (l[i]) deep = true;
      return deep ? { winner: w, points: 3, kind: 'backgammon' } : { winner: w, points: 2, kind: 'gammon' };
    }
    return null;
  }

  /** The 21 different rolls with how many of the 36 dice outcomes each one is (doubles 1, others 2). */
  const ROLLS = [];
  for (let a = 1; a <= 6; a++) for (let b = a; b <= 6; b++) ROLLS.push({ a, b, n: a === b ? 1 : 2 });

  /* ------------------------------------------------------------------ a whole game (and a match)
     state = { v, pos, turn, phase: 'open' | 'roll' | 'move' | 'cube' | 'over', dice, cube: { on, value, owner },
               match: { to, score: [a, b], crawford }, crawfordPlayed, moves: [...], result }
     act(state, side, action) returns a new state and throws on anything illegal. Actions:
       { type: 'open', dice: [a, b] }   opening roll, a = side 0's die, b = side 1's (equal = roll again)
       { type: 'roll', dice: [a, b] }
       { type: 'play', steps: [{ from, die }, ...] }   the whole turn ([] when nothing can be played)
       { type: 'double' } then the other side { type: 'take' } or { type: 'drop' }
       { type: 'resign' } */
  function newGame(opts) {
    opts = opts || {};
    const m = opts.match || { to: 0, score: [0, 0], crawford: false };
    return {
      v: 1, pos: opts.pos ? clonePos(opts.pos) : newPos(), turn: opts.turn == null ? -1 : opts.turn,
      phase: opts.turn == null ? 'open' : 'roll', dice: null,
      cube: { on: !!opts.cube && !m.crawford, value: 1, owner: -1 }, cubeOpt: !!opts.cube,
      match: { to: m.to || 0, score: (m.score || [0, 0]).slice(), crawford: !!m.crawford },
      crawfordPlayed: !!opts.crawfordPlayed, moves: [], result: null,
    };
  }
  function canDouble(st, side) {
    return st.cube.on && st.phase === 'roll' && st.turn === side && st.cube.value < 64 &&
      (st.cube.owner === -1 || st.cube.owner === side);
  }
  function finish(st, winner, points, kind) {
    const total = points * st.cube.value;
    st.phase = 'over'; st.dice = null;
    st.result = { winner, points: total, base: points, kind, cube: st.cube.value };
    st.match.score[winner] += total;
    if (st.match.to && st.match.score[winner] >= st.match.to) st.result.match = winner;
  }
  function act(state, side, action) {
    const st = JSON.parse(JSON.stringify(state));
    const bad = m => { throw new Error(m); };
    const okDie = d => Number.isInteger(d) && d >= 1 && d <= 6;
    if (st.phase === 'over') bad('game over');
    switch (action.type) {
      case 'open': {
        if (st.phase !== 'open') bad('not the opening roll');
        const [a, b] = action.dice || [];
        if (!okDie(a) || !okDie(b)) bad('bad dice');
        st.moves.push({ t: 'open', d: [a, b] });
        if (a === b) return st;                              // both roll again
        st.turn = a > b ? 0 : 1; st.dice = [a, b]; st.phase = 'move';
        return st;
      }
      case 'roll': {
        if (st.phase !== 'roll' || side !== st.turn) bad('not your roll');
        const [a, b] = action.dice || [];
        if (!okDie(a) || !okDie(b)) bad('bad dice');
        st.dice = [a, b]; st.phase = 'move';
        return st;
      }
      case 'play': {
        if (st.phase !== 'move' || side !== st.turn) bad('not your move');
        const [d1, d2] = st.dice;
        const plays = legalPlays(st.pos, side, d1, d2);
        let pos = clonePos(st.pos);
        const done = [];
        for (const s of action.steps || []) {
          const r = applyStep(pos, side, s.from, s.die);
          pos = r.pos; done.push([s.from, s.die]);
        }
        const key = posKey(pos);
        if (plays.length ? !plays.some(p => posKey(p.pos) === key) : done.length) bad('not a legal play for ' + d1 + '-' + d2);
        if (plays.length) {                                   // the dice actually used must match the roll
          const used = done.map(x => x[1]).sort().join('');
          const want = plays[0].steps.length;
          if (done.length !== want) bad('must play ' + want + ' dice');
          const pool = d1 === d2 ? [d1, d1, d1, d1] : [d1, d2];
          for (const d of done.map(x => x[1])) { const i = pool.indexOf(d); if (i < 0) bad('die not rolled'); pool.splice(i, 1); }
          void used;
        }
        st.moves.push({ t: 'play', s: side, d: [d1, d2], st: done });
        st.pos = pos; st.dice = null;
        const r = result(pos);
        if (r) finish(st, r.winner, r.points, r.kind);
        else { st.turn = 1 - side; st.phase = 'roll'; }
        return st;
      }
      case 'double': {
        if (!canDouble(st, side)) bad('cannot double');
        st.phase = 'cube'; st.moves.push({ t: 'double', s: side });
        return st;
      }
      case 'take': {
        if (st.phase !== 'cube' || side !== 1 - st.turn) bad('no double to take');
        st.cube.value *= 2; st.cube.owner = side; st.phase = 'roll'; st.moves.push({ t: 'take', s: side });
        return st;
      }
      case 'drop': {
        if (st.phase !== 'cube' || side !== 1 - st.turn) bad('no double to drop');
        st.moves.push({ t: 'drop', s: side });
        finish(st, st.turn, 1, 'dropped');
        return st;
      }
      case 'resign': {
        st.moves.push({ t: 'resign', s: side });
        finish(st, 1 - side, 1, 'resigned');
        return st;
      }
    }
    return bad('unknown action');
  }
  /** The next game of a match (or another money game): score carried over, Crawford rule applied.
   *  Crawford: the first game after a player reaches match point is played without the cube; after that
   *  game the cube is back. */
  function nextGame(st) {
    if (st.phase !== 'over') throw new Error('game not over');
    const m = st.match;
    let crawford = false, played = st.crawfordPlayed || m.crawford;
    if (m.to && !played) {
      const a = m.to - m.score[0], b = m.to - m.score[1];
      if ((a === 1 || b === 1) && a > 0 && b > 0) crawford = true;
    }
    return newGame({ cube: st.cubeOpt, match: { to: m.to, score: m.score, crawford }, crawfordPlayed: played || crawford });
  }

  return { newPos, clonePos, posKey, pips, allHome: (pos, side) => allHome(pos.p[side]), isRace, stepTo, legalPlays, legalSteps,
    turnNeed, applyStep, result, ROLLS, newGame, act, canDouble, nextGame };
});
