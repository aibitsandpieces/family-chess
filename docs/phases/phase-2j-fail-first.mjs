// Phase 2j (Version 11) fail-first evidence.
//
// For every new or changed test of Phase 2j, this script shows that it FAILS against a deliberately
// broken copy of the code. Each mutation is applied to a fresh throwaway copy of the committed code
// (git archive HEAD into scratch/, which is never committed), never to the repo itself, and nothing
// broken is ever committed. The same runner as docs/phases/phase-2h-fail-first.mjs, plus proof runs
// (expect: "pass"): the redraw guard is proved by breaking the vendored board so that setPosition
// changes its model but draws nothing (the drawing falls behind the model, as on the owner's Pixel),
// which the try-board tests must survive with the guard (G01) and fail without it (G02).
//
// Usage (from the repo root):
//   node docs/phases/phase-2j-fail-first.mjs            run every mutation
//   node docs/phases/phase-2j-fail-first.mjs K01 B02    run chosen mutations
//   node docs/phases/phase-2j-fail-first.mjs --check    check every mutation still applies
//   PW_PORT=4273 node docs/phases/phase-2j-fail-first.mjs R01   another port for the browser tests
// Output: raw test output for each mutation, then a summary.

import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync as copy, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const repo = process.cwd();
const NODE = process.execPath;
const unit = (file) => [NODE, "--test", "--test-timeout=60000", `test/unit/${file}`];
const browser = (files, grep, project = "game") => ["npx", "playwright", "test", ...files.split(" ").map((f) => `test/browser/${f}`), "--reporter=list", "--no-deps", `--project=${project}`, ...(grep ? ["-g", grep] : [])];

const APP = "public/js/app.js";
const REVIEW = "public/js/review-screen.js";
const PRACTICE = "public/js/practice-screen.js";
const MATE = "public/js/mate-line-screen.js";
const SHOW = "public/js/board-show.js";
const TIMERS = "public/js/timers.js";
const COACH = "public/js/coach-screen.js";
const WORDS = "public/js/review-text.js";
const VIEW = "public/vendor/cm-chessboard@8.15.8/src/view/ChessboardView.js";
const BOARD = "public/vendor/cm-chessboard@8.15.8/src/Chessboard.js";
const V10 = "95b8461";
const ANIM = "public/vendor/cm-chessboard@8.15.8/src/view/PositionAnimationsQueue.js";

