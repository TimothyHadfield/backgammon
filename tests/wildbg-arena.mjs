/* wildbg against our Hard. Experiment only: see docs/wildbg-plan.md. <dir> = a wasm-pack "--target web" folder.
     node tests/wildbg-arena.mjs check <dir>                            the bridge, and that planted mistakes are caught
     node tests/wildbg-arena.mjs speed <dir>                            ms per move, one process, beside Hard
     node tests/wildbg-arena.mjs positions <out.json>                   sample positions for tests/wildbg-page.mjs
     node tests/wildbg-arena.mjs play <dir|hard> <pairs> <seed> <shard> <shards> <out.json>
     node tests/wildbg-arena.mjs sum <label> <z> <shard files...>
   Games are playGame() of tests/arena.mjs, unchanged: cubeless, gammon 2, backgammon 3, whole games from the
   opening roll. Pair k uses one dice sequence twice with the sides swapped; intervals are counted over pairs. */
import { readFileSync, writeFileSync } from 'node:fs';
import { playGame } from './arena.mjs';
import { R, AI, toWild, loadWildbg, wildPlayer } from './wildbg-bridge.mjs';

const HARD = 4;
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Every turn of `games` games between levels la and lb: { pos, side, a, b }. */
function sample(games, seed, la, lb) {
  const out = [];
  const spy = { choose(pos, side, a, b, lv, rng) { out.push({ pos: R.clonePos(pos), side, a, b }); return AI.choose(pos, side, a, b, lv, rng); } };
  for (let g = 0; g < games; g++) playGame([la, lb], mulberry32(seed * 1000003 + g), mulberry32(seed + g), null, [spy, spy]);
  return out;
}
const quant = (xs, q) => { const s = xs.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
const line = xs => `mean ${(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1)}, median ${quant(xs, 0.5).toFixed(1)}, 95% under ${quant(xs, 0.95).toFixed(1)}, worst ${quant(xs, 1).toFixed(1)}`;
function timed(list, fn) { return list.map(t => { const t0 = performance.now(); fn(t); return performance.now() - t0; }); }

async function check(dir) {
  const { engine, start, version, revision } = await loadWildbg(dir);
  console.log(`wildbg ${version}, commit ${revision}`);
  const fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
  for (const side of [0, 1]) if (Array.from(toWild(R.newPos(), side)).join() !== start.join()) fail('starting position differs for side ' + side);
  // Openings on which every strong program agrees, from both sides: also shows the direction and "best first".
  const BOOK = [[3, 1, [[8, 5], [6, 5]]], [4, 2, [[8, 4], [6, 4]]], [6, 1, [[13, 7], [8, 7]]]];
  const opening = (player, side, [a, b, steps]) => {
    const pos = R.newPos(); for (const [f, t] of steps) { pos.p[side][f]--; pos.p[side][t]++; }
    return R.posKey(player.choose(R.newPos(), side, a, b).pos) === R.posKey(pos);
  };
  for (const side of [0, 1]) for (const o of BOOK) if (!opening(wildPlayer(engine), side, o)) fail(`opening ${o[0]}-${o[1]} for side ${side}`);
  // A won game must look won, and the same position from the other side lost.
  const won = { p: [new Array(26).fill(0), new Array(26).fill(0)] };
  won.p[0][1] = 2; won.p[0][0] = 13; won.p[1][13] = 5; won.p[1][8] = 5; won.p[1][6] = 5;
  const w0 = engine.evaluate(toWild(won, 0)).probabilities.win, w1 = engine.evaluate(toWild(won, 1)).probabilities.win;
  if (!(w0 > 0.95 && w1 < 0.05)) fail(`won position reads ${w0} / ${w1}`);
  // Random-ish games (Beginner) reach odd positions; Medium games reach normal ones.
  const turns = sample(12, 5, 1, 1).concat(sample(12, 6, 3, 3)).filter((_, i) => i % 3 === 0);
  const bar = turns.filter(t => t.pos.p[0][25] || t.pos.p[1][25]).length, off = turns.filter(t => R.allHome(t.pos, t.side)).length;
  const good = wildPlayer(engine);
  for (const t of turns) { try { good.choose(t.pos, t.side, t.a, t.b); } catch (e) { fail(e.message); break; } }
  console.log(`same list of legal plays on ${good.stats.turns} of ${turns.length} turns (${good.stats.plays} plays; ${bar} turns with a checker on the bar, ${off} bearing off)`);
  for (const fault of ['mirror', 'bar', 'sides', 'die']) {
    const p = wildPlayer(engine, fault);
    let n = 0, why = '';
    const some = turns.filter((_, i) => i % 4 === 0);
    for (const t of some) { try { p.choose(t.pos, t.side, t.a, t.b); } catch (e) { n++; why = why || String(e.message || e).split(' (')[0]; } }
    console.log(`planted "${fault}": caught on ${n} of ${some.length} turns (${why})`);
    if (!n) fail('planted mistake not caught: ' + fault);
  }
  const bad = BOOK.filter(o => !opening(wildPlayer(engine, 'worst'), 0, o)).length;
  console.log(`planted "worst": caught on ${bad} of ${BOOK.length} openings`);
  if (!bad) fail('planted mistake not caught: worst');
  console.log(process.exitCode ? 'BRIDGE NOT OK' : 'BRIDGE OK');
}

async function speed(dir) {
  const t0 = performance.now();
  const { engine } = await loadWildbg(dir);
  const load = performance.now() - t0;
  const turns = sample(3, 8, 3, 3);
  for (const t of turns.slice(0, 5)) engine.analyze(toWild(t.pos, t.side), t.a, t.b, false);
  console.log(`load ${load.toFixed(0)} ms; ${turns.length} turns`);
  console.log('wildbg ms per move: ' + line(timed(turns, t => engine.analyze(toWild(t.pos, t.side), t.a, t.b, false))));
  console.log('Hard   ms per move: ' + line(timed(turns, t => AI.choose(t.pos, t.side, t.a, t.b, HARD))));
}

async function play(dir, pairs, seed, shard, shards, out) {
  const other = dir === 'hard' ? AI : wildPlayer((await loadWildbg(dir)).engine);
  const noise = mulberry32(1), rows = [], tm = { wild: [0, 0], hard: [0, 0] };
  for (let k = shard; k < pairs; k += shards) {
    const row = [k];
    for (const mine of [0, 1]) {
      const t = { ms: [0, 0], moves: [0, 0] };
      const r = playGame([HARD, HARD], mulberry32(seed * 1000003 + k), noise, t, mine === 0 ? [other, AI] : [AI, other]);
      row.push(r.winner === mine ? r.points : -r.points);
      tm.wild[0] += t.ms[mine]; tm.wild[1] += t.moves[mine]; tm.hard[0] += t.ms[1 - mine]; tm.hard[1] += t.moves[1 - mine];
    }
    rows.push(row);
  }
  writeFileSync(out, JSON.stringify({ pairs, seed, shard, shards, rows, tm, checked: other.stats || null }));
}

function sum(label, z, files) {
  const parts = files.map(f => JSON.parse(readFileSync(f, 'utf8')));
  const rows = parts.flatMap(p => p.rows), want = parts[0].pairs;
  const ids = new Set(rows.map(r => r[0]));
  if (rows.length !== want || ids.size !== want || parts.some(p => p.seed !== parts[0].seed || p.pairs !== want)) throw new Error(`have ${rows.length} pairs of ${want}`);
  const stat = xs => { const m = xs.reduce((a, b) => a + b, 0) / xs.length; return { m, se: Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1) / xs.length) }; };
  const win = stat(rows.map(r => ((r[1] > 0) + (r[2] > 0)) / 2)), pts = stat(rows.map(r => (r[1] + r[2]) / 2));
  const games = rows.flatMap(r => [r[1], r[2]]);
  const n = (f) => games.filter(f).length, pc = x => (100 * x).toFixed(1) + '%';
  const rng = (s, k, f) => `${f(s.m - k * s.se)} to ${f(s.m + k * s.se)}`, p3 = x => (x >= 0 ? '+' : '') + x.toFixed(3);
  const ms = k => (parts.reduce((a, p) => a + p.tm[k][0], 0) / parts.reduce((a, p) => a + p.tm[k][1], 0)).toFixed(1);
  const pass = win.m - z * win.se > 0.5 && pts.m - z * pts.se > 0;
  console.log(`== ${label}: ${games.length} games, ${want} pairs, seed ${parts[0].seed}`);
  console.log(`  won ${n(g => g > 0)} = ${pc(win.m)} (95% ${rng(win, 1.96, pc)}; bar range ${rng(win, z, pc)})`);
  console.log(`  points a game ${p3(pts.m)} (95% ${rng(pts, 1.96, p3)}; bar range ${rng(pts, z, p3)})`);
  console.log(`  won by 1/2/3: ${[1, 2, 3].map(v => n(g => g === v)).join('/')}   lost by 1/2/3: ${[1, 2, 3].map(v => n(g => g === -v)).join('/')}`);
  console.log(`  pair spread: win ${(win.se * Math.sqrt(want)).toFixed(3)}, points ${(pts.se * Math.sqrt(want)).toFixed(3)}; ms a move with the checks, busy machine: ${ms('wild')} against Hard ${ms('hard')}`);
  const c = parts.map(p => p.checked).filter(Boolean);
  if (c.length) console.log(`  legal-play lists compared on ${c.reduce((a, x) => a + x.turns, 0)} turns, all equal`);
  console.log(`  bar (both lower ends, z ${z}): ${pass ? 'PASS' : 'NOT PASSED'}`);
  console.log('  ' + JSON.stringify({ label, games: games.length, seed: parts[0].seed, win: +win.m.toFixed(4), winSe: +win.se.toFixed(4), pts: +pts.m.toFixed(4), ptsSe: +pts.se.toFixed(4) }));
}

const [, , cmd, ...a] = process.argv;
if (cmd === 'check') await check(a[0]);
else if (cmd === 'speed') await speed(a[0]);
else if (cmd === 'positions') writeFileSync(a[0], JSON.stringify(sample(2, 9, 3, 3).map(t => ({ w: Array.from(toWild(t.pos, t.side)), a: t.a, b: t.b }))));
else if (cmd === 'play') await play(a[0], +a[1], +a[2], +a[3], +a[4], a[5]);
else if (cmd === 'sum') sum(a[0], +a[1], a.slice(2));
else { console.log('see the top of the file'); process.exitCode = 1; }
