# Phase brief: family-chess, Phase 2d (the look, and the "Before you move" checklist)

The overseer's brief for this phase, as given to the builder (2026-12-06). One clause about the owner was
reworded for privacy before committing (agreed at the clarify gate); nothing else is changed. In the copied
mockup docs/phases/phase-2d-design/Home.dc.html the greeting with the owner's name was changed to "Hello".

Status: approved by the owner on 2026-12-06 ("yes, do the ui"). Builder: a fresh session on
`aibitsandpieces/family-chess`, Opus, high effort.

```
You are the BUILDER in the AI Potential coding build loop. I am the OVERSEER (a separate session that plans and reviews). I say what to build and how we will know it is right. You decide how to build it and you prove it works. Read CLAUDE.md first: its locked decisions and conventions govern this phase (the lesson, the coach, practice, saved data, test hooks, the templates file, the Content Security Policy).

REPORTING RULE (standing): put your report inside ONE fenced code block, with nothing outside it except one line saying the report is ready.

GIT STARTING POSITION: fetch, check out main, pull, then create a branch named phase-2d. Never merge. Never push to main. Never force push. The repo is now public (GPL-3.0-or-later): never commit anything private.

STOP FIRST: CLARIFY GATE
Before you build anything, send me a numbered list of every question or decision you would otherwise make silently, with your proposed default for each. Include every earlier test you expect to have to change because a control moves or a layout changes (with the exact assertion and why), and every workflow, package script or Playwright config change. Then wait for my answers. Do not create files or commits until I reply.

THE PHASE
Make the game friendly and engaging to look at and use on a phone held upright, and add a "Before you move" checklist that builds the habit of checking checks, captures and threats. The owner is a beginner and wants layouts that are calm, predictable and the same every time; steps must have a fixed order and a clear end; words must be literal and exact. The bar from earlier phases stands: never tell the player something false; when not sure, say nothing.

THE DESIGN (the owner chose "look A, warm club")
The design files are in docs/phases/phase-2d-design/ (copy them there from /home/claude/ui-design-ref/ in your first commit, with this brief). They are mockups in HTML with inline styles: read them for layout, sizes and colours; they are not code to ship. Main.dc.html is the game screen, Home.dc.html the start screen, Checklist.dc.html the checklist, Lesson, Practise, Puzzles, Mates, Progress the other screens, TabBar the bottom tabs. Friendly and Evening are looks the owner did not pick (ignore them). Openings.dc.html is a later phase (do not build it).
- Colours: background #f4efe6, cards #ffffff, ink #2b2a26, muted text #6b6458, green #2f6b4f (buttons, selected), dark green #1f4a37, pale green #dcebe2, button grey #ebe3d4, borders #d8cfbf and #e3d9c6, gold #f2c14e with pale gold #fff4dd and border #f0d9a8 (the practice offer), warning red only for a lost piece (#b5452a text). Board: light #efe5cf, dark #b08a62, last move highlight rgba(240,196,70,0.55). Check text contrast is at least 4.5:1 and change any colour that fails.
- Type: Inter for text and Fraunces for headings, self-hosted (font-src is 'self'; never load anything from another site). Vendor them under public/vendor/<font>@<version>/ with their OFL licence files, list them on the Licences page, and keep files small (woff2, only the weights used). If self-hosting either is a problem, propose the system font stack at the clarify gate instead.
- Icons: small inline SVG line icons, never emoji, decorative ones aria-hidden, icon-only buttons with an aria-label from the templates file.

WHAT TO BUILD
1. Start screen (Home.dc.html): a greeting and heading, the colour and level choices as large buttons in a card, the Coach switch, a big "Start game" button; under it the practice offer card when cards are due and a "last game" row that opens the saved lesson when there is one. No name is shown unless one is set (there is no name setting in this phase: use a greeting without a name).
2. Bottom tab bar on the non-game screens: Play (the start screen), Practise (your mistakes and checkmate practice), Puzzles, Progress (How you are doing, and the Licences link). The tab bar is hidden during a game, the lesson and the checklist; those screens get a back or close button at the top. The rule from Phase 2c stands: practice screens open only when no game is in progress (decide at the clarify gate what the tabs do when a game is saved and unfinished; default: tabs are not shown until that game is finished, resigned or abandoned with New game and its confirm).
3. Game screen (Main.dc.html): a name bar above the board for the computer (its level) and one below for the player (the opening name, which must not be cut off: let it wrap or shrink); beside each, the pieces that side has taken, in a fixed order (queen, rooks, bishops, knights, pawns), and the material difference as "+N" next to the side that is ahead (values P1 N3 B3 R5 Q9; promotions counted correctly; nothing shown when level). The last move highlighted on the board; when the player picks up a piece, its legal moves marked (dots, rings for captures); the king in check marked. The coach and status messages in one card under the board with a small heading. Buttons in one row: Undo, Checklist, Hint (with hints left), More (Resign and New game, each still needing its confirm tap). Move animation as cm-chessboard already does it.
4. "Before you move" checklist (Checklist.dc.html), opened from the game screen on the player's turn, six steps in this fixed order, one at a time, with a step bar showing where you are and Previous and Next:
   1. Their move: what did the computer's last move do?
   2. Attacked: which of my pieces are attacked?
   3. Checks: which moves give check?
   4. Captures: which captures can I make, and is the piece defended?
   5. Threats: which moves attack one of their pieces?
   6. Safe? Pick your move, then picture the board after it: can they check me? Can they take something for free? If both answers are no, play it.
   Each step first shows only its question (the player thinks). A "Show me" button on steps 1 to 5 then lights the squares and gives plain facts worked out by plain code only, never the engine and never a judgement of which move is best: step 1 the piece that moved and the squares it now attacks; step 2 each attacked piece of mine with "attacked by N, defended by N"; step 3 every checking move; step 4 every capture with what it takes and whether that piece is defended (the count of defenders, not a verdict); step 5 every move that attacks one of their pieces it does not attack now. When a step has nothing, it says so plainly ("None of your pieces are attacked."), which is a full answer. Step 6 has no Show me. Closing the checklist returns to the game exactly as it was. The step texts follow the owner's checklist; exact words in the templates file.
   Help rules: opening the checklist and reading the questions is not help. Pressing "Show me" on any step counts as help (the game is then not "on your own") and is counted in the coach data. Decide at the clarify gate whether these counts need a new saved-game version (default: extend version 2's coach data with checks shown, validated field by field; an old save still loads).
5. Restyle the lesson, practice card, puzzles, checkmate practice and progress screens to the same look (Lesson, Practise, Puzzles, Mates, Progress .dc.html), keeping every behaviour, word and rule from earlier phases.
6. Follow-up from Phase 2c: the Phase 2b test "C11 coach speed: with an engine five times slower the check runs out of time" assumes a slow machine and fails on GitHub's faster runners for public repos (the check finished in 918 ms). Make it machine-independent without weakening what it proves (for example measure the engine's speed first and slow it enough to pass the budget, or hold its answers back). This edit to an earlier test is agreed; show it fails first against broken code.
7. All words in review-text.js (UK English, plain, no em dashes, no Chess.com names or feature names, nothing that presents silence as safety). No Chess.com look: original layout and colours as in the design.

SECURITY QUESTIONS (answer both in your report)
1. What does this phase touch: personal data, money, sign-in or keys?
2. Who must not be able to do what? Turn the answer into a test if one applies.

ACCEPTANCE CRITERIA ("How we will know"; each covered by an automated test where a machine can check it)
1. Every screen matches the design's structure (name bars, captured pieces, coach card, button row, tab bar where it belongs) and fits without scrolling or overlap at 320x568, 360x640, 390x844, 412x915 and 1280x800, with the wide font, on every screen.
2. Captured pieces and the material difference are right for fixture games, including promotion, en passant, castling, undo and take-back, and after a reload.
3. The last move, legal moves of a picked-up piece, and check are marked, and the marks follow undo and take-back.
4. The checklist's six steps come in the fixed order; questions show before facts; every fact Show me gives is true for fixture positions (unit tests check each step against chess.js, including pins, en passant and promotion); nothing it says names a best move; closing it leaves the game unchanged; Show me counts as help and opening it does not.
5. The tab bar appears only where it belongs, never during a game, the lesson or the checklist, and never lets a practice screen open over an unfinished game.
6. Fonts are self-hosted with their licences listed; the game asks no other site for anything and has no policy violations.
7. All new words come from the templates file; the names tests pass; text is set with textContent.
8. Every icon-only button has an aria-label; text contrast is at least 4.5:1 on the design's colours (a test checks the colour pairs used).
9. The C11 timing test passes on fast and slow machines and still fails when the check is not cut off.
10. All earlier tests pass, apart from edits agreed at the clarify gate, each shown to be forced by a moved control and not hiding a bug.

OUT OF SCOPE (do not build)
Themes or a look switcher, sound, a name setting, avatars or photos, the Openings screen, forks and opening lessons (Phase 3), AI calls, server functions, sign-in, streaks, timers, clocks.

RULES
Same as earlier phases (see CLAUDE.md): small labelled commits ending with the session trailer lines, fail-first proof for every new test saved under docs/phases/, never edit a test to pass, flag unrequested changes and any edit to an existing test, workflow, package script or Playwright config (protected), no secrets, record new locked decisions in CLAUDE.md with the date, commit and push as you go (server restarts happen often: push after every commit or two), push phase-2d and report; the overseer opens the pull request.

REPORT (inside one fenced code block)
Branch and head; git log; diff stat; raw test output (unit, patterns, coach, browser, legality, strength if anything touching levels or move choice changed); fail-first proof; each criterion 1 to 10 met or not with test names; security answers; new CLAUDE.md decisions; flagged changes (every earlier test edited, with the reason); blocked or not done; how to see it locally; screenshots of every screen at 390x844 saved under docs/phases/phase-2d-screens/.
```
