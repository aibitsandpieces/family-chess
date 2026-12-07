// Phase 2d fail-first evidence.
//
// For every new (or changed) test of Phase 2d, this script shows that it FAILS against a
// deliberately broken copy of the code. Each mutation is applied to a fresh throwaway copy of the
// committed code (git archive HEAD into scratch/, which is never committed), never to the repo
// itself, and nothing broken is ever committed. Same runner as docs/phases/phase-2c-fail-first.mjs
// (plus an edit that creates a file).
//
// Usage (from the repo root):
//   node docs/phases/phase-2d-fail-first.mjs            run every mutation
//   node docs/phases/phase-2d-fail-first.mjs C01 B04    run chosen mutations
//   node docs/phases/phase-2d-fail-first.mjs --check    check every mutation still applies
// Output: raw test output for each mutation, then a summary that checks every listed test failed.

import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const repo = process.cwd();
const NODE = process.execPath;
const unit = (file) => [NODE, "--test", `test/unit/${file}`];
const browser = (files, grep) => ["npx", "playwright", "test", ...files.split(" ").map((f) => `test/browser/${f}`), "--reporter=list", "--no-deps", ...(grep ? ["-g", grep] : [])];
const css = (rule) => ({ file: "public/css/app.css", append: `\n${rule}\n` });

const CL = "public/js/checklist.js";
const CS = "public/js/checklist-screen.js";
const MA = "public/js/material.js";
const ST = "public/js/coach-state.js";
const TX = "public/js/review-text.js";
const APP = "public/js/app.js";
const look = (name, size) => `C1 C8 look: ${name} has its parts, fits without scrolling or overlap with a wide font, and labels its icon buttons, with 44 px controls, at ${size}`;
const T = {
  pins: "C4 checklist pins: a pinned attacker is not counted, and the pinned piece gives no false capture",
  pinDef: "C4 checklist pins: a defender that would be pinned is not counted; one that blocks a pin is",
  ep: "C4 checklist en passant: the capture names the pawn taken and the square it leaves",
  promo: "C4 checklist promotion: each promotion piece is its own move; a pawn that already attacked a piece makes no new threat",
  castle: "C4 checklist castling: the computer's castling lights the king's and the rook's squares; the player's castling counts for both pieces",
  fixture: "C4 checklist: every step agrees with chess.js's own legal moves on the positions of a fixture game",
  order: "C4 checklist: six steps in the fixed order, the question before the facts, Show me on steps 1 to 5 only, and a clear end",
  showMe: "C4 checklist: Show me gives the facts and lights their squares, counts as help, and names no best move",
  unchanged: "C4 checklist: opening and closing it leaves the game exactly as it was, and the game goes on",
  turn: "C4 checklist: only on the player's turn; a game saved before Phase 2b (no coach data) offers the questions without Show me",
  bars: "C2 C3b bars: en passant, castling and a promotion taken back; the bars and the last capture follow undo and a reload",
  capPromo: "C3b capture: the player's capture with promotion names the piece taken; a move without a capture says nothing",
  capEp: "C3b capture: en passant by the computer names the pawn and the square it stood on",
  marks: "C3 marks: the last move, the legal moves of a piece picked up, and check, following undo",
  marksNew: "C3 marks: in a new game the computer's first move is marked; the marks never use the coach's marker classes",
  tabsWhere: "C5 tabs: on the start screen, Practise, Puzzles and Progress, each marked when chosen; not on a practice card or checkmate practice",
  tabsGame: "C5 tabs: never with an unfinished game: the game screen shows, its back arrow asks first, and only then do the tabs come back",
  tabsLast: "C5 tabs: after a game ends, the start screen keeps it for the \"last game\" row, practice can open, and Start deletes it",
  tabsPlay: "C5 tabs: during a game started from the start screen there are none, and a played move keeps them away",
  fonts: "C6 security: the fonts come from this site, and every new screen asks no other site for anything and breaks no policy",
  tamper: "J25 security: tampered checks counts in a saved game are thrown away, never shown",
};

