# Backgammon Lab — chat log (one entry per session)

## 2027-01-01 — kit rollout, v11 (builder): profile 2.5.2 and fx 1.0.4 swapped in; 53 unit tests pass, page and My stats open without errors at 393 and 1440 (headless).

## 2026-12-30 — new-user test fixes, v6 (builder, manager brief)
- Found by the tester: on the laptop "Opening roll" covered most of the Roll button for 3 seconds; Back with My stats open left the site.
- Fixed as in `progress.md`; `tests/back-ui.mjs` failed on the old code and passes now.

## 2026-12-15 — first build (builder, new game sites wave)
- Brief: new catalog site, Tim's ask "expanding our game catelog"; reference Checkers. Build order 1–7, done gate = steps 1–3 live.
- Built and live (v2, commit on `main` after this entry): rules + tests + mutation check, SVG board with tap-to-move,
  live odds (exact shot counts, entry, Kleinman race chance), Hint, equity lost per move and biggest misses on the end card,
  four measured computer levels, `docs/ai-strength.md`, `docs/rules-check.md`.
- A forked helper wrote `js/ai.js`, `js/levels.js`, `tests/arena.mjs`, `tests/ai.test.js` and the strength doc while the
  rules were fresh; it ran 78 minutes (the laptop stalled about half an hour mid-arena), which is why steps 4–7 were cut.
- Found on the way: the 2-ply search did not measure stronger than 1-ply (52.4% of 500), so there is no "Expert" level.
  My first odds fixtures had the hitter on the wrong side of the blot (a side's hitter comes from the lower-numbered points
  in the victim's numbering); fixed the fixtures, the code was right.
- Cut: cube/match on the page, study tab, real-table helper, `_profile` / `_pwa` / `_fx` / `_online` kits. See progress.md.

## 2026-12-15 (evening) — kits, match + cube, table helper, Study (builder, "kits" wave)
- Brief: wire `_profile` / `_pwa` / `_fx` like Checkers and Yacht; match play with Crawford and the cube (off by default)
  with a measured cube judgement; real-table helper (Tim: "score calculators for in-person games of various sorts that
  just help and aren't used as the game themselves"); Study tab; check the sources; online rooms only if time remained.
- Shipped v3 (`f416653`): all of the above except online rooms. v4: sources corrected in `docs/ai-strength.md` (§3) and
  the `odds.js` header, new §7 on the cube, laptop board size on the Table and Study tabs, handoff files.
- A forked helper wrote `js/cube.js`, `tests/cube.test.js`, `tests/cube-arena.mjs`. It found the brief's single take line
  (−0.55) lost 0.081 pts/game to an always-taker and split it (−0.55 race, −0.95 contact). It ran about 35 minutes, so the
  60-minute budget was overrun (start 20:14, v3 pushed 21:05) and online rooms were cut.
- Sources agent (opened every source): Kleinman and the Keith count confirmed; Tesauro's paper is CACM March 1995 and
  pubeval is his 1993 newsgroup post, not the paper; "about 10^20 positions" is "over 10^20 states" in the source;
  54,264 is not in the GNU Backgammon manual (it is C(21,6), from the developer list). Corrected in the doc.
- Found on the way: `git hash-object` reports kit copies as different because of line-ending filters; byte compare
  says identical (`.gitattributes` now marks them `-text`). One helper test (second Crawford game) passed against a
  broken copy; rewritten until it failed it.
- Checks: 53 node tests, 15/15 mutants, 12 + 9 broken copies caught by the new tests, challenge check all ok (whole
  game by clicks to the end card), pwa check 18/18, screenshots at 393 and 1440. Not verified list is in progress.md.
- Live run (21:30, v4 = `d0a5a3c`, `version.json` says 4): `node tests/challenge-ui.mjs https://timothyhadfield.github.io/backgammon/`
  all ok at 393 and 1280, one whole game vs Beginner won by clicks and recorded once; live screenshots of the first screen,
  a game in progress, the Table tab and the stats panel looked at, at 393x659 and 1440x900. The pwa check was run on the
  local build only.
