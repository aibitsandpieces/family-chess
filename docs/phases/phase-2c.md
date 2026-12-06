# Phase 2c brief: practice spread over days

The overseer's brief for this phase, as given to the builder (2026-12-06).

## The phase

Make the player practise, spread over days, by finding things himself: the evidence says
self-testing and spaced practice are what make a beginner improve. Everything runs on the
device: no server, no sign-in, no AI. The same bar as before: never tell the player something
false; when not sure, say nothing.

## What to build

1. "Your mistakes" practice: every engine-confirmed lesson moment (Phase 2a) and every warning
   shown (Phase 2b's family-chess:mistakes) becomes a practice card: the position before the
   mistake, "find a better move", judged with the Phase 2a Try again rules. Cards come back at
   1, 3, 7 and 14 days; a right first answer moves a card to the next gap, a wrong one sends it
   back to 1 day. A short session (for example up to 5 cards) is offered on the start screen
   when cards are due. Never show the answer before a try.
2. Starter puzzles: about ten easy puzzles a day from the Lichess puzzle database (CC0),
   low-rated, themes hanging piece, mate in one, mate in two. Ship a small fixed set as a static
   file picked by a committed script, with sources recorded. No timer, no streaks. A puzzle is
   judged by the puzzle's own solution moves, with any engine-confirmed equal alternative
   accepted (propose the rule at the clarify gate).
3. Basic mate drills: queen and king against king, rook and king against king, two rooks
   against king, from a few start positions, the engine defending. Plain code checks for mate
   and warns about stalemate; a short plain explanation of the method for each drill in the
   templates file.
4. A progress view: for the last ten finished games against the ten before: pieces given away
   (lesson (a)), free pieces missed ((b)), mates missed ((c)), help used ("on your own" share),
   results by level; plus practice cards cleared and puzzles solved. Plain words, simple bars or
   numbers, nothing invented.
5. Levels between Beginner and Improver: one or two new levels in levels.js with their own
   strength targets (propose them at the clarify gate, between Beginner's 30 to 70 and
   Improver's at least 80), and a suggestion to move up after about 70 per cent over ten unaided
   games at a level, or down below about 30 per cent. Suggestions only; the player chooses.
6. All words in the templates file, UK English, plain words a child can read, no em dashes, no
   Chess.com names. No streaks, no timers.

## Security questions (answer both in the report)

1. What does this phase touch: personal data, money, sign-in or keys?
2. Who must not be able to do what? Turn the answer into a test if one applies.

## Acceptance criteria ("How we will know")

1. Lesson moments and warnings become practice cards, with no duplicates, and cards fall due at
   1, 3, 7 and 14 days by the stated rule (a test controls the date).
2. A practice card never shows the answer before a try, judges with the Phase 2a Try again
   rules, and moves the card correctly after a right or wrong answer.
3. The daily puzzles come from the committed file, with sources recorded; a correct solution is
   accepted, a wrong move is refused, and the day's set changes by date.
4. Each mate drill can be won by correct play, is never declared won on stalemate, warns before
   a stalemate move, and the engine defends.
5. The progress view shows the right counts for fixture game records, and nothing when there is
   too little data.
6. The new levels meet the agreed strength targets against the greedy bot, and Beginner,
   Improver and Club still meet theirs.
7. Move-up and move-down suggestions appear at the agreed thresholds and never change the level
   by themselves.
8. All saved practice, puzzle and progress data is checked field by field; corrupt data is
   thrown away; text is set with textContent.
9. All new text comes from the templates file, and the names test still passes.
10. The layout fits without scrolling at the Phase 1 sizes and 320x568, including wide fonts, on
    every new screen.
11. A truth check re-checks every practice card's better move and every puzzle and drill
    judgement against deep searches.
12. All earlier tests still pass.

## Out of scope

AI calls, server functions, sign-in, databases, the talking coach, forks and opening lessons
(Phase 3), repertoire and drills, pins and skewers, sound, themes, streaks, timers.

## Rules

Same as earlier phases (see CLAUDE.md): small labelled commits with the two attribution lines;
fail-first proof for every new test under docs/phases/ (mutation script plus raw log; never
commit a broken version); never edit a test to pass; flag unrequested changes and any edit to an
existing test, workflow, package script or Playwright config; no secrets; record new locked
decisions in CLAUDE.md with the date.
