# Phase 2d clarify gate

The builder's questions with the default it proposed, then the overseer's answers (2026-12-06).
Everything not mentioned in the answers was agreed as proposed.

## The questions (as sent)

A. Docs and privacy
1. The brief names a medical detail about the owner and the repo is public. Default: copy the brief
   word for word except that clause, reworded to "The owner is a beginner and wants layouts that are
   calm, predictable and the same every time", with a note. Copy all mockups unchanged.

B. Fonts
2. Self-host Inter and Fraunces from @fontsource/inter 5.3.1 and @fontsource/fraunces 5.3.1 (OFL-1.1),
   exact-pinned devDependencies, copied by `npm run vendor` (latin woff2 only: Inter 400, 600, 700,
   Fraunces 600, about 91 KB) with LICENSE into public/vendor/<font>@5.3.1/. font-display: swap.
   Licences page entries. scripts/serve.mjs learns the woff2 type (flagged). vercel.json already has
   font-src 'self'.

C. Layout and navigation
3. No board on the start screen (as Home.dc.html); Phase 2c's 760 px rule becomes moot.
4. Tab buttons reuse the ids: Puzzles = #open-puzzles, Progress = #open-progress, Practise =
   #open-mates (a hub: "Practise", a "Your mistakes" card, then the existing #mates choose state with
   #mates-heading "Checkmate practice" as its section label), Play = new #tab-play. No "Coming later"
   openings row.
