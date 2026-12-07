# Phase 2e clarify gate

The builder's questions with the default it proposed, then the overseer's answers (2026-12-07).
Everything not mentioned in the answers was agreed as proposed.

## The questions (as sent)

A. Git and docs
1. Fetch, check out main, pull, create branch phase-2e. First commit: the brief copied word for word
   as docs/phases/phase-2e.md. After the answers, this file (questions, then answers).

B. Words (all in review-text.js, UK English, no em dashes)
2. Mate in two explanation (MOMENT.mate2) becomes: "After your {betterPiece} goes from {betterFrom}
   to {betterTo}, whatever the computer replies, you can give checkmate on your next move."
   Literally true whenever forcesMateInTwo holds (every legal reply allows a mate in one), whether
   the first move is a check or a quiet move. Practice cards get it too through momentSentences.
3. Mate in one stays: "Your {betterPiece} could have moved from {betterFrom} to {betterTo} and given
   checkmate at once." (the better move is a proved mate, so it is exact).
4. A new section MATE_LINE used by both the lesson and the practice cards:
   - choosing: "The computer is choosing its reply..." (while the defence search runs)
   - prompt: "Now give checkmate."
   - right: "Checkmate! Well found."
   - notQuite: "That is not checkmate. Have one more go."
   - answer: "Not quite. Here is a checkmate."
   - hereIs: "Here is a checkmate."
   - mateAtOnce: "That is checkmate straight away." (Q9)
   - the computer's reply (the same sentence whether the engine or the fallback chose it; never
     "best" or "only"): "The computer moves its {piece} from {from} to {to}." / capture: "The
     computer's {piece} takes your {captured} on {to}." / castling: "The computer castles, moving
     its king from {from} to {to}." / promotion adds "... and makes a {promo}."
   - the mating move: "Your {piece} from {from} to {to} is checkmate." / capture: "Your {piece}
     takes the {captured} on {to}. That is checkmate." / promotion: "Your pawn from {from} to {to}
     becomes a {promo}. That is checkmate."
   - replay first move: "You move your {piece} from {from} to {to}." plus " That is check." when it
     gives check.
   - replay buttons: "Show the checkmate", "Next step", "Watch again".

C. The second half (lesson)
5. For a mate-in-two moment only, after the first half ends in any way (right try, two wrong tries,
   Show me): the board plays the first move (animated), the defence search runs ("choosing" line),
   then after a 600 ms pause the defence is played (animated), then "Now give checkmate." with input
   on. Arrows while asking: the first move green (success), the defence blue (info); the played
   move's red arrow is removed (the board has moved on).
6. Judging is plain code only (no engine): a try is right if it is checkmate on the board after the
   defence. Two tries, Show me only after a wrong try, two wrong tries show the answer. The board
   always promotes to a queen (as now). The answer shown: the first checkmating move in sorted UCI
   order, preferring a non-promotion or queen promotion over an underpromotion. If only an
   underpromotion mates (the player cannot enter it), tries are skipped and it is shown at once with
   the "hereIs" line.
7. Defence search: one node-limited search, MultiPV 1, full strength, after ucinewgame; new setting
   ANALYSIS.defenceMs = 300 in review.js (180,000 nodes, the same budget as a try and as checkmate
   practice); through the lesson's existing engine wrapper (races the engine failing and a visible
   time limit of 300 ms plus the 5 s grace). Fallback (engine failed, timed out, illegal move, or
   plain code finds no mate in one after its reply, which cannot happen for a proved moment): the
   first legal reply in sorted UCI order. Nothing different is said in the fallback case.
8. After a right try that is not the moment's better move: the second half starts from the player's
   own move if plain code proves forcesMateInTwo for it; otherwise the board goes back and plays the
   moment's better move first. The played move is never used.
9. A right first try that is itself mate in one (judgeTry accepts it): the board shows mate with the
   "mateAtOnce" line; no second half; "Show the checkmate" is still offered and plays the moment's
   own line.
10. Engine already failed when the lesson opens (the moment is revealed at once today): the second
    half still runs with the fallback reply and plain-code judging (it needs no engine). "Try again"
    stays disabled as now.
11. "Try again" after everything starts again from the first half. Back and Next between moments
    stay available throughout and cancel any second half in progress.

D. "Show the checkmate" (replay)
12. Forward only, one button: after the second half ends (mate found or shown) or after Q9, tap 1
    shows the position before, then the first move with a green arrow and its sentence; tap 2 the
    defence (blue arrow, sentence); tap 3 the mate (green arrow, sentence). Label "Show the
    checkmate", then "Next step", then "Watch again" (starts over), as many times as wanted. It
    replays the line as it ended on the board (his first move if used, the defence, his mate if
    right, otherwise the mate shown); for Q9 the moment's own line. Board input off while replaying.
13. The explanation stays in #lesson-text as now; the second half's prompt, feedback and each replay
    sentence go in the existing #try-feedback line (role=status). New button ids: #show-line (lesson)
    and #practice-show-line (practice).

E. Practice cards (type c, mate in two)
14. Same behaviour. The first half is judged as now (judgeCard, the Phase 2c rules) and only its
    first try changes the schedule. The second half and replay are practice only and never write
    family-chess:cards. An "unchecked" verdict (engine missing) has no second half. "Next card"
    appears as soon as the first half ends, as now (the second half can be skipped).

