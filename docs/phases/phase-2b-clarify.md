# Phase 2b clarify gate

The builder's questions (with the default it proposed in brackets), then the overseer's answers.
The overseer said: build to the bracketed defaults for all 36, with the notes recorded below.

## What the builder found first

- origin/main was 1ec7379 (the Phase 2a merge). Node 22.23.5, 2 CPUs in the build sandbox.
- The engine in Node here: 600k nodes take about 1.06 s (about 565k nodes a second).
- Phase 2a's findAt run from scratch on the 75 pattern fixtures: a confirmed (a) took a median of
  1.05 s and at most 1.9 s; (b) median 0.43 s, at most 0.73 s; (c) median 0.18 s, at most 0.6 s;
  non-findings up to 1.4 s. So the (a) checks run after a move do not fit 1.5 s, even here.
- Most of the (a) work depends only on the position (the MultiPV look and each candidate's own
  search) and can be done while the player thinks. Only the played move's own search and the
  take search (about 300k nodes, 0.55 s here) must follow the move. Every search starts after
  ucinewgame with a node count, so the order does not change any result.
- One Stockfish worker serves the computer and the lesson, through a queue that runs one task at
  a time.
- Guess-first clashes with Phase 2a's review.spec "C5 C6" (it expects both arrows when a moment
  opens) and with the try flows that start by clicking #try-again (review.spec "C7",
  review-engine.spec "C7", layout-lesson.spec "C15").
- Phase 1 computer.spec "C6 C7" checks a reply within 2 s of the player's drag at each level.
- Many browser tests start Beginner games from the setup screen and wait for #status to read
  /^Your move/; others write version 1 saved games.

## Questions and answers

A. Conflicts and protected changes

1. Guess-first breaks Phase 2a tests. [Edit only the clashing assertions (C5 C6 expects the arrows
   after the reveal; C7 in both files and layout-lesson C15 start a try with a move on the board)
   and list each under flagged changes. "Try again" stays, after the reveal.]
   **Answer:** Yes. Edit only the clashing Phase 2a assertions, list each one under flagged
   changes (protected; the overseer takes the pull request to the owner).
2. Reply time. [The 2 s limit and minReplyMs count from the player's move, coach check included;
   so the post-move check gets at most 1.2 s at every level.]
   **Answer:** Agree. Phase 1 C6 C7 must stay unedited and green.
3. Save format. [Game save version 2 adds the coach settings for the game, counts and move times;
   version 1 still loads, with the coach off for that game and counts at 0; dated change to the
   "Saving" decision.] **Answer:** Agree.
4. Old tests that start Beginner games from the setup screen get the coach on. [Coach messages go
   in a new #coach element, never in #status; while the post-move check runs the page shows
   data-thinking="true" and "The computer is thinking.", and Undo works as it does while the
   computer thinks. If an old test still fails only because coaching appears, stop and report.]
   **Answer:** Agree. If an old test fails only because coaching appears, stop and report; do not
   edit it.
5. Engine tests. [New npm script test:coach (Node, real engine), in npm test and in ci.yml,
   flagged as protected.] **Answer:** Agree.
6. Templates. [Coach words go in review-text.js under a new COACH export; a new test checks the
   coach code and #coach markup hold no words, and the house style of the new strings; the old
   test stays as it is.] **Answer:** Agree.

B. Engine work and speed

7. [In play the coach uses exactly the Phase 2a fixed-work searches (same node counts, ucinewgame
   before each). A warning is exactly the (a) finding the lesson would make for that move.]
8. [With the coach on, each player turn starts a background turn check: the MultiPV-3 look, then
   each candidate's own search, then the hint facts. When the player moves the running search is
   stopped and its result ignored; only the warning searches still needed run after the move.]
9. [Warning check: 1.2 s of visible time from the move, or no warning and the computer replies.
   Hint: shown when the turn check is ready, at most 3 s after the tap, else "The coach could not
   look in time." with no budget used. Nudge: only if confirmed before the player moves. Proof:
   timings here plus a browser test with Chromium slowed 4x.]