const TOUCH = "a 412x915 touch screen, tapping the piece, then the square";
const DRAG = "a computer, dragging the piece";
const C1 = {
  lesson: (w) => `2j C1 lesson: after a wrong try the board has gone back when the second try is asked for, and goes back again before the answer is played (${w})`,
  showMe: (w) => `2j C1 lesson: Show me after a wrong try plays the answer from the position before the move (${w})`,
  card: (w) => `2j C1 practice card: after a wrong try the board has gone back when the second try is asked for, and before the answer (${w})`,
  mate: (w) => `2j C1 mate line: after a wrong try at the checkmate the board has gone back when the next try is asked for, and before the checkmate is shown (${w})`,
  failed: "2j C1 lesson: when a try cannot be checked (the engine stops answering), the try is taken back before the answer's arrows are drawn",
  vendor: "2j C1 board-show: the vendored board still has what board-show.js uses (view.redrawPieces, view.piecesGroup, the pieces' data-square and data-piece, the animation queue)",
  behind: "2j C1 board-show: a drawing behind the model is drawn again; a drawing that matches is left alone; a board drawing something is busy",
  neverEnds: "2j C1 lesson (fresh review): a tapped wrong try whose animation never ends is still taken back on the screen when the next try is asked for",
  drawnWhere: "2j C1 board-show (fresh review): a piece is read where it is drawn, not where its data-square says; a fading or off-board piece never matches",
  ghost: "2j C1 lesson (re-check): a dragged wrong try leaves no picture of the piece behind when the board's drawing is stuck",
  gone: "2j C1 lesson (fresh review): Show me, then Next at once: the next moment's position stays on the board",
  race: (w) => `2j C1 lesson (CI fix): a try made straight after a moment opens, or straight after Try again, counts (${w})`,
};
const BOTH = (f) => [f(TOUCH), f(DRAG)];
const C2 = {
  words: "2j C2 practice offer: the words, with no number and nothing to fill in",
  badge: "2j C2 practice offer: no count badge on the page, and no count written into the offer or the Practise card",
  offer: "C1 practice: the start screen offers practice only when cards are due",
  offer2: "C2 practice: another move is judged by the engine with the Try again rules; a right second try reveals but the card still goes back to 1 day",
  offer3: "C8 practice review S2: one bad card is dropped and the other cards and the cleared count are kept",
  more: "C2 practice review N3: the end of a session says more are waiting when cards are still due",
  one: "C2 practice: another move is judged by the engine with the Try again rules; a right second try reveals but the card still goes back to 1 day",
};
const C3 = {
  back: "2j C3 kept game: the back arrow keeps a game in progress with no question; Continue opens it exactly as it was, and it plays on",
  colour: "2j C3 kept game: a board colour chosen while the game is kept shows when it is continued",
  extras: "2j C3 kept game: practice cards, puzzles and checkmate practice while the game is kept never change the saved game, and Continue draws the game again",
  ask: "2j C3 kept game: New game while a game is kept asks first; No keeps it; Yes abandons it and starts the game chosen",
  reload: "2j C3 kept game: a reload with a game kept opens the game screen, as with any game in progress",
  fits: (s) => `2j C3 kept game: the start screen with a game kept, the practice offer and the question before a new game fits, with 44 px controls, at ${s}`,
  coach: "2j C3 kept game: the coach's engines stop while the game is kept and start again on Continue; the coach's counts and the hint showing are unchanged",
  offline: "2j C3 kept game: with a game in progress kept on the start screen, a waiting version is not offered and the page is not loaded again",
  marksHint: "2j C3 kept game (fresh review): the hint's circle and arrow are drawn again on Continue, after the start screen and Progress",
  marksWarning: "2j C3 kept game (fresh review): a warning's circle after Show me is drawn again on Continue, after the start screen and Progress",
  moveTime: "2j C3 kept game (fresh review): the player's move time stops counting while the game is kept",
  above: "2j C3 kept game (fresh review): the kept game's row is above the form, names the game, and Continue is the main button",
  taps: (where, size) => `2j C3 kept game (re-check): two quick taps at ${where} never lose the kept game (${size})`,
  enter: "2j C3 kept game (re-check): Enter on New game, then Enter again at once, keeps the game; the question's safe answer comes first and is focused",
  late: "2j C3 kept game (fresh review): when Chrome lets the new version in only after a game has been started and kept on the start screen, the page is never loaded again",
  watch: "2j C3 timers: the move time stops counting while held and goes on after release, also across the page being hidden",
  pause: "2j C3 timers: the hint's pause does not run out while held, and runs out after the time left once released",
  tabs: "C5 tabs: never on an unfinished game's screen; its back arrow keeps the game (Version 11) and the tabs show on the start screen; only a confirmed New game abandons it",
};
const V = {
  number: "C5 version: the release number is a whole number of 1 or more and the date is a real date; this is Version 11",
  start: (s) => `C5 version: the line shows "Version 11, 16 December 2026" on the busiest start screen, which fits with 44 px controls, at ${s}`,
  update: '2j update: from Version 10 to Version 11 through "Use it now"; everything saved is kept, the practice offer has no number, and Version 11 then works offline, keeping a game in progress behind the back arrow',
};
const FIT_SIZES = ["320x568", "360x640", "360x740", "412x915", "1280x800"];
const LINE_SIZES = ["320x568", "360x640", "390x844", "412x915", "1280x800", "360x740"];
const KEPT_ALL = [C3.back, C3.colour, C3.extras, C3.ask, C3.reload, ...FIT_SIZES.map(C3.fits)];

// The vendored board draws nothing when its position is set (setPosition changes the model only): the
// drawing falls behind the model, as the owner saw. Only board-show.js's guard can repair it.
const DRAWING_BEHIND = { file: BOARD, find: `        return this.positionAnimationsQueue.enqueuePositionChange(positionFrom, this.state.position.clone(), animated)
    }

    async setOrientation`, replace: `        return Promise.resolve() // mutation: the drawing is never updated
    }

    async setOrientation` };
const NO_GUARD = { file: SHOW, find: `  if (!force && drawnPlacement(board) === modelPlacement(board)) return false;
  board.view.redrawPieces();
  return true;`, replace: `  if (!force && drawnPlacement(board) === modelPlacement(board)) return false;
  return true; // mutation: never drawn again` };

