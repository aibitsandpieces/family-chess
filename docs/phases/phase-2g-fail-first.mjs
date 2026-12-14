// Phase 2g fail-first evidence.
//
// For every new test of Phase 2g, this script shows that it FAILS against a deliberately broken copy
// of the code. Each mutation is applied to a fresh throwaway copy of the committed code (git archive
// HEAD into scratch/, which is never committed), never to the repo itself, and nothing broken is ever
// committed. The same runner as docs/phases/phase-2f-fail-first.mjs: `regen: true` writes the copy's
// service worker list again after the edits (as a builder would with npm run sw).
//
// Usage (from the repo root):
//   node docs/phases/phase-2g-fail-first.mjs            run every mutation
//   node docs/phases/phase-2g-fail-first.mjs U01 B04    run chosen mutations
//   node docs/phases/phase-2g-fail-first.mjs --check    check every mutation still applies
// Output: raw test output for each mutation, then a summary that checks every listed test failed.

import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync as copy, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const repo = process.cwd();
const NODE = process.execPath;
const unit = (file) => [NODE, "--test", "--test-timeout=60000", `test/unit/${file}`];
const browser = (files, grep, project = "game") => ["npx", "playwright", "test", ...files.split(" ").map((f) => `test/browser/${f}`), "--reporter=list", "--no-deps", `--project=${project}`, ...(grep ? ["-g", grep] : [])];