10. [Criterion 12 under load: what is said never differs; the test runs each fixture 3 times idle
    and 3 times with both CPUs busy, asserts identical output and that the budget never ran out.]
11. [The computer's settings and move choice are untouched. Its search may follow coach searches
    (the engine memory cleared); no extra ucinewgame before its moves. The strength suite runs in
    Node with no coach; rerun it all.]
    **Answer (7 to 11):** Agree. For 10, also report how close each run came to the budget, not
    just whether it ran out.

C. Hints

12. Kinds, on the position before the player moves. [Mate: engine mate in 1 or 2, proved by plain
    code, as (c). Free capture: (b) without the played move (plain-code gain at least 3, the
    capture within 100 cp of the best, its line stays 3 or more up). Danger: with the opponent to
    move (a pass, never when in check), a player piece other than the king can be won for 3 or
    more; the engine confirms the cheapest attacker's take is within 150 cp of the opponent's best
    and the player ends 3 or more down; the engine's best move keeps the piece. Opening reminder:
    first 10 player moves from the standard start, nothing above, and the best move develops a
    knight or bishop, castles, or pushes a d- or e-pawn in the first three moves. Priority: mate;
    danger or free capture, whichever the best move matches (danger if neither); then opening.]
    **Answer:** Agree. Build the pass position carefully (clear en passant, never when in check,
    keep castling rights as they are) and cover it with unit tests, including a case where
    swapping the side to move would be illegal.
13. [Step 1 the idea; step 2 marks one square (the piece in danger, otherwise the player's own
    piece that makes the move, never the target); step 3 an arrow for the confirmed move, its
    button disabled for a 3 s visible-time pause. A hint never moves a piece.]
14. [Step 3 always shows the confirmed best move; for danger it keeps the piece.]
15. [Nothing confirmed: "The coach has nothing to point out here. Look for checks, captures and
    threats yourself." No steps 2 and 3. Never says "safe". Counts for "with help", uses no
    budget.]
16. [One hint = opening step 1 on a turn. Beginner 5, Improver 3, Club 3 if on. "Hint (n left)".
    Saved with the game.]
    **Answer (13 to 16):** Agree.

D. Warning

17. [Exactly Phase 2a's (a) on the move just played, with its exceptions (lets the opponent force
    mate; still 1000 cp or more ahead; no move 200 cp better keeps the piece). Player moves only.]
18. ["Look again. Is everything safe?" with Take it back, Play on and Show me (last). Show me says
    "Your {piece} on {square} can be won.", marks the square, then goes away. Undo hidden while it
    shows; Resign and New game keep their confirm taps. The computer does not search until Play
    on.]
19. [Take it back takes back only the player's move, adds to takeBacks (not undoCount), records
    the mistake, reuses the position's turn check. Play on: the computer replies, minReplyMs and
    the 2 s limit counted from the tap. A reload during the warning lets the computer reply.]
20. [family-chess:mistakes, version 1, newest 100: date, level, fenBefore, played, better,
    lostPiece, lostSquare, takenBack. Every warning shown is recorded.]
21. [Starting budget per game: Beginner 3, Improver 2, Club 1. Budget = max(0, start less the
    clean games among the last 5 finished games at that level with warnings on). Clean: at least
    10 player moves, no warning, a finished lesson with no (a) finding; an unfinished lesson is
    skipped. Kept in family-chess:record, version 1, the last 10 games.]
22. [A warning is used once shown. With the budget at 0 no check runs during play.]
    **Answer (17 to 22):** Agree.

E. Reminder and nudge

23. ["Before you move, look for checks, captures and threats." At the start of a player turn when
    the previous move took under 3 s of visible time (from his 5th move, with more than one legal
    move), or the previous turn showed a warning. Never two turns in a row, at most 4 a game, gone
    once he moves, not counted as help. One coach message at a time: warning, nudge, reminder.]
