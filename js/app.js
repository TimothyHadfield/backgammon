/* Backgammon Lab: the page. One state object -> render*() writing template strings; data-* + event delegation.
   The rules live in rules.js, the odds in odds.js, the computers in ai.js, their cube judgement in cube.js, the
   real-table helper's sums in helper.js; nothing here decides what is legal.
   Shared kits (unchanged copies): profile.js (game log, challenge games, My stats), pwa.js (install, offline, update), fx.js (sound). */
(function () {
  'use strict';
  const R = window.BgRules, O = window.BgOdds, AI = window.BgAI, L = window.BgLevels, C = window.BgCube, HP = window.BgHelper, EX = window.BgExpert;
  const P = window.Profile || null, FX = window.FX || null;
  const VERSION = 14;
  const KEY = 'backgammon:v1';
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } },
    set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* storage blocked: the page still runs */ } },
  };

  const S = { tab: 'play', set: { odds: true, anim: true }, setup: { mode: 'computer', level: 3, to: 0, cube: false }, g: null, T: null, sel: null, fly: [], last: null,
    tb: { view: 'pos', pos: R.newPos(), roll: 0, tool: 0, sk: { names: ['Player 1', 'Player 2'], to: 5, cube: 1, games: [] } },
    study: null, stSel: null, stView: 'pos' };
  let gen = 0;                                      // every game has a number; old timers check it and stop
  const timers = new Set();
  function after(ms, fn) { const my = gen; const t = setTimeout(() => { timers.delete(t); if (my === gen) fn(); }, ms); timers.add(t); }
  function stopTimers() { gen++; timers.forEach(clearTimeout); timers.clear(); }
  const sp = ms => S.set.anim ? ms : Math.round(ms * 0.3);      // animations off: the computer does not wait for them
  const snd = n => { try { if (FX) FX.play(n); } catch (e) { /* sound never breaks the game */ } };

  function load() {
    const d = store.get();
    if (!d || d.v !== 1) return;
    if (d.set) Object.assign(S.set, d.set);
    if (d.setup) Object.assign(S.setup, d.setup);
    if (d.tb && d.tb.pos && d.tb.sk) Object.assign(S.tb, d.tb);
    if (d.study && Array.isArray(d.study.moves)) S.study = d.study;
    if (d.g && d.g.st && d.g.st.v === 1) {
      const g = d.g;
      if (!g.id) { g.id = 'g' + Date.now().toString(36); g.recorded = g.st.phase === 'over'; }   // a game saved by version 2
      g.rev = g.rev || []; g.games = g.games || 0; g.lossSum = g.lossSum || 0; g.lossN = g.lossN || 0;
      if (!g.st.match) g.st.match = { to: 0, score: [0, 0], crawford: false };
      S.g = g;
    }
  }
  function save() { store.set({ v: 1, set: S.set, setup: S.setup, g: S.g, tb: S.tb, study: S.study }); }

  // fair dice: the browser's cryptographic random numbers, rejection-sampled so every face is 1 in 6
  function die() {
    const b = new Uint8Array(1);
    for (;;) {
      if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(b); else b[0] = Math.floor(Math.random() * 256);
      if (b[0] < 252) return 1 + (b[0] % 6);
    }
  }
  const human = side => S.g && (S.g.mode === 'two' || side === 0);
  const names = () => S.g && S.g.mode === 'two' ? ['Light', 'Dark'] : ['You', 'Computer'];
  const ptName = i => i === 25 ? 'bar' : i === 0 ? 'off' : String(i);
  const pointWord = i => i === 7 ? 'bar point' : i + '-point';
  const notation = steps => steps.length ? steps.map(s => ptName(s.from) + '/' + ptName(s.to) + (s.hit ? '*' : '')).join(' ') : 'no move';
  const pct = x => Math.round(x * 100) + '%';
  const pts = n => n + (n === 1 ? ' point' : ' points');

  /* ------------------------------------------------------------------ game log + challenge games (profile kit) */
  const LK = { 1: 'beginner', 2: 'easy', 3: 'medium', 4: 'hard', 6: 'expert' };
  const isChal = () => !!(P && S.g && P.isChallenge('g'));
  const helpOn = () => S.set.odds && !isChal();           // a challenge game is played without the odds and the hints
  const variantOf = g => (g.st.match.to ? 'match-' + g.st.match.to : 'single') + (g.st.cubeOpt ? '-cube' : '');
  function logBegin(fresh) {
    if (!P) return;
    try {
      const g = S.g;
      if (!g) { P.settle(false); return; }
      if (g.recorded) return;
      const comp = g.mode === 'computer';
      P.begin({ key: g.id, mode: comp ? 'computer' : 'two', level: comp ? LK[g.level] : null, players: 2, seat: comp ? (g.first === 0 ? 1 : 2) : null,
        opp: comp ? [LK[g.level]] : [], variant: variantOf(g), challenge: fresh && comp ? undefined : false });
    } catch (e) { /* stats never break the game */ }
  }
  function record() {
    const g = S.g;
    if (g.recorded) return;
    g.recorded = true;
    if (!P) return;
    try {
      const st = g.st, comp = g.mode === 'computer', sc = st.match.score, won = (st.match.to ? st.result.match : st.result.winner) === 0;
      P.recordResult({ mode: comp ? 'computer' : 'two', level: comp ? LK[g.level] : undefined, won: comp ? won : null, score: sc[0],
        extra: { gammon: comp && st.result.winner === 0 && st.result.base >= 2, hard: comp && won && g.level === 4, match: comp && won && st.match.to >= 3 },
        log: { slot: 'g', players: 2, rounds: g.games, variant: variantOf(g), score: sc[0], others: [sc[1]], opp: comp ? [LK[g.level]] : [], seat: comp ? (g.first === 0 ? 1 : 2) : undefined,
          x: comp && g.lossN ? { miss: +(g.lossSum / g.lossN).toFixed(3) } : undefined } });
    } catch (e) { /* stats never break the game */ }
  }

  /* ------------------------------------------------------------------ game flow */
  function openRoll(st) {
    let a, b;
    do { a = die(); b = die(); st = R.act(st, 0, { type: 'open', dice: [a, b] }); } while (st.phase === 'open');
    return { st, a, b };
  }
  function announce(o) {
    const nm = names(), st = o.st;
    toast('Opening roll: ' + nm[0] + ' ' + o.a + ', ' + nm[1] + ' ' + o.b + '. ' + nm[st.turn] + (st.turn === 0 && S.g.mode !== 'two' ? ' start.' : ' starts.') + (st.match.crawford ? ' Crawford game: no doubling.' : ''));
    snd('diceRoll');
  }
  function startGame() {
    stopTimers();
    const o = openRoll(R.newGame({ cube: !!S.setup.cube, match: { to: S.setup.to || 0, score: [0, 0], crawford: false } }));
    S.g = { id: Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36), st: o.st, mode: S.setup.mode, level: S.setup.level,
      misses: [], rev: [], log: [], n: 0, games: 0, lossSum: 0, lossN: 0, first: o.st.turn, recorded: false };
    S.last = null; S.sel = null; S.fly = [];
    logBegin(true);
    announce(o);
    beginMove(); save(); render(); kick();
  }
  function nextGame() {
    const g = S.g;
    if (!g || g.st.phase !== 'over' || !g.st.match.to || g.st.result.match != null) return;
    stopTimers();
    const o = openRoll(R.nextGame(g.st));
    g.st = o.st; g.misses = []; g.rev = []; g.log = []; g.n = 0;
    S.last = null; S.sel = null; S.fly = [];
    announce(o);
    beginMove(); save(); render(); kick();
  }
  function quitGame() {
    stopTimers();
    if (P && S.g && !S.g.recorded) { try { P.abandon('g'); } catch (e) { /* ignore */ } }
    document.querySelectorAll('.toast').forEach(t => t.remove());
    S.g = null; S.T = null; save(); render();
  }
  function askQuit() {
    closeSheet();
    const g = S.g;
    if (g && exLost && g.st === exLost) return quitFree();
    if (P && g && !g.recorded && isChal()) P.confirmQuit('g').then(y => { if (y) quitGame(); });
    else quitGame();
  }
  /** The Expert could not go on: leaving, in any way, is not the player's fault and never a loss. */
  function quitFree() {
    if (P && !S.g.recorded) { try { P.cancel('g'); } catch (e) { /* ignore */ } }
    S.g.recorded = true; quitGame();
  }
  function beginMove() {
    const st = S.g.st;
    S.T = null; S.sel = null;
    if (st.phase !== 'move') return;
    const [d1, d2] = st.dice, need = R.turnNeed(st.pos, st.turn, d1, d2);
    S.T = { side: st.turn, dice: [d1, d2], start: R.clonePos(st.pos), pos: R.clonePos(st.pos), left: d1 === d2 ? [d1, d1, d1, d1] : [d1, d2],
      need: need.need, mustDie: need.die, steps: [], stack: [] };
    if (human(st.turn) && S.T.pos.p[st.turn][25] > 0 && stepsNow().length) S.sel = 25;
  }
  function kick() {
    const st = S.g && S.g.st;
    if (!st || st.phase === 'over') return;
    if (st.phase === 'cube') { if (!human(1 - st.turn)) after(sp(900), () => { if (S.g.level === L.EXPERT) expertCube('take', answer); else answer(C.shouldTake(S.g.st, 1 - S.g.st.turn)); }); return; }
    if (human(st.turn)) return;
    if (st.phase === 'roll') after(sp(550), () => { const s2 = S.g.st; if (S.g.level === L.EXPERT) expertCube('double', yes => yes ? doDouble() : doRoll()); else if (C && R.canDouble(s2, s2.turn) && C.shouldDouble(s2, s2.turn)) doDouble(); else doRoll(); });
    else if (st.phase === 'move') after(sp(750), computerPlay);
  }
  function doRoll() {
    const g = S.g, st = g.st;
    if (st.phase !== 'roll') return;
    g.st = R.act(st, st.turn, { type: 'roll', dice: [die(), die()] });
    snd('diceRoll');
    beginMove(); save(); render(); kick();
  }
  function doDouble() {
    const g = S.g, st = g.st, side = st.turn;
    if (!R.canDouble(st, side)) return;
    g.st = R.act(st, side, { type: 'double' });
    g.log.push({ s: side, d: 'cube', t: 'doubles to ' + st.cube.value * 2 });
    snd('chip');
    if (!human(side)) toast('Computer doubles to ' + st.cube.value * 2 + '. Take or drop?');
    save(); render(); kick();
  }
  function answer(take) {
    const g = S.g, st = g.st;
    if (st.phase !== 'cube') return;
    const side = 1 - st.turn;
    g.st = R.act(st, side, { type: take ? 'take' : 'drop' });
    g.log.push({ s: side, d: 'cube', t: take ? 'takes' : 'drops' });
    if (!human(side)) toast(take ? 'Computer takes. The cube is on ' + g.st.cube.value + '.' : 'Computer drops.');
    if (g.st.phase === 'over') onOver();
    beginMove(); save(); render(); kick();
  }
  function onOver() {
    const g = S.g, st = g.st, r = st.result;
    g.games++;
    if (g.mode === 'computer') {
      let sum = 0; g.rev.forEach(m => { sum += m.loss; });
      g.lossSum += sum; g.lossN += g.rev.length;
      S.study = { at: Date.now(), level: g.level, won: r.winner === 0, moves: g.rev.slice(), sum: Math.round(sum * 1000) / 1000 };
      S.stSel = null; S.stView = 'pos';
    }
    if (!st.match.to || r.match != null) record();
    snd(g.mode === 'two' || r.winner === 0 ? 'win' : 'lose');
    if (FX && (g.mode === 'two' || r.winner === 0) && S.set.anim) { try { FX.celebrate({ kind: 'win' }); } catch (e) { /* ignore */ } }
  }
  function computerPlay() {
    const T = S.T; if (!T) return;
    if (S.g.level === L.EXPERT) return expertPlay(T);
    showPlay(AI.choose(T.start, T.side, T.dice[0], T.dice[1], S.g.level, Math.random));
  }
  /* The Expert (js/expert.js) is fetched when it is picked. It is asked for a play only once its roll is
     on the board, and about the cube only before the roll. If it
     can't be loaded or breaks, the game waits and says so: no other level ever plays under its name. */
  const isExpert = () => S.setup.mode === 'computer' && S.setup.level === L.EXPERT;
  let exLost = null;                                // the state of the game it failed on, until it has answered
  function expertPlay(T) {
    const my = gen, here = () => my === gen && S.T === T;
    const slow = setTimeout(() => { if (here() && !EX.ready()) toast('Loading Expert…'); }, 1500);
    EX.choose(T.start, T.side, T.dice[0], T.dice[1]).then(p => { clearTimeout(slow); if (here()) { exLost = null; showPlay(p); } },
      () => { clearTimeout(slow); if (here()) { exLost = S.g.st; expertFailed(() => { if (here()) expertPlay(T); }); } });
  }
  /** The cube: ask = 'double' (it is about to roll) or 'take' (you doubled); then(yes). */
  function expertCube(ask, then) {
    const my = gen, st = S.g.st, here = () => my === gen && S.g && S.g.st === st;
    const slow = setTimeout(() => { if (here() && !EX.ready()) toast('Loading Expert…'); }, 1500);
    EX[ask](st, ask === 'double' ? st.turn : 1 - st.turn).then(yes => { clearTimeout(slow); if (here()) { exLost = null; then(yes); } },
      () => { clearTimeout(slow); if (here()) { exLost = st; expertFailed(() => { if (here()) expertCube(ask, then); }); } });
  }
  let exWait = 0;                                   // the newest wait for a game against the Expert
  function startWhenLoaded() {
    if (!isExpert() || EX.ready()) return startGame();
    const my = ++exWait;
    sheet('<h3>Loading Expert</h3><p class="muted">About 5 MB, the first time.</p><div class="menu-list"><button class="btn" data-act="ex-other">Choose another level</button></div>', () => { exWait++; });
    EX.load().then(() => { if (my === exWait) { closeSheet(); startGame(); } }, () => { if (my === exWait) expertFailed(startWhenLoaded); });
  }
  let exRetry = null;
  function expertFailed(again) {
    sheet('<h3>Expert could not load</h3><p class="muted">Check your connection and try again, or play another level.</p><div class="menu-list"><button class="btn primary" data-act="ex-again">Try again</button><button class="btn" data-act="ex-other">Choose another level</button></div>',
      () => { if (exRetry && S.g && S.g.st.phase !== 'over') toast('Expert could not load. Tap to try again.', exRetry); exRetry = null; });
    exRetry = again;
  }
  function expertSheet(again) {                     // its two buttons
    const go = exRetry; exRetry = null; closeSheet();
    if (again) { if (go) go(); return; }
    if (S.g) quitFree();
  }
  function showPlay(play) {
    const steps = play ? play.steps : [];
    steps.forEach((s, i) => after(sp(i * 430), () => { stepView(s); render(); }));
    after(sp(steps.length * 430 + (steps.length ? 350 : 900)), commit);
  }
  function slotCount(pos, side, pt) { return pos.p[side][pt]; }
  // one checker move on the screen (not yet committed to the game)
  function stepView(s, flyFrom) {
    const T = S.T, side = T.side;
    const fromXY = flyFrom || slot(side, s.from, slotCount(T.pos, side, s.from) - 1, slotCount(T.pos, side, s.from));
    const r = R.applyStep(T.pos, side, s.from, s.die);
    T.stack.push(T.pos); T.pos = r.pos;
    T.steps.push({ from: s.from, to: r.to, die: s.die, hit: r.hit });
    T.left.splice(T.left.indexOf(s.die), 1);
    S.fly = [{ side, pt: r.to, from: fromXY }];
    if (r.hit) S.fly.push({ side: 1 - side, pt: 25, from: slot(1 - side, 25 - r.to, 0, 1) });
    snd(r.hit ? 'capture' : 'place');
    return fromXY;
  }
  function undo() {
    const T = S.T; if (!T || !T.steps.length || !human(T.side)) return;
    const s = T.steps.pop();
    T.pos = T.stack.pop(); T.left.push(s.die); S.sel = null; S.fly = [];
    if (T.pos.p[T.side][25] > 0) S.sel = 25;
    render();
  }
  function commit() {
    const g = S.g, T = S.T; if (!T) return;
    if (T.steps.length !== T.need) return;
    const side = T.side;
    g.n++;
    S.last = null;
    // what the top computer thinks of a person's move (vs the computer only; same view the Hint button gives)
    if (g.mode === 'computer' && side === 0 && T.need > 0) {
      try {
        const ranked = AI.rank(T.start, side, T.dice[0], T.dice[1], AI.TOP);
        if (ranked.length > 1) {
          const key = R.posKey(T.pos), mine = ranked.find(p => R.posKey(p.pos) === key);
          const loss = mine ? Math.max(0, ranked[0].equity - mine.equity) : 0;
          S.last = { loss, best: notation(ranked[0].steps), mine: notation(T.steps) };
          const l3 = Math.round(loss * 1000) / 1000;
          if (loss >= 0.02) g.misses.push({ n: g.n, dice: T.dice.join('-'), loss: l3, best: S.last.best, mine: S.last.mine });
          if (g.rev.length < 150) g.rev.push({ n: g.n, d: T.dice.slice(), loss: l3, best: S.last.best, mine: S.last.mine, k: R.posKey(T.start),
            bs: ranked[0].steps.map(s => [s.from, s.die]), ms: T.steps.map(s => [s.from, s.die]) });
        } else S.last = { loss: 0, forced: true };
      } catch (e) { S.last = null; }
    }
    g.log.push({ s: side, d: T.dice.join('-'), t: notation(T.steps) });
    g.st = R.act(g.st, side, { type: 'play', steps: T.steps.map(s => ({ from: s.from, die: s.die })) });
    S.fly = [];
    if (g.st.phase === 'over') onOver();
    beginMove(); save(); render(); kick();
  }
  function stepsNow() { const T = S.T; return R.legalSteps(T.pos, T.side, T.left, T.need - T.steps.length, T.mustDie); }
  // every place the selected checker can go this turn (one die, or several dice in a row), with the steps to get there
  function targetsFrom(from) {
    const T = S.T, out = new Map();
    (function rec(pos, left, used, at, path) {
      for (const s of R.legalSteps(pos, T.side, left, T.need - used, T.mustDie)) {
        if (s.from !== at) continue;
        const p2 = path.concat([s]);
        if (!out.has(s.to) || out.get(s.to).length > p2.length) out.set(s.to, p2);
        if (s.to > 0 && left.length > 1) {
          const l2 = left.slice(); l2.splice(l2.indexOf(s.die), 1);
          rec(R.applyStep(pos, T.side, s.from, s.die).pos, l2, used + 1, s.to, p2);
        }
      }
    })(T.pos, T.left, T.steps.length, from, []);
    return out;
  }
  function tap(key) {
    const T = S.T, g = S.g;
    if (!g || !T || g.st.phase !== 'move' || !human(T.side)) return;
    const side = T.side;
    const pt = key === 'bar' ? 25 : key === 'off' ? 0 : (side === 0 ? +key : 25 - +key);
    if (S.sel != null) {
      const path = targetsFrom(S.sel).get(pt);
      if (path) {
        let from = null;
        path.forEach(s => { const f = stepView(s, from); if (from == null) from = f; });
        S.sel = T.pos.p[side][25] > 0 && stepsNow().length ? 25 : null;
        return render();
      }
    }
    if (pt > 0 && pt !== S.sel && T.pos.p[side][pt] > 0 && stepsNow().some(s => s.from === pt)) S.sel = pt;
    else S.sel = null;
    S.fly = [];
    render();
  }
  function playHint(i) {
    const T = S.T; if (!T || !S.hints || !S.hints[i]) return;
    while (T.steps.length) { const s = T.steps.pop(); T.pos = T.stack.pop(); T.left.push(s.die); }
    S.hints[i].steps.forEach(s => stepView(s));
    S.fly = []; S.sel = null; S.g.helped = true;
    try { if (P) P.used('hint'); } catch (e) { /* ignore */ }
    closeSheet(); render();
  }

  /* ------------------------------------------------------------------ the board (our own SVG) */
  const W = 1400, LB = 44, TH = 440, H = 1060, CR = 46;
  const colX = c => 50 + c * 100 + (c >= 6 ? 100 : 0);
  /** centre of the k-th checker (0 = nearest the rail) of n on `pt` (the side's own numbering; 25 bar, 0 off) */
  function slot(side, pt, k, n) {
    if (pt === 25) return { x: 650, y: H / 2 + (side === 0 ? 1 : -1) * (72 + k * 62) };
    if (pt === 0) return { x: 1350, y: side === 0 ? H - LB - 14 - k * 26 : LB + 14 + k * 26 };
    const dp = side === 0 ? pt : 25 - pt, top = dp >= 13, c = top ? dp - 13 : 12 - dp;
    const sp2 = n <= 5 ? 86 : (TH - 2 * CR) / (n - 1);
    return { x: colX(c), y: top ? LB + CR + k * sp2 : H - LB - CR - k * sp2 };
  }
  function dieSVG(x, y, v, used, dark) {
    const z = 78, pip = (dx, dy) => `<circle cx="${x + z / 2 + dx * 22}" cy="${y + z / 2 + dy * 22}" r="8" fill="${dark ? '#f3ead6' : '#23252c'}"/>`;
    const PP = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
      5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] }[v];
    return `<g class="die${used ? ' used' : ''}"><rect x="${x}" y="${y}" width="${z}" height="${z}" rx="14" fill="${dark ? '#2b2d35' : '#f6efdf'}" stroke="${dark ? '#0a0a0c' : '#9c8862'}" stroke-width="3"/>${PP.map(p => pip(p[0], p[1])).join('')}</g>`;
  }
  const shotCache = { key: '', val: null };
  function shotsFor(pos, side) {
    const key = side + ':' + R.posKey(pos);
    if (shotCache.key !== key) { shotCache.key = key; shotCache.val = O.shots(pos, side); }
    return shotCache.val;
  }
  // whose odds the page shows: you against the computer; the side on turn when two people share the screen
  function oddsSide() { const g = S.g; return g.mode === 'two' ? g.st.turn < 0 ? 0 : g.st.turn : 0; }
  function boardOpen() {
    let h = `<svg class="board" viewBox="0 0 ${W} ${H}" role="img" aria-label="Backgammon board">`;
    h += `<rect width="${W}" height="${H}" fill="#4a2812"/>`;
    h += `<rect x="0" y="${LB}" width="600" height="${H - 2 * LB}" fill="url(#gFelt)"/><rect x="700" y="${LB}" width="600" height="${H - 2 * LB}" fill="url(#gFelt)"/>`;
    h += `<rect x="1310" y="${LB}" width="80" height="${H - 2 * LB}" rx="6" fill="#3a1f0e"/>`;
    for (let dp = 1; dp <= 24; dp++) {
      const top = dp >= 13, c = top ? dp - 13 : 12 - dp, x = colX(c), y0 = top ? LB : H - LB, y1 = top ? LB + TH : H - LB - TH;
      h += `<path d="M${x - 46} ${y0} L${x} ${y1} L${x + 46} ${y0} Z" fill="${dp % 2 ? '#6e4326' : '#f0e2c0'}" stroke="rgba(40,18,4,.35)" stroke-width="2"/>`;
      h += `<text class="ptno" x="${x}" y="${top ? 31 : H - 13}" font-size="26" text-anchor="middle">${dp}</text>`;
    }
    return h;
  }
  function checkersSVG(pos, flyOf) {
    let h = '';
    flyOf = flyOf || (() => null);
    for (let side = 0; side < 2; side++) {
      const a = pos.p[side], sym = side === 0 ? '#pL' : '#pD';
      for (let pt = 1; pt <= 25; pt++) {
        const n = a[pt];
        for (let k = 0; k < n; k++) {
          const s = slot(side, pt, k, n), f = k === n - 1 ? flyOf(side, pt) : null;
          const u = `<use href="${sym}" x="${s.x - CR}" y="${s.y - CR}" width="${2 * CR}" height="${2 * CR}"/>`;
          h += f ? `<g class="fly" style="--dx:${Math.round(f.from.x - s.x)}px;--dy:${Math.round(f.from.y - s.y)}px">${u}</g>` : u;
        }
      }
      for (let k = 0; k < a[0]; k++) {
        const s = slot(side, 0, k, a[0]), f = k === a[0] - 1 ? flyOf(side, 0) : null;
        const u = `<rect x="${s.x - 36}" y="${s.y - 11}" width="72" height="22" rx="6" fill="${side === 0 ? '#efe4c9' : '#2b2d35'}" stroke="${side === 0 ? '#9c8862' : '#0a0a0c'}" stroke-width="2"/>`;
        h += f ? `<g class="fly" style="--dx:${Math.round(f.from.x - s.x)}px;--dy:${Math.round(f.from.y - s.y)}px">${u}</g>` : u;
      }
    }
    return h;
  }
  // on each blot of `victim`: how many of the 36 rolls can hit it
  function shotBadges(pos, victim, sh) {
    let h = '';
    sh = sh || shotsFor(pos, victim);
    for (const i of sh.blots) {
      if (!sh.by[i]) continue;
      const s = slot(victim, i, 0, 1), top = s.y < H / 2, by = top ? s.y + 52 : s.y - 100;
      h += `<g class="shot"><rect x="${s.x - 40}" y="${by}" width="80" height="48" rx="12"/><text x="${s.x}" y="${by + 36}" font-size="36" text-anchor="middle">${sh.by[i]}</text></g>`;
    }
    return h;
  }
  function hitboxes(attr) {
    let h = '';
    for (let dp = 1; dp <= 24; dp++) {
      const top = dp >= 13, c = top ? dp - 13 : 12 - dp;
      h += `<rect class="hitbox" data-${attr}="${dp}" x="${colX(c) - 50}" y="${top ? 0 : H / 2}" width="100" height="${H / 2}"/>`;
    }
    return h + `<rect class="hitbox" data-${attr}="bar" x="600" y="0" width="100" height="${H}"/><rect class="hitbox" data-${attr}="off" x="1300" y="0" width="100" height="${H}"/>`;
  }
  function diceSVG(dice, usedDice, side) {
    let h = '';
    const all = dice[0] === dice[1] ? [dice[0], dice[0], dice[0], dice[0]] : dice.slice();
    const used = usedDice.slice(), cx = side === 0 ? 1000 : 300, w = all.length * 78 + (all.length - 1) * 14;
    all.forEach((v, i) => { const u = used.indexOf(v); if (u >= 0) used.splice(u, 1); h += dieSVG(cx - w / 2 + i * 92, H / 2 - 39, v, u >= 0, side === 1); });
    return h;
  }
  function cubeSVG(st) {
    const cb = st.cube;
    if (!cb || !cb.on) return '';
    const offered = st.phase === 'cube', v = offered ? cb.value * 2 : cb.value === 1 ? 64 : cb.value;
    const cy = offered || cb.owner === -1 ? H / 2 : cb.owner === 0 ? H - LB - 50 : LB + 50, z = 68;
    return `<g class="cube"><rect x="${650 - z / 2}" y="${cy - z / 2}" width="${z}" height="${z}" rx="12" fill="#f6efdf" stroke="${offered ? '#f0b354' : '#9c8862'}" stroke-width="${offered ? 7 : 3}"/><text x="650" y="${cy + 13}" font-size="${v > 9 ? 34 : 40}" font-weight="800" text-anchor="middle" fill="#23252c">${v}</text></g>`;
  }
  function boardSVG() {
    const g = S.g, st = g.st, T = S.T, pos = T ? T.pos : st.pos;
    let h = boardOpen();
    h += checkersSVG(pos, (side, pt) => S.set.anim ? S.fly.find(f => f.side === side && f.pt === pt) : null);
    h += cubeSVG(st);
    // dice: the roller's dice sit on the roller's right-hand side of the board
    if (st.dice && T) h += diceSVG(T.dice, T.steps.map(s => s.die), T.side);
    // live odds: on each of your blots, how many of the 36 rolls can hit it
    const os = oddsSide();
    if (helpOn() && st.phase !== 'over' && !(T && T.side !== os)) h += shotBadges(pos, os);
    // what can move, what is picked up, where it can go
    if (T && human(T.side) && st.phase === 'move') {
      const side = T.side, steps = stepsNow();
      if (S.sel == null) {
        new Set(steps.map(s => s.from)).forEach(pt => { const n = T.pos.p[side][pt], s = slot(side, pt, n - 1, n); h += `<circle class="can" cx="${s.x}" cy="${s.y}" r="${CR - 1}"/>`; });
      } else {
        const n = T.pos.p[side][S.sel], s = slot(side, S.sel, n - 1, n);
        h += `<circle class="selring" cx="${s.x}" cy="${s.y}" r="${CR + 1}"/>`;
        targetsFrom(S.sel).forEach((path, to) => {
          const hit = path[path.length - 1].hit;
          if (to === 0) h += `<rect class="tgt" x="1310" y="${side === 0 ? H / 2 + 20 : LB}" width="80" height="${H / 2 - LB - 20}" rx="6"/>`;
          else { const m = hit ? 0 : T.pos.p[side][to], t = slot(side, to, m, m + 1); h += `<circle class="tgt${hit ? ' hit' : ''}" cx="${t.x}" cy="${t.y}" r="${CR - 8}"/>`; }
        });
      }
    }
    return h + hitboxes('k') + '</svg>';
  }

  /* ------------------------------------------------------------------ odds in words */
  function oddsBits() {
    const g = S.g, st = g.st, T = S.T, pos = T ? T.pos : st.pos, me = oddsSide(), info = O.pipInfo(pos);
    const lead = me === 0 ? info.lead : -info.lead, bits = { pips: info.pips, lead, me };
    if (st.phase === 'over') return bits;
    if (!(T && T.side !== me)) bits.shots = shotsFor(pos, me);
    bits.entry = O.entry(pos, me);
    // race chance: for the side whose odds are shown. If that side is moving now, the other side rolls next.
    const next = T ? 1 - T.side : st.turn;
    const r = O.race(pos, next);
    if (r != null) bits.race = next === me ? r : 1 - r;
    return bits;
  }
  function coachHTML() {
    if (!helpOn()) return '';
    const b = oddsBits(), two = S.g.mode === 'two', parts = [];
    parts.push(b.lead === 0 ? 'Pips even' : (two ? (b.lead > 0 ? 'Ahead' : 'Behind') : (b.lead > 0 ? 'You lead' : 'Behind')) + ` by <b>${Math.abs(b.lead)}</b>`);
    if (b.race != null) parts.push(`Race <b class="${b.race >= 0.5 ? 'good' : 'bad'}">${pct(b.race)}</b>`);
    else if (b.shots) parts.push(b.shots.any ? `Hit risk <b class="bad">${b.shots.any}/36</b>` : 'No shots');
    if (b.entry) parts.push(`Enter <b class="warm">${b.entry.n}/36</b>`);
    return `<div class="coach ph-only"><span class="msg">${parts.join(' · ')}</span><button class="q" data-help="odds" aria-label="What these numbers mean">?</button></div>`;
  }
  function sideHTML() {
    const g = S.g, nm = names();
    let h = '';
    if (helpOn()) {
      const b = oddsBits(), who = g.mode === 'two' ? nm[b.me] + "'s" : 'Your';
      h += `<div class="panel"><div class="row"><span class="label grow">Live odds</span><button class="q" data-help="odds" aria-label="What these numbers mean">?</button></div><table class="od">`;
      h += `<tr><td>Pips (${esc(nm[0])} – ${esc(nm[1])})</td><td>${b.pips[0]} – ${b.pips[1]}</td></tr>`;
      h += `<tr><td>${b.lead >= 0 ? 'Lead' : 'Behind by'}</td><td>${Math.abs(b.lead)}</td></tr>`;
      if (b.race != null) h += `<tr><td>Race: chance to win</td><td>${pct(b.race)}</td></tr>`;
      if (b.shots) {
        b.shots.blots.forEach(i => { h += `<tr><td>${who} blot on the ${pointWord(i)}</td><td>${b.shots.by[i]}/36 · ${pct(b.shots.by[i] / 36)}</td></tr>`; });
        if (b.shots.blots.length > 1) h += `<tr><td>Any blot hit</td><td>${b.shots.any}/36 · ${pct(b.shots.any / 36)}</td></tr>`;
        if (!b.shots.blots.length && b.race == null) h += `<tr><td>Blots</td><td>none</td></tr>`;
      }
      if (b.entry) h += `<tr><td>Come in from the bar</td><td>${b.entry.n}/36 · ${pct(b.entry.n / 36)}</td></tr>`;
      if (S.last) h += `<tr><td>Your last move</td><td>${S.last.forced ? 'forced' : S.last.loss < 0.02 ? 'best' : '−' + S.last.loss.toFixed(2) + ' pts'}</td></tr>`;
      h += `</table>${S.last && S.last.loss >= 0.02 ? `<div class="small muted">Hard liked ${esc(S.last.best)}</div>` : ''}</div>`;
    }
    h += `<div class="panel" style="flex:1"><span class="label">Moves</span><div class="log scroll">${g.log.slice(-40).reverse().map(m => `<div><b>${esc(nm[m.s])}</b> ${esc(m.d)}: ${esc(m.t)}</div>`).join('') || '<span class="muted">No moves yet</span>'}</div></div>`;
    return h;
  }

  /* ------------------------------------------------------------------ views */
  function plRow(side) {
    const g = S.g, st = g.st, T = S.T, pos = T ? T.pos : st.pos, nm = names()[side];
    const on = st.phase !== 'over' && (st.phase === 'cube' ? st.turn !== side : st.turn === side);
    let sub = side === 1 && g.mode === 'computer' ? L.byId(g.level).name : '';
    if (on && st.phase === 'move' && T) sub = (sub ? sub + ' · ' : '') + 'rolled ' + T.dice.join('-') + (T.need === 0 ? ', no move' : '');
    if (st.phase === 'cube' && st.turn === side) sub = (sub ? sub + ' · ' : '') + 'doubles to ' + st.cube.value * 2;
    const off = pos.p[side][0], m = st.match;
    const extra = (side === 1 && isChal() ? P.markHTML('g') : '') + (side === 1 && m.crawford ? '<span class="chipx">Crawford</span>' : '') +
      (m.to ? `<span class="msc">${m.score[side]}<small>/${m.to}</small></span>` : '');
    return `<div class="pl${on ? ' turn' : ''}">${side === 1 ? '<a class="hub" href="../" aria-label="All games"><img src="icon.svg" alt=""></a>' : ''}<svg class="disc" viewBox="0 0 100 100"><use href="${side === 0 ? '#pL' : '#pD'}"/></svg><span class="nm">${esc(nm)}</span><span class="sub">${esc(sub)}${off ? (sub ? ' · ' : '') + off + ' off' : ''}</span>${extra}<span class="pip"><small>pips</small>${R.pips(pos, side)}</span></div>`;
  }
  const midMatch = st => st.phase === 'over' && st.match.to > 0 && st.result.match == null;
  function endHTML() {
    const g = S.g, st = g.st, r = st.result; if (!r) return '';
    const nm = names(), comp = g.mode === 'computer', m = st.match;
    let title = comp ? (r.winner === 0 ? 'You win' : 'Computer wins') : nm[r.winner] + ' wins';
    if (r.match != null) title += ' the match';
    const what = r.kind === 'gammon' ? 'Gammon · ' : r.kind === 'backgammon' ? 'Backgammon · ' : r.kind === 'dropped' ? 'Double dropped · ' : '';
    const kind = what + (r.cube > 1 && r.kind !== 'dropped' ? 'cube on ' + r.cube + ' · ' : '') + pts(r.points);
    const score = m.to ? `<div class="num">${esc(nm[0])} ${m.score[0]} – ${m.score[1]} ${esc(nm[1])} <span class="muted small">to ${m.to}</span></div>` : '';
    const top = g.misses.slice().sort((a, b) => b.loss - a.loss).slice(0, 3);
    const miss = comp ? (top.length ? `<div class="miss"><span class="label">Your biggest misses</span>${top.map(x => `<div>Move ${x.n} (${esc(x.dice)}): <b>−${x.loss.toFixed(2)}</b> · best ${esc(x.best)}</div>`).join('')}</div>` : `<div class="miss">Hard agreed with every move you made.</div>`) : '';
    const study = comp && top.length ? `<button class="btn small ghost" data-act="study">Study this game</button>` : '';
    const btns = midMatch(st) ? `<div class="row">${study}<button class="btn primary grow" data-act="next">Next game</button></div>`
      : `${study}<div class="row"><button class="btn grow" data-act="setup">New game</button><button class="btn primary grow" data-act="again">Play again</button></div>`;
    return `<div class="endcard"><div class="panel"><h2>${esc(title)}</h2><div class="muted">${kind}</div>${score}${miss}${btns}</div></div>`;
  }
  function renderPlay() {
    const v = $('#v-play'), g = S.g;
    if (!g) { logBegin(); v.innerHTML = setupHTML(); if (P && P.refreshChallenge) P.refreshChallenge(); return; }
    const st = g.st, T = S.T, mine = st.phase !== 'over' && st.phase !== 'cube' && human(st.turn);
    let first = `<button class="btn" data-act="undo"${mine && T && T.steps.length ? '' : ' disabled'}>Undo</button>`, main;
    const canHint = mine && st.phase === 'move' && T && T.need > 0 && !isChal();
    let hint = `<button class="btn" data-act="hint"${canHint ? '' : ' disabled'}>Hint</button>`;
    if (st.phase === 'roll') {
      main = `<button class="btn primary" data-act="roll"${mine ? '' : ' disabled'}>Roll</button>`;
      if (mine && R.canDouble(st, st.turn)) first = `<button class="btn" data-act="double">Double</button>`;
    } else if (st.phase === 'cube') {
      const ans = human(1 - st.turn);
      first = `<button class="btn" data-act="drop"${ans ? '' : ' disabled'}>Drop</button>`; hint = '';
      main = `<button class="btn primary" data-act="take"${ans ? '' : ' disabled'}>Take</button>`;
    } else if (st.phase === 'move' && T) main = `<button class="btn primary" data-act="done"${mine && T.steps.length === T.need ? '' : ' disabled'}>${T.need === 0 ? 'Pass' : 'Done'}</button>`;
    else main = midMatch(st) ? `<button class="btn primary" data-act="next">Next game</button>` : `<button class="btn primary" data-act="again">Play again</button>`;
    v.innerHTML = `<div id="game"><div class="boardcol">${plRow(1)}<div class="board-wrap">${boardSVG()}${endHTML()}</div>${plRow(0)}${coachHTML()}
      <div class="acts">${first}${hint}${main}<button class="btn menu" data-act="menu" aria-label="Menu">⋯</button></div></div>
      <div id="g-side">${sideHTML()}</div></div>`;
    if (S.fly.length) after(300, () => { S.fly = []; });
  }
  function measuredLine(id) {
    const at = L.LEVELS.findIndex(l => l.id === id), lo = (L.LEVELS[at - 1] || {}).id, hi = (L.LEVELS[at + 1] || {}).id;
    const m = L.MEASURED.pairs, up = m[id + 'v' + hi], down = m[lo + 'v' + id], nm = i => L.byId(i).name;
    const bits = [];
    if (down) bits.push(`beat ${nm(lo)} in ${(100 * (1 - down.score)).toFixed(1)}% of ${down.games.toLocaleString('en-US')} games`);
    if (up) bits.push(`${down ? 'won' : 'Won'} ${(100 * up.score).toFixed(1)}% of ${up.games.toLocaleString('en-US')} against ${nm(hi)}`);
    return bits.length ? (down ? 'Measured: ' : '') + bits.join(', ') + '.' : '';
  }
  const meBtn = () => `<button class="btn small ghost pf-open" data-me>${P ? P.avatarSVG(P.avatar, 22) : ''}<span>My stats</span></button>`;
  function setupHTML() {
    const s = S.setup, comp = s.mode === 'computer';
    return `<div class="setup"><div class="hero"><a class="hub" href="../" aria-label="All games"><img src="icon.svg" alt=""></a><div class="grow"><h1>Backgammon Lab</h1><p>Measured computers and the real odds while you play.</p></div><button class="q" data-help="rules" aria-label="How to play">?</button></div>
      <div class="panel"><span class="label">Play against</span><div class="seg"><button data-mode="computer" aria-pressed="${comp}">Computer</button><button data-mode="two" aria-pressed="${s.mode === 'two'}">Two players<small>same screen</small></button></div>
      ${comp ? `<span class="label">Level</span><div class="seg lv">${L.LEVELS.map(l => `<button data-level="${l.id}" aria-pressed="${s.level === l.id}">${esc(l.name)}</button>`).join('')}</div><div class="small muted">${esc(L.byId(s.level).note)}. ${esc(measuredLine(s.level))}</div>` : ''}
      <span class="label">Play to</span><div class="seg sm">${[[0, 'One game'], [3, '3 points'], [5, '5 points'], [7, '7 points']].map(x => `<button data-to="${x[0]}" aria-pressed="${(s.to || 0) === x[0]}">${x[1]}</button>`).join('')}</div>
      <div class="setrow tight"><div class="grow"><b style="display:inline">Doubling cube</b> <button class="q" data-help="cube" aria-label="How the cube works here">?</button></div><label class="switch"><input type="checkbox" data-setup="cube"${s.cube ? ' checked' : ''}><span></span></label></div>
      </div>${P && comp ? P.challengeHTML() : ''}<button class="btn primary" data-act="start">Play</button>
      <div class="row" style="justify-content:center">${P ? meBtn() : ''}<button class="btn small ghost" data-go="table">Real-table helper</button></div></div>`;
  }
  function renderSettings() {
    const m = L.MEASURED, nm = i => L.byId(i).name, cu = L.CUBE;
    const rows = Object.keys(m.pairs).map(k => { const [a, b] = k.split('v').map(Number), p = m.pairs[k];
      return `<tr><td>${esc(nm(b))} vs ${esc(nm(a))}</td><td><b>${(100 * (1 - p.score)).toFixed(1)}%</b> ±${(100 * p.ci).toFixed(1)}</td><td>${p.ppg >= 0 ? '+' : ''}${p.ppg.toFixed(2)}</td><td>${p.games.toLocaleString('en-US')}</td></tr>`; }).join('');
    const cube = cu ? `<div class="small muted">Doubling cube (${esc(cu.date)}): a computer using its cube judgement won <b>+${cu.vsNone.ppg.toFixed(2)}</b> points a game (${cu.vsNone.lo.toFixed(2)} to ${cu.vsNone.hi.toFixed(2)}, ${cu.vsNone.games.toLocaleString('en-US')} games) from the same computer that never doubles and takes everything. <button class="q" data-help="cube" aria-label="How it decides">?</button></div>` : '';
    $('#v-settings').innerHTML = `<div class="set scroll">
      <div class="panel"><div class="setrow"><div class="grow"><b>Live odds</b><span>Pips, shots on your blots, entry and race chances</span></div><label class="switch"><input type="checkbox" data-set="odds"${S.set.odds ? ' checked' : ''}><span></span></label></div>
      <div class="setrow"><div class="grow"><b>Animations</b><span>Checkers slide instead of jumping</span></div><label class="switch"><input type="checkbox" data-set="anim"${S.set.anim ? ' checked' : ''}><span></span></label></div>
      <div class="setrow"><div class="grow"><b>How to play</b><span>The rules in a minute</span></div><button class="btn small" data-help="rules">Open</button></div>
      <div class="row" style="flex-wrap:wrap">${P ? meBtn().replace(' ghost', '') : ''}<a class="btn small" href="../">All games</a></div></div>
      <div class="panel" id="fx-box"></div>
      <div class="panel"><div class="row"><span class="label grow">How strong the computers are</span><button class="q" data-help="strength" aria-label="How this was measured">?</button></div>
      <table class="rt"><thead><tr><th>Match</th><th>Stronger wins</th><th>Points/game</th><th>Games</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="small muted">Measured ${esc(m.date)}. ${L.LEVELS.map(l => esc(l.name) + ': ' + esc(l.note.toLowerCase())).join(' · ')}.</div>${cube}</div>
      <div class="ver">Backgammon Lab v${VERSION} · <a href="https://github.com/TimothyHadfield/backgammon/blob/main/docs/ai-strength.md" target="_blank" rel="noopener">how the levels were measured</a></div></div>`;
    const box = $('#fx-box');
    if (FX && FX.renderSettings) { try { FX.renderSettings(box); } catch (e) { box.remove(); } } else box.remove();
  }

  /* ------------------------------------------------------------------ real-table helper: a position + a score sheet */
  const SIDE = ['Light', 'Dark'];
  function tableNumbers() {
    const tb = S.tb, pos = tb.pos, roll = tb.roll, victim = 1 - roll, info = O.pipInfo(pos);
    const q = `<button class="q" data-help="table" aria-label="What these numbers mean">?</button>`;
    let h = `<div class="row"><span class="label">On roll</span><div class="seg sm grow">${SIDE.map((n, i) => `<button data-troll="${i}" aria-pressed="${roll === i}">${n}</button>`).join('')}</div>${q}</div><table class="od">`;
    h += `<tr><td>Pips (Light – Dark)</td><td>${info.pips[0]} – ${info.pips[1]}</td></tr>`;
    h += `<tr><td>${info.lead === 0 ? 'Pips even' : SIDE[info.lead > 0 ? 0 : 1] + ' leads by'}</td><td>${info.lead === 0 ? '' : Math.abs(info.lead)}</td></tr>`;
    const live = info.pips[0] > 0 && info.pips[1] > 0;
    if (live) {
      const r = O.race(pos, roll);
      h += r != null ? `<tr><td>Race: ${SIDE[roll]} (on roll) wins about</td><td>${pct(r)}</td></tr>` : `<tr><td>Race estimate</td><td class="muted">still in contact</td></tr>`;
      const sh = shotsFor(pos, victim);
      sh.blots.forEach(i => { h += `<tr><td>${SIDE[victim]} blot on point ${victim === 0 ? i : 25 - i}</td><td>${sh.by[i]}/36 · ${pct(sh.by[i] / 36)}</td></tr>`; });
      if (sh.blots.length > 1) h += `<tr><td>Any ${SIDE[victim]} blot hit</td><td>${sh.any}/36 · ${pct(sh.any / 36)}</td></tr>`;
      if (!sh.blots.length) h += `<tr><td>${SIDE[victim]} blots</td><td>none</td></tr>`;
      const en = O.entry(pos, roll);
      if (en) h += `<tr><td>${SIDE[roll]} comes in from the bar</td><td>${en.n}/36 · ${pct(en.n / 36)}</td></tr>`;
    }
    if (pos.p[0][0] || pos.p[1][0]) h += `<tr><td>Off the board (Light – Dark)</td><td>${pos.p[0][0]} – ${pos.p[1][0]}</td></tr>`;
    return h + '</table>';
  }
  function scoreHTML() {
    const sk = S.tb.sk, sh = HP.sheet(sk.to, sk.games), over = sh.winner >= 0, cube = sh.crawford ? 1 : sk.cube;
    const nm = i => esc(sk.names[i] || 'Player ' + (i + 1));
    const col = i => `<div class="skcol${sh.winner === i ? ' win' : ''}"><input class="skname" data-skn="${i}" value="${nm(i)}" maxlength="14" aria-label="Player ${i + 1} name"><div class="skpts num">${sh.score[i]}${sk.to ? `<small>/${sk.to}</small>` : ''}</div></div>`;
    const won = i => `<span class="label">${nm(i)} won</span><div class="seg sm">${[[1, 'Single'], [2, 'Gammon'], [3, 'Backgammon']].map(k => `<button data-skw="${i}:${k[0]}"${over ? ' disabled' : ''}>${k[1]}<small>+${k[0] * cube}</small></button>`).join('')}</div>`;
    const state = over ? `<b>${nm(sh.winner)} wins the match.</b>` : sh.crawford ? '<b class="warm">Crawford game:</b> no doubling this game.' : 'Game ' + (sh.rows.length + 1);
    const hist = sh.rows.map((r, i) => `<div>${i + 1}. <b>${nm(r.w)}</b> ${['', 'single', 'gammon', 'backgammon'][r.k]}${r.cube > 1 ? ' × ' + r.cube : ''}${r.crawford ? ' (Crawford)' : ''}: +${r.pts} → ${r.after[0]}–${r.after[1]}</div>`).reverse().join('');
    return `<div class="panel sk"><div class="skrow">${col(0)}${col(1)}</div><div class="small sknote">${state}</div>
      <div class="setrow tight"><div class="grow"><b>Match to</b></div><div class="stepper"><button class="btn small" data-skt="-1">−</button><b class="num">${sk.to || 'no limit'}</b><button class="btn small" data-skt="1">+</button></div></div>
      <div class="setrow tight"><div class="grow"><b>Cube</b></div><div class="stepper"><button class="btn small" data-skc="-1"${cube <= 1 || over ? ' disabled' : ''}>÷2</button><b class="num">${cube}</b><button class="btn small" data-skc="1"${sh.crawford || over || cube >= 64 ? ' disabled' : ''}>×2</button></div></div>
      ${won(0)}${won(1)}
      <div class="row"><button class="btn small grow" data-sk="undo"${sk.games.length ? '' : ' disabled'}>Undo last game</button><button class="btn small grow" data-sk="new">New match</button><button class="q" data-help="score" aria-label="How the score is kept">?</button></div>
      <div class="log scroll skhist">${hist || '<span class="muted">No games yet. Tap who won each game.</span>'}</div></div>`;
  }
  function renderTable() {
    const tb = S.tb, v = $('#v-table');
    const top = `<div class="seg sm tbv"><button data-tbv="pos" aria-pressed="${tb.view !== 'score'}">Position</button><button data-tbv="score" aria-pressed="${tb.view === 'score'}">Score keeper</button></div>`;
    if (tb.view === 'score') { v.innerHTML = `<div class="set scroll">${top}${scoreHTML()}</div>`; return; }
    const live = R.pips(tb.pos, 0) > 0 && R.pips(tb.pos, 1) > 0;
    const board = boardOpen() + checkersSVG(tb.pos) + (live ? shotBadges(tb.pos, 1 - tb.roll) : '') + hitboxes('tk') + '</svg>';
    const tools = ['Light', 'Dark', 'Erase'].map((n, i) => `<button data-tool="${i}" aria-pressed="${tb.tool === i}">${n}</button>`).join('');
    v.innerHTML = `<div id="game"><div class="boardcol">${top}<div class="board-wrap tb">${board}</div>
      <div class="row"><div class="seg sm grow">${tools}</div><button class="btn small" data-tb="start">Start</button><button class="btn small" data-tb="clear">Clear</button></div>
      <div class="panel tbnum scroll ph-only">${tableNumbers()}</div></div>
      <div id="g-side"><div class="panel">${tableNumbers()}</div><div class="small muted">Tap a point to put a checker there. Checkers that are not on the board count as borne off.</div></div></div>`;
  }
  function tableTap(key) {
    const tb = S.tb;
    if (key === 'off') return;
    const r = tb.tool === 2 ? HP.remove(tb.pos, key, tb.roll) : HP.add(tb.pos, tb.tool, key);
    if (!r.ok) {
      if (r.why === 'all15') toast('All 15 ' + SIDE[tb.tool] + ' checkers are on the board.');
      else if (r.why === 'taken') toast('That point holds the other colour. Erase it first.');
      return;
    }
    tb.pos = r.pos; snd('place'); save(); render();
  }

  /* ------------------------------------------------------------------ study: the last game's costliest moves */
  function studyPos(m, view) {
    const a = m.k.split('|').map(x => x.split(',').map(Number));
    let pos = { p: [a[0], a[1]] };
    const steps = view === 'mine' ? m.ms : view === 'best' ? m.bs : [];
    try { steps.forEach(s => { pos = R.applyStep(pos, 0, s[0], s[1]).pos; }); } catch (e) { /* an old save: show the position before */ }
    return pos;
  }
  function renderStudy() {
    const v = $('#v-study'), sd = S.study, q = `<button class="q" data-help="study" aria-label="Whose judgement this is">?</button>`;
    if (!sd || !sd.moves.length) {
      v.innerHTML = `<div class="set"><div class="panel"><div class="row"><span class="label grow">Study</span>${q}</div><p class="muted" style="margin:6px 0 0">Finish a game against the computer and the moves that cost you the most show up here, each with the play Hard liked better.</p></div></div>`;
      return;
    }
    const list = sd.moves.map((m, i) => Object.assign({ i }, m)).filter(m => m.loss >= 0.02).sort((a, b) => b.loss - a.loss).slice(0, 12);
    const cur = list.find(m => m.i === S.stSel) || list[0];
    const head = `<div class="row"><span class="label grow">Last game vs ${esc(L.byId(sd.level).name)} · ${sd.won ? 'won' : 'lost'}</span>${q}</div>
      <div class="small muted">${sd.moves.length} moves with a choice · <b>${sd.sum.toFixed(2)}</b> points given up in all${sd.moves.length ? ' · ' + (sd.sum / sd.moves.length).toFixed(3) + ' a move' : ''}</div>`;
    if (!cur) { v.innerHTML = `<div class="set"><div class="panel">${head}<p style="margin:6px 0 0">Hard agreed with every move you made.</p></div></div>`; return; }
    const view = S.stView, board = boardOpen() + checkersSVG(studyPos(cur, view)) + diceSVG(cur.d, view === 'pos' ? [] : cur.d.concat(cur.d), 0) + '</svg>';
    const seg = [['pos', 'Before'], ['mine', 'Your move'], ['best', 'Hard\'s move']].map(x => `<button data-sv="${x[0]}" aria-pressed="${view === x[0]}">${x[1]}</button>`).join('');
    const cap = `<div class="coach"><span class="msg">Move ${cur.n} · ${cur.d.join('-')} · you ${esc(cur.mine)} <b class="bad">−${cur.loss.toFixed(2)}</b> · Hard ${esc(cur.best)}</span></div>`;
    const items = list.map(m => `<button class="btn hint${m.i === cur.i ? ' cur' : ''}" data-st="${m.i}"><b>Move ${m.n} · ${m.d.join('-')} · −${m.loss.toFixed(2)}</b><span>You: ${esc(m.mine)} · Hard: ${esc(m.best)}</span></button>`).join('');
    v.innerHTML = `<div id="game"><div class="boardcol"><div class="board-wrap sd">${board}</div><div class="seg sm">${seg}</div>${cap}
      <div class="panel stlist scroll ph-only">${head}<div class="menu-list">${items}</div></div></div>
      <div id="g-side"><div class="panel">${head}</div><div class="panel scroll" style="flex:1"><div class="menu-list">${items}</div></div></div></div>`;
  }
  const VIEWS = { play: renderPlay, table: renderTable, study: renderStudy, settings: renderSettings };
  function render() {
    document.body.classList.toggle('fx-still', !S.set.anim);
    if (!VIEWS[S.tab]) S.tab = 'play';
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === S.tab));
    document.querySelectorAll('.view').forEach(x => { const on = x.id === 'v-' + S.tab; x.classList.toggle('on', on); if (!on) x.innerHTML = ''; });
    VIEWS[S.tab]();
  }

  /* ------------------------------------------------------------------ sheets, help, toast */
  const HELP = {
    odds: 'Counted from the rules, not a rule-of-thumb table. <b>Hit risk</b> and the red number on a blot: how many of the other side\'s 36 rolls have a legal play that hits it. <b>Enter</b>: rolls that bring a checker in from the bar. <b>Race</b> (only once the sides can no longer touch): your chance to win by Kleinman\'s pip-count formula, an estimate.',
    strength: 'Each pair played whole games from the opening roll with no cube, every set of dice played twice with the sides swapped. "Stronger wins" is the share of games, ± the 95% range. Points count a gammon as 2 and a backgammon as 3.',
    cube: 'The cube starts in the middle. Before rolling you may double the stake; the other side takes (plays on for twice the points and owns the cube) or drops (loses the current stake). In a match, the Crawford game (the first game after someone gets to one point from winning) has no doubling.<br><br><b>How the computer decides.</b> It averages its best play over the 21 rolls using Medium\'s evaluation. It doubles at a 68% chance to win (72% to redouble) unless it expects more than a full point by playing on for a gammon. It takes when its expected result is no worse than −0.55 points in a pure race, −0.95 while the sides still touch. Every level but Expert uses this same judgement; Expert goes by its own neural network and money-game cube theory. None has a match score table: in a match they only know not to double when the cube cannot help, to double at once when you need one point after the Crawford game, and to take when dropping would lose the match.',
    table: 'For a game on a real board: copy the position by tapping, pick who is about to roll. <b>Pips</b>: each side\'s count. <b>Blot</b>: how many of the 36 rolls give the side on roll a legal play that hits it (the red number on the board). <b>Race</b>: once the sides have passed each other, the chance by Kleinman\'s formula from the two pip counts, an estimate (it ignores how the checkers are spread).',
    score: 'Tap who won each game and how: single 1, gammon 2, backgammon 3, times the cube. The cube goes back to 1 after every game. The first game after someone gets to one point from the match is the Crawford game: no doubling in it. Nothing here plays the game: it only keeps the score.',
    study: 'The cost of a move is how much lower Hard rated the position you chose than the one it liked best, in points. Hard is this site\'s second-best computer, so treat a small number as a matter of taste and a big one as worth a look.',
  };
  const RULES = `<p>Move all 15 of your checkers round to your home board (bottom right, points 1 to 6), then bear them off. First to bear off all 15 wins.</p>
    <p><b>Moving.</b> Roll two dice and move one checker for each die, or one checker twice. Doubles are played four times. You can land on any point that does not hold two or more of the other side's checkers.</p>
    <p><b>Hitting.</b> A single checker is a blot. Land on it and it goes to the bar. Checkers on the bar must come back in on the far home board before anything else moves.</p>
    <p><b>Use your roll.</b> You must play both dice if there is any way to. If only one can be played, it must be the larger one when possible.</p>
    <p><b>Bearing off.</b> Only when all your checkers are in your home board. A die takes off a checker from that point; a die bigger than your rearmost checker takes that one off.</p>
    <p><b>Scoring.</b> 1 point; a gammon (the loser has taken none off) is 2; a backgammon (the loser also still has a checker on the bar or in your home board) is 3.</p>
    <p><b>Match and cube (both optional).</b> A match is played to 3, 5 or 7 points. With the doubling cube on, the side about to roll may double the stake; the other side takes or drops. The Crawford game, the first after someone gets to one point from the match, has no doubling.</p>
    <p class="muted small">Tap a checker, then where it goes. The dice are rolled with your browser's secure random numbers; the computer sees only the board and its own roll.</p>`;
  let sheetDone = null;   // the phone's Back closes the sheet (profile kit's backStep)
  let sheetGone = null;   // what a sheet does when it goes away
  function closeSheet() { const s = $('.sheet-back'); if (s) s.remove(); const f = sheetGone; sheetGone = null; if (f) f(); const p = $('.pop'); if (p) p.remove(); if (sheetDone) { const d = sheetDone; sheetDone = null; d(); } }
  function sheet(html, gone) {
    closeSheet();
    sheetGone = gone || null;
    const d = document.createElement('div');
    d.className = 'sheet-back'; d.innerHTML = `<div class="sheet">${html}</div>`;
    d.addEventListener('click', e => { if (e.target === d) closeSheet(); });
    document.body.appendChild(d);
    if (P && P.backStep) sheetDone = P.backStep(closeSheet);
  }
  function pop(btn, html) {
    closeSheet();
    const d = document.createElement('div'); d.className = 'pop'; d.innerHTML = html;
    document.body.appendChild(d);
    const r = btn.getBoundingClientRect(), w = d.offsetWidth, hh = d.offsetHeight;
    d.style.left = Math.max(12, Math.min(window.innerWidth - w - 12, r.left + r.width / 2 - w / 2)) + 'px';
    d.style.top = Math.max(8, r.top - hh - 8 > 8 ? r.top - hh - 8 : Math.min(r.bottom + 8, window.innerHeight - hh - 8)) + 'px';
  }
  function toast(msg, onTap) {
    document.querySelectorAll('.toast').forEach(t => t.remove());
    const d = document.createElement('div'); d.className = 'toast'; d.textContent = msg;
    d.addEventListener('click', () => { d.remove(); if (onTap) onTap(); });
    document.body.appendChild(d);
    // never over the buttons under the board (laptop): sit just above them, once the page the message is about is drawn
    requestAnimationFrame(() => {
      const acts = $('#v-play.on .acts') || $('.acts'), a = acts && acts.offsetParent && acts.getBoundingClientRect(), h = d.offsetHeight;
      const low = window.innerHeight - parseFloat(getComputedStyle(d).bottom);
      if (a && low > a.top && low - h < a.bottom) d.style.bottom = window.innerHeight - a.top + 6 + 'px';
    });
    if (!onTap) setTimeout(() => d.remove(), 3200);
  }
  function showHints() {
    const T = S.T; if (!T || isChal()) return;
    const ranked = AI.rank(T.start, T.side, T.dice[0], T.dice[1], AI.TOP).slice(0, 3);
    S.hints = ranked;
    const why = p => {
      const bits = [], hits = p.steps.filter(s => s.hit).length, off = p.steps.filter(s => s.to === 0).length;
      const a0 = T.start.p[T.side], a1 = p.pos.p[T.side], made = [];
      for (let i = 1; i <= 24; i++) if (a1[i] >= 2 && a0[i] < 2) made.push(pointWord(i));
      if (hits) bits.push(hits > 1 ? 'hits twice' : 'hits');
      if (made.length) bits.push('makes your ' + made.join(' and '));
      if (off) bits.push('bears off ' + off);
      if (R.isRace(p.pos)) bits.push('race'); else { const sh = O.shots(p.pos, T.side); bits.push(sh.any ? sh.any + '/36 hit risk' : 'no shots'); }
      const t = bits.join(', ');
      return t.charAt(0).toUpperCase() + t.slice(1) + ' · ' + pct(p.win) + ' to win';
    };
    sheet(`<h3>Best plays for ${T.dice.join('-')}</h3><div class="menu-list">${ranked.map((p, i) => `<button class="btn hint" data-hint="${i}"><b>${i + 1}. ${esc(notation(p.steps))}</b><span>${esc(why(p))}</span></button>`).join('')}</div><div class="small muted">Hard's judgement. Tap one to put it on the board; Undo still works.</div>`);
  }

  /* ------------------------------------------------------------------ events */
  document.addEventListener('click', e => {
    const t = e.target;
    if (!t.closest) return;
    if (t.closest('.pf-panel, .pf-dlg, .pf-back')) return;            // the profile kit handles its own taps
    const pp = $('.pop'); if (pp && !t.closest('.q')) pp.remove();
    const k = t.closest('[data-k]'); if (k) return tap(k.dataset.k);
    const tk = t.closest('[data-tk]'); if (tk) return tableTap(tk.dataset.tk);
    const tab = t.closest('#tabs [data-tab]'); if (tab) { S.tab = tab.dataset.tab; return render(); }
    const go = t.closest('[data-go]'); if (go) { S.tab = go.dataset.go; return render(); }
    if (t.closest('[data-me]')) { if (P) P.openPanel(); return; }
    const help = t.closest('[data-help]');
    if (help) { const h = help.dataset.help; return h === 'rules' ? sheet(`<h3>How to play</h3><div class="scroll">${RULES}</div><button class="btn" data-act="close">Close</button>`) : pop(help, HELP[h]); }
    const hint = t.closest('[data-hint]'); if (hint) return playHint(+hint.dataset.hint);
    const mode = t.closest('[data-mode]'); if (mode) { S.setup.mode = mode.dataset.mode; save(); return render(); }
    const lvl = t.closest('[data-level]'); if (lvl) { S.setup.level = +lvl.dataset.level; save(); render(); if (isExpert()) EX.load().catch(() => {}); return; }
    const to = t.closest('[data-to]'); if (to) { S.setup.to = +to.dataset.to; save(); return render(); }
    // real-table helper
    const tb = S.tb, sk = tb.sk;
    const tbv = t.closest('[data-tbv]'); if (tbv) { tb.view = tbv.dataset.tbv; save(); return render(); }
    const tool = t.closest('[data-tool]'); if (tool) { tb.tool = +tool.dataset.tool; save(); return render(); }
    const troll = t.closest('[data-troll]'); if (troll) { tb.roll = +troll.dataset.troll; save(); return render(); }
    const tbb = t.closest('[data-tb]'); if (tbb) { tb.pos = tbb.dataset.tb === 'start' ? R.newPos() : HP.emptyPos(); save(); return render(); }
    const skw = t.closest('[data-skw]');
    if (skw && !skw.disabled) { const [w, kk] = skw.dataset.skw.split(':').map(Number); sk.games.push({ w, k: kk, cube: HP.sheet(sk.to, sk.games).crawford ? 1 : sk.cube }); sk.cube = 1; save(); return render(); }
    const skt = t.closest('[data-skt]'); if (skt) { sk.to = Math.max(0, Math.min(25, sk.to + +skt.dataset.skt)); save(); return render(); }
    const skc = t.closest('[data-skc]'); if (skc && !skc.disabled) { sk.cube = Math.max(1, Math.min(64, +skc.dataset.skc > 0 ? sk.cube * 2 : sk.cube / 2)); save(); return render(); }
    const skb = t.closest('[data-sk]');
    if (skb && !skb.disabled) { if (skb.dataset.sk === 'undo') sk.games.pop(); else sk.games = []; sk.cube = 1; save(); return render(); }
    // study
    const stb = t.closest('[data-st]'); if (stb) { S.stSel = +stb.dataset.st; S.stView = 'pos'; return render(); }
    const sv = t.closest('[data-sv]'); if (sv) { S.stView = sv.dataset.sv; return render(); }
    const act = t.closest('[data-act]');
    if (!act || act.disabled) return;
    switch (act.dataset.act) {
      case 'start': case 'again': closeSheet(); return startWhenLoaded();
      case 'ex-again': return expertSheet(true);
      case 'ex-other': return expertSheet(false);
      case 'next': closeSheet(); return nextGame();
      case 'setup': return askQuit();
      case 'roll': return doRoll();
      case 'double': return doDouble();
      case 'take': return answer(true);
      case 'drop': return answer(false);
      case 'undo': return undo();
      case 'done': return commit();
      case 'hint': return showHints();
      case 'study': S.tab = 'study'; return render();
      case 'close': return closeSheet();
      case 'menu': return sheet(`<h3>Menu</h3><div class="menu-list"><button class="btn" data-act="setup">New game</button><button class="btn" data-help="rules">How to play</button><button class="btn" data-act="close">Back to the game</button></div>`);
    }
  });
  document.addEventListener('change', e => {
    const d = e.target.dataset || {};
    if (d.set) { S.set[d.set] = e.target.checked; save(); render(); }
    else if (d.setup) { S.setup[d.setup] = e.target.checked; save(); }
    else if (d.skn != null) { S.tb.sk.names[+d.skn] = e.target.value.trim().slice(0, 14) || 'Player ' + (+d.skn + 1); save(); render(); }
  });

  /* ------------------------------------------------------------------ start-up */
  if (FX) { try { FX.init({ game: 'backgammon', accent: '#6ea8fe' }); } catch (e) { /* ignore */ } }
  if (P) {
    try {
      // ratings from the measured games between the levels (difference = 400·log10(p / (1 − p))), Medium set at 1200
      P.init({
        game: 'backgammon', draws: false,
        levels: [{ id: 'beginner', name: 'Beginner', rating: 630 }, { id: 'easy', name: 'Easy', rating: 985 }, { id: 'medium', name: 'Medium', rating: 1200 }, { id: 'hard', name: 'Hard', rating: 1250 }, { id: 'expert', name: 'Expert', rating: 1380 }],
        modes: { computer: { name: 'Vs computer' }, two: { name: 'Two players' } },
        log: { scoreName: 'Points', othersName: 'Opponent', roundsName: 'Games', seatTitle: 'Opening roll', seats: { 1: 'You started', 2: 'They started' },
          note: 'Hints and live odds are off in a challenge game. Quitting is a loss.', x: { miss: { name: 'Points given up per move', dp: 3 } } },
        achievements: [
          { id: 'first', title: 'First game', desc: 'Finish a game', test: c => c.stats.games >= 1 },
          { id: 'win', title: 'First win', desc: 'Beat a computer', test: c => c.stats.wins >= 1 },
          { id: 'gammon', title: 'Gammon', desc: 'Win a game by a gammon or better', test: c => !!c.last && !!c.last.extra.gammon },
          { id: 'match', title: 'Match winner', desc: 'Win a match against a computer', test: c => !!c.last && !!c.last.extra.match },
          { id: 'hard', title: 'Beat Hard', desc: 'Win against the Hard computer', test: c => !!c.last && !!c.last.extra.hard },
        ],
      });
    } catch (e) { /* the game runs without stats */ }
  }
  load();
  if (S.g) { logBegin(false); beginMove(); }
  render();
  kick();
  if (S.g ? S.g.mode === 'computer' && S.g.level === L.EXPERT : isExpert()) EX.load().catch(() => {});
  // the shared install/update kit reloads to a new version only when nothing would be lost
  if (window.PWA) window.PWA.safeToReload = () => !$('.sheet-back') && !$('.pf-panel') && !timers.size && (!S.g || S.g.st.phase === 'over' || S.tab !== 'play') &&
    !(document.activeElement && document.activeElement.closest && document.activeElement.closest('input'));
  window.__bg = { S, startGame, tap, commit, doRoll, stepsNow, render };   // for the headless checks in tests/
})();
