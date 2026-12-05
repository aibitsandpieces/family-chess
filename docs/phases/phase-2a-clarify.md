# Phase 2a clarify gate

The builder's questions (with the default it proposed in brackets), then the overseer's answers.
The overseer said: build to the bracketed defaults for all 44, with the notes recorded below.

## What the builder found first

- origin/main was ac385ca (the Phase 1 merge). Node 22.23.5, 2 CPUs in the build sandbox.
- The Lichess puzzle database (CC0) is reachable at database.lichess.org. A 3 MB byte-range
  download, opened with Node's own zstd after skipping the 12-byte seek frame, gives about 58,600
  puzzles (2,124 hangingPiece, 8,779 mateIn1, 7,870 mateIn2). A puzzle's FEN is the position before
  the side to move errs (Moves[0]); Moves[1..] is the answer.
- The engine in Node reaches about depth 11 at 100 ms and depth 13 to 14 at 200 ms.
- The names test bans /game\s+review/i in every shipped file, including comments.
- Conflict 1: a Phase 1 levels test allows only "legal" or "candidates" for slipFrom, and CLAUDE.md
  locks "a random legal move at Beginner".
- Conflict 2: the parseInfo unit test deep-compares its output, which keeps only the first move of
  each engine line; the review needs the whole line.
- Conflict 3: the Phase 1 test for a WebAssembly load failure waits at most 30 s and relies on the
  20 s load timeout, so that timeout cannot grow past about 25 s.
- The portrait panel has 248 px under the board, too little for the review as it stands.

## Questions and answers

A. Conflicts with Phase 1

1. Beginner slips. [slipFrom "human" plus slipKinds in levels.js; change only the one assertion in
   levels.test.mjs; record a dated change to the "Engine and levels" decision.]
   **Answer:** Yes. Reason to record: the owner approved human-style Beginner slips in the Phase 2a
   plan, which replaces the old "random legal move" rule. List the test edit prominently under
   flagged changes. A pull request that edits existing tests and code together, or touches
   .github/workflows or package.json scripts, is a protected change the owner approves before
   merge; keep such edits to the minimum and list every one.
2. Whole engine line. [Optional withPv flag on Engine.search; parseInfo and its test untouched.]
   **Answer:** Agree.
3. Load timeout. [20 s of visible time; "Still loading the computer..." after 6 s visible; search
   timeouts also pause while hidden.] **Answer:** Agree.

B. Pattern finder (a to c)

4. Values P 1, N 3, B 3, R 5, Q 9. Material outcome = balance after following the engine line for up
   to 6 half-moves, carried on through captures (at most 10). **Answer:** Agree.
5. (a) After the move a player piece (not the king) can be won by a legal capture sequence on its
   square with net gain 3 or more for the opponent (static exchange, least valuable attacker first).
   Engine confirms: best move's material outcome at least 3 better and evaluation at least 200 cp
   better than the played move. Forks, pins and skewers are not looked for. **Answer:** Agree.
6. "Within a few moves" = one capture sequence on one square, confirmed along the engine line.
   **Answer:** Yes, the narrow reading is right for this phase.
7. (b) Before the move, a legal capture of a piece worth 3 or more had a net static exchange gain of
   3 or more; the player played neither it nor a move with an equal or better material outcome.
   Engine confirms as in 5. **Answer:** Agree.
8. (c) Plain code proves mate in 1 by trying every move and mate in 2 by proving the engine's first
   move forces mate; the engine reports mate in 1 or 2; reported only if the played move does not
   keep a forced mate in at most the same number of moves. **Answer:** Agree.
9. At most one finding per move, the highest-priority type; if the better move mates within 2 the
   finding is (c), not (b). **Answer:** Agree.
10. Skip moves with only one legal move; mate scores count as plus or minus 10,000 cp.
    **Answer:** Agree.
11. Allowing a mate is not one of the four types and is not reported. **Answer:** Agree.

C. Opening principles (d), the player's own first ten moves, standard start position only

12. d1 Queen out early: queen moved during moves 1 to 6 while fewer than two knights and bishops have
    left their squares; not if it captures a piece worth 3 or more, recaptures, or answers check.
13. d2 Same piece twice: a knight or bishop makes its second move during moves 1 to 10 while two or
    more knights and bishops are still at home; not if it captures, answers check, or the piece was
    attacked (by a pawn, or could be won by static exchange).
14. d3 King in the centre: after move 10 never castled, king on its square, and castling was legal
    before at least one of moves 6 to 10; the moment is the last such move; the better move is
    castling.
15. d4 No centre pawn move: none of the first three moves moves the d- or e-pawn; the moment is the
    3rd move.
16. Engine confirmation for (d): the best rule-keeping move scores at least 30 cp better than the
    played move; that move is the better move; otherwise dropped.
17. Material at stake for (d) is 0.
    **Answer (12 to 17):** Agree, including engine confirmation at 30 cp.

D. Wording

