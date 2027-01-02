/* Writes NOTICE: the licence texts of wildbg, of every Rust library linked into its web build, and of Rust's own
   standard library. Runs on GitHub in .github/workflows/expert-build.yml:
     node tools/make-notice.mjs <cargo metadata .json> <wildbg folder> <rust sysroot> <out file>
   Build-time-only libraries are left out. A library without a licence file stops the run unless it names a licence
   whose standard text another library here carries. */
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync, statSync } from 'node:fs';
import path from 'node:path';
const [, , metaFile, src, sysroot, out] = process.argv;
const meta = JSON.parse(readFileSync(metaFile, 'utf8'));
const pkgs = new Map(meta.packages.map(p => [p.id, p])), nodes = new Map(meta.resolve.nodes.map(n => [n.id, n]));
const isMacro = p => p.targets.some(t => t.kind.includes('proc-macro'));
const root = meta.packages.find(p => p.name === 'wildbg-wasm');
const seen = new Set();
(function walk(id) {
  if (seen.has(id)) return;
  seen.add(id);
  for (const d of nodes.get(id).deps) if (d.dep_kinds.some(k => k.kind === null) && !isMacro(pkgs.get(d.pkg))) walk(d.pkg);
})(root.id);
const libs = [...seen].map(id => pkgs.get(id)).filter(p => p.source).sort((a, b) => a.name.localeCompare(b.name));
const licFiles = dir => readdirSync(dir).filter(f => /^(licen[cs]e|copying|notice|copyright|unlicense)/i.test(f) && !/\.(rs|toml|html)$/i.test(f))
  .flatMap(f => statSync(path.join(dir, f)).isDirectory() ? readdirSync(path.join(dir, f)).map(x => f + '/' + x).filter(x => statSync(path.join(dir, x)).isFile()) : [f]);
const norm = s => s.replace(/\r/g, '').replace(/[ \t]+$/gm, '').trim();
// "MIT OR Apache-2.0" means our choice: MIT when it is offered, so only its text (with its copyright line) is needed
const pick = (p, files) => {
  const either = /MIT/.test(p.license || '') && !/\bAND\b/.test(p.license);
  const mit = files.filter(f => /mit/i.test(f));
  return either && mit.length ? mit.concat(files.filter(f => /^(notice|copyright)/i.test(f))) : files;
};
const texts = new Map(), none = [];
for (const p of libs) {
  const dir = path.dirname(p.manifest_path), files = existsSync(dir) ? pick(p, licFiles(dir)) : [];
  if (!files.length) { none.push(p); continue; }
  for (const f of files) {
    const t = norm(readFileSync(path.join(dir, f), 'utf8'));
    if (!texts.has(t)) texts.set(t, []);
    texts.get(t).push(`${p.name} ${p.version}`);
  }
}
const mpl = libs.filter(p => /MPL/.test(p.license || '') && !/MIT|Apache/.test(p.license)).map(p => `\n${p.name} ${p.version} is under the Mozilla Public License 2.0. It is used unchanged; its source is at ${p.repository || ''} and https://crates.io/crates/${p.name}/${p.version}\n`).join('');
const mitBody = norm(readFileSync(path.join(src, 'LICENSE-MIT'), 'utf8')).replace(/^[\s\S]*?(?=Permission is hereby granted)/, '');
const bar = '='.repeat(100);
let s = `NOTICE

Backgammon Lab's "Expert" computer (js/expert/wildbg_wasm.js and js/expert/wildbg_wasm_bg.wasm) is wildbg, a
backgammon program by Carsten Wenderdel, https://github.com/carsten-wenderdel/wildbg, used under the MIT licence.
Built from commit ${process.env.WILDBG}, with the nets of commit ${process.env.NETS}, by
.github/workflows/expert-build.yml. One change: the net is asked directly, without the one-roll look-ahead.
Everything else on the site is Backgammon Lab's own.

${bar}
wildbg
${bar}
${norm(readFileSync(path.join(src, 'LICENSE-MIT'), 'utf8'))}

The program also contains the following Rust libraries.
${mpl}`;
for (const [t, names] of texts) s += `\n${bar}\n${names.join(', ')}\n${bar}\n${t}\n`;
for (const p of none) {
  if (!/MIT/.test(p.license || '')) throw new Error(`no licence text for ${p.name} ${p.version} (${p.license})`);
  s += `\n${bar}\n${p.name} ${p.version} (no licence file in the library; it names ${p.license}; ${p.repository || ''})\n${bar}\nMIT License\n\nCopyright (c) ${(p.authors || []).join(', ') || 'the ' + p.name + ' authors'}\n\n${mitBody}\n`;
}
const doc = path.join(sysroot, 'share', 'doc');
const rustMit = existsSync(doc) ? readdirSync(doc, { recursive: true }).map(String).find(f => /LICENSE-MIT$/.test(f)) : null;
s += `\n${bar}\nRust standard library (MIT OR Apache-2.0), Copyright (c) The Rust Project Contributors, https://github.com/rust-lang/rust\n${bar}\n${rustMit ? norm(readFileSync(path.join(doc, rustMit), 'utf8')) : mitBody}\n`;
mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, s);
console.log(`${libs.length} libraries, ${texts.size} licence texts, ${none.length} without a file: ${none.map(p => `${p.name} (${p.license})`).join(', ')}`);
console.log(libs.map(p => `${p.name} ${p.version}: ${p.license}`).join('\n'));
