// Challenge games + game log, headless: node tests/challenge-ui.mjs <url> [shotDir]
// The regular game at the end is played to the end card with real clicks on the page (roll, tap a checker, tap where
// it goes, Done), always the first step the rules allow, against Beginner with the animations off.
import { check } from '../tools/challenge-check.mjs';
const tap = p => p.evaluate(() => {
  const B = window.__bg, S = B.S, g = S.g;
  if (!g) return 'none';
  const st = g.st;
  if (st.phase === 'over') return 'over';
  const click = sel => { const e = document.querySelector(sel); if (e && !e.disabled) { e.dispatchEvent(new MouseEvent('click', { bubbles: true })); return true; } return false; };
  if (document.querySelector('.sheet-back')) { click('.sheet-back [data-act=close]'); return 'sheet'; }
  if (st.turn !== 0) return 'wait';
  if (st.phase === 'roll') { click('[data-act=roll]'); return 'roll'; }
  const T = S.T;
  if (!T || st.phase !== 'move') return 'wait';
  if (T.steps.length === T.need) { click('[data-act=done]'); return 'done'; }
  const s = B.stepsNow()[0], key = pt => pt === 25 ? 'bar' : pt === 0 ? 'off' : String(pt);
  if (S.sel !== s.from) click(`svg.board [data-k="${key(s.from)}"]`);
  click(`svg.board [data-k="${key(s.to)}"]`);
  return 'step';
});
await check({
  game: 'backgammon', url: process.argv[2], out: process.argv[3],
  init: () => { try { if (!localStorage.getItem('backgammon:v1')) localStorage.setItem('backgammon:v1', JSON.stringify({ v: 1, set: { odds: true, anim: false }, setup: { mode: 'computer', level: 1, to: 0, cube: false } })); } catch (e) {} },
  start: async p => { await p.click('[data-act="start"]'); await p.waitForTimeout(300); },
  off: p => p.evaluate(() => { const h = document.querySelector('[data-act=hint]'); return !!h && h.disabled && !document.querySelector('.coach') && !document.querySelector('svg.board .shot'); }),
  move: async p => { for (let i = 0; i < 12; i++) { await tap(p); await p.waitForTimeout(150); } },
  resume: async () => {},
  leave: async p => { await p.click('[data-act="menu"]'); await p.click('.sheet [data-act="setup"]'); },
  lost: () => localStorage.removeItem('backgammon:v1'),
  finish: async p => { for (let i = 0; i < 4000; i++) { if ((await tap(p)) === 'over') return; await p.waitForTimeout(60); } },
  finishMs: 20000, timeout: 20000, need: ['n', 'k', 'l', 'v', 'sc', 'os'], x: [],
  verify: (g, p) => p.evaluate(g => { const S = window.__bg.S, st = S.g && S.g.st; if (!st || st.phase !== 'over' || !document.querySelector('.endcard')) return 'no end card'; const r = st.result; return g.sc === (r.winner === 0 ? r.points : 0) && g.os[0] === (r.winner === 1 ? r.points : 0) && g.n === 2 && g.r === (r.winner === 0 ? 'w' : 'l') ? true : JSON.stringify([r, g]); }, g),
});
