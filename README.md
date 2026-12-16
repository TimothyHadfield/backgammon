# Backgammon Lab

Backgammon against measured computers, with the real odds while you play.
Live: https://timothyhadfield.github.io/backgammon/

- Full rules: the bar, bearing off, forced use of both dice or the larger die, doubles, gammon and backgammon.
- Live odds (a switch in Settings): pip counts and the lead, the exact number of the 36 rolls that can hit each
  of your blots, the chance to come in from the bar, and the win chance in a pure race.
- Hint: the best three plays for your roll with a one-line reason.
- Four computer levels, measured against each other in whole games (`tests/arena.mjs`, numbers in Settings and
  in `docs/ai-strength.md`).

Plain HTML, CSS and JavaScript, no build step. Tests: `node --test tests/rules.test.js tests/odds.test.js tests/ai.test.js` and `node tools/mutants.js`.
