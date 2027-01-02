/* How long the Expert takes in Safari's engine and in Chrome: loading, and moves as the page asks for them.
     node tests/expert-time.mjs [chromium|webkit]
   Chrome's own slow-down does not reach workers, so GitHub runs this twice: as it is, and with the whole browser held to
   a quarter of one processor (expert-check.yml). "loop" is a fixed piece of work in a worker: it shows how slow it was. */
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
const pw = createRequire(join(homedir(), '.claude/tools/package.json'))('playwright'), ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
const server = createServer(async (q, r) => { let p = q.url.split('?')[0]; if (p === '/') p = '/index.html'; try { const d = await readFile(join(ROOT, p)); r.writeHead(200, { 'Content-Type': TYPES[extname(p)] || 'application/octet-stream' }); r.end(d); } catch (e) { r.writeHead(404); r.end(); } });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const cubes = JSON.parse(readFileSync(join(ROOT, 'tests/expert-cube-positions.json'), 'utf8'));
const rows = JSON.parse(readFileSync(join(ROOT, 'tests/expert-positions.json'), 'utf8')).filter(r => r.a);
for (const engine of process.argv[2] ? [process.argv[2]] : ['webkit', 'chromium']) {
  const b = await pw[engine].launch({ timeout: 120000 }), c = await b.newContext({ viewport: { width: 393, height: 659 }, serviceWorkers: 'block' }), p = await c.newPage();
  p.setDefaultTimeout(120000); await p.goto(`http://localhost:${server.address().port}/`, { timeout: 120000 }); await p.waitForFunction(() => window.BgExpert); await p.waitForTimeout(3000);
  const t = await p.evaluate(async ([rows, cubes]) => {
    const loop = await new Promise(ok => { const w = new Worker(URL.createObjectURL(new Blob(['const t=performance.now();let x=1;for(let i=0;i<3e8;i++)x=(Math.imul(x,31)+i)|0;postMessage([performance.now()-t,x])']))); w.onmessage = e => ok(Math.round(e.data[0])); });
    const x = BgExpert.create(() => new Worker('js/expert-worker.js?v=3', { type: 'module' })), t0 = performance.now(); await x.load(); const load = Math.round(performance.now() - t0), ms = [];
    for (const r of rows) { const q = r.k.split('|').map(s => s.split(',').map(Number)), t = performance.now(); await x.choose({ p: q }, r.s, r.d[0], r.d[1]); ms.push(performance.now() - t); }
    const cu = [];
    for (const r of cubes) { const turn = r.q === 'double' ? r.s : 1 - r.s, t = performance.now(); await x[r.q]({ pos: { p: r.k.split('|').slice(0, 2).map(s => s.split(',').map(Number)) }, turn, phase: r.q === 'double' ? 'roll' : 'cube', cube: { on: true, value: r.v, owner: r.o }, match: { to: r.m[0], score: r.m.slice(1) } }, r.s); cu.push(performance.now() - t); }
    return { cubes: cu.length, cubeMean: +(cu.reduce((a, b) => a + b, 0) / cu.length).toFixed(1), cubeWorst: Math.round(Math.max(...cu)), loop, load, moves: ms.length, first: Math.round(ms[0]), mean: +(ms.reduce((a, b) => a + b, 0) / ms.length).toFixed(1), worst: Math.round(Math.max(...ms)) };
  }, [rows, cubes]);
  const good = t.worst + t.cubeWorst < 2000; console.log((good ? 'ok   ' : 'FAIL ') + engine + ': ms, longest cube decision and move together under 2 s  ' + JSON.stringify(t)); if (!good) process.exitCode = 1;
  await b.close();
}
server.closeAllConnections(); server.close();