// After the Phase 2j fresh review (16 December 2026): the first animated change on the page ends
// without the board's own final drawing, so a piece it moved stays drawn where the animation took it
// while its data-square still names the square it left (the reviewer's finding: a tapped move). The
// board's queue goes on. (The reviewer's other forced case, an animation that never ends and a queue
// that never draws again, is a test of its own: try-board.spec's "animation never ends", S05.)
const HALF = { file: ANIM, find: "                        if (this.chessboard.view) { // if destroyed, no view anymore\n                            this.chessboard.view.redrawPieces(positionTo.squares)", replace: "                        if (this.chessboard.view && !(animated && !window.__halfOnce && (window.__halfOnce = true))) { // mutation: the first animated change is never drawn at its end\n                            this.chessboard.view.redrawPieces(positionTo.squares)" };
// The guard as first pushed: a piece read by its data-square, and no redraw without a difference.
const BY_ATTRIBUTE = { file: SHOW, find: "    const square = drawnSquare(board, g);", replace: "    const square = g.getAttribute(\"data-square\"); // mutation: read by its attribute" };
const NO_FORCE = { file: SHOW, find: "  redrawIfBehind(board, !inTime);", replace: "  redrawIfBehind(board); // mutation: never drawn again without a difference" };

const MUTATIONS = [
  // C1: the try boards
  { id: "B01", what: "The lesson does not take a wrong try back before the second try", edits: [{ file: REVIEW, find: `    if (tries < 2) {
      await showOnBoard(board, m.fenBefore, { animated: true, still: () => my === token && open });
      if (my !== token || !open) return;
      waitForTry(m);`, replace: `    if (tries < 2) {
      waitForTry(m);` }], run: browser("try-board.spec.mjs", "lesson"), fails: [...BOTH(C1.lesson), ...BOTH(C1.showMe)] },
  { id: "B02", what: "A practice card does not take a wrong try back before the second try", edits: [{ file: PRACTICE, find: `    await showOnBoard(board, c.m.fenBefore, { animated: true, still: () => my === token });
    if (my !== token) return;
    if (tries < 2) {`, replace: `    if (tries < 2) {` }], run: browser("try-board.spec.mjs", "practice card"), fails: BOTH(C1.card) },
  { id: "B03", what: "The mate line does not take a wrong checkmate try back", edits: [{ file: MATE, find: `    // Phase 2j: the wrong try glides back at once (it used to snap back after a 600 ms pause)
    await showOnBoard(board, afterReply, { animated: true, still: () => !gone(my) });
    if (gone(my)) return;`, replace: "" }], run: browser("try-board.spec.mjs", "mate line"), fails: BOTH(C1.mate) },
  { id: "B04", what: "A try whose search fails is not taken back before the answer's arrows", edits: [{ file: REVIEW, find: `      await showOnBoard(board, m.fenBefore, { animated: true, still: () => my === token && open });
      if (my !== token || !open) return;
      reveal(m, "failed");`, replace: `      reveal(m, "failed");` }], run: browser("try-board.spec.mjs", "cannot be checked"), fails: [C1.failed] },
  { id: "B05", what: "The take-back is set inside the board's own move handler (before the board has moved the piece)", edits: [{ file: SHOW, find: "  await Promise.resolve();\n  if (!still()) return;", replace: "  if (!still()) return;" }], run: browser("try-board.spec.mjs", "mate line"), fails: BOTH(C1.mate) },
  // After CI on pull request #11 (16 December 2026): a move made straight after Try again, or straight
  // after a moment opens, must count. Both put the board's input on at once; the position must be in
  // the board's model before the browser can handle the next press.
  { id: "R01", what: "The position is set one task later again (Version 11 as first pushed): a press handled first is judged against the old position and lost", edits: [{ file: SHOW, find: "  await Promise.resolve();\n  if (!still()) return;", replace: "  await wait(0);\n  if (!still()) return;" }], run: browser("try-board-race.spec.mjs", ""), fails: BOTH(C1.race) },
  { id: "R02", what: "Only Try again sets its position one task later (a moment opening is right)", edits: [{ file: REVIEW, find: "    showOnBoard(board, m.fenBefore, { still: () => my === token && open });\n    tries = 0;", replace: "    setTimeout(() => showOnBoard(board, m.fenBefore, { still: () => my === token && open }), 0);\n    tries = 0;" }], run: browser("try-board-race.spec.mjs", ""), fails: BOTH(C1.race) },
  // C1: the redraw guard, proved by a board whose drawing falls behind its model
  { id: "G01", what: "PROOF: the vendored board's setPosition draws nothing; with the guard the try boards are still drawn right", expect: "pass", edits: [DRAWING_BEHIND], run: browser("try-board.spec.mjs", "") , fails: [] },
  { id: "G02", what: "The same broken board without the guard (never drawn again)", edits: [DRAWING_BEHIND, NO_GUARD], run: browser("try-board.spec.mjs", ""), fails: [...BOTH(C1.lesson), ...BOTH(C1.showMe), ...BOTH(C1.card), ...BOTH(C1.mate), C1.failed] },
  { id: "G03", what: "The guard never draws again (unit)", edits: [NO_GUARD], run: unit("board-show.test.mjs"), fails: [C1.behind] },
  { id: "S01", what: "PROOF: the first animated change keeps its moved piece drawn on its new square under its old data-square; the try boards are still drawn right", expect: "pass", edits: [HALF], run: browser("try-board.spec.mjs", "2j C1 (lesson|practice card|mate line): after a wrong try|Show me after"), fails: [] },
  { id: "S02", what: "The same, with a piece read by its data-square (the guard as first pushed)", edits: [HALF, BY_ATTRIBUTE], run: browser("try-board.spec.mjs", "2j C1 (lesson|practice card|mate line): after a wrong try|Show me after"), fails: [C1.lesson(TOUCH), C1.card(TOUCH)] }, // a tapped wrong try; a capture or the mate line is drawn again at its next change anyway
  { id: "S05", what: "The tapped wrong try's animation never ends (the test forces it), with the guard as first pushed (data-square, no forced redraw)", edits: [BY_ATTRIBUTE, NO_FORCE], run: browser("try-board.spec.mjs", "animation never ends"), fails: [C1.neverEnds] },
  { id: "S06", what: "PROOF: the same forced case with today's guard", expect: "pass", edits: [], run: browser("try-board.spec.mjs", "animation never ends"), fails: [] },
  { id: "S03", what: "A piece read by its data-square (unit)", edits: [BY_ATTRIBUTE], run: unit("board-show.test.mjs"), fails: [C1.drawnWhere] },
  { id: "S04", what: "No forced redraw (unit)", edits: [{ file: SHOW, find: "  if (!force && drawnPlacement(board) === modelPlacement(board)) return false;", replace: "  if (drawnPlacement(board) === modelPlacement(board)) return false;" }], run: unit("board-show.test.mjs"), fails: [C1.drawnWhere] },
  { id: "G04", what: "A new cm-chessboard without redrawPieces (a bump that breaks the guard)", edits: [{ file: VIEW, find: "    redrawPieces(squares = this.chessboard.state.position.squares) {", replace: "    drawAllPieces(squares = this.chessboard.state.position.squares) {" }], run: unit("board-show.test.mjs"), fails: [C1.vendor] },
  // C2: the practice offer's words
  { id: "W01", what: "The offer counts again (for many and for one)", edits: [{ file: WORDS, find: '  offer: "Some of your mistakes are ready to practise.",', replace: '  offer: "You have 2 mistakes to practise.",' }, { file: WORDS, find: '  oneReady: "A mistake is ready to practise.",', replace: '  oneReady: "You have 1 mistake to practise.",' }], run: browser("practice.spec.mjs practice-fixes.spec.mjs", "offers practice only|another move is judged|one bad card"), fails: [C2.offer, C2.offer2, C2.offer3] },
  { id: "W02", what: "The offer counts again (unit)", edits: [{ file: WORDS, find: '  offer: "Some of your mistakes are ready to practise.",', replace: '  offer: "You have 2 mistakes to practise.",' }], run: unit("offer-words.test.mjs"), fails: [C2.words] },
  { id: "W03", what: "The old words at the end of a session", edits: [{ file: WORDS, find: '  moreWaiting: "There are more when you want them: press Back, then Practise.",', replace: '  moreWaiting: "More mistakes are waiting. Press Back, then Practise, to do the next ones.",' }], run: browser("practice-fixes.spec.mjs", "more are waiting"), fails: [C2.more] },
  // After the Phase 2j fresh review (16 December 2026)
  { id: "W05", what: "One card due still reads as many", edits: [{ file: APP, find: "  return due === 1 ? START.oneReady : START.offer;", replace: "  return START.offer;" }], run: browser("practice.spec.mjs practice-fixes.spec.mjs", "another move is judged|one bad card"), fails: [C2.one, C2.offer3] },
  { id: "W06", what: "\"Well done\" twice at the end of a session", edits: [{ file: WORDS, find: '  moreWaiting: "There are more when you want them: press Back, then Practise.",', replace: '  moreWaiting: "Well done. There are more when you want them: press Back, then Practise.",' }], run: browser("practice-fixes.spec.mjs", "more are waiting"), fails: [C2.more] },
  { id: "W07", what: "The words for one card (unit)", edits: [{ file: WORDS, find: '  oneReady: "A mistake is ready to practise.",', replace: '  oneReady: "You have 1 mistake to practise.",' }], run: unit("offer-words.test.mjs"), fails: [C2.words] },
  { id: "M01", what: "Continue does not draw the coach's marks again", edits: [{ file: COACH, find: `    clearBoardMarks();
    if (hint.step >= 2 && hint.facts) board.addMarker(MARKER_TYPE.circlePrimary, hint.facts.focus);
    if (hint.step === 3 && hint.facts) board.addArrow(ARROW_TYPE.info, hint.facts.from, hint.facts.to);
    if (warning?.named) board.addMarker(MARKER_TYPE.circleDanger, warning.finding.lostSquare);
`, replace: "" }], run: browser("z-coach-kept.spec.mjs", "drawn again", "coach"), fails: [C3.marksHint, C3.marksWarning] },
  { id: "M02", what: "The move time is not held while the game is kept (the reviewer's surviving mutation)", edits: [{ file: APP, find: "    turnWatch?.hold();\n", replace: "" }], run: browser("z-coach-kept.spec.mjs", "move time", "coach"), fails: [C3.moveTime] },
  { id: "M03", what: "An answer for a moment that has gone is set anyway (the reviewer's surviving mutation)", edits: [{ file: SHOW, find: "  await Promise.resolve();\n  if (!still()) return;\n", replace: "  await Promise.resolve();\n" }], run: browser("try-board.spec.mjs", "Next at once"), fails: [C1.gone] },
  { id: "M04", what: "A kept game does not count as in progress for a late takeover (the reviewer's surviving mutation)", regen: true, edits: [{ file: APP, find: "const quietMoment = () => !inProgress() && !extra && !screen.isOpen() && !checklist.isOpen();", replace: "const quietMoment = () => !playing() && !extra && !screen.isOpen() && !checklist.isOpen();" }], run: browser("z-offline-update.spec.mjs", "kept on the start screen", "offline app"), fails: [C3.late] },
  { id: "K21", what: "The kept game's row below the form again", edits: [
    { file: "public/index.html", find: `      <!-- Phase 2j: a game in progress kept after the back arrow, above the form (after the fresh review) -->
      <div id="kept-game" class="kept-row card" hidden><p id="kept-game-text"></p><button type="button" id="kept-continue" class="primary big"></button></div>

`, replace: "" },
    { file: "public/index.html", find: '        <button type="button" id="last-game" class="row-link" hidden>', replace: '        <div id="kept-game" class="kept-row card" hidden><p id="kept-game-text"></p><button type="button" id="kept-continue" class="primary big"></button></div>\n        <button type="button" id="last-game" class="row-link" hidden>' },
  ], run: browser("kept-game.spec.mjs", "above the form"), fails: [C3.above] },
  { id: "K22", what: "The form's New game stays a main button while a game is kept", edits: [{ file: APP, find: '  ui.start.classList.toggle("primary", !keeping);\n', replace: "" }], run: browser("kept-game.spec.mjs", "above the form"), fails: [C3.above] },
  { id: "K23", what: "The kept game's row does not say which game", edits: [{ file: WORDS, find: '  keptText: "Your {level} game as {colour} is saved.",', replace: '  keptText: "Your game is saved.",' }], run: browser("kept-game.spec.mjs", "above the form|keeps a game in progress"), fails: [C3.above, C3.back] },
  { id: "K24", what: "Continue stays while the question shows (no room on a short phone)", edits: [{ file: APP, find: "  ui.keptContinue.hidden = keptAsk;\n", replace: "" }], run: browser("kept-game.spec.mjs", "above the form|fits"), fails: [C3.above, C3.fits("320x568"), C3.fits("360x640")] },
  // After the Phase 2j re-check (16 December 2026)
  { id: "Q01", what: "The question as before the re-check: Yes first, Yes focused, no wait, and the form starts the game once asked", edits: [
    { file: "public/index.html", find: '<div class="kept-buttons"><button type="button" id="kept-no" class="primary"></button><button type="button" id="kept-yes"></button></div>', replace: '<div class="kept-buttons"><button type="button" id="kept-yes" class="primary"></button><button type="button" id="kept-no"></button></div>' },
    { file: "public/css/app.css", find: ".kept-buttons #kept-no { flex-grow: 3; }\n.kept-buttons #kept-yes { flex-grow: 2; }", replace: "" },
    { file: APP, find: "      ui.keptNo.focus();\n    }\n    return;\n  }\n  newFromForm();", replace: "      ui.keptYes.focus();\n      return;\n    }\n  }\n  newFromForm();" },
    { file: APP, find: "  if (performance.now() - keptAskedAt < KEPT_YES_WAIT_MS) {", replace: "  if (false) {" },
  ], run: browser("kept-game.spec.mjs", "re-check"), fails: [C3.taps("the reviewer's point (119, 518)", "412x915"), C3.enter] },
  { id: "Q02", what: "Yes does not wait its 400 ms", edits: [{ file: APP, find: "  if (performance.now() - keptAskedAt < KEPT_YES_WAIT_MS) {", replace: "  if (false) {" }], run: browser("kept-game.spec.mjs", "re-check"), fails: [C3.enter] },
  { id: "Q03", what: "Yes focused when the question opens", edits: [{ file: APP, find: "      ui.keptNo.focus();\n    }\n    return;", replace: "      ui.keptYes.focus();\n    }\n    return;" }], run: browser("kept-game.spec.mjs", "re-check"), fails: [C3.enter] },
  { id: "Q04", what: "Yes first again (the wait kept)", edits: [{ file: "public/index.html", find: '<div class="kept-buttons"><button type="button" id="kept-no" class="primary"></button><button type="button" id="kept-yes"></button></div>', replace: '<div class="kept-buttons"><button type="button" id="kept-yes"></button><button type="button" id="kept-no" class="primary"></button></div>' }], run: browser("kept-game.spec.mjs", "re-check"), fails: [C3.enter] },
  { id: "Q05", what: "The form starts the new game once the question shows (Enter on a choice)", edits: [{ file: APP, find: "      ui.keptNo.focus();\n    }\n    return;\n  }\n  newFromForm();", replace: "      ui.keptNo.focus();\n      return;\n    }\n  }\n  newFromForm();" }], run: browser("kept-game.spec.mjs", "re-check"), fails: [C3.enter] },
  { id: "D01", what: "A forced redraw leaves a dragged piece behind", edits: [{ file: SHOW, find: "  if (force) clearLeftoverDrag(board);\n", replace: "" }], run: browser("try-board.spec.mjs", "re-check"), fails: [C1.ghost] },
  { id: "D02", what: "A new cm-chessboard whose dragged piece is made differently (unit)", edits: [{ file: "public/vendor/cm-chessboard@8.15.8/src/view/VisualMoveInput.js", find: '        this.draggablePiece.classList.add("cm-chessboard-draggable-piece")', replace: '        this.draggablePiece.classList.add("cm-chessboard-dragged")' }], run: unit("board-show.test.mjs"), fails: [C1.vendor] },
  { id: "W04", what: "The count badge is back", edits: [{ file: "public/index.html", find: '<div id="practice-offer" class="offer" data-due="0" hidden>', replace: '<div id="practice-offer" class="offer" data-due="0" hidden><span id="practice-offer-count" class="badge" aria-hidden="true"></span>' }], run: unit("offer-words.test.mjs"), fails: [C2.badge] },
  // C3: the kept game
  { id: "K01", what: "The back arrow abandons a game in progress (as Version 10, without the question)", edits: [{ file: APP, find: "ui.gameBack.addEventListener(\"click\", goHome);", replace: "ui.gameBack.addEventListener(\"click\", () => (inProgress() ? showSetup() : goHome()));" }], run: browser("kept-game.spec.mjs tabs.spec.mjs", "kept game|unfinished game"), fails: [...KEPT_ALL, C3.tabs] },
  { id: "K02", what: "Continue takes a move back", edits: [{ file: APP, find: `  board.setOrientation(game.colour === "white" ? COLOR.white : COLOR.black);
  showPosition();
  render(); // the coach's engines start again (matchCoachEngines)`, replace: `  board.setOrientation(game.colour === "white" ? COLOR.white : COLOR.black);
  game.undo();
  saveGame(storage, game);
  showPosition();
  render(); // the coach's engines start again (matchCoachEngines)` }], run: browser("kept-game.spec.mjs", "Continue"), fails: [C3.back, C3.colour, C3.extras] },
  { id: "K03", what: "Leaving a practice screen writes to the kept game", edits: [{ file: APP, find: `  extra = null; // from now on practice searches are refused`, replace: `  extra = null; // from now on practice searches are refused
  if (game && !game.isOver()) {
    game.undoCount++;
    saveGame(storage, game);
  }` }], run: browser("kept-game.spec.mjs", "board colour|never change"), fails: [C3.colour, C3.extras] },
  { id: "K04", what: "New game while a game is kept does not ask", edits: [{ file: APP, find: "  if (kept() && !keptAsk) {", replace: "  if (false && kept() && !keptAsk) {" }], run: browser("kept-game.spec.mjs tabs.spec.mjs", "asks first|question|unfinished game"), fails: [C3.ask, ...FIT_SIZES.map(C3.fits), C3.tabs] },
  { id: "K05", what: "No, keep it abandons the game", edits: [{ file: APP, find: `ui.keptNo.addEventListener("click", () => {
  keptAsk = false;`, replace: `ui.keptNo.addEventListener("click", () => {
  showSetup();
  keptAsk = false;` }], run: browser("kept-game.spec.mjs", "asks first"), fails: [C3.ask] },
  { id: "K06", what: "The coach's engines keep running while the game is kept", edits: [{ file: APP, find: " && !game.isOver() && view !== \"home\";", replace: " && !game.isOver();" }], run: browser("z-coach-kept.spec.mjs", "", "coach"), fails: [C3.coach] },
  { id: "K07", what: "Continue forgets the hint showing", edits: [{ file: COACH, find: `  function back() {
    pauseTimer?.release();`, replace: `  function back() {
    hint = { step: 0, kind: "" };
    message = null;
    pauseTimer?.release();` }], run: browser("z-coach-kept.spec.mjs", "", "coach"), fails: [C3.coach] },
  { id: "K08", what: "The move time keeps counting while held", edits: [{ file: TIMERS, find: `    hold() {
      held = true;
      update();
    },`, replace: `    hold() {
      update();
    },` }], run: unit("timers-hold.test.mjs"), fails: [C3.watch] },
  { id: "K09", what: "The hint's pause keeps running while held", edits: [{ file: TIMERS, find: `    hold() {
      held = true;
      pause();
    },`, replace: `    hold() {
    },` }], run: unit("timers-hold.test.mjs"), fails: [C3.pause] },
  { id: "K10", what: "A waiting version is offered while a game is kept", regen: true, edits: [{ file: APP, find: "  ui.updateOffer.hidden = !home || kept() || Boolean(extra) || !updates.ready();", replace: "  ui.updateOffer.hidden = !home || Boolean(extra) || !updates.ready();" }], run: browser("z-offline-version.spec.mjs", "kept", "offline app"), fails: [C3.offline] },
  { id: "K11", what: "A reload with a game kept opens the start screen", edits: [{ file: APP, find: "game = loadGame(storage);\n", replace: "game = loadGame(storage);\nif (game && !game.isOver()) view = \"home\";\n" }], run: browser("kept-game.spec.mjs tabs.spec.mjs", "reload|unfinished game"), fails: [C3.reload, C3.tabs] },
  // Version 11
  { id: "V01", what: "Still Version 10 (version.js of Version 10)", regen: true, edits: [{ file: "public/js/version.js", fromCommit: V10 }], run: unit("release.test.mjs"), fails: [V.number] },
  { id: "V02", what: "Still Version 10: the version line on the start screen", regen: true, edits: [{ file: "public/js/version.js", fromCommit: V10 }], run: browser("look-2g.spec.mjs", "busiest start screen"), fails: LINE_SIZES.map(V.start) },
  { id: "U01", what: "This copy still says Version 10, so Version 10 offers nothing new by number", regen: true, edits: [{ file: "public/js/version.js", fromCommit: V10 }], run: browser("z-offline-v10.spec.mjs", "", "offline app"), fails: [V.update] },
  { id: "U02", what: "Version 11 still counts in the offer (the Version 10 words; the update test's save has one card)", regen: true, edits: [{ file: WORDS, find: '  oneReady: "A mistake is ready to practise.",', replace: '  oneReady: "You have 1 mistake to practise.",' }], run: browser("z-offline-v10.spec.mjs", "", "offline app"), fails: [V.update] },
];

