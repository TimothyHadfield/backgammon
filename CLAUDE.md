# Backgammon Lab — project rules

Static site (GitHub Pages from `main` root, repo `TimothyHadfield/backgammon`, live https://timothyhadfield.github.io/backgammon/).
Traditional backgammon against measured computers, with the real odds shown while you play. Read `progress.md` first.

- **No build step.** Plain UMD scripts in `js/` shared by the browser and the node tests:
  `rules.js` (the rules, the only source of truth) · `odds.js` (pip counts, exact shot counts, race chance) ·
  `ai.js` (evaluation + search) · `levels.js` (levels + measured results) · `cube.js` (double / take judgement) ·
  `helper.js` (real-table helper: position editing, match score sheet) · `expert.js` + `expert-worker.js` (the Expert
  level: the built program in `js/expert/`, never edited, see `docs/wildbg-plan.md`) · `app.js` (the page).
  Bump together when any file changes: every `?v=N` in `index.html`, `data-version` on the pwa script tag,
  `VERSION` in `js/app.js` and `version.json`.
- **Shared kits are copies, never edited here:** `js/profile.js` + `css/profile.css` (game log, challenge games, stats;
  game name `backgammon`), `js/pwa.js` + `sw.js` (installable, offline, update prompt), `js/fx.js` (sounds),
  `tools/challenge-check.mjs`, `tools/pwa-check.mjs`, `tools/make-icons.mjs`. To update one, copy the kit's file over it.
- **Position:** `pos.p[side][i]` = that side's checkers on **its own** i-point (1–24), `[25]` = bar, `[0]` = borne off.
  A side's point i is the other side's point 25−i. Side 0 sits at the bottom (home board bottom right).
- **Dice are never rolled inside `rules.js` or `ai.js`:** the page rolls with `crypto.getRandomValues`, the arena with a seeded rng.
  The computer sees only what a player sees (the board and its own roll).
- Levels play by a fixed search depth, never by time, so they are equally strong on any device. Re-measure after any
  change to `ai.js`: `node tests/arena.mjs` (see its header), then copy the result into `MEASURED` in `js/levels.js`.
- Tests: `node --test tests/rules.test.js tests/odds.test.js tests/ai.test.js tests/cube.test.js tests/helper.test.js
  tests/expert.test.js` (61 tests, ~20 s), `node tests/expert-ui.mjs <shots dir>` (the Expert in a real page), or all of
  them on GitHub: push to the branch `expert-check`. And `node tools/mutants.js` (breaks the rules, odds and `expert.js` 33 ways and checks a test notices each).
  Browser checks (serve the folder first, take a browser slot): `node tests/challenge-ui.mjs <url> <shots dir>`
  (challenge games + one whole game by clicks), `node tools/pwa-check.mjs` (reads `tests/pwa-check.json`), and
  `tests/drive.js` through phone-view. Rules and sources: `docs/rules-check.md`. Strength and cube: `docs/ai-strength.md`.
- Re-measure the cube after any change to `cube.js`: `node tests/cube-arena.mjs` (see its header), then copy the
  result into `CUBE` in `js/levels.js`.
- Deploy = push to `main` (Pages serves the branch root). Confirm with `curl https://timothyhadfield.github.io/backgammon/version.json`.
- Rules text in the app is our own words; board, checkers and dice are our own SVG.
- Tim's global rules apply: $0, no permission prompts, explicit `git add` paths, nothing inside `.claude` folders.
