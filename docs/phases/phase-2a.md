# Phase 2a brief: a short lesson after every game

This is the brief the overseer gave the builder for Phase 2a, kept as given (working-environment
details about the build sandbox are left out). The clarify questions and the overseer's answers
are in `phase-2a-clarify.md`.

## Git starting position

Fetch main, check out main at origin/main (merge commit ac385ca), then create a branch named
phase-2a. Never merge. Never push to main. Never force push.

## The phase

After every finished game (including resignation), the player gets a short, plain-language review
that teaches one thing, built entirely in plain code with the engine confirming every claim. No AI.
Also make Beginner's mistakes look like a person's.

## What to build

1. A pattern finder in plain code that looks at each of the player's moves and reports, with engine
   confirmation:
   a. Left a piece unprotected: after the move, the opponent can win material of at least a minor
      piece's worth (3 points) within a few moves, and the engine confirms the loss compared with
      the best alternative.
   b. Missed a free capture: an opponent piece worth at least 3 points could have been won for free,
      the player did not take it, and the engine confirms the gain.
   c. Missed a mate in one or two that the engine confirms.
   d. Broke an opening principle in the first ten moves: brought the queen out early, moved the same
      piece twice before developing others, left the king in the centre past move ten when castling
      was possible, or made no centre pawn move in the first three moves. Define each rule precisely
      at the clarify gate.
   Each finding carries the facts needed to explain it: pieces, squares, the move played, the better
   move, and the material at stake.
2. Grading by material, not centipawns: each finding is described in plain words with what was lost
   or missed (for example "lost a knight").
3. A review screen after the game: at most three key moments, chosen by teaching priority
   (unprotected piece, then missed free capture, then missed mate, then opening principle), with ties
   broken by material at stake and then by earliest move.
4. One named lesson per game: the mistake type that appeared most (priority order breaks ties), with
   two or three sentences from a curated templates file. If no mistakes are found, a short
   encouraging message and one positive point.
5. For each moment: the board shows the position before the move, the move played, the better move
   highlighted, and a template sentence filled with the real pieces and squares. A "Try again" button
   lets the player play that position: it says "That's it" if they play the engine-confirmed better
   move (or any move the engine rates as not losing material, or the mate), and "Not quite"
   otherwise, with one more try before showing the answer.
6. All explanation text lives in one templates file: UK English, plain words, suitable for a child to
   read, no em dashes, no Chess.com names.
7. Analysis runs in the engine Web Worker after the game ends, shows progress, never freezes the
   page, and the review appears within 20 seconds for a 40-move game in the test environment.
8. The last game's review is saved on the device and shown again after a reload.
9. Human-style Beginner: replace "any legal move" slips with human-like slip kinds, for example
   overlooking the threat created by the opponent's last move, missing an available capture, or
   moving a piece to a square where it can be taken. Each slip kind is a plain-code function with
   unit tests, and Beginner's slips come only from those kinds. The Phase 1 strength targets still
   hold (owner-set; never change them).
10. Phase 1 carry-overs:
    a. The engine load and search timeouts must not show a false "could not start" message when a
       phone suspends the tab or a download is slow: pause timers while the page is hidden and show
       "Still loading the computer..." before failing.
    b. The layout tests also run with the "This game will not be saved on this device" note showing.

## Security questions (answered in the report)

1. What does this phase touch: personal data, money, sign-in or keys?
2. Who must not be able to do what? Turn the answer into a test if one applies.

## Acceptance criteria ("How we will know")

1. Pattern finder positives: for each finding type a to c, at least 10 fixture positions it must
   detect, taken from the Lichess puzzle database (CC0) by theme tag where suitable (for example
   hangingPiece, mateIn1, mateIn2) or built by hand, with the source recorded.
2. Pattern finder negatives: for each finding type a to c, at least 5 positions that look similar but
   must not be reported (for example a "free" piece that is actually defended, or a capture that
   loses material).
3. Opening principle rules d: each rule has passing and failing move lists as tests.
4. Every reported finding is confirmed by the engine; a test proves a pattern the engine does not
   confirm is dropped.
5. The review shows at most three moments, in the stated priority and tie-break order, and exactly
   one named lesson.
6. Each moment shows the position before the move, the move played, the better move, and a filled
   template sentence with real pieces and squares.
7. "Try again" accepts the better move and any engine-approved alternative, refuses a losing move,
   allows one more try, then shows the answer.
8. Analysis does not freeze the page and the review appears within 20 seconds for a 40-move game in
   the test environment.
9. The review is saved and restored after a reload; corrupt saved review data is thrown away.
10. A game with no mistakes found shows the encouraging message.
11. All review text comes from the templates file, and the names test still passes.
12. Beginner's slips come only from the defined slip kinds, and each kind has unit tests.
13. The Phase 1 strength targets still pass (full suite run locally and raw results reported).
14. No false "could not start" message when the page is hidden during loading or a search, and
    "Still loading the computer..." shows on a slow load.
15. The layout fits without scrolling at the four Phase 1 sizes, including with the storage note
    showing and on the review screen.
16. All Phase 1 tests still pass.

## Out of scope (do not build)

Coaching during the game, hints, AI calls, server functions, sign-in, databases, puzzles mode,
repertoire and drills, pins, skewers, forks and endgame patterns, sound, themes, new runtime
libraries.

## Rules

Same as Phase 1 (see CLAUDE.md): small labelled commits with the two trailer lines; fail-first proof
for every new test, saved under docs/phases/ (mutation script plus raw log; never commit a broken
version); never edit a test to make work pass; flag unrequested changes; no secrets; record new
locked decisions in CLAUDE.md with the date; put this brief and the clarify answers in
docs/phases/phase-2a.md and docs/phases/phase-2a-clarify.md. If a step cannot be done, say so
plainly; never report a step as done unless it succeeded.
