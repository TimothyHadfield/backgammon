# Which doubling-cube judgement should the Expert use? Measure first

Nothing here is on the site: the cube is greyed out with Expert until this is answered.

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
