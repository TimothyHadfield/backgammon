/* Runs the Expert's program (js/expert/, see NOTICE) away from the page. js/expert.js sends {id, load} once, then
   {id, w, d}: the board seen by the side to move and the roll it has to play; the answer is {id, best}: the board after
   the best play. {id, w, cube} asks about the doubling cube before a roll: {id, c, p} = cube_info and the chances. The addresses are put together here so that sw.js does not find them: the program is 5 MB and must not
   be fetched for people who never pick this level. FILES = the first letters of the program's checksum; change it with it. */
const FILES = 'e37c662d';
const at = name => new URL('./expert/' + name + '?v=' + FILES, self.location.href).href;
const code = at('wildbg_wasm' + '.js'), program = at('wildbg_wasm_bg' + '.wasm');
let net = null;
/** The program, piece by piece: every piece tells the page that the download is still going. */
async function get(url, more) {
  const res = await fetch(url), parts = [];
  if (!res.ok) throw new Error('expert: file ' + res.status);
  const r = res.body.getReader();
  for (;;) { const p = await r.read(); if (p.done) break; parts.push(p.value); more(); }
  return new Blob(parts).arrayBuffer();
}
async function load(more) {
  const m = await import(code);
  more();
  await m.default({ module_or_path: await get(program, more) });
  net = new m.Wildbg();
}
self.onmessage = async e => {
  const q = e.data;
  try {
    if (q.load) { if (!net) await load(() => self.postMessage({ id: q.id, more: true })); self.postMessage({ id: q.id, files: [self.location.href, code, program] }); return; }
    if (q.cube) { const w = new Int8Array(q.w); self.postMessage({ id: q.id, c: net.cube_info(w), p: net.evaluate(w).probabilities }); return; }
    const plays = net.analyze(new Int8Array(q.w), q.d[0], q.d[1], false).moves;   // best first
    self.postMessage({ id: q.id, best: Array.from(plays[0].position) });
  } catch (err) { self.postMessage({ id: q.id, error: String(err && err.message || err) }); }
};
