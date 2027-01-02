/* Does wildbg run in a real web page? Experiment only, for GitHub Actions: see docs/wildbg-plan.md.
     node tests/wildbg-page.mjs <positions.json> <playwright dir> <wasm-pack web folder...>
   Serves each folder, opens a page in Chromium and in WebKit (Safari's engine) and times the same turns in both,
   inside a Web Worker, as the site would do it. */
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const [, , posFile, pwDir, ...dirs] = process.argv;
const pw = createRequire(path.resolve(pwDir, 'x.js'))('playwright');
const WORKER = `import init, { Wildbg } from '/pkg/wildbg_wasm.js';
onmessage = async e => { try {
  const t0 = performance.now(); await init(); const g = new Wildbg(); const load = performance.now() - t0;
  const ms = [], best = [];
  for (const t of e.data) { const s = performance.now(); const r = g.analyze(new Int8Array(t.w), t.a, t.b, false); ms.push(performance.now() - s); best.push(r.moves[0].position.join()); }
  postMessage({ load, ms, best });
} catch (x) { postMessage({ error: String(x) }); } };`;
let dir = '';
const server = createServer((q, s) => {
  const name = q.url.split('?')[0];
  if (name === '/') return s.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><title>t</title>');
  if (name === '/w.js') return s.writeHead(200, { 'content-type': 'text/javascript' }).end(WORKER);
  const ok = { '/pkg/wildbg_wasm.js': 'text/javascript', '/pkg/wildbg_wasm_bg.wasm': 'application/wasm' }[name];
  if (!ok) return s.writeHead(404).end();
  s.writeHead(200, { 'content-type': ok }).end(readFileSync(path.join(dir, path.basename(name))));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`, turns = JSON.parse(readFileSync(posFile, 'utf8'));
for (dir of dirs) {
  const best = [];
  for (const kind of ['chromium', 'webkit']) {
    const b = await pw[kind].launch(), page = await b.newPage();
    await page.goto(url);
    const r = await page.evaluate(ts => new Promise((ok, no) => {
      const w = new Worker('/w.js', { type: 'module' });
      w.onmessage = e => ok(e.data); w.onerror = e => no(new Error('worker: ' + e.message)); w.postMessage(ts);
    }), turns);
    await b.close();
    if (r.error) { console.log(`${path.basename(dir)} ${kind}: FAILED ${r.error}`); process.exitCode = 1; continue; }
    const s = r.ms.slice().sort((x, y) => x - y);
    best.push(r.best.join(';'));
    console.log(`${path.basename(dir)} ${kind}: load ${r.load.toFixed(0)} ms, ${s.length} turns, mean ${(s.reduce((x, y) => x + y, 0) / s.length).toFixed(1)} ms, 95% under ${s[Math.floor(0.95 * s.length)].toFixed(1)}, worst ${s[s.length - 1].toFixed(1)}`);
  }
  if (best.length === 2) console.log(`${path.basename(dir)}: same best play in both browsers on every turn: ${best[0] === best[1]}`);
}
server.close();
