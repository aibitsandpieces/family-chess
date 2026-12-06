# Phase 2c clarify gate

The builder's questions (with the default it proposed in brackets), then the overseer's answers.
The overseer said: build to the bracketed defaults for all 33, with the notes recorded below.

## What the builder found first

- origin/main was 1ec7379 (the Phase 2a merge) and did not contain 2c4a15b.
- A 2 MB byte-range request to database.lichess.org gave 206; those 2 MB hold 38,581 puzzles,
  of which (rating 1000 or less, deviation 100 or less, popularity 80 or more, 200 or more plays)
  about 1,600 are mate in one, 940 mate in two and 200 hanging piece. The CSV now has a DailyDate
  column.
- buildReview keeps at most 3 moments a game; review.counts covers every finding. Judging an
  opening moment (d) needs the game's earlier moves (ruleContext).
- family-chess:mistakes entries have no betterScore or betterOutcome, which judgeTry needs for (a).
- family-chess:record keeps 10 games, only lesson clean or lost, no result and no (b) or (c).
- test/unit/levels.test.mjs lines 6 and 7 and test/browser/setup.spec.mjs line 8 assert exactly
  three levels; ci.yml (legality) and strength.yml list the three levels in their matrices.
- The last strength run: Beginner 52% (36 of 50 draws, 17 stalemates), Improver 99%, Club 99%.

## Questions and defaults

