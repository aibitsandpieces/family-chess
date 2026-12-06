# Phase 2b brief: coaching during the game

The overseer's brief for this phase, as given to the builder (2026-12-06).

## The phase

Coach a beginner during the game in a way that builds his own habits rather than doing the
thinking for him. The core habit is checking checks, captures and threats before every move.
Support starts generous and fades as he improves. Built in plain code on the Phase 2a pattern
finder, with the engine confirming every claim. No AI. The same bar as Phase 2a: never tell the
player something false; when not sure, say nothing. (Phase 2a needed four fix rounds because
lesson sentences could be false on messy games; design for truth from the start and use the
truth-check tool on your own work.)

## What to build

1. Guess first in the after-game lesson: for each moment, show the position before the move and
   ask the player to find the better move; reveal the arrow and the explanation only after he
   finds it or has had two tries (reuse the Phase 2a Try again judging). A "Show me" choice is
   allowed but is not the first thing offered.
2. Hints on the player's turn in three steps: first a plain idea ("One of your pieces is in
   danger", "There is a free piece you can take", "You can give checkmate", or an opening
   reminder); a second tap highlights the piece; a third, after a short pause, shows the move.
   Hints come only from confirmed findings or a confirmed best move; if nothing is confirmed the
   hint says so plainly. A per-game hint budget.
3. A fading blunder warning: after the player moves, if the move leaves a piece where it can be
   won for 3 or more points (Phase 2a's confirmed rule), and before the computer replies, first
   show only "Look again. Is everything safe?" with "Take it back" and "Play on". A second tap
   ("Show me") names the piece and square. A per-game warning budget (for example three at
   Beginner) that shrinks as the player's unaided record improves over recent games. When the
   budget is used up, no warning is shown. A move taken back is still recorded as a mistake for
   later practice (store it as data now; the practice screen comes in 2c). Silence must never be
   presented as "this move is safe".
4. A "checks, captures, threats" reminder triggered by behaviour, not a timer: for example after
   a very fast move or just after a warning. Never on consecutive moves.
5. A budgeted nudge when the computer leaves something free: "The computer just left something
   unprotected. Can you find it?", never revealing the square before a hint is asked for,
   limited per game so the player does not wait for it.
6. Games recorded as "with help" or "on your own" (no hints, warnings or take-backs used), with
   counts of hints, warnings and take-backs saved with the game.
7. Time per move recorded; the after-game lesson adds a short note when a mistake followed a very
   fast move ("You moved quickly here. Taking a moment to check might have saved your knight."),
   never changing its findings.
8. Settings: a Coach switch with defaults per level (all on at Beginner; warning and hints at
   Improver; off at Club), remembered on the device. The coach never changes how the computer
   plays.
9. Speed: any coaching check during play finishes within an agreed budget (for example under
   1.5 s on a current phone); if it cannot, it shows nothing rather than delay the game. Use the
   fixed-work searches for anything the player is told.
10. All words in the templates file, UK English, plain words a child can read, no em dashes, no
    Chess.com names.

## Security questions (answered in the report)

1. What does this phase touch: personal data, money, sign-in or keys?
2. Who must not be able to do what? Turn the answer into a test if one applies.

## Acceptance criteria ("How we will know")

1. The lesson asks for the better move first and shows the arrow only after a correct find or two
   tries.
2. Each hint step shows the right content for fixture positions of each kind (danger, free
   capture, mate, opening reminder); nothing confirmed gives the plain "nothing found" hint; the
   third step waits the agreed pause; the hint budget is enforced.
3. Every hint, warning and nudge comes from an engine-confirmed fact; a test proves an unconfirmed
   pattern produces nothing.
4. The warning appears for fixture moves that leave a piece en prise, never for the Phase 2a
   look-alike negatives; it names the piece only after "Show me"; the computer does not move while
   it shows; "Take it back" restores the position and records the mistake; "Play on" lets the
   computer reply.
5. The warning budget is enforced and shrinks as the unaided record improves, by the agreed rule.
6. The reminder appears only on its behaviour triggers and never on consecutive moves.
7. The nudge appears only when a confirmed free capture exists, never reveals the square before a
   hint, and respects its budget.
8. Games are marked "with help" or "on your own" correctly, with counts saved; corrupt saved data
   is thrown away.
9. The fast-move note appears only when a lesson mistake followed a move faster than the agreed
   threshold.
10. Coach settings default correctly per level and are remembered after a reload.
11. Coaching checks stay within the agreed time budget in the test environment; when they cannot,
    nothing is shown and the game is not delayed.
12. The same position always gives the same hint and warning (repeated runs, idle and under CPU
    load).
13. All coaching text comes from the templates file, and the names test still passes.
14. The layout fits without scrolling at the Phase 1 sizes and 320x568, with a hint or warning
    showing, including with wide fonts.
15. The computer's play is unchanged: the strength suite still meets the owner's targets.
16. All earlier tests still pass.

## Out of scope

The mistakes practice screen, progress view, puzzles, mate drills and extra levels (all Phase
2c), AI calls, server functions, sign-in, databases, the talking coach, repertoire and drills,
forks, pins and skewers, sound, themes, streaks.

## Rules

Same as earlier phases (see CLAUDE.md): small labelled commits with the session trailers;
fail-first proof for every new test saved under docs/phases/ (mutation script plus raw log; never
commit a broken version). Never edit a test to pass. Flag unrequested changes and any edit to an
existing test, workflow or package script (protected; keep them to the minimum). No secrets.
Record new locked decisions in CLAUDE.md with the date. The report also includes a truth check:
every hint, warning and nudge the code produced on at least 12 generated games, re-checked
against deep searches.