5. Keep a back arrow at the top left on tab screens too (#puzzles-back, #progress-back, #mates-back),
   so every screen but the start screen has one in the same place. aria-labels from the templates.
6. Tab bar on the start screen, the Practise hub, Puzzles and Progress; hidden on the game, lesson,
   checklist, a card session and checkmate practice while playing.
7. A game in progress always shows the game screen, with no tabs. The game's back arrow during an
   unfinished game asks its own confirm; after the end it goes straight to the start screen.
8. After a game ends, the back arrow and New game go to the start screen keeping the finished game and
   its lesson until Start; the start screen shows "Last game: ..." with "See your lesson", which opens
   the finished game's screen (as a reload does). A lesson analysis still running is stopped on leaving
   and runs again on opening (identical results with node-limited searches). Forces review.spec:175.
9. Wide screens: board left with the name bars, panel right; other screens one centred column.

D. Start screen
10. Greeting "Hello" (same every time), heading "Ready for a game?", #status as a muted line. Keep
    "Your colour", "Level", "Start" and "Coach".
11. Native radios inside labels styled as large buttons (keeps the C2 test). #level-hint in the card.
    The practice offer as the gold card, #practice-start ("Practise") unchanged. No "About 2 minutes".

E. Game screen
12. Name bars: computer (icon, "Computer", level) and player (icon, "You", #opening with its words,
    wrapping). Captured pieces from cm-chessboard's piece sprite, never glyphs; fixed order; aria-labels.
13. Capture list from the move history; "+N" from the material on the board (promotions right).
    Hooks: #computer-bar and #player-bar with data-taken and data-ahead.
14. Board marks (last move, legal moves of a picked-up piece, check) by our own cm-chessboard extension
    in its own group with fc-* classes, never ".marker". Game screen only. Hooks on #board:
    data-last-move, data-legal, data-in-check.
15. One card: #status as its small heading, #coach as the body, a muted foot line with #game-info and
    the undo count; the lesson's progress there after the end.
16. Row: Undo, Checklist, Hint, More. Hint hidden when hints are off. More swaps the row for Resign,
    New game, Close; each keeps its confirm; a warning's buttons wait while it is open. After the end
    the row is New game.

F. Checklist
17. Its own screen (data-screen "checklist"), board input off, closing restores the game exactly,
    reopening starts at step 1. Hooks on #checklist: data-step, data-revealed, data-lit, data-count.
18. Definitions: step 1 the moved piece, what it took, check, the squares it attacks (castling: king and
    rook; promotion named; none yet said plainly); step 2 attacked by = enemy pieces that could legally
    take it on their turn, defended by = my legal recaptures after the cheapest attacker takes; step 3
    every checking move, never naming mate; step 4 every legal capture and the opponent's legal
    recaptures; step 5 every legal non-capture after which the moved piece could legally take a piece
    (not the king) it could not take before. Fixed order. Empty steps say so.
19. Each Show me press counts once in a new coach count `checks`; a shown step stays shown when
    revisited in the same opening. checks > 0 means not "on your own".
20. Version 2 coach data extended: counts with or without `checks`; old saves load. The checklist in
    every game; Show me not offered in a version 1 game.

G. Other screens
21. Restyle only; every word and control kept; small new words listed.
22. Phase 1 words stay where they are; new words in review-text.js (TABS, HOME, BOARD_BARS, A11Y,
    CHECKLIST); aria-labels set from JS.

H. Colours
23. A unit test checks every text colour pair at 4.5:1 or more. The mockup's board coordinates fail
    (about 2.6:1): #6b4f33 on light squares, #2b2a26 on dark. Disabled buttons exempt.

I. C11
24. Hold node-limited answers that start after the move (the test sets a flag just before the move);
    a stop releases them. Fail-first with a copy that ignores the budget.

J. Security
25. No personal data, money, sign-in or keys. Tests: no other site, no policy violations, tampered
    `checks` refused, textContent only.

K. Earlier tests to change (forced)
- O1 Resign and New game under More: one added `#more` click before each mid-game click
  (computer:52, practice-fixes:120, resign-new:9, 13, 26, 38, 48, review:207, robustness:13,
  setup:30, undo:47, z-coach-warning:81).
- O2 No board on the start screen: layout.spec C1 start-screen board-size assertion dropped (the rest
  kept); setup.spec "the board takes no moves until a game is started" becomes "not shown and
  unchanged"; progress.spec:90 toBeVisible becomes toBeHidden.
- O3 Licences link on Progress: security.spec "licences" clicks #open-progress first.
- O4 review.spec:175 moves after the next game starts.
- O5 vendor.test.mjs:59 folder list gains the two font folders; a new test checks the font copies.
- O6 z-coach-speed C11 and coach-helpers (agreed).
No Playwright config, workflow or package script changes; package.json gains two devDependencies.

L. Other
26. Screenshots by docs/phases/phase-2d-screens.mjs into docs/phases/phase-2d-screens/.
27. New CLAUDE.md decisions dated 2026-12-06.

## The overseer's answers

- A1. Agreed. Reword exactly as proposed and note it; never put the owner's health or any medical
  detail in the repo, commits or logs. In the copied Home.dc.html change the greeting with the
  owner's name to "Hello" (noted). The other 12 mockups unchanged. Brief at docs/phases/phase-2d.md,
  mockups in docs/phases/phase-2d-design/.
- B2. Agreed.
- C3 to C9. All agreed. Keep back arrows on tab screens too (a back control in the same place on every
  screen except the start screen: predictable). The game's back arrow during an unfinished game asks
  its own confirm and then abandons the game like New game.
- D10, D11. Agreed.
- E12 to E15. Agreed.
- E16. Keep the brief's order: Undo, Checklist, Hint, More (check first, then ask for help). The rest
  agreed.
- F17 to F20. Agreed, with: step 3 never says which check mates; step 5's words must say plainly that
  "it" is the moved piece (for example "Moves where the piece you move attacks a piece it did not
  attack before"), so the fact is literally true without discovered attacks; captures that also attack
  something new stay in step 4 only; step 2 has no verdicts. Each step's facts unit-tested against
  chess.js for pins, en passant, promotion, castling and check, and a truth script
  (docs/phases/phase-2d-checklist-truth.mjs) runs every step over all positions of the nine messy
  fixture games and the Phase 2c truth games against an independent brute-force count from chess.js;
  report its counts.
- G21, G22. Agreed.
- H23. Agreed.
- I24. Agreed.
- J25. Agreed.
- K. O1 to O6 agreed as forced edits (each one added line or moved assertion exactly as listed, nothing
  weakened); flag each in the report. Run legality, unit, patterns, coach and the whole browser suite;
  strength not needed (levels and move choice do not change).
- L26, L27. Agreed.

## Addition from the owner (through the overseer, 2026-12-06): criterion C3b

When a piece is taken the owner does not always remember what he lost. So:
1. After any move that captures (the computer's or the player's, en passant included), the card under
   the board says it plainly as well as the usual status ("The computer took your knight on f3.",
   "You took the computer's bishop on c5."), in plain code from the move itself; a promotion with
   capture names the piece taken; nothing is shown for a move without a capture. It stays until the
   next move and follows undo, take-back and reload (it describes the last move on the board).
2. In the name bars, the piece taken by the last move is marked (a pale gold ring) until the next move.
3. Hooks: #board gets data-last-capture (for example "n", or empty); the card's sentence is
   #capture-note (data-by "player" or "computer"); each name bar gets data-latest.
Tests: fixture games with a normal capture, en passant, a capture with promotion, a move without
capture, undo and reload. No other scope change.

## Decision after the report (overseer, 2026-12-07)

The Phase 2b test z-coach-warning C4 "Resign pressed while the move is checked" is made
machine-independent in the same spirit as C11 (agreed protected edit): no slowed engine; the check's
answers are held back until Resign has been pressed and its confirm shows, then released, so the
warning arrives exactly while the confirm shows. Its assertions stay exactly as they were.
Fail-first: a copy where the warning's buttons do not wait for the confirm must fail it (S02).

## The fresh review of 8afa798 (overseer, 2026-12-07): folded in

Must fix: S1 (in check, "None of your other pieces are attacked."), S2 ("Your king is in check now."
instead of "It gives check."), S3 (coach marks hidden while the checklist shows, restored on close).
Should fix: S4 (44 px controls on every size), S6 (roles, live regions, focus). Nits: N1 (engine
messages on the start screen with a finished game kept), N2 (coordinates keep 4.5:1 on marked
squares), N3 (step names at least 11 px), N4 (one sentence per promotion move naming its choices;
the truth script checks it), N5 (older saved game line), N6 (long facts say they scroll), N7 (the
"closing leaves the game unchanged" check covers a hint in progress). N8 left alone, as asked.
