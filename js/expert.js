/* The "Expert" level: wildbg (see NOTICE), a trained net that scores the position after each legal play. Nothing of it
   is loaded until the level is picked. It runs in js/expert-worker.js and is handed the board and the roll just made,
   nothing else; the play it names must be one of our own legal plays (js/rules.js), anything else counts as a failure.
   It never falls back to another level: a failure is an error the page shows.

   Our board:  pos.p[side][i] = that side's checkers on its own point i, [25] = bar, [0] = borne off.
   wildbg's:   26 numbers seen by the side to move: 1..24 = its points (+ its checkers, - the other side's),
               25 = its bar (+), 0 = the other side's bar (-). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./rules.js'));
  else root.BgExpert = factory(root.BgRules);
})(typeof self !== 'undefined' ? self : this, function (R) {
  'use strict';
  const MOVE_MS = 15000;                            // no answer after this long = broken (a move takes a few ms)
  const QUIET_MS = 20000;                           // loading: not a byte for this long = broken (a slow download may take its time)
  const WORKER = 'js/expert-worker.js?v=2';

  function toWild(pos, side) {
    const me = pos.p[side], op = pos.p[1 - side], w = new Array(26);
    for (let i = 1; i <= 24; i++) w[i] = me[i] - op[25 - i];
    w[25] = me[25]; w[0] = -op[25];
    return w;
  }
  function fromWild(w, side) {
    const me = new Array(26).fill(0), op = new Array(26).fill(0);
    for (let i = 1; i <= 24; i++) { if (w[i] > 0) me[i] = w[i]; else if (w[i] < 0) op[25 - i] = -w[i]; }
    me[25] = w[25]; op[25] = -w[0];
    const off = a => 15 - a.reduce((s, n) => s + n, 0);
    me[0] = off(me); op[0] = off(op);
    return { p: side === 0 ? [me, op] : [op, me] };
  }
  /** Our own legal play that reaches the position the net liked best. */
  function match(pos, side, d1, d2, best) {
    const key = R.posKey(fromWild(best, side)), play = R.legalPlays(pos, side, d1, d2).find(p => R.posKey(p.pos) === key);
    if (!play) throw new Error('expert: its play is not legal here');
    return play;
  }

  /** start() makes the worker (tests hand in a pretend one). */
  function create(start, quiet) {
    let w = null, loading = null, ready = false, seq = 0;
    const waiting = new Map();
    function fail(err) {                            // everything waiting fails; the next load() starts afresh
      const all = [...waiting.values()];
      if (w) w.terminate();
      w = null; loading = null; ready = false; waiting.clear();
      all.forEach(x => { clearTimeout(x.timer); x.rej(err); });
    }
    function ask(msg, ms) {
      return new Promise((res, rej) => {
        const id = ++seq;
        const x = { res, rej, arm() { clearTimeout(x.timer); x.timer = setTimeout(() => fail(new Error('expert: no answer')), ms); } };
        x.arm(); waiting.set(id, x);
        w.postMessage(Object.assign({ id }, msg));
      });
    }
    function load() {
      if (loading) return loading;
      try {
        w = start();
        w.onmessage = e => {
          const d = e.data || {}, x = waiting.get(d.id);
          if (d.error) return fail(new Error(d.error));
          if (d.more) { if (x) x.arm(); return; }                // still loading
          if (x) { waiting.delete(d.id); clearTimeout(x.timer); x.res(d); }
        };
        w.onerror = e => { if (e && e.preventDefault) e.preventDefault(); fail(new Error('expert: ' + (e && e.message || 'worker'))); };
      } catch (e) { w = null; return Promise.reject(e); }
      loading = ask({ load: true }, quiet || QUIET_MS).then(d => { ready = true; return d; });
      return loading;
    }
    /** One of R.legalPlays(pos, side, d1, d2), or null when the roll cannot be played. */
    function choose(pos, side, d1, d2) {
      if (!R.legalPlays(pos, side, d1, d2).length) return Promise.resolve(null);
      return load().then(() => ask({ w: toWild(pos, side), d: [d1, d2] }, MOVE_MS)).then(a => {
        try { return match(pos, side, d1, d2, a.best); } catch (e) { fail(e); throw e; }
      });
    }
    return { load, choose, get ready() { return ready; } };
  }

  const page = typeof window !== 'undefined' ? create(() => new Worker(WORKER, { type: 'module' })) : null;
  /** Load it, and ask the offline worker (sw.js) to keep its files, so the level also works without internet. */
  function load() {
    return page.load().then(d => {
      try { if (d.files && navigator.serviceWorker) navigator.serviceWorker.ready.then(r => { if (r.active) r.active.postMessage({ type: 'pwa:cache', urls: d.files }); }); } catch (e) { /* online play goes on */ }
      d.files = null;
    });
  }
  return { toWild, fromWild, match, create, load, choose: (...a) => page.choose(...a), ready: () => !!page && page.ready };
});