const CSS = "public/css/app.css";
const APPJS = "public/js/app.js";
const SW = "public/sw.js";
const UP = "public/js/updates.js";
const TX = "public/js/review-text.js";
const REV = "public/js/review.js";
const GAMES = "public/js/games.js";
const STATS = "public/js/stats.js";
const BC = "public/js/board-colours.js";
const CS = "public/js/colours-screen.js";
const PS = "public/js/progress-screen.js";
const at = (size) => `${size}`;
const T = {
  vNumber: "C5 version: the release number is a whole number of 1 or more and the date is a real date; this is Version 8",
  vLine: 'C5 version: the line reads "Version 8, 14 December 2026" from the templates\' words, for any date',
  vSource: "C5 version: one source; the number is written nowhere else in the shipped code",
  swRelease: "C4 update: a waiting version answers with the release number its own files say",
  f2: "F2 worker (Phase 2f fresh review follow-up): a checked file that cannot be kept (no room) is still served, offline afterwards too while it stays open",
  waitNumber: 'C4 update: with its number known, a waiting version is offered as "Version {n} is ready."; until it answers it is not offered',
  plainOffer: 'C4 update: no answer, a number that is not whole, or one not above this version\'s: the plain "A new version is ready."',
  giveUp: "C4 update: the question to the worker gives up after 2 seconds, so the offer comes anyway",
  f1: "F1 updates (Phase 2f fresh review follow-up): after a start switch, the page still registers and keeps watching, so a switch Chrome holds back is not the end",
  svh: "C3 board size: the stylesheet sizes nothing by dvh, lvh or a bare vh; the board's side uses only the screen's width and its small height (svh)",
  colours: "C4 board colours: Warm, Blue and Green with the agreed colours; Warm is the default",
  saved: "C4 board colours: the choice is kept as version 1; anything missing, corrupt or unknown means Warm and is removed",
  squares: "C4 board colours: the stylesheet colours only the squares, with the same values, for each choice",
  coords: "C4 board colours: the coordinates keep 4.5:1 on every square of every board, plain or marked (they are drawn on their own light halo)",
  marks: "C4 board colours: every mark (last move, legal moves, check, lit squares, the coach's circles, the puzzles' squares, the lesson's arrows) is at least as clear on Blue and Green as on Warm, on both squares",
  onlyNeeded: "C4 board colours: a mark is made stronger only on the board that needs it (Warm keeps every mark as it was)",
  pgn: "C6b copy: each game is standard PGN (the seven tags, the level, You and Computer) that chess.js loads back to the same final position",
  newest: "C6b copy: the newest five, newest first, one blank line between them; the store keeps the newest twenty",
  store: "C6b copy: the store is version 1, checked field by field (every move replayed); anything wrong is thrown away",
  entry: "C6b copy: a finished game's entry has its history entry's id and date, and the game's own moves",
  stats: "C6c all time: per level and in total, played, won, drawn, lost (a resignation is a loss), the win percentage and games on your own",
  rebuilt: "C6c all time: filled the first time from the history (saved only when there is something); each game counted once; a corrupt store is rebuilt from the history",
  noTime: "C6c all time: no time played, no streaks or days in a row are recorded or shown",
  proved: "C6b words: each fixture's move is proved by plain code (mate in one: checkmate; mate in two: every reply allows a checkmate)",
  lessonWords: "C6b words: the lesson names a capture, a promotion, both, and en passant, in mate in one and mate in two",
  cardWords: "C6b words: a practice card made from the moment says exactly the same",
  ep: 'C6b words: en passant reads "takes ... en passant" in every part of the mate line, never "by en passant"',
  w1: "C6 words: the new code holds no words of its own",
  w2: "C6 words: the new page parts start empty and are filled from the templates",
  w3: "C6 words: text is set with textContent, never as HTML",
  w4: "C6 words: the colours screen's back arrow is labelled from the templates",
  w5: "C6 words: the new words keep the house style and the names rules",
  steadyGame: (s) => `C1 steady board: the game screen at ${s}: captures by both sides, check, many taken pieces, a long opening name, More, a confirm, the checklist, a move and the computer's reply, undo`,
  steadyLesson: (s) => `C1 steady board: the lesson at ${s}: the finished game, every step, tries, Show me, the mate's second half and Show the checkmate`,
  steadyExtras: (s) => `C1 steady board: a practice card, a puzzle and checkmate practice at ${s}`,
  steadyCoach: (s) => `C1 steady board: the coach at ${s}: a nudge, a hint through its three steps, a warning with Show me and Take it back`,
  turned: "C2 steady board: the box changes when the phone turns or the window is resized, and is then steady again",
  dvh: "C3 steady board: what a dynamic viewport height (Chrome's address bar) would change does not move the board",
  bChosen: "C4 board colours: chosen from How you are doing, shown at once on every board screen (game, checklist, lesson, practice card, puzzles, checkmate practice), kept after a reload",
  bCorrupt: "C4 board colours: a corrupt or unknown saved choice gives Warm",
  bNotInGame: "C4 board colours: never during a game (no tabs, and the screen does not open)",
  bCoords: "C4 board colours: the coordinates are dark on their light halo on every board colour (so 4.5:1 on every square and mark)",
  vStart: (s) => `C5 version: the line shows "Version 8, 14 December 2026" on the busiest start screen, which fits with 44 px controls, at ${s}`,
  vProgress: (s) => `C5 version: the line shows on Progress by the Licences link, which fits with every row, at ${s}`,
  copied: 'C6b copy: the newest five finished games go to the clipboard as PGN that loads back to the same positions, newest first; "Copied." says so',
  fallback: "C6b copy: when the clipboard is refused, the text shows in a box, already selected, to copy by hand",
  allTime: "C6c all time: filled from the history the first time, shown per level and in total with a bar, and a finished game is counted once, a reload adding nothing",
  played: "C6c all time: a played game (a real move and a resignation) is counted, and its moves are kept for copying",
  wLesson: (id) => `C6b words in the lesson: ${id}`,
  wCard: (id) => `C6b words on a practice card: ${id}`,
  v9: (s) => `C5 version: a waiting Version 9 is offered as "Version 9 is ready." in the version line's place; the start screen fits; after "Use it now" the line says Version 9 and the board colour is kept, offline too, at ${s}`,
  unsaid: 'C5 version: a waiting version that cannot say its number is offered with the plain "A new version is ready."',
};

