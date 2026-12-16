# family-chess

## Project overview

family-chess is a chess game that helps a beginner improve, for one family, on a phone
browser in portrait and a computer browser. Later phases add coaching, a coach you can ask
questions, and opening training.

Phase 1 built this: a player plays a full game against the computer at a strength they can
beat. Phase 2a adds a short lesson after every finished game, built in plain code with the
engine confirming every claim (no AI), and human-style mistakes for Beginner. Phase 2b adds a
coach during the game (hints in three steps, a fading blunder warning, a behaviour-triggered
reminder and a nudge), on the same pattern finder with the engine confirming every claim, and
makes each lesson moment ask for the better move first. Phase 2c adds practice spread over
days: "Your mistakes" cards from lesson moments and warnings (back at 1, 3, 7 and 14 days),
ten starter puzzles a day, checkmate practice against a lone king, a progress view, the Learner
level, and move up or down suggestions. Phase 2d gives the game its look ("warm club", calm and the
same every time, phone upright first): a start screen with a tab bar, name bars with the pieces each
side took, one card for status and coach messages, marks for the last move, legal moves and check,
the sentence saying what the last move took, and a "Before you move" checklist of six steps whose
facts come from plain code only. Phase 2e shows the whole checkmate of a mate in two: exact words,
the computer's reply on the board, the player finding the mate, and a step-by-step replay. Phase 2f
makes it a home-screen app that works with no internet at all (a manifest, our own icons and a
versioned service worker), with new versions brought in only from the start screen or at the next
start of the app. Phase 2g keeps the board in one size and place on every screen with a board
(worked out from the screen size only), adds three board colours, a version number the owner can see,
all-time numbers on Progress, a button that copies the last games as text, and the owner's three
wording fixes for the mate words. Phase 2h (Version 9) gives it a new home-screen icon: our own cream
knight on the felt green, drawn as a pair with family-solitaire's icon. Version 10 names the app "Chess". Version 11
(Phase 2j) makes a wrong try always go back on the screen, takes the number out of the practice offer, and
lets the back arrow keep a game in progress for "Continue your game". The game must never use
Chess.com's name or feature names.

Out of scope until a later phase says otherwise: AI calls, server functions, sign-in, databases,
the talking coach, forks and opening lessons (Phase 3), opening repertoire and drills, pins,
skewers and other endgame patterns, sound, themes of the whole app (board colours are allowed since
Phase 2g, see below), clocks, timers, streaks, bot personalities,
online play, an APK or Play Store package, push notifications, background sync.

## Where things are