24. [After the computer's move, a confirmed free capture (rule 12) that plain code shows did not
    exist before that move, so "just left" is true; not when the top hint is mate or danger; never
    names the square; 2 a game, Beginner only; counts as help.]
    **Answer (23, 24):** Agree. Only one coach message at a time, in the stated order.

F. Recording and settings

25. [On your own: no hints (including "nothing found"), warnings, nudges, take-backs or Undos.
    Reminders do not count. A line after the game says which. Saved in the game and the record.]
    **Answer:** Agree, including Undo counting as help.
26. [Move times: visible time from the start of the player's turn to his move, in ms rounded to
    100, per half-move (null for the computer), removed by undo; the timer restarts after a
    reload.]
27. [Fast: under 3 s of visible time, for the reminder and the lesson note.]
28. [Lesson note after a moment's reveal when its move was fast: (a) "...might have saved your
    {lostPiece}."; (b) "...might have helped you spot the free {captured}."; (c) "...might have
    helped you spot the checkmate."; (d) none. Worked out from the saved game's times; the saved
    lesson does not change.]
29. [One Coach switch on the setup screen, following the chosen level, remembered per level in
    family-chess:coach, version 1. Beginner on (all), Improver on (warning and hints), Club off
    (warning and hints if turned on). Fixed once the game starts. Guess-first and the fast note
    are always on.]
30. [#coach under the status; the opening name hides while it holds a message; the warning's
    buttons take the place of the game buttons row; the Hint button joins that row.]

G. Lesson

31. [A moment opens on the position before the move, the played move as a red arrow, "You moved
    your X from a to b. Can you find a better move?", the board ready for a move. Right: "That's
    it!", then the arrow and explanation. Wrong: "Not quite. Have one more go." and Show me
    appears. Second wrong or Show me: the answer as now. Then Try again. data-try gets
    "revealed".]
    **Answer (26 to 31):** Agree. For 31, make sure a wrong first try never reveals the answer by
    accident (no arrow, no highlighted square).

H. Fixtures, tests, truth check

32. [test/fixtures/coach.json: free capture and mate from the Phase 2a positives; danger from the
    free-capture positives with the side to move flipped; opening reminders hand-built; negatives
    the Phase 2a look-alikes and hand-built.]
33. [The Phase 2a (a) positives the lesson confirms must warn; the negatives never.]
34. [docs/phases/phase-2b-truth-check.mjs: 12 or more seeded games in Node, the player on Beginner
    settings with human slips against the Beginner computer, every feature on with no budgets,
    every claim re-checked with 2 s searches.]
35. [New layout tests with a hint (step 3) and a warning (after Show me) at the four Phase 1 sizes
    and 320x568, normal and wide fonts.]
    **Answer (32 to 35):** Agree. In the truth check, include warnings and hints in positions from
    human-like play, and report every claim checked by kind with the number flagged.

I. Security

36. [No money, sign-in or keys. Personal data: a child's play record on the device only, never
    sent, capped. Tests: no requests to other sites and no policy violations; corrupt coach,
    record and mistakes data thrown away; markup in saved fields rejected, text set with
    textContent.] **Answer:** Agree.

## Changes made during the build (flagged in the report, for the overseer to agree)

Each is reversible by changing one setting or a few lines.

1. Order of the turn check (answer 8): the warning's searches (the look and each candidate's own
   search) run first, then the hint's facts. The first browser run showed a move made about a
   second after the turn began could miss its warning under load; the hint can wait (up to 3 s).