18. Plain words, not notation ("You moved your knight from f3 to g5.").
19. Name the piece won or lost; "lost a knight for a pawn" when the net differs; points kept in data.
20. One ES module, public/js/review-text.js, holds every review string and "Still loading the
    computer..."; a test checks no review text lives elsewhere and the house style.
21. Heading "Your lesson", button "See your lesson"; never "review" next to "game".
    **Answer (18 to 21):** Agree. Never pair "game" and "review" anywhere.

E. Review screen

22. No findings: encouraging message plus one positive point (castled by move 10; all knights and
    bishops out by move 10; won material; kept every piece safe). After a loss with no findings, a
    softer message. No moves at all: say there were no moves to look at.
23. With no findings the encouraging message takes the lesson's place.
24. Lesson = most frequent type over the whole game; ties by priority.
25. Moments in priority order, numbered 1 to 3.
26. When the game ends the board and result stay; the panel shows progress, then "See your lesson";
    the review steps through lesson then moments, with Back, Next, "Back to the game" and New game.
27. Moment board: position before the move from the player's side; played move as a warning arrow;
    better move as a green arrow and markers (Arrows extension already vendored in cm-chessboard).
28. Try again: always accept the better move. (c) any mate, or a forced mate in no more moves.
    (a) and (b) a move other than the one played with material outcome no more than 1 below the
    better move's and evaluation within 150 cp. (d) keeps the rule and within 100 cp of the best.
    One 300 ms full-strength search per try.
29. After the second wrong try: reset, play the better move, show the answer; Try again offered again.
30. Engine failed: no review, one sentence says the computer could not look at this game.
    **Answer (22 to 30):** Agree, including the softer message and the Try again rules in 28.

F. Analysis and saving

31. Full strength, MultiPV 3, 150 ms per position (time limit), before and after each player move;
    settings at the top of public/js/review.js; plain-code checks on the main thread a move at a time.
32. "40-move game" = 40 moves each, from a saved finished game, timed from load to ready, under 20 s.
33. No main-thread long task over 200 ms during analysis, and a button pressed mid-analysis responds.
34. #review element with data-review and data-progress; moments expose data-type, data-fen,
    data-played and data-better.
35. Key family-chess:review, versioned JSON (version 1), game fingerprint plus facts only; text
    rebuilt from templates with textContent; anything corrupt or not matching is thrown away.
36. Kept while that finished game is on screen, also after reloads; deleted when a new game starts;
    reloading during analysis restarts it.
37. A new game during analysis stops it at once and ignores late results.
    **Answer (31 to 37):** Agree. Keep analysis settings at the top of public/js/review.js.

G. Human-style Beginner

38. Slip kinds overlookThreat, missCapture, hangPiece as plain-code functions; prefer engine
    candidates within a kind, else random; on a slip pick among the kinds that apply, weighted in
    levels.js; if none applies, no slip; never a random legal move.
39. Retune only Beginner; report "not met" rather than touch targets.
    **Answer (38, 39):** Agree. Beginner must never fall back to a random legal move.

H. Fixtures, tests, CI

40. Fixtures from the first 3 MB of the puzzle CSV by theme, objective filter, file order, hand
    exclusions with reasons; negatives mostly hand-built; committed with the picking script.
    **Answer:** Agree. Record the Lichess puzzle database as the source (CC0) in a SOURCE.md beside
    the fixtures, with each puzzle ID and URL.
41. New npm script test:patterns with the real engine, added to `npm test` and CI; criterion 4's
    dropped-pattern test uses a fake engine in test:unit. **Answer:** Agree.
42. New layout tests with the storage note and on the review screen; existing ones untouched.
    **Answer:** Agree.
43. Docs files as listed. **Answer:** Agree.
44. Actions results probably not visible from here. **Answer:** Say "not visible from here" if so.

## Changes made during the build (flagged in the report, for the overseer to agree)

Each was found by a test run and is reversible by changing one setting or a few lines in
`public/js/review.js` or `public/js/patterns.js`.

1. Material outcome (answer 4): after replaying the engine line, a small capture search (each side
   may also stop) is added, because lines found in a short time are sometimes cut off in the middle
   of an exchange. Without it, the fixture results changed from run to run.
2. Engine confirmation for (a) and (b) (answers 5 and 7): the played move always gets its own
   search unless it was the engine's best move or a candidate rated within 100 cp of the best (with
   no quick mate and no opening rule to check). When a first look is close (at least 2 points or
   100 cp), a second, longer look is taken. For (a), the better move may be another engine
   candidate rated at least 200 cp above the played move when the best line gives material back
   for a while.
3. Analysis search time (answer 31): 120 ms a position (not 150), with 300 ms second looks, so the
   40-move lesson is ready in about 12 s even with another browser test running beside it.
