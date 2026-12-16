/* Backgammon computer: a hand-built evaluation plus a fixed-depth search over the dice.
   Plain UMD: window.BgAI in the page, module.exports in node. No dice are rolled in here and Math.random is
   never used: the caller passes the roll, and an rng for the weak levels' noise. The computer sees exactly
   what a player sees: the board and its own roll.

   evaluate(pos, side)  -> { equity, win } for `side` when `side` has just moved and the other side is to roll.
                           equity = expected points (cubeless, gammon 2, backgammon 3), win = chance to win.
   rank(pos, side, d1, d2, levelId) -> the legal plays (from BgRules.legalPlays), each with equity / win / ply
                           added, best first by that level's judgement. [] when the roll cannot be played.
   choose(pos, side, d1, d2, levelId, rng) -> one of those plays (or null).

   Plies: 0 = score the position after my play; 1 = average the opponent's 21 rolls, each answered by their best
   0-ply play; 2 = one layer more (my 21 rolls after that). A level is a depth, never a time budget.
   Method and measured strength: docs/ai-strength.md. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./rules.js'));
  else root.BgAI = factory(root.BgRules);
})(typeof self !== 'undefined' ? self : this, function (R) {
  'use strict';
  const stepTo = R.stepTo;
  const NR = 21, RA = new Int8Array(NR), RB = new Int8Array(NR), RN = new Int8Array(NR);
  R.ROLLS.forEach((r, i) => { RA[i] = r.a; RB[i] = r.b; RN[i] = r.n; });

  /* level id -> how it thinks. simple = pips and blots only; rand = share of moves played at random;
     short1 / short2 = how many of the best candidates get the 1-ply / 2-ply look; margin2 = a candidate more
     than this much equity behind the 1-ply best is not searched deeper. */
  const CFG = {
    1: { simple: true, rand: 0.5 },
    2: { simple: true, rand: 0 },
    3: { depth: 0 },
    4: { depth: 1, short1: 10 },
    5: { depth: 2, short1: 10, short2: 3, margin2: 0.12 },
  };
  // The level used when none is named (hints, the coach). 4 = 1-ply: the 2-ply level 5 costs about six times
  // the time and did not measure stronger (500 games, docs/ai-strength.md), so it is kept only as an experiment.
  const TOP = 4;

  let WIN = 0.5;                      // win chance from the last eval0 / search call (second return value)

  /** Standard normal CDF (Abramowitz & Stegun 26.2.17, error under 1e-7). */
  function phi(x) {
    const t = 1 / (1 + 0.2316419 * (x < 0 ? -x : x));
    const d = 0.3989422804014327 * Math.exp(-x * x / 2);
    const p = d * t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    return x >= 0 ? 1 - p : p;
  }

  /* ------------------------------------------------------------------ evaluation
     Everything is from the side that has just moved ("me"); "op" is about to roll. */
  const ROLL = 8.1667;                // average pips in one roll (doubles count four times)
  const T = [0, 0.3, 1.2, 3, 6, 11, 18];       // a checker with b of the 6 points in front of it blocked
  const EC = [0, 0.3, 1, 2.7, 6.5, 15, 30];    // cost of coming in against n closed home points (8.17 * q/(1-q), q = (n/6)^2)
  const AV = new Float64Array(26);             // an anchor on my point i (their 25 - i)
  AV[18] = 3; AV[19] = 2; AV[20] = 4.5; AV[21] = 4; AV[22] = 2.5; AV[23] = 1.5; AV[24] = 0.8;
  /* The weights of the contact evaluation (pips are the unit). Kept in one object so the arena can play one
     setting against another (tests/arena.mjs, BG_TUNE_B); the values here are the ones the levels were measured with.
     sdc: contact games swing more than races, so the spread is wider than Kleinman's. oppBlot: their blots count
     less, they move before I can shoot. tempo: what being hit costs beyond the pips. */
  const K = { sdc: 1.4, oppBlot: 0.25, shot: 1, trap: 1, shape: 1, tempo: 2, pip: 1 };

  function winPoints(loser) {
    if (loser[0] > 0) return 1;
    if (loser[25] > 0) return 3;
    for (let i = 19; i <= 24; i++) if (loser[i]) return 3;
    return 2;
  }

  function eval0(me, op) {
    if (me[0] === 15) { WIN = 1; return winPoints(op); }
    if (op[0] === 15) { WIN = 0; return -winPoints(me); }
    let pm = 0, po = 0, hiM = 0, hiO = 0;
    for (let i = 1; i <= 25; i++) {
      const a = me[i], b = op[i];
      if (a) { pm += i * a; hiM = i; }
      if (b) { po += i * b; hiO = i; }
    }
    return hiM + hiO < 25 ? raceEval(me, op, pm, po) : contactEval(me, op, pm, po);
  }

  /* Race: pip counts with the Keith-count wastage (extra checkers on the 1, 2 and 3 points, gaps on 4-6),
     never fewer than the rolls the checker count itself needs, into Kleinman's formula. */
  function effPips(a, pips) {
    let w = pips;
    if (a[1] > 1) w += 2 * (a[1] - 1);
    if (a[2] > 1) w += a[2] - 1;
    if (a[3] > 3) w += a[3] - 3;
    if (!a[4]) w++;
    if (!a[5]) w++;
    if (!a[6]) w++;
    const floor = 3.5 * (15 - a[0]);
    return w < floor ? floor : w;
  }
  // rolls until the first checker is off (saving the gammon)
  function saveRolls(a) {
    let out = 0;
    for (let i = 7; i <= 24; i++) if (a[i]) out += (i - 6) * a[i];
    return out === 0 ? 1 : out / ROLL + 1.3;
  }
  function raceEval(me, op, pm, po) {
    const em = effPips(me, pm), eo = effPips(op, po);
    // the roller is op: D = the roller's lead = my pips - theirs
    let win = 1 - phi((em - eo + 4) / Math.sqrt(2 * Math.max(em + eo - 4, 2)));
    let gm = 0, go = 0;
    if (op[0] === 0) {                // I may win a gammon: they must get a checker off before I finish
      const n = em / ROLL, s = saveRolls(op);
      if (s > 1) gm = phi((s - n - 0.5) / (0.53 * Math.sqrt(s + n)));
      if (gm > win) gm = win;
    }
    if (me[0] === 0) {
      const n = eo / ROLL, s = saveRolls(me);
      go = phi((s - n + 0.5) / (0.53 * Math.sqrt(s + n)));
      if (go > 1 - win) go = 1 - win;
    }
    WIN = win;
    return 2 * win - 1 + gm - go;
  }

  /* Can B (on roll, dice a and b) hit the blot standing on B's point t? A is the blot's owner.
     Counts every way a real roll can hit: direct, combined through an open point, doubles up to four steps,
     and coming in from the bar first. (It does not apply the rare "must play both dice" case that can take a
     hit away.) */
  function canHit(B, A, t, a, b) {
    const k = B[25];
    if (a !== b) {
      if (k === 0) {
        let f = t + a;
        if (f <= 24 && B[f] > 0) return true;
        f = t + b;
        if (f <= 24 && B[f] > 0) return true;
        f = t + a + b;
        return f <= 24 && B[f] > 0 && (A[25 - t - a] < 2 || A[25 - t - b] < 2);
      }
      const oa = A[a] < 2, ob = A[b] < 2;        // B comes in with die a on B's point 25 - a = A's point a
      if (k >= 2) return (oa && t === 25 - a) || (ob && t === 25 - b);
      if (oa) {
        if (t === 25 - a) return true;
        const f = t + b;
        if ((f <= 24 && B[f] > 0) || f === 25 - a) return true;
      }
      if (ob) {
        if (t === 25 - b) return true;
        const f = t + a;
        if ((f <= 24 && B[f] > 0) || f === 25 - b) return true;
      }
      return false;
    }
    const e = 25 - a;
    if (k > 0) {
      if (A[a] >= 2) return false;
      if (t === e) return true;
      if (k >= 4) return false;
    }
    const m = 4 - k;
    for (let j = 1; j <= m; j++) {
      const f = t + j * a;
      if (f > 24) break;
      if (B[f] > 0 || (k > 0 && f === e)) return true;
      if (A[25 - f] >= 2) break;                  // closed: nothing further back can come through
    }
    return false;
  }
  const TT = new Int8Array(16), TD = new Float64Array(16);
  /** Expected damage (in pips) to A from B's coming roll: for each of the 36 rolls, the costliest of A's blots
   *  that roll can hit. A hit costs the pips sent back, a tempo, and the trouble of coming in against B's board. */
  function shotLoss(A, B) {
    let hiB = 25;
    while (hiB > 0 && !B[hiB]) hiB--;
    let n = 0, ec = -1;
    for (let i = 1; i <= 24; i++) {               // ascending i = most pips lost first
      if (A[i] !== 1) continue;
      const t = 25 - i;
      if (t >= hiB) continue;                     // no checker of B behind it
      if (ec < 0) { let nb = 0; for (let q = 1; q <= 6; q++) if (B[q] >= 2) nb++; ec = EC[nb] + K.tempo; }
      TT[n] = t; TD[n] = t + ec; n++;
    }
    if (!n) return 0;
    let sum = 0;
    for (let r = 0; r < NR; r++) {
      const a = RA[r], b = RB[r];
      for (let j = 0; j < n; j++) if (canHit(B, A, TT[j], a, b)) { sum += RN[r] * TD[j]; break; }
    }
    return sum / 36;
  }
  /** How much A's made points hem in B's checkers: for each B checker not yet home, the number of A's made
   *  points among the six points in front of it (a checker on the bar faces A's home board). */
  function trapVal(A, B) {
    let v = 0;
    for (let j = 25; j >= 8; j--) {
      const c = B[j];
      if (!c) continue;
      const x = 25 - j;
      let b = 0;
      for (let q = x + 1; q <= x + 6; q++) if (A[q] >= 2) b++;
      if (b) v += T[b] * (c > 2 ? 2 + (c - 2) * 0.5 : c);
    }
    return v;
  }
  /** Anchors in their board, minus checkers piled too high or buried on the low points. */
  function shape(a) {
    let best = 0, sum = 0, pen = 0;
    for (let i = 18; i <= 24; i++) if (a[i] >= 2) { const v = AV[i]; sum += v; if (v > best) best = v; }
    for (let i = 3; i <= 24; i++) if (a[i] > 4) pen += (a[i] - 4) * 0.8;
    pen += (a[1] + a[2]) * 0.6 + a[3] * 0.2;
    return best + 0.3 * (sum - best) - pen;
  }
  function contactEval(me, op, pm, po) {
    const d = K.pip * (po - pm) - K.shot * shotLoss(me, op) + K.oppBlot * shotLoss(op, me) +
      K.trap * (trapVal(me, op) - trapVal(op, me)) + K.shape * (shape(me) - shape(op));
    const sd = Math.sqrt(2 * Math.max(pm + po - 4, 30)) * K.sdc;
    const win = phi((d - 4) / sd);                // -4: they are on roll
    let gm = 0, go = 0;
    if (op[0] === 0) {
      let back = 2 * op[25];
      for (let i = 19; i <= 24; i++) back += op[i];
      gm = 0.08 + 0.03 * back + 0.5 * (win - 0.5);
      gm = gm < 0 ? 0 : gm > 0.7 ? 0.7 : gm;
    }
    if (me[0] === 0) {
      let back = 2 * me[25];
      for (let i = 19; i <= 24; i++) back += me[i];
      go = 0.08 + 0.03 * back + 0.5 * (0.5 - win);
      go = go < 0 ? 0 : go > 0.7 ? 0.7 : go;
    }
    WIN = win;
    return 2 * win - 1 + win * gm - (1 - win) * go;
  }
  /** What the two weakest levels look at: the pip lead and how many checkers stand alone. */
  function simpleScore(me, op) {
    if (me[0] === 15) return 1000;
    let s = 0;
    for (let i = 1; i <= 25; i++) s += i * (op[i] - me[i]);
    for (let i = 1; i <= 24; i++) if (me[i] === 1) s -= 4;
    return s;
  }

  /* ------------------------------------------------------------------ search
     bestAfter: the mover's best 0-ply result for one roll, walking the plays in place (no allocation).
     It makes its own plays; tests/ai.test.js checks they are exactly BgRules.legalPlays' positions. */
  let G_best = 0, G_win = 0, G_max = 0, CAP = false, COLLECT = null;
  const BM = new Array(26).fill(0), BO = new Array(26).fill(0), LR = new Uint8Array(26);
  function leafEval(me, op) {
    if (COLLECT) COLLECT.push(me.join(',') + '|' + op.join(','));
    const v = eval0(me, op);
    if (v > G_best) {
      G_best = v; G_win = WIN;
      if (CAP) for (let i = 0; i < 26; i++) { BM[i] = me[i]; BO[i] = op[i]; }
    }
  }
  function dblRec(me, op, d, n, top, len) {
    let any = false;
    if (n > 0) for (let from = top; from >= 1; from--) {
      const to = stepTo(me, op, from, d);
      if (to < 0) continue;
      any = true;
      me[from]--; me[to]++;
      let hit = false;
      if (to > 0 && op[25 - to] === 1) { op[25 - to] = 0; op[25]++; hit = true; }
      dblRec(me, op, d, n - 1, from, len + 1);
      me[to]--; me[from]++;
      if (hit) { op[25]--; op[25 - to] = 1; }
    }
    if (any || len < G_max) return;
    if (len > G_max) { G_max = len; G_best = -Infinity; if (COLLECT) COLLECT.length = 0; }
    leafEval(me, op);
  }
  /** Returns the mover's best equity after playing d1-d2 (WIN = its win chance). No legal play = the position
   *  as it stands. With cap, the chosen position is left in BM (mover) / BO (other). */
  function bestAfter(me, op, d1, d2, cap) {
    G_best = -Infinity; G_max = 0; CAP = cap;
    if (d1 === d2) {
      dblRec(me, op, d1, 4, 25, 0);
    } else {
      const hiD = d1 > d2 ? d1 : d2, loD = d1 > d2 ? d2 : d1;
      LR.fill(0);
      let canHi = false, canLo = false, found2 = false;
      for (let k = 0; k < 2; k++) {
        const a = k ? loD : hiD, b = k ? hiD : loD;
        for (let from = 25; from >= 1; from--) {
          const to = stepTo(me, op, from, a);
          if (to < 0) continue;
          if (k === 0) { LR[from] = 1; canHi = true; } else canLo = true;
          me[from]--; me[to]++;
          let hit = false;
          if (to > 0 && op[25 - to] === 1) { op[25 - to] = 0; op[25]++; hit = true; }
          for (let f2 = 25; f2 >= 1; f2--) {
            const t2 = stepTo(me, op, f2, b);
            if (t2 < 0) continue;
            found2 = true;
            // the same two checker moves were already made in the other order (big die first): the big die
            // was playable from f2 before anything moved, and the small die's move does not depend on it
            if (k === 1 && LR[f2]) continue;
            me[f2]--; me[t2]++;
            let h2 = false;
            if (t2 > 0 && op[25 - t2] === 1) { op[25 - t2] = 0; op[25]++; h2 = true; }
            leafEval(me, op);
            me[t2]--; me[f2]++;
            if (h2) { op[25]--; op[25 - t2] = 1; }
          }
          me[to]--; me[from]++;
          if (hit) { op[25]--; op[25 - to] = 1; }
        }
      }
      if (!found2) {
        const d = canHi ? hiD : canLo ? loD : 0;   // one die only: the larger when it can be played
        if (!d) leafEval(me, op);
        else for (let from = 25; from >= 1; from--) {
          const to = stepTo(me, op, from, d);
          if (to < 0) continue;
          me[from]--; me[to]++;
          let hit = false;
          if (to > 0 && op[25 - to] === 1) { op[25 - to] = 0; op[25]++; hit = true; }
          leafEval(me, op);
          me[to]--; me[from]++;
          if (hit) { op[25]--; op[25 - to] = 1; }
        }
      }
    }
    WIN = G_win;
    return G_best;
  }
  /** 1-ply equity for `me`, who has just moved: the opponent's 21 rolls, each answered by their best 0-ply play. */
  function ply1(me, op) {
    if (me[0] === 15) return eval0(me, op);
    let e = 0, w = 0;
    for (let r = 0; r < NR; r++) {
      const v = bestAfter(op, me, RA[r], RB[r], false);
      e -= RN[r] * v; w += RN[r] * (1 - WIN);
    }
    WIN = w / 36;
    return e / 36;
  }
  const X2 = new Array(26).fill(0), Y2 = new Array(26).fill(0);
  /** 2-ply: their best 0-ply answer to each roll, then that position judged at 1-ply from their side. */
  function ply2(me, op) {
    if (me[0] === 15) return eval0(me, op);
    let e = 0, w = 0;
    for (let r = 0; r < NR; r++) {
      bestAfter(op, me, RA[r], RB[r], true);
      for (let i = 0; i < 26; i++) { X2[i] = BM[i]; Y2[i] = BO[i]; }
      const v = ply1(X2, Y2);
      e -= RN[r] * v; w += RN[r] * (1 - WIN);
    }
    WIN = w / 36;
    return e / 36;
  }

  /* ------------------------------------------------------------------ the page's API */
  function evaluate(pos, side) {
    const equity = eval0(pos.p[side], pos.p[1 - side]);
    return { equity, win: WIN };
  }
  const byEq = (a, b) => b.equity - a.equity;
  // the plays a deeper look skipped keep their shallower number, moved by the average difference the deeper
  // look made and never above the worst play that did get the deeper look (so one list reads in one scale)
  function settle(plays, n, shallow) {
    let off = 0, floor = Infinity;
    for (let i = 0; i < n; i++) { off += shallow[i] - plays[i].equity; if (plays[i].equity < floor) floor = plays[i].equity; }
    off /= n;
    for (let i = n; i < plays.length; i++) plays[i].equity = Math.min(plays[i].equity - off, floor);
  }
  function rank(pos, side, d1, d2, levelId) {
    const plays = R.legalPlays(pos, side, d1, d2);
    if (!plays.length) return plays;
    const cfg = CFG[levelId] || CFG[TOP];
    for (const p of plays) {
      const me = p.pos.p[side], op = p.pos.p[1 - side];
      p.equity = eval0(me, op); p.win = WIN; p.ply = 0;
      if (cfg.simple) p.score = simpleScore(me, op);
    }
    if (cfg.simple) return plays.sort((a, b) => (b.score - a.score) || byEq(a, b));
    plays.sort(byEq);
    if (!cfg.depth || plays.length < 2) return plays;
    const n1 = Math.min(plays.length, cfg.short1);
    const s0 = [];
    for (let i = 0; i < n1; i++) {
      const p = plays[i];
      s0.push(p.equity);
      p.equity = ply1(p.pos.p[side], p.pos.p[1 - side]); p.win = WIN; p.ply = 1;
    }
    settle(plays, n1, s0);
    const head = plays.slice(0, n1).sort(byEq);
    for (let i = 0; i < n1; i++) plays[i] = head[i];
    if (cfg.depth < 2) return plays;
    let n2 = 1;
    while (n2 < n1 && n2 < cfg.short2 && plays[0].equity - plays[n2].equity <= cfg.margin2) n2++;
    if (n2 < 2) return plays;
    const s1 = [];
    for (let i = 0; i < n2; i++) {
      const p = plays[i];
      s1.push(p.equity);
      p.equity = ply2(p.pos.p[side], p.pos.p[1 - side]); p.win = WIN; p.ply = 2;
    }
    settle(plays, n2, s1);
    const top = plays.slice(0, n2).sort(byEq);
    for (let i = 0; i < n2; i++) plays[i] = top[i];
    return plays;
  }
  function choose(pos, side, d1, d2, levelId, rng) {
    const cfg = CFG[levelId] || CFG[TOP];
    if (cfg.simple) {
      const plays = R.legalPlays(pos, side, d1, d2);
      if (!plays.length) return null;
      if (cfg.rand && rng && rng() < cfg.rand) return plays[Math.floor(rng() * plays.length) % plays.length];
      let best = null, bs = -Infinity;
      for (const p of plays) { const s = simpleScore(p.pos.p[side], p.pos.p[1 - side]); if (s > bs) { bs = s; best = p; } }
      return best;
    }
    const ranked = rank(pos, side, d1, d2, levelId);
    return ranked.length ? ranked[0] : null;
  }

  /** For the tests: the positions bestAfter itself reaches for a roll, as BgRules.posKey strings. */
  function _afterKeys(pos, side, d1, d2) {
    const me = pos.p[side].slice(), op = pos.p[1 - side].slice();
    COLLECT = [];
    bestAfter(me, op, d1, d2, false);
    const out = COLLECT.map(k => { const [m, o] = k.split('|'); return side === 0 ? m + '|' + o : o + '|' + m; });
    COLLECT = null;
    return out;
  }
  /** For the odds panel and the tests: how many of the 36 rolls let `hitter` hit at least one of the other side's blots. */
  function shots(pos, hitter) {
    const B = pos.p[hitter], A = pos.p[1 - hitter];
    let n = 0;
    for (let r = 0; r < NR; r++) {
      for (let i = 1; i <= 24; i++) if (A[i] === 1 && canHit(B, A, 25 - i, RA[r], RB[r])) { n += RN[r]; break; }
    }
    return n;
  }

  return { evaluate, rank, choose, CFG, TOP, K, phi, shots, _afterKeys };
});