// The old board: it took the room the panel left and the panel was as tall as its words (the cause
// of the jumps the owner saw).
const OLD_BOARD = [
  { file: CSS, find: ".board-area {\n  flex: none;\n  height: var(--board);", replace: ".board-area {\n  flex: 0 1000 auto;\n  height: min(calc(100vw - 2 * var(--pad-x)), 720px);\n  min-height: calc(min(100vw, 100vh) * 0.52);\n  container-type: size;" },
  { file: CSS, find: ".board {\n  width: var(--board);\n  height: var(--board);", replace: ".board {\n  width: min(100cqw, 100cqh, 720px);\n  height: min(100cqw, 100cqh, 720px);" },
  { file: CSS, find: 'body[data-layout="board"] .main-panel { flex: 1 1 0; }', replace: 'body[data-layout="board"] .main-panel { flex: 0 0 auto; }' },
  { file: CSS, find: 'body[data-layout="board"] .main-panel > .game-card { flex: 1 1 0; }', replace: 'body[data-layout="board"] .main-panel > .game-card { flex: none; }' },
  { file: CSS, find: ".card-body > .card-scroll { flex: 0 1 auto; min-height: 0; overflow-y: auto;", replace: ".card-body > .card-scroll { flex: none; min-height: 0; overflow-y: visible;" },
];