1. Base. [Branch phase-2c from origin/phase-2b at 2c4a15b.]
2. Where the new screens go. [The setup form stays the start screen. Under it: an offer line when
   cards are due ("You have 3 mistakes to practise" and "Practise"), and a row of small buttons:
   Puzzles, Checkmate practice, How you are doing. Each opens a section of index.html that reuses
   #board and the game's one engine, with a Back button. Reachable only from the setup screen.]
3. Names. [Shown names: "Your mistakes", "Today's puzzles", "Checkmate practice" (never
   "drills"), "How you are doing". A new names-2c test bans "daily puzzle" and "insights".]
4. Which lesson moments become cards. [Only the moments the lesson shows (at most 3), types (a),
   (b), (c); no (d). Made when the analysis finishes (it runs by itself at game end).]
5. Warning cards. [Every warning shown becomes an (a) card, taken back or not. When a try is
   judged, the better move's score and material outcome come from one node-limited search of that
   move; otherwise the Phase 2a rule is unchanged (flagged). Words after: "Your {piece} on {square}
   could be taken. {better} keeps it safe."; a lesson card uses the moment's own sentences.]
6. Duplicates. [Key = first four FEN fields plus the played move. Lesson moment and warning for
   the same move are one card (the lesson moment kept). An active card is left alone; a cleared
   one comes back at the 1-day gap.]
7. Spacing. [Local calendar date. First due the day after it was made. Gaps 1, 3, 7, 14 days from
   the day of the answer. Only the first try of a showing counts: right moves to the next gap,
   wrong goes back to 1 day. Right at the 14-day gap clears the card. Late cards get no penalty;
   a clock going back makes cards wait.]
8. Session. [Up to 5 due cards, most overdue first, then oldest. Offer shows while any card is
   due. A card answered wrongly is not repeated in the same session.]
9. How a card is shown. [Position before the mistake, played move drawn, "Find a better move".
   Two tries; the played move refused; "Show me" only after a wrong try; arrow and explanation only
   after a right try, two wrong tries or "Show me". With no engine, only the exact better move (or
   a plain-code mate on a mate card) is accepted; anything else: "The computer could not check
   that move", and the card does not move.]
10. Saving cards. [family-chess:cards version 1, checked field by field; at most 200 cards
    (oldest cleared go first, then oldest active); a separate cleared count; first run imports
    family-chess:mistakes and the saved lesson's moments; the coach still writes
    family-chess:mistakes, and showing a warning also adds its card.]
11. The puzzle file. [scripts/pick-puzzles.mjs reads the first ~20 MB (curl -r). Rating 1000 or
    less, deviation 100 or less, popularity 80 or more, 500 or more plays; theme mateIn1, mateIn2,
    or hangingPiece with no mate theme; file order; a 2 s search confirms each solution move is
    best. 300 puzzles: 120 mate in one, 120 hanging piece, 60 mate in two, in
    public/data/puzzles.json; sources recorded; a CC0 entry on the Licences page; a test checks
    the SHA-256 and the rules.]
12. Today's set. [10 a day, easiest first: 4 mate in one, 4 hanging piece, 2 mate in two. day =
    days since 2026-01-01 (local date); slice (day mod 30) of each theme. No streaks, no timer.]
13. Judging a puzzle. [The screen plays Moves[0]; the player finds each of his solution moves;
    the computer plays the puzzle's replies. A different move is accepted only if (i) it gives
    checkmate (plain code) at any step; or (ii) in a mate in two, at the first move, plain code
    proves it forces mate in two (play goes on with the engine's defence, any mate ends it); or
    (iii) in a hanging-piece puzzle, it wins at least as much material as the solution by plain
    code and a 300 ms node-limited search rates it within 50 cp of the solution move ("That works
    too", solved). Promotion piece must match unless the move mates. Wrong move taken back ("Not
    that one"); two tries a step; "Show me" after a wrong try; solved if finished without "Show
    me". With no engine only the solution, (i) and (ii).]
14. Saving puzzles. [family-chess:puzzles version 1: puzzles solved and shown on each of the last
    30 dates, plus a total solved. Checked field by field.]
15. Mate practice set-up. [KQ v K, KR v K, two rooks v K; player White; three hand-built start
    positions each; the next start position each time.]
16. Defence. [Engine's best move, full strength, clean memory, 180,000 nodes; at least 400 ms.]
17. Endings and stalemate warning. [Checkmate = won. A move that would stalemate is held, with
    "Choose another move" and "Play it anyway"; played anyway: draw, not won. A lost piece (no
    mate possible) or the fifty-move rule: not won, "Try again". Unlimited take-backs. Method text
    in review-text.js, at the start and behind a "How" button.]
18. Drill record. [Wins per drill in family-chess:drills version 1, a small "done" mark beside
    each.]
19. Progress data. [family-chess:history version 1, last 60 finished games with at least one
    player move: id, date, level, result, onYourOwn, coach on, player moves, lesson counts of (a),
    (b), (c) (null until the lesson finishes). Starts empty. The record is unchanged.]
20. What the view shows. [Last 10 games against the 10 before, numbers with simple bars: pieces
    given away, free pieces missed, mates missed, games on your own, results by level. Under 10
    games: only "Play {n} more games to see how you are doing". 10 to 19: the last 10 only. A
    lesson row only if at least 5 games in that group have a lesson ("in {n} games"). Also
    mistakes cleared and puzzles solved (this week). No verdict words.]
21. Levels. [One new level, "Learner", target 55 to 85 per cent; or two.]
22. Coach for Learner. [On by default; hints, warning, reminder; 4 hints, 2 warnings.]
23. Protected edits. [Only the three assertion lines and the two workflow matrices.]
24. Move up and down. [(wins + draws/2) / 10 over the last 10 games at that level on your own;
    70% or more: next up; under 30%: next down; shown on the start screen for the level picked;
    its button only selects that level; never changes the level by itself.]
25. Date in tests and test hooks. [Unit tests pass the date in; browser tests use Playwright's
    page.clock with a fixed timezone; new data attributes recorded in CLAUDE.md.]
26. Engines. [The game's one engine, node-limited searches, clean memory, every search racing the
    engine failing and a visible-time limit.]
27. Truth check. [docs/phases/phase-2c-truth-check.mjs, 2 s searches: cards from the messy games
    and the Phase 2b truth games; every puzzle solution and every accepted alternative; every
    mate start position played to mate with every legal move checked for stalemate and mate.]
28. Layout. [Phase 1 sizes and 320x568 with the wide font; new spec files; Playwright config
    unchanged.]
29. Words. [All new words in review-text.js; a new test checks the new modules and sections hold
    no words of their own.]
30. CLAUDE.md. [Update the out-of-scope line and add dated locked decisions.]
31. Saved game. [Unchanged.]
32. Security. [No personal data beyond chess history on the device, no money, sign-in or keys;
    tests with hostile stored values.]
33. Strength suite. [Run every level locally and report.]

## The overseer's answers (2026-12-06)

Build to the bracketed defaults for all 33, with these notes:

1. Agree: branch from origin/phase-2b at 2c4a15b.
2, 3. Agree, including the new names-2c test banning "daily puzzle" and "insights"; never call
   the mate practice "drills" on screen.
4 to 10. Agree. For 5, the one difference (the better move's score and outcome from a fresh
   node-limited search for warning cards) is accepted; flag it. For 9: the played move is always
   refused.
11 to 14. Agree, including the CC0 entry on the Licences page and the SHA-256 test.
15 to 18. Agree. Keep the small "done" mark per mate drill (18); flag it as agreed.
19, 20. Agree, no verdict words.
21. One new level, "Learner". Target 50 to 80 per cent against the greedy bot over 50 games
    (owner-set from now on; never change it to pass), and the report must show its score sits
    between Beginner's and Improver's in the same run.
22. Agree.
23. Agree to those minimal protected edits (three assertion lines and the two workflow
    matrices); standing approval for this phase on the same terms as 2b; list every one under
    flagged changes.
24. Agree.
25 to 33. Agree.

## Changes made during the build (flagged)

- Protected edits, all agreed at the gate: in `test/unit/levels.test.mjs` the two level-list
  assertions and the test's title; in `test/browser/setup.spec.mjs` the level-values assertion,
  the label-text assertion on the next line (it also lists the levels, so it had to change too:
  four assertion lines in all, not three) and the test's title; `learner` added to the level
  matrices of `ci.yml` (legality) and `strength.yml`.
- Start screen: on a phone held upright under 760 px tall, when the start screen also shows the
  practice offer or a level suggestion, the picture of the starting board is left out there
  (the panel then takes the full width). Without it the start screen did not fit at 320x568 and
  360x640 with a wide font. The game screen always has its board; the earlier layout tests are
  unchanged and pass.
- The status line is hidden while a practice screen is open; the empty opening-name line is
  hidden on the start screen.
- The progress view has a "Games with a lesson" row (n of 10 in each group), so the lesson counts
  are never read as counts over games that had no lesson.
- The checkmate practice method texts were reworded to be strictly true: the queen text says to
  check, before each move that is not a check, that the king still has a square (the usual "stay a
  knight's move away" rule can stalemate in a corner); the rook text adds "as long as the king
  cannot take the rook".
- The checkmate practice method shows when a drill starts and again with "How"; after the first
  move the text box is cleared to keep room for the board.
- The new screens set `data-input` (on or off) so tests know when a move can be made, and note the
  position they show in `#board`'s `data-board`, as the game screen does.
- Four new tests were made stricter after the fail-first run showed they missed their mutation (the
  first log is kept as it was; `phase-2c-fail-first-2.log` is the rerun): the start positions test
  now checks the black king is not in check; the first-puzzle browser test works out the position
  with chess.js alone; the 10 to 19 games test checks the last group's count; the no-other-site
  test also checks for Content Security Policy violations.

## Words

Every new word is in `public/js/review-text.js`, under `START`, `PRACTICE`, `PUZZLES`, `MATES`,
`PROGRESS` and `LEVEL_HINT`, for the owner to read in one place.
