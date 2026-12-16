# Rules check

The game is traditional backgammon (public domain). The rules below are the standard ones as given in the
US Backgammon Federation rules and Tom Keith's "Rules of Backgammon" on bkgm.com (named from memory, not
re-opened on 2026-12-15); the wording here and in the app is our own. Each line names the test in
`tests/rules.test.js` that holds it, and `node tools/mutants.js` breaks each rule in turn and checks that a
test fails (15 of 15 caught on 2026-12-15).

| Rule | Where in `js/rules.js` | Test |
|---|---|---|
| Start: 2 on the 24, 5 on the 13, 3 on the 8, 5 on the 6 (167 pips each) | `startPoints` | start position |
| A point with two or more enemy checkers is closed | `stepTo` | opening 6-5, opening 6-6 |
| A blot that is landed on goes to the bar | `doStep` | a hit sends the blot to the bar |
| Bar checkers enter first, on the other side's home board | `stepTo` | from the bar |
| A roll that cannot be played is lost | `legalPlays` returns [] | from the bar (6-4) |
| Doubles are played four times | `legalPlays` | opening 5-5, doubles |
| Both dice must be played when any order allows it | `legalPlays`, `legalSteps` | 5-2 where only 2-then-5 works |
| If either die can be played but not both, the larger must be | `legalPlays` | the larger one must be played |
| If only the smaller can be played, it is | `legalPlays` | only the smaller die |
| Bearing off only with all 15 in the home board | `stepTo` | not before all 15 are home |
| A die bigger than needed bears off only the rearmost checker | `stepTo` | a bigger die takes off only the rearmost |
| Single 1, gammon 2 (loser has none off), backgammon 3 (and a checker on the bar or in the winner's home) | `result` | single game, gammon and backgammon |
| Opening roll: one die each, higher starts with those two numbers, ties roll again | `act('open')` | a whole game through act() |
| Doubling cube: only before your roll, only by the centre cube or its owner; take doubles the stake, drop loses the current stake | `canDouble`, `act` | match play |
| Crawford: the first game after a side reaches match point has no cube | `nextGame` | match play |
| The page's tap-by-tap moves reach exactly the legal plays | `legalSteps` vs `legalPlays` | 2,000 random positions |

Not built (so not checked): the Jacoby rule, beavers, automatic doubles, the page's cube and match screens
(the rules for them are in `rules.js` and tested, the page does not offer them yet).
