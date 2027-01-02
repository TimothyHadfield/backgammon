/* The Expert level: the real program in js/expert/ on the answer sheet of the measured player, the board conversion,
   what it is told, and what happens when it fails. BG_EXPERT=<copy> tests another copy of js/expert.js.
   The program itself is only run where EXPERT_RUN=1 is set (GitHub) and in the browser test: see docs/wildbg-plan.md. */
const test = require('node:test'), assert = require('node:assert');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const R = require('../js/rules.js'), L = require('../js/levels.js');
const EX = require(process.env.BG_EXPERT || '../js/expert.js');
const sheet = JSON.parse(fs.readFileSync(path.join(__dirname, 'expert-positions.json'), 'utf8'));
const posOf = k => ({ p: k.split('|').slice(0, 2).map(x => x.split(',').map(Number)) });
const dir = path.join(__dirname, '../js/expert');

/** A pretend worker: answers with fn(message), or never. */
function pretend(fn) {
  const log = [];
  return { log, start: () => { const w = { terminate() { log.push('stopped'); }, postMessage(m) { log.push(m); const a = fn(m); if (a) setTimeout(() => w.onmessage({ data: Object.assign({ id: m.id }, a) })); } }; log.push('made'); return w; } };
}
const turn = sheet.find(r => r.a && r.d[0] !== r.d[1]);

