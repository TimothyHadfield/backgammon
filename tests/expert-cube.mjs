/* Which doubling-cube judgement should the Expert use? Experiment only, see docs/expert-cube-plan.md.
     node tests/expert-cube.mjs check                                  the rig: controls that must come out exactly
     node tests/expert-cube.mjs speed                                  cost and spread of a few uncounted deals
     node tests/expert-cube.mjs play <money|match> <deals> <seed> <shard> <shards> <out.json>
     node tests/expert-cube.mjs sum <z> <shard files...>
     node tests/expert-cube.mjs sheet <out.json>                       the measured player's decisions, for the tests of the page
   The program in js/expert/ moves the checkers of both sides, as on the site. Its plays don't depend on the cube, so one
   run of dice and plays serves every pair of cube players and both seatings at once: only the cube decisions differ.
   Cube players:
     wild     wildbg's cube_info: first doubles and takes as it says. It knows money games with the cube in the middle only,
              so a redouble uses its own formula with the cube on the doubler's side, and a match adds our three score rules.
     ours     js/cube.js as it is
     patient  doubles only when theory (cube_info) says the other side must drop, takes only what theory says to take
   A deal: money = one game; match = one run of games, used for matches to 3, 5 and 7. No double on the opening roll. */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url), here = dirname(fileURLToPath(import.meta.url));
const R = require('../js/rules.js'), C = require('../js/cube.js'), EX = require('../js/expert.js');
const PAIRS = [['wild', 'ours'], ['wild', 'patient'], ['ours', 'patient']], LENGTHS = [3, 5, 7];

async function program() {
  const dir = join(here, '../js/expert'), m = await import(new URL('../js/expert/wildbg_wasm.js', import.meta.url));
  m.initSync({ module: readFileSync(join(dir, 'wildbg_wasm_bg.wasm')) });
  const net = new m.Wildbg();
  return {
    play: (pos, side, a, b) => R.legalPlays(pos, side, a, b).length ? EX.match(pos, side, a, b, Array.from(net.analyze(new Int8Array(EX.toWild(pos, side)), a, b, false).moves[0].position)).pos : pos,
    cube: (pos, side) => net.cube_info(new Int8Array(EX.toWild(pos, side))),
    chances: (pos, side) => net.evaluate(new Int8Array(EX.toWild(pos, side))).probabilities,
  };
}

/** Janowski's equities as in wildbg's cube.rs (2/3 live cube), for the side about to roll; cube of 1. */
export function janowski(p) {
  const x = 2 / 3, q = 1 - p.win, w = p.win > 0 ? 1 + (p.win_gammon + p.win_backgammon) / p.win : 0, l = q > 0 ? 1 + (p.lose_gammon + p.lose_backgammon) / q : 0;
  const own = p.win * (w + l + 0.5 * x) - l;
  return { own, middle: 4 / (4 - x) * (own - 0.25 * x), take: 2 * (own - 0.5 * x) };
}
/** What wildbg says about one position, worked out once. differ counts first doubles where our copy of the formula disagrees. */
export const seen = { positions: 0, differ: 0 };
function look(net, pos, side) {
  const c = net.cube(pos, side), j = janowski(net.chances(pos, side));
  seen.positions++;
  if (Math.abs(j.middle - c.equity_no_double) > 1e-4 || Math.abs(j.take - c.equity_double_take) > 1e-4) seen.differ++;
  return { behind: j.middle < 0, first: c.should_double, take: c.should_take, re: Math.min(j.take, 1) > j.own, notTooGood: m => (m ? j.middle : j.own) < 1 };
}
const dead = (m, v, side) => !!m.to && m.to - m.score[side] <= v, near = (m, side) => !!m.to && m.to - m.score[1 - side] === 1;
/** Our three score rules (js/cube.js), put around a money judgement. */
const scored = money => ({
  double: (s, side, wild) => !dead(s.match, s.cube.value, side) && (near(s.match, side) || money.double(s, side, wild)),
  take: (s, side, wild) => dead(s.match, s.cube.value, 1 - side) || money.take(s, side, wild),
});
export const PLAYERS = {
  wild: scored({ double: (s, side, w) => s.cube.owner === side ? w().re : w().first, take: (s, side, w) => w().take }),
  ours: { double: (s, side) => C.shouldDouble(s, side), take: (s, side) => C.shouldTake(s, side) },
  patient: scored({ double: (s, side, w) => !w().take && w().notTooGood(s.cube.owner === -1), take: (s, side, w) => w().take }),
  // for `check` only
  reckless: scored({ double: (s, side, w) => w().behind, take: () => true }),
};