4. Try again (answer 28): the material slack is 2 points (not 1), and the better move's material
   outcome is looked at again with the same 300 ms search, the lower count being used. A safe queen
   retreat rated within 30 cp of the better move had been refused because short searches counted
   a pawn or two differently. A move that loses a minor piece (3 points) is still refused.
5. Opening rules (answer 13): no change, but note that only the first confirmed break of each rule
   is reported, so one rule cannot fill the lesson on its own.

## Changes made in fix rounds 1 and 2 (2026-12-05)

Overseer's decision on items 1 to 5 above: agreed as reasoned. Then:

6. Layout (fix round 1): on the lesson screen the panel takes exactly the room left on the screen
   and the lesson text scrolls inside its own box (always at least three lines); the lesson buttons
   stay on one line where they fit and wrap where they do not; the board is a little smaller on the
   lesson screen (`--panel` 352 px). The opening name stays on one line (fix round 2, for 320x568).
7. (a) left a piece unprotected (fix round 2, replacing answer 5's engine check): the piece named is
   the one the engine's line after the played move actually takes, on its square, for a net loss of
   at least 3 points (the piece's value, less what the played move captured, less a recapture
   straight after). A candidate move rated at least 200 cp above the played move must keep that
   piece: its line does not take it, and after it the piece is not left where it can be won.
   Otherwise there is no (a) finding and (b), (c) and (d) are checked. The sentence's taker and
   "for a ..." piece come from the engine's line.
8. (b) missed a free capture (fix round 2, replacing answer 7's engine check): the capture wins
   at least 3 points once the exchange on its square plays out (plain code, so the same every run;
   this is the material named in the sentence), and the engine must rate the capture within 100 cp
   of its best move and at least 100 cp above the played move. So a capture that only loses less
   than the played move is never called a win. (Counting the engine line's material, and a 200 cp
   bar, both changed the lesson from run to run when the CPUs were busy.)
9. Searches (fix round 2, replacing change 3's settings): a move where plain code sees a pattern
   (a loose piece after it, a free capture before it, or an opening rule to check) gets one 250 ms
   search after clearing the engine's memory, and only that search decides. Other moves get one
   60 ms look, which can only find a quick mate. No second looks.
10. Engine failure (fix round 2): every lesson search races the engine failing and a visible-time
    limit (search time plus 5 s); if it loses, the lesson shows the agreed "could not look at this
    game" sentence, also during a try.
11. (a) lost piece, made the same every run (fix round 2, after the overseer's note on White's move
    29 of the 40-move game): the engine is first asked about the cheapest attacker taking the loose
    piece straight after the played move (a 120 ms search); if that leaves the opponent no worse
    than its best by 150 cp, or still 150 cp ahead, the piece is lost to that attacker. Only if not
    is the engine's own line after the played move used. The taker named is therefore the same each
    run, and a move with both a loose piece and a free capture gets the same verdict each run.
12. No lost-piece lesson when the played move lets the opponent force mate (fix round 2): "you
    left a piece unprotected" would not be the real point there, and allowing a mate is not one of
    the four patterns (answer 11). (b), (c) and (d) are still checked. Found because White's move 37
    of the 40-move game (which allows mate) was named a lost bishop in some runs and not others.

## Changes made in fix round 3 (2026-12-05)

13. (a) lost piece: the opponent must take the piece on its first reply, either the cheapest
    attacker taking it within 150 cp of the opponent's best reply (the "still 150 cp ahead" branch
    is gone), or the engine's own line taking it on the first reply. Over that whole line (as the
    material outcome counts it) the player must end at least 3 points down, counting what is won
    back; the sentence names what is won back ("lose a queen for a rook and a pawn"). The better
    move gets its own search and must again be at least 200 cp above the played move and keep the
    piece.
14. (b) missed capture: as change 8, and the engine's line for the capture must also leave the
    player at least 3 points up (a bishop taken and then won back is not free).
15. Agreed by the owner (Gareth) on 2026-12-05, kept in its own commits: the after-game analysis and
    try judging use node-limited searches (`go nodes`), each after `ucinewgame`. The computer's own
    moves stay time-limited. Without this, messy games can give different lessons between runs.

## Changes made in fix round 4 (2026-12-05)

16. (a) wording: pieces won back are named only when the lost piece's value less them equals the
    net loss; otherwise the played move's own capture and a recapture on the lost square, if those
    add up; otherwise nothing is named ("so you could lose a rook"). Repeated pieces are counted
    ("two pawns"). "Unprotected" and "for free" only for an unguarded piece lost for nothing.
17. (a) checks: a capture made by the followed piece on its way counts against the loss (a queen
    swap is not a lost queen); no lost-piece lesson while the played move still leaves the player
    1000 cp or more ahead; the take is searched at about 250 ms worth and the better move at about
    400 ms worth. Found by the fix round 4 truth check, which re-checks every finding with 2 s
    searches (`docs/phases/phase-2a-fix-4-truth-check.mjs`).
18. (b): no missed capture when the played move took on the same square, or won material within 2
    points of the capture another way.