test('the board survives the trip there and back, from both sides', () => {
  assert.ok(sheet.length > 200 && sheet.some(r => r.s === 0) && sheet.some(r => r.s === 1));
  for (const r of sheet) assert.equal(R.posKey(EX.fromWild(EX.toWild(posOf(r.k), r.s), r.s)), r.k);
  assert.ok(sheet.some(r => posOf(r.k).p[r.s][25] > 0) && sheet.some(r => posOf(r.k).p[1 - r.s][25] > 0), 'bar on both sides');
});
test('it is told the board and the roll just made, nothing else', async () => {
  const p = pretend(m => m.load ? {} : { best: EX.toWild(posOf(turn.a), turn.s) });
  const play = await EX.create(p.start).choose(posOf(turn.k), turn.s, turn.d[0], turn.d[1]);
  assert.equal(R.posKey(play.pos), turn.a);
  const asked = p.log.filter(m => m.id && !m.load);
  assert.equal(asked.length, 1);
  assert.deepEqual(Object.keys(asked[0]).sort(), ['d', 'id', 'w']);
  assert.deepEqual(asked[0].d, turn.d);
  assert.deepEqual(asked[0].w, EX.toWild(posOf(turn.k), turn.s));
});
test('a play our rules do not allow is refused, and the program is stopped', async () => {
  const p = pretend(m => m.load ? {} : { best: EX.toWild(posOf(turn.k), turn.s) });
  await assert.rejects(EX.create(p.start).choose(posOf(turn.k), turn.s, turn.d[0], turn.d[1]), /not legal/);
  assert.equal(p.log.at(-1), 'stopped');
});
test('a failed load is an error, and the next try starts afresh', async () => {
  let broken = true;
  const p = pretend(() => broken ? { error: 'no internet' } : { files: [] }), x = EX.create(p.start);
  await assert.rejects(x.load(), /no internet/);
  assert.equal(x.ready, false);
  broken = false; await x.load();
  assert.equal(x.ready, true);
  assert.equal(p.log.filter(m => m === 'made').length, 2);
});
test('loading: silence is an error, a slow download that goes on is not', async () => {
  const p = pretend(() => null), x = EX.create(p.start, 60);
  await assert.rejects(x.load(), /no answer/); assert.equal(x.ready, false); assert.equal(p.log.at(-1), 'stopped');
  let w; const slow = EX.create(() => { w = { terminate() {}, postMessage(m) { let n = 0; const t = setInterval(() => { if (n++ < 8) w.onmessage({ data: { id: m.id, more: true } }); else { clearInterval(t); w.onmessage({ data: { id: m.id, files: [] } }); } }, 20); } }; return w; }, 90);
  await slow.load(); assert.equal(slow.ready, true);
});
// ------------------------------------------------------------------ the doubling cube
const cubes = JSON.parse(fs.readFileSync(path.join(__dirname, 'expert-cube-positions.json'), 'utf8'));
const stateOf = r => ({ pos: posOf(r.k), turn: r.q === 'double' ? r.s : 1 - r.s, phase: r.q === 'double' ? 'roll' : 'cube', dice: null, cube: { on: true, value: r.v, owner: r.o }, match: { to: r.m[0], score: r.m.slice(1), crawford: false } });
const told = new Map(cubes.map(r => [EX.toWild(posOf(r.k), stateOf(r).turn).join(), r.c]));
const answer = c => ({ c: { should_double: c[0], should_take: c[1] }, p: { win: c[2], win_gammon: c[3], win_backgammon: c[4], lose_gammon: c[5], lose_backgammon: c[6] } });
const cubePlayer = () => { const p = pretend(m => m.load ? {} : answer(told.get(m.w.join()))); return { p, x: EX.create(p.start) }; };
test('cube: every decision is the measured player\'s, in money games and matches, redoubles and score rules included', async () => {
  const { x } = cubePlayer(), n = {};
  for (const r of cubes) { assert.equal(await x[r.q](stateOf(r), r.s), r.a, JSON.stringify(r)); const y = [r.q, r.o < 0 ? 'middle' : 'owned', r.a, r.m[0] ? 'match' : 'money'].join(' '); n[y] = (n[y] || 0) + 1; }
  for (const q of ['double middle true money', 'double middle false money', 'double owned true money', 'double owned false money', 'take middle true money', 'take middle false money', 'double middle true match', 'take owned true match', 'take owned false match']) assert.ok(n[q] >= 5, q + ': ' + n[q]);
  assert.ok(cubes.filter(r => r.q === 'double' && !r.m[0] && r.o === r.s && r.c[0] && !r.a).length >= 5, 'a first double would be right, a redouble not');
  assert.ok(cubes.some(r => r.q === 'double' && r.a && !r.c[0]) && cubes.some(r => r.q === 'double' && !r.a && r.c[0]), 'rows where our rules decide, not cube_info');
});
test('cube: it is told the board before the roll and nothing else', async () => {
  const { p, x } = cubePlayer(), r = cubes.find(q => q.q === 'double' && !q.m[0]), t = cubes.find(q => q.q === 'take' && !q.m[0]);
  await x.double(stateOf(r), r.s); await x.take(stateOf(t), t.s);
  const asked = p.log.filter(m => m.id && !m.load);
  assert.equal(asked.length, 2);
  asked.forEach((m, i) => { assert.deepEqual(Object.keys(m).sort(), ['cube', 'id', 'w']); const q = [r, t][i]; assert.deepEqual(m.w, EX.toWild(posOf(q.k), stateOf(q).turn)); });
});
test('cube: no double where the rules allow none or it cannot help, and no question asked', async () => {
  const r = cubes.find(q => q.q === 'double' && q.a && !q.m[0] && q.o < 0), { p, x } = cubePlayer(), m = (to, a, b) => ({ to, score: r.s ? [b, a] : [a, b], crawford: false });
  const no = { 'the other side owns it': { cube: { on: true, value: 2, owner: 1 - r.s } }, 'at 64': { cube: { on: true, value: 64, owner: r.s } }, 'after its roll': { phase: 'move', dice: [3, 1] }, 'not its turn': { turn: 1 - r.s },
    'Crawford game': { cube: { on: false, value: 1, owner: -1 }, match: Object.assign(m(3, 1, 2), { crawford: true }) }, 'dead cube': { match: m(5, 3, 2), cube: { on: true, value: 2, owner: r.s } } };
  for (const [name, change] of Object.entries(no)) assert.equal(await x.double(Object.assign(stateOf(r), change), r.s), false, name);
  assert.equal(await x.double(Object.assign(stateOf(r), { match: m(3, 1, 2) }), r.s), true, 'after Crawford: at once');
  assert.equal(await x.take(Object.assign(stateOf(r), { phase: 'cube', match: m(3, 2, 0) }), 1 - r.s), true, 'dropping would lose the match');
  assert.equal(p.log.length, 0);
});
test('cube: an answer that is not one is an error, not a decision', async () => {
  const r = cubes.find(q => q.q === 'double' && !q.m[0]);
  for (const bad of [{}, { c: {}, p: {} }, { c: { should_double: true, should_take: true }, p: { win: NaN } }]) { const p = pretend(m => m.load ? {} : bad); await assert.rejects(EX.create(p.start).double(stateOf(r), r.s)); assert.equal(p.log.at(-1), 'stopped'); }
});
test('a roll that cannot be played needs no program', async () => {
  const none = sheet.find(r => !r.a), p = pretend(() => null);
  assert.ok(none);
  assert.equal(await EX.create(p.start).choose(posOf(none.k), none.s, none.d[0], none.d[1]), null);
  assert.equal(p.log.length, 0);
});
test('levels: Expert is on top, the four others are untouched', () => {
  assert.deepEqual(L.LEVELS.map(l => l.name), ['Beginner', 'Easy', 'Medium', 'Hard', 'Expert']);
  assert.deepEqual(L.LEVELS.slice(0, 4).map(l => l.id), [1, 2, 3, 4]);
  const top = L.LEVELS[4], m = L.MEASURED.pairs['4v' + top.id];
  assert.equal(top.id, L.EXPERT);
  assert.equal(require('../js/ai.js').CFG[top.id], undefined, 'no level of ai.js may answer to Expert\'s number');
  assert.ok(m.w + m.l === m.games && Math.abs(m.w / m.games - m.score) < 0.001);
});
test('the files are the measured program, with its notices', () => {
  const sha = f => crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, f))).digest('hex');
  const sums = Object.fromEntries(fs.readFileSync(path.join(dir, 'SHA256SUMS'), 'utf8').trim().split(/\r?\n/).map(l => l.split(/\s+/).reverse()));
  const want = JSON.parse(fs.readFileSync(path.join(__dirname, 'wildbg-run.json'), 'utf8')).sha256['strong-raw'];
  assert.deepEqual(Object.keys(sums).sort(), fs.readdirSync(dir).filter(f => f !== 'SHA256SUMS').sort(), 'the list names every file here and no other');
  for (const f in sums) assert.equal(sha(f), sums[f], f);
  assert.equal(sha('wildbg_wasm_bg.wasm'), want);
  assert.ok(fs.readFileSync(path.join(__dirname, '../js/expert-worker.js'), 'utf8').includes(`FILES = '${want.slice(0, 8)}'`));
  assert.match(fs.readFileSync(path.join(__dirname, '../NOTICE'), 'utf8'), /Copyright \(c\) 2023 Carsten Wenderdel/);
});
test('the shipped program plays what the measured player played', { skip: !process.env.EXPERT_RUN && 'runs on GitHub and in the browser test' }, async () => {
  const m = await import(require('node:url').pathToFileURL(path.join(dir, 'wildbg_wasm.js')).href);
  m.initSync({ module: fs.readFileSync(path.join(dir, 'wildbg_wasm_bg.wasm')) });
  const net = new m.Wildbg();
  for (const r of sheet.filter(x => x.a)) {
    const best = Array.from(net.analyze(new Int8Array(EX.toWild(posOf(r.k), r.s)), r.d[0], r.d[1], false).moves[0].position);
    assert.equal(R.posKey(EX.match(posOf(r.k), r.s, r.d[0], r.d[1], best).pos), r.a);
  }
  for (const r of cubes) {
    const w = new Int8Array(EX.toWild(posOf(r.k), stateOf(r).turn)), c = net.cube_info(w), p = net.evaluate(w).probabilities;
    assert.deepEqual([c.should_double, c.should_take], r.c.slice(0, 2)); [p.win, p.win_gammon, p.win_backgammon, p.lose_gammon, p.lose_backgammon].forEach((v, i) => assert.ok(Math.abs(v - r.c[i + 2]) < 1e-6));
  }
});
