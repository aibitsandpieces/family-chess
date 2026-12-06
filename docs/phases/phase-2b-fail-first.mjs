// Phase 2b fail-first evidence.
//
// For every new (or changed) test of Phase 2b, this script shows that it FAILS against a
// deliberately broken copy of the code. Each mutation is applied to a fresh throwaway copy of the
// committed code (git archive HEAD into scratch/, which is never committed), never to the repo
// itself, and nothing broken is ever committed.
//
// Usage (from the repo root):
//   node docs/phases/phase-2b-fail-first.mjs            run every mutation
//   node docs/phases/phase-2b-fail-first.mjs B12 B40    run chosen mutations
//   node docs/phases/phase-2b-fail-first.mjs --check    check every mutation still applies
// Output: raw test output for each mutation, then a summary that checks every listed test failed.

import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const repo = process.cwd();
const NODE = process.execPath;
const unit = (file) => [NODE, "--test", `test/unit/${file}`];
const engineTest = (file, pattern) => [NODE, "--test", "--test-timeout=2400000", ...(pattern ? [`--test-name-pattern=${pattern}`] : []), `test/engine/${file}`];
// --no-deps: run only the chosen tests (the coach timing project otherwise waits for all others)
const browser = (files, grep) => ["npx", "playwright", "test", ...files.split(" ").map((f) => `test/browser/${f}`), "--reporter=list", "--no-deps", ...(grep ? ["-g", grep] : [])];
const SIZES = ["320x568", "360x640", "390x844", "412x915", "1280x800"];

const CAPTURE_NEAR_BEST = { file: "public/js/coach.js", find: "  if (e.score < lineScore(lines[0]) - ANALYSIS.captureCp) return null;\n", replace: "" };
const NEW_CAPTURE_ALWAYS = { file: "public/js/coach.js", find: "  if (!before) return false; // the computer was in check: cannot tell, so no nudge\n", replace: "  return true;\n" };
const NO_CONSECUTIVE_RULE = { file: "public/js/coach.js", find: "if (coach.lastReminder === turnIndex || coach.lastReminder === turnIndex - 1) return { due: false };", replace: "if (coach.lastReminder === turnIndex) return { due: false };" };
const NO_COACH_CHECK = { file: "public/js/game.js", find: '      if (!validCoachData(coach, this.moves.length, level)) throw new Error("bad coach data");\n', replace: "" };
const ANSWER_ON_OPEN = { file: "public/js/review-screen.js", find: "    board.addArrow(ARROW_TYPE.danger, m.played.slice(0, 2), m.played.slice(2, 4));\n    if (engineFailed()) {", replace: "    board.addArrow(ARROW_TYPE.danger, m.played.slice(0, 2), m.played.slice(2, 4));\n    board.addArrow(ARROW_TYPE.success, m.better.slice(0, 2), m.better.slice(2, 4));\n    if (engineFailed()) {" };
const CONFIRM_SKIPPED = [
  { file: "public/js/review.js", find: "if (cand.move === played || lineScore(cand) - v.mine.score < ANALYSIS.confirmCp) continue;", replace: "if (cand.move === played) continue;" },
  { file: "public/js/review.js", find: "          if (own.score - v.mine.score < ANALYSIS.confirmCp) continue;\n", replace: "" },
];
const HINT_KINDS = ["mate", "free capture", "danger", "opening reminder"].map((k) => `C2 coach hint (${k}): the idea, then the piece, then after the pause the move`);