const MUTATIONS = [
  // ---- unit: release.test.mjs ----
  { id: "U01", what: "The release number is not raised (still 7)", edits: [{ file: "public/js/version.js", find: "number: 8", replace: "number: 7" }], run: unit("release.test.mjs"), fails: [T.vNumber] },
  { id: "U02", what: "The months are short names", edits: [{ file: TX, find: '"January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"', replace: '"Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"' }], run: unit("release.test.mjs"), fails: [T.vLine] },
  { id: "U03", what: "The start screen writes the version itself", edits: [{ file: APPJS, find: "ui.versionLine.textContent = versionLine(RELEASE);", replace: 'ui.versionLine.textContent = RELEASE.number && `Version ${8}`;' }], run: unit("release.test.mjs"), fails: [T.vSource] },
  { id: "U04", what: "The worker answers no number", edits: [{ file: SW, find: "  return found ? Number(found[1]) : null;", replace: "  return null;" }], run: unit("release.test.mjs"), fails: [T.swRelease] },
  { id: "U05", what: "A checked file that cannot be kept is dropped (as in Phase 2f)", edits: [{ file: SW, find: "      try {\n        await cache.put(key, checked.clone());\n      } catch {\n        // not kept: asked for again next time\n      }", replace: "      await cache.put(key, checked.clone());" }], run: unit("release.test.mjs"), fails: [T.f2] },
  { id: "U06", what: "The offer shows before the number is known", edits: [{ file: UP, find: "const settled = () => release === null || told?.worker === waiting;", replace: "const settled = () => true;" }], run: unit("release.test.mjs"), fails: [T.waitNumber] },
  { id: "U07", what: "Any number the worker says is offered", edits: [{ file: UP, find: "number: Number.isInteger(n) && n > release ? n : null", replace: "number: n ?? null" }], run: unit("release.test.mjs"), fails: [T.plainOffer] },
  { id: "U08", what: "The question's time limit answers 0, not \"no number\"", edits: [{ file: UP, find: "const timer = setTimeout(() => done(null), ms);", replace: "const timer = setTimeout(() => done(0), ms);" }], run: unit("release.test.mjs"), fails: [T.giveUp] },
  { id: "U09", what: "After a start switch the page stops (as in Phase 2f)", edits: [{ file: UP, find: "        if (canSwitchAtStart()) useNow({ start: false });", replace: "        if (canSwitchAtStart()) {\n          useNow({ start: false });\n          return;\n        }" }], run: unit("release.test.mjs"), fails: [T.f1] },
  // ---- unit: board-look.test.mjs ----
  { id: "L01", what: "The layout follows the dynamic viewport height again", edits: [{ file: CSS, find: ".layout {\n  height: var(--vh);", replace: ".layout {\n  height: 100dvh;" }], run: unit("board-look.test.mjs"), fails: [T.svh] },
  { id: "L02", what: "The board follows its container (the old way)", edits: OLD_BOARD.slice(0, 2), run: unit("board-look.test.mjs"), fails: [T.svh] },
  { id: "L03", what: "Blue's dark squares are another blue in the stylesheet", edits: [{ file: CSS, find: 'body[data-board-colour="blue"] .cm-chessboard.default .board .square.black { fill: #8fb3e8; }', replace: 'body[data-board-colour="blue"] .cm-chessboard.default .board .square.black { fill: #8fb3e9; }' }], run: unit("board-look.test.mjs"), fails: [T.squares] },
  { id: "L04", what: "Any saved colour name is used", edits: [{ file: BC, find: "if (data.version !== BOARD_VERSION || typeof data.colour !== \"string\" || !Object.hasOwn(BOARD_COLOURS, data.colour)) return null;", replace: "if (data.version !== BOARD_VERSION) return null;" }], run: unit("board-look.test.mjs"), fails: [T.saved] },
  { id: "L05", what: "Green keeps the Warm legal-move dots (too faint on its dark squares)", edits: [{ file: CSS, find: 'body[data-board-colour="green"] .fc-dot { fill: rgba(20, 40, 20, 0.45); }\n', replace: "" }], run: unit("board-look.test.mjs"), fails: [T.marks, T.onlyNeeded] },
  { id: "L06", what: "Blue's last-move mark is changed though it did not need it", edits: [{ file: CSS, find: 'body[data-board-colour="green"] .fc-dot {', replace: 'body[data-board-colour="blue"] .fc-last { fill: rgba(240, 196, 70, 0.7); }\nbody[data-board-colour="green"] .fc-dot {' }], run: unit("board-look.test.mjs"), fails: [T.onlyNeeded] },
  { id: "L07", what: "Green's coordinates lose their halo", edits: [{ file: CSS, find: ".fc-highlights { pointer-events: none; }", replace: 'body[data-board-colour="green"] .cm-chessboard.default .coordinates .coordinate.white { stroke: none; }\n.fc-highlights { pointer-events: none; }' }], run: unit("board-look.test.mjs"), fails: [T.squares] },
  { id: "L08", what: "Green is the default", edits: [{ file: BC, find: 'export const DEFAULT_COLOUR = "warm";', replace: 'export const DEFAULT_COLOUR = "green";' }], run: unit("board-look.test.mjs"), fails: [T.colours] },
  { id: "L09", what: "The coordinates' halo is a darker colour (below 4.5:1 with the ink)", edits: [{ file: CSS, find: "fill: #2b2a26; stroke: #f6efe0;", replace: "fill: #2b2a26; stroke: #8a7f6c;" }], run: unit("board-look.test.mjs"), fails: [T.coords] },
  // ---- unit: games-stats.test.mjs ----
  { id: "G01", what: "The result tag is the player's, not White's", edits: [{ file: GAMES, find: "const whiteWon = (entry.result === \"win\") === (entry.colour === \"white\");", replace: "const whiteWon = entry.result === \"win\";" }], run: unit("games-stats.test.mjs"), fails: [T.pgn] },
  { id: "G02", what: "The oldest games are copied first", edits: [{ file: GAMES, find: "return store.games.slice(-n).reverse().map(gamePgn).join(\"\\n\");", replace: "return store.games.slice(-n).map(gamePgn).join(\"\\n\");" }], run: unit("games-stats.test.mjs"), fails: [T.newest] },
  { id: "G03", what: "Thirty games are kept", edits: [{ file: GAMES, find: "  keep: 20, // finished games kept", replace: "  keep: 30, // finished games kept" }], run: unit("games-stats.test.mjs"), fails: [T.newest, T.store] },
  { id: "G04", what: "A saved game's moves are not replayed", edits: [{ file: GAMES, find: "  return replay(g) !== null;\n}", replace: "  return true;\n}" }], run: unit("games-stats.test.mjs"), fails: [T.store] },
  { id: "G05", what: "A game's entry shares the game's own list of moves", edits: [{ file: GAMES, find: "startFen: game.startFen, moves: [...game.moves] };", replace: "startFen: game.startFen, moves: game.moves };" }], run: unit("games-stats.test.mjs"), fails: [T.entry] },
  { id: "G06", what: "Every game counts as on your own", edits: [{ file: STATS, find: "own: s.own + (onYourOwn ? 1 : 0)", replace: "own: s.own + 1" }], run: unit("games-stats.test.mjs"), fails: [T.stats] },
  { id: "G07", what: "A corrupt store starts again from nothing", edits: [{ file: STATS, find: "  const rebuilt = statsFromHistory(history);", replace: "  const rebuilt = emptyStats();" }], run: unit("games-stats.test.mjs"), fails: [T.rebuilt] },
  { id: "G08", what: "Minutes played are kept", edits: [{ file: STATS, find: 'const LEVEL_KEYS = ["won", "drawn", "lost", "own"];', replace: 'const LEVEL_KEYS = ["won", "drawn", "lost", "own", "minutes"];' }, { file: STATS, find: "const zero = () => ({ won: 0, drawn: 0, lost: 0, own: 0 });", replace: "const zero = () => ({ won: 0, drawn: 0, lost: 0, own: 0, minutes: 0 });" }], run: unit("games-stats.test.mjs"), fails: [T.noTime] },
  // ---- unit: mate-words.test.mjs ----
  { id: "W01", what: "A capture is not named (the Phase 2e words)", edits: [{ file: REV, find: ': f.captured ? "Capture" : "";', replace: ': "";' }], run: unit("mate-words.test.mjs"), fails: [T.lessonWords, T.cardWords] },
  { id: "W02", what: "A mate in one's promotion is not named", edits: [{ file: REV, find: 'const template = MOMENT[`mate${m.mateIn === 1 ? 1 : 2}${kind}`];', replace: 'const template = m.mateIn === 1 && kind.includes("Promote") ? MOMENT.mate1 : MOMENT[`mate${m.mateIn === 1 ? 1 : 2}${kind}`];' }], run: unit("mate-words.test.mjs"), fails: [T.lessonWords, T.cardWords] },
  { id: "W03", what: "\"by en passant\" again in the mate line", edits: [{ file: TX, find: 'firstEnPassant: "Your pawn takes the pawn on {square} en passant and lands on {to}.",', replace: 'firstEnPassant: "Your pawn takes the pawn on {square} by en passant and lands on {to}.",' }], run: unit("mate-words.test.mjs"), fails: [T.ep] },
  { id: "W04", what: "Plain code no longer proves a mate in two", edits: [{ file: "public/js/patterns.js", find: "export function forcesMateInTwo(fen, uci) {", replace: "export function forcesMateInTwo(fen, uci) {\n  if (uci) return false;" }], run: unit("mate-words.test.mjs"), fails: [T.proved] },
  // ---- unit: words-2g.test.mjs ----
  { id: "X01", what: "The colours screen writes a word of its own", edits: [{ file: CS, find: "    name.textContent = BOARD_COLOURS.names[id];", replace: '    name.textContent = `${BOARD_COLOURS.names[id]} board colour`;' }], run: unit("words-2g.test.mjs"), fails: [T.w1] },
  { id: "X02", what: "The version line has words in the page", edits: [{ file: "public/index.html", find: '<p id="version-line" class="version-line" data-number=""></p>', replace: '<p id="version-line" class="version-line" data-number="">Version</p>' }], run: unit("words-2g.test.mjs"), fails: [T.w2] },
  { id: "X03", what: "Progress writes its rows as HTML", edits: [{ file: PS, find: "    if (text !== undefined) e.textContent = text;", replace: "    if (text !== undefined) e.innerHTML = text;" }], run: unit("words-2g.test.mjs"), fails: [T.w3] },
  { id: "X04", what: "The colours screen's back arrow has no label", edits: [{ file: CS, find: '  el.back.setAttribute("aria-label", BOARD_COLOURS.back);\n', replace: "" }], run: unit("words-2g.test.mjs"), fails: [T.w4] },
  { id: "X05", what: "A new word has an em dash", edits: [{ file: TX, find: 'copied: "Copied.",', replace: 'copied: "Copied \u2014 paste it.",' }], run: unit("words-2g.test.mjs"), fails: [T.w5] },
  // ---- browser: the steady board ----
  { id: "B01", what: "The board takes the room the panel leaves again (the cause of the jumps)", regen: true, edits: OLD_BOARD,
    run: browser("board-steady.spec.mjs", "360x640"), fails: [T.steadyGame("360x640"), T.steadyLesson("360x640"), T.steadyExtras("360x640")] },
  { id: "B06", what: "The old board, in a page whose height follows the window's changing height (what dvh does)", regen: true,
    edits: [...OLD_BOARD, { file: CSS, find: ".layout {\n  height: var(--vh);", replace: ".layout {\n  height: 100%;" }],
    run: browser("board-steady.spec.mjs", "C3"), fails: [T.dvh] },
  { id: "B02", what: "The strip above the board shows only when it has something in it (as in Phase 2d)", regen: true, edits: [{ file: APPJS, find: '  $("above").hidden = layout === "plain";', replace: '  $("above").hidden = ui.computerBar.hidden && ui.puzzleDots.hidden && ui.lessonTop.hidden && $("checklist-steps").hidden;' }, { file: APPJS, find: "  ui.lessonTop.hidden = screenName !== \"lesson\" || ui.lesson.hidden;", replace: "  ui.lessonTop.hidden = true;" }],
    run: browser("board-steady.spec.mjs", "412x915"), fails: [T.steadyLesson("412x915"), T.steadyExtras("412x915")] },
  { id: "B03", what: "The board's side is a fixed size, whatever the screen", regen: true, edits: [{ file: CSS, find: "  --board: min(min(100vw, 560px) - 2 * var(--pad-x), 720px,", replace: "  --board: 300px; --unused: min(min(100vw, 560px) - 2 * var(--pad-x), 720px," }, { file: CSS, find: "    --board: min(min(100vw, 1180px) - 2 * var(--pad-x) - 340px - 20px, 720px,", replace: "    --board: 300px; --unused: min(min(100vw, 1180px) - 2 * var(--pad-x) - 340px - 20px, 720px," }],
    run: browser("board-steady.spec.mjs", "C2"), fails: [T.turned] },
  { id: "B04", what: "The card's words do not scroll inside it", regen: true, edits: [{ file: CSS, find: ".card-body > .card-scroll { flex: 0 1 auto; min-height: 0; overflow-y: auto;", replace: ".card-body > .card-scroll { flex: none; min-height: 0; overflow-y: visible;" }],
    run: browser("board-steady.spec.mjs", "game screen at 360x640"), fails: [T.steadyGame("360x640")] },
  { id: "B05", what: "The coach's messages make the board smaller (the old board)", regen: true, edits: OLD_BOARD,
    run: browser("z-coach-board-steady.spec.mjs", "360x640", "coach"), fails: [T.steadyCoach("360x640")] },
  // ---- browser: colours, version line, copying, all time ----
  { id: "C01", what: "The chosen colour is not kept", regen: true, edits: [{ file: CS, find: "      saveBoardColour(storage, id);\n", replace: "" }], run: browser("look-2g.spec.mjs", "chosen from"), fails: [T.bChosen] },
  { id: "C02", what: "An unknown saved colour is used as it is", regen: true, edits: [{ file: BC, find: "  if (data.version !== BOARD_VERSION || typeof data.colour !== \"string\" || !Object.hasOwn(BOARD_COLOURS, data.colour)) return null;", replace: "  if (data.version !== BOARD_VERSION && data.version !== 2) return null;" }], run: browser("look-2g.spec.mjs", "corrupt or unknown"), fails: [T.bCorrupt] },
  { id: "C03", what: "Practice screens open during a game", regen: true, edits: [{ file: APPJS, find: '  if (game && !(game.isOver() && view === "home")) return;\n', replace: "" }], run: browser("look-2g.spec.mjs", "never during a game"), fails: [T.bNotInGame] },
  { id: "C04", what: "Blue's coordinates lose their halo", regen: true, edits: [{ file: CSS, find: ".fc-highlights { pointer-events: none; }", replace: 'body[data-board-colour="blue"] .cm-chessboard.default .coordinates .coordinate.white, body[data-board-colour="blue"] .cm-chessboard.default .coordinates .coordinate.black { stroke: none; }\n.fc-highlights { pointer-events: none; }' }], run: browser("look-2g.spec.mjs", "light halo"), fails: [T.bCoords] },
  { id: "C05", what: "The start screen's version line is left out", regen: true, edits: [{ file: APPJS, find: "  ui.versionLine.hidden = !ui.updateOffer.hidden;", replace: "  ui.versionLine.hidden = true;" }], run: browser("look-2g.spec.mjs", "busiest start screen"), fails: ["320x568", "360x640", "390x844", "412x915", "1280x800", "360x740"].map((s) => T.vStart(s)) },
  { id: "C06", what: "The compact start screen begins at 700 px again (360x740 overflows)", regen: true, edits: [{ file: CSS, find: "@media (max-height: 760px) {", replace: "@media (max-height: 700px) {" }], run: browser("look-2g.spec.mjs", "busiest start screen.*360x740"), fails: [T.vStart("360x740")] },
  { id: "C07", what: "Progress shows no version", regen: true, edits: [{ file: PS, find: "  el.version.textContent = versionLine(RELEASE);", replace: '  el.version.textContent = "";' }], run: browser("look-2g.spec.mjs", "on Progress"), fails: ["320x568", "360x640", "390x844", "412x915", "1280x800", "360x740"].map((s) => T.vProgress(s)) },
  { id: "C08", what: "The oldest games are copied first", regen: true, edits: [{ file: GAMES, find: "return store.games.slice(-n).reverse().map(gamePgn).join(\"\\n\");", replace: "return store.games.slice(-n).map(gamePgn).join(\"\\n\");" }], run: browser("look-2g.spec.mjs", "newest five"), fails: [T.copied] },
  { id: "C09", what: "A refused clipboard leaves nothing to copy", regen: true, edits: [{ file: PS, find: "      el.copyText.value = text;\n      el.copyText.hidden = false;", replace: "      el.copyText.value = \"\";" }], run: browser("look-2g.spec.mjs", "refused"), fails: [T.fallback] },
  { id: "C10", what: "A reload counts the finished game again", regen: true, edits: [{ file: APPJS, find: "  if (loadLast(storage)?.game === id) return; // this finished game is already in the history", replace: "  if (loadLast(storage)?.game === id) {\n    saveStats(storage, addStatsGame(loadStats(storage, loadHistory(storage)), { level: game.level, result: resultFor(game.result(), game.colour), onYourOwn: onYourOwn(game) }));\n    return;\n  }" }], run: browser("look-2g.spec.mjs", "all time"), fails: [T.allTime] },
  { id: "C11", what: "A finished game's moves are not kept", regen: true, edits: [{ file: APPJS, find: "  saveGames(storage, addFinishedGame(loadGames(storage), entryFor(game, entryId, entry.date, entry.result)));\n", replace: "" }], run: browser("look-2g.spec.mjs", "played game|newest five"), fails: [T.played, T.copied] },
  // ---- browser: the mate words ----
  { id: "W05", what: "A capture is not named (the Phase 2e words)", regen: true, edits: [{ file: REV, find: ': f.captured ? "Capture" : "";', replace: ': "";' }], run: browser("mate-words.spec.mjs", "capture$"), fails: [T.wLesson("m1-capture"), T.wCard("m1-capture"), T.wLesson("m2-capture"), T.wCard("m2-capture")] },
  { id: "W06", what: "Promotions and en passant are not named", regen: true, edits: [{ file: REV, find: 'const kind = f.enPassant ? "EnPassant" : f.promo && f.captured ? "CapturePromote" : f.promo ? "Promote" : f.captured ? "Capture" : "";', replace: 'const kind = f.captured && !f.promo ? "Capture" : "";' }], run: browser("mate-words.spec.mjs", "promote|en-passant"), fails: ["m1-promote", "m1-capture-promote", "m1-en-passant", "m2-capture-promote", "m2-en-passant"].flatMap((id) => [T.wLesson(id), T.wCard(id)]) },
  // ---- browser: the offline update ----
  { id: "O01", what: "The page never asks a waiting version for its number", regen: true, edits: [{ file: APPJS, find: "  release: RELEASE.number,\n", replace: "" }], run: browser("z-offline-version.spec.mjs", "412x915", "offline app"), fails: [T.v9("412x915")] },
  { id: "O02", what: "The worker reads any number-like text as its number", regen: true, edits: [{ file: SW, find: "const RELEASE_PATTERN = /number:\\s*(\\d+)/;", replace: "const RELEASE_PATTERN = /number\"?:\\s*(\\d+)/;" }], run: browser("z-offline-version.spec.mjs", "cannot say", "offline app"), fails: [T.unsaid] },
];