const MUTATIONS = [
  // ---- unit: fonts and vendoring (fonts.test.mjs, vendor.test.mjs) ----
  { id: "F01", what: "A vendored font file differs from the Fontsource package", edits: [{ file: "public/vendor/inter@5.3.1/LICENSE", append: "\nchanged\n" }],
    run: unit("fonts.test.mjs"), fails: ["C6 fonts: the vendored font files match the pinned Fontsource packages exactly, with their OFL licence"] },
  { id: "F02", what: "The stylesheet loads a font from another site", edits: [css('@font-face { font-family: "Other"; src: url("https://fonts.example.invalid/other.woff2") format("woff2"); }')],
    run: unit("fonts.test.mjs"), fails: ["C6 fonts: the stylesheet loads only the vendored woff2 files, never another site"] },
  { id: "F03", what: "The Licences page leaves out Fraunces", edits: [{ file: "public/licences.html", find: '<li id="licence-fraunces">', replace: '<li id="licence-other">' }],
    run: unit("fonts.test.mjs"), fails: ["C6 fonts: the Licences page lists both fonts with their licence and source"] },
  { id: "F04", what: "An extra folder is vendored (the changed folder list in vendor.test.mjs)", edits: [{ file: "public/vendor/stray@1.0.0/LICENSE", create: "stray\n" }],
    run: unit("vendor.test.mjs"), fails: ["vendor: every third-party part keeps its licence file beside it"] },
  // ---- unit: the checklist's facts (checklist.test.mjs) ----
  { id: "C01", what: "A pinned piece counts as attacking (its own king's safety is not checked)", edits: [{ file: CL, find: "  return !king || !chess.isAttacked(king, other(piece.color));", replace: "  return true;" }],
    run: unit("checklist.test.mjs"), fails: [T.pins, T.pinDef, T.fixture] },
  { id: "C02", what: "En passant names the square the capturing pawn lands on", edits: [{ file: CL, find: "        capturedSquare: enPassant ? `${m.to[0]}${m.from[1]}` : m.to,", replace: "        capturedSquare: m.to," }],
    run: unit("checklist.test.mjs"), fails: [T.ep] },
  { id: "C03", what: "Only one capture per pair of squares (promotion pieces merged)", edits: [{ file: CL, find: "    .filter((m) => m.captured)\n", replace: "    .filter((m) => m.captured && (!m.promotion || m.promotion === \"q\"))\n" }],
    run: unit("checklist.test.mjs"), fails: [T.promo] },
  { id: "C04", what: "Captures that attack something new are listed as threats too", edits: [{ file: CL, find: "    if (m.captured) continue;\n    const castle = castleOf(m);", replace: "    const castle = castleOf(m);" }],
    run: unit("checklist.test.mjs"), fails: [T.pins] },
  { id: "C05", what: "The computer's castling lights only the king's squares", edits: [{ file: CL, find: "    fact.movedSquares = [lastMove.to, fact.rookTo];", replace: "    fact.movedSquares = [lastMove.to];" }],
    run: unit("checklist.test.mjs"), fails: [T.castle] },
  { id: "C06", what: "Defenders are counted before the attacker takes, not after", edits: [{ file: CL, find: "defenders: attackersOf(after, square, me) });", replace: "defenders: attackersOf(fen, square, me) });" }],
    run: unit("checklist.test.mjs"), fails: [T.fixture] },
  { id: "C07", what: "Captures are listed as checking moves", edits: [{ file: CL, find: '    .filter((m) => m.san.includes("+") || m.san.includes("#"))', replace: '    .filter((m) => m.san.includes("+") || m.san.includes("#") || m.captured)' }],
    run: unit("checklist.test.mjs"), fails: [T.pins] },
  // ---- unit: taken pieces and the last capture (material.test.mjs) ----
  { id: "M01", what: "Taken pieces in the order they were taken", edits: [{ file: MA, find: "const sortTaken = (list) => [...list].sort((a, b) => TAKEN_ORDER.indexOf(a) - TAKEN_ORDER.indexOf(b));", replace: "const sortTaken = (list) => [...list];" }],
    run: unit("material.test.mjs"), fails: ["C2 material: taken pieces in the order queen, rooks, bishops, knights, pawns, and the difference"] },
  { id: "M02", what: "A queen counts 8", edits: [{ file: MA, find: "export const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };", replace: "export const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 8, k: 0 };" }],
    run: unit("material.test.mjs"), fails: ["C2 material: a promotion counts as the piece it became; a promoted piece taken counts as that piece"] },
  { id: "M03", what: "The last capture by en passant names the landing square", edits: [{ file: MA, find: '  const square = m.flags.includes("e") ? `${m.to[0]}${m.from[1]}` : m.to;', replace: "  const square = m.to;" }],
    run: unit("material.test.mjs"), fails: ["C3b last capture: a normal capture, en passant, a promotion with capture, and a move that takes nothing"] },
  { id: "M04", what: "A promotion with capture names the new piece", edits: [{ file: MA, find: '  return { by: m.color === playerColour[0] ? "player" : "computer", piece: m.captured, square };', replace: '  return { by: m.color === playerColour[0] ? "player" : "computer", piece: m.promotion ?? m.captured, square };' }],
    run: unit("material.test.mjs"), fails: ["C3b last capture: a normal capture, en passant, a promotion with capture, and a move that takes nothing"] },
  { id: "M05", what: "The last capture is remembered past a move that takes nothing", edits: [{ file: MA, find: "  const m = history.at(-1);\n  if (!m || !m.captured) return null;", replace: "  const m = [...history].reverse().find((x) => x.captured);\n  if (!m) return null;" }],
    run: unit("material.test.mjs"), fails: ["C3b last capture: a normal capture, en passant, a promotion with capture, and a move that takes nothing", "C3b last capture: follows undo, take-back and a reload, since it describes the last move on the board"] },
  // ---- unit: Show me counts as help (checklist-help.test.mjs) ----
  { id: "H01", what: "Show me is not counted", edits: [{ file: ST, find: "  game.coach.counts.checks = (game.coach.counts.checks ?? 0) + 1;", replace: "  game.coach.counts.checks = game.coach.counts.checks ?? 0;" }],
    run: unit("checklist-help.test.mjs"), fails: ["C4 checklist help: a new game counts checks from 0; each Show me adds one and the game is no longer on your own"] },
  { id: "H02", what: "A version 2 save without checks is thrown away", edits: [{ file: ST, find: "  const countKeys = data.counts && Object.hasOwn(data.counts, CHECKS_KEY) ? [...COUNT_KEYS, CHECKS_KEY] : COUNT_KEYS;", replace: "  const countKeys = [...COUNT_KEYS, CHECKS_KEY];" }],
    run: unit("checklist-help.test.mjs"), fails: ["C4 checklist help: a version 2 game saved before Phase 2d (no checks) still loads and counts as 0"] },
  { id: "H03", what: "The checks count is not checked", edits: [{ file: ST, find: "!countKeys.every((k) => isInt(data.counts[k])", replace: "!countKeys.every((k) => k === CHECKS_KEY || isInt(data.counts[k])" }],
    run: unit("checklist-help.test.mjs"), fails: ["C4 checklist help: tampered checks counts are thrown away"] },
  { id: "H04", what: "Show me still counts as on your own", edits: [{ file: ST, find: " && (c.checks ?? 0) === 0;", replace: ";" }],
    run: unit("checklist-help.test.mjs"), fails: ["C4 checklist help: a new game counts checks from 0; each Show me adds one and the game is no longer on your own"] },
  // ---- unit: words and contrast (look-text.test.mjs) ----
  { id: "T01", what: "The checklist screen holds words of its own", edits: [{ file: CS, find: "  if (step === \"move\") return facts.none ? 0 : 1;", replace: "  if (step === \"move\") return facts.none ? 0 : 1; // \n  if (step === \"none here\") return 0;" }],
    run: unit("look-text.test.mjs"), fails: ["C7 look templates: the new code and page hold no words of their own"] },
  { id: "T02", what: "An empty step presents silence as safety", edits: [{ file: TX, find: '    noneAttacked: "None of your pieces are attacked.",', replace: '    noneAttacked: "None of your pieces are attacked, so you are safe.",' }],
    run: unit("look-text.test.mjs"), fails: ["C4 C7 checklist words: the facts never judge a move or present silence as safety"] },
  { id: "T03", what: "The muted text colour is too pale", edits: [{ file: "public/css/app.css", find: "  --muted: #6b6458;", replace: "  --muted: #8f897d;" }],
    run: unit("look-text.test.mjs"), fails: ["C8 contrast: every text colour on the background it is used on is at least 4.5:1"] },
  { id: "T04", what: "The checklist sets its facts as HTML", edits: [{ file: CS, find: "      p.textContent = line;", replace: "      p.innerHTML = line;" }],
    run: unit("look-text.test.mjs"), fails: ["C7 look screens: text is set with textContent, never as HTML"] },
  // ---- browser: the look (look.spec.mjs) ----
  { id: "B01", what: "The tab bar shows on every screen", edits: [{ file: APP, find: "  ui.tabs.hidden = !tabs;", replace: "  ui.tabs.hidden = false;" }],
    run: browser("look.spec.mjs tabs.spec.mjs", "390x844|C5 tabs"), fails: [look("the game screen", "390x844"), look("the checklist with the most facts", "390x844"), T.tabsWhere, T.tabsGame, T.tabsPlay] },
  { id: "B02", what: "The game's buttons are too tall for a small phone", edits: [css(".tool { height: 140px !important; }")],
    run: browser("look.spec.mjs", "the game screen has its parts.*320x568"), fails: [look("the game screen", "320x568")] },
  { id: "B03", what: "The game's back arrow has no label", edits: [{ file: APP, find: "ui.gameBack.setAttribute(\"aria-label\", A11Y.backToStart);", replace: "" }],
    run: browser("look.spec.mjs", "the game screen has its parts.*390x844"), fails: [look("the game screen", "390x844")] },
  { id: "B04", what: "The start screen leaves out the \"last game\" row (New game after the end deletes the game)", edits: [{ file: APP, find: "function goHome() {\n  if (!game?.isOver()) return showSetup();", replace: "function goHome() {\n  return showSetup();" }],
    run: browser("look.spec.mjs tabs.spec.mjs", "the start screen has its parts.*390x844|last game"), fails: [look("the start screen", "390x844"), T.tabsLast] },
  // ---- browser: the checklist (checklist.spec.mjs) ----
  { id: "B05", what: "The facts show before Show me", edits: [{ file: CS, find: "    const facts = shown.get(step);", replace: "    const facts = shown.get(step) ?? (step < STEPS_WITH_SHOW_ME ? stepFacts(STEP_IDS[step], context()) : undefined);" }],
    run: browser("checklist.spec.mjs"), fails: [T.order] },
  { id: "B06", what: "Show me is not counted as help", edits: [{ file: CS, find: "|| !countCheck(game)) return;", replace: "|| !game?.coach) return;" }],
    run: browser("checklist.spec.mjs"), fails: [T.showMe] },
  { id: "B07", what: "Closing the checklist changes the game (an undo is counted)", edits: [{ file: CS, find: "    board.setHighlights([]);\n    draw();\n    onClose();", replace: "    board.setHighlights([]);\n    getGame().undoCount += 1;\n    saveGame();\n    draw();\n    onClose();" }],
    run: browser("checklist.spec.mjs"), fails: [T.unchanged] },
  { id: "B08", what: "The checklist opens on the computer's turn", edits: [{ file: APP, find: "  ui.checklistOpen.disabled = !game.isPlayerTurn() || Boolean(pendingConfirm) || warning || over;", replace: "  ui.checklistOpen.disabled = over;" }],
    run: browser("checklist.spec.mjs"), fails: [T.turn] },
  // ---- browser: marks, bars and the last capture (marks.spec.mjs, coach-look.spec.mjs) ----
  { id: "B09", what: "The last move is not marked", edits: [{ file: APP, find: "    if (last) marks.push({ square: last.slice(0, 2), kind: MARK.last }, { square: last.slice(2, 4), kind: MARK.last });", replace: "" }],
    run: browser("marks.spec.mjs coach-look.spec.mjs"), fails: [T.marks, T.marksNew, "C3 marks: the coach's take-back takes the last-move marks back with the move"] },
  { id: "B10", what: "The legal moves of a piece picked up are not marked", edits: [{ file: APP, find: "      picked = ok ? event.squareFrom : null;", replace: "      picked = null;" }],
    run: browser("marks.spec.mjs"), fails: [T.marks] },
  { id: "B11", what: "Check is not marked", edits: [{ file: APP, find: "      if (inCheck) marks.push({ square: inCheck, kind: MARK.check });", replace: "" }],
    run: browser("marks.spec.mjs"), fails: [T.marks] },
  { id: "B12", what: "Pawns count nothing in the material difference", edits: [{ file: MA, find: "export const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };", replace: "export const VALUES = { p: 0, n: 3, b: 3, r: 5, q: 9, k: 0 };" }],
    run: browser("marks.spec.mjs"), fails: [T.bars] },
  { id: "B13", what: "The card never says what the last move took", edits: [{ file: APP, find: "  ui.captureNote.hidden = !show || !took;", replace: "  ui.captureNote.hidden = true;" }],
    run: browser("marks.spec.mjs"), fails: [T.bars, T.capPromo, T.capEp] },
  { id: "B14", what: "The piece taken last is not marked in the name bar", edits: [{ file: APP, find: "    if (latest === p && !marked) {", replace: "    if (false) {" }],
    run: browser("marks.spec.mjs"), fails: [T.bars, T.capPromo] },
  // ---- browser: tabs and the game's back arrow (tabs.spec.mjs) ----
  { id: "B15", what: "The game's back arrow abandons an unfinished game without asking", edits: [{ file: APP, find: 'ui.gameBack.addEventListener("click", () => (inProgress() ? askToConfirm("back") : goHome()));', replace: 'ui.gameBack.addEventListener("click", () => (inProgress() ? showSetup() : goHome()));' }],
    run: browser("tabs.spec.mjs"), fails: [T.tabsGame] },
  { id: "B16", what: "A practice screen opens over an unfinished game", edits: [{ file: APP, find: "  if (game && !(game.isOver() && view === \"home\")) return;\n  if (extra === name", replace: "  if (extra === name" }, { file: APP, find: "  ui.tabs.hidden = !tabs;", replace: "  ui.tabs.hidden = !(tabs || screenName === \"game\");" }],
    run: browser("tabs.spec.mjs"), fails: [T.tabsGame, T.tabsPlay] },
  { id: "B17", what: "The More row does not hold back a warning's buttons", edits: [{ file: APP, find: "  blocked: () => Boolean(pendingConfirm) || moreOpen,", replace: "  blocked: () => Boolean(pendingConfirm)," }],
    run: browser("coach-look.spec.mjs"), fails: ["C1 More row: while it is open, a warning's buttons wait until it is closed"] },
  // ---- browser: fonts and other sites (security-look.spec.mjs) ----
  { id: "B18", what: "The page uses a font from another site", edits: [css('@font-face { font-family: "Other"; src: url("https://fonts.example.invalid/other.woff2") format("woff2"); }\nbody { font-family: Other, Inter, sans-serif; }')],
    run: browser("security-look.spec.mjs"), fails: [T.fonts] },
  { id: "B19", what: "The fonts are not loaded (no @font-face)", edits: [{ file: "public/css/app.css", find: '@font-face { font-family: "Fraunces"; font-style: normal; font-weight: 600; font-display: swap; src: url("../vendor/fraunces@5.3.1/fraunces-latin-600-normal.woff2") format("woff2"); }', replace: "" }],
    run: browser("security-look.spec.mjs"), fails: [T.fonts] },
  { id: "B20", what: "A tampered checks count is kept (browser)", edits: [{ file: ST, find: "!countKeys.every((k) => isInt(data.counts[k])", replace: "!countKeys.every((k) => k === CHECKS_KEY || isInt(data.counts[k])" }],
    run: browser("security-look.spec.mjs"), fails: [T.tamper] },
  // ---- browser: C11, changed (agreed at the clarify gate) ----
  { id: "S01", what: "The coach's check after a move is not cut off by its time budget", edits: [{ file: "public/js/coach.js", find: "  return Math.min(COACH_SETTINGS.warningBudgetMaxMs, REPLY_LIMIT_MS - LEVELS[level].movetimeMs - COACH_SETTINGS.replyMarginMs);", replace: "  return 600_000;" }],
    run: browser("z-coach-speed.spec.mjs", "held back"), fails: ["C11 coach speed: with the engine's answers held back after the move the check runs out of time: nothing shows, the computer replies within 2 s"] },
  // ---- browser: the Phase 2b Resign test, changed 2026-12-07 (agreed by the overseer) ----
  { id: "S02", what: "The warning's buttons do not wait while the Resign confirm shows", edits: [{ file: APP, find: "  blocked: () => Boolean(pendingConfirm) || moreOpen,", replace: "  blocked: () => moreOpen," }],
    run: browser("z-coach-warning.spec.mjs", "Resign is pressed"), fails: ["C4 coach warning: if Resign is pressed while the move is checked, only the resign confirm shows until it is answered"] },
  // ---- after the Phase 2d fresh review (2026-12-07) ----
  { id: "R01", what: "S1: in check with nothing else attacked, the plain none sentence", edits: [{ file: CS, find: "lines.push(facts.check ? F.noneOtherAttacked : F.noneAttacked);", replace: "lines.push(F.noneAttacked);" }],
    run: unit("checklist-words.test.mjs"), fails: ["S1 checklist words: in check with nothing else attacked, the second sentence says other pieces"] },
  { id: "R02", what: "S2: step 1 says the moved piece gives check", edits: [{ file: TX, find: '    gaveCheck: "Your king is in check now.",', replace: '    gaveCheck: "It gives check.",' }],
    run: unit("checklist-words.test.mjs"), fails: ["S2 checklist words: a check after the computer's move is said without naming which piece gives it"] },
  { id: "R03", what: "S3: the coach's marks stay on the checklist's board", edits: [{ file: "public/css/app.css", find: 'body[data-screen="checklist"] #board .markers, body[data-screen="checklist"] #board .arrows { display: none; }', replace: "" }],
    run: browser("coach-look.spec.mjs", "S3"), fails: ["S3 N7 checklist: a hint's circle and arrow are hidden while it shows; closing brings back the hint, its marks and the coach's message exactly"] },
  { id: "R04", what: "S4: the choices are 34 px tall", edits: [css(".choices label { min-height: 34px !important; height: 34px; }")],
    run: browser("look.spec.mjs", "the start screen has its parts.*390x844"), fails: [look("the start screen", "390x844").replace("icon buttons, at", "icon buttons, with 44 px controls, at")] },
  { id: "R05", what: "S6: focus is not given back to the Checklist button", edits: [{ file: APP, find: "    render();\n    ui.checklistOpen.focus();".replace("\\n", "\n"), replace: "    render();" }],
    run: browser("look-fixes.spec.mjs", "S6 focus"), fails: ["S6 focus: it moves to the checklist's question, stays there on each step, and returns to the Checklist button; More and Close move it too"] },
  { id: "R06", what: "S6: the taken pieces are not images and the capture sentence is not a status", edits: [{ file: "public/index.html", find: '<span id="player-taken" class="taken" role="img"></span>', replace: '<span id="player-taken" class="taken"></span>' }, { file: "public/index.html", find: ' role="status" aria-live="polite" hidden></p>', replace: " hidden></p>" }],
    run: browser("look-fixes.spec.mjs", "S6 roles"), fails: ["S6 roles: the taken pieces are labelled images, the capture sentence and the facts are read out when they change"] },
  { id: "R07", what: "N1: the start screen hides the engine's failure while a finished game is kept", edits: [{ file: APP, find: "  if (engineFailed && (!game?.isOver() || atHome())) return", replace: "  if (engineFailed && !game?.isOver()) return" }],
    run: browser("look-fixes.spec.mjs", "N1"), fails: ["N1 status: the start screen shows the engine's failure message while a finished game is kept"] },
  { id: "R08", what: "N2: the coordinates have no halo", edits: [{ file: "public/css/app.css", find: "stroke-linejoin: round; paint-order: stroke fill;", replace: "stroke-linejoin: round;" }],
    run: unit("look-text.test.mjs"), fails: ["C8 contrast: every text colour on the background it is used on is at least 4.5:1"] },
  { id: "R09", what: "N3: the six step names in one row on a narrow phone", edits: [{ file: "public/css/app.css", find: "@media (max-width: 480px), (min-aspect-ratio: 1/1) {\n  .step-bar".replace("\\n", "\n"), replace: "@media (max-width: 1px) {\n  .step-bar".replace("\\n", "\n") }],
    run: browser("look-fixes.spec.mjs", "N3"), fails: ["N3 checklist: on a 320 px wide phone the step names are at least 11 px and each fits its box"] },
  { id: "R10", what: "N4: one sentence for each promotion piece", edits: [{ file: CS, find: "    const g = m.promotion && groups.find(", replace: "    const g = false && groups.find(" }],
    run: unit("checklist-words.test.mjs"), fails: ["N4 checklist words: one line for each promotion move, naming its choices; a check names only the pieces that give it"] },
  { id: "R11", what: "N5: an older saved game says nothing about Show me", edits: [{ file: CS, find: "(canShow ? CHECKLIST.think : CHECKLIST.noShowMe)", replace: '(canShow ? CHECKLIST.think : "")' }],
    run: browser("look-fixes.spec.mjs", "N5"), fails: ["N5 checklist: a game saved before the coach data existed says plainly that Show me is not available"] },
  { id: "R12", what: "N6: a long list of facts never says it scrolls", edits: [{ file: CS, find: "    el.more.hidden = !open || f.scrollHeight - f.clientHeight - f.scrollTop <= 2;", replace: "    el.more.hidden = true;" }],
    run: browser("look-fixes.spec.mjs", "N6"), fails: ["N6 checklist: a list of facts longer than its box says it scrolls, until it is scrolled to the end"] },
  { id: "R13", what: "N7: closing the checklist forgets the hint in progress", edits: [{ file: APP, find: "  onClose: () => {\n    render();".replace("\\n", "\n"), replace: "  onClose: () => {\n    coach.reset();\n    render();".replace(/\\n/g, "\n") }],
    run: browser("coach-look.spec.mjs", "S3"), fails: ["S3 N7 checklist: a hint's circle and arrow are hidden while it shows; closing brings back the hint, its marks and the coach's message exactly"] },
  // ---- after the re-check of 943ea0d (2026-12-07) ----
  { id: "Q01", what: "R1: only the box and its word take a press, not the whole row", edits: [{ file: APP, find: "  if (event.target !== ui.coachSwitch) ui.coachSwitch.click();", replace: "  if (event.target === ui.coachSwitchLabel) ui.coachSwitch.click();" }],
    run: browser("look-fixes.spec.mjs", "R1"), fails: ["R1 Coach switch: a tap anywhere on its 44 px row, even at the far edge, turns it off and on"] },
  { id: "Q02", what: "R2: the check sentence comes before the lit squares sentence", edits: [{ file: CS, find: "    if (facts.attacks.length === 0) lines.push(F.attacksNone);", replace: "    if (facts.check) lines.push(F.gaveCheck);\n    if (facts.attacks.length === 0) lines.push(F.attacksNone);".replace("\\n", "\n") }, { file: CS, find: "    // the check comes last, so \"it\" above always means the piece that moved (after the re-check)\n    if (facts.check) lines.push(F.gaveCheck);\n".replace(/\\n/g, "\n"), replace: "" }],
    run: unit("checklist-words.test.mjs"), fails: ["S2 R2 checklist words: a check after the computer's move is said last, without naming which piece gives it"] },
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
    if (tap) names.add(tap[1].trim());
    const pw = line.match(/✘\s+\d+\s+.*?›\s+(?:.*?›\s+)?(.*?)\s+\(\d+(?:\.\d+)?(?:ms|s|m)\)\s*$/);
    if (pw) names.add(pw[1].trim());
  }
  return names;
}

