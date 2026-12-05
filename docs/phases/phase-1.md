# Phase 1 brief: play the computer

This is the brief the overseer gave the builder for Phase 1, kept as given (working-environment
details about the build sandbox are left out). The clarify questions and the overseer's answers
are in `phase-1-clarify.md`.

## The project

family-chess: a chess game that helps a beginner improve, for one family, on a phone browser in
portrait and a computer browser. Later phases add coaching, a coach you can ask questions, and
opening training. THIS PHASE BUILDS ONLY: a player plays a full game against the computer at a
strength they can beat. It must never use Chess.com's name or feature names.

## Git starting position

Check out main (it holds only "Initial commit" with a README), then create a branch named
phase-1. Never merge. Never push to main. Never force push.

## Setup (part of this phase)

1. Replace the README with a short one covering what the game is and how to run it.
2. Create CLAUDE.md at the repo root with: the project overview above; a "Locked decisions"
   section with dated entries (2026-12-04) for the stack and rules below; and a "Conventions"
   section (testing, commits). House style: UK English, no em dashes, plain words.
3. Add automated tests and a GitHub Actions workflow that runs them, plus gitleaks, on every push
   and pull request. Add Dependabot.
4. The game runs as static files served over HTTP, with no build step required to play it. Plain
   JS. Use chess.js (rules, BSD-2), cm-chessboard (board, MIT), the Stockfish.js lite
   single-threaded engine (GPL-3) in a Web Worker, and the Lichess chess-openings names data
   (CC0). Pin exact versions. Do not use Chessground. Keep third-party licence files with
   anything vendored.
5. Unit tests use Node's built-in test runner; browser tests use Playwright (Chromium). If your
   sandbox cannot download the Playwright browser, say so and rely on the GitHub Actions run for
   those tests.
6. Weaken the computer in plain code (for example choosing among several candidate moves with a
   set chance of a human-style slip), not only through Stockfish's own skill setting. Keep all
   level settings in one configuration file.
7. Deployment: the owner will connect the repo to Vercel. Make the repo deployable as a static
   site on Vercel from main, with previews per pull request. Do not create accounts or projects
   anywhere.

## Security questions (answer both in the report)

1. What does this phase touch: personal data, money, sign-in or keys?
2. Who must not be able to do what? Turn the answer into a test if one applies.

## Goal state

Opening the game shows a board where the player picks a colour and a level, then plays a
complete, legal game against the computer, with undo, seeing the name of the opening they are
playing.

## Acceptance criteria ("How we will know"; each covered by an automated test where a machine can check it)

1. WHEN the game opens, THE game SHALL show an 8 by 8 board with the standard starting position
   that fits without scrolling at 360x640, 390x844, 412x915 and 1280x800.
2. WHEN starting a game, THE player SHALL choose a colour (white, black or random) and one of
   three levels: Beginner, Improver and Club.
3. WHILE it is the player's turn, THE game SHALL accept moves by dragging and by tapping the piece
   then the square, and SHALL accept only legal moves; an illegal move returns the piece to its
   square.
4. THE game SHALL handle castling, en passant, and promotion with a choice of piece.
5. WHEN a game ends by checkmate, stalemate, threefold repetition, the fifty-move rule,
   insufficient material or resignation, THE game SHALL stop and show the result and the reason.
6. WHEN it is the computer's turn, THE computer SHALL reply with a legal move within 2 seconds in
   the test environment, using a time limit rather than a fixed depth, and the board SHALL stay
   responsive while it thinks.
7. THE computer SHALL never play an illegal move: a test plays at least 20 complete games at each
   level against a random legal mover, checking every move with chess.js.
8. THE levels SHALL meet these strength targets over at least 50 games each against a scripted
   "greedy" bot (takes the most valuable undefended piece, otherwise a random legal move),
   counting a draw as half: Beginner scores between 30 and 70 per cent; Improver at least 80 per
   cent; Club at least 95 per cent. The targets live in the configuration file; changing them is
   the owner's decision.
9. WHILE a game is in progress, THE player SHALL be able to undo, which takes back their last move
   and the computer's reply. The number of undos is saved with the game.
10. AFTER each move, THE game SHALL show the name of the opening when the position matches one in
    the openings file, and SHALL keep showing the last matched name once the game leaves known
    positions.
11. WHEN the page is reloaded mid-game, THE game SHALL restore the position, colour, level and
    undo count from the device.
12. THE player SHALL be able to resign and to start a new game at any time.
13. WHEN the game is opened a second time, THE engine files SHALL load from the browser cache
    rather than the network.
14. A post-deploy check script SHALL exist that loads a given URL, starts a game and plays one
    legal move (it will be wired to production once Vercel is connected).

## Out of scope (do not build)

Move grading, hints, coaching of any kind, AI calls, server functions, sign-in, databases,
puzzles, opening repertoire and drills, sound, themes, clocks, bot personalities, online play.

## Rules

- Small labelled commits (feat:, fix:, test:, ci:, docs:, chore:).
- Any new test must be shown to FAIL first against a deliberately broken version (never
  committed) before it is trusted. Include that evidence.
- Never edit a test just to make your own work pass. If a test or criterion looks wrong, say so
  and stop on that point.
- Changes not asked for are allowed only if flagged, justified, reversible and reported.
- No secrets, keys or tokens in any file, commit, log or message.
- Record any decision a future session must not re-argue in CLAUDE.md, dated.
- If you cannot do something, say so plainly and state exactly what you need. Never report a step
  as done unless it actually succeeded.

## Report

1. Branch name and head commit (and pull request URL if one exists).
2. git log --oneline for the branch.
3. git diff --stat from main to the head.
4. Raw test output (unit and browser).
5. Fail-first proof for each test.
6. GitHub Actions result for the head commit if visible, otherwise "not visible from here".
7. Each criterion 1 to 14: "met" plus the test name, or "not met" plus the reason.
8. Strength results: each level's score against the greedy bot, with the number of games.
9. Answers to the two security questions.
10. The dated CLAUDE.md decisions added.
11. Flagged changes, or "none".
12. Blocked or not done, and what is needed, or "none".
13. How to run the game locally.
