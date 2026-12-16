# Backgammon Lab — project rules

Static site (GitHub Pages from `main` root, repo `TimothyHadfield/backgammon`, live https://timothyhadfield.github.io/backgammon/).
Traditional backgammon against measured computers, with the real odds shown while you play. Read `progress.md` first.

- **No build step.** Plain UMD scripts in `js/` shared by the browser and the node tests:
  `rules.js` (the rules, the only source of truth) · `odds.js` (pip counts, exact shot counts, race chance) ·
  `ai.js` (evaluation + search) · `levels.js` (levels + measured results) · `app.js` (the page).
  Bump `?v=N` on the script tags in `index.html` and `VERSION` in `js/app.js` when a JS file changes.
- **Position:** `pos.p[side][i]` = that side's checkers on **its own** i-point (1–24), `[25]` = bar, `[0]` = borne off.
  A side's point i is the other side's point 25−i. Side 0 sits at the bottom (home board bottom right).
- **Dice are never rolled inside `rules.js` or `ai.js`:** the page rolls with `crypto.getRandomValues`, the arena with a seeded rng.
  The computer sees only what a player sees (the board and its own roll).
- Levels play by a fixed search depth, never by time, so they are equally strong on any device. Re-measure after any
  change to `ai.js`: `node tests/arena.mjs` (see its header), then copy the result into `MEASURED` in `js/levels.js`.
- Tests: `node --test tests/rules.test.js tests/odds.test.js tests/ai.test.js` (~15 s), and `node tools/mutants.js`
  (breaks the rules and odds 15 ways and checks a test notices each). Browser check: `tests/drive.js` through
  phone-view (its header has the command). Rules and sources: `docs/rules-check.md`. Strength: `docs/ai-strength.md`.
- Deploy = push to `main` (Pages serves the branch root). Confirm with `curl https://timothyhadfield.github.io/backgammon/version.json`.
- Rules text in the app is our own words; board, checkers and dice are our own SVG.
- Tim's global rules apply: $0, no permission prompts, explicit `git add` paths, nothing inside `.claude` folders.