const MUTATIONS = [
  // ---- unit: rules without the engine (coach-rules.test.mjs) ----
  { id: "B01", what: "The pass keeps the en passant square", edits: [{ file: "public/js/patterns.js", find: '  f[3] = "-";\n  if (turn === "b")', replace: '  if (turn === "b")' }],
    run: unit("coach-rules.test.mjs"), fails: ["C2 C3 coach pass position: the other side to move, en passant cleared, castling rights kept, counters right"] },
  { id: "B02", what: "The pass is made even when the side to move is in check", edits: [{ file: "public/js/patterns.js", find: "  if (chess.inCheck()) return null;\n  const f = fen.split", replace: "  const f = fen.split" }],
    run: unit("coach-rules.test.mjs"), fails: ["C2 C3 coach pass position: refused when the side to move is in check (the swap would be illegal)"] },
  { id: "B03", what: "Fast moves count for the reminder from the 3rd move", edits: [{ file: "public/js/coach.js", find: "reminderFromMove: 5,", replace: "reminderFromMove: 3," }],
    run: unit("coach-rules.test.mjs"), fails: ["C6 coach reminder: shown after a very fast move from the player's 5th move on, not before"] },
  { id: "B04", what: "The reminder may come on two turns in a row", edits: [NO_CONSECUTIVE_RULE],
    run: unit("coach-rules.test.mjs"), fails: ["C6 coach reminder: shown just after a warning; never on two turns in a row; at most four a game"] },
  { id: "B05", what: "An only legal move counts as a fast move", edits: [{ file: "public/js/coach.js", find: '  if (chess.moves().length <= 1) return { due: false };\n  return { due: true, reason: "fast", turnIndex };', replace: '  return { due: true, reason: "fast", turnIndex };' }],
    run: unit("coach-rules.test.mjs"), fails: ["C6 coach reminder: no trigger from a timer or from a move that was the only legal one"] },
  { id: "B06", what: "Every free capture counts as just left by the computer", edits: [NEW_CAPTURE_ALWAYS],
    run: unit("coach-rules.test.mjs"), fails: ["C7 coach nudge: a free capture counts as just left only if it was not there before the computer's move"] },
  { id: "B07", what: "The warning budget looks at the last six games", edits: [{ file: "public/js/coach.js", find: "recordWindow: 5,", replace: "recordWindow: 6," }],
    run: unit("coach-rules.test.mjs"), fails: ["C5 coach warning budget: shrinks by one for each clean game among the last five at the level, and grows back"] },
  { id: "B08", what: "A move of exactly 3 seconds counts as fast", edits: [{ file: "public/js/coach.js", find: "ms >= COACH_SETTINGS.fastMs) return null;", replace: "ms > COACH_SETTINGS.fastMs) return null;" }],
    run: unit("coach-rules.test.mjs"), fails: ["C9 coach fast-move note: only for a lesson mistake after a move faster than 3 seconds"] },
  { id: "B09", what: "A nothing-found hint does not count as help", edits: [{ file: "public/js/coach-state.js", find: "c.hints === 0 && c.nothingFound === 0 &&", replace: "c.hints === 0 &&" }],
    run: unit("coach-rules.test.mjs"), fails: ["C8 coach: a game is on your own only with no hints, warnings, nudges, take-backs or undos"] },

  // ---- unit: saved data and settings (coach-state.test.mjs) ----
  { id: "B10", what: "Club has the coach on by default", edits: [{ file: "public/js/levels.js", find: "club: { on: false,", replace: "club: { on: true," }],
    run: unit("coach-state.test.mjs"), fails: ["C10 coach settings: the Coach switch defaults per level (Beginner all, Improver warning and hints, Club off)"] },
  { id: "B11", what: "Coach settings for unknown levels are kept", edits: [{ file: "public/js/coach.js", find: "every((k) => levels.includes(k) && typeof", replace: "every((k) => typeof" }],
    run: unit("coach-state.test.mjs"), fails: ["C10 coach settings: the switch is remembered per level on the device; corrupt settings are thrown away"] },
  { id: "B12", what: "A coached game is saved as version 1, losing its coach data", edits: [{ file: "public/js/game.js", find: "    if (this.coach) {\n      return {\n        version: SAVE_VERSION_COACH,", replace: "    if (this.coach && false) {\n      return {\n        version: SAVE_VERSION_COACH," }],
    run: unit("coach-state.test.mjs"), fails: ["C8 coach game save: version 2 keeps the coach settings, help counts and move times; version 1 still loads, coach off"] },
  { id: "B13", what: "Move times are not checked", edits: [{ file: "public/js/coach-state.js", find: "  if (!data.moveTimes.every((t) => t === null || (isInt(t) && t >= 0 && t <= MAX_MS))) return false;\n", replace: "" }],
    run: unit("coach-state.test.mjs"), fails: ["C8 coach game save: corrupt version 2 data is thrown away, not used"] },
  { id: "B14", what: "Take it back counts as an undo", edits: [{ file: "public/js/game.js", find: "    if (this.coach) this.coach.counts.takeBacks += 1;", replace: "    this.undoCount += 1;" }],
    run: unit("coach-state.test.mjs"), fails: ["C4 C8 coach take-back: takes back only the player's move before the reply, counts as a take-back, not an undo"] },
  { id: "B15", what: "Saved mistakes are not checked against the position", edits: [{ file: "public/js/coach.js", find: "  return legal.has(m.played) && legal.has(m.better);", replace: "  return true;" }],
    run: unit("coach-state.test.mjs"), fails: ["C8 coach record and mistakes: saved and loaded back; corrupt or tampered data is thrown away"] },
  { id: "B16", what: "The computer's move choice reads the coach", edits: [{ file: "public/js/choose-move.js", append: "\n// the coach could change this\n" }],
    run: unit("coach-state.test.mjs"), fails: ["C15 coach: the coach never changes how the computer plays (its settings and move choice read nothing of the coach)"] },

  // ---- unit: engine confirmation with a pretend engine (coach-confirm.test.mjs) ----
  { id: "B17", what: "A free capture is hinted without the engine's rating", edits: [CAPTURE_NEAR_BEST],
    run: unit("coach-confirm.test.mjs"), fails: ["C3 coach: a free capture that plain code sees but the engine does not confirm gives no hint and no nudge fact"] },
  { id: "B18", what: "The engine's word for a mate is trusted without proof", edits: [{ file: "public/js/coach.js", find: "  if (best.mate === 1) move = isMateMove(fen, best.move) ? best.move : mateInOne(new Chess(fen));", replace: "  if (best.mate === 1) move = best.move;" }],
    run: unit("coach-confirm.test.mjs"), fails: ["C3 coach: a mate the engine reports but plain code cannot prove gives no mate hint"] },
  { id: "B19", what: "Any take counts as winning the piece in danger", edits: [{ file: "public/js/coach.js", find: "if (after && lineScore(after) <= -oppScore + ANALYSIS.takeCp) line", replace: "if (after) line" }],
    run: unit("coach-confirm.test.mjs"), fails: ["C3 coach: a piece plain code sees in danger is not called in danger unless the engine confirms it is lost"] },
  { id: "B20", what: "A warning needs no better move rated 200 cp higher", edits: CONFIRM_SKIPPED,
    run: unit("coach-confirm.test.mjs"), fails: ["C3 coach: a move that leaves a piece where plain code says it can be won gets no warning unless the engine confirms"] },
  { id: "B21", what: "The engine is asked even when nothing is loose", edits: [
    { file: "public/js/coach.js", find: "  if (!warningPossible(fenBefore, played, c)) return null;\n", replace: "" },
    { file: "public/js/review.js", find: '  if (only === "unprotected" && loose.length === 0) return null;\n', replace: "" }],
    run: unit("coach-confirm.test.mjs"), fails: ["C3 C11 coach: a move that leaves nothing loose never asks the engine at all (no delay)"] },
  { id: "B22", what: "Nothing is remembered", edits: [{ file: "public/js/coach.js", find: "      if (cache.has(key)) return cache.get(key);\n", replace: "" }],
    run: unit("coach-confirm.test.mjs"), fails: ["C12 coach: the remembered-results engine refuses work once it is cancelled, and never keeps a stopped answer"] },

  // ---- unit: templates (coach-text.test.mjs) ----
  { id: "B23", what: "A coach sentence uses an em dash", edits: [{ file: "public/js/review-text.js", find: 'reminder: "Before you move, look for checks, captures and threats.",', replace: 'reminder: "Before you move \u2014 look for checks, captures and threats.",' }],
    run: unit("coach-text.test.mjs"), fails: ["C13 coach templates: house style: no em dashes, UK spelling, short plain sentences, no banned names"] },
  { id: "B24", what: "Nothing found is presented as safety", edits: [{ file: "public/js/review-text.js", find: 'nothing: "The coach has nothing to point out here. Look for checks, captures and threats yourself.",', replace: 'nothing: "Everything is safe here.",' }],
    run: unit("coach-text.test.mjs"), fails: ["C13 coach templates: silence is never presented as safety; the nudge never names a square"] },
  { id: "B25", what: "The coach code holds words of its own", edits: [{ file: "public/js/coach-screen.js", find: 'message = { kind: "reminder", text: COACH.reminder };', replace: 'message = { kind: "reminder", text: "Check your pieces now." };' }],
    run: unit("coach-text.test.mjs"), fails: ["C13 coach templates: the coach code and page hold no words of their own"] },

  // ---- engine: the coach with the real engine (coach.test.mjs) ----
  { id: "B26", what: "The warning check never warns", edits: [{ file: "public/js/coach.js", find: '  return finding?.type === "unprotected" ? finding : null;', replace: "  return null;" }],
    run: engineTest("coach.test.mjs", "C4 coach warning: shown for every"), fails: ["C4 coach warning: shown for every Phase 2a fixture move that leaves a piece to be won, naming the lesson's piece"] },
  { id: "B27", what: "A warning needs neither a 3-point loss nor a better move rated 200 cp higher (real engine)", edits: [...CONFIRM_SKIPPED, { file: "public/js/review.js", find: "        if (net < ANALYSIS.minPoints) continue;\n", replace: "" }],
    run: engineTest("coach.test.mjs", "C4 coach warning: never shown"), fails: ["C4 coach warning: never shown for the Phase 2a look-alike positions"] },
  { id: "B28", what: "The budget after the move is 300 ms", edits: [{ file: "public/js/coach.js", find: "warningBudgetMaxMs: 1500,", replace: "warningBudgetMaxMs: 300," }],
    run: engineTest("coach.test.mjs", "C4 coach warning: shown for every|C11 coach warning"), fails: ["C11 coach warning: the check after the move stays within the Beginner budget (1.3 s) here, with at least 30 per cent to spare"] },
  { id: "B29", what: "Mate in two is not proved, so not hinted", edits: [{ file: "public/js/coach.js", find: "  else if (forcesMateInTwo(fen, best.move)) move = best.move;\n", replace: "" }],
    run: engineTest("coach.test.mjs", "C2 coach hints: mate"), fails: ["C2 coach hints: mate fixtures give the mate hint with a proved mating move"] },
  { id: "B30", what: "Step 2 marks the target instead of the capturing piece", edits: [{ file: "public/js/coach.js", find: "  else if (hint.move) hint = { ...hint, focus: hint.from, focusPiece: hint.movePiece };", replace: "  else if (hint.move) hint = { ...hint, focus: hint.to, focusPiece: hint.movePiece };" }],
    run: engineTest("coach.test.mjs", "C2 coach hints: free-capture"), fails: ["C2 coach hints: free-capture fixtures give the free-piece hint, marking the capturing piece, never the target"] },
  { id: "B31", what: "Step 2 of a danger hint marks the moving piece", edits: [{ file: "public/js/coach.js", find: '  if (hint.kind === "danger") hint = { ...hint, focus: hint.square, focusPiece: hint.piece };', replace: '  if (hint.kind === "danger") hint = { ...hint, focus: hint.from, focusPiece: hint.movePiece };' }],
    run: engineTest("coach.test.mjs", "C2 coach hints: danger"), fails: ["C2 coach hints: danger fixtures give the danger hint, marking the piece in danger, with a move that keeps it"] },
  { id: "B32", what: "Opening reminders also from positions not from the standard start", edits: [{ file: "public/js/coach.js", find: "  if (startFen !== START_FEN || moveNumber > 10) return null;", replace: "  if (moveNumber > 10) return null;" }],
    run: engineTest("coach.test.mjs", "C2 coach hints: opening"), fails: ["C2 coach hints: opening fixtures give the right reminder; quiet positions give the plain nothing-found hint"] },
  { id: "B33", what: "A free capture is hinted without the engine's rating (real engine)", edits: [CAPTURE_NEAR_BEST],
    run: engineTest("coach.test.mjs", "C3 coach hints"), fails: ["C3 coach hints: patterns plain code sees but the engine does not confirm give no such hint"] },
  { id: "B34", what: "Every free capture counts as just left (real engine)", edits: [NEW_CAPTURE_ALWAYS],
    run: engineTest("coach.test.mjs", "C7 coach nudge"), fails: ["C7 coach nudge: only when the computer's last move left a confirmed free capture (and nothing more urgent)"] },
  { id: "B35", what: "Searches run for a slightly different number of nodes each time", edits: [{ file: "public/js/coach.js", find: "        const result = await fresh(fen, level);", replace: "        const result = await fresh(fen, { ...level, nodes: level.nodes + Math.floor(Math.random() * 60000) });" }],
    run: engineTest("coach.test.mjs", "C12 coach"), fails: ["C12 coach: the same position always gives the same hint and warning, 3 runs idle and 3 with both CPUs busy"] },

  // ---- browser: the lesson (coach-lesson.spec.mjs, and the changed Phase 2a lesson tests) ----
  { id: "B36", what: "The better move is drawn as soon as a moment opens", edits: [ANSWER_ON_OPEN],
    run: browser("z-coach-lesson.spec.mjs", "C1 coach lesson"), fails: ["C1 coach lesson: a moment asks for the better move first; a wrong first try reveals nothing; the second shows the answer", "C1 coach lesson: finding the better move shows the arrow at once; \"Show me\" after a wrong try shows it too"] },
  { id: "B37", what: "A wrong first try draws the better move", edits: [{ file: "public/js/review-screen.js", find: "    if (tries < 2) {\n      board.setPosition(m.fenBefore, false);", replace: "    if (tries < 2) {\n      board.addArrow(ARROW_TYPE.success, m.better.slice(0, 2), m.better.slice(2, 4));\n      board.setPosition(m.fenBefore, false);" }],
    run: browser("z-coach-lesson.spec.mjs", "C1 coach lesson"), fails: ["C1 coach lesson: a moment asks for the better move first; a wrong first try reveals nothing; the second shows the answer", "C1 coach lesson: finding the better move shows the arrow at once; \"Show me\" after a wrong try shows it too"] },
  { id: "B38", what: "Any move under 10 seconds counts as fast in the lesson", edits: [{ file: "public/js/coach.js", find: "ms >= COACH_SETTINGS.fastMs) return null;", replace: "ms >= 10000) return null;" }],
    run: browser("z-coach-lesson.spec.mjs", "C9 coach lesson"), fails: ["C9 coach lesson: the fast-move note appears not after a slower move"] },
  { id: "B39", what: "Show me does nothing (changed Phase 2a test C5 C6)", edits: [{ file: "public/js/review-screen.js", find: '  ui.lessonShowMe.addEventListener("click", showAnswer);\n', replace: "" }],
    run: browser("review.spec.mjs", "C5 C6"), fails: ["C5 C6 the lesson shows one named lesson and at most three moments in priority order, each with the position, both moves and a filled sentence"] },
  { id: "B40", what: "The better move is drawn when a moment opens (changed Phase 2a tests)", edits: [ANSWER_ON_OPEN],
    run: browser("review.spec.mjs security-lesson.spec.mjs", "C7 Try again|the lesson asks no other site"), fails: ["C7 Try again: a wrong move gets one more try, then the answer; the better move gets \"That's it!\"", "security: the lesson asks no other site for anything and breaks no Content Security Policy rule"] },
  { id: "B41", what: "A moment does not wait for a try (changed Phase 2a tests)", edits: [{ file: "public/js/review-screen.js", find: "      reveal(m, \"failed\");\n      return;\n    }\n    waitForTry(m);", replace: "      reveal(m, \"failed\");\n      return;\n    }" }],
    run: browser("review-engine.spec.mjs", "offers no more tries"), fails: ["C7 if the engine stops answering during a try, the lesson says so and offers no more tries"] },
  { id: "B42", what: "A moment opens with no prompt in the feedback line (changed Phase 2a layout tests)", edits: [{ file: "public/js/review-screen.js", find: "ui.tryFeedback.textContent = tries === 0 ? TEXT.yourTry : TEXT.notQuite;", replace: 'ui.tryFeedback.textContent = tries === 0 ? "" : TEXT.notQuite;' }],
    run: browser("layout-lesson.spec.mjs", "the lesson screen fits without scrolling at 390x844"), fails: ["C15 the lesson screen fits without scrolling at 390x844"] },
  { id: "B43", what: "Same, for the wide-font lesson layout test", edits: [{ file: "public/js/review-screen.js", find: "ui.tryFeedback.textContent = tries === 0 ? TEXT.yourTry : TEXT.notQuite;", replace: 'ui.tryFeedback.textContent = tries === 0 ? "" : TEXT.notQuite;' }],
    run: browser("layout-fonts.spec.mjs", "with a wide font, the lesson screen fits with the storage note showing at 390x844"), fails: ["C15 with a wide font, the lesson screen fits with the storage note showing at 390x844"] },

  // ---- browser: hints and the nudge (coach-hints.spec.mjs) ----
  { id: "B44", what: "The pause before the move is half a second", edits: [{ file: "public/js/coach.js", find: "hintPauseMs: 3000,", replace: "hintPauseMs: 500," }],
    run: browser("z-coach-hints.spec.mjs", "C2 coach hint \\("), fails: HINT_KINDS },
  { id: "B45", what: "A nothing-found hint uses the budget", edits: [{ file: "public/js/coach-screen.js", find: '      if (facts.hint.kind === "none") coach.counts.nothingFound += 1;\n      else coach.counts.hints += 1;', replace: "      coach.counts.hints += 1;" }],
    run: browser("z-coach-hints.spec.mjs", "nothing confirmed"), fails: ["C2 coach hint: with nothing confirmed, the hint says so plainly, shows nothing more and uses no budget"] },
  { id: "B46", what: "A hint already paid for on this turn is charged again", edits: [{ file: "public/js/coach-screen.js", find: "    const again = coach.hintPly === ply; // the hint for this turn was already paid for", replace: "    const again = false;" }],
    run: browser("z-coach-hints.spec.mjs", "per-game budget"), fails: ["C2 coach hint: the per-game budget is enforced, and a hint already paid for on this turn is not charged again"] },
  { id: "B47", what: "The nudge marks the free piece", edits: [{ file: "public/js/coach-screen.js", find: '    message = { kind: "nudge", text: nudgeWords(facts.capture) };', replace: '    message = { kind: "nudge", text: nudgeWords(facts.capture) };\n    board.addMarker(MARKER_TYPE.circlePrimary, facts.capture.square);' }],
    run: browser("z-coach-hints.spec.mjs", "C7 coach nudge: shown"), fails: ["C7 coach nudge: shown when the computer's move left a confirmed free piece, without naming the square"] },
  { id: "B48", what: "The nudge ignores its budget", edits: [{ file: "public/js/coach-screen.js", find: "    if (!coach.features.nudge || coach.counts.nudges >= coach.budgets.nudges) return;", replace: "    if (!coach.features.nudge) return;" }],
    run: browser("z-coach-hints.spec.mjs", "C7 coach nudge: not when"), fails: ["C7 coach nudge: not when its budget is used, not when a mate is there, not for a piece that was already free"] },

  // ---- browser: the warning, its budget and the reminder (coach-warning.spec.mjs) ----
  { id: "B49", what: "The warning names the piece at once", edits: [{ file: "public/js/coach-screen.js", find: '    message = { kind: "warning", text: COACH.warning };', replace: '    message = { kind: "warning", text: warningNamed(finding) };' }],
    run: browser("z-coach-warning.spec.mjs", "names it only after Show me"), fails: ["C4 coach warning: shown after a move that leaves a piece to be won; names it only after Show me; the computer waits"] },
  { id: "B50", what: "The computer replies while the warning shows", edits: [{ file: "public/js/app.js", find: "      render();\n      return;\n    }\n  }\n  let found;", replace: "      render();\n    }\n  }\n  let found;" }],
    run: browser("z-coach-warning.spec.mjs", "names it only after Show me"), fails: ["C4 coach warning: shown after a move that leaves a piece to be won; names it only after Show me; the computer waits"] },
  { id: "B51", what: "Take it back does not record the take-back in the mistakes", edits: [{ file: "public/js/coach-screen.js", find: "      saveMistakes(storage, { ...mistakes, items: [...mistakes.items.slice(0, -1), { ...lastItem, takenBack: true }] });", replace: "      void 0;" }],
    run: browser("z-coach-warning.spec.mjs", "names it only after Show me"), fails: ["C4 coach warning: shown after a move that leaves a piece to be won; names it only after Show me; the computer waits"] },
  { id: "B52", what: "Play on does not let the computer reply", edits: [{ file: "public/js/coach-screen.js", find: "    draw();\n    w.onPlayOn();", replace: "    draw();\n    void w;" }],
    run: browser("z-coach-warning.spec.mjs", "Play on"), fails: ["C4 coach warning: \"Play on\" lets the computer reply, and the mistake is still recorded"] },
  { id: "B53", what: "The warning comes from plain code alone", edits: [{ file: "public/js/coach-screen.js", find: "      prefetchWarning({ engine: eng, ...snapshot }).then(() => warningCheck({ engine: eng, ...snapshot })).then(", replace: '      Promise.resolve({ fenBefore: game.fens.at(-2) ?? game.startFen, played: game.moves.at(-1), better: game.moves.at(-1), lostPiece: "n", lostSquare: "c6" }).then(' }],
    run: browser("z-coach-warning.spec.mjs", "look-alike"), fails: ["C4 coach warning: never shown for a Phase 2a look-alike; the computer simply replies"] },
  { id: "B54", what: "The check runs with no budget left", edits: [{ file: "public/js/coach-screen.js", find: "    if (!game || warningsLeft() <= 0) {", replace: "    if (!game) {" }],
    run: browser("z-coach-warning.spec.mjs", "budget is used up"), fails: ["C5 coach warning: when the game's warning budget is used up, no warning is shown and nothing is checked"] },
  { id: "B55", what: "The warning budget never shrinks", edits: [{ file: "public/js/coach.js", find: "  return Math.max(0, base - recent.filter(isClean).length);", replace: "  return base;" }],
    run: browser("z-coach-warning.spec.mjs", "budget shrinks"), fails: ["C5 coach warning: the budget shrinks with each clean recent game at the level, and grows back"] },
  { id: "B56", what: "The reminder may come on two turns in a row (browser)", edits: [NO_CONSECUTIVE_RULE],
    run: browser("z-coach-warning.spec.mjs", "C6 coach reminder"), fails: ["C6 coach reminder: shown after a very fast move, never on the next turn too, and never from a timer"] },

  // ---- browser: settings and the record (coach-settings.spec.mjs) ----
  { id: "B57", what: "Club has the coach on by default (browser)", edits: [{ file: "public/js/levels.js", find: "club: { on: false,", replace: "club: { on: true," }],
    run: browser("z-coach-settings.spec.mjs", "shows each level's default"), fails: ["C10 coach settings: the Coach switch shows each level's default, and the game gets that level's coach"] },
  { id: "B58", what: "A changed switch is not remembered", edits: [{ file: "public/js/app.js", find: 'ui.coachSwitch.addEventListener("change", () => saveCoachSetting(storage, ui.setup.elements.level.value, ui.coachSwitch.checked));\n', replace: "" }],
    run: browser("z-coach-settings.spec.mjs", "remembered for its level"), fails: ["C10 coach settings: a changed switch is remembered for its level after a reload; with the coach off nothing coaches"] },
  { id: "B59", what: "A nudge does not count as help", edits: [{ file: "public/js/coach-state.js", find: "c.warnings === 0 && c.nudges === 0 &&", replace: "c.warnings === 0 &&" }],
    run: browser("z-coach-settings.spec.mjs", "on your own"), fails: ["C8 coach record: a finished game says \"on your own\" or \"with help\", with its counts saved"] },
  { id: "B60", what: "Saved coach data is not checked", edits: [NO_COACH_CHECK],
    run: browser("z-coach-settings.spec.mjs z-coach-security.spec.mjs", "corrupt saved coach data|markup hidden"), fails: ["C8 coach record: corrupt saved coach data is thrown away and a fresh start is shown", "security: markup hidden in saved coach data, the record or the mistakes is never shown as page content"] },

  // ---- browser: speed, layout and security ----
  { id: "B61", what: "The check after a move has no time limit", edits: [{ file: "public/js/coach-screen.js", find: "      const timer = visibleTimer(warningBudgetMs(game.level), () => {\n        timedOut = true;\n        resolve(null);\n      });", replace: "      const timer = { cancel() {} };" }],
    run: browser("z-coach-speed.spec.mjs", "five times slower"), fails: ["C11 coach speed: with an engine five times slower the check runs out of time: nothing shows, the computer replies within 2 s"] },
  { id: "B62", what: "The check after a move gets only 200 ms", edits: [{ file: "public/js/coach.js", find: "warningBudgetMaxMs: 1500,", replace: "warningBudgetMaxMs: 200," }],
    run: browser("z-coach-speed.spec.mjs", "finishes within the budget"), fails: ["C11 coach speed: here the check after a move finishes within the budget, 30 per cent to spare, and the warning shows", "C11 coach speed: with Chromium's CPU slowed 4x, the check still finishes within the budget and the warning shows"] },
  { id: "B84", what: "The check after a move gets only 600 ms (the 12-fixture throttled test)", edits: [{ file: "public/js/coach.js", find: "warningBudgetMaxMs: 1500,", replace: "warningBudgetMaxMs: 600," }],
    run: browser("z-coach-speed.spec.mjs", "every Phase 2a lost-piece fixture"), fails: ["C11 coach speed: with Chromium's CPU slowed 4x, every Phase 2a lost-piece fixture's check finishes within the budget, the median with 30 per cent to spare"] },
  { id: "B65", what: "The check may use up the whole 2 s reply limit", edits: [{ file: "public/js/coach.js", find: "  return Math.min(COACH_SETTINGS.warningBudgetMaxMs, REPLY_LIMIT_MS - LEVELS[level].movetimeMs - COACH_SETTINGS.replyMarginMs);", replace: "  return 1950;" }],
    run: browser("z-coach-speed.spec.mjs", "five times slower"), fails: ["C11 coach speed: with an engine five times slower the check runs out of time: nothing shows, the computer replies within 2 s"] },
  { id: "B63", what: "No extra room under the board for the coach", edits: [{ file: "public/css/app.css", find: "  --panel: 296px;", replace: "  --panel: 248px;" }],
    run: browser("z-coach-layout.spec.mjs", "nothing found\\) with a wide font at 320x568"), fails: ["C14 coach layout: fits with the longest coach message (nothing found) with a wide font at 320x568"] },
  // ---- unit: the faster capture checks give the Phase 2a answers (patterns-speed.test.mjs) ----
  { id: "B66", what: "Attackers are tried in the opposite board order (another capture on a tie)", edits: [{ file: "public/js/patterns.js", find: "  for (const from of chess.attackers(square)) {\n    for (const m of chess.moves({ square: from, verbose: true })) {", replace: "  for (const from of chess.attackers(square).reverse()) {\n    for (const m of chess.moves({ square: from, verbose: true })) {" }],
    run: unit("patterns-speed.test.mjs"), fails: ["C11 coach speed: the faster capture checks give exactly the Phase 2a answers on every fixture position"] },
  { id: "B67", what: "En passant captures are left out of the capture search", edits: [{ file: "public/js/patterns.js", find: '    for (const m of chess.moves({ piece: "p", verbose: true })) if (m.flags.includes("e")) out.push(m);\n', replace: "" }],
    run: unit("patterns-speed.test.mjs"), fails: ["C11 coach speed: the faster capture checks give exactly the Phase 2a answers on every fixture position"] },
  { id: "B68", what: "A remembered answer is handed out itself, so a caller can change it", edits: [{ file: "public/js/patterns.js", find: "  return found.map((l) => ({ ...l }));", replace: "  return found;" }],
    run: unit("patterns-speed.test.mjs"), fails: ["C11 coach speed: the faster capture checks give exactly the Phase 2a answers on every fixture position"] },
  // (No mutation for the engine pool's speed: with the faster plain code, one engine alone also
  // stays inside the Node headroom test, so the pool's speed is measured, not asserted there. Its
  // correctness is B70.)

  { id: "B70", what: "Searches on one engine may run into each other (a clean memory split from its search)", edits: [{ file: "public/js/coach.js", find: "      const run = chains[i].then(async () => {", replace: "      const run = Promise.resolve().then(async () => {" }],
    run: unit("coach-pool.test.mjs"), fails: ["C12 coach engines: searches asked for at once never split a clean memory from its search", "C12 coach engines: with one engine and no pool given, searches asked for at once still run one after another"] },

  { id: "B71", what: "Capture and danger hints also while 500 cp or more behind", edits: [{ file: "public/js/coach.js", find: "  const behind = lineScore(best) <= -COACH_SETTINGS.behindCp;", replace: "  const behind = false;" }],
    run: unit("coach-confirm.test.mjs"), fails: ["C3 coach: 500 cp or more behind there is no capture or danger hint and no nudge fact; a mate or an opening reminder still comes"] },
  { id: "B72", what: "Capture and danger hints also while 500 cp or more behind (real engine, the four flagged positions)", edits: [{ file: "public/js/coach.js", find: "  const behind = lineScore(best) <= -COACH_SETTINGS.behindCp;", replace: "  const behind = false;" }],
    run: engineTest("coach.test.mjs", "C3 coach hints: 500 cp"), fails: ["C3 coach hints: 500 cp or more behind, the four positions the truth check flagged give no capture or danger hint and no nudge"] },
  { id: "B73", what: "The behind rule also silences a capture at 499 cp behind", edits: [{ file: "public/js/coach.js", find: "behindCp: 500,", replace: "behindCp: 400," }],
    run: unit("coach-confirm.test.mjs"), fails: ["C3 coach: 500 cp or more behind there is no capture or danger hint and no nudge fact; a mate or an opening reminder still comes"] },

  { id: "B74", what: "The coach's engines start for every page and never shut down", edits: [{ file: "public/js/app.js", find: "  const wanted = engineIsReady && !engineFailed && Boolean(game?.coach?.on) && !game.isOver();", replace: "  const wanted = engineIsReady && !engineFailed;" }],
    run: browser("z-coach-engines.spec.mjs"), fails: ["C11 coach engines: three engines during a coached game, back to one once it ends; one only for a finished game's lesson", "C11 coach engines: a game with the coach off never starts them"] },

  // ---- after the fresh reviewer (2026-12-06) ----
  { id: "B75", what: "An undo leaves the hint's half-move mark behind", edits: [{ file: "public/js/game.js", find: "      if (this.coach.hintPly > this.moves.length) this.coach.hintPly = -1;\n", replace: "" }],
    run: unit("coach-state.test.mjs"), fails: ["C8 coach save: a hint or nudge on a turn later taken back is forgotten, so the save stays valid and gives no stale free hint"] },
  { id: "B76", what: "An undo leaves the hint's half-move mark behind (browser: hint, Undo, reload)", edits: [{ file: "public/js/game.js", find: "      if (this.coach.hintPly > this.moves.length) this.coach.hintPly = -1;\n", replace: "" }],
    run: browser("z-coach-hints.spec.mjs", "after a hint, an Undo and a reload"), fails: ["C8 coach hint: after a hint, an Undo and a reload the game is kept (the hint's turn is forgotten)"] },
  { id: "B77", what: "An undo leaves the nudge's half-move mark behind", edits: [{ file: "public/js/game.js", find: "      if (this.coach.nudgedPly > this.moves.length) this.coach.nudgedPly = -1;\n", replace: "" }],
    run: unit("coach-state.test.mjs"), fails: ["C8 coach save: a hint or nudge on a turn later taken back is forgotten, so the save stays valid and gives no stale free hint"] },
  { id: "B78", what: "The nudge's turn is not saved", edits: [{ file: "public/js/coach-screen.js", find: "    coach.nudgedPly = game.moves.length; // not again on this turn (after a take-back or a reload)\n", replace: "" }],
    run: browser("z-coach-hints.spec.mjs", "a reload on the same turn"), fails: ["C7 coach nudge: a reload on the same turn does not spend a second nudge"] },
  { id: "B79", what: "Every winning capture is called a free piece", edits: [{ file: "public/js/coach.js", find: "    if (hint.kind === \"capture\") return hint.free ? COACH.idea.capture : COACH.idea.win;\n", replace: "" }],
    run: unit("coach-text.test.mjs"), fails: ["C13 coach templates: silence is never presented as safety; the nudge never names a square"] },
  { id: "B80", what: "Every nudge says unprotected", edits: [{ file: "public/js/coach.js", find: "  return capture.free ? COACH.nudge : COACH.nudgeWin;", replace: "  return COACH.nudge;" }],
    run: engineTest("coach.test.mjs", "C13 coach wording"), fails: ["C13 coach wording: a piece that can be taken back is never called free or unprotected (hint and nudge, exact words)"] },
  { id: "B81", what: "A guarded piece counts as free", edits: [{ file: "public/js/coach.js", find: "  const unguarded = !after.moves({ verbose: true }).some((m) => m.to === cap.square && m.captured);", replace: "  const unguarded = true;" }],
    run: engineTest("coach.test.mjs", "C13 coach wording"), fails: ["C13 coach wording: a piece that can be taken back is never called free or unprotected (hint and nudge, exact words)"] },
  { id: "B82", what: "The fast note calls every missed capture free", edits: [{ file: "public/js/coach.js", find: "fill(moment.free ? COACH.fast.capture : COACH.fast.captureWin,", replace: "fill(COACH.fast.capture," }],
    run: unit("coach-rules.test.mjs"), fails: ["C9 coach fast-move note: only for a lesson mistake after a move faster than 3 seconds"] },
  { id: "B83", what: "The warning's buttons show beside the resign confirm", edits: [{ file: "public/js/coach-screen.js", find: "    ui.warningButtons.hidden = !warning || blocked();", replace: "    ui.warningButtons.hidden = !warning;" }],
    run: browser("z-coach-warning.spec.mjs", "if Resign is pressed"), fails: ["C4 coach warning: if Resign is pressed while the move is checked, only the resign confirm shows until it is answered"] },

  { id: "B64", what: "The warning asks another site for something", edits: [{ file: "public/js/coach-screen.js", find: '    message = { kind: "warning", text: COACH.warning };', replace: '    message = { kind: "warning", text: COACH.warning };\n    fetch("https://example.invalid/coach").catch(() => {});' }],
    run: browser("z-coach-security.spec.mjs", "asks no other site"), fails: ["security: coaching (hint, warning, take-back) asks no other site for anything and breaks no Content Security Policy rule"] },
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
