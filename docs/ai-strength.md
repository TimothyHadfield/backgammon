# Computer strength — what perfect means, how the levels are built, what was measured, and what's next

First pass, 2026-12-15 (new site; brief: "The top level should be genuinely good: at least a 1-ply or 2-ply search
over dice with a well-built evaluation").

## 1. What "perfect" means for backgammon
- Backgammon is a game of chance with full information, so a perfect player does not always win: it **never gives
  away equity** (expected points). Strength is measured as *equity lost per move* against a reference that is
  close to perfect, not as a win rate against a fixed opponent.
- The game is **not solved** and will not be ("the enormous number of possible states (estimated at over 10 to
  the power of 20)", Tesauro 1995). The references people use are neural-network
  programs: GNU Backgammon at 2-ply or higher and eXtreme Gammon with rollouts. Their mistakes are far smaller than
  any human's, which is why "error rate against the bot" is the standard yardstick.
- Only the end of the game is exactly solvable: bear-off positions (all 15 checkers home) by databases
  (one-sided, 15 checkers on the six home points: C(21,6) = 54,264 positions per side; two-sided for the last
  few checkers).
- **We do not have GNU Backgammon or eXtreme Gammon here**, so nothing on this page is an error rate against a
  reference. What is measured is each level against the level below it, in whole games.

## 2. Method chosen
Everything is in `js/ai.js` (no network, no tables to download, about 15 KB).

**Evaluation (hand-built), from the side that has just moved; the other side is about to roll.**
- A finished game: the exact result (1, 2 for a gammon, 3 for a backgammon).
- **Race** (no contact left, `eval0` → `raceEval`): each side's pip count with the Keith count's additions (2 pips
  for each checker beyond one on the 1-point, 1 for each beyond one on the 2-point, 1 for each beyond three on the
  3-point, 1 for each empty point among the 4, 5 and 6; Keith's last step, a seventh added to the roller's
  count, is **not** used: Kleinman's formula already accounts for who rolls), never less than 3.5 pips per checker left,
  put into **Kleinman's formula** for the roller: P = Φ((D + 4) / √(2(S − 4))), D = the roller's pip lead,
  S = both counts added. Gammon chances in a race from the rolls each side still needs (to finish / to get the
  first checker off).
- **Contact** (`contactEval`): an *effective pip lead* made of
  - the real pip lead;
  - **shots**: for each of the 36 rolls, the costliest of my blots that roll can hit (direct shots, combination
    shots through open points, doubles up to four steps, coming in from the bar first), each hit priced at the pips
    sent back + a tempo + the cost of coming in against their home board (0.3 pips against one closed point up to
    30 against six). Their blots count a quarter: they move before I can shoot;
  - **blockade**: for every checker not yet home, how many of the six points in front of it the other side has
    made (0.3, 1.2, 3, 6, 11, 18 pips for 1 to 6). This one number covers primes, home-board points and a checker
    on the bar facing a closed board;
  - **anchors** in their home board or on their bar point (the 20 and 21 points worth most);
  - penalties for checkers piled five or more high and for checkers buried on the 1, 2 and 3 points.
  The effective lead goes through the same normal curve as the race, 1.4 times wider (contact games swing more),
  which keeps race and contact positions on one scale so the search can compare "break contact" with "stay".
  Gammon chance in contact is a rough guess from the win chance and the checkers still back.

**Search: a level is a depth, never a time budget** (same strength on every device).
- 0-ply: score every legal play's resulting position, take the best.
- 1-ply: for the 10 best 0-ply plays, average over the opponent's 21 different rolls (doubles weigh 1, others 2)
  of the opponent's best 0-ply reply.
- 2-ply: for up to 3 plays within 0.12 points of the 1-ply best, their best 0-ply reply to each roll, then that
  position at 1-ply from their side (my 21 rolls).
- The search has its own in-place move walker (no allocation). `tests/ai.test.js` checks it reaches exactly the
  positions `BgRules.legalPlays` gives, for 5,250 position-and-roll cases from random games.
- (GNU Backgammon counts plies one lower than most writers: its "0-ply" already looks at nothing but the position
  after the move, as ours does.)

**Levels** (`js/levels.js`, `CFG` in `js/ai.js`): Beginner = half its moves random, the rest by pips and blots ·
Easy = pips and blots · Medium = the full evaluation at 0-ply · Hard = 1-ply. (Id 5 = 2-ply exists in `CFG` but
is not a level on the page: see §4.)
Fair play: the computer is handed the board and its own roll, nothing else; it never rolls dice.

## 3. Sources (each opened and read on 2026-12-15; the first build had named them from memory)
- **Kleinman's race formula.** Danny Kleinman, *Vision Laughs at Counting*, Vol. 1, © 1980; the chapter is on
  <https://bkgm.com/articles/Kleinman/NormalRaceTakes/index.html>: "we will always subtract 4 from the shaker's
  pips", S = the two counts added, D = the shaker's lead, and "the standard deviation during the race will then
  be 4 times the square root of S/8, which is the same as the square root of 2S". With raw counts that is
  K = (D + 4)² / (S − 4) (bkgm.com glossary, "Kleinman Doubling Formula",
  <https://www.bkgm.com/gloss/lookup.cgi?kleinman>) and a win chance for the side on roll of
  Φ((D + 4) / √(2(S − 4))). Kleinman himself gives a table, not Φ; the Φ form is written out in Ross, Benjamin
  and Munson, *Estimating Winning Probabilities in Backgammon Races*
  (<https://math.hmc.edu/wp-content/uploads/sites/5/2019/06/Estimating-Winning-Probabilities-in-Backgammon-Races.pdf>).
  **Correction:** the glossary entry words D as "the player's pip count minus the opponent's"; Kleinman's chapter
  and our code use the roller's *lead* (opponent's count minus the roller's), which is what the Φ form needs.
- **Keith count.** Tom Keith, *Cube Handling in Noncontact Positions*, June 2004,
  <https://bkgm.com/articles/CubeHandlingInRaces/>: "add 2 pips for each checker more than 1 on the one point;
  add 1 pip for each checker more than 1 on the two point; add 1 pip for each checker more than 3 on the three
  point; add 1 pip for each empty space on points four, five, and six", then "increase the count of the player
  on roll by one-seventh". **Correction:** the first build's text said "extra checkers on the 1, 2 and 3 points";
  the code was already right (beyond 1, 1 and 3). We use the four additions only, not the one-seventh step and
  not Keith's double / take lines.
- **TD-Gammon.** Gerald Tesauro, *Temporal Difference Learning and TD-Gammon*, Communications of the ACM,
  March 1995, Vol. 38, No. 3, pp. 58–68 (<https://www.bkgm.com/articles/tesauro/tdl.html>; pages from the DOI
  record 10.1145/203330.203343). **pubeval** is not in that paper: Tesauro posted it to rec.games.backgammon on
  11 February 1993, "FTPable benchmark evaluation function" (<https://www.bkgm.com/rgb/rgb.cgi?view+610>):
  "a simple linear function of the raw board information". It picks moves only; it has no cube judgement.
- **GNU Backgammon manual.** Plies: "GNU Backgammon zero ply is the same as Snowie 1 ply"
  (<https://www.gnu.org/software/gnubg/manual/html_node/The-depth-to-search-and-plies.html>). Bear-off: the
  manual says "1-sided bearoff database for 15 checkers on the first 6 points" and gives no count; the 54,264
  is C(21,6), also stated on the gnubg developer list in 2002
  (<https://lists.libreplanet.org/archive/html/bug-gnubg/2002-10/msg00057.html>). **Correction:** the count is
  not from the manual, as the first build implied.
- **Take points.** Rick Janowski, *Take-Points in Money Games*
  (<https://www.bkgm.com/articles/Janowski/cubeformulae.pdf>): 25% with a cube that can never be turned again,
  20% with a perfectly live one, 21.4% for his "normal" case; Kleinman's race table puts the race take at 22%.
- The blockade, anchor and stacking terms are our own hand-set numbers, not taken from a program.

## 4. Measured results (2026-12-15, laptop busy with other jobs)
Arena: `node tests/arena.mjs <levelA> <levelB> <games> <seed>`. Whole games from the opening roll, cubeless, gammons
2 and backgammons 3. Games come in pairs with the same dice and the sides swapped. Dice from a seeded rng. The
interval is the 95% normal interval on the win rate.

| Match | Games | Lower level wins | 95% interval | Higher level's net points per game |
|---|---|---|---|---|
| Beginner vs Easy | 4,000 | 11.6% | 10.6–12.6% | +1.35 |
| Easy vs Medium | 4,000 | 22.3% | 21.0–23.6% | +0.78 |
| Beginner vs Medium | 2,000 | 4.9% | 3.9–5.8% | +1.81 |
| Medium vs Hard | 600 | 42.8% | 38.9–46.8% | +0.16 |
| Hard vs 2-ply (seed 1) | 140 | 44.3% | 36.1–52.5% | +0.14 |
| Hard vs 2-ply (seed 2) | 360 | 48.9% | 43.7–54.1% | +0.02 |
| **Hard vs 2-ply, both added** | 500 | 47.6% | 43.2–52.0% | +0.05 |

**Read the last rows plainly: the 2-ply search is NOT proven stronger than Hard (1-ply).** 262 wins to 238 in 500
games; the interval includes 50%. Every step below that is proven. So the site offers **four levels, Beginner to
Hard**; the 2-ply search stays in `js/ai.js` as level id 5 (not in `js/levels.js`, not on the page) and hints and
the coach use Hard's judgement (`BgAI.TOP = 4`). The likely reason: with a hand-built evaluation, looking a roll
deeper mostly averages the same blind spots; the deeper look pays off once the evaluation itself is better (§6).

Move time (ms per move, node, laptop busy with other jobs): Beginner 0.3 · Easy 0.15 · Medium 0.3 · Hard 13–14 ·
2-ply 74–78 (`node tests/arena.mjs time`, and the 360-game run). A phone is roughly 3 times slower, so Hard stays
far under half a second. (The 140-game run shows 674 ms for the 2-ply: the laptop stalled for about half an hour
during that run, Hard's 14 ms in the same run was normal; the 360-game run gives 78 ms.)

Weights: one setting was played against another at 0-ply, 2,000 games each (`BG_TUNE_B`, level 3 vs level 3):
spread ×1.0 / ×2 / ×3 instead of 1.4, their blots ×0 / ×0.5 instead of 0.25, blockade ×0.6 / ×1.6 / ×2.5, shots
×0.5 / ×1.6, anchors-and-stacking ×0 / ×2, tempo 6 instead of 2, pip lead ×0.7. Every result was inside
48.6–52.5% (the noise of 2,000 games is ±2.2%), so the hand-set values were kept. That also says the evaluation's
limits are in what it looks at, not in these weights.

Tests (`node --test tests/ai.test.js`, 8 tests) and how each was seen failing: the file was run against copies of
`ai.js` broken in one place (`BG_AI=<copy>`): move walker skipping plays → "walks exactly the legal plays" fails;
finished game returning 1 → "scored exactly" fails; race sign flipped → the race and bear-off tests fail; every
play scored 0 → bear-off fails; combination shots off by one → both shot tests fail; worst play first and "choose
returns a non-play" → bear-off, bar-hit and rank/choose fail; no wastage in races → bear-off fails.

## 5. Not measured
- **Equity error against a reference program** (GNU Backgammon, eXtreme Gammon) or against **pubeval**: none here.
  So "Hard" means "the best of our four", not a rated strength. A hand-built evaluation with a short search is
  normally well below the neural-network programs.
- The evaluation's quick shot count is not exact in every position: against playing every roll through the rules
  it agreed on 2,993 of 3,000 positions from Medium-level games and over-counted by 1 or 2 rolls in the other 7,
  never under (it ignores the rare case where the "must play both dice" rule takes a hit away). The page's odds
  panel should count shots through the rules, not with this.
- The checker play is cubeless: no level changes its moves because of the cube or the match score (§7 covers
  the double / take decisions only).
- Speed on a real phone.

## 6. Next step toward a genuinely strong computer
1. **A small trained network** (TD-Gammon style: about 200 inputs, 40–80 hidden units, trained by self-play with
   TD(λ)), trained on **GitHub Actions** (free, hours-long jobs) rather than this laptop, shipped as a small weight
   file, used as the evaluation under the same 0/1/2-ply search. Outputs for win, gammon and backgammon so equity
   is real.
2. **Check it against pubeval** in this arena (port the published weights into `tests/` as a frozen opponent) and
   report the win rate and points per game with the sample size, the way the levels are reported now.
3. **Exact bear-off**: a one-sided database built on the device (54,264 positions) for the end of the race, both
   for the computer and for the page's race odds.
4. Cube and match play: take/drop/double from the network's equity plus match-equity tables.

## 7. The doubling cube (added 2026-12-15, `js/cube.js`)
**How it decides (every level uses the same judgement).** Before rolling it averages its best play over the 21
rolls with Medium's evaluation (`BgCube.outlook`), which gives a cubeless win chance and expected points.
- **Double** at a win chance of 68% or more (72% to redouble, because that gives the cube away), unless the
  position is "too good": the other side would drop and the expected points are above 1.0, so it plays on for
  the gammon.
- **Take** when its expected points are no worse than −0.55 in a pure race, −0.95 while the sides still touch.
  −0.55 is the 25% take point of a cube that is never turned again (−0.5) moved a little for owning the cube
  (Janowski's 21.4%, Kleinman's 22% in races; §3). The contact line is **not from a source**: it was set by
  measurement, because the hand-built evaluation overrates the leader in contact positions. With −0.55
  everywhere the computer dropped 2,238 of 2,695 doubles and lost 0.081 ±0.052 points a game to a copy that
  takes everything (4,000 games); −0.75 everywhere gave +0.046 ±0.089 and −0.95 everywhere +0.118 ±0.046
  (2,000 games each). Only those three values were tried.
- **Match play:** no match-equity table. It knows three things: never double when the cube already covers the
  points it needs; double at the first chance when the opponent is one point from the match after the
  Crawford game; always take when dropping would lose the match. Everything else uses the money-game lines.

**Measured** (`node tests/cube-arena.mjs <A> <B> <games> [seed] [level]`): money games, the same checker level
on both sides, every set of dice played twice with the sides swapped, seed 1. The cubeless result of the same
games is exactly 0.000 in every run, so the difference is the cube alone. A's net points per game, 95% interval:

| A vs B | Level | Games | A's net points per game | A's doubles: taken / dropped |
|---|---|---|---|---|
| cube vs **none** (never doubles, takes everything: the no-cube baseline) | Medium | 4,000 | **+0.335** (0.320 to 0.350) | 2,726: 2,726 / 0 |
| cube vs none | Hard | 300 | **+0.313** (0.247 to 0.379) | 217: 217 / 0 |
| cube vs drop (never doubles, drops everything) | Medium | 2,000 | +0.361 (0.327 to 0.396) | 1,374: 0 / 1,374 |
| cube vs taker (doubles the same way, takes everything) | Medium | 4,000 | **+0.127** (0.092 to 0.161) | 2,780: 2,780 / 0 |
| cube vs dropper (doubles the same way, drops everything) | Medium | 2,000 | +0.227 (0.160 to 0.294) | 1,349: 0 / 1,349 |
| cube vs naive (doubles above 50%, takes everything) | Medium | 2,000 | +1.202 (0.910 to 1.494) | 1,577: 1,577 / 0 |

The "none" and "drop" rows were run before the take line was split in two; the computer never faces a double
in them, so they still hold. Tests: `node --test tests/cube.test.js` (13), each seen failing against one of 12
broken copies of `cube.js` (always double, never double, always take, never take, sign flipped, rules ignored,
no dead-cube check, no "too good", no post-Crawford double, no match take, one doubling line, one take line).

**Not measured:** match play in the arena (unit tests only); the cube at Beginner and Easy checker play; any
comparison with a reference program (the lines are tuned against our own evaluation, so they inherit its blind
spots); whether −0.95 is the best contact line.
