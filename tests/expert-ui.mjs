/* The Expert level in a real page, iPhone size in Safari's engine and laptop size in Chrome:
     node tests/expert-ui.mjs [shots folder]        (ONLY=phone or ONLY=laptop; ROOT=<folder> tests another copy)
   1. nothing of the program is fetched until the level is picked, not even by the offline worker
   2. the program in the page plays what the measured player played (tests/expert-positions.json)
   3. a game by real clicks: it is asked only after its roll is on the board, with exactly that roll
   4. it also plays after a reload without internet
   5. when it can't load, the page says so, no other level plays for it, and "Try again" and "another level" work
   7. the doubling cube: the measured decisions, real offers both ways, a reload in between, the Crawford game
   6. time: load and moves, in Chrome with the processor slowed 4 times */
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
const pw = createRequire(join(homedir(), '.claude/tools/package.json'))('playwright');
const ROOT = process.env.ROOT || join(dirname(fileURLToPath(import.meta.url)), '..'), shots = process.argv[2];
const sheet = JSON.parse(readFileSync(join(ROOT, 'tests/expert-positions.json'), 'utf8')).filter(r => r.a);
const cubes = JSON.parse(readFileSync(join(ROOT, 'tests/expert-cube-positions.json'), 'utf8'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json' };
let down = false, noProgram = false, late = 0, got = [];
const server = createServer(async (q, r) => {
  if (down) return q.socket.destroy();
  let p = decodeURIComponent(q.url.split('?')[0]).replace(/^\/game/, ''); if (p.endsWith('/')) p += 'index.html';
  got.push(p);
  if (noProgram && p.endsWith('.wasm')) { r.writeHead(500); return r.end(); }
  if (late && p.endsWith('.wasm')) await new Promise(f => setTimeout(f, late));
  try { const d = await readFile(join(ROOT, p)); r.writeHead(200, { 'Content-Type': TYPES[extname(p)] || 'application/octet-stream', 'Cache-Control': 'max-age=600' }); r.end(d); } catch (e) { r.writeHead(404); r.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const URL_ = `http://localhost:${server.address().port}/game/`;
let bad = 0;
const ok = (n, good, info) => { if (!good) bad++; console.log((good ? 'ok   ' : 'FAIL ') + n + (info === undefined ? '' : '  ' + JSON.stringify(info))); };
setTimeout(() => { console.log('FAIL out of time'); process.exit(3); }, 300000).unref();

// every message to the Expert's worker, with what the game looked like at that moment
const spy = () => {
  const Real = window.Worker; window.__asked = [];
  window.Worker = class extends Real { postMessage(m, t) { const g = window.__bg && window.__bg.S.g; window.__asked.push({ m: JSON.parse(JSON.stringify(m)), phase: g && g.st.phase, turn: g && g.st.turn, dice: g && g.st.dice && g.st.dice.slice() }); return super.postMessage(m, t); } };
};
const step = p => p.evaluate(() => {
  const B = window.__bg, S = B.S, g = S.g; if (!g) return 'none';
  const st = g.st, click = sel => { const e = document.querySelector(sel); if (e && !e.disabled) { e.dispatchEvent(new MouseEvent('click', { bubbles: true })); return true; } return false; };
  if (st.phase === 'over') return 'over';
  if (st.phase === 'cube' && st.turn === 1) { click('[data-act=take]'); return 'take'; }
  if (st.turn !== 0) return 'wait';
  if (st.phase === 'roll') { click('[data-act=roll]'); return 'roll'; }
  const T = S.T; if (!T || st.phase !== 'move') return 'wait';
  if (T.steps.length === T.need) { click('[data-act=done]'); return 'done'; }
  const s = B.stepsNow()[0], key = pt => pt === 25 ? 'bar' : pt === 0 ? 'off' : String(pt);
  if (S.sel !== s.from) click(`svg.board [data-k="${key(s.from)}"]`);
  click(`svg.board [data-k="${key(s.to)}"]`); return 'step';
});
const expertMoves = p => p.evaluate(() => window.__bg.S.g ? window.__bg.S.g.log.filter(x => x.s === 1).length : -1);
async function play(p, moves, ms) { const end = Date.now() + ms, from = await expertMoves(p); while (Date.now() < end) { if (await step(p) === 'over' || await expertMoves(p) >= from + moves) return true; await p.waitForTimeout(40); } return false; }
const files = () => got.filter(x => x.includes('wildbg'));

for (const [name, engine, width, height] of [['phone', 'webkit', 393, 659], ['laptop', 'chromium', 1440, 900]]) {
  if (process.env.ONLY && process.env.ONLY !== name) continue;
  down = noProgram = false; got = [];
  const b = await pw[engine].launch(), c = await b.newContext({ viewport: { width, height } }), p = await c.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.setDefaultTimeout(20000);
  const shot = async n => { if (shots) await p.screenshot({ path: join(shots, `bg-${n}-${name}.png`) }); };
  const fits = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.seg button')].every(x => x.scrollWidth <= x.clientWidth + 1));
  await c.addInitScript(spy);
  await c.addInitScript(() => { if (!localStorage.getItem('backgammon:v1')) localStorage.setItem('backgammon:v1', JSON.stringify({ v: 1, set: { odds: true, anim: false }, setup: { mode: 'computer', level: 4, to: 0, cube: true } })); });
  await p.goto(URL_); await p.waitForSelector('[data-act=start]');
  await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(2500);
  ok(`${name}: nothing of the program is fetched before the level is picked`, !files().length, files());
  // 5 first: it can't load
  noProgram = true;
  await p.click('[data-level="6"]'); await p.waitForTimeout(600); await shot('setup'); ok(`${name}: the level row fits`, await fits());
  const cube = () => p.evaluate(() => { const x = document.querySelector('[data-setup=cube]'), t = x.closest('.setrow').textContent; return { on: x.checked, off: x.disabled, says: /Not with/.test(t) }; });
  const withX = await cube(); await p.click('[data-level="4"]'); const withHard = await cube(); await p.click('[data-level="6"]');
  ok(`${name}: the cube is offered with Expert as with Hard`, withX.on && !withX.off && !withX.says && withHard.on && !withHard.off, { withX, withHard });
  if (name === 'phone') { await p.setViewportSize({ width: 320, height: 568 }); await p.waitForTimeout(200); ok('the level row fits on a phone 320 wide', await fits()); await p.setViewportSize({ width, height }); await p.waitForTimeout(200); }
  await p.click('[data-act=start]');
  await p.waitForSelector('[data-act=ex-again]'); await p.waitForTimeout(300); await shot('failed');
  ok(`${name}: a failed load says so and no game starts`, (await p.textContent('.sheet h3')) === 'Expert could not load' && await p.evaluate(() => !window.__bg.S.g));
  await p.click('[data-act=ex-other]'); ok(`${name}: "another level" goes back to the levels`, await p.isVisible('[data-level="4"]') && !(await p.$('.sheet')));
  // now it can, a little late: the page shows that it is loading
  noProgram = false; late = 1500;
  await p.click('[data-act=start]'); await p.waitForTimeout(500); await shot('loading');
  ok(`${name}: while it loads, the page says so and no game starts`, (await p.textContent('.sheet h3')) === 'Loading Expert' && await p.evaluate(() => !window.__bg.S.g));
  await p.waitForFunction(() => window.__bg.S.g, null, { timeout: 60000 });
  late = 0;
  ok(`${name}: the cube is on the table in a game against Expert`, await p.evaluate(() => window.__bg.S.g.st.cubeOpt && !!document.querySelector('svg.board .cube')));
  ok(`${name}: the program was fetched once it was picked`, files().some(x => x.endsWith('.wasm')), [...new Set(files())]);
  ok(`${name}: twelve Expert moves in a game by clicks`, await play(p, 12, 60000)); await shot('game');
  ok(`${name}: the other player's row names it`, /Expert/.test(await p.textContent('.pl .sub')));
  const all = (await p.evaluate(() => window.__asked)).filter(x => !x.m.load), asked = all.filter(x => !x.m.cube), beforeRoll = all.filter(x => x.m.cube);
  ok(`${name}: asked about the cube only before the roll, with the board alone`, beforeRoll.length >= 2 && beforeRoll.every(x => (x.phase === 'roll' ? x.turn === 1 : x.phase === 'cube' && x.turn === 0) && !x.dice && Object.keys(x.m).sort().join() === 'cube,id,w'), { asked: beforeRoll.length });
  ok(`${name}: asked only with its own roll on the board`, asked.length >= 8 && asked.every(x => x.phase === 'move' && x.turn === 1 && x.m.d.join() === x.dice.join() && Object.keys(x.m).sort().join() === 'd,id,w'), { asked: asked.length });
  // 2. the answer sheet
  const wrong = await p.evaluate(async rows => { let n = 0; for (const r of rows) { const q = r.k.split('|').map(x => x.split(',').map(Number)); const a = await window.BgExpert.choose({ p: q }, r.s, r.d[0], r.d[1]); if (window.BgRules.posKey(a.pos) !== r.a) n++; } return n; }, sheet);
  ok(`${name}: same play as the measured player on ${sheet.length} turns`, wrong === 0, { wrong });
  const cubeWrong = await p.evaluate(async rows => { let n = 0; for (const r of rows) { const turn = r.q === 'double' ? r.s : 1 - r.s, a = await window.BgExpert[r.q]({ pos: { p: r.k.split('|').slice(0, 2).map(x => x.split(',').map(Number)) }, turn, phase: r.q === 'double' ? 'roll' : 'cube', cube: { on: true, value: r.v, owner: r.o }, match: { to: r.m[0], score: r.m.slice(1) } }, r.s); if (a !== r.a) n++; } return n; }, cubes);
  ok(`${name}: same cube decision as the measured player on ${cubes.length} questions`, cubeWrong === 0, { wrong: cubeWrong });
  // 6. time
  const time = () => p.evaluate(async rows => { const ms = []; for (const r of rows) { const q = r.k.split('|').map(x => x.split(',').map(Number)), t = performance.now(); await window.BgExpert.choose({ p: q }, r.s, r.d[0], r.d[1]); ms.push(performance.now() - t); } ms.sort((a, b) => a - b); return { mean: +(ms.reduce((a, b) => a + b, 0) / ms.length).toFixed(1), worst: +ms.at(-1).toFixed(0) }; }, sheet);
  console.log(`     ${name}: ms a move there and back`, JSON.stringify(await time()));
  if (engine === 'chromium') {   // this slows the page, not its workers: tests/expert-time.mjs has the whole browser slowed
    const s = await c.newCDPSession(p); await s.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const slow = await time(); ok(`${name}: page slowed 4 times: longest move under 2 s`, slow.worst < 2000, slow);
    await s.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  }
  const load = await p.evaluate(async () => { const t = performance.now(); await window.BgExpert.create(() => new Worker('js/expert-worker.js?v=3', { type: 'module' })).load(); return Math.round(performance.now() - t); });
  console.log(`     ${name}: load from this computer ${load} ms`);
  // 4. no internet
  await p.waitForTimeout(1500); down = true;
  await p.reload(); await p.waitForFunction(() => window.__bg && window.__bg.S.g);
  ok(`${name}: three more moves after a reload without internet`, await play(p, 3, 40000) && await p.evaluate(() => window.BgExpert.ready() || window.__bg.S.g.st.phase === 'over'));
  // 5 again, in the middle of a game: the saved copy is gone too
  await p.evaluate(async () => { for (const k of await caches.keys()) { const x = await caches.open(k); for (const r of await x.keys()) if (/wildbg/.test(r.url)) await x.delete(r); } });
  down = false; noProgram = true;
  await c.newPage().then(x => x.close());
  await p.evaluate(() => { const g = window.__bg.S.g; if (g.st.phase === 'over') document.querySelector('[data-act=again]').click(); });
  await p.reload(); await p.waitForFunction(() => window.__bg && window.__bg.S.g);
  const before = await expertMoves(p);
  for (let i = 0; i < 400 && !(await p.$('[data-act=ex-again]')); i++) { await step(p); await p.waitForTimeout(60); }
  ok(`${name}: it fails in a game: the page says so and nobody plays for it`, !!(await p.$('[data-act=ex-again]')) && await expertMoves(p) === before, { before, now: await expertMoves(p) });
  await p.mouse.click(5, 5); await p.waitForTimeout(300); await shot('failed-toast');
  ok(`${name}: put away, the message stays and can be tapped`, /Tap to try again/.test(await p.textContent('.toast').catch(() => '')));
  noProgram = false; await p.click('.toast');
  ok(`${name}: trying again goes on with the same game`, await play(p, 2, 40000));
  // a challenge game the Expert can't go on with is not the player's loss
  const forget = () => p.evaluate(async () => { for (const k of await caches.keys()) { const x = await caches.open(k); for (const r of await x.keys()) if (/wildbg/.test(r.url)) await x.delete(r); } });
  if (!(await p.$('[data-act=setup]'))) await p.click('[data-act=menu]');
  await p.click('[data-act=setup]');
  await p.waitForSelector('.pf-chal:visible'); await p.evaluate(() => window.Profile.setChallenge(true)); await p.click('[data-act=start]');
  await p.waitForFunction(() => window.__bg.S.g && window.Profile.isChallenge('g'));
  const losses = () => p.evaluate(() => window.Profile.stats().losses), had = await losses();
  await p.waitForTimeout(500); await forget(); noProgram = true; await p.reload(); await p.waitForFunction(() => window.__bg && window.__bg.S.g);
  for (let i = 0; i < 400 && !(await p.$('[data-act=ex-other]')); i++) { await step(p); await p.waitForTimeout(60); }
  const chal = await p.evaluate(() => window.Profile.isChallenge('g')); await p.click('[data-act=ex-other]'); await p.waitForTimeout(700);
  ok(`${name}: in a challenge game "another level" is free: no question, no loss`, chal && !(await p.$('.pf-dlg')) && await p.evaluate(() => !window.__bg.S.g && !window.Profile.openGame('g') && !window.Profile.log().some(g => g.c && g.r === 'a')) && await losses() === had, { chal, had, now: await losses() });
  // the message put away, or the page loaded again, and then the menu: still not a loss
  noProgram = false; await p.evaluate(() => window.Profile.setChallenge(true)); await p.click('[data-act=start]'); await p.waitForFunction(() => window.__bg.S.g && window.Profile.isChallenge('g'));
  const was = await losses(); await p.waitForTimeout(500); await forget(); noProgram = true;
  for (let again = 0; again < 2; again++) {
    // the message is put away first: a reload with it open can now and then step back out of the site (the kit's Back
    // steps, seen in version 12 too)
    if (again) { await p.mouse.click(5, 5); await p.waitForTimeout(700); }
    await p.reload(); await p.waitForFunction(() => window.__bg && window.__bg.S.g);
    for (let i = 0; i < 400 && !(await p.$('[data-act=ex-other]')); i++) { await step(p); await p.waitForTimeout(60); }
  }
  const open = await p.evaluate(() => { const o = window.Profile.openGame('g'); return !!(o && o.c); });
  await p.mouse.click(5, 5); await p.waitForTimeout(300); await p.click('[data-act=menu]'); await p.waitForTimeout(200); await p.click('.sheet [data-act=setup]'); await p.waitForTimeout(700);
  const asked2 = !!(await p.$('.pf-dlg')); if (asked2) { await p.click('.pf-dlg [data-a="1"]'); await p.waitForTimeout(700); }
  const end = { open, asked: asked2, was, now: await losses(), left: await p.evaluate(() => !!window.__bg.S.g || !!window.Profile.openGame('g')) };
  ok(`${name}: stuck, reloaded, put away, then the menu's New game in a challenge game: no question, no loss`, open && !asked2 && end.now === was && !end.left, end);
  // 7. the cube. The game on the table is put on a position of the sheet through the saved game, then the page loads it.
  noProgram = false; await p.evaluate(() => window.Profile.setChallenge(false)); await p.click('[data-act=start]'); await p.waitForFunction(() => window.__bg.S.g && window.__bg.S.g.st.cubeOpt);
  const put = async (r, to = {}) => { await p.waitForTimeout(700); await p.evaluate(([r, to]) => { const d = JSON.parse(localStorage.getItem('backgammon:v1')), st = d.g.st; Object.assign(st, { pos: { p: r.k.split('|').slice(0, 2).map(x => x.split(',').map(Number)) }, turn: r.q === 'double' ? r.s : 1 - r.s, phase: 'roll', dice: null, result: null, cube: { on: true, value: r.v, owner: r.o }, match: { to: 0, score: [0, 0], crawford: false } }, to); d.g.recorded = false; localStorage.setItem('backgammon:v1', JSON.stringify(d)); Storage.prototype.setItem = () => {}; location.reload(); }, [r, to]); await p.waitForTimeout(400); await p.waitForFunction(() => window.__bg && window.__bg.S.g); };
  const st = () => p.evaluate(() => { const s = window.__bg.S.g && window.__bg.S.g.st; return s && { phase: s.phase, turn: s.turn, v: s.cube.value, o: s.cube.owner, r: s.result && [s.result.winner, s.result.points, s.result.kind] }; });
  const until = (f, arg) => p.waitForFunction(f, arg, { timeout: 15000 }).then(() => true, () => false);
  const money = (q, s, a, o) => cubes.find(r => !r.m[0] && r.q === q && r.s === s && r.a === a && (o === undefined || r.o === o) && r.v === 1 );
  await put(money('take', 1, true)); await p.click('[data-act=double]'); await p.reload();   // away before it has answered
  ok(`${name}: you double, the page is loaded again, it takes as measured`, await until(() => { const s = window.__bg && window.__bg.S.g && window.__bg.S.g.st; return s && s.cube.value === 2 && s.cube.owner === 1 && s.phase === 'roll'; }), await st()); await p.waitForTimeout(500); await shot('cube-taken');
  await put(money('take', 1, false)); await p.click('[data-act=double]');
  ok(`${name}: you double, it drops as measured: one point`, await until(() => window.__bg.S.g.st.phase === 'over') && (await st()).r.join() === '0,1,dropped', await st());
  await put(money('double', 1, true, -1)); const offer = await until(() => window.__bg.S.g.st.phase === 'cube' && window.__bg.S.g.st.turn === 1); await p.waitForTimeout(400); await shot('cube-offer');
  const top = await p.evaluate(() => { const b = document.querySelector('[data-act=take]'), r = b.getBoundingClientRect(); return !b.disabled && r.bottom <= innerHeight && document.documentElement.scrollWidth <= innerWidth; });
  ok(`${name}: it doubles as measured, and Take and Drop are on the screen`, offer && top, await st());
  await p.reload(); await p.waitForFunction(() => window.__bg && window.__bg.S.g); const still = await st(); await p.click('[data-act=take]'); const mine = await st();
  ok(`${name}: its offer is still there after a reload; taken, the cube is yours and the game goes on`, still.phase === 'cube' && mine.v === 2 && mine.o === 0 && await play(p, 2, 40000), { still, mine });
  await put(money('double', 1, true, -1), { cube: { on: false, value: 1, owner: -1 }, match: { to: 3, score: [2, 1], crawford: true } });
  ok(`${name}: no double in the Crawford game`, await until(() => ['move', 'over'].includes(window.__bg.S.g.st.phase) || window.__bg.S.g.st.turn === 0) && (await st()).v === 1 && !(await p.evaluate(() => window.__bg.S.g.st.moves.slice(-3).some(m => m.t === 'double'))), await st());
  // it can't answer a double: the page says so, and trying again gets the answer
  await forget(); noProgram = true; await put(money('take', 1, true)); await p.click('[data-act=double]'); await p.waitForSelector('[data-act=ex-again]'); await p.waitForTimeout(500);
  const waits = await st(); noProgram = false; await p.click('[data-act=ex-again]');
  ok(`${name}: it can't load when you double: the game waits, and "Try again" gets its answer`, waits.phase === 'cube' && await until(() => window.__bg.S.g.st.cube.value === 2), { waits, now: await st() });
  ok(`${name}: fits, no page errors`, await fits() && !errs.length, errs);
  await b.close();
}
server.closeAllConnections(); server.close();
console.log(bad ? `FAILED ${bad}` : 'PASS'); process.exitCode = bad ? 1 : 0;
