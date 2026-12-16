# Backgammon Lab — direction

## Tim's words (verbatim, 2026-12-15)
- "I have a huge amount of usage left and only 3 hours to use it. What Ideas do you think we should do with it on either existing projects or new ones. quickly."
- "I already have another agent working on the Board and card games AI right now so I don't want to do anything related to that right now."
- "I think expanding our work on board and card games (just nothing with catan, ticket to ride, or skull king) would be cool. Things like expanding our game catelog and also having like score calculators for in-person games of various sorts that just help and aren't used as the game themselves might be good."

Manager's reading: a new site beside the others on the Hub, built the same way and with the same look. Tim did not pick
backgammon; the manager did. The catalog idea is the same for every game: play it against computers whose strength is
measured, and see the real odds while you play.

## Prior art (ideas only, nothing copied)
- GNU Backgammon (free, open source): neural-net evaluation, n-ply search over dice, rollouts, one-sided bear-off databases. Borrow the *ideas* of plies, equity and bear-off tables.
- eXtreme Gammon and Backgammon Galaxy: grade each move by equity lost. Borrow the idea of "moves where you lost the most".
- Tesauro's TD-Gammon and `pubeval` (published benchmark evaluator): how strong programs learned; a yardstick for a next step.
- Race formulas in print (Kleinman, Thorp, Keith counts): quick win-chance estimates from pip counts.
- What this version does differently: the odds are on the board while you play (exact shot counts out of 36, entry chance, race chance), every computer level has a measured win rate you can read, and it is a plain free web page that fits a phone.
