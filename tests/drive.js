/* Browser regression script: plays your side with real clicks on the board (tap a checker, tap where it goes,
   Hint on every third turn, Done), and reports what it saw. Loaded into the page by a headless browser:
     node ~/.claude/tools/phone-view.mjs <url> --eval "new Promise(function(r){var s=document.createElement('script');s.src='tests/drive.js';s.onload=function(){window.__drive(8).then(function(x){r(JSON.stringify(x))})};document.head.appendChild(s)})"
   Never part of the site itself (index.html does not load it). */
/* __end(): one checker left on your 2-point against a computer that has taken none off: roll, bear off, Done.
   The end card must say "You win" and "Gammon" (their 15 are all in their home board). */
window.__end = async function () {
  const b = window.__bg, S = b.S, sleep = ms => new Promise(r => setTimeout(r, ms));
  const click = el => el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  const q = s => document.querySelector(s);
  if (!S.g) click(q('[data-act=start]'));
  const a = new Array(26).fill(0), c = new Array(26).fill(0);
  a[0] = 14; a[2] = 1; c[6] = 5; c[5] = 5; c[4] = 5;
  Object.assign(S.g.st, { pos: { p: [a, c] }, turn: 0, phase: 'roll', dice: null });
  S.T = null;
  click(q('[data-tab=play]'));
  click(q('[data-act=roll]'));
  click(q('[data-k="2"]'));
  const tgt = !!q('svg.board .tgt');
  click(q('[data-k="off"]'));
  click(q('[data-act=done]'));
  await sleep(100);
  return { tgt, phase: S.g.st.phase, result: S.g.st.result, card: (q('.endcard') || {}).textContent || '' };
};
/* __hint(): waits for your turn, rolls, opens the Hint sheet and leaves it open (for a screenshot). */
window.__hint = async function () {
  const S = window.__bg.S, sleep = ms => new Promise(r => setTimeout(r, ms));
  const click = el => el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  const q = s => document.querySelector(s);
  if (!S.g) click(q('[data-act=start]'));
  for (let i = 0; i < 300; i++) {
    const st = S.g.st;
    if (st.turn === 0 && st.phase === 'roll') click(q('[data-act=roll]'));
    if (st.turn === 0 && S.g.st.phase === 'move' && S.T && S.T.need > 0) break;
    if (st.turn === 0 && S.g.st.phase === 'move' && S.T && S.T.need === 0) click(q('[data-act=done]'));
    await sleep(120);
  }
  click(q('[data-act=hint]'));
  await sleep(400);
  return [...document.querySelectorAll('[data-hint]')].map(x => x.textContent);
};
window.__drive = async function (turns) {
  const b = window.__bg, S = b.S, R = window.BgRules, sleep = ms => new Promise(r => setTimeout(r, ms));
  const click = el => el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  const q = s => document.querySelector(s);
  const out = { turns: 0, taps: 0, hints: 0, sawTargets: 0, sawShots: 0, sawCan: 0, errors: [] };
  if (!S.g) click(q('[data-act=start]'));
  for (let i = 0; i < 2000 && out.turns < (turns || 6); i++) {
    const st = S.g.st, T = S.T;
    if (st.phase === 'over') break;
    if (st.turn !== 0) { await sleep(150); continue; }
    if (st.phase === 'roll') { click(q('[data-act=roll]')); await sleep(30); continue; }
    if (document.querySelector('svg.board .shot')) out.sawShots++;
    if (T.steps.length === T.need) {
      const done = q('[data-act=done]');
      if (done.disabled) { out.errors.push('Done disabled with the turn complete'); break; }
      click(done); out.turns++; await sleep(30); continue;
    }
    if (out.turns % 3 === 2 && !T.steps.length) {
      click(q('[data-act=hint]'));
      const h = document.querySelectorAll('[data-hint]');
      if (!h.length) { out.errors.push('no hints'); break; }
      out.hints++; out.hintText = h[0].textContent;
      click(h[0]);
      if (S.T.steps.length !== S.T.need) { out.errors.push('hint did not fill the turn'); break; }
      continue;
    }
    const steps = R.legalSteps(T.pos, 0, T.left, T.need - T.steps.length, T.mustDie);
    if (!steps.length) { out.errors.push('no legal step but turn not complete'); break; }
    const s = steps[i % steps.length], before = T.steps.length;
    if (document.querySelector('svg.board .can')) out.sawCan++;
    if (S.sel !== s.from) click(q('[data-k="' + (s.from === 25 ? 'bar' : s.from) + '"]'));
    if (S.sel !== s.from) { out.errors.push('could not pick up ' + s.from); break; }
    if (document.querySelector('svg.board .tgt')) out.sawTargets++;
    click(q('[data-k="' + (s.to === 0 ? 'off' : s.to) + '"]'));
    out.taps++;
    if (S.T.steps.length !== before + 1) { out.errors.push('step ' + s.from + '/' + s.to + ' did not happen'); break; }
  }
  out.phase = S.g.st.phase; out.pips = [R.pips(S.g.st.pos, 0), R.pips(S.g.st.pos, 1)]; out.log = S.g.log.length; out.misses = S.g.misses.length;
  out.coach = (document.querySelector('.coach .msg') || {}).textContent || '';
  return out;
};