const rnd = a => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** A table between two cube players; a sits on side `aSide`. */
const table = (a, b, aSide, to) => ({ a, b, aSide, to, st: R.newGame({ cube: true, match: { to, score: [0, 0], crawford: false } }), on: true, over: false, net: 0, n: { doubles: [0, 0], drops: [0, 0], games: 0 } });
function end(t, winner, base) {
  const pts = base * t.st.cube.value;
  t.on = false; t.n.games++; t.st.match.score[winner] += pts;
  if (!t.to) { t.net = winner === t.aSide ? pts : -pts; t.over = true; } else if (t.st.match.score[winner] >= t.to) { t.net = winner === t.aSide ? 1 : 0; t.over = true; }
}
/** One game's dice and plays, for every table still on. */
function game(net, dice, tables) {
  const die = () => 1 + Math.floor(dice() * 6);
  let pos = R.newPos(), a, b, first = true;
  do { a = die(); b = die(); } while (a === b);
  let turn = a > b ? 0 : 1;
  for (let ply = 0; ply < 4000; ply++) {
    if (!first) {
      let wild = null; const w = () => wild || (wild = look(net, pos, turn));
      for (const t of tables) {
        if (!t.on) continue;
        const st = t.st; st.pos = pos; st.turn = turn; st.phase = 'roll';
        if (!R.canDouble(st, turn)) continue;
        const who = s => PLAYERS[s === t.aSide ? t.a : t.b], i = turn === t.aSide ? 0 : 1;
        if (!who(turn).double(st, turn, w)) continue;
        t.n.doubles[i]++; st.phase = 'cube';
        if (who(1 - turn).take(st, 1 - turn, w)) { st.cube.value *= 2; st.cube.owner = 1 - turn; st.phase = 'roll'; } else { t.n.drops[1 - i]++; end(t, turn, 1); }
      }
      if (!tables.some(t => t.on)) return;
      a = die(); b = die();
    }
    first = false;
    pos = net.play(pos, turn, a, b);
    const r = R.result(pos);
    if (r) { for (const t of tables) if (t.on) end(t, r.winner, r.points); return; }
    turn = 1 - turn;
  }
  throw new Error('game did not end');
}
/** One deal: all tables to their end. Returns per pairing (and length) the two seatings' sum for the first player. */
export function deal(net, kind, seed, k, pairs = PAIRS) {
  const tables = [];
  for (const to of kind === 'money' ? [0] : LENGTHS) for (const [a, b] of pairs) for (const side of [0, 1]) tables.push(table(a, b, side, to));
  for (let g = 0; tables.some(t => !t.over); g++) {
    if (g > 60) throw new Error('match did not end');
    for (const t of tables) if (!t.over && !t.on) { t.st = R.nextGame(Object.assign(t.st, { phase: 'over' })); t.on = true; }
    game(net, rnd((seed * 1000003 + k * 64 + g) | 0), tables);
  }
  return tables;
}
const add = (sums, tables) => {
  for (let i = 0; i < tables.length; i += 2) {
    const t = tables[i], u = tables[i + 1], key = `${t.to || 'money'} ${t.a} ${t.b}`, s = sums[key] || (sums[key] = { n: 0, x: 0, xx: 0, doubles: [0, 0], drops: [0, 0], games: 0 });
    const v = (t.net + u.net) / 2; s.n++; s.x += v; s.xx += v * v;
    for (const q of [t, u]) { s.games += q.n.games; for (const j of [0, 1]) { s.doubles[j] += q.n.doubles[j]; s.drops[j] += q.n.drops[j]; } }
  }
};
const stat = s => { const m = s.x / s.n; return { m, se: Math.sqrt((s.xx / s.n - m * m) / (s.n - 1)), sd: Math.sqrt(Math.max(0, s.xx / s.n - m * m)) }; };