- `public/`: everything the browser gets. This is the whole site (Vercel serves only this folder).
  - `public/js/levels.js`: every level setting and the strength targets. One file only.
  - `public/js/game.js`: rules, undo, results and saving format (chess.js underneath).
  - `public/js/choose-move.js`: how the computer is weakened, in plain code.
  - `public/js/engine.js`: UCI talk with Stockfish, used by the browser and the tests.
  - `public/js/app.js`: the game screen.
  - `public/js/slips.js`: Beginner's human-style slip kinds, in plain code.
  - `public/js/patterns.js`: the pattern finder's plain-code checks (no engine).
  - `public/js/review.js`: the after-game analysis, its settings, moments, lesson and tries.
  - `public/js/review-text.js`: every word of the lesson screen. One file only.
  - `public/js/review-screen.js`: the lesson screen.
  - `public/js/board-show.js`: how the try boards (lesson, practice cards, the mate line, puzzles)
    set a position and make sure the pieces drawn match it (Phase 2j).
  - `public/js/timers.js`: timeouts and a stopwatch that count only while the page is visible.
  - `public/js/coach.js`: the coach's checks during play (engine confirmed), its settings, the
    record, the warning budget and the mistakes kept for practice.
  - `public/js/coach-state.js`: the coach data saved with a game (no engine, no drawing).
  - `public/js/coach-screen.js`: the coach on the game screen.
  - `public/js/practice.js`, `puzzles.js`, `mates.js`, `history.js`: Phase 2c's practice cards,
    puzzles, checkmate practice and game history, in plain code; `practice-screen.js`,
    `puzzles-screen.js`, `mates-screen.js`, `progress-screen.js`: their screens.
  - `public/data/puzzles.json`: the starter puzzles, picked by `scripts/pick-puzzles.mjs`
    (sources in `data/puzzles/`).
  - `public/js/checklist.js` (the checklist's facts, plain code, no words), `checklist-screen.js`,
    `highlights.js` (the board marks extension), `material.js` (taken pieces, "+N", last capture):
    Phase 2d.
  - `public/js/mate-line.js` (the reply, the fallback, the mate shown and the words, plain code and
    one engine search) and `mate-line-screen.js` (the second half and "Show the checkmate", shared
    by the lesson and the practice cards): Phase 2e.
  - `public/sw.js` (the service worker: hand-written, with one block written by
    `scripts/build-sw.mjs`), `public/js/updates.js` (its page side: registering, the new version
    waiting, "Use it now"), `public/manifest.webmanifest` and `public/icons/` (the home-screen
    icons, drawn by `scripts/build-icons.mjs` from the SVG sources in `assets/icons/`): Phase 2f.
  - `public/js/version.js` (the release number and date, the one place they live), `version-line.js`,
    `board-colours.js` (the colours and their saved choice), `colours-screen.js`, `stats.js` (all-time
    numbers), `games.js` (the last finished games and their PGN): Phase 2g.
  - `public/vendor/<name>@<version>/`: third-party files with their licences (fonts:
    `public/vendor/inter@5.3.1/`, `public/vendor/fraunces@5.3.1/`).
  - `public/data/openings.json`: opening names, generated (see below).
- `scripts/`: local server, vendoring, openings generator, post-deploy check, fixture pickers,
  the coach's long-search checks (`coach-deep.mjs`, never shipped), and Phase 2f's service worker
  list generator (`build-sw.mjs`, `npm run sw`) and icon maker (`build-icons.mjs`, `npm run icons`).
- `assets/icons/`: the icons' SVG sources and `made-from.json` (never shipped).
- `test/unit/`, `test/engine/`, `test/browser/`: Node unit tests, engine games and pattern
  checks, Playwright. `test/fixtures/`: fixture positions and games, with `SOURCE.md`.
- `docs/phases/`: each phase's brief, clarify answers and fail-first evidence
  (`docs/phases/phase-2d-design/`: the Phase 2d mockups, for reference, never shipped).

## Locked decisions

Do not re-argue these. Change one only with the owner's agreement, and date the change.

- 2026-12-04: **Stack.** Static files served over HTTP, no build step to play. Plain JavaScript
  as native ES modules with relative imports and no bundler. (The clarify answer agreed an
  import map; relative imports were used instead so the Content Security Policy needs no
  inline script. Same effect, nothing to build.)
- 2026-12-04: **Libraries, exact versions.** chess.js 1.4.0 (BSD-2) for the rules; cm-chessboard
  8.15.8 (MIT) for the board; Stockfish.js 19.0.1 lite single-threaded (GPL-3) in a Web Worker
  for the engine; Lichess chess-openings at commit 48a8c0e733facfdc9a3723fe882e51ec28014074
  (CC0) for opening names. Never Chessground.
- 2026-12-04: **No Chess.com names.** No shipped text may use Chess.com's name or its feature
  names. The one exception is the copyright notice at the top of the vendored Stockfish.js
  file ("(c) 2026, Chess.com, LLC"), which the GPL requires us to keep and which is never
  shown in the game. `test/unit/names.test.mjs` enforces this.
- 2026-12-04: **Vendoring.** chess.js and cm-chessboard are exact-pinned devDependencies;
  `npm run vendor` copies them into `public/vendor/`, and a test fails if the copies differ
  from `node_modules`. So a Dependabot bump fails CI until someone runs `npm run vendor`,
  updates the version in the import paths, and commits. Added 2026-12-06 (Phase 2d): the fonts
  (@fontsource/inter and @fontsource/fraunces 5.3.1) are exact-pinned devDependencies too, and
  `npm run vendor` copies only the latin woff2 files used (Inter 400, 600, 700; Fraunces 600) and
  their licences into `public/vendor/<font>@<version>/`; `test/unit/fonts.test.mjs` checks them.
  Added 2026-12-15 (Phase 2j, agreed at the clarify gate): `public/js/board-show.js` uses internals of
  the vendored cm-chessboard 8.15.8 (`view.redrawPieces()`, `view.piecesGroup`, the drawn pieces'
  `data-square` and `data-piece`, `positionAnimationsQueue`); `test/unit/board-show.test.mjs` fails if
  a new version no longer has them, so a bump cannot break the redraw guard silently.
- 2026-12-04: **Stockfish is vendored by hand** (the npm package is 161 MB because it bundles
  the full nets, so it is not installed). Dependabot will not offer updates. To update:
  1. `npm pack stockfish@<new version>` in an empty temporary folder, and check the tarball's
     shasum against `npm view stockfish@<new version> dist.shasum`.
  2. Copy `bin/stockfish-<n>-lite-single.js`, `bin/stockfish-<n>-lite-single.wasm` and
     `Copying.txt` into a new folder `public/vendor/stockfish@<new version>/`, with the same
     `package.json` (`{ "type": "commonjs" }`) as the old folder, and delete the old folder.
  3. Update the paths in `public/js/app.js`, `test/engine/node-engine.mjs`,
     `public/licences.html` (including the source link tag) and the tests.
  4. Record the new SHA-256 values in `test/unit/vendor.test.mjs`.
  5. Run every test, including the full strength suite, and retune `levels.js` if a target fails.
- 2026-12-04: **Opening names.** `public/data/openings.json` is generated by
  `scripts/build-openings.mjs` from the pinned TSV files in `data/chess-openings/`, and both are
  committed. A test checks the TSV checksums and that regenerating gives the identical file.
  Positions are matched by the first four FEN fields, so transpositions get the name. When two
  lines reach one position the longer line wins. The last matched name stays once the game
  leaves known positions; after an undo it is worked out again from the moves that remain.
- 2026-12-04: **Engine and levels.** The engine always searches with a time limit
  (`go movetime`), never a fixed depth. The computer is weakened in plain code: several
  candidate moves (MultiPV), a random pick among those within a centipawn window of the best,
  and a set chance of a slip (a human-style slip at Beginner, a random candidate above that).
  Changed 2026-12-05 (owner's agreement, through the overseer, in the Phase 2a plan): Beginner's
  slips were "a random legal move"; they are now human-style slips (`slipFrom: "human"`,
  weighted by `slipKinds`) from the plain-code kinds in `public/js/slips.js`: overlooking the
  threat made by the opponent's last move, missing a capture that wins material, and moving a
  piece to a square where it can be won. If no kind applies there is no slip; Beginner never
  falls back to a random legal move. One Phase 1 assertion in `test/unit/levels.test.mjs` was
  changed to allow `"human"`.
  Changed 2026-12-05, agreed by the owner on 2026-12-05 (fix round 3): the after-game analysis and the
  lesson's try judging search with a node count (`go nodes`, about 600 nodes per millisecond of
  the settings in `public/js/review.js`), each after `ucinewgame`, so the same game gives the same
  lesson on every run and every device speed. The computer's own moves still always use
  `go movetime`; no level sets a node count, and a test checks that.
  Stockfish's Skill Level is one input, never the only weakening. Each level waits at least
  `minReplyMs` (about 400 ms) before replying, and replies stay under 2 seconds. All of this
  lives in `public/js/levels.js`.
- 2026-12-04: **Strength targets are the owner's decision.** Against the greedy bot over at
  least 50 games, a draw counting half: Beginner 30 to 70 per cent, Improver at least 80 per
  cent, Club at least 95 per cent. Added 2026-12-06 (owner-set at the Phase 2c clarify gate):
  Learner 50 to 80 per cent, and its score must sit between Beginner's and Improver's in the
  same run. They live in `levels.js`. If a target cannot be met, report
  it; never change the targets to pass.
- 2026-12-04: **The greedy bot.** It takes the most valuable undefended piece (undefended: after
  the capture, no legal reply captures on that square; values P 1, N 3, B 3, R 5, Q 9; ties at
  random), otherwise plays a random legal move. Games alternate colours, use fixed seeds, and a
  game still going at 400 half-moves counts as a draw.
- 2026-12-04: **Strength suite in CI.** It runs as a separate workflow on pull requests into main
  and by hand, not on every push, to save Actions minutes on a private repo. Every phase must
  still run the full suite locally and report the raw results.
- 2026-12-04: **Draws.** The game ends automatically at threefold repetition and at the
  fifty-move rule (as chess.js does), not by claim. Simpler for a beginner.
- 2026-12-04: **Undo.** Unlimited, counted, and the count is saved with the game. It takes back
  the player's last move and the computer's reply; while the computer is thinking it takes
  back only the player's move. No undo after the game ends in this phase.
- 2026-12-04: **Resign and New game** in the middle of a game each need a confirm tap. After the
  game ends, the final position and result stay on screen.
- 2026-12-04: **Saving.** One game in `localStorage` key `family-chess:game`, as versioned JSON
  (version 1: start FEN, moves, colour, level, undo count, resigned). Anything corrupt or
  unknown is thrown away and a fresh start is shown. Last colour and level choices are kept in
  `family-chess:prefs`. Changed 2026-12-06 (Phase 2b, agreed at the clarify gate): a game started
  since Phase 2b is saved as version 2, the version 1 fields plus `coach` (the Coach settings the
  game started with, its budgets, counts of hints, nothing-found hints, warnings, take-backs,
  nudges and reminders, the visible time of each player move, and the reminder and hint state),
  checked field by field in `public/js/coach-state.js`. Version 1 still loads, with the coach off
  for that game. Changed 2026-12-06 (Phase 2d, agreed at the clarify gate): version 2's counts may
  also hold `checks` (presses of the checklist's Show me); a version 2 game saved without it still
  loads (it counts as 0) and new games always write it. Added 2026-12-07 (Phase 2f, agreed at the
  clarify gate): an update can load a game saved by the previous version (a game in progress when
  the app was closed goes on in the new version at the next start), so a change to the save format
  must always keep loading the older version, in every future phase.
- 2026-12-04: **Test hooks.** Browser tests reach special positions by writing a saved game into
  `localStorage` before loading, and read state from data attributes on `#board` and
  `#status`. No debug switches or test-only code in the shipped game. Extended 2026-12-05:
  the lesson also exposes `data-review`, `data-progress`, `data-step`, `data-lesson`,
  `data-moments`, `data-try`, and for a moment `data-moment-type`, `data-fen`, `data-played` and
  `data-better`, on `#review`. Extended 2026-12-06 (Phase 2b): `#review` adds `data-revealed` and
  `data-fast-note`; `#coach` exposes `data-coach` (the message showing), `data-hint-step`,
  `data-hint-kind`, `data-hints-left`, `data-warnings-left`, `data-check` and `data-check-ms` (the
  last warning check), `data-turn-check`, `data-prepared` and the turn check's `data-fact-kind`,
  `data-fact-move` and `data-fact-capture`; `#game-info` has `data-help`; `body` has
  `data-warning` and `data-coach-on`. Tests may also wrap the browser's Worker to hold back the
  engine's answers (as the Phase 2a engine-failure tests do). Extended 2026-12-06 (Phase 2c):
  tests set the date with Playwright's clock (`page.clock`) and a fixed time zone; `#practice`
  exposes `data-state`, `data-count`, `data-index`, `data-key`, `data-fen`, `data-played`,
  `data-try`, `data-revealed`, `data-last-try`, `data-input` and `data-better` (empty until the
  answer is revealed); `#puzzles` exposes `data-state`, `data-index`, `data-puzzle`, `data-theme`,
  `data-date`, `data-step`, `data-fen`, `data-result`, `data-solved-today`, `data-last-try` and
  `data-input`; `#mates` exposes `data-state`, `data-drill`, `data-start`, `data-fen`,
  `data-pending`, `data-last-reply` and `data-input`; `#progress` exposes `data-enough` and
  `data-need`, and each row `data-row`, `data-last` and `data-before` (the lesson rows also
  `data-last-games` and `data-before-games`, added after the Phase 2c fresh review); `#practice-offer` has
  `data-due`, `#level-hint` `data-suggest`; `body` has `data-screen` (`setup`, `practice`,
  `puzzles`, `mates`, `progress`, as well as `game` and `lesson`) and `data-start-extra`. The new
  screens also set `data-board` on `#board`. Extended 2026-12-06 (Phase 2d): `#board` has
  `data-last-move`, `data-legal`, `data-in-check` and `data-last-capture`; `#computer-bar` and
  `#player-bar` have `data-taken`, `data-ahead` and `data-latest`; `#capture-note` has `data-by`;
  `#checklist` has `data-step`, `data-revealed`, `data-lit` and `data-count`; `#hub-mistakes` has
  `data-due`; `#status` has `data-prompt`; `body` has `data-layout` (`board` or `plain`) and
  `data-screen` also `checklist`. The board's own marks use `fc-*` classes in their own group, never
  the Markers extension's `marker` classes. Extended 2026-12-07 (Phase 2e, agreed at the clarify
  gate): `#review` and `#practice` also have `data-half` (`""`, `first`, `second`, `done`),
  `data-defence`, `data-defence-by` (`engine` or `fallback`), `data-mate-try`, `data-mate-state`
  (`""`, `waiting`, `right`, `answer`, `revealed`, `skipped`), `data-mate` and `data-line-step`;
  `data-try` and `data-revealed` keep their meaning (the first half). Extended 2026-12-07 (Phase 2f,
  agreed at the clarify gate): `#update-offer` has `data-state` (`ready` once a new version is
  waiting, shown or not; otherwise `""`); tests may read the service worker's state through
  `navigator.serviceWorker` and `caches` in `page.evaluate`.
- 2026-12-04: **Caching.** Engine and other vendored files are cached by HTTP headers
  (`Cache-Control: public, max-age=31536000, immutable` for `/vendor/`), not a service worker.
  So a changed vendored file must always get a new versioned folder name.
  Changed 2026-12-07 (owner's agreement, Phase 2f brief): there is now a service worker,
  `public/sw.js`, so the game works with no internet. Vendored files keep their immutable headers
  and versioned folders. `/sw.js` itself is served with `Cache-Control: no-cache, no-store,
  must-revalidate` (a rule in `vercel.json`, which `scripts/serve.mjs` applies too) and registered
  with `updateViaCache: "none"`, so new versions are always found. Every other file keeps the
  default `public, max-age=0, must-revalidate`. The worker keeps every file under `public/` except
  itself, listed with its SHA-256 in a generated block (`npm run sw`, `scripts/build-sw.mjs`); the
  cache is named `family-chess-<VERSION>`, VERSION worked out from those hashes and the worker's own
  code. `test/unit/app-sw.test.mjs` fails if the block is out of date, so after changing any file
  in `public/` run `npm run sw` and commit `public/sw.js`.
- 2026-12-04: **Local server.** `scripts/serve.mjs` (no dependencies) serves `public/` with the
  headers from `vercel.json`, so local runs and tests behave like Vercel.
- 2026-12-04: **Security headers.** `vercel.json` sets a Content Security Policy (scripts from
  this site only, plus `wasm-unsafe-eval` for the engine), nosniff, no referrer, no framing.
  `style-src` allows `'unsafe-inline'` because cm-chessboard sets style attributes (the dragged
  piece, coordinate size); scripts stay strict. Tests check that the game asks no other site
  for anything and has no policy violations.
- 2026-12-04: **Hosting.** Vercel serves `public/` as a static site from main, with a preview
  for every pull request. The owner connects the repo; agents never create accounts or
  projects. The game is at an unlisted address with no sign-in for this phase.
- 2026-12-04: **Licences.** The game's Licences page lists each third-party part, its licence
  and Stockfish's corresponding source (nmrugg/stockfish.js tag v19.0.1). Licence files stay
  beside vendored files. Inter and Fraunces (SIL Open Font Licence 1.1) are listed too (Phase 2d).
  Changed 2026-12-06 (owner's decision, through the overseer): this
  project's own code is licensed under the GNU GPL version 3 or later (`LICENSE`, the same text
  as Stockfish's `Copying.txt`), and the repo is public. This closes the Phase 0 open-source
  question.
- 2026-12-04: **Node 22**, set in `.nvmrc` and `engines`, matching the build sandbox so local
  proof equals CI. Node 22 reaches end of life in April 2027: move to the current LTS before then.
- 2026-12-04: **Playwright 1.65.2 with Chromium** for browser tests.
- 2026-12-04: **gitleaks** runs as a pinned binary (8.30.1) with its SHA-256 checked, so no
  licence secret is needed. Dependabot does not update it: bump the version and checksum by hand.
- 2026-12-04: **GitHub Actions are pinned to commit SHAs**, with the version in a comment.
  Dependabot keeps them up to date.

- 2026-12-05: **The lesson after a game.** After every finished game (resignation included) the
  engine looks at each of the player's moves in its Web Worker and the plain-code checks in
  `public/js/patterns.js` look for four patterns: (a) a piece left where the opponent wins 3 or
  more points by a capture sequence on its square; (b) a missed capture that wins 3 or more;
  (c) a missed mate in one or two (proved by plain code as well); (d) an opening rule broken in the
  player's first ten moves (queen out early, the same knight or bishop moved twice, king left in
  the centre, no centre pawn move in three moves; standard start only). A pattern is reported only
  when the engine confirms it. (a): the opponent takes the piece on its first reply (the cheapest
  attacker taking it is within 150 cp of the opponent's best reply, or else the engine's own line
  takes it on that reply), and over that whole line the player ends at least 3 points down,
  counting what is won back; what is won back is named only when it adds up to that loss ("a rook
  for two pawns"), and "unprotected ... for free" is said only of an unguarded piece lost for
  nothing; a capture the followed piece made on its way counts (a queen swap is not a loss); a better
  move, checked with its own search, is at least 200 cp above the played move and keeps that piece
  (its line does not take it and it is not left where it can be won); not checked when the played
  move lets the opponent force mate, or still leaves the player 1000 cp or more ahead. (b): the capture wins at least 3 points once the exchange on
  its square plays out (plain code) and over the engine's line for it, and the engine rates it
  within 100 cp of its best move and at least 100 cp above the played move; not when the played move
  took on the same square or won material within 2 points of the capture another way. (d): a rule-keeping move is rated at least 30 cp higher. One
  finding per move at most, by priority a, b, c, d (a better move that mates in one or two makes it
  c, not b). Allowing a mate is not reported. A move where plain code sees a pattern gets one
  confirming search (about 250 ms worth) and that search decides; other moves get a short look
  (about 60 ms worth) for a quick mate. With the node-limited searches (see "Engine and levels")
  every search starts from a clean engine memory, and the nine messy test games in
  `test/fixtures/messy-games.json` gave identical findings and moments on 3 back-to-back runs, with
  the CPUs idle and with both CPUs busy (`docs/phases/phase-2a-fix-3-stability.log`). Without
  node limits, results can differ between runs on messy games. These settings live at
  the top of `public/js/review.js`, not in `levels.js`. Exact definitions:
  `docs/phases/phase-2a-clarify.md`, including its list of changes made during the build.
- 2026-12-05: **Lesson screen.** At most three moments, by priority, then material at stake, then
  the earliest move; one lesson, the type found most often (priority breaks ties); no findings
  gives an encouraging message and one good point (a softer message after a loss). The final
  position and result stay on screen until the player presses "See your lesson". "Try again"
  accepts the better move, any mate for a missed mate, or a move rated within 150 cp of the better
  move whose material outcome is no more than 2 points below it (the better move is looked at
  again with the same 300 ms search and the lower count is used); it allows two tries before
  showing the answer. Every lesson search races the engine failing and a visible-time limit; if
  the engine stops answering, the lesson shows "The computer could not look at this game." Moves
  are drawn with the Arrows extension of the vendored cm-chessboard. On small screens the lesson
  text scrolls inside its own box rather than push anything off the screen. Never call it a
  "game review".
- 2026-12-05: **One templates file.** Every word of the lesson screen, and "Still loading the
  computer...", lives in `public/js/review-text.js` (UK English, plain words, no em dashes). A test
  checks that the lesson code and page hold no words of their own.
- 2026-12-05: **Saved lesson.** The last game's lesson is kept in `localStorage` key
  `family-chess:review` as versioned JSON (version 1): a fingerprint of the game and the facts of
  each moment, never sentences. It is checked field by field and thrown away if anything is
  corrupt, unknown or for another game. A new game deletes it.
- 2026-12-05: **Timeouts count visible time only.** The engine load (20 s) and search timeouts
  pause while the page is hidden, because phones suspend background tabs. After 6 s of visible
  loading the status says "Still loading the computer...".
- 2026-12-05: **Pattern fixtures.** Positive positions for (a) to (c) come from the Lichess puzzle
  database (CC0), picked by `scripts/pick-pattern-fixtures.mjs` and committed in
  `test/fixtures/patterns.json`, with sources in `test/fixtures/SOURCE.md`. Negative positions are
  hand-built. `npm run test:patterns` checks them with the real engine and the browser's settings,
  and runs in CI on every push and pull request.

- 2026-12-06: **The coach during play (Phase 2b).** Built in plain code on the Phase 2a pattern
  finder; every claim is confirmed with the lesson's node-limited searches (same node counts, a
  clean engine memory before each), and when nothing is confirmed the coach says nothing. The
  coach never changes how the computer plays (levels, move choice and the computer's time-limited
  search are untouched). Exact rules: `docs/phases/phase-2b-clarify.md`.
  - Engines: the coach has two engines of its own (two more copies of the same engine file, each
    in its own Web Worker), started only while a game with the coach on is in progress and shut
    down when it ends (never for a finished game or the lesson). Changed 2026-12-15 (Version 11,
    Phase 2j): also shut down while the game is kept on the start screen, and started again on
    "Continue your game". Its background work runs on
    the first, its check after a move on both side by side; the game's engine stays free for the
    computer and the lesson. One that fails is dropped; with none, the coach uses the game's
    engine. Which engine makes a search never changes its answer (node counts, a clean memory).
  - Turn check: at the start of each player turn, in the background, the warning's searches (the
    look and each candidate's own search) and then the hint's facts. It is stopped (its answer
    ignored) when the player moves, and no coach search runs once the game is over (the lesson
    then has the engine to itself). After a move every search the check can need starts at once.
    Results are remembered per position and settings, which gives the same answers as new
    searches.
  - Hints: mate in one or two (proved by plain code), a piece in danger (if the player passed, the
    opponent wins it for 3 or more, the take within 150 cp of the opponent's best; the engine's
    best move keeps it), a free piece (as the lesson's (b) without a played move), or an opening
    reminder (first ten moves, standard start, from the best move's kind); priority mate, then
    danger or capture (whichever the best move matches; danger if neither), then opening. Step 1
    the idea, step 2 marks a square (the piece in danger, otherwise the player's piece that moves,
    never the target), step 3 shows the move after 3 s of visible time. Nothing confirmed: "The
    coach has nothing to point out here...", which counts as help but uses no budget. Hints per
    game: Beginner 5, Improver 3, Club 3 when on.
  - Warning: exactly the lesson's (a) for the move just played, checked before the computer
    replies, within a per-level time budget of visible time after the move (as much as the 2 s
    reply limit allows after the level's search and a 600 ms margin: Beginner 1.3 s, Improver
    1.15 s, Club 0.9 s), or nothing is shown. "Look again. Is everything safe?" with "Take it
    back", "Play on" and "Show me" ("Your {piece} on {square} can be taken."). Take it back undoes only the player's move and counts as a take-back, not an undo.
    Every warning shown is recorded in `family-chess:mistakes` (version 1, newest 100) for Phase
    2c. Budget per game: Beginner 3, Improver 2, Club 1, less one for each clean game among the
    last five finished games at that level with warnings on (at least 10 player moves, no warning,
    a finished lesson with no (a) finding), never below none; kept in `family-chess:record`
    (version 1, last 10 games). With no budget left no check runs.
  - Reminder ("Before you move, look for checks, captures and threats."): after a move under 3 s
    of visible time from the player's 5th move (not an only move), or just after a warning; never
    on two turns in a row; at most 4 a game; Beginner only; not help.
  - Nudge: the computer's last move left a confirmed free capture (new by plain code), nothing more
    urgent, never naming the square; 2 a game, Beginner only; counts as help. The turn it came on
    is saved (`nudgedPly`), so a reload does not spend a second one.
  - Words for captures (2026-12-06, after the fresh reviewer): "free" and "unprotected" only when
    nothing at all can take back on that square after the capture ("There is a free piece you can
    take.", "The computer just left something unprotected."); a winning exchange on a guarded
    piece is "There is something you can win." and "The computer's last move lets you win
    something." The lesson's fast-move note follows the moment's own "free".
  - An undo or take-back forgets a hint or nudge mark (`hintPly`, `nudgedPly`) for a turn that is
    gone, so the save stays valid and no free hint is left for different moves.
  - While a Resign or New game confirm shows, the warning's buttons wait until it is answered.
  - Behind rule (agreed 2026-12-06 by the overseer after the truth check): no capture or danger
    hint, and so no nudge, while the turn check's own look rates the player 500 cp or more
    behind (`COACH_SETTINGS.behindCp`). In a lost position a "free piece" can be a trap the
    agreed searches do not see; the four positions the truth check flagged were all 580 to 690 cp
    behind and are fixtures (`behind` in `test/fixtures/coach.json`). Mate hints and opening
    reminders still come; otherwise the hint is the plain "nothing to point out" (no budget used).
  - Known limitation, accepted 2026-12-06: on a much slower phone, a blunder made before the
    turn check's background searches have finished can get no warning (the check runs out of
    its time budget). It is silent, never false, and the 2 s reply limit stays.
  - Untested: the memory used by three engine copies (the game's and the coach's two) has not
    been measured on a real phone; the owner will try it on his Pixel.
  - One coach message at a time: warning, then nudge, then reminder (a hint the player asks for
    replaces them).
  - "On your own" means no hints (nothing-found included), warnings, nudges, take-backs or undos;
    the game info line says which after a game with coach data.
  - The Coach switch on the setup screen follows the level and is remembered per level in
    `family-chess:coach` (version 1). Defaults: Beginner on (all four), Improver on (warning and
    hints), Club off (warning and hints when on). Fixed for a game once it starts.
  - The 2 s reply limit and `minReplyMs` count from the player's move, the coach's check included.
  - Settings at the top of `public/js/coach.js` (`COACH_SETTINGS`) and per level in
    `COACH_LEVELS` in `public/js/levels.js`.
- 2026-12-06: **Guess first in the lesson.** Each moment opens on the position before the move
  with only the played move drawn and asks for a better move. The arrow and the explanation come
  only after a right try, two wrong tries, or "Show me" (offered only after a wrong try). A wrong
  first try draws nothing of the answer. When the moment's move took under 3 s, the explanation
  adds a fast-move note (lost piece, free capture or mate only); it never changes a finding.
- 2026-12-06: **Coach templates.** Every word the coach shows lives in `public/js/review-text.js`
  under `COACH` (the one templates file); a test checks the coach code and page hold no words of
  their own. Silence is never presented as safety.
- 2026-12-06: **Coach fixtures and tests.** `test/fixtures/coach.json` is picked by
  `scripts/pick-coach-fixtures.mjs` (danger positions derived from the Phase 2a puzzle fixtures,
  the rest hand-built; each kept one confirmed by a 2 s search). `npm run test:coach` checks the
  coach with the real engine, including 3 idle and 3 busy-CPU repeat runs, and runs in CI on every
  push and pull request. Playwright runs in projects, one after another: the earlier tests, then
  each Phase 2a lesson timing spec on its own (`review-messy`, then `review`), then the coach's
  browser tests (`z-coach-*.spec.mjs`), then the coach's timing tests (`z-coach-speed.spec.mjs`)
  on their own, so no other engine competes with what a timing test measures. Order only: no
  earlier test was changed for this. The pattern finder's capture checks were made faster for the coach
  (attackers only, results remembered by position); `test/unit/patterns-speed.test.mjs` proves
  the answers are exactly the Phase 2a ones. `docs/phases/phase-2b-truth-check.mjs` re-checks every claim on games of
  human-like play.

- 2026-12-06: **Practice spread over days (Phase 2c).** Rules agreed at the clarify gate:
  `docs/phases/phase-2c-clarify.md`. Everything runs on the device; no engine search ever changes
  how the computer plays.
  - Start screen: the setup form stays the start screen. Under it, "You have N mistakes to
    practise" with "Practise" when cards are due, and buttons for "Puzzles", "Checkmate practice"
    and "How you are doing". They open sections of `index.html` that reuse `#board` and the game's
    one engine (the lesson's engine wrapper: node-limited searches, a clean memory, every search
    racing the engine failing and a visible-time limit). Only from the setup screen, never in a
    game. (Changed 2026-12-15, Version 11: also while a game in progress is kept on the start
    screen; they never read or write the saved game. See "Version 11" below.) On a phone held upright under 760 px tall, when the start screen also shows the offer or
    a suggestion, the picture of the starting board is left out there to make room. (Moot since
    Phase 2d: the start screen shows no board at all, and the buttons became the tab bar.)
  - Practice cards: every moment of type a, b or c that a finished lesson shows (at most 3 a game,
    no opening moments) and every warning shown become cards in `family-chess:cards` (version 1,
    at most 200, checked field by field, with a cleared count and the last 20 game ids already
    turned into cards). Key: the first four FEN fields and the played move, so no duplicates; a
    lesson moment replaces a warning's facts for the same move; a cleared card comes back at the
    1-day gap. A new card is due the next local day; gaps 1, 3, 7, 14 days from the day of the
    answer; only the first try of a showing counts (right: next gap, or cleared after 14; wrong:
    back to 1 day). Sessions: up to 5 due cards, most overdue first. The first time there is no
    cards key, `family-chess:mistakes` and the saved lesson are imported (changed after the fresh
    review: the first time the import was never done; see below).
  - A card opens on the position before the mistake with only the played move drawn; the better
    move and the explanation only after a right try, two wrong tries or "Show me" (offered only
    after a wrong try). Judged by the Phase 2a Try again rules (`judgeTry`); the played move is
    always refused. A warning card's better move gets its score from one fresh node-limited search
    (the one difference from the lesson, accepted at the clarify gate). Without the engine only the
    better move (or a plain-code mate on a mate card) is accepted; anything else is "The computer
    could not check that move" and the card does not move.
  - Puzzles: `public/data/puzzles.json`, 120 mate in one, 120 hanging piece, 60 mate in two from
    the Lichess puzzle database (CC0), picked by `scripts/pick-puzzles.mjs` (rating 1000 or less,
    deviation 100 or less, popularity 80 or more, 500 or more plays; mates proved by plain code; each
    hanging-piece solution move the 2 s search's best), sources in `data/puzzles/`, a CC0 entry on
    the Licences page, SHA-256 checked by `test/unit/puzzles-file.test.mjs`. Ten a day (4 mate in
    one, 4 hanging piece, 2 mate in two, easiest first), set (days since 2026-01-01) mod 30. Judged
    by the puzzle's own moves; another move is accepted only if it mates (plain code), or in a mate
    in two forces mate next move (plain code; then the engine defends), or in a hanging-piece puzzle
    wins as much by plain code and is rated within 50 cp of the solution by a node-limited search.
    Two tries a step, "Show me" after a wrong one. Results in `family-chess:puzzles` (version 1,
    30 days, total solved). No timer, no count of days in a row.
  - Checkmate practice (never called drills on screen): queen and king, rook and king, two rooks,
    three start positions each, the player White. The defence is the engine's best move (full
    strength, 300 ms worth of nodes, clean memory), at least 400 ms. A move that would be
    stalemate is held back with "Choose another move" and "Play it anyway"; only checkmate counts
    as done; stalemate, a lost piece, the fifty-move rule or repetition end it not won. Unlimited
    take-backs. The method for each in `review-text.js`. `family-chess:drills` (version 1) keeps
    the wins (a small "Done" mark, agreed) and the next start position.
  - History and progress: `family-chess:history` (version 1, the last 60 finished games with at
    least one player move: id, date, level, result, on your own, coach on, player moves, the
    lesson's counts of a, b and c once it finishes). The record of Phase 2b is unchanged. The
    progress view: the last 10 games against the 10 before (pieces given away, free pieces missed,
    checkmates missed, games with a lesson, games on your own, results per level), numbers and
    simple bars, no verdict words; under 10 games only "Play N more games..."; lesson rows only
    when at least 5 games in a group have a lesson; plus mistakes cleared and puzzles solved.
  - Levels: Learner between Beginner and Improver (human-style slips at 0.35, skill 2, 5
    candidates, a 120 cp window, 150 ms); its coach defaults: on, hints, warning and reminder, 4
    hints, 2 warnings (so the Phase 2b reminder, "Beginner only", now also comes at Learner).
    The suggestion: over the last 10 games at a level played on your own, a
    draw counting half, 70 per cent or more suggests the next level up, under 30 per cent the next
    level down, shown on the start screen for the level picked; its button only picks that level.
    It never changes the level by itself.
  - Words: every new word in `review-text.js` (`START`, `PRACTICE`, `PUZZLES`, `MATES`,
    `PROGRESS`, `LEVEL_HINT`); `test/unit/practice-text.test.mjs` checks the new code and page
    hold no words of their own and set text with textContent only; `test/unit/names-2c.test.mjs`
    also bans "daily puzzle" and "insights".
  - Protected edits for the Learner level (agreed): the level lists in `test/unit/levels.test.mjs`
    and `test/browser/setup.spec.mjs` and the level matrices in `ci.yml` and `strength.yml`.
  - `docs/phases/phase-2c-truth-check.mjs` re-checks every card, puzzle and checkmate practice
    judgement with 2 s searches.
  - Behind rule for cards (2026-12-06, agreed by the overseer after the Phase 2c truth check): no
    practice card is made, from a lesson moment or a warning, when the better move's saved score
    still leaves the player 500 cp or more behind (`PRACTICE_SETTINGS.behindCp`, the coach's
    `behindCp`; a test checks they match). The lesson itself is unchanged. A warning kept since
    Phase 2b has no saved score, so the rule cannot apply to it when it is imported. The truth
    check's flags at seeds 6209 and 7307 were 1544 to 2312 cp behind. Extended 2026-12-06 after the
    Phase 2c fresh review: the same checks run when cards are loaded and when a card is shown; a
    warning card's fresh search of the better move (made before it is shown) that leaves the player
    500 cp or more behind drops the card quietly, with nothing said, and a try is never judged
    against such a score.
  - Played move that mates (2026-12-06, after the Phase 2c fresh review): no card, when made or
    shown, when plain code proves the played move is itself a mate in one or two (this check is
    slow, so since the re-check it does not run when cards are loaded), and no card, when made,
    loaded or shown, when the better move promotes to anything but a queen (the board promotes to
    a queen).
    Not done (agreed by the overseer after the truth check): a played move that forces mate in
    more moves (seed 7303 was mate in six) is not caught; the saved facts carry no score for the
    played move and no new search is added for it.
  - Saved cards after the Phase 2c fresh review (2026-12-06): `family-chess:cards` is checked card
    by card; a bad card is dropped and the rest kept, with the cleared count. The first-run import
    is marked done in its own key, `family-chess:cards-import` (written when cards are first
    saved; nothing is written when there is nothing to import), so a thrown-away store is never
    filled again from old warnings and lessons. The store's shape is unchanged (version 1).
  - Leaving a practice screen (2026-12-06, after the Phase 2c fresh review) stops the search
    running, and any practice search asked for while no practice screen is open is refused, so a
    game started straight after never waits behind practice work.
  - Other changes after the Phase 2c fresh review (2026-12-06): each finished game has its own
    history entry even with the same moves as an earlier one (`family-chess:history-last` notes
    the game last recorded and is removed when a new game starts, so a reload adds nothing); the
    progress view's lesson rows say "{x} in {n} games" and their bars are per game; the king
    taking any piece ends checkmate practice, not won (two rooks included); the puzzle prompt
    changes after the first move ("Keep going. Find the next move.", "Now give checkmate."), the
    tenth puzzle of the day says at once that all ten are done, and the end of a practice session
    says more mistakes are waiting when some are still due; today's puzzle results are always kept
    when old days are trimmed; history and puzzle dates must be real dates.
  - Known, accepted behaviour (2026-12-06, agreed by the overseer after the Phase 2c truth check):
    in a position already won, the Try again rule (within 150 cp at a 300 ms node search) can
    accept a try that a 2 s search rates 200 to 370 cp below the better move (seeds 6205, 6217 and,
    in the card rerun after the fresh review, 7306; the player 888 to 1745 cp ahead). The accepted move keeps the win, and the lesson's Try
    again behaves the same.

- 2026-12-06: **The look (Phase 2d).** The owner chose "look A, warm club" (mockups in
  `docs/phases/phase-2d-design/`; rules agreed at the clarify gate: `docs/phases/phase-2d-clarify.md`).
  - Colours as the design (background #f4efe6, cards white, ink #2b2a26, muted #6b6458, green
    #2f6b4f, pale green #dcebe2, gold for the practice offer, red only for a lost piece; board
    #efe5cf and #b08a62; coordinates #6b4f33 and #2b2a26 so they read at 4.5:1; changed 2026-12-07 after the fresh review to dark #2b2a26 on a light #f6efe0 halo, so they also read at 4.5:1 on marked squares). Inter for text,
    Fraunces for headings, self-hosted. Line icons as inline SVG, never emoji; icon-only buttons get
    an aria-label from the templates (set from JS, never written in `index.html`).
  - One column on a phone held upright: header, name bar, board, name bar, the one card, the
    buttons, the tab bar; the board shrinks first on a short screen. Wide screens: board left,
    panel right. On short phones the start screen's prompt line and the offer's badge are left out
    and the Coach switch and Start share one row.
  - The start screen: "Hello", "Ready for a game?", the choices as large buttons (still radios),
    the Coach switch, Start, the practice offer card and the "last game" row. No board.
  - Tab bar (Play, Practise, Puzzles, Progress) only on the start screen, the Practise screen (the
    mistakes card and checkmate practice), Puzzles and Progress; the Practise, Puzzles and Progress
    tabs keep the ids `#open-mates`, `#open-puzzles`, `#open-progress`. Every other screen, and
    the tab screens too, has a back control in the same place at the top left.
  - A game in progress always shows the game screen and never the tabs. Its back arrow asks "Go
    back to the start screen? This game will be lost." and then abandons the game like New game.
    (Changed 2026-12-15 by the owner, Version 11: the back arrow keeps the game, with no question,
    and the start screen offers "Continue your game"; the tabs show there. The game's own screen
    still never shows the tabs. See "Version 11" below.)
  - After a game ends, the back arrow and New game go to the start screen without a question and
    keep the finished game and its lesson until Start (so "a new game deletes it" still holds); the
    start screen then shows "Last game: ..." with "See your lesson", which opens the finished game's
    screen. A lesson analysis still running stops on leaving and runs again on opening (same answers).
    A reload with a finished game saved opens its screen, as before.
  - The game screen: the computer's and the player's name bars (the opening name wraps, never cut
    off) with the pieces each side took (queen, rooks, bishops, knights, pawns; drawn with the
    board's own piece sprite) and "+N" by the side ahead (from the material on the board, so
    promotions count); one card with the status, the coach's message and a muted line with the
    game info and undo count; buttons Undo, Checklist, Hint, More (the brief's order: check first,
    then ask for help). More swaps the row for Resign, New game and Close, each still confirmed;
    while it is open a warning's buttons wait. After the end the row is New game.
  - The board marks the last move, the legal moves of a piece picked up (dots, rings for captures)
    and a king in check, on the game screen only, by `public/js/highlights.js`.
  - What the last move took (C3b, the owner's request): after a move that captures (either side,
    en passant included) the card also says "The computer took your knight on f3." or "You took the
    computer's bishop on c5." (a promotion with capture names the piece taken) and the name bar marks
    that piece, until the next move; worked out from the last move on the board.
  - All new words in `review-text.js` (`TABS`, `HOME`, `BOARD_BARS`, `A11Y`, `CHECKLIST`); Phase 1
    words in `index.html` and `app.js` stay where they were.
  - Agreed test edits (O1 to O6 in the clarify file): a `#more` click before each mid-game Resign or
    New game; no board on the start screen in three tests; the Licences link on Progress; the lesson
    key checked after the next Start; the vendored folder list; and C11 below.
- 2026-12-06: **The "Before you move" checklist (Phase 2d).** Opened from the game screen on the
  player's turn; its own screen (no tabs, board input off); six steps in a fixed order (Their move,
  Attacked, Checks, Captures, Threats, Safe?), one at a time, with a step bar, Previous and Next and
  a last button "Back to the game". Each step shows its question first; Show me (steps 1 to 5) then
  lights squares and gives facts from `public/js/checklist.js`, plain code only, never the engine,
  never a verdict, never which check mates. "Attacks" means could legally take there (pins count).
  Step 2: attacked by (enemy pieces that could legally take it on their turn) and defended by (my
  legal recaptures after the cheapest attacker takes). Step 4: every legal capture and the opponent's
  legal recaptures on that square. Step 5: moves that take nothing after which the piece moved
  attacks a piece it did not attack before (said so on screen; castling counts for king and rook).
  Empty steps say so plainly. Each Show me press counts once (`checks`; a shown step stays shown when
  revisited in the same opening) and the game is then not "on your own"; opening it and reading the
  questions is not help. A version 1 game has no Show me. Closing it leaves the game exactly as it
  was. `docs/phases/phase-2d-checklist-truth.mjs` checks every fact against an independent
  brute-force count over the messy fixture games and the Phase 2c truth games.
- 2026-12-06: **C11 made machine-independent (Phase 2d, agreed).** The Phase 2b test "with an engine
  five times slower the check runs out of time" now holds back every node-limited answer that starts
  after the move until a stop (`holdEngineAfterFlag` in `test/browser/coach-helpers.mjs`), so it
  proves the cut-off on fast machines too; its assertions are unchanged.
- 2026-12-07: **Changes after the Phase 2d fresh review.** Step 2 in check with nothing else
  attacked says "None of your other pieces are attacked."; step 1 says "Your king is in check now."
  (true whichever piece gives it: discovered checks, castling); a promotion move is one sentence
  naming its choices (a check names only the pieces that give it; a capture splits only if the
  number that could take back differs by piece); an older saved game says "Show me is not available
  for this older saved game."; a long list of facts says "Scroll down for more." until scrolled to
  the end. The coach's circle and arrows are hidden while the checklist shows and come back as they
  were. Every button, link, choice, the Coach switch's row, the tabs and the back arrows are at least
  44 by 44 px on every size (the room comes from gaps, paddings and the heading). The taken pieces
  are labelled images, the capture sentence and the facts are read out when they change, and focus
  moves to the checklist's question (and back to the Checklist button), to the first button of the
  More row (and back to More). The start screen shows the engine's loading and failure messages with
  a finished game kept too. The board coordinates are dark on a light halo, so they keep 4.5:1 on
  marked squares. The step names are 11 px, in two rows of three on a narrow phone and on wide
  screens.
- 2026-12-07: **The Phase 2b Resign test made machine-independent (agreed by the overseer).**
  "C4 coach warning: if Resign is pressed while the move is checked..." slowed the engine 2.5x,
  which on a busy machine let the check run out of its budget (it failed in 3 of 8 coach-project
  runs). It now holds the check's node-limited answers back (`holdEngineUntilReleased` in
  `test/browser/coach-helpers.mjs`) until Resign is pressed and its confirm shows, then lets them
  go, so the warning arrives exactly while the confirm shows. Its assertions are unchanged.

- 2026-12-07: **Seeing the whole checkmate (Phase 2e).** Rules agreed at the clarify gate:
  `docs/phases/phase-2e-clarify.md`. For a mate-in-two moment in the lesson and on a practice card.
  - Words (in `review-text.js`): the explanation says what plain code proves: "After your {piece}
    goes from {from} to {to}, whatever the computer replies, you can give checkmate on your next
    move." (true for a checking and a quiet first move); the mate-in-one words stay. New words in
    `MATE_LINE`. The computer's reply is said the same way whoever chose it and is never called the
    best or the only reply. The mate: "Your {piece} moves from {from} to {to}. That is checkmate."
    (capture and promotion forms too).
  - Second half: after the first half ends in any way (right try, two wrong tries, Show me, or the
    engine already failed), the board plays the first move, then the computer's reply after a 600 ms
    pause (first move green arrow, reply blue, the played move's red arrow removed), then asks "Now
    give checkmate." Any checkmate is right, judged by plain code; two tries, Show me only after a
    wrong one, then the answer: the first checkmate in sorted UCI order that the board can enter (an
    underpromotion only when nothing else mates, then shown at once). A right first try that plain
    code proves forces mate is used as the first move; one it cannot prove is replaced by the
    moment's better move, said first in a plain line; a first try that mates at once needs no second
    half.
  - The reply: one node-limited search (`ANALYSIS.defenceMs`, 300 ms worth, 180,000 nodes) after
    `ucinewgame`, through the lesson's engine wrapper (racing the engine failing and a visible-time
    limit), so the same position always shows the same reply. If the engine fails, runs out of time,
    gives an illegal move or one after which plain code finds no checkmate, the fixed fallback is
    the first legal reply in sorted UCI order (after which a checkmate exists).
  - "Show the checkmate": one button, forward only ("Show the checkmate", "Next step", "Watch
    again"): the first move, the reply and the mate, one per tap, with one arrow and one sentence per
    step, as often as wanted.
  - Practice cards: the same; only the first try of the first half changes the schedule; the second
    half and the replay never write `family-chess:cards`; "Next card" comes as soon as the first half
    ends.
  - Saved data: nothing new (the reply is worked out again on opening). A saved lesson whose mate
    moment's better move plain code does not prove (`provedMate`) is thrown away; a mate card that
    fails the same check is dropped quietly when it would be shown (not on load).
  - Nothing else changes: other moment types, the coach, puzzles, checkmate practice and how the
    computer plays. `docs/phases/phase-2e-truth.mjs` re-checks every line.
  - Changes after the Phase 2e fresh review (2026-12-07): leaving a moment, a step or a card (Back,
    Next, Try again, Next card, closing the lesson) drops any try, answer or second half still on
    its way, and the second half only goes on for the moment it began for; en passant is named
    ("The computer's pawn takes your pawn on d4 by en passant and lands on d3."); the player's
    castling, captures and promotions have their own words in the first move, the switch line and
    the mate ("You castle, moving your king from e1 to g1. That is checkmate."), and a mate-in-two
    first move that promotes names the new piece (`MOMENT.mate2Promote`); a promotion always
    "becomes"; "The computer is choosing its reply..." shows only while a search runs (the fallback
    keeps the 600 ms pause without it); "Show the checkmate" comes only once the mate has finished
    playing; the lesson's Try again is disabled while the second half asks for the checkmate (a
    change to clarify answer Q11) and comes back when it ends.

- 2026-12-07: **The home-screen app that works offline (Phase 2f).** Rules agreed at the clarify
  gate: `docs/phases/phase-2f-clarify.md`. No new third-party code (no Workbox).
  - Manifest: `public/manifest.webmanifest`, linked with `crossorigin="use-credentials"` (so install
    also works on a Vercel preview behind a sign-in). Name and short name "Family chess",
    description, id, start URL and scope "./", display standalone, orientation portrait (locks the
    installed app upright; a computer ignores it), background and theme colour #f4efe6 (and a
    matching theme-color meta tag), lang en-GB. Its words are the templates file's `APP`, and a test
    checks they match. Icons: our own cream pawn on the green (changed 2026-12-15 by Phase 2h to the knight, see below), 192 and 512 px for any use and for
    masking (full-bleed, the pawn inside the central safe zone), drawn from `assets/icons/*.svg` by
    `scripts/build-icons.mjs` with the Playwright Chromium; `assets/icons/made-from.json` records each
    SVG's hash and a test fails if an SVG changes without `npm run icons`. The tab icon is the 192 px
    icon. No install prompt or hint of our own: Chrome's "Install app" is enough.
  - The worker: install fetches every listed file (vendored ones may come from the browser's own
    copy, the rest with `cache: "no-cache"`), checks each SHA-256 (one retry with `cache: "reload"`),
    and fails if a file still does not match, so a version is never made of two deploys; no
    skipWaiting on install. Activate deletes only `family-chess-*` caches of other versions, then
    claims the open pages. Fetch: same-site GETs of listed files come from the current cache (a
    navigation to "/" gets `index.html`, its query ignored); anything else goes to the network.
    Cached responses keep their headers, so the Content Security Policy also applies offline.
  - Updates: the browser checks `/sw.js` on every navigation, and the page asks again when the app
    comes back into view, at most once an hour. A new version installs in the background and waits.
    It is used: (a) from "A new version is ready." with "Use it now" (words in `UPDATE`), shown only
    on the start screen (never in a game, the lesson, the checklist or a practice screen); the page
    reloads only after asking, and a one-time sessionStorage mark (`family-chess:after-update`)
    opens it on the start screen, a finished game kept; (b) at the next start of the app: a fully
    closed app gets the new version from the browser itself (a saved game in progress then goes on
    in the new version; see Saving), and a page that loads again with a version waiting switches at
    once, as soon as the game's engine has loaded (or failed), only when no game is in progress and
    nothing else is open (since Version 11 a game in progress kept on the start screen counts as in
    progress: no offer, no switch, no reload). Found during the build: Chrome holds a new version back while the old one
    is still answering the engine's own file requests, and in about 1 in 15 starts with two browsers
    busy it never let it in; waiting for the engine made 60 of 60 runs pass.
  - Saved data in localStorage is never read or written by the update code or the worker. In the
    installed app only, the page asks once, silently, that the browser keep the site's files and
    data when space runs low (`navigator.storage.persist()`; Chrome decides without asking).
  - Accepted edge case: with two tabs open on a computer, "Use it now" in one switches the other's
    files too; that tab keeps the code it already loaded and is never reloaded, and only a later
    fetch there (for example `puzzles.json`) comes from the new version.
  - Nothing in the game needs the network, so it never says anything about being offline.
  - Tests: every earlier Playwright project runs with `serviceWorkers: "block"` (so page.route,
    server hit counts and timings are exactly as before); the "offline app" project
    (`z-offline-*.spec.mjs`) runs last with them allowed. Its tests run their own server and switch
    it between versions (`startServer({ dir })`) or stop it as well as setting the browser offline.
    Chrome's installability check is read over CDP in the full Chromium with a fresh persistent
    profile (the headless shell answers nothing). The post-deploy check also checks the deployed
    `/sw.js` headers and the manifest.
  - Changes after the Phase 2f fresh review (2026-12-07):
    * When the new version really takes over (Chrome can hold it back), the page loads again only if
      the game still allows it (`canReload`: no game in progress and nothing else open); otherwise it
      keeps the code it has, as in the two-tab case, and forgets the ask. The start-screen mark is set
      only then. A version asked for but replaced by a newer one before it took over is forgotten, and
      the newer one is offered.
    * Install fails unless, at its end, its cache still exists and holds every listed file (an older
      version taking over meanwhile deletes it, and later puts would land nowhere), so the browser
      tries again. A listed file missing from the cache is fetched, checked and kept again; one that
      does not match is used but not kept. A redirected answer is never kept.
    * The post-deploy check also waits for the worker to be in charge, checks that one
      `family-chess-*` cache holds as many files as the deployed list, then sets the browser offline,
      loads again (the page must come from the worker) and waits for the engine.
    * `scripts/build-sw.mjs` skips hidden files (and a test checks `public/` has none); the Licences
      page has the tab icon too.
    * Accepted edge case (first visit): the page's own files come from the network while the worker
      installs, so if a new version is put up in those seconds the page open then may be the older
      version while the cache holds the newer one (or the install fails its checks and is tried
      again). From the next start everything comes from one version.

- 2026-12-14: **A board that keeps its size (Phase 2g).** Rules agreed at the clarify gate:
  `docs/phases/phase-2g-clarify.md` (option A). The board's side is `--board` in `public/css/app.css`,
  worked out from `100vw` and `100svh` only (`--vh`: `100vh` where the browser has no `svh`), never from
  the content around it; no `dvh`, `lvh` or bare `vh` sizing anywhere (a unit test checks). Every
  screen with a board (game, finished game, checklist, lesson, practice card, puzzles, checkmate
  practice) puts it in the same box for a given screen size. One column: padding, header 48 px (a
  title up to two lines), the strip above the board (44 px, 40 at 600 px high or less: the computer's
  name bar, the checklist's step bar, the lesson's heading and name, the puzzles' dots, or empty), the
  board, the strip below (the player's name bar, or the panel's room when there is none), then the
  panel: the rest. The room kept for the panel is 200 px (168 at 760 px high or less, 196 at 600 or
  less). Wide screens: the board on the left between the header's row and a row for the player's bar
  (the tab bar sits in the right column, so it never takes the board's height). On the game screen
  the action row (the game's buttons, More, the warning, a confirm, the finished game's New game and
  See your lesson) is one fixed height (60, 52 or 46 px); the card fills the room above it and its
  words scroll inside it (`.card-scroll`), with the checklist's "Scroll down for more." until scrolled
  to the end. The confirm question sits at the top of the card (`#confirm-text`), "See your lesson" in
  the action row, the opening name in the card (`#opening`, under the game info and undo count; ids
  kept). Taken pieces stay on one row: when they would not fit, they are drawn smaller and closer
  (`data-squeeze` 1 to 4 on `.taken`). The board's size changes only when the screen does.
  Sizes (px): 412x915 and 412x811 380 (unchanged), 390x844 358, 360x740 328, 360x640 300 (was 246 to
  328), 320x568 216, 1280x800 646 (was 647 to 702), 1440x900 720. Headless Chromium cannot slide Chrome's address bar
  (its `svh`, `dvh` and `lvh` are always equal), so the tests change what such a height would change
  instead, and a unit test checks the stylesheet.
  The compact rules for short screens now start at 760 px high (was 700), so the busiest start
  screen fits a 360x740 phone (it overflowed by 50 px before; flagged as a change nobody asked for).
- 2026-12-14: **Board colours (Phase 2g, the owner's request; themes of the whole app stay out of
  scope).** Warm (#efe5cf, #b08a62, the default), Blue (#f3f7ff, #8fb3e8, from the Friendly look) and
  Green (#d9e4dd, #5f8f86, from the Evening look); only the squares change. Chosen on the Board
  colours screen (three boards side by side as large choices, applied and saved at once, back arrow
  to How you are doing), opened from the Progress footer, so never during a game. Kept in
  `family-chess:board` (version 1, `{ version, colour }`, checked field by field; missing, corrupt or
  unknown means Warm and is removed); `body[data-board-colour]` applies it. The coordinates keep
  their halo, so 4.5:1 on every square and mark. Every mark (last move, legal-move dots and rings,
  check, lit squares, the coach's circles, the puzzles' squares, the lesson's arrows) must differ from
  its square at least as much on Blue and Green as on Warm (CIE76 colour difference, Warm's own
  minimum per mark; `test/unit/board-look.test.mjs`); where one would not, it is made stronger on that
  board only: Green's legal-move dots and rings, its puzzle squares and green arrows, and the blue
  arrow and coach circle on Blue and Green.
- 2026-12-14: **The version number (Phase 2g).** One number that goes up by one with every release,
  and the date of the release's final commit (it does not change at merge), in `public/js/version.js`
  only; Phases 1 to 2f were Versions 1 to 7, Phase 2g is Version 8. **Every future release raises it
  by one and sets the date.** The words are `VERSION` in the templates file ("Version 8, 14 December
  2026"); shown in a muted line at the bottom of the start screen (`#version-line`) and on Progress by
  the Licences link (`#progress-version`), each with `data-number`. A waiting new version says its own
  number: the page asks it (`{ type: "release" }` through a MessageChannel) and the worker reads it
  from `js/version.js` in its own cache; the offer then says "Version {n} is ready." (`UPDATE.readyNumber`,
  `#update-offer` `data-version`), or "A new version is ready." when no whole number above this one
  comes within 2 seconds. While the offer shows it takes the version line's place.
- 2026-12-14: **Phase 2f follow-ups (Phase 2g).** After a start switch that Chrome holds back, the
  page still registers and keeps watching for versions; the worker serves a checked file even when it
  cannot keep it (`cache.put` failing, for example with no room).
- 2026-12-14: **All time (Phase 2g, the owner's request).** `family-chess:stats` (version 1, checked
  field by field): per level, the games won, drawn and lost (a resignation is a loss) and those played
  on your own; played, the totals and the win percentage are worked out from them. A finished game
  with at least one player move is counted once, at the same moment as its history entry (the
  history's last-recorded mark keeps a reload from counting it twice). The first time, and whenever
  the store is missing or corrupt, it is filled from the history; games older than the history's 60
  cannot be recovered (said here, not on screen). No time played, no streaks or days in a row.
  Progress has two views behind one button (`#view-switch`): the last 10 games (as before) and "All
  time" (each level played and all levels, with a bar for the win percentage, then puzzles solved,
  mistakes cleared and checkmate practice wins together; mistakes cleared and puzzles solved moved
  there from the first view). Hooks: `#progress` `data-view`; `#all-time` rows `data-row` (`all-<level>`,
  `all-total`), `data-played`, `data-won`, `data-drawn`, `data-lost`, `data-own`, `data-pct`.
- 2026-12-14: **Copy my last games (Phase 2g, the owner's request).** `family-chess:games` (version 1,
  the last 20 finished games with at least one player move: id and date of their history entry, level,
  colour, result, resigned, start FEN, moves; checked field by field, every move replayed), added at
  the same moment as the history entry; the finished game still saved when Version 8 first starts is
  taken in once. "Copy my last games" (in the All time view, when there is a game) copies the newest 5,
  newest first, as standard PGN (the seven tags with "You" and "Computer", a `Level` tag, `SetUp` and
  `FEN` only for another start, a `{You resigned.}` comment), and says "Copied."; if the clipboard is
  refused, the text shows in a read-only box, already selected, with "Select the text and copy it."
  Nothing leaves the device unless the player pastes it. Hooks: `#copy-games` `data-state` (`""`,
  `copied`, `fallback`) and `data-count`.
- 2026-12-14: **The mate words (Phase 2g, the owner's Phase 2e follow-ups).** From the position, by
  plain code: a mate-in-two first move that takes says so ("After your rook takes the bishop on c8,
  whatever the computer replies, ..."), with a promotion too, and en passant; a mate in one names a
  capture, the new piece of a promotion, both, and en passant ("Your pawn could have moved from c7 to
  c8, become a queen and given checkmate at once."); en passant reads "takes the pawn on d5 en
  passant" in the mate line (never "by en passant"; the checklist's own words are unchanged).
  Fixtures: `test/fixtures/mate-words.mjs`; `docs/phases/phase-2e-truth.mjs` checks the words of every
  mate moment and mate-in-one puzzle (0 flags). Three Phase 2e tests that quoted the old sentences were
  brought to the new words (agreed wording change).
- 2026-12-14: **After the Phase 2g fresh review** (`docs/phases/phase-2g-clarify.md`, "After the
  fresh review"). The card's lines, in order: the confirm question, the coach's message, the status,
  the capture sentence, the game info, the opening name; the card scrolls the coach's message and the
  question wholly into view when they change; "Scroll down for more." counts only the first four.
  `family-chess:stats` may hold any of the known levels: missing ones start at zero (the store is
  written back whole), an entry for a level this version does not know is dropped on its own, and only
  a known level with wrong numbers makes the store corrupt, so adding a level never wipes the all-time
  numbers. `family-chess:games` drops a bad entry on its own (an unknown level, an illegal move, or a
  result that does not fit the final position where it can be decided: checkmate, stalemate, too
  little material, threefold repetition, the fifty-move rule; a resignation is accepted as saved).
  Castling mates have their own words (`MOMENT.mate1Castle`, `mate2Castle`). The worker checks its
  cache exists before reading its number. The update offer's words are written only when they change.
  The taken pieces are fitted again when the fonts arrive. `overscroll-behavior: none` on html, body
  and every box that scrolls (no pull-to-refresh).
- 2026-12-14: **Phase 2g test hooks (agreed).** `body` `data-board-colour` and `data-screen` `colours`;
  `#colours` `data-colour`; `#version-line` and `#progress-version` `data-number`; `#update-offer`
  `data-version`; `#copy-games` `data-state` and `data-count`; `#progress` `data-view`; the All time
  rows' data attributes above; `.taken` `data-squeeze`. The Phase 2g board tests record `#board`'s box
  at every step (`test/browser/steady-helpers.mjs`).

- 2026-12-15: **The knight icon (Phase 2h, Version 9, agreed by the owner).** The pawn is replaced by
  our own cream knight (#f4efe6, its shaded side #e2d8c4) on the felt green (a radial gradient,
  #3d9150, #2a7339, #163f1e) with a soft shadow, drawn as a matching pair with family-solitaire's icon.
  `assets/icons/icon.svg` (rounded corners, clear outside) and `icon-maskable.svg` (full-bleed, the
  knight scaled to 0.78 inside the central safe zone) come from the solitaire builder's drawings; the
  PNGs and `made-from.json` are rebuilt with `npm run icons`. Agreed test edit: the icon test now
  allows `defs`, gradients, `stop` and the filter elements (as family-solitaire's does), with `url()`
  only to the file's own ids and no `href`, picture or text; its pixel checks look for the felt green
  and the cream knight. The manifest's background and theme colours stay #f4efe6: the splash is a
  green tile on cream, as it was with the pawn. Version 9, 15 December 2026. The offline version
  test now offers the release after this one (worked out from `RELEASE`), and
  `test/browser/z-offline-v8.spec.mjs` serves Version 8's own files (fce1ded, by `git archive`) then
  Version 9, and proves the update: "Version 9 is ready.", everything saved kept, the knight icons,
  offline after; so CI's test job checks out the full history (`fetch-depth: 0`).

- 2026-12-15: **The name "Chess" (Version 10, the owner's request).** The home-screen app is called just
  "Chess": the manifest's name and short name, `APP.name` and `APP.shortName`, the game screen's title
  (`BOARD_BARS.title`, which a test keeps equal to `APP.name`) and the page's `<title>`. The manifest's id,
  start URL and scope are unchanged, so the installed app is the same app and updates in place. The
  Licences page keeps the project's name, Family Chess, and the copied games' PGN `Event` tag stays
  "Family chess" (unchanged data). Agreed test edits: the manifest test's two names, and the release
  test's number. `test/browser/z-offline-v8.spec.mjs` is replaced by `z-offline-v9.spec.mjs`, the same
  steps from Version 9's own files (31b75c0) to Version 10, which also checks the new name, the same id
  and start URL, and the unchanged knight icons. Version 10, 15 December 2026.

- 2026-12-15: **Version 11 (Phase 2j, the owner's report after playing Version 10 on his Pixel).**
  Rules agreed at the clarify gate: `docs/phases/phase-2j-clarify.md`. Version 11, 16 December 2026.
  - A wrong try is taken back on the screen. The owner (412x915, tapping the piece, then the square):
    after a wrong try the board still showed it when the second try was asked for and under the
    answer. Not reproduced in headless Chromium; cm-chessboard's `setPosition` compares its model, not
    its drawing, so a drawing behind the model is never repaired, which fits his report (the words had
    changed, the piece had not). `public/js/board-show.js` (`showOnBoard`) sets every position on the
    try boards (the lesson, practice cards, the mate line, and puzzles' take-back, flagged): it waits
    for a microtask (a try is judged inside the board's own move handler, before the board moves the
    piece; it waited one task until the CI fix of 2026-12-16 below),
    does nothing for a screen, moment or card that has gone, sets the position, and once the board is
    idle (or its drawing has not finished within the animation plus 1 s) compares the pieces drawn
    with the model and draws them again with `view.redrawPieces()` if they differ (changed 2026-12-16
    after the fresh review: where each piece is really drawn, and always when not finished in time;
    see below); it writes `#board`
    `data-board` every time. The wrong try glides back (the board's 150 ms) as soon as it is judged
    (the 600 ms pause and the snap went); the words for the next try come with the board back. Before
    the answer, the board glides back too; a try whose search fails is taken back before the answer's
    arrows. Tests read the board's drawn SVG, on a 412x915 touch screen with taps and on a computer
    with a drag (`test/browser/try-board.spec.mjs`); the redraw guard is proved by a broken copy of the
    vendored board whose `setPosition` draws nothing (`docs/phases/phase-2j-fail-first.mjs`, G01, G02).
  - The practice offer has no number (one card due: see the fresh review below): "Some of your mistakes are ready to practise." with "Practise"
    (`START.offer`, also the Practise screen's card); the gold count badge is gone (`.badge` stays in
    the stylesheet only because a Phase 2d contrast test checks its colour); the end of a session
    with more due: "Well done. There are more when you want them: press Back, then Practise.". The
    session heading "Your mistakes: {n} of {count}" stays. `data-due` and `data-count` stay as hooks.
  - The back arrow keeps a game in progress (the owner: "why is it that if I go back to the main
    screen, the game is lost? That's the only way to change the board colour"). No question; the game
    is kept exactly as saved (`view` "home" with a game in progress). The start screen shows "Your
    game is saved." with "Continue your game" (`HOME`; changed 2026-12-16 after the fresh review: the
    row comes first and names the game, see below), its form's button reads "New game" (otherwise
    "Start"), and pressing it asks "Start a new game? The game you left will be lost." with "Yes, new
    game" and "No, keep it" in its place; choosing a colour, level or the Coach switch alone changes
    nothing; Yes abandons the kept game as New game does. "Yes, new game" is now one template
    (`HOME.keptYes`) for both questions (the template test forbids repeating it). While kept: the tabs,
    practice cards, puzzles, checkmate practice, Progress and Board colours work and never read or
    write the saved game; the computer's and the coach's searches stop; the coach's engines are shut
    down and start again on Continue, and its turn check runs again (remembered results, node-limited,
    a clean memory: the same answers); the player's move time and the hint's 3-second pause stop
    counting (`hold`/`release` on `visibleStopwatch` and `visibleTimer`). Continue opens the game as it
    was (coach counts, budgets, the hint or warning showing); if it was the computer's turn it
    searches again (a time limit, so its reply may differ; nothing saved changes); a warning check
    still running when the player left is dropped, as after a reload. A reload with a game kept opens
    the game screen. Updates: a kept game counts as in progress (no "Use it now", no switch or reload).
  - Hooks: `#kept-game`, `#kept-game-text`, `#kept-continue`, `#kept-confirm`, `#kept-confirm-text`,
    `#kept-yes`, `#kept-no`; `#start`'s words; `#board` `data-board` after every try board change;
    `#practice-offer-count` went.
  - Agreed test edits: the offer's words in `practice.spec.mjs` (two) and `practice-fixes.spec.mjs`
    (the offer and the end of a session); the badge's id out of `look-text.test.mjs`; `tabs.spec.mjs`
    C5 (the back arrow keeps the game; abandoning moves to the start screen's question); the version
    pinned in `release.test.mjs` and `look-2g.spec.mjs`; `z-offline-v9.spec.mjs` replaced by
    `z-offline-v10.spec.mjs` (Version 10's own files, 95b8461, to Version 11, which also checks the
    offer's words and a kept game offline); review.spec C7's `data-board` check now proves something
    (`data-board` is updated after a try; the test itself is unchanged).
  - Known, left as it is (flagged): checkmate practice takes moves as soon as it says "Your move.",
    which can be while the board is still turning back from a puzzle (Phase 2c behaviour); the
    puzzles' take-back now glides, so that moment is about 150 ms longer. A test moves only once the
    board has turned and is drawn.
  - 2026-12-16, after CI failed on pull request #11 (review.spec C7, "lesson timing 2": `data-try`
    stayed "waiting" after Try again and the better move). Root cause: Try again and a moment opening
    switch the board's input on at once, but `showOnBoard` set the position in the board's model one
    task later (a timer). Chrome handles a press before a waiting timer, so a press that came first
    found the answer's position (or the final position) on the board: no piece on the square, the
    move dropped, and the position then set under it. A player tapping at once on a slow phone could
    lose a move the same way. Fix: `showOnBoard` sets the position in a microtask, which runs once the
    event's code has finished (the board's own move in a move handler included) and before the
    browser handles anything else, so the model always holds the position a try is judged on before
    the next press; the drawing follows in the next frame and is checked as before. Reproduced by
    making Try again's timer come 150 ms late in a byte-identical copy of review.spec (C7 failed 3 of
    3 with CI's error; passes with the fix); not reproduced by CPU throttling or a busy machine.
    New test `test/browser/try-board-race.spec.mjs` (Playwright's clock paused from just before the
    button is pressed until the move is made, so the press comes before any timer), on a 412x915
    touch screen and a computer; fail-first R01 and R02 in `docs/phases/phase-2j-fail-first.mjs`
    (B05's text follows the change; `PW_PORT` runs the copy on another port). Record:
    `docs/phases/phase-2j-ci-fix.log`. C7 is unchanged.
  - 2026-12-16, after the Phase 2j fresh review ("merge after fixes"; the overseer's list):
    * The redraw guard read a piece's `data-square`, which the board changes only when a move's
      animation ends (it moves the piece by its transform), so a tapped wrong try whose animation
      never ended stayed drawn on a3 under "Not quite." (the owner's report). It now reads where each
      piece is drawn (its transform against `view.squareToPoint` and the square's size; a piece faded
      right out is not drawn, one part faded never matches), and when the board has not finished
      drawing in time it draws again from the model without comparing. The vendor test checks
      `squareToPoint`, `squareWidth`, `squareHeight`, the pieces' transform and opacity. The
      try-board tests read the pieces' screen position (never `data-square`) and also read the
      drawing every frame; a new test serves the vendored animation file with one line added (test
      only) so the tapped wrong try's animation never ends, the reviewer's forced case. Fail-first
      S01 to S06 (S01 and S06 proof runs).
    * On "Continue your game" the coach draws its marks again: the hint's circle (step 2 on) and
      arrow (step 3), and a named warning's circle (the start screen and Progress take them away).
    * Words: one card due reads "A mistake is ready to practise." (`START.oneReady`), two or more
      "Some of your mistakes are ready to practise."; the end of a session with more due says "There
      are more when you want them: press Back, then Practise." ("Well done" is the heading only).
    * The start screen with a game kept: its row comes first, above the form, says which game ("Your
      {level} game as {colour} is saved.", `HOME.keptText` and `HOME.colours`), with "Continue your
      game" as the large main button; the form's "New game" is the second button and still asks
      first. While that question shows, its answers stand in for Continue (hidden until "No, keep
      it"), so it fits at 320x568, 360x640, 360x740, 412x915 and 1280x800 with 44 px targets.
    * Tests for the reviewer's surviving mutations: the move time is held while kept
      (`z-coach-kept.spec.mjs`), an answer for a moment that has gone is never set over the next one
      (Show me, then Next at once; `try-board.spec.mjs`), and a version that takes over late never
      reloads a kept game (`z-offline-update.spec.mjs`). Fail-first M01 to M04, W05 to W07, K21 to
      K24.
    * Agreed test edits: the offer for one card in `practice.spec.mjs` (C2 "another move is judged")
      and `practice-fixes.spec.mjs` (C8 "one bad card") and `z-offline-v10.spec.mjs` (one card kept
      across the update, and its header comment); the end of a session in
      `practice-fixes.spec.mjs` (N3) and its comment; the kept row's words in `kept-game.spec.mjs` (the
      first kept-game test) and 360x740 added to its fit sizes; `offer-words.test.mjs`'s words and the
      code it reads; the Phase 2j `board-show.test.mjs` and `try-board.spec.mjs` read pieces by where
      they are drawn.
    * Test hooks: tests may serve a changed copy of a vendored file with `page.route` (the forced
      animation case only), and may pause Playwright's clock (`page.clock.pauseAt`, the race test).
    * Record: `docs/phases/phase-2j-ci-fix.log` (the reproduction, the repeated runs, every project
      and the unit tests) and `docs/phases/phase-2j-fail-first-2.log` (every mutation of the script,
      run again after these fixes).
  - 2026-12-16, after the Phase 2j re-check ("merge after fixes"; the overseer's decisions):
    * A quick second tap on the start screen's New game, with a game kept, could abandon it: the
      question opens with Continue hidden, the form moves up, and "Yes, new game" lay under the second
      tap (412x915: New game y 506 to 558, Yes y 490 to 534); focus also went to Yes, so Enter confirmed
      the loss. Flagged, a change from the agreed order (Q9: "Yes, new game" and "No, keep it"): the
      question now shows "No, keep it" first, as the main (green) button, wider (3 to 2) so it lies
      under the middle of the New game it replaces, and focused; "Yes, new game" ignores presses for
      400 ms after the question appears (`KEPT_YES_WAIT_MS`; an ignored press puts the focus back on
      No); and the form itself (New game again, Enter on a choice) only ever opens the question, so
      only Yes abandons a kept game. Fits with 44 px targets at 320x568, 360x640, 360x740, 412x915 and
      1280x800 (the fit test). On a phone under 760 px high New game shares a row with the Coach switch,
      so a second tap at its middle lands on the question's words (nothing happens). Tests: two real
      touchscreen taps at New game's centre and at (119, 518), at 412x915 and 360x640, and Enter twice
      at once, in `kept-game.spec.mjs`. Agreed test edits: the two tests that press Yes
      (`kept-game.spec.mjs` "asks first" and `tabs.spec.mjs` C5) wait 500 ms first. Fail-first Q01 to
      Q05.
    * A dragged wrong try with the board's drawing stuck left a picture of the piece where it was let
      go: the board draws a dragged piece as its own picture on the page (`.cm-chessboard-draggable-piece`,
      outside its pieces) and takes it away only once the move is drawn. A forced redraw (not finished
      in time) now also removes such a picture, never one the player is dragging now
      (`clearLeftoverDrag`; it uses `view.visualMoveInput`, `isDragging()` and `draggablePiece`, which
      the vendor test checks). Test: the forced-stuck route with drags (`try-board.spec.mjs`).
      Fail-first D01, D02.
    * Known, left as they are (the reviewer's notes 3 and 4): a cosmetic drawing note that was not
      reproduced; and `#board` `data-board` is not written after a right try (a test hook only; the
      board itself is right).
    * Record: `docs/phases/phase-2j-recheck.log`. NO_GUARD (G02, G03) and K04 in the fail-first script
      follow the changed code.

## Conventions

- House style: UK English, no em dashes, plain words. This applies to code comments, docs,
  commit messages and everything the player sees.
- Testing:
  - Unit tests use Node's built-in test runner (`npm run test:unit`). Engine games run in Node
    with the same engine file and move-choice code as the browser (`test:legality`,
    `test:strength`). Browser tests use Playwright with Chromium (`npm run test:browser`).
  - Test names start with the acceptance criterion they prove (for example "C9").
  - Every new test must be shown to fail first against a deliberately broken copy of the code,
    which is never committed. Keep the mutation script and its raw output in `docs/phases/`.
  - Never edit a test just to make the work pass. If a test or criterion looks wrong, say so and stop.
- Commits: small and labelled (`feat:`, `fix:`, `test:`, `ci:`, `docs:`, `chore:`). Work on a
  phase branch, open a pull request into main, never merge it yourself, never push to main,
  never force push.
- Secrets: none in any file, commit, log or message.
- Changes nobody asked for: allowed only if flagged, justified, reversible and reported.
