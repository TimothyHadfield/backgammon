// The phone's Back with the rules, the menu or My stats open, and messages never on the buttons:
// node tests/back-ui.mjs [shotDir]   (needs a browser slot; ROOT=<folder> tests another copy)
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { check } from '../tools/back-check.mjs';
const noThanks = async p => { const no = p.getByText('No thanks', { exact: true }); if (await no.isVisible().catch(() => false)) await no.click(); };

await check({
  dir: process.env.ROOT || join(dirname(fileURLToPath(import.meta.url)), '..'), shots: process.argv[2], ready: noThanks,
  layers: {
    'My stats': { open: p => p.locator('[data-me]:visible').first().click(), shown: '.pf-panel', close: '.pf-x' },
    Rules: { open: p => p.locator('[data-help="rules"]:visible').first().click(), shown: '.sheet', close: '.sheet [data-act="close"]' },
  },
  more: async (p, ok, name, { back }) => {
    await p.locator('[data-act="start"]').click(); await p.waitForSelector('.toast'); await p.waitForTimeout(350);
    // the opening message against every button under the board
    const hit = await p.evaluate(() => { const t = document.querySelector('.toast').getBoundingClientRect(); return { toast: [t.left, t.top, t.right, t.bottom].map(Math.round), top: t.top >= 0, on: [...document.querySelectorAll('.acts button')].filter(b => { const r = b.getBoundingClientRect(); return r.width && t.left < r.right && t.right > r.left && t.top < r.bottom && t.bottom > r.top; }).map(b => b.textContent.trim()) }; });
    ok('the opening message covers no button', hit.top && !hit.on.length, hit);
    if (process.argv[2]) await p.screenshot({ path: `${process.argv[2]}/toast-${name}.png` });
    await p.click('[data-act="menu"]'); await p.waitForTimeout(150); await p.click('.sheet [data-help="rules"]'); await p.waitForTimeout(200);
    await back(); const s = await p.evaluate(() => ({ path: location.pathname, sheets: document.querySelectorAll('.sheet').length, game: !!__bg.S.g }));
    ok('menu, then rules: one Back goes back to the game', s.path === '/game/' && !s.sheets && s.game, s);
  },
});
