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
});
