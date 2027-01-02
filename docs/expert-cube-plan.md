# Which doubling-cube judgement should the Expert use? Measure first

## Result (counted run 53302655511, commit `d92ea52`, measured 2027-01-02, 1.7 job-hours): all four bars PASS
First-named player's average; 95% range, then the wider range the bar uses.

| | wild against ours | wild against patient | ours against patient |
|---|---|---|---|
| money, points a game | **+0.564** (0.533 to 0.595; 0.520 to 0.607) | +0.073 (0.068 to 0.079; 0.066 to 0.081) | -0.264 (-0.283 to -0.244) |
| match to 3 | **51.7%** (51.4 to 52.1; 51.3 to 52.2) | 52.1% (51.7 to 52.5; 51.6 to 52.6) | 49.5% (49.1 to 49.9) |
| match to 5 | **53.4%** (53.0 to 53.8; 52.9 to 53.9) | 53.5% (53.1 to 53.9; 53.0 to 54.1) | 48.3% (47.9 to 48.8) |
| match to 7 | **54.6%** (54.2 to 55.1; 54.1 to 55.2) | 54.3% (53.8 to 54.7; 53.7 to 54.8) | 47.1% (46.6 to 47.5) |

Money: 100,000 deals (200,000 games a pair); matches: 16,000 deals (32,000 matches a pair and length).
- So `cube_info`, with our redouble rule and score rules, may decide the cube for the Expert, in money games and all three
  match lengths. Built into the site in v14 (`docs/wildbg-plan.md`, "On the site").
- Not measured: a match-equity table (could be better still in matches); the cube of Beginner to Hard, whose own weaker checker
  play `js/cube.js` was tuned on.
- Don't push to `expert-cube-run/counted` again.

Written while the cube was greyed out with Expert.

## What `cube_info` knows (read in the source, 2027-01-02, commit `d000b0e`)
`crates/logic/src/cube.rs`: **money games with the cube in the middle only** (Janowski's formula, cube two-thirds live, from
the net's chances to win, gammon and backgammon). Its own comment: "Match play and cube ownership are future extensions".
It is already in the program the site ships. So two things are ours in the player `wild` below:
- **redoubles:** the same formula, with the cube on the doubler's side;
- **matches:** the three score rules of `js/cube.js` around the money answer (no double when the cube already covers the points
  needed; double at once when the other side is one point away; take when dropping loses the match). No match-equity table.

## The games (`tests/expert-cube.mjs`)
- The Expert's own program moves the checkers of both sides, as on the site (always for money equity, also in matches). Plays
  don't depend on the cube, so one run of dice and plays serves all pairs and both seatings: only cube decisions differ.
- Cube players: **wild**; **ours** = `js/cube.js` unchanged; **patient** = doubles only when `cube_info` says the other side
  must drop (and playing on isn't worth more), takes only what it says to take.
- Money games and matches to 3, 5 and 7 are counted apart. Crawford rule by `js/rules.js`.
- Checks (rehearsal 53302110368): each player against itself is exactly even in every deal; a planted bad player loses 16 points
  a game; our copy of the formula equals `cube_info` on 33,672 of 33,672 positions.

## Bar (written before any counted game; the rehearsal printed no averages between the real players)
Sizes and seeds: `tests/expert-cube-run.json`. Ranges are z = 2.73 (eight comparisons together 95%), counted over deals.
For money, and for each match length by itself, `wild` passes when **both** hold:
1. against `ours`: lower end above 0 points a game (money) or above 50% of matches;
2. against `patient`: lower end above -0.02 points a game, or above 49% of matches.

Pass = `cube_info` may decide the cube for the Expert there, and the cube can be offered there. Fail = the cube stays off there.
`ours` against `patient` is information only. Played once, read once.

**Precision expected** (from the rehearsal's spread): about +-0.04 points a game and +-0.5% of matches.
**Cost expected:** 4 jobs of about an hour.