F. Saved data
15. Nothing new saved: family-chess:review stays version 1, the card store unchanged; the defence is
    worked out again on opening (same node search, same answer). One tightening so the words are
    provably true: validReview throws away a saved lesson whose mate-in-two moment's better move
    fails forcesMateInTwo (or whose mate-in-one better move is not mate); a practice card is checked
    the same way when shown and dropped quietly if it fails (not on card load, which must stay fast:
    the Phase 2c pattern).

G. Test hooks (extension of the locked decision, recorded in CLAUDE.md)
16. Existing data-try and data-revealed keep their meaning (the first half). New on #review and on
    #practice: data-half ("", first, second, done), data-defence (the reply's UCI, empty until
    played), data-defence-by (engine or fallback), data-mate-try (last second-half try),
    data-mate-state (waiting, checking, right, answer, revealed, skipped), data-mate (the mate shown;
    empty until revealed or found), data-line-step ("" or 1 to 3 during the replay).
    Engine-failure browser tests wrap the Worker, as Phase 2a does.

H. Tests and scripts (no protected edit expected)
17. New tests, run by existing scripts, so no change to package.json, workflows or
    playwright.config.mjs: test/unit/mate-line.test.mjs (words true over fixture positions with a
    checking and a quiet first move, fallback order, underpromotion, the validReview tightening);
    test/unit/mate-line-engine.test.mjs (the real node engine, as mates.test.mjs does: the defence is
    identical on 3 repeat runs per position and a mate always exists after it);
    test/browser/mate-line.spec.mjs and mate-line-practice.spec.mjs (the "game" project: any mate
    accepted, a non-mate refused, two tries then the answer, Show me after a wrong try, the replay
    through all steps twice, the card schedule unchanged by the second half, engine failure); layout
    at the five Phase 2d sizes during the second half and the replay, 44 px targets. No existing test
    is expected to change (none asserts the old mate2 sentence); if one must, stop and ask.
18. Fail-first: docs/phases/phase-2e-fail-first.mjs and its raw output
    docs/phases/phase-2e-fail-first.log; each new test shown failing against a broken copy (never
    committed).
19. Truth script docs/phases/phase-2e-truth.mjs and its log: every mate-in-two finding (not only the
    three moments shown) from the 9 messy games and the Phase 2b truth games used by the Phase 2c
    truth check. Checks: defence and mate legal, mate is checkmate, every reply to the first move
    allows a mate (plain code), a 2 s search gives mate for the first move. Risk: mate is third in
    priority and the Phase 2c card log has no mate cards, so those games may hold few or none.
    Default: also run the 5 mate-in-two pattern fixtures and the 60 mate-in-two starter puzzles as
    extra moments, each source counted separately.
20. Report full runs of unit, patterns, coach, legality and browser. No strength run (levels.js,
    choose-move.js and the computer's search are untouched).
21. Screenshots in docs/phases/phase-2e-screens/ at 390x844 by docs/phases/phase-2e-screens.mjs, from
    a saved finished game plus a saved lesson with a mate-in-two moment: before (asking for the first
    move), during (the defence played, "Now give checkmate."), after (the mate shown), and a replay
    step.

I. Unchanged and CLAUDE.md
22. Unchanged: other moment types, the coach (including its hint "You can force checkmate in two
    moves."), puzzles, checkmate practice, levels and the computer's play, the fast-move note.
23. CLAUDE.md: a new locked decision "2026-12-07: Seeing the whole checkmate (Phase 2e)" covering the
    above, and the test-hook extension added to the Test hooks entry, both dated.

## The overseer's answers (2026-12-07)

- Q2, Q3: agreed.
- Q4: agreed, except the mating-move sentences, which are two short literal sentences:
  "Your {piece} moves from {from} to {to}. That is checkmate." (capture: "Your {piece} takes the
  {captured} on {to}. That is checkmate."; promotion: "Your pawn moves from {from} to {to} and
  becomes a {promo}. That is checkmate."). The computer's reply sentences as proposed.
- Q5 to Q7: agreed (600 ms pause, green and blue arrows, red played-move arrow removed, defenceMs
  300, fallback in sorted UCI order with the same words).
- Q8: agreed, and when the board switches to the moment's better move because the player's own right
  try could not be proved, say so in one plain line first, for example "Here is how the checkmate
  goes after your {piece} from {from} to {to}.", so the board never changes without a reason he can
  see.
- Q9 to Q11: agreed.
- Q12: agreed: forward only, one button, "Show the checkmate", "Next step", "Watch again".
- Q13 to Q16: agreed (nothing new saved; the validReview tightening and the card check at show time;
  the new hooks recorded in CLAUDE.md).
- Q17, Q18: agreed. If any earlier test has to change, stop and ask.
- Q19: agreed: all mate-in-two findings from both game sets, plus the 5 pattern fixtures and the 60
  mate-in-two starter puzzles, each source counted separately.
- Q20: agreed, no strength run (say so in the report).
- Q21 to Q23: agreed.

## Changes after the fresh review (2026-12-07)

- Q11 changed (N5, agreed by the overseer): while the second half asks for the checkmate, "Try
  again" (the primary button) is disabled, so it cannot be taken for another go at the mate; it
  comes back when the second half ends. Back and Next stay available throughout.
- Q4 extended (S2, S3, N4): en passant, the player's castling, captures and promotions, and a
  castling checkmate have their own sentences; every promotion "becomes" a piece.

