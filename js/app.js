/* Backgammon Lab: the page. One state object -> render*() writing template strings; data-* + event delegation.
   The rules live in rules.js, the odds in odds.js, the computers in ai.js; nothing here decides what is legal. */
(function () {
  'use strict';
  const R = window.BgRules, O = window.BgOdds, AI = window.BgAI, L = window.BgLevels;
  const VERSION = 2;
  const KEY = 'backgammon:v1';
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } },
    set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* storage blocked: the page still runs */ } },
  };

  const S = { tab: 'play', set: { odds: true, anim: true }, setup: { mode: 'computer', level: 3 }, g: null, T: null, sel: null, fly: [], last: null };
  let gen = 0;                                      // every game has a number; old timers check it and stop
  const timers = new Set();
  function after(ms, fn) { const my = gen; const t = setTimeout(() => { timers.delete(t); if (my === gen) fn(); }, ms); timers.add(t); }
  function stopTimers() { gen++; timers.forEach(clearTimeout); timers.clear(); }

  function load() {
    const d = store.get();
    if (!d || d.v !== 1) return;
    if (d.set) Object.assign(S.set, d.set);
    if (d.setup) Object.assign(S.setup, d.setup);
    if (d.g && d.g.st && d.g.st.v === 1) S.g = d.g;
  }
  function save() { store.set({ v: 1, set: S.set, setup: S.setup, g: S.g }); }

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

  /* ------------------------------------------------------------------ game flow */
  function startGame() {
    stopTimers();
    let st = R.newGame({});
    let a, b;
    do { a = die(); b = die(); st = R.act(st, 0, { type: 'open', dice: [a, b] }); } while (st.phase === 'open');
    S.g = { st, mode: S.setup.mode, level: S.setup.level, misses: [], log: [], n: 0 };
    S.last = null; S.sel = null; S.fly = [];
    const nm = names();
    toast('Opening roll: ' + nm[0] + ' ' + a + ', ' + nm[1] + ' ' + b + '. ' + nm[st.turn] + (st.turn === 0 && S.g.mode !== 'two' ? ' start.' : ' starts.'));
    beginMove(); save(); render(); kick();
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
    if (human(st.turn)) return;
    if (st.phase === 'roll') after(550, doRoll);
    else if (st.phase === 'move') after(750, computerPlay);
  }
  function doRoll() {
    const g = S.g, st = g.st;
    if (st.phase !== 'roll') return;
    g.st = R.act(st, st.turn, { type: 'roll', dice: [die(), die()] });
    beginMove(); save(); render(); kick();
  }
  function computerPlay() {
    const T = S.T; if (!T) return;
    const play = AI.choose(T.start, T.side, T.dice[0], T.dice[1], S.g.level, Math.random);
    const steps = play ? play.steps : [];
    steps.forEach((s, i) => after(i * 430, () => { stepView(s); render(); }));
    after(steps.length * 430 + (steps.length ? 350 : 900), commit);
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
          if (loss >= 0.02) g.misses.push({ n: g.n, dice: T.dice.join('-'), loss: Math.round(loss * 1000) / 1000, best: S.last.best, mine: S.last.mine });
        } else S.last = { loss: 0, forced: true };
      } catch (e) { S.last = null; }
    }
    g.log.push({ s: side, d: T.dice.join('-'), t: notation(T.steps) });
    g.st = R.act(g.st, side, { type: 'play', steps: T.steps.map(s => ({ from: s.from, die: s.die })) });
    S.fly = [];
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
    const sp = n <= 5 ? 86 : (TH - 2 * CR) / (n - 1);
    return { x: colX(c), y: top ? LB + CR + k * sp : H - LB - CR - k * sp };
  }
  function dieSVG(x, y, v, used, dark) {
    const z = 78, pip = (dx, dy) => `<circle cx="${x + z / 2 + dx * 22}" cy="${y + z / 2 + dy * 22}" r="8" fill="${dark ? '#f3ead6' : '#23252c'}"/>`;
    const P = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
      5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] }[v];
    return `<g class="die${used ? ' used' : ''}"><rect x="${x}" y="${y}" width="${z}" height="${z}" rx="14" fill="${dark ? '#2b2d35' : '#f6efdf'}" stroke="${dark ? '#0a0a0c' : '#9c8862'}" stroke-width="3"/>${P.map(p => pip(p[0], p[1])).join('')}</g>`;
  }
  const shotCache = { key: '', val: null };
  function shotsFor(pos, side) {
    const key = side + ':' + R.posKey(pos);
    if (shotCache.key !== key) { shotCache.key = key; shotCache.val = O.shots(pos, side); }
    return shotCache.val;
  }
  // whose odds the page shows: you against the computer; the side on turn when two people share the screen
  function oddsSide() { const g = S.g; return g.mode === 'two' ? g.st.turn < 0 ? 0 : g.st.turn : 0; }
  function boardSVG() {
    const g = S.g, st = g.st, T = S.T, pos = T ? T.pos : st.pos;
    let h = `<svg class="board" viewBox="0 0 ${W} ${H}" role="img" aria-label="Backgammon board">`;
    h += `<rect width="${W}" height="${H}" fill="#4a2812"/>`;
    h += `<rect x="0" y="${LB}" width="600" height="${H - 2 * LB}" fill="url(#gFelt)"/><rect x="700" y="${LB}" width="600" height="${H - 2 * LB}" fill="url(#gFelt)"/>`;
    h += `<rect x="1310" y="${LB}" width="80" height="${H - 2 * LB}" rx="6" fill="#3a1f0e"/>`;
    for (let dp = 1; dp <= 24; dp++) {
      const top = dp >= 13, c = top ? dp - 13 : 12 - dp, x = colX(c), y0 = top ? LB : H - LB, y1 = top ? LB + TH : H - LB - TH;
      h += `<path d="M${x - 46} ${y0} L${x} ${y1} L${x + 46} ${y0} Z" fill="${dp % 2 ? '#6e4326' : '#f0e2c0'}" stroke="rgba(40,18,4,.35)" stroke-width="2"/>`;
      h += `<text class="ptno" x="${x}" y="${top ? 31 : H - 13}" font-size="26" text-anchor="middle">${dp}</text>`;
    }
    // checkers
    const flyOf = (side, pt) => S.set.anim ? S.fly.find(f => f.side === side && f.pt === pt) : null;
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
    // dice: the roller's dice sit on the roller's right-hand side of the board
    if (st.dice && T) {
      const all = T.left.length + T.steps.length === 4 || T.dice[0] === T.dice[1] ? [T.dice[0], T.dice[0], T.dice[0], T.dice[0]] : T.dice.slice();
      const usedDice = T.steps.map(s => s.die), cx = T.side === 0 ? 1000 : 300, w = all.length * 78 + (all.length - 1) * 14;
      all.forEach((v, i) => { const u = usedDice.indexOf(v); if (u >= 0) usedDice.splice(u, 1); h += dieSVG(cx - w / 2 + i * 92, H / 2 - 39, v, u >= 0, T.side === 1); });
    }
    // live odds: on each of your blots, how many of the 36 rolls can hit it
    const os = oddsSide();
    if (S.set.odds && st.phase !== 'over' && !(T && T.side !== os)) {
      const sh = shotsFor(pos, os);
      for (const i of sh.blots) {
        if (!sh.by[i]) continue;
        const s = slot(os, i, 0, 1), top = s.y < H / 2, by = top ? s.y + 52 : s.y - 100;
        h += `<g class="shot"><rect x="${s.x - 40}" y="${by}" width="80" height="48" rx="12"/><text x="${s.x}" y="${by + 36}" font-size="36" text-anchor="middle">${sh.by[i]}</text></g>`;
      }
    }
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
    // tap areas (on top)
    for (let dp = 1; dp <= 24; dp++) {
      const top = dp >= 13, c = top ? dp - 13 : 12 - dp;
      h += `<rect class="hitbox" data-k="${dp}" x="${colX(c) - 50}" y="${top ? 0 : H / 2}" width="100" height="${H / 2}"/>`;
    }
    h += `<rect class="hitbox" data-k="bar" x="600" y="0" width="100" height="${H}"/><rect class="hitbox" data-k="off" x="1300" y="0" width="100" height="${H}"/>`;
    return h + '</svg>';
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
    if (!S.set.odds) return '';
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
    if (S.set.odds) {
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
    const on = st.phase !== 'over' && st.turn === side;
    let sub = side === 1 && g.mode === 'computer' ? L.byId(g.level).name : '';
    if (on && st.phase === 'move' && T) sub = (sub ? sub + ' · ' : '') + 'rolled ' + T.dice.join('-') + (T.need === 0 ? ', no move' : '');
    const off = pos.p[side][0];
    return `<div class="pl${on ? ' turn' : ''}"><svg class="disc" viewBox="0 0 100 100"><use href="${side === 0 ? '#pL' : '#pD'}"/></svg><span class="nm">${esc(nm)}</span><span class="sub">${esc(sub)}${off ? (sub ? ' · ' : '') + off + ' off' : ''}</span><span class="pip"><small>pips</small>${R.pips(pos, side)}</span></div>`;
  }
  function endHTML() {
    const g = S.g, r = g.st.result; if (!r) return '';
    const nm = names(), title = g.mode === 'computer' ? (r.winner === 0 ? 'You win' : 'Computer wins') : nm[r.winner] + ' wins';
    const kind = r.kind === 'gammon' ? 'Gammon · 2 points' : r.kind === 'backgammon' ? 'Backgammon · 3 points' : '1 point';
    const top = g.misses.slice().sort((a, b) => b.loss - a.loss).slice(0, 3);
    const miss = g.mode === 'computer' ? (top.length ? `<div class="miss"><span class="label">Your biggest misses</span>${top.map(m => `<div>Move ${m.n} (${esc(m.dice)}): <b>−${m.loss.toFixed(2)}</b> · best ${esc(m.best)}</div>`).join('')}</div>` : `<div class="miss">Hard agreed with every move you made.</div>`) : '';
    return `<div class="endcard"><div class="panel"><h2>${esc(title)}</h2><div class="muted">${kind}</div>${miss}<div class="row"><button class="btn grow" data-act="setup">New game</button><button class="btn primary grow" data-act="again">Play again</button></div></div></div>`;
  }
  function renderPlay() {
    const v = $('#v-play'), g = S.g;
    if (!g) { v.innerHTML = setupHTML(); return; }
    const st = g.st, T = S.T, mine = st.phase !== 'over' && human(st.turn);
    let main;
    if (st.phase === 'roll') main = `<button class="btn primary" data-act="roll"${mine ? '' : ' disabled'}>Roll</button>`;
    else if (st.phase === 'move' && T) main = `<button class="btn primary" data-act="done"${mine && T.steps.length === T.need ? '' : ' disabled'}>${T.need === 0 ? 'Pass' : 'Done'}</button>`;
    else main = `<button class="btn primary" data-act="again">Play again</button>`;
    const canHint = mine && st.phase === 'move' && T && T.need > 0;
    v.innerHTML = `<div id="game"><div class="boardcol">${plRow(1)}<div class="board-wrap">${boardSVG()}${endHTML()}</div>${plRow(0)}${coachHTML()}
      <div class="acts"><button class="btn" data-act="undo"${mine && T && T.steps.length ? '' : ' disabled'}>Undo</button><button class="btn" data-act="hint"${canHint ? '' : ' disabled'}>Hint</button>${main}<button class="btn menu" data-act="menu" aria-label="Menu">⋯</button></div></div>
      <div id="g-side">${sideHTML()}</div></div>`;
    if (S.fly.length) after(300, () => { S.fly = []; });
  }
  function measuredLine(id) {
    const m = L.MEASURED.pairs, up = m[id + 'v' + (id + 1)], down = m[(id - 1) + 'v' + id], nm = i => L.byId(i).name;
    const bits = [];
    if (down) bits.push(`beat ${nm(id - 1)} in ${(100 * (1 - down.score)).toFixed(1)}% of ${down.games.toLocaleString('en-US')} games`);
    if (up) bits.push(`${down ? 'won' : 'Won'} ${(100 * up.score).toFixed(1)}% of ${up.games.toLocaleString('en-US')} against ${nm(id + 1)}`);
    return bits.length ? (down ? 'Measured: ' : '') + bits.join(', ') + '.' : '';
  }
  function setupHTML() {
    const s = S.setup;
    return `<div class="setup"><div class="hero"><img src="icon.svg" alt=""><div class="grow"><h1>Backgammon Lab</h1><p>Measured computers and the real odds while you play.</p></div><button class="q" data-help="rules" aria-label="How to play">?</button></div>
      <div class="panel"><span class="label">Play against</span><div class="seg"><button data-mode="computer" aria-pressed="${s.mode === 'computer'}">Computer</button><button data-mode="two" aria-pressed="${s.mode === 'two'}">Two players<small>same screen</small></button></div>
      ${s.mode === 'computer' ? `<span class="label">Level</span><div class="seg">${L.LEVELS.map(l => `<button data-level="${l.id}" aria-pressed="${s.level === l.id}">${esc(l.name)}</button>`).join('')}</div><div class="small muted">${esc(L.byId(s.level).note)}. ${esc(measuredLine(s.level))}</div>` : ''}
      </div><button class="btn primary" data-act="start">Play</button></div>`;
  }
  function renderSettings() {
    const m = L.MEASURED, nm = i => L.byId(i).name;
    const rows = Object.keys(m.pairs).map(k => { const [a, b] = k.split('v').map(Number), p = m.pairs[k];
      return `<tr><td>${esc(nm(b))} vs ${esc(nm(a))}</td><td><b>${(100 * (1 - p.score)).toFixed(1)}%</b> ±${(100 * p.ci).toFixed(1)}</td><td>${p.ppg >= 0 ? '+' : ''}${p.ppg.toFixed(2)}</td><td>${p.games.toLocaleString('en-US')}</td></tr>`; }).join('');
    $('#v-settings').innerHTML = `<div class="set scroll">
      <div class="panel"><div class="setrow"><div class="grow"><b>Live odds</b><span>Pips, shots on your blots, entry and race chances</span></div><label class="switch"><input type="checkbox" data-set="odds"${S.set.odds ? ' checked' : ''}><span></span></label></div>
      <div class="setrow"><div class="grow"><b>Animations</b><span>Checkers slide instead of jumping</span></div><label class="switch"><input type="checkbox" data-set="anim"${S.set.anim ? ' checked' : ''}><span></span></label></div>
      <div class="setrow"><div class="grow"><b>How to play</b><span>The rules in a minute</span></div><button class="btn small" data-help="rules">Open</button></div></div>
      <div class="panel"><div class="row"><span class="label grow">How strong the computers are</span><button class="q" data-help="strength" aria-label="How this was measured">?</button></div>
      <table class="rt"><thead><tr><th>Match</th><th>Stronger wins</th><th>Points/game</th><th>Games</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="small muted">Measured ${esc(m.date)}. ${L.LEVELS.map(l => esc(l.name) + ': ' + esc(l.note.toLowerCase())).join(' · ')}.</div></div>
      <div class="ver">Backgammon Lab v${VERSION} · <a href="https://github.com/TimothyHadfield/backgammon/blob/main/docs/ai-strength.md" target="_blank" rel="noopener">how the levels were measured</a></div></div>`;
  }
  function render() {
    document.body.classList.toggle('fx-still', !S.set.anim);
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === S.tab));
    document.querySelectorAll('.view').forEach(x => x.classList.toggle('on', x.id === 'v-' + S.tab));
    if (S.tab === 'play') renderPlay(); else renderSettings();
  }

  /* ------------------------------------------------------------------ sheets, help, toast */
  const HELP = {
    odds: 'Counted from the rules, not a rule-of-thumb table. <b>Hit risk</b> and the red number on a blot: how many of the other side\'s 36 rolls have a legal play that hits it. <b>Enter</b>: rolls that bring a checker in from the bar. <b>Race</b> (only once the sides can no longer touch): your chance to win by Kleinman\'s pip-count formula, an estimate.',
    strength: 'Each pair played whole games from the opening roll with no cube, every set of dice played twice with the sides swapped. "Stronger wins" is the share of games, ± the 95% range. Points count a gammon as 2 and a backgammon as 3.',
  };
  const RULES = `<p>Move all 15 of your checkers round to your home board (bottom right, points 1 to 6), then bear them off. First to bear off all 15 wins.</p>
    <p><b>Moving.</b> Roll two dice and move one checker for each die, or one checker twice. Doubles are played four times. You can land on any point that does not hold two or more of the other side's checkers.</p>
    <p><b>Hitting.</b> A single checker is a blot. Land on it and it goes to the bar. Checkers on the bar must come back in on the far home board before anything else moves.</p>
    <p><b>Use your roll.</b> You must play both dice if there is any way to. If only one can be played, it must be the larger one when possible.</p>
    <p><b>Bearing off.</b> Only when all your checkers are in your home board. A die takes off a checker from that point; a die bigger than your rearmost checker takes that one off.</p>
    <p><b>Scoring.</b> 1 point; a gammon (the loser has taken none off) is 2; a backgammon (the loser also still has a checker on the bar or in your home board) is 3.</p>
    <p class="muted small">Tap a checker, then where it goes. The dice are rolled with your browser's secure random numbers; the computer sees only the board and its own roll.</p>`;
  function closeSheet() { const s = $('.sheet-back'); if (s) s.remove(); const p = $('.pop'); if (p) p.remove(); }
  function sheet(html) {
    closeSheet();
    const d = document.createElement('div');
    d.className = 'sheet-back'; d.innerHTML = `<div class="sheet">${html}</div>`;
    d.addEventListener('click', e => { if (e.target === d) closeSheet(); });
    document.body.appendChild(d);
  }
  function pop(btn, html) {
    closeSheet();
    const d = document.createElement('div'); d.className = 'pop'; d.innerHTML = html;
    document.body.appendChild(d);
    const r = btn.getBoundingClientRect(), w = d.offsetWidth, hh = d.offsetHeight;
    d.style.left = Math.max(12, Math.min(window.innerWidth - w - 12, r.left + r.width / 2 - w / 2)) + 'px';
    d.style.top = (r.top - hh - 8 > 8 ? r.top - hh - 8 : r.bottom + 8) + 'px';
  }
  function toast(msg, onTap) {
    document.querySelectorAll('.toast').forEach(t => t.remove());
    const d = document.createElement('div'); d.className = 'toast'; d.textContent = msg;
    d.addEventListener('click', () => { d.remove(); if (onTap) onTap(); });
    document.body.appendChild(d);
    if (!onTap) setTimeout(() => d.remove(), 3200);
  }
  function showHints() {
    const T = S.T; if (!T) return;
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
    const pp = $('.pop'); if (pp && !t.closest('.q')) pp.remove();
    const k = t.closest('[data-k]'); if (k) return tap(k.dataset.k);
    const tab = t.closest('[data-tab]'); if (tab) { S.tab = tab.dataset.tab; return render(); }
    const help = t.closest('[data-help]');
    if (help) { const h = help.dataset.help; return h === 'rules' ? sheet(`<h3>How to play</h3><div class="scroll">${RULES}</div><button class="btn" data-act="close">Close</button>`) : pop(help, HELP[h]); }
    const hint = t.closest('[data-hint]'); if (hint) return playHint(+hint.dataset.hint);
    const mode = t.closest('[data-mode]'); if (mode) { S.setup.mode = mode.dataset.mode; save(); return render(); }
    const lvl = t.closest('[data-level]'); if (lvl) { S.setup.level = +lvl.dataset.level; save(); return render(); }
    const act = t.closest('[data-act]');
    if (!act || act.disabled) return;
    switch (act.dataset.act) {
      case 'start': case 'again': closeSheet(); return startGame();
      case 'setup': closeSheet(); stopTimers(); S.g = null; S.T = null; save(); return render();
      case 'roll': return doRoll();
      case 'undo': return undo();
      case 'done': return commit();
      case 'hint': return showHints();
      case 'close': return closeSheet();
      case 'menu': return sheet(`<h3>Menu</h3><div class="menu-list"><button class="btn" data-act="setup">New game</button><button class="btn" data-help="rules">How to play</button><button class="btn" data-act="close">Back to the game</button></div>`);
    }
  });
  document.addEventListener('change', e => {
    const s = e.target.dataset && e.target.dataset.set;
    if (s) { S.set[s] = e.target.checked; save(); render(); }
  });
  // version stamp + update check: the live version.json is read with the cache off on load and on return to the page
  function checkVersion() {
    fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(j => {
      if (j && j.version > VERSION) toast('New version ready. Tap to update.', () => location.reload());
    }).catch(() => {});
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVersion(); });

  load();
  if (S.g) beginMove();
  render();
  kick();
  checkVersion();
  window.__bg = { S, startGame, tap, commit, doRoll };   // for the headless checks in tests/
})();
