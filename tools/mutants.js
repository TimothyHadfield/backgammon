/* Breaks the rules and the odds in one place at a time and checks that the tests notice each one.
   Run: node tools/mutants.js      (copies js/ to a temp folder; nothing in the repo is changed) */
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const root = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bg-mut-'));
const MUTANTS = [
  ['rules.js', 'a point held by two is open', 'return op[25 - to] >= 2 ? -1 : to;', 'return op[25 - to] >= 3 ? -1 : to;'],
  ['rules.js', 'bar checkers need not enter first', 'if (me[25] > 0 && from !== 25) return -1;', ''],
  ['rules.js', 'bear off before all are home', 'if (!allHome(me)) return -1;', ''],
  ['rules.js', 'a bigger die bears off any checker', 'for (let i = from + 1; i <= 6; i++) if (me[i]) return -1;', ''],
  ['rules.js', 'the smaller die may be played when either fits', 'if (keep.some(l => l.steps[0].die === hi)) keep = keep.filter(l => l.steps[0].die === hi);', ''],
  ['rules.js', 'plays using fewer dice are kept', 'if (seq.length < maxLen) return;', ''],
  ['rules.js', 'a hit checker vanishes instead of going to the bar', 'op[25 - to] = 0; op[25]++; return true;', 'op[25 - to] = 0; return true;'],
  ['rules.js', 'every win is a single game', "if (l[0] > 0) return { winner: w, points: 1, kind: 'single' };", "if (l[0] >= 0) return { winner: w, points: 1, kind: 'single' };"],
  ['rules.js', 'backgammon counted from the outer board', 'for (let i = 19; i <= 24 && !deep; i++)', 'for (let i = 13; i <= 24 && !deep; i++)'],
  ['rules.js', 'doubles played twice', '})(4, 25);', '})(2, 25);'],
  ['rules.js', 'no Crawford game', '(a === 1 || b === 1) && a > 0 && b > 0) crawford = true;', '(a === 1 || b === 1) && a > 0 && b > 0) crawford = false;'],
  ['rules.js', 'lower opening die starts', 'st.turn = a > b ? 0 : 1;', 'st.turn = a < b ? 0 : 1;'],
  ['odds.js', 'non-doubles counted once', 'by[i] += r.n;', 'by[i] += 1;'],
  ['odds.js', 'entry chance not squared', 'n: 36 - (6 - open) * (6 - open)', 'n: 36 - (6 - open)'],
  ['expert.js', 'the board is not turned for the other side', 'op[25 - i];\n    w[25]', 'op[i];\n    w[25]'],
  ['expert.js', 'their checkers on the bar are not told', 'w[0] = -op[25]', 'w[0] = 0'],
  ['expert.js', 'an illegal answer is played as some other move', "if (!play) throw new Error('expert: its play is not legal here');", 'if (!play) return R.legalPlays(pos, side, d1, d2)[0];'],
  ['expert.js', 'after a failed load it never tries again', 'w = null; loading = null; ready = false; waiting.clear();', 'w = null; ready = false; waiting.clear();'],
  ['expert.js', 'it is told more than its roll', 'd: [d1, d2] }', 'd: [d1, d2], next: [1, 2] }'],
  ['expert.js', 'it is told another roll', 'd: [d1, d2] }', 'd: [d2, d2] }'],
  ['expert.js', 'cube: doubles as if it could redouble any time', 'st.cube.owner === side ? a.re : a.first', 'a.first'],
  ['expert.js', 'cube: first doubles by the redouble rule', 'st.cube.owner === side ? a.re : a.first', 'a.re'],
  ['expert.js', 'cube: asked from the wrong side', 'says(st.pos, 1 - side)', 'says(st.pos, side)'],
  ['expert.js', 'cube: takes everything', 'then(a => a.take)', 'then(() => true)'],
  ['expert.js', 'cube: gammons forgotten', 'w = p.win > 0 ? 1 + (p.win_gammon + p.win_backgammon) / p.win : 0', 'w = 1'],
  ['expert.js', 'cube: a dead cube is still turned', '|| covered(st.match, st.cube.value, side)', ''],
  ['expert.js', 'cube: no double at once after Crawford', 'if (onePoint(st.match, side)) return Promise.resolve(true);', ''],
  ['expert.js', 'cube: drops although that loses the match', 'if (covered(st.match, st.cube.value, 1 - side)) return Promise.resolve(true);', ''],
  ['expert.js', 'cube: doubles when the rules forbid it', '!R.canDouble(st, side) ||', ''],
  ['expert.js', 'cube: it is told a roll', 'cube: true }', 'cube: true, d: [1, 2] }'],
  ['expert.js', 'a stalled download waits for ever', "fail(new Error('expert: no answer')), ms)", '{}, ms)'],
  ['expert.js', 'a slow download counts as stalled', 'if (x) x.arm(); return;', 'return;'],
  ['odds.js', 'race forgets who is on roll', 'phi((b - a + 4) /', 'phi((b - a) /'],
];
let caught = 0;
for (const [file, name, from, to] of [['expert.js', 'nothing broken', '', ''], ...MUTANTS]) {
  for (const f of fs.readdirSync(path.join(root, 'js')).filter(f => f.endsWith('.js'))) fs.copyFileSync(path.join(root, 'js', f), path.join(tmp, f));
  const src = fs.readFileSync(path.join(tmp, file), 'utf8').replace(/\r\n/g, '\n');
  if (from && src.split(from).length !== 2) { console.log('SKIPPED (text not found once): ' + name); continue; }
  fs.writeFileSync(path.join(tmp, file), src.replace(from, to));
  const env = Object.assign({}, process.env, { BG_RULES: path.join(tmp, 'rules.js'), BG_ODDS: path.join(tmp, 'odds.js'), BG_EXPERT: path.join(tmp, 'expert.js') });
  const r = cp.spawnSync(process.execPath, ['--test', '--test-timeout=60000', '--test-name-pattern', '^(?!Kleinman)', path.join(root, 'tests', file.replace('.js', '.test.js'))], { env, encoding: 'utf8', timeout: 150000 });   // a fault that makes a test wait for ever is caught by the time limit
  const failed = r.status !== 0, late = /timed out after/.test(r.stdout || '') || (r.error && r.error.code === 'ETIMEDOUT');
  if (!from) { if (failed) { console.log('the tests fail with nothing broken'); process.exit(1); } continue; }
  if (failed) caught++;
  console.log((failed ? 'caught  ' : 'MISSED  ') + file + ': ' + name + (late ? '  (time limit)' : ''));
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(caught + ' of ' + MUTANTS.length + ' caught');
process.exit(caught === MUTANTS.length ? 0 : 1);