const args = process.argv.slice(2);

// --check: confirm every mutation still applies to the current code, without running tests.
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
const chosen = args.includes("--slow")
  ? MUTATIONS.filter((m) => m.slow)
  : args.length ? MUTATIONS.filter((m) => args.includes(m.id)) : MUTATIONS.filter((m) => !m.slow);

const logDir = join(repo, "docs", "phases");
mkdirSync(logDir, { recursive: true });
const results = [];
for (const m of chosen) {
  const dir = freshCopy(m.id);
  let output;
  let status;
  try {
    for (const edit of m.edits) applyEdit(dir, edit);
    const r = spawnSync(m.run[0], m.run.slice(1), { cwd: dir, env: { ...process.env, ...(m.env ?? {}), CI: "" }, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    output = `${r.stdout}\n${r.stderr}`;
    status = r.status;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const failed = failedTests(output);
  const missing = m.fails.filter((name) => !failed.has(name));
  const verdict = status !== 0 && missing.length === 0 ? "FAILED AS EXPECTED" : "DID NOT FAIL AS EXPECTED";
  results.push({ id: m.id, verdict, failed: [...failed], missing });
  const lines = output.split("\n").filter((l) => /^\s*(not ok|ok) \d+ - |✘|✓|^# (tests|pass|fail)|failed|passed/.test(l) || /strength |legality /.test(l));
  console.log(`\n===== ${m.id}: ${m.what}`);
  console.log(`command: ${m.run.map((a) => (a === NODE ? "node" : a)).join(" ")}${m.env ? `  env ${JSON.stringify(m.env)}` : ""}`);
  console.log(`exit code: ${status}`);
  console.log(lines.join("\n"));
  console.log(`expected to fail: ${m.fails.length} test(s); ${verdict}${missing.length ? `; did not fail: ${missing.join(" | ")}` : ""}`);
}

console.log("\n===== SUMMARY");
for (const r of results) console.log(`${r.id}: ${r.verdict}`);
const bad = results.filter((r) => r.verdict !== "FAILED AS EXPECTED");
console.log(bad.length ? `${bad.length} mutation(s) did not fail as expected` : `all ${results.length} mutations failed as expected`);
process.exit(bad.length ? 1 : 0);
