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
  ['odds.js', 'race forgets who is on roll', 'phi((b - a + 4) /', 'phi((b - a) /'],
];
let caught = 0;
for (const [file, name, from, to] of MUTANTS) {
  for (const f of fs.readdirSync(path.join(root, 'js')).filter(f => f.endsWith('.js'))) fs.copyFileSync(path.join(root, 'js', f), path.join(tmp, f));
  const src = fs.readFileSync(path.join(tmp, file), 'utf8');
  if (src.split(from).length !== 2) { console.log('SKIPPED (text not found once): ' + name); continue; }
  fs.writeFileSync(path.join(tmp, file), src.replace(from, to));
  const env = Object.assign({}, process.env, { BG_RULES: path.join(tmp, 'rules.js'), BG_ODDS: path.join(tmp, 'odds.js') });
  const r = cp.spawnSync(process.execPath, ['--test', '--test-name-pattern', '^(?!Kleinman)', path.join(root, 'tests', file === 'rules.js' ? 'rules.test.js' : 'odds.test.js')], { env, encoding: 'utf8' });
  const failed = r.status !== 0;
  if (failed) caught++;
  console.log((failed ? 'caught  ' : 'MISSED  ') + file + ': ' + name);
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(caught + ' of ' + MUTANTS.length + ' caught');
process.exit(caught === MUTANTS.length ? 0 : 1);
