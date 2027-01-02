/* Bridge between our rules engine and wildbg's WebAssembly build. Experiment only: see docs/wildbg-plan.md.
   Runs on GitHub Actions, where wildbg is built; the package is never stored in this repo.

   Ours:    pos.p[side][i] = that side's checkers on ITS OWN point i, [25] = bar, [0] = borne off.
   wildbg:  26 numbers seen by the side to move. 1..24 = its own points, + its checkers, - the other side's.
            25 = its bar (+), 0 = the other side's bar (-). Borne off = 15 minus what is on the board.
   The positions wildbg returns are still seen by the side that has just moved.

   On every turn the whole list of plays wildbg gives must be exactly the list our rules give. Anything else throws.
   `fault` plants a mistake on purpose, for `node tests/wildbg-arena.mjs check`. */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const require = createRequire(import.meta.url);
export const R = require('../js/rules.js');
export const AI = require('../js/ai.js');

export function toWild(pos, side, fault) {
  const me = pos.p[side], op = pos.p[1 - side];
  const w = new Int8Array(26);
  for (let i = 1; i <= 24; i++) w[i] = me[i] - op[fault === 'mirror' ? i : 25 - i];
  w[25] = me[25];
  w[0] = fault === 'bar' ? 0 : -op[25];
  return w;
}
export function fromWild(w, side, fault) {
  const me = new Array(26).fill(0), op = new Array(26).fill(0);
  for (let i = 1; i <= 24; i++) { if (w[i] > 0) me[i] = w[i]; else if (w[i] < 0) op[25 - i] = -w[i]; }
  me[25] = w[25]; op[25] = -w[0];
  const off = a => 15 - a.reduce((s, n) => s + n, 0);
  me[0] = off(me); op[0] = off(op);
  const s = fault === 'sides' ? 1 - side : side;
  return { p: s === 0 ? [me, op] : [op, me] };
}

/** Loads a wasm-pack "--target web" folder the way a page would, only reading the bytes from disk. */
export async function loadWildbg(dir) {
  const m = await import(pathToFileURL(path.resolve(dir, 'wildbg_wasm.js')).href);
  m.initSync({ module: readFileSync(path.join(dir, 'wildbg_wasm_bg.wasm')) });
  return { engine: new m.Wildbg(), start: Array.from(m.starting_position()), version: m.wildbg_version(), revision: m.wildbg_revision() };
}

/** An object with the same choose() as BgAI, so tests/arena.mjs can seat it. */
export function wildPlayer(engine, fault) {
  const stats = { turns: 0, plays: 0 };
  return {
    stats,
    choose(pos, side, d1, d2) {
      const list = engine.analyze(toWild(pos, side, fault), d1, fault === 'die' ? (d2 % 6) + 1 : d2, false).moves;
      const ours = R.legalPlays(pos, side, d1, d2);
      const byKey = new Map(ours.map(p => [R.posKey(p.pos), p]));
      const theirs = list.map(m => R.posKey(fromWild(m.position, side, fault)));
      stats.turns++; stats.plays += ours.length;
      const where = () => ` (side ${side}, roll ${d1}-${d2}, ${R.posKey(pos)})`;
      if (!ours.length) {
        if (theirs.length !== 1 || theirs[0] !== R.posKey(pos)) throw new Error('bridge: we have no play, wildbg has one' + where());
        return null;
      }
      const set = new Set(theirs);
      for (const k of set) if (!byKey.has(k)) throw new Error('bridge: wildbg play not legal here' + where());
      if (set.size !== byKey.size) throw new Error(`bridge: wildbg lists ${set.size} plays, we list ${byKey.size}` + where());
      for (let i = 1; i < list.length; i++) if (list[i].equity > list[0].equity) throw new Error('bridge: first play is not the best one' + where());
      return byKey.get(theirs[fault === 'worst' ? theirs.length - 1 : 0]);
    },
  };
}