2. "With help" line (answer 25): shown in the game info line (in place of "You play white.
   Level: ...") after a game with coach data, not in the coach box. A finished game's extra line
   pushed the lesson button off a 320x568 screen with a wide font (a Phase 2a layout test). Games
   saved before Phase 2b (no coach data) show the old line.
3. Coach switch (answer 29): a checkbox with its word in a `div`, not a `label` (the Phase 1 setup
   test counts exactly six labels); tapping the word toggles it too.
4. Room under the board (answer 30): with the coach on, the portrait panel keeps 296 px (was
   248 px). On most phones the board is limited by the width and does not change; at 320x568 it is
   248 px instead of 296 px. Landscape and the computer are unchanged. Needed for the longest
   coach message with a wide font at 320x568.
5. Lesson prompt (answer 31): when a moment opens, the feedback line already says "Your turn.
   Find a better move on the board." (the Phase 2a wording, which the Phase 2a C7 test checks), and
   "Show me" answers with "Here is a better move." (new template).
6. Changed Phase 2a tests (answer 1): besides review.spec C5 C6 and C7, review-engine C7 and
   layout-lesson C15, the same clash was in layout-fonts C15 (clicked Try again) and
   security-lesson (expected two arrows when a moment opens). Each edit is the minimum (listed in
   the report).
7. Warning look-alikes (answer 33): the one Phase 2a negative with `notBetter` (b4c6, where the
   knight really is lost and only one better move was wrong to name) is left out of the "never
   warn" test: the warning names no better move, so warning there is correct.
8. Speed test (answer 9): Chromium's CPU throttling did not slow the engine's worker (measured: the
   same search time at 1x, 4x and 6x), so the slow-phone test instead holds back each node-limited
   engine answer to make searches five times slower (a "stop" releases a held answer at once, as a
   real engine answers a stop). At three times slower the check still finished at 1194 ms here.
9. Truth check for captures and the nudge (answer 34): the long-search check accepts a capture
   whose long line gives material back later (for example a pawn for quick development) while the
   long search still rates the player at least 300 cp up; below that it flags. The picker's first
   run flagged Qxg4 after 1.e4 Nf6 2.Nc3 Ng4 and Qxg5 after 1.d4 e5 2.Bg5 by the stricter rule,
   although each was the long search's best move at +570 to +630 cp.
10. Danger hint (answer 12): like the lesson's (a), no danger hint while the player is already
    1000 cp or more ahead.
11. Warning wording (answer 18): "Show me" says "Your {piece} on {square} can be taken." (not "can
    be won"). The truth check found warnings where the piece is taken but something comes back
    later in the long line, leaving the player less than 3 points down overall. "Can be taken" is
    true every time the warning shows; the trigger (the lesson's (a)) is unchanged.
12. While the warning shows, only its three buttons show (Resign and New game come back after a
    choice), so the panel does not grow.
13. Time budget after a move (answers 2 and 9; after the overseer's CI report): worked out per
    level from the 2 s reply limit, less the level's search and a 600 ms margin (Beginner 1.3 s,
    Improver 1.15 s, Club 0.9 s), instead of 1.2 s everywhere.
14. Engines (answers 8 and 9; after the overseer's CI report): the coach has two engines of its
    own in their own Web Workers. The background work runs on the first; after a move every search
    the check can need (the played move, each take, any candidate not yet searched) starts at
    once on both. The game's engine stays free, so when the check runs out of time the computer
    starts its reply at once. Answers are unchanged (node counts; remembered results do not depend
    on which engine or in which order). Measured here: the check after a move on the 46 warning
    fixtures had a median of 263 ms and a maximum of 626 ms in Node (was 390 and 1230), and with
    Chromium slowed 4x, 12 lost-piece fixtures had a median of 496 to 526 ms and a maximum of 765
    to 818 ms (at least 37 per cent of the 1.3 s budget to spare).
15. The pattern finder's capture checks (Phase 2a code) were made faster without changing any
    answer: only the attackers of a square are asked for their moves, all captures are found the
    same way, and slower results are remembered by position. A unit test compares every answer
    with the Phase 2a code on more than 700 positions. The plain-code part of the check after a
    move fell from at most about 313 ms to about 100 ms.
16. Playwright (protected config, flagged): the coach's browser tests are renamed z-coach-* so the
    earlier tests keep their Phase 2a order (on CI the Phase 2a C8 lesson test had taken 22 s), and
    the coach timing tests run last on their own as a second project.
17. The engine coach test asks for at least 30 per cent of the budget to spare at the maximum, and
    the browser timing tests too (including 12 fixtures with Chromium slowed 4x).

## Overseer's decisions after the report (2026-12-06)

18. Behind rule (adopted): no capture or danger hint and no nudge when the player is 500 cp or
    more behind by the turn check's own evaluation. Reason: Phase 2a's "far ahead" rule of thumb,
    and "when not sure, say nothing": in a lost position a "free piece" can be a trap the agreed
    searches do not see. The four truth-check flags (seeds 6201 ply 21, 6202 ply 48, 6209 ply 65,
    6210 ply 44; 580 to 690 cp behind by the look) are fixtures that must now give no capture or
    danger hint or nudge. Mate hints and opening reminders are unaffected; the hint otherwise
    falls back to "nothing to point out" (no budget used).
19. Accepted, no change: on a much slower phone, a blunder made before the background searches
    finish can get no warning. Silent, never false; the reply limit stays.
20. Memory with three engine copies: untested on a real phone; the owner will try it on his Pixel.

## Fixes after the fresh reviewer (2026-12-06)

21. Hint after Undo: an undo or take-back now lowers `hintPly` (and the new `nudgedPly`) to -1
    when it is above the moves left. Before, hint then Undo then reload made the save fail its
    own check and the game was thrown away, and a stale mark could give a free hint for
    different moves.
22. Words for captures: "free" and "unprotected" are said only when nothing can take back on the
    square after the capture. A winning exchange on a guarded piece says "There is something you
    can win." (hint) and "The computer's last move lets you win something. Can you find it?"
    (nudge). The fast-move note follows the lesson moment's own "free". Fixtures: the reviewer's
    seed 7300 ply 12 (c5xd6, a queen guarded by c7), seed 7302 ply 28 (a2xb3, a queen guarded by
    c4; under the behind rule it now gives no capture hint at all), and a rook guarded by a pawn.
23. The nudge's turn is saved with the coach data (`nudgedPly`), so a reload on the same turn
    does not spend a second nudge.
24. A Resign or New game confirm wins over the warning's buttons until it is answered.
25. Test helper: openCoached writes the saved game from licences.html (no game script), so a late
    save from the previous game page cannot overwrite it (the cause of the reviewer's flake).

## Last changes in this round (2026-12-06)

26. Lesson timing (overseer's CI report on ec5c300): the coach's two engines start only while a
    coached game is in progress and shut down when it ends (never for a finished game or the
    lesson). All coach browser tests run after the earlier tests, and the two Phase 2a lesson
    timing specs each run on their own, before the coach's tests (Playwright projects; order
    only, no test changed). On this two-CPU machine the two 40-move lessons side by side took
    17 to 20 s (main's own code did the same: 16.8 and 19.8 s); alone they took 12.6 and 14.8 s
    in the final run.
27. While the player thinks, the warning's position-only plain checks (which moves would leave a
    piece loose, the counts for each candidate) are made once and remembered, so less
    main-thread work is left after the move. No answer changes.
28. The two throttled timing tests (flagged): one sample varied from 503 to 1051 ms between
    identical runs on this shared machine (now about 20 per cent slower than when the 30 per cent
    aim was set: 600k nodes took 1289 ms, was 1064 ms; the code at ec5c300 measured 763 ms here,
    against 766 ms now). So the single throttled test asks for the budget, and the 12-fixture
    test asks for every check to finish within the budget and for the median to have 30 per cent
    to spare. The unthrottled browser test and the Node engine test still ask for 30 per cent at
    the maximum.
29. Truth-check tool: the opening check no longer compares the long search's own best move with
    itself (one flag, seed 7300 ply 18, was that).
