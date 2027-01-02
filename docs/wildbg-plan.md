# wildbg as our top computer: measure first

## NEXT STEP (2027-01-02)
**State:** the rehearsal (run 53275134942) is read and clean, see "Rehearsal" below. Bar, seed and sizes are fixed in
`tests/wildbg-run.json`. **The counted run (53279399719, commit `6451f62`) is finished and read once: all three matches
pass**, see "Result". Never push to `wildbg-run/counted` again: that would start a second one.

**Limits (manager, 2027-01-02):** at most 8 jobs at once here, 10 job-hours in total for this experiment (the rehearsal
counts), at most 38 unfinished jobs over all our repos. Nothing heavy on the laptop. wildbg's packages stay on GitHub:
download only the `report` artifact, never `pkgs`.

1. **Strong raw is built in as the level "Expert"** on branch `expert-level` (the lead's decision, 2027-01-02), see "On the
   site". Waiting for the audit and the lead's merge.
2. Still open: its speed on a real iPhone; our own small net runner to shrink the 5.3 MB.

## On the site (branch `expert-level`, 2027-01-02)
- **Files:** `js/expert/` = the built program, the only outside code in the repo, byte for byte the measured one
  (`tests/expert.test.js` checks the checksum). `js/expert.js` = board conversion and the page's side; `js/expert-worker.js`
  = the worker; `NOTICE` = wildbg's licence and those of the 100 Rust libraries in it.
- **Rebuild:** push to `expert-build` (`expert-build.yml`), download the artifact `expert`: `wildbg_wasm.js`,
  `wildbg_wasm_bg.wasm`, `LICENSE-wildbg`, `SHA256SUMS` go to `js/expert/`, `NOTICE` to the root, `expert-positions.json` to
  `tests/`. With a new program also change `FILES` in the worker and measure again.
- **It gets** the board and the roll already on the board, nothing else. Its play must be one of our legal plays.
- **Offline:** the addresses are put together in the worker so that `sw.js` doesn't fetch 5 MB for everybody. After the first
  load the page asks `sw.js` to keep the files. A new build empties that store; with Expert still picked, they are fetched again.
- **Doubling cube (v14):** `double()` and `take()` in `js/expert.js`, exactly the player measured in
  `docs/expert-cube-plan.md`: `cube_info`, its formula for redoubles, three score rules in matches. Asked before the roll, with
  the board alone. `tests/expert-cube-positions.json` = 520 decisions of the measured player (rebuild: push to
  `expert-cube-run/rehearse`, artifact `sheet`). Beginner to Hard keep `js/cube.js`.
- **Loading:** 20 s without a single byte counts as failed (a slow download that goes on does not). "Choose another level"
  after a failure is never a loss, in a challenge game either (`Profile.cancel`).
- **Checks:** push to `expert-check` (`expert-check.yml`): all node tests, mutants, and every page test.

## Result (counted run 53279399719, measured 2027-01-02, seed 4127, about 5 job-hours)
| wildbg against our Hard | games | won (95%) | bar range | points a game (95%) | bar |
|---|---|---|---|---|---|
| strong raw | 40,000 | **67.6%** (67.1 to 68.0) | 67.0 to 68.1 | +0.516 (0.503 to 0.528) | PASS |
| small raw | 40,000 | 52.6% (52.2 to 53.1) | 52.1 to 53.2 | +0.040 (0.027 to 0.053) | PASS |
| strong look | 8,004 | 68.3% (67.3 to 69.3) | 67.1 to 69.5 | +0.550 (0.521 to 0.578) | PASS |

- Every list of legal plays was equal to ours: 2,428,946 turns compared.
- Look-ahead is not shown to add anything over strong raw against Hard (the ranges overlap), and it takes about 180 times
  as long a move (213 ms against 1.2 on busy machines). The two were not played against each other.
- Cubeless games only; the doubling cube was not tested.

Nothing in this plan goes on the site. It answers two questions: is wildbg clearly stronger than our Hard, and can it
run in a web page?

## Tim's words (2027-01-02)
"if there's already near-perfect AI's on certain platforms for some of these games, can't we just use them for our cite?"

## What wildbg is
- <https://github.com/carsten-wenderdel/wildbg>, a neural-network backgammon program in Rust. Pinned to commit
  `d000b0e3c9b143640636882a657f27e67c89361f` (2026-11-09, version 0.3.1-pre).
- **Two sets of nets.** Its README calls the nets on its main branch "very small networks just for demonstration
  purposes" and points to the branch `nets` for the strongest ones. So both are measured:
  - **small**: `neural-nets/` at the pinned commit (126 KB + 13 KB);
  - **strong**: `neural-nets/` at commit `8c42b06f2ff4868431fc0372b2787e612537317d` (752 KB + 733 KB).
- **Two ways of playing.**
  - **raw**: the net scores the position after each legal play. wildbg calls this 1-ply; its web server, C library and
    command line ship it. It is what our docs call 0-ply.
  - **look**: one roll ahead, over every legal play and all 21 rolls. wildbg's web-page package ships only this. It is
    the same depth as our Hard, without Hard's cut to the 10 best plays.
  The raw package needs three one-line text replacements in `crates/wildbg-wasm/src/lib.rs` (in the workflow).

## Licences (checked 2027-01-02)
- wildbg: MIT or Apache-2.0, at our choice; both texts are in the repo, in the crate, and beside the nets on the `nets`
  branch. Nothing excludes the nets.
- The training repo `wildbg-training`, where the nets come from, is CC0 (public domain). The strong nets are byte for byte
  its `data/0017/contact.onnx` and `data/0016/race.onnx` (same git checksums; the workflow checks them).
- Using it on the site means shipping the MIT notice ("Copyright (c) 2023 Carsten Wenderdel"). The package also
  contains its Rust libraries, whose notices would have to be collected.

## Safety
wildbg's code and nets are never put on the laptop or in this repo. They are built and run only on GitHub Actions, with a
read-only token. Only text reports come back.

## The bridge (`tests/wildbg-bridge.mjs`)
- We store each side's checkers on its own points; wildbg stores 26 signed numbers seen by the side to move.
- On **every** turn wildbg's whole list of plays must equal our rules engine's list, or the run stops. The play made is our
  own engine's object, so nothing illegal can enter a game.
- `check` also compares the starting position, three agreed openings (3-1, 4-2, 6-1) from both sides and a won position
  from both sides, and plants five mistakes that must each be caught.

## The games
- Our real files: `js/rules.js`, `js/ai.js` Hard (level 4), and `playGame` from `tests/arena.mjs`.
- No cube, gammon 2, backgammon 3: how the site's levels were measured and the default game on the site (the cube is an
  option, and it has its own judgement, separate from the levels).
