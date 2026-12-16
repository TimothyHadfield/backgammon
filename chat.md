# Backgammon Lab — chat log (one entry per session)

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
