/* The measured player's plays on a fixed set of turns: the answer sheet for tests/expert.test.js and expert-ui.mjs.
     node tests/expert-positions.mjs <wasm-pack folder> <out.json>     (on GitHub, in expert-build.yml)
   "Measured player" = wildPlayer() of tests/wildbg-bridge.mjs, exactly as it played the counted 40,000 games.
   Turns come from whole games: Beginner games (odd positions) and Medium games (normal ones), both sides, bar and
   bearing off included. Each row: k = both sides' checkers, s = side, d = roll, a = position after the play ('' = none). */
import { writeFileSync } from 'node:fs';
import { playGame } from './arena.mjs';
import { R, AI, loadWildbg, wildPlayer } from './wildbg-bridge.mjs';
const rnd = a => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const turns = [];
for (const lv of [1, 3]) for (let g = 0; g < 8; g++) {
  const spy = { choose(pos, side, a, b, l, rng) { turns.push([R.clonePos(pos), side, a, b]); return AI.choose(pos, side, a, b, l, rng); } };
  playGame([lv, lv], rnd(71000 + g * 10 + lv), rnd(g), null, [spy, spy]);
}
const { engine } = await loadWildbg(process.argv[2]), player = wildPlayer(engine);
const rows = turns.filter((_, i) => i % 4 === 0).map(([pos, s, a, b]) => { const p = player.choose(pos, s, a, b); return { k: R.posKey(pos), s, d: [a, b], a: p ? R.posKey(p.pos) : '' }; });
writeFileSync(process.argv[3], '[\n' + rows.map(r => JSON.stringify(r)).join(',\n') + '\n]\n');
console.log(`${rows.length} turns, ${rows.filter(r => !r.a).length} without a play`);
