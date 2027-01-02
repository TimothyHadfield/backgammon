# Backgammon Lab — progress

## START HERE
- **Live:** https://timothyhadfield.github.io/backgammon/ · repo `TimothyHadfield/backgammon` · Pages from `main` root (legacy build, no workflow).
- **2027-01-02, v14: the doubling cube works with Expert too**, in single games and matches, decided by wildbg's own cube
  judgement (+0.56 points a game against `js/cube.js`, 100,000 deals: `docs/expert-cube-plan.md`). The other levels' cube is
  unchanged. Known, not fixed, older than this: reloading while the "could not load" message is open can now and then step
  back out of the site (the shared kit's Back steps).
- **2027-01-02, v13:** while the Expert can't load, leaving the game is never a loss, also from the menu, after putting the
  message away or after a reload (`exLost`, `quitFree()` in `js/app.js`; before, a challenge game counted as lost). Reasoned,
  not tested: after a site update the Expert may need one more visit with internet before it works offline again.
- **2027-01-02, v12: a fifth level, "Expert", above Hard.** It is wildbg
  (`docs/wildbg-plan.md`, "On the site"), 67.6% against Hard over 40,000 games. Loaded (5.3 MB) only when picked; then kept
  for offline play until the next build. If it can't load, the page says so and waits. Beginner to Hard, the hints, the
  Study tab and the cube are unchanged. Level id 6, because 5 is the unused 2-ply search of `ai.js`. (The cube was greyed
  out with Expert until v14.)
  Wording that had to change: the Study "?" no longer calls Hard the best computer. Checks: `expert-check.yml`.
- **2027-01-01, v11:** kits only, files swapped: profile 2.5.2, fx 1.0.4. Nothing in the game changed.
- **2026-12-30, v8:** profile kit 2.4.2, files swapped only (games between friends aren't wired here, so that part stays off).
- **2026-12-30, v6 (new-user test):** a message (`toast`) never lies on the buttons: when it would, it sits just above
  `.acts` (laptop: it covered Roll). The phone's Back closes the rules, the menu and My stats (profile kit 2.3.0,
  `Profile.backStep` in `sheet`/`closeSheet`). Test: `node tests/back-ui.mjs` (WebKit phone + Chrome laptop).
- **State (2026-12-15, v4):** second builder pass ("kits" wave). Everything in "What is built" is live. Version stamp:
  Settings, bottom line ("Backgammon Lab v4"), and `version.json`. v3 = commit `f416653` (the features), v4 = the commit
  after it (sources corrected in the docs, laptop board size on the Table and Study tabs, these notes).
- Tim's words and the prior art: `direction.md`. Project rules: `CLAUDE.md`. Rules and their tests: `docs/rules-check.md`.
  Computers and the cube: `docs/ai-strength.md` (§3 sources, §7 doubling cube).

## What is built
- **Rules** (`js/rules.js`, unchanged in v3/v4): movement, hitting, the bar, bearing off, both dice / the larger die, doubles,
  gammon and backgammon, opening roll, doubling cube, match score, Crawford rule.
- **Play screen** (`js/app.js`, board in SVG): vs computer or two players on one screen; tap a checker then where it
  goes, Undo inside the turn, Done / Pass, dice from `crypto.getRandomValues`. Phone: board full width. Laptop (900 px+):
  board left, Live odds table and move list right.
- **Match play and the cube (v3):** first screen has "Play to" (One game / 3 / 5 / 7 points) and a "Doubling cube" switch
  (off by default) with a "?". The cube is drawn on the board, Double / Take / Drop buttons, Crawford game marked with a
  chip, match score chips on the player rows, "Next game" on the end card until the match is over.
- **Cube judgement** (`js/cube.js`, one judgement shared by every level): doubles at 0.68 (first) / 0.72 (redouble) of
  Hard's equity, not when too good (1.0) or within 0.12 of a dead cube; takes down to −0.55 in a race and −0.95 with
  contact. Measured in `tests/cube-arena.mjs` (money games, paired dice, seed 1): cube vs no-cube **+0.335 pts/game**
  (4,000 games, 0.320–0.350) at Medium and **+0.313** (300 games, 0.247–0.379) at Hard; vs an always-taker +0.127 (4,000).
  The first take rule (−0.55 everywhere) lost 0.081 a game to an always-taker, which is why the take line is split.
- **Live odds** (`js/odds.js`): pips and lead, red number on each blot = rolls of 36 that hit it, entry chance, race chance by
  Kleinman's formula. **Hint**: three best plays by Hard's judgement.
- **Real-table helper (v3, "Table" tab, also a button on the first screen):** Position (tap Light / Dark / Erase onto any
  point or the bar, Start / Clear, who is on roll; shows both pip counts, the lead, race estimate, each blot's hit chance
  out of 36, checkers off) and Score keeper (two names, match to N, cube value, tap who won and how; marks the Crawford
  game; one-step undo of the last game). Pure logic in `js/helper.js`. Saved in `backgammon:v1` under `tb`.
- **Study tab (v3):** after a game vs the computer, every move of yours with a choice, worst first, with the position
  before, your move and Hard's move on a board. The end card has "Study this game".
- **Game log + challenge games (v3, `_profile` kit copied unchanged):** game name `backgammon`; begin / recordResult /
  settle wired; challenge switch on the first screen; in a challenge game Hint and Live odds are off, quitting is a loss.
  A match is one record (points for and against); a single game is one record. "My stats" on the first screen and in Settings.
- **2026-12-30: game-pwa kit 1.5.0** (build 5): the "New version" check no longer fires on a deploy that didn't happen. A newer server date is only a hint now; the live files must really differ (`js/pwa.js`, `sw.js`, `tools/pwa-check.mjs` copied unchanged).
- **Installable + offline (v3, `_pwa` kit copied unchanged):** manifest, icons (drawn by `tools/make-icons.mjs`), service
  worker, the family update prompt (the old plain version toast is gone).
- **Sounds (v3, `_fx` kit copied unchanged):** dice, checker, hit, win / lose; switches in Settings.
- **Computers** (`js/ai.js`, `js/levels.js`, unchanged): Beginner, Easy, Medium, Hard. Easy beats Beginner 88.4% (4,000);
  Medium beats Easy 77.7% (4,000); **Hard beats Medium 57.2% ±4.0 (600)**. 2-ply (id 5) is not offered (52.4% of 500).

## How it was verified (2026-12-15)
- `node --test tests/rules.test.js tests/odds.test.js tests/ai.test.js tests/cube.test.js tests/helper.test.js`:
  **53 pass** (17 + 7 + 8 + 13 + 8), on the v4 tree.
- `node tools/mutants.js`: 15 of 15 broken copies of rules.js / odds.js caught (v4 tree).
- New tests seen failing first: cube tests against 12 broken copies of cube.js (`BG_CUBE=<path>`), helper tests against
  9 broken copies of helper.js (`BG_HELPER=<path>`); each broken copy fails at least one test.
- `node tests/challenge-ui.mjs <url> <shots dir>` (drives the kit's `tools/challenge-check.mjs`; Safari's engine at 393
  and Chromium at 1280): all checks ok on the local v3 build, including one whole game vs Beginner played to the end
  card by real clicks and recorded once. See chat.md for the live run.
- `node tools/pwa-check.mjs` (local, Safari's engine): 18 of 18 (offline play, update pill, safe-point reload).
- Screenshots looked at, 393x659 and 1440x900: first screen, game in progress, cube game, Table (Position and Score
  keeper), Study, Settings, stats panel. No sideways overflow, no page scroll on the play screens.
- Sources: each one in `docs/ai-strength.md` §3 was opened and read on 2026-12-15; three statements were corrected there.

## NOT verified
- A real iPhone (notch, Safari toolbar, real fingers); the installed home-screen app; sounds by ear.
- Cube in **match** play in the arena (only money games were measured); the cube at Beginner and Easy (measured at
  Medium and Hard only).
- A whole match to N points played through on the page; the Take / Drop buttons when the **computer** doubles, and the
  cube flow in two-player mode, were not driven by clicks (the rules behind them are tested).
- Hard's real strength: still no reference program (GNU Backgammon, pubeval).
- `docs/rules-check.md` still names its sources from memory (only ai-strength.md and the "?" texts were re-opened).
- `ai.js` has a comment calling its wastage "the Keith count"; it uses Keith's 1/2/3-point additions and gap rule but
  not his one-seventh step (stated in the doc; the comment was left so `ai.js` needs no re-measure).

## Not built (in the order to build next)
1. Online friend rooms (`_online` kit). Cut for time.
2. Stronger top level: small trained network, checked against pubeval; exact bear-off table (`docs/ai-strength.md` §6).
3. Match-aware cube (match equity table); today the match only changes the cube at dead-cube scores and Crawford.

## Decisions waiting for Tim (defaults are what is live)
1. Name: "Backgammon Lab" (like Checkers Lab). OK?
2. You play the light checkers from the bottom and press Roll each turn. Keep, or roll automatically?
3. (Answered 2027-01-02: a fifth level, "Expert", is wildbg.)
4. Board look: walnut frame, tan surface, brown and cream points. Keep?
5. Two new tabs are called **Table** (real-table helper) and **Study**. Keep the names?
6. "Play to" offers One game / 3 / 5 / 7 points. Other lengths wanted?
7. Challenge games turn off Hint and Live odds but keep Undo inside your own turn. OK?
8. Every level uses the same cube judgement (the levels differ in checker play only). OK, or weaker cube for Beginner / Easy?
9. Level ratings in the stats (630 / 985 / 1200 / 1250) come from the measured results with Medium set to 1200. OK?
10. Awards: First game, First win, Gammon, Match winner, Beat Hard. Change the list or wording?
11. The computer moves faster when Animations are off. Keep?

## Standing instructions
- Match the look of the other game sites (Checkers is the reference). Shared kits are copied in unchanged, never edited here.
- Only measured numbers go on the page. Re-measure after any change to `js/ai.js` or `js/cube.js`.

## Traps
- Never roll dice inside `rules.js` / `ai.js` / `cube.js`.
- `node --test tests/` would also pick up the arenas and browser scripts: name the five test files.
- `tests/drive.js` is a browser script (phone-view `--eval`); `tests/challenge-ui.mjs` needs a served page and a browser slot.
- Bump together: `VERSION` in `js/app.js`, `version.json`, every `?v=` in `index.html`, and `data-version` on the pwa
  script tag. The service worker cache name comes from `data-version`.
- Kit files (`js/profile.js`, `css/profile.css`, `js/pwa.js`, `sw.js`, `js/fx.js`, `tools/challenge-check.mjs`,
  `tools/pwa-check.mjs`, `tools/make-icons.mjs`) must stay byte-identical to the kits; `.gitattributes` marks them
  `-text` so git never rewrites line endings. Compare with `Get-FileHash`, not `git hash-object`.
- A point number means "that side's own point"; side 1's point i is drawn at side 0's 25 − i.
- Saved state key is `backgammon:v1`; new fields were added, none renamed. Keep changes additive.

## Rejected
- "Expert" = 2-ply on the hand-built evaluation: measured, not stronger than Hard (500 games). Don't offer it until a better evaluation exists.
- One take line of −0.55 for every position: measured −0.081 ±0.052 pts/game against an always-taker.
