# Where the test fixtures come from

## patterns.json

**Positive positions** for the pattern finder (types a to c) come from the
[Lichess puzzle database](https://database.lichess.org/#puzzles), which Lichess publishes under
CC0 (public domain). Each fixture records the puzzle ID and its game URL. They were picked by
`scripts/pick-pattern-fixtures.mjs` from the first 3 MB of `lichess_db_puzzle.csv.zst`
(downloaded on 2026-12-05 with `curl -r 0-3000000`), in file order, by these rules:

- (a) left a piece unprotected: theme `hangingPiece`, no mate theme, the answer takes a piece worth
  3 or more, and the puzzle's first move captures nothing. The fixture is the puzzle position, with
  that first move as the player's move.
- (b) missed a free capture: theme `hangingPiece`, no mate theme, the answer takes a piece worth 3
  or more. The fixture is the position after the puzzle's first move, where the player plays a quiet
  move instead of the answer.
- (c) missed a mate: theme `mateIn1` or `mateIn2`. The fixture is the position after the puzzle's
  first move, where the player plays a quiet move instead of the answer.

The quiet move is the first legal move (in chess.js order) that captures nothing, gives no check,
is not the answer, and leaves no piece the opponent could win for 3 points or more.

The "no mate theme" rule for (a) and (b) and the "captures nothing" rule for (a) were added after a
first run, which showed that puzzles of those kinds are a different finding by the agreed rules
(allowing a mate is not type a; a better move that mates is type c; a capture that loses an
exchange by less than 3 points is not type a).

**Excluded by hand** after checking (listed in `patterns.json` under `excluded`, with reasons):
00dTd, 00IpT and 00aZ3 for (a), and 00BJm for (b).

**Negative positions** were built by hand. Each one says why it must not be reported.

| Type | Puzzle IDs (lichess.org/training/ID) |
| --- | --- |
| (a) | 001u3, 002bK, 0071K, 00BJm, 00hbV, 00kS9, 00lL3, 00mST, 00pRN, 00tN4, 00u0R, 00x47, 00xyk, 0139J, 016yu, 01Amq, 01M89 |
| (b) | 00008, 001aK, 001u3, 002bK, 004sg, 0071K, 007OE, 0095W, 00B8m, 00Cqg, 00Er4, 00HEx, 00IF1 |
| (c) | 0000H, 000Zo, 000hf, 000pA, 000rZ, 001KR, 001Wz, 001cr, 001gi, 001om, 001pC, 001w5, 001wb, 002CP |

Every game URL is in `patterns.json`.

## game-40-moves.json

An 80 half-move game made once for the timing test: Stockfish (Skill Level 3, 40 ms a move, a
seeded random pick among its top three moves) playing both sides from the start.
