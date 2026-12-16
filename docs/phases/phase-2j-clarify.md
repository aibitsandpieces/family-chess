# Phase 2j (Version 11): clarify questions and answers

Brief: the owner's report of 15 December 2026, after playing Version 10 on his Pixel, and his addition
the same day. Answers from the overseer under the owner's standing approval, 15 December 2026.

## What was found before the questions (read-only, nothing committed)

The bug ("If I do and get it wrong, it doesn't move it back when giving me another attempt or when
showing me the right move") did not reproduce in headless Chromium. The pieces actually drawn on the
board (`#board .pieces > g[data-square]`, hidden ones left out) and screenshots were checked on a
desktop window (1280x800, mouse) and a Pixel-sized one (412x915, touch, isMobile, DPR 2.625): mouse
drag, mouse taps, touchscreen taps and a real touch drag over CDP; CPU throttled 1x and 6x; the
headless shell and full Chromium; a saved finished game opened by a reload, a live game resigned, a
live Beginner game with the coach on (moments of the kinds unprotected, capture and opening); White and
Black; wrong tries that were quiet moves, the played move again and captures; Show me after one wrong
try and the answer after two. Every time the board went back exactly when "Not quite. Have one more
go." appeared.

Found instead:

1. A test gap: `#board` `data-board` is set only when a moment opens, never after a try, so the
   Phase 2a test "C7 Try again" would pass even if the board never went back.
2. A real path that leaves the wrong move on the board under the answer: when a try's search fails,
   the lesson shows the answer arrows (`reveal(m, "failed")`) without putting the board back.
3. How the vendored board works (cm-chessboard 8.15.8): `setPosition(fen)` compares the board's model,
   not its drawing, and redraws nothing when the model already equals `fen`; all drawing goes through
   one animation queue driven by `requestAnimationFrame`. So if the drawing ever falls behind the model
   (an animation that fails or never paints), no later `setPosition(fenBefore)` can repair it, and the
   wrong move stays through both the second try and the answer: exactly the report.
4. The take-back is a snap: the wrong move stays during the whole check and a 600 ms pause, then jumps
   back in one frame with no movement, in the same frame as the new words.

## Questions and answers

Q1. A bug that does not reproduce: (a) ask the owner for details; (b) make the take-back unable to fail
silently: one helper for the lesson, practice cards and the mate line that waits for the board's own
move, sets the position, and if the pieces drawn still differ from it redraws them with the vendored
board's own `view.redrawPieces()`, updating `data-board` every time; (c) make the take-back visible:
the wrong piece glides back as soon as the try is judged wrong, and before the answer; (d) a failed
try search also puts the board back.
**Answer:** yes, (a) to (d) together; the overseer asks the owner (a). (b) agreed, including calling
`view.redrawPieces()`: add a test that fails if that method is missing, so a future cm-chessboard bump
cannot break it silently, and note it in CLAUDE.md beside the vendoring decision. (c) agreed: the glide
back starts at the judgement, no added delay. (d) agreed.

Q2. Fail-first tests reading the drawn pieces on a 412x915 touch viewport with taps and on a desktop
with a drag: before the second try, after Show me, after two wrong tries; the same for a practice card
and a mate line's wrong mate try; and for a failed try search. The redraw guard is proved by a mutation
that changes the drawing under the model (the owner's failure cannot be forced without breaking the
board). Agreed edit: review.spec C7's `data-board` check now proves something because `data-board` is
updated after a try.
**Answer:** agreed, including the note on how the redraw guard is proved, and the C7 edit.

Q3. The practice offer's words: "Some of your mistakes are ready to practise." with "Practise" (start
screen offer and the Practise tab's card); the end of a session with more due: "Well done. There are
more when you want them: press Back, then Practise."; `data-due` and `data-count` kept as hooks.
**Answer:** agreed.

Q4. Remove the offer's gold count badge (`#practice-offer-count`).
**Answer:** agreed.

Q5. The heading inside a session, "Your mistakes: {n} of {count}" (at most 5 of 5).
**Answer:** keep it (progress through at most five).

Q6. Agreed test edits for the words: practice.spec.mjs (the offer sentence, twice), practice-fixes.spec.mjs
(the offer sentence; the end-of-session words), look-text.test.mjs (the badge's id).
**Answer:** agreed.

Q7. The back arrow in a game in progress: no question; to the start screen with the game kept exactly as
saved; the computer's and the coach's searches stop, the promotion chooser, a Resign or New game
question and the More row close.
**Answer:** agreed.

Q8. The start screen while a game is kept: a row "Your game is saved." with the primary button "Continue
your game" (where the "last game" row goes); the form's button reads "New game" (otherwise "Start").
**Answer:** agreed, the row.

Q9. New game while a game is kept asks first, on the start screen, in the Start button's place: "Start a
new game? The game you left will be lost." with "Yes, new game" and "No, keep it". Yes abandons the game
as New game does today; choosing a colour, level or the Coach switch alone changes nothing.
**Answer:** agreed with these words.

Q10. Continue opens the game screen as it was (position, undo count, coach counts, budgets, hint and
reminder state; a warning that showed shows again). The computer's turn searches again (its moves use a
time limit, so the reply may differ; nothing saved changes). A warning check still running when the
player left is dropped and the computer replies, as a reload does today (silent, never false).
**Answer:** agreed.

Q11. The player's visible move time (reminder, fast-move note) and the hint's 3-second step pause while
the game is kept and go on at Continue.
**Answer:** agreed.

Q12. While a game is kept: Practise, Puzzles, Checkmate practice, Progress and Board colours open; they
never write or clear the saved game; the game's engine is shared as now (node-limited, a clean memory,
stopped on leaving a screen); the coach's two engines shut down while the game screen is not showing and
start again on Continue, and the turn check runs again (results remembered per position, node-limited,
clean memory: the same answers); a board colour chosen meanwhile shows at Continue.
**Answer:** agreed.

