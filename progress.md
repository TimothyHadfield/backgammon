# Backgammon Lab — progress

## START HERE
- **Live:** https://timothyhadfield.github.io/backgammon/ · repo `TimothyHadfield/backgammon` · Pages from `main` root (legacy build, no workflow).
- **State (2026-12-15, v2):** first build by one builder in the "new game sites" wave. Steps 1–3 of the brief are live;
  steps 4–7 are not on the page (list below). Version stamp: Settings, bottom line ("Backgammon Lab v2").
- Tim's words and the prior art: `direction.md`. Project rules: `CLAUDE.md`. Rules and their tests: `docs/rules-check.md`.
  Computers: `docs/ai-strength.md`.

## What is built
- **Rules** (`js/rules.js`): movement, hitting, the bar, bearing off, both dice / the larger die, doubles, gammon and
  backgammon, opening roll; also the doubling cube, match score and the Crawford rule (in the rules and tested, **not on the page**).
- **Play screen** (`js/app.js`, board in SVG): vs computer or two players on one screen; tap a checker then where it
  goes (legal targets shown, several dice in one tap), Undo inside the turn, Done / Pass, dice from `crypto.getRandomValues`.
  Phone: board full width, players above and below, odds line, actions. Laptop (900 px+): board left, Live odds table and move list right.
- **Live odds** (`js/odds.js`, switch in Settings): pip counts and lead; a red number on each of your blots = how many of
  the 36 rolls can hit it (counted by playing all 21 rolls through the rules); chance to enter from the bar; in a pure race
  the win chance by **Kleinman's formula** (an estimate, source in the file header; measured against 2,000 played-out races each:
  46.1% vs 47.0% and 74.6% vs 76.5%).
- **Hint**: the three best plays for the roll by Hard's judgement, each with a short reason and win chance; tap to put it on the board.
- **After each of your moves** vs the computer: equity lost against Hard's best (laptop odds table), and the end card
  lists your three biggest misses of the game. This is the only "study" piece so far.
- **Computers** (`js/ai.js`, `js/levels.js`): Beginner, Easy, Medium (hand-built evaluation), Hard (1-ply). Measured in
  `tests/arena.mjs`, whole games, paired dice: Easy beats Beginner 88.4% (4,000 games, +1.35 pts/game); Medium beats Easy
  77.7% (4,000, +0.78); Medium beats Beginner 95.1% (2,000); **Hard beats Medium 57.2% ±4.0 (600, +0.16)**.
  A 2-ply search exists in `ai.js` (id 5) but beat Hard only 52.4% of 500 games (interval includes 50%), so it is **not** offered as a level.

## How it was verified (2026-12-15)
- `node --test tests/rules.test.js tests/odds.test.js tests/ai.test.js`: 17 + 7 + 8 pass.
- `node tools/mutants.js`: 15 of 15 broken copies of rules.js / odds.js make a test fail (that is how each rules and odds test was seen failing).
- Live page, Safari's engine at 393x659 and at laptop size 1440x900 via phone-view with `tests/drive.js` (real clicks: pick up,
  targets, Hint, Done, 6 turns; a forced bear-off to the end card with "Gammon · 2 points"): no errors, no page scroll, no sideways overflow.

## NOT verified
- A real iPhone (notch, Safari toolbar, real fingers). Only Safari's engine at iPhone size.
- A whole game played to the end by hand in the browser (the arena plays whole games through the same rules; the page was driven for 6–9 turns plus a forced ending).
- Two-players mode beyond 6 turns (3 a side, driven on the live page at 393 px: both sides could pick up, move and finish).
- Hard's real strength: no reference program here (GNU Backgammon, pubeval), so "Hard" is only "the best of ours".
- Speed of Hard on a real phone (14 ms a move on the laptop).
- Sources are named from memory in the docs, not re-opened.

## Not built (cut for time, in the order to build next)
1. Doubling cube option, match to N points, Crawford on the page (rules are done and tested; the computer has no cube judgement yet).
2. Study tab (a move-by-move review; today only the end card's three biggest misses).
3. Real-table helper: set up a position, get pips and shot counts (the odds code takes any position already).
4. Game log + challenge games (`_profile` kit), installable app + offline (`_pwa` kit), sounds (`_fx`), online rooms (`_online`). None of the shared kits is wired in.
5. Stronger top level: small trained network on GitHub Actions, checked against pubeval; exact bear-off table (see `docs/ai-strength.md` §6).

## Decisions waiting for Tim (defaults are what is live)
1. Name: "Backgammon Lab" (like Checkers Lab). OK?
2. You play the light checkers from the bottom, home board bottom right, and press Roll each turn. Keep, or roll automatically?
3. Top level is called "Hard" (there is no "Expert" because the deeper search did not measure stronger). Keep four levels until a stronger one is proven?
4. Board look: walnut frame, tan surface, brown and cream points (drawn to match Checkers). Keep?
5. Update check is a plain version file (toast "New version ready"); the home-screen app kit is not wired yet. Add it next?

## Standing instructions
- Match the look of the other game sites (Checkers is the reference). Shared kits are copied in unchanged, never edited here.
- Only measured numbers go on the page. Re-measure after any change to `js/ai.js`.

## Traps
- Never roll dice inside `rules.js` / `ai.js`.
- `node --test tests/` would also pick up `arena.mjs` and `drive.js`: name the three test files.
- `tests/drive.js` is a browser script (loaded by phone-view's `--eval`), not a node test. The page exposes `window.__bg` for it.
- Bump `VERSION` in `js/app.js`, `version.json` and the `?v=` on the script tag together, or the update toast never shows.
- A point number means "that side's own point"; side 1's point i is drawn at side 0's 25 − i.

## Rejected
- "Expert" = 2-ply on the hand-built evaluation: measured, not stronger than Hard (500 games). Don't offer it until a better evaluation exists.
