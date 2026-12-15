# Phase 2g clarify gate

The builder's questions with the default it proposed, then the overseer's answers (2026-12-14).
Everything not mentioned in the answers was agreed as proposed.

## What was checked before asking

Measured with scratch scripts outside the repo, against the local server, service workers blocked.

The board's box (x, y, width, height) today:

- 412x915 and 412x811: the game screen is steady at 16,120,380,380. The checklist, the lesson, a
  practice card and checkmate practice put it at y=66 (their name bars are hidden), puzzles at y=84.
  So opening the checklist moves the board up by 54 px.
- 360x740: game 328, shrinking to 306 with the capture sentence and a coach message.
- 360x640: game 296 to 328, 246 with the capture sentence and a coach message, 304 with the More row,
  299 with the warning row, 318 with the resign confirm; checklist 321 to 328, lesson 313 to 328,
  checkmate practice 298.
- 320x568: 218 to 296.
- 1280x800: game 650, finished game 658, checklist, lesson, practice and mates 702, puzzles 647 (the
  name bars and the tab row take the board's height on a computer).

So the overseer's cause is right for short screens (the board area shrinks first, `flex: 0 1000
auto`), and a second cause moves the board on every screen size: what shows above it depends on the
screen. A header title that wraps, a confirm row whose question takes its own line, and taken pieces
that wrap can also change heights. The root never scrolls (overflow hidden), so Chrome's address bar
seldom slides; `svh` removes the question anyway.

Headless Chromium cannot simulate Chrome's address bar: `100svh`, `100dvh` and `100lvh` are always
equal there, Pixel 7 emulation included.

Found: at 360x740 (a size no earlier test used) the busiest start screen (practice offer, level
suggestion, last game, storage note) already overflows by 50 px under the tab bar, because the
compact rules start at 700 px high. At 360x640 it has 10 px to spare (-1 with the wide font).

The board colours' marks, as colour difference (CIE76 delta E) from the plain square, light / dark:

| mark | Warm | Blue | Green |
| --- | --- | --- | --- |
| last move | 31 / 26 | 41 / 55 | 36 / 41 |
| moved square | 37 / 30 | 48 / 65 | 43 / 49 |
| check | 44 / 31 | 49 / 50 | 47 / 49 |
| lit squares | 33 / 24 | 36 / 35 | 35 / 35 |
| legal-move dot | 23 / 16 | 25 / 21 | 22 / 12 |
| black circle | 43 / 32 | 45 / 37 | 42 / 28 |
| green arrow | 46 / 43 | 51 / 57 | 46 / 38 |

Only Green's dark square falls below Warm's own minimum (the dot, the black circle, the green arrow).
The coordinates are drawn on their light halo, so they keep 4.5:1 on any square.

## The questions (as sent, in short)

0. Branch phase-2g from origin/main (f094c9e, Phase 2f merged).
1. The cause, as above; fix the 360x740 start screen as an unasked change.
2. Board geometry.
   - 2.1 Option A: one board box for every board screen at a given screen size (game, finished game,
     checklist, lesson, practice card, puzzles, checkmate practice), worked out in CSS from 100vw and
     100svh only. One column: padding, header 48, top strip 44 (34 at 600 px high or less), board,
     bottom strip 44 (34), the panel (the rest), padding. Board = min(100vw - 2 x side padding, 720px,
     100svh - fixed rows - reserved panel), the panel reserved at 200 px (168 at 700 px high or less).
     Each screen uses the strips for its own short line: the name bars in a game, the step bar in the
     checklist, the lesson's heading and name in the lesson, the dots in puzzles. Computer and
     landscape: board on the left between fixed strips, header, panel and tab bar on the right.
     Option B: game, finished game and checklist share one box; the others each their own.
   - 2.2 Board size (S, px), today and proposed (option A):
     - 412x915: 380, unchanged.
     - 412x811: 380, unchanged.
     - 390x844: 358, unchanged.
     - 360x740: 328 (306 with messages) -> 328.
     - 360x640: 246 to 328 -> 300.
     - 320x568: 218 to 296 -> about 256.
     - 1280x800: 647 to 702 -> 668.
     - 1440x900: 720, unchanged.
   - 2.3 Fixed heights:
     - The header and the name bars.
     - One action row slot (60, 52, 46 px) shared by the game row, the More row, the warning row, the
       confirm and the finished game's row.
     - The card, which fills the rest and scrolls inside itself with "Scroll down for more.".
     - The storage note, constant while a screen is open.
   - 2.4 The confirm question moves into the card; "See your lesson" moves into the finished game's
     action row; ids kept.
   - 2.5 The opening name moves into the card (muted, with the game info and undo count).
   - 2.6 Taken pieces stay on one row, smaller when more than 10.
   - 2.7 The header title may take two lines inside the fixed header; a test checks nothing
     overflows.
   - 2.8 dvh becomes svh (with a vh fallback line). Tests: (a) app.css uses no dvh, lvh or bare vh
     sizing; (b) changing the height the page's containers follow does not move the board.
3. Board colours.
   - 3.1 Warm (#efe5cf, #b08a62, default), Blue (#f3f7ff, #8fb3e8), Green (#d9e4dd, #5f8f86); squares
     only.
   - 3.2 The brief's start-screen row does not fit at 360x640. Proposed: a "Board colours" button in
     the Progress footer (or an icon button in the start screen's header).
   - 3.3 Its own screen, three boards side by side as large choices, applied and saved at once.
   - 3.4 `family-chess:board` version 1; anything unknown means Warm.
   - 3.5 Marks checked by colour difference per board against Warm's own minimum; coordinates keep
     the halo.
   - 3.6 CLAUDE.md out-of-scope list changed, dated.
4. Version number.
   - 4.1 One source, `public/js/version.js`; words in review-text.js; the number a whole number.
   - 4.2 The date: the final commit's date?
   - 4.3 A muted line at the bottom of the start screen, room found by compaction.
   - 4.4 "Version {n} is ready.": build-sw writes the release number into the worker's generated
     block, the page asks the waiting worker, with a 2 s fallback to "A new version is ready.".
   - 4.5 Fit tests: the busiest start screen with the version line; offer, suggestion, last game and
     the update offer.
5. The Phase 2f follow-ups.
   - 5.1 Keep registering after an abandoned start switch.
   - 5.2 Serve the checked answer even when cache.put fails.
6. The owner's item 5.
   - 6.1 Mate in two: forms for a capture, a capture with promotion and en passant.
   - 6.2 Mate in one with promotion (and capture with promotion).
   - 6.3 "by en passant" becomes "en passant" in MATE_LINE; the checklist stays.
   - 6.4 Fixtures and the Phase 2e truth script rerun with 0 flags.
   - 6.5 A new key for finished games' moves (history keeps none).
   - 6.6 The PGN tags.
   - 6.7 The button, "Copied.", the select-the-text fallback.
   - 6.8 CLAUDE.md.
7. Tests.
   - 7.1 Six existing fit helpers must treat the card's new scroll box (`.card-scroll`) as they treat
     `.lesson-text` (a protected test-helper change).
   - 7.2 Every other earlier test passes unchanged, or the builder stops.
   - 7.3 No change to the Playwright config, workflows, package scripts or vercel.json; the coach
     stability tests are named `z-coach-board-*` to join the coach project.
   - 7.4 The criterion 1 and 2 test design.
   - 7.5 New hooks.
   - 7.6 Fail-first and screenshots.
   - 7.7 No strength run.
8. New CLAUDE.md decisions.

## The overseer's answers (2026-12-14)

- Missed owner addition: item 6 and criterion 6c, all-time statistics.
  - Key `family-chess:stats`, version 1, checked field by field.
  - Per level and in total: played, won, drawn, lost (a resignation counts as lost), win percentage
    and games on your own. Also all-time puzzles solved, mistakes cleared and checkmate practice
    wins, shown together.
  - Filled once from the history. Earlier games beyond the history's 60 cannot be recovered: say so
    in CLAUDE.md, not on screen.
  - A corrupt store is rebuilt from the history.
  - No time played is recorded.
  - No streaks or days in a row.
  - Shown on Progress as an "All time" section; its fit is part of the Progress fit tests.
- 0.1 Yes, from origin/main at f094c9e.
- 1.4 / 5.3 Yes, fix the 360x740 start screen; flag it.
- 2.1 Option A. 360x640 dropping to 300 is accepted; Pixel sizes unchanged is what matters most.
- 2.3 / 2.4, 2.5, 2.6 / 2.7 Agreed.
- 2.8 Agreed; say plainly in the report that headless Chromium cannot simulate the address bar.
- 3.1 Agreed.
- 3.2 The Progress footer. Under it, one muted line: the version and the Licences link.
- 3.3, 3.4, 3.6 Agreed.
- 3.5 Agreed: on Green's dark square change only the marks that fall short, on Green only.
- 4.1 Agreed.
- 4.2 The date of the final commit; it does not change at merge.
- 4.3 Agreed.
- 4.4 Yes, with the 2 s fallback.
- 4.5 Agreed; fitting the update offer and the storage note together is best effort.
- 5.1, 5.2 Yes.
- 6.1 Agreed.
- 6.2 Also name a plain capture in mate in one ("Your {piece} could have taken the {captured} on
  {to} and given checkmate at once."), only where plain code proves it; same fixture and truth
  rules.
- 6.3 Agreed (the checklist's wording stays).
- 6.4 Agreed.
- 6.5 Keep the last 20 finished games in `family-chess:games`; the button copies the newest 5. Take
  the finished game in `family-chess:game` in once.
- 6.6, 6.7, 6.8 Agreed.
- 7.1 Agreed. A protected test-helper change: flag it, and keep it to treating `.card-scroll` as a
  scroll box. No other weakening.
- 7.2 If any other existing test fails, stop and report.
- 7.3 to 7.6 Agreed.
- 7.7 No strength run needed.
- 8 Agreed, plus the stats key and the games key.

## After the fresh review (2026-12-14)

The fresh review's verdict was "merge after fixes"; nothing moved the board, showed a false sentence,
lost data or reloaded mid-game. Fixed on the same branch (still Version 8):

1. The coach's message could hide below the fold of the fixed card on short phones (at 360x640 the
   scroll box is 66 px; a two-line capture sentence pushed the warning's question out of view). The
   card's lines are now: the confirm question, the coach's message, the status, the capture sentence,
   the game info, the opening name. When the coach's message or the question appears or changes, the
   card scrolls so all of it shows. Tests at 360x640 and 393x700 after a real capture with a real
   warning, and the steady-board screen check now requires the coach's line and a confirm question
   to be wholly in view.
2. Adding a level must never wipe the all-time numbers: a store may hold any of the known levels (the
   missing ones start at zero and the store is written back whole); an entry for an unknown level is
   dropped on its own; a known level with wrong numbers still makes the store corrupt (rebuilt from
   the history). In `family-chess:games` a bad entry (an unknown level, an illegal move, a result that
   does not fit) is dropped on its own and the rest kept, as practice cards are.
3. "Scroll down for more." counts only the question, the coach's message, the status and the capture
   sentence, not the game info and the opening name (still readable by scrolling).
4. The comment in `version.js` says the worker reads the number from its own cache.
5. As 2.
6. A saved game's result must fit its final position where that can be decided (checkmate,
   stalemate, too little material, threefold repetition, the fifty-move rule); a resignation is
   accepted as saved.
7. The worker's release answer checks `caches.has` before opening its cache (so it never makes an
   empty one).
8. The update offer's words are written only when they change.
9. A mate in one or two by castling has its own words: "You could have castled, moving your king from
   e1 to g1, and given checkmate at once." and "After you castle, moving your king from e1 to g1,
   whatever the computer replies, ...". Fixtures in `test/fixtures/mate-words.mjs`; the Phase 2e truth
   script also checks that castling says so.
10. The taken pieces are fitted again once `document.fonts.ready` resolves.
11. `overscroll-behavior: none` on html, body and every box that scrolls, so Chrome for Android's
    pull-to-refresh cannot slide the screen.
12. The steady-board lesson test no longer skips Show me if it does not come: it plays the moment's
    played move (always refused), waits for Show me and presses it.

One Phase 2g unit test case changed meaning with fix 2: a store holding only some levels is now kept,
so it left the list of corrupt stores (replaced by two other corrupt shapes).