Q13. Reload and updates: a kept game counts as a game in progress. A reload opens the game screen; no
reload under the player and no switch at the start (`quietMoment` stays false); "Use it now" is not
offered while a game is kept; a fully closed app still gets the new version from the browser as now.
**Answer:** agreed.

Q14. CLAUDE.md: a dated change to the Phase 2d lines ("A game in progress always shows the game screen
and never the tabs. Its back arrow asks ... and then abandons the game"), the Phase 2c line ("Only from
the setup screen, never in a game"), the coach engines' line, and the update rule for a kept game.
**Answer:** agreed.

Q15. Agreed test edits for the kept game: tabs.spec.mjs C5 (the back arrow's question and abandoning move
to the start screen's New game question; back now keeps the game), any test asserting that practice
screens are refused with a game in progress, look-text.test.mjs if new element ids are listed. The other
back-arrow presses in the tests are on finished games and do not change.
**Answer:** agreed.

Q16. Fail-first tests: back keeps the game (moves, undo count, coach counts identical after Continue; the
saved game unchanged while kept); a board colour changed while kept shows on Continue; practice cards,
puzzles and checkmate practice while kept leave `family-chess:game` byte for byte; New game while kept
asks first (No keeps it, Yes abandons it); the coach's engines stop while kept and run after Continue; a
reload while kept opens the game screen; no "Use it now" while kept.
**Answer:** agreed.

Q17. Version 11: `RELEASE` 11 with the final commit's date, `npm run sw`; `z-offline-v9.spec.mjs`
replaced by `z-offline-v10.spec.mjs` from Version 10's own files (95b8461); the pinned version in
look-2g.spec.mjs and release.test.mjs moves to 11; every Playwright project, the unit tests and the
engine and pattern suites run before reporting.
**Answer:** agreed.