// Throwaway copies live in the repo's scratch/ folder (never committed: listed in .git/info/exclude).
function freshCopy(id) {
  mkdirSync(join(repo, "scratch"), { recursive: true });
  const dir = mkdtempSync(join(repo, "scratch", `fail-first-${id}-`));
  execFileSync("bash", ["-c", `git -C "${repo}" archive HEAD | tar -x -C "${dir}"`]);
  symlinkSync(join(repo, "node_modules"), join(dir, "node_modules"));
  return dir;
}

function applyEdit(dir, edit) {
  const path = join(dir, edit.file);
  if (edit.remove) return unlinkSync(path);
  if (edit.copyFrom) return copy(join(dir, edit.copyFrom), path);
  if (edit.create !== undefined) {
    mkdirSync(join(path, ".."), { recursive: true });
    return writeFileSync(path, edit.create);
  }
  const text = readFileSync(path, "utf8");
  if (edit.append) return writeFileSync(path, text + edit.append);
  const count = text.split(edit.find).length - 1;
  if (count !== 1) throw new Error(`${edit.file}: expected the text once, found it ${count} times: ${edit.find}`);
  writeFileSync(path, text.replace(edit.find, edit.replace));
}

function failedTests(output) {
  const names = new Set();
  for (const line of output.split("\n")) {
    const tap = line.match(/^\s*not ok \d+ - (.*)$/);
    if (tap) names.add(tap[1].trim().replace(/\\"/g, '"').replace(/\\#/g, "#"));
    const pw = line.match(/✘\s+\d+\s+.*?›\s+(?:.*?›\s+)?(.*?)\s+\(\d+(?:\.\d+)?(?:ms|s|m)\)\s*$/);
    if (pw) names.add(pw[1].trim());
  }
  return names;
}

const args = process.argv.slice(2);

if (args.includes("--check")) {
  let bad = 0;
  for (const m of MUTATIONS) {
    const dir = freshCopy(m.id);
    try {
      for (const edit of m.edits) applyEdit(dir, edit);
      console.log(`${m.id}: applies`);
    } catch (error) {
      bad++;
      console.log(`${m.id}: DOES NOT APPLY: ${error.message}`);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  console.log(bad ? `${bad} mutation(s) no longer apply` : `all ${MUTATIONS.length} mutations apply`);
  process.exit(bad ? 1 : 0);
}
const chosen = args.length ? MUTATIONS.filter((m) => args.includes(m.id)) : MUTATIONS;

const results = [];
for (const m of chosen) {
  const dir = freshCopy(m.id);
  let output;
  let status;
  try {
    for (const edit of m.edits) applyEdit(dir, edit);
    if (m.regen) execFileSync(NODE, ["scripts/build-sw.mjs"], { cwd: dir });
    const r = spawnSync(m.run[0], m.run.slice(1), { cwd: dir, env: { ...process.env, CI: "" }, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    output = `${r.stdout}\n${r.stderr}`;
    status = r.status;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const failed = failedTests(output);
  const missing = m.fails.filter((name) => !failed.has(name));
  const verdict = status !== 0 && missing.length === 0 ? "FAILED AS EXPECTED" : "DID NOT FAIL AS EXPECTED";
  results.push({ id: m.id, verdict, failed: [...failed], missing });
  const lines = output.split("\n").filter((l) => /^\s*(not ok|ok) \d+ - |✘|✓|^# (tests|pass|fail)|failed|passed/.test(l));
  console.log(`\n===== ${m.id}: ${m.what}`);
  console.log(`command: ${m.run.map((a) => (a === NODE ? "node" : a)).join(" ")}${m.regen ? "  (worker list written again first)" : ""}`);
  console.log(`exit code: ${status}`);
  console.log(lines.join("\n"));
  console.log(`expected to fail: ${m.fails.length} test(s); ${verdict}${missing.length ? `; did not fail: ${missing.join(" | ")}` : ""}`);
}

console.log("\n===== SUMMARY");
for (const r of results) console.log(`${r.id}: ${r.verdict}`);
const bad = results.filter((r) => r.verdict !== "FAILED AS EXPECTED");
console.log(bad.length ? `${bad.length} mutation(s) did not fail as expected` : `all ${results.length} mutations failed as expected`);
process.exit(bad.length ? 1 : 0);
