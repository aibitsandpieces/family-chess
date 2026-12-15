# Where the test fixtures come from

## patterns.json

**Positive positions** for the pattern finder (types a to c) come from the
[Lichess puzzle database](https://database.lichess.org/#puzzles), which Lichess publishes under
CC0 (public domain). Each fixture records the puzzle ID and its game URL. They were picked by
`scripts/pick-pattern-fixtures.mjs` from the first 3 MB of `lichess_db_puzzle.csv.zst`
(downloaded on 2026-12-05 with `curl -r 0-3000000`; `PER_TYPE=30` for (a) since fix round 2),
in file order, by these rules:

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
00dTd and 00IpT for (a), and 00BJm for (b). In fix round 2 (2026-12-05) the rule for (a) became
stricter: a piece is named only when the engine's line after the played move takes it (net of what
the move itself captured) and a move rated at least 200 cp better keeps it. Under that rule
00BJm, 00u0R, 00x47, 01aC9, 01lNV and 021Ww are not "you left this piece unprotected" (every good
move also leaves the piece to be won), so they were replaced by the next clear puzzles in file
order (01YXn, 01eYJ, 01fsb, 01iTa, 01rfX, 01tei, 023oo). 00aZ3, excluded before as unstable, gave
the same result in 5 of 5 runs under the new rule and is back in. Every (a) candidate was run 5 times
and gave the same result each time. For (b), 0071K was found in only 2 of 10 runs with both CPUs
busy, so it was replaced by 00MTn (00InW, 00IpT and 00LI0 come before it in file order: 00InW was
missed once in 5 loaded runs and 00LI0 wins exactly 3 points, so both are marginal; 00IpT was clear
but 00MTn was clearer).

In fix round 3 the analysis searches became node-limited (the same result every run) and the rules
became stricter: a lost piece must leave the player 3 points down over the whole confirming line,
and a free capture must leave the player 3 points up over its own line. 01rfX (a) and 00MTn (b) are
not those lessons under the new rules and were replaced by 02AGl and 00InW, the next puzzles in file
order that are (`PER_TYPE=40`). Reasons are in `patterns.json` under `excluded`.

**Negative positions** were built by hand. Each one says why it must not be reported. Two come from the fix round 4 review (a queen taken back with the f-pawn, and a knight taken while
promoting to a rook: neither is a missed capture). Four come from the fix round 3 review (a take that is a blunder, a
better move that allows mate, a take several moves deep, and a capture that is won back). Four of
them come from the fix round 2 review: a fair queen swap, a fair knight trade, and White's moves 28
and 35 of `game-40-moves.json`. One positive for (b) is also hand-built from that review (the free
rook on d8 in the queen swap position).

| Type | Puzzle IDs (lichess.org/training/ID) |
| --- | --- |
| (a) | 001u3, 002bK, 0071K, 00aZ3, 00hbV, 00kS9, 00lL3, 00mST, 00pRN, 00tN4, 00xyk, 0139J, 016yu, 01Amq, 01M89, 01YXn, 01eYJ, 01fsb, 01iTa, 02AGl, 01tei, 023oo |
| (b) | 00008, 001aK, 001u3, 002bK, 004sg, 00InW, 007OE, 0095W, 00B8m, 00Cqg, 00Er4, 00HEx, 00IF1 (plus one hand-built) |
| (c) | 0000H, 000Zo, 000hf, 000pA, 000rZ, 001KR, 001Wz, 001cr, 001gi, 001om, 001pC, 001w5, 001wb, 002CP |

Every game URL is in `patterns.json`.

## game-40-moves.json

An 80 half-move game made once for the timing test: Stockfish (Skill Level 3, 40 ms a move, a
seeded random pick among its top three moves) playing both sides from the start.

## coach.json (Phase 2b)

Picked by `scripts/pick-coach-fixtures.mjs` (log: `docs/phases/phase-2b-pick-coach-fixtures.log`).
Every kept position was checked twice: the coach's own turn check gives the expected answer, and a
long (2 s) time-limited search in `scripts/coach-deep.mjs` bears the claim out.

- **danger**: derived from the positive positions in `patterns.json` (so from the Lichess puzzle
  database, CC0; each entry keeps the puzzle's game URL). Two ways: the position after a confirmed
  lost-piece move with the move passed back to its player (that piece is now in danger), and a
  free-capture position passed to the other side. A pass clears en passant and keeps castling
  rights; it is never made when the side to move is in check. 15 kept of 28 candidates; the others
  gave another hint (capture or mate, which come first) or none. 001u3 gives the same position both
  ways, so it appears twice.
- **opening**: hand-built game openings from the standard start (7 kept of 10 candidates; the
  others gave no reminder because the engine's best move was not a developing move, castling or a
  centre pawn push).
- **nothing**: hand-built quiet positions not from the standard start.
- **unconfirmed**: hand-built: positions where plain code sees a free capture or a piece in danger
  that the engine does not confirm (both taken from the Phase 2a look-alikes).
- **nudge**: hand-built openings where the computer's last move leaves a piece free (3), and three
  where no nudge may come (a mate is there; the piece was already free before the computer's move,
  twice: once where no free-capture hint is confirmed at all, and once, added after the fail-first
  run showed the "just left" check was not decisive in the first two, where the free-capture hint
  is confirmed and only the "just left" check says no).
- **behind**: the four positions the Phase 2b truth check flagged (from
  `docs/phases/phase-2b-truth-games.json`, games of the Beginner settings against each other),
  each 580 to 690 cp behind for the player; under the behind rule (2026-12-06) they must give no
  capture or danger hint and no nudge.

## mate-words.mjs (Phase 2g)

Hand-built positions for the owner's wording fixes: a mating move that takes, promotes, does both,
or takes en passant, in mate in one and mate in two (one, `m2-capture`, is the Phase 2e `TWO_MATES`
position). Each claim is proved by plain code in `test/unit/mate-words.test.mjs`. The en passant mate
in two was found by trying one more white piece on each empty square of the mate-in-one position and
keeping one where plain code proves a mate in two and no mate in one.