const [, self, mode, ...v] = process.argv;
if (self && self.replace(/\\/g, '/').endsWith('tests/expert-cube.mjs')) {
  const fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
  if (mode === 'check') {
    const net = await program(), same = {}, bad = {};
    for (let k = 0; k < 150; k++) add(same, deal(net, 'money', 77, k, [['wild', 'wild'], ['ours', 'ours'], ['patient', 'patient']]));
    for (let k = 0; k < 40; k++) add(same, deal(net, 'match', 78, k, [['wild', 'wild'], ['ours', 'ours'], ['patient', 'patient']]));
    for (const [key, s] of Object.entries(same)) { const r = stat(s), want = key.startsWith('money') ? 0 : 0.5; if (r.sd > 1e-12 || Math.abs(r.m - want) > 1e-12) fail(key + ' is not even: ' + JSON.stringify(r)); }
    console.log('a player against itself: exactly even in every deal (' + Object.keys(same).length + ' kinds)');
    for (let k = 0; k < 400; k++) add(bad, deal(net, 'money', 79, k, [['reckless', 'wild']]));
    const c = stat(bad['money reckless wild']); console.log(`planted "doubles when behind, takes everything": ${c.m.toFixed(3)} a game, error ${c.se.toFixed(3)}`);
    if (!(c.m < -3 * c.se)) fail('a bad cube player is not noticed');
    console.log(`our copy of the formula against cube_info: ${seen.differ} of ${seen.positions} positions differ`);
    if (seen.differ || seen.positions < 1000) fail('formula');
    console.log(process.exitCode ? 'RIG NOT OK' : 'RIG OK');
  } else if (mode === 'speed') {                        // no averages printed: nobody reads a result before the counted games
    const net = await program();
    for (const [kind, n] of [['money', 600], ['match', 120]]) {
      const sums = {}, t0 = Date.now(); for (let k = 0; k < n; k++) add(sums, deal(net, kind, 91, k));
      console.log(`${kind}: ${((Date.now() - t0) / n).toFixed(0)} ms a deal; spread a deal: ` + Object.entries(sums).map(([k, s]) => `${k} ${stat(s).sd.toFixed(3)}`).join(', '));
    }
  } else if (mode === 'play') {
    const [kind, n, seed, shard, shards, out] = [v[0], +v[1], +v[2], +v[3], +v[4], v[5]], net = await program(), sums = {};
    for (let k = shard; k < n; k += shards) add(sums, deal(net, kind, seed, k));
    writeFileSync(out, JSON.stringify({ kind, n, seed, shard, shards, seen, sums }));
    console.log(`${kind} shard ${shard} of ${shards} done, ${seen.positions} positions, ${seen.differ} differ`);
  } else if (mode === 'sheet') {
    /* Rows from whole games of `wild`: k = checkers, s = side asked, q = question, v / o = cube and owner, m = [to, scores],
       a = its decision, c = what the program said about the side about to roll: [first double, take, its five chances]. */
    const net = await program(), rows = [], left = {}, pick = rnd(5), m = PLAYERS.wild;
    const note = (q, s, side, w, a) => {
      const roller = q === 'double' ? side : 1 - side, t = s.match, rule = q === 'double' ? dead(t, s.cube.value, side) ? 'dead' : near(t, side) ? 'near' : '' : dead(t, s.cube.value, 1 - side) ? 'dead' : '';
      const only = q === 'double' && !rule && s.cube.owner === side && w().first !== a;   // a first double, but not a redouble: all of them
      const kind = [only, t.to ? 'match' : 'money', q, q === 'double' && s.cube.owner === side ? 're' : '', a, rule].join(' '); if (left[kind] === undefined) left[kind] = rule ? 15 : 40;
      if (left[kind] && (only || (a !== (q === 'take') || pick() < 0.3) && (a || q === 'take' || pick() < 0.05))) {
        left[kind]--; const c = net.cube(s.pos, roller), p = net.chances(s.pos, roller), f = x => +x.toPrecision(9);
        rows.push({ k: R.posKey(s.pos), s: side, q, v: s.cube.value, o: s.cube.owner, m: [t.to, ...t.score], a, c: [c.should_double, c.should_take, f(p.win), f(p.win_gammon), f(p.win_backgammon), f(p.lose_gammon), f(p.lose_backgammon)] });
      }
      return a;
    };
    PLAYERS.noted = { double: (s, side, w) => note('double', s, side, w, m.double(s, side, w)), take: (s, side, w) => note('take', s, side, w, m.take(s, side, w)) };
    for (let k = 0; k < 60; k++) { for (let g = 0; g < 8; g++) deal(net, 'money', 93, k * 8 + g, [['noted', 'ours']]); deal(net, 'match', 94, k, [['noted', 'ours']]); }
    writeFileSync(v[0], '[\n' + rows.map(r => JSON.stringify(r)).join(',\n') + '\n]\n');
    const n = {}; rows.forEach(r => { const y = (r.m[0] ? 'match ' : 'money ') + r.q + ' ' + (r.o < 0 ? 'middle ' : 'owned ') + r.a; n[y] = (n[y] || 0) + 1; }); console.log(rows.length + ' decisions', n);
  } else if (mode === 'sum') {
    const z = +v[0], all = {}, parts = v.slice(1).map(f => JSON.parse(readFileSync(f, 'utf8')));
    for (const kind of ['money', 'match']) { const p = parts.filter(q => q.kind === kind); if (!p.length || p.length !== p[0].shards || new Set(p.map(q => q.shard)).size !== p.length || p.some(q => q.seen.differ)) fail(kind + ': parts missing or not clean'); }
    for (const p of parts) for (const [key, s] of Object.entries(p.sums)) { const t = all[key] || (all[key] = { n: 0, x: 0, xx: 0, doubles: [0, 0], drops: [0, 0], games: 0 }); for (const f of ['n', 'x', 'xx', 'games']) t[f] += s[f]; for (const j of [0, 1]) { t.doubles[j] += s.doubles[j]; t.drops[j] += s.drops[j]; } }
    const f = (x, money) => money ? (x >= 0 ? '+' : '') + x.toFixed(3) : (100 * x).toFixed(1) + '%', rows = {};
    for (const [key, s] of Object.entries(all)) {
      const r = stat(s), money = key.startsWith('money'); rows[key] = { lo: r.m - z * r.se };
      console.log(`${key}: ${f(r.m, money)} (95% ${f(r.m - 1.96 * r.se, money)} to ${f(r.m + 1.96 * r.se, money)}; bar range ${f(r.m - z * r.se, money)} to ${f(r.m + z * r.se, money)}), ${s.n} deals, ${s.games} games; doubles ${s.doubles.join(' / ')}, dropped ${s.drops.join(' / ')}`);
    }
    const verdict = (to, zero, slack) => rows[`${to} wild ours`].lo > zero && rows[`${to} wild patient`].lo > zero - slack;
    console.log('BAR money: ' + (verdict('money', 0, 0.02) ? 'PASS' : 'FAIL'));
    for (const to of LENGTHS) console.log(`BAR match to ${to}: ` + (verdict(to, 0.5, 0.01) ? 'PASS' : 'FAIL'));
  } else console.log('check | speed | play | sum: see the top of this file');
}