// Throwaway copies live in the repo's scratch/ folder (never committed: listed in .git/info/exclude).
function freshCopy(id) {
  mkdirSync(join(repo, "scratch"), { recursive: true });
  const dir = mkdtempSync(join(repo, "scratch", `fail-first-${id}-`));
  execFileSync("bash", ["-c", `git -C "${repo}" archive HEAD | tar -x -C "${dir}"`]);
  symlinkSync(join(repo, "node_modules"), join(dir, "node_modules"));
  // PW_PORT: run the copy's browser tests on another port when 4173 is taken by another run.
  if (process.env.PW_PORT) applyEdit(dir, { file: "playwright.config.mjs", find: "const PORT = 4173;", replace: `const PORT = ${Number(process.env.PW_PORT)};` });
  return dir;
}

function applyEdit(dir, edit) {
  const path = join(dir, edit.file);
  if (edit.remove) return unlinkSync(path);
  if (edit.copyFrom) return copy(join(dir, edit.copyFrom), path);
  if (edit.fromCommit) return writeFileSync(path, execFileSync("git", ["-C", repo, "show", `${edit.fromCommit}:${edit.file}`]));
  if (edit.create !== undefined) {
    mkdirSync(join(path, ".."), { recursive: true });
    return writeFileSync(path, edit.create);
  }
  const text = readFileSync(path, "utf8");
  if (edit.find instanceof RegExp) {
    if (!edit.find.test(text)) throw new Error(`${edit.file}: the pattern is not there: ${edit.find}`);
    return writeFileSync(path, text.replace(edit.find, edit.replace));
  }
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
    // the title after the last "›" (a test inside a describe block has one more)
    const pw = line.match(/✘\s+\d+\s+.*›\s+(.*?)\s+\(\d+(?:\.\d+)?(?:ms|s|m)\)\s*$/);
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
    // GIT_DIR: the Version 10 update test takes Version 10's files from the repo's own history.
    const r = spawnSync(m.run[0], m.run.slice(1), { cwd: dir, env: { ...process.env, CI: "", GIT_DIR: join(repo, ".git") }, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    output = `${r.stdout}\n${r.stderr}`;
    status = r.status;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const failed = failedTests(output);
  const missing = m.fails.filter((name) => !failed.has(name));
  const passes = /\b(\d+) passed\b|^# pass (\d+)/m.test(output);
  const verdict = m.expect === "pass"
    ? (status === 0 && failed.size === 0 && passes ? "PASSED AS EXPECTED" : "DID NOT PASS AS EXPECTED")
    : (status !== 0 && missing.length === 0 ? "FAILED AS EXPECTED" : "DID NOT FAIL AS EXPECTED");
  results.push({ id: m.id, verdict, failed: [...failed], missing });
  const lines = output.split("\n").filter((l) => /^\s*(not ok|ok) \d+ - |✘|✓|^# (tests|pass|fail)|failed|passed/.test(l));
  console.log(`\n===== ${m.id}: ${m.what}`);
  const first = [m.regen && "worker list written again"].filter(Boolean);
  console.log(`command: ${m.run.map((a) => (a === NODE ? "node" : a)).join(" ")}${first.length ? `  (first: ${first.join(", ")})` : ""}`);
  console.log(`exit code: ${status}`);
  console.log(lines.join("\n"));
  if (m.expect === "pass") console.log(`expected to pass (a proof run): ${verdict}`);
  else console.log(`expected to fail: ${m.fails.length} test(s); ${verdict}${missing.length ? `; did not fail: ${missing.join(" | ")}` : ""}`);
}

console.log("\n===== SUMMARY");
for (const r of results) console.log(`${r.id}: ${r.verdict}`);
const bad = results.filter((r) => r.verdict !== "FAILED AS EXPECTED" && r.verdict !== "PASSED AS EXPECTED");
console.log(bad.length ? `${bad.length} mutation(s) did not behave as expected` : `all ${results.length} mutations behaved as expected (failed, or passed for the proof runs)`);
process.exit(bad.length ? 1 : 0);