- Each dice sequence is played twice with the sides swapped. Ranges are counted over pairs.

## What using it on the site would take (2027-01-02, nothing built)
| | download (gzip) | unpacked | worst move, WebKit on a GitHub computer |
|---|---|---|---|
| strong raw | 5.3 MB | 15.5 MB | 16 ms |
| strong look | 5.3 MB | 15.5 MB | 1.7 s (mean 0.16 s) |
| small raw | 4.1 MB | 14.2 MB | 7 ms |
| small look | 4.1 MB | 14.2 MB | 0.7 s (mean 0.05 s) |

- **Size** (measured): GitHub Pages does send .wasm files gzipped (checked on Connect Four's solver). Most of the package
  is not the nets (strong pair: 1.5 MB) but the general library that runs them. Fetch it only when that level is picked,
  and do not put it in the offline list of `sw.js` for everybody.
- **Smaller route** (reasoned, not tried): only the 1.5 MB of nets, with a small net runner of our own in JavaScript. It
  must first be shown to give the same best play as the package on a few thousand positions. Raw play needs no search, so
  this would be little code.
- **Speed on an iPhone: NOT measured.** Both browser engines ran all four packages in a Web Worker, with the same best
  play on all 113 turns. Raw needs no worker; look does (our levels now run on the page itself, in `js/app.js`).
- **Notices:** the MIT text with "Copyright (c) 2023 Carsten Wenderdel" on the site. The package route also needs the
  notices of the Rust libraries in it, collected at build time on GitHub; the own-runner route needs only wildbg's.
- **Cube:** wildbg would only choose checker plays; the site's own cube judgement would stay and is not tested with it.

## Bars (written before any game)
Three counted matches against Hard: **strong raw**, **small raw**, **strong look**. A match passes when the lower end of
its range is above 50% of games **and** above 0 points a game. Because there are three matches, the range used for the bar
is wider than 95% (z = 2.394, which keeps all three together at 95%); the plain 95% range is reported beside it.
Each match is played once and read once. Rehearsal games (seed 900) are never added in.

## Rehearsal (run 53275134942, measured 2027-01-02, one 13-minute job; not counted)
- **Rules agree:** `check` compared 498 turns for each package and the games 5086 more; every list of plays was equal, no
  play was refused. All planted mistakes were caught. Hard against itself: exactly 50.0% and 0 points (80 games).
- **Against Hard** (too few games to conclude from): strong raw 62 of 80, small raw 48 of 80, strong look 17 of 24.
- **Time a move** (GitHub computer, one process, mean / worst ms): small raw 0.4 / 5, strong raw 0.8 / 7, small look
  40 / 422, strong look 129 / 1408, our Hard 3 / 18.
- **Pair spread:** win 0.26 to 0.30, points 0.50 to 0.77.

## Sizes and seed (fixed before any counted game; `tests/wildbg-run.json`)
Seed **4127**. Strong raw and small raw **20,000 pairs** (40,000 games) each, strong look **4002 pairs** (8004 games).
Expected half-width of the bar range (reasoned from the rehearsal spread): about 0.5 points of win % for the raw matches
and 1 for strong look; 0.011 to 0.013 and 0.02 points a game.
Expected cost (reasoned): strong look 6 jobs of about 40 minutes, the raw matches one job each of about 35 minutes, so
about 5 job-hours. Hard stop: 8 jobs of 70 minutes. If a part fails for a machine reason, rerun only that part
(`gh run rerun <id> --failed`): the same seed gives the same games. `sum` refuses a match with a missing or doubled pair.
