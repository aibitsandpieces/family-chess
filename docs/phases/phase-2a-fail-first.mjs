// Phase 2a fail-first evidence.
//
// For every new (or changed) test of Phase 2a, this script shows that it FAILS against a
// deliberately broken copy of the code. Each mutation is applied to a fresh throwaway copy of the
// committed code (git archive HEAD into a temporary folder), never to the repo itself, and nothing
// broken is ever committed.
//
// Usage (from the repo root):
//   node docs/phases/phase-2a-fail-first.mjs            run every mutation except the slow ones
//   node docs/phases/phase-2a-fail-first.mjs --slow     run only the slow strength mutation
//   node docs/phases/phase-2a-fail-first.mjs F12 F40    run chosen mutations
//   node docs/phases/phase-2a-fail-first.mjs --check    check every mutation still applies
// Output: raw test output for each mutation, then a summary that checks every listed test failed.

import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const repo = process.cwd();
const NODE = process.execPath;
const unit = (file) => [NODE, "--test", `test/unit/${file}`];
const engineTest = (file) => [NODE, "--test", "--test-timeout=600000", `test/engine/${file}`];
const browser = (file, grep) => ["npx", "playwright", "test", `test/browser/${file}`, "--reporter=list", ...(grep ? ["-g", grep] : [])];
const SIZES = ["360x640", "390x844", "412x915", "1280x800"];

const MUTATIONS = [
  // ---- engine lines (engine-pv.test.mjs) ----
  { id: "F01", what: "parsePv never reads the line", edits: [{ file: "public/js/engine.js", find: 'return at < 0 ? [] : line.slice(at + 4).trim().split(/\\s+/);', replace: "return [];" }],
    run: unit("engine-pv.test.mjs"), fails: ["C1 review engine: parsePv reads the whole line of moves", "C1 review engine: with withPv each line carries its whole move list; without it, lines are unchanged"] },
  { id: "F02", what: "withPv is ignored", edits: [{ file: "public/js/engine.js", find: "search.withPv ? { ...info, pv: parsePv(line) } : info", replace: "info" }],
    run: unit("engine-pv.test.mjs"), fails: ["C1 review engine: with withPv each line carries its whole move list; without it, lines are unchanged"] },

  // ---- visible-time timers (timers.test.mjs) ----
  { id: "F03", what: "The timer fires at half its time", edits: [{ file: "public/js/timers.js", find: "Math.max(0, remaining)", replace: "Math.max(0, remaining / 2)" }],
    run: unit("timers.test.mjs"), fails: ["C14 timers: a visible-time timer fires after its time while the page stays visible"] },
  { id: "F04", what: "Hiding the page does not pause the timer", edits: [{ file: "public/js/timers.js", find: "    if (hidden()) pause();\n    else run();", replace: "    if (!hidden()) run();" }],
    run: unit("timers.test.mjs"), fails: ["C14 timers: time while the page is hidden does not count"] },
  { id: "F05", what: "A timer starts even while the page is hidden", edits: [{ file: "public/js/timers.js", find: "  if (!hidden()) run();\n  return {", replace: "  run();\n  return {" }],
    run: unit("timers.test.mjs"), fails: ["C14 timers: a timer started while hidden waits for the page to be shown"] },
  { id: "F06", what: "Cancel does nothing", edits: [{ file: "public/js/timers.js", find: "    cancel() {\n      done = true;\n      pause();", replace: "    cancel() {" }],
    run: unit("timers.test.mjs"), fails: ["C14 timers: a cancelled timer never fires, and withVisibleTimeout passes results through or times out"] },

  // ---- slip kinds (slips.test.mjs) ----
  { id: "F07", what: "overlookThreat leaves out the saving check: every legal move counts", edits: [{ file: "public/js/slips.js", find: "    if (ignored) out.push(uciOf(m));", replace: "    out.push(uciOf(m));" }],
    run: unit("slips.test.mjs"), fails: ["C12 slip overlookThreat: after a pawn attacks the knight, the slip leaves the knight where it can be won"] },
  { id: "F08", what: "overlookThreat also counts threats that were already there", edits: [{ file: "public/js/slips.js", find: "const fresh = [...now].filter((sq) => !already.has(sq));", replace: "const fresh = [...now]; void already;" }],
    run: unit("slips.test.mjs"), fails: ["C12 slip overlookThreat: does not apply with no last move, or when the threat was already there before it"] },
  { id: "F09", what: "missCapture lets captures through", edits: [{ file: "public/js/slips.js", find: "return moves.filter((m) => !m.captured).map(uciOf);", replace: "return moves.map(uciOf);" }],
    run: unit("slips.test.mjs"), fails: ["C12 slip missCapture: with a winning capture on the board, the slip plays a move that captures nothing"] },
  { id: "F10", what: "missCapture applies with no winning capture", edits: [{ file: "public/js/slips.js", find: "  if (!winning) return [];\n", replace: "" }],
    run: unit("slips.test.mjs"), fails: ["C12 slip missCapture: does not apply when no capture wins material"] },
  { id: "F12", what: "hangPiece counts every move", edits: [{ file: "public/js/slips.js", find: "    if (gain >= 1) out.push(uciOf(m));", replace: "    if (gain >= 0) out.push(uciOf(m));" }],
    run: unit("slips.test.mjs"), fails: ["C12 slip hangPiece: the slip moves a piece to a square where it can be won", "C12 slip hangPiece: does not apply when no move puts a piece where it can be won"] },
  { id: "F13", what: "With no slip kind possible, a random legal move is played", edits: [{ file: "public/js/choose-move.js", find: "  if (options.length === 0) return null;", replace: '  if (options.length === 0) return { move: pick([...legal], random), slipped: true, slipKind: "random" };' }],
    run: unit("slips.test.mjs"), fails: ["C12 chooseMove human: when no slip kind applies there is no slip, never a random legal move"] },
  { id: "F14", what: "A slip names the wrong kind", edits: [{ file: "public/js/choose-move.js", find: "slipped: true, slipKind: chosen.id };", replace: "slipped: true, slipKind: options[0].id };" }],
    run: unit("slips.test.mjs"), fails: ["C12 chooseMove human: every slip comes from one of the slip kinds, and says which"] },
  { id: "F15", what: "Weights of 0 are ignored", edits: [{ file: "public/js/choose-move.js", find: "if (!(weight > 0) || !Object.hasOwn(SLIP_KINDS, id)) continue;", replace: "if (!Object.hasOwn(SLIP_KINDS, id)) continue;" }],
    run: unit("slips.test.mjs"), fails: ["C12 chooseMove human: a kind with weight 0 is never used, and engine candidates of the kind are preferred"] },
  { id: "F16", what: "Engine candidates of the kind are not preferred", edits: [{ file: "public/js/choose-move.js", find: "pick(natural.length ? natural : chosen.moves, random)", replace: "pick(chosen.moves, random)" }],
    run: unit("slips.test.mjs"), fails: ["C12 chooseMove human: a kind with weight 0 is never used, and engine candidates of the kind are preferred"] },
  { id: "F17", what: "Beginner goes back to random legal slips", edits: [{ file: "public/js/levels.js", find: 'slipFrom: "human",', replace: 'slipFrom: "legal",' }],
    run: unit("slips.test.mjs"), fails: ["C12 levels: Beginner slips are human-style slips, using only the defined slip kinds"] },
  { id: "F18", what: "Changed Phase 1 assertion: a slip setting that is not a known kind is refused", edits: [{ file: "public/js/levels.js", find: 'slipFrom: "human",', replace: 'slipFrom: "random",' }],
    run: unit("levels.test.mjs"), fails: ["levels: weakening is done in plain code, not only through Skill Level"] },
  { id: "F19", what: "The test harness does not pass the board to the move choice", edits: [{ file: "test/engine/harness.mjs", find: "bestMove, level, random, chess: game.chess }).move;", replace: "bestMove, level, random }).move;" }],
    env: { LEGALITY_LEVELS: "beginner" }, run: [NODE, "--test", "--test-timeout=3600000", "test/engine/legality.test.mjs"],
    fails: ["C7 legality: beginner plays only legal moves over 20 complete games against a random mover"] },

  // ---- plain-code patterns (patterns.test.mjs) ----
  { id: "F20", what: "Static exchange ignores recaptures", edits: [{ file: "public/js/patterns.js", find: "  return Math.max(0, VALUE[capture.captured] - reply);", replace: "  void reply;\n  return VALUE[capture.captured];" }],
    run: unit("patterns.test.mjs"), fails: ["C1 C2 patterns: static exchange counts legal captures only, cheapest attacker first", "C1 C2 patterns (a): a piece the opponent can win for 3 or more is found; a guarded or safe piece is not"] },
  { id: "F21", what: "Loose pieces count any gain", edits: [{ file: "public/js/patterns.js", find: "      if (gain >= minGain) {\n        const attacker", replace: "      if (gain >= 1) {\n        const attacker" }],
    run: unit("patterns.test.mjs"), fails: ["C1 C2 patterns (a): a piece the opponent can win for 3 or more is found; a guarded or safe piece is not"] },
  { id: "F22", what: "Free captures count any gain", edits: [{ file: "public/js/patterns.js", find: "    if (gain >= minGain) found.push({ move: uciOf(m)", replace: "    if (gain >= 1) found.push({ move: uciOf(m)" }],
    run: unit("patterns.test.mjs"), fails: ["C1 C2 patterns (b): a capture that wins 3 or more is free; a guarded piece or a losing capture is not"] },
  { id: "F23", what: "Any check counts as mate in one", edits: [{ file: "public/js/patterns.js", find: "    const mate = chess.isCheckmate();\n    chess.undo();\n    if (mate) return uciOf(m);", replace: "    const mate = chess.inCheck();\n    chess.undo();\n    if (mate) return uciOf(m);" }],
    run: unit("patterns.test.mjs"), fails: ["C1 patterns (c): mate in one and a forced mate in two are proved by trying every move"] },
  { id: "F24", what: "Lines are followed to the end, with no 6 half-move limit", edits: [{ file: "public/js/patterns.js", find: "    if (played >= plies) {\n      const last", replace: "    if (false) {\n      const last" }],
    run: unit("patterns.test.mjs"), fails: ["C1 patterns: material outcome follows the line and carries on through captures"] },
  { id: "F25", what: "No capture search at the end of a cut-short line", edits: [{ file: "public/js/patterns.js", find: "const rest = chess.isGameOver() ? 0 : captureSearch(chess);", replace: "const rest = 0;" }],
    run: unit("patterns.test.mjs"), fails: ["C1 patterns: a line cut short still counts a capture left hanging at its end"] },

  // ---- opening rules (opening-rules.test.mjs) ----
  { id: "F26", what: "queenEarly never fires", edits: [{ file: "public/js/patterns.js", find: '    if (move.piece !== "q" || ctx.moveNumber > 6) return false;', replace: "    return false;" }],
    run: unit("opening-rules.test.mjs"), fails: ["C3 opening rule queenEarly fails: the queen comes out on move 2 with every knight and bishop at home"] },
  { id: "F27", what: "queenEarly has no exceptions", edits: [{ file: "public/js/patterns.js", find: "    if (chess.inCheck()) return false;\n    if (move.captured && VALUE[move.captured] >= 3) return false;\n    if (move.captured && ctx.lastOpponentMove?.captured && ctx.lastOpponentMove.to === move.to) return false;\n", replace: "" }],
    run: unit("opening-rules.test.mjs"), fails: ["C3 opening rule queenEarly passes: after two minor pieces, when recapturing, when answering check, or after move 6"] },
  { id: "F28", what: "samePiece never fires", edits: [{ file: "public/js/patterns.js", find: '    if (!["n", "b"].includes(move.piece) || ctx.moveNumber > 10) return false;', replace: "    return false;" }],
    run: unit("opening-rules.test.mjs"), fails: ["C3 opening rule samePiece fails: a knight moves twice while others are at home"] },
  { id: "F29", what: "samePiece forgets that an attacked piece may move", edits: [{ file: "public/js/patterns.js", find: "    if (pieceUnderAttack(chess.fen(), move.from, colour)) return false;\n", replace: "" }],
    run: unit("opening-rules.test.mjs"), fails: ["C3 opening rule samePiece passes: a capture, a retreat from a pawn attack, or once most pieces are out"] },
  { id: "F30", what: "kingCentre never fires", edits: [{ file: "public/js/patterns.js", find: '      if (king && king.type === "k" && king.color === colour) out.push({ rule: "kingCentre", ...lastCastleChance });', replace: "      void king;" }],
    run: unit("opening-rules.test.mjs"), fails: ["C3 opening rule kingCentre fails: ten moves without castling although castling was possible"] },
  { id: "F31", what: "kingCentre fires even when castling was never legal", edits: [{ file: "public/js/patterns.js", find: "else if (n >= 6 && !castled && legal.some(isCastle))", replace: "else if (n >= 6 && !castled)" }],
    run: unit("opening-rules.test.mjs"), fails: ["C3 opening rule kingCentre passes: castled, castling never possible, or fewer than ten moves"] },
  { id: "F32", what: "The c-pawn counts as a centre pawn", edits: [{ file: "public/js/patterns.js", find: 'const isCentrePawnMove = (m) => m.piece === "p" && (m.from[0] === "d" || m.from[0] === "e");', replace: 'const isCentrePawnMove = (m) => m.piece === "p" && "cde".includes(m.from[0]);' }],
    run: unit("opening-rules.test.mjs"), fails: ["C3 opening rule centrePawn fails: no d-pawn or e-pawn move in the first three moves"] },
  { id: "F33", what: "A centre pawn move is never noticed", edits: [{ file: "public/js/patterns.js", find: "    if (isCentrePawnMove(move)) centrePawnMoved = true;\n", replace: "" }],
    run: unit("opening-rules.test.mjs"), fails: ["C3 opening rule centrePawn passes: a centre pawn moved within three moves, or fewer than three moves"] },
  { id: "F34", what: "Opening rules also run from other start positions", edits: [{ file: "public/js/patterns.js", find: "  if (startFen !== START_FEN) return [];\n  const out = [];", replace: "  const out = [];" }],
    run: unit("opening-rules.test.mjs"), fails: ["C3 opening rules apply only to games from the standard start"] },

  // ---- analysis with a pretend engine (review.test.mjs) ----
  { id: "F35", what: "(a) is reported without the engine's confirmation", edits: [{ file: "public/js/review.js", find: "        if (!line) continue;\n        const net = -lineOutcome(fenBefore, line, c);\n        if (net < ANALYSIS.minPoints) continue;", replace: "        const net = line ? -lineOutcome(fenBefore, line, c) : l.gain;" }, { file: "public/js/review.js", find: "        const takeMove = taker.move(moveOf(line[1]));", replace: "        const takeMove = line ? taker.move(moveOf(line[1])) : { piece: l.attacker, from: l.attackerSquare };" }, { file: "public/js/review.js", find: "        const forPieces = wonBack(fenBefore, line, c, l.piece, l.square, net);", replace: "        const forPieces = line ? wonBack(fenBefore, line, c, l.piece, l.square, net) : [];" }, { file: "public/js/review.js", find: "          if (cand.move === played || lineScore(cand) - v.mine.score < ANALYSIS.confirmCp) continue;", replace: "          if (cand.move === played) continue;" }, { file: "public/js/review.js", find: "          if (own.score - v.mine.score < ANALYSIS.confirmCp) continue;\n          if (!savesPiece(fenBefore, { move: cand.move, pv: own.pv }, startSquare, c)) continue;\n", replace: "" }],
    run: unit("review.test.mjs"), fails: ["C4 review (a): the same loose piece is dropped when the engine does not confirm the loss"] },
  { id: "F36", what: "(b) is reported without the engine's confirmation", edits: [{ file: "public/js/review.js", find: "      if (cap.gain >= ANALYSIS.minPoints && nearBest && cp >= ANALYSIS.captureCp && capOutcome >= ANALYSIS.minPoints) {", replace: "      if (true) {" }],
    run: unit("review.test.mjs"), fails: ["C1 C4 review (b): a free capture the engine confirms is reported; dropped when the engine disagrees"] },
  { id: "F37", what: "(c) is reported whenever plain code finds a mate, whatever the engine says", edits: [
      { file: "public/js/review.js", find: "    if (!suspect && !(best.mate > 0 && best.mate <= 2)) return null;", replace: "    if (!suspect && !(best.mate > 0 && best.mate <= 2) && !mateInOne(new Chess(fenBefore))) return null;" },
      { file: "public/js/review.js", find: "  const mateAvailable = best.mate > 0 && best.mate <= 2;\n  if (mateAvailable) {", replace: "  const mateAvailable = Boolean(mateInOne(new Chess(fenBefore)));\n  if (mateAvailable) {\n    best.mate = 1;" }],
    run: unit("review.test.mjs"), fails: ["C1 C4 review (c): a missed mate the engine confirms is reported; dropped when the engine sees no mate"] },
  { id: "F38", what: "(c) trusts the engine's mate without plain-code proof", edits: [
      { file: "public/js/review.js", find: "      mateMove = isMateMove(fenBefore, best.move) ? best.move : mateInOne(new Chess(fenBefore));", replace: "      mateMove = best.move;" },
      { file: "public/js/review.js", find: "    } else if (forcesMateInTwo(fenBefore, best.move)) {", replace: "    } else if (true) {" }],
    run: unit("review.test.mjs"), fails: ["C4 review (c): an engine mate that plain code cannot prove is dropped"] },
  { id: "F39", what: "(d) is reported without the 30 cp confirmation", edits: [{ file: "public/js/review.js", find: "    if (alt && alt.score - mine.score >= ANALYSIS.openingCp) {", replace: "    if (alt) {" }],
    run: unit("review.test.mjs"), fails: ["C4 review (d): an opening break is reported only when the engine rates a rule-keeping move 30 cp better"] },
  { id: "F40", what: "Progress is not reported after each move", edits: [{ file: "public/js/review.js", find: "    done++;\n    onProgress(done, playerPlies.length);", replace: "    done++;" }],
    run: unit("review.test.mjs"), fails: ["C8 review: analysis reports progress for every player move and stops when cancelled"] },
  { id: "F41", what: "Four moments are shown", edits: [{ file: "public/js/review.js", find: "    .slice(0, 3);", replace: "    .slice(0, 4);" }],
    run: unit("review.test.mjs"), fails: ["C5 review: at most three moments, by teaching priority, then material at stake, then the earliest move"] },
  { id: "F42", what: "Smaller material at stake comes first", edits: [{ file: "public/js/review.js", find: "typeRank(x.type) - typeRank(y.type) || y.points - x.points || x.ply - y.ply", replace: "typeRank(x.type) - typeRank(y.type) || x.points - y.points || x.ply - y.ply" }],
    run: unit("review.test.mjs"), fails: ["C5 review: at most three moments, by teaching priority, then material at stake, then the earliest move"] },
  { id: "F43", what: "Lesson ties go to the lower priority", edits: [{ file: "public/js/review.js", find: "    if (count > bestCount) {", replace: "    if (count >= bestCount && count > 0) {" }],
    run: unit("review.test.mjs"), fails: ["C5 review: exactly one lesson, the type found most often, with priority breaking ties"] },
  { id: "F44", what: "The better move is left out of an (a) moment", edits: [{ file: "public/js/review.js", find: "    out.push(fill(template, v), fill(MOMENT.better, values));", replace: "    out.push(fill(template, v));" }],
    run: unit("review.test.mjs"), fails: ["C6 review: a moment's sentences name the real pieces, squares, moves and material, from the templates"] },
  { id: "F45", what: "A lost game gets the same message as a won one", edits: [{ file: "public/js/review.js", find: "  const base = review.lost ? NO_MISTAKES_LOST : NO_MISTAKES;", replace: "  const base = NO_MISTAKES;" }],
    run: unit("review.test.mjs"), fails: ["C10 review: no mistakes gives the encouraging message and one positive point; a loss gets the softer message"] },
  { id: "F46", what: "Try again accepts any move for (a) and (b)", edits: [{ file: "public/js/review.js", find: "  return outcome >= betterOutcome - ANALYSIS.tryPointsSlack && e.score >= moment.betterScore - ANALYSIS.tryCp;", replace: "  void outcome;\n  return true;" }],
    run: unit("review.test.mjs"), fails: ["C7 review: Try again accepts the better move and an engine-approved alternative, and refuses a losing move"] },
  { id: "F47", what: "Try again on a mate accepts only the exact better move", edits: [{ file: "public/js/review.js", find: '  if (moment.type === "mate") {', replace: '  if (moment.type === "mate") return false;\n  if (moment.type === "mate") {' }],
    run: unit("review.test.mjs"), fails: ["C7 review: Try again on a missed mate accepts any mate"] },
  { id: "F61", what: "Try again trusts the saved count for the better move", edits: [{ file: "public/js/review.js", find: "  const betterOutcome = Math.min(moment.betterOutcome, lineOutcome(moment.fenBefore, betterNow.pv, c));", replace: "  const betterOutcome = moment.betterOutcome;\n  void betterNow;" }],
    run: unit("review.test.mjs"), fails: ["C7 review: Try again compares material with a fresh look at the better move, and refuses a move that loses a piece"] },
  { id: "F62", what: "Try again forgives a lost piece", edits: [{ file: "public/js/review.js", find: "  tryPointsSlack: 2,", replace: "  tryPointsSlack: 3," }],
    run: unit("review.test.mjs"), fails: ["C7 review: Try again compares material with a fresh look at the better move, and refuses a move that loses a piece"] },
  { id: "F48", what: "Saved moments with extra fields are accepted", edits: [{ file: "public/js/review.js", find: "  if (Object.keys(m).length !== keys.length || !keys.every((k) => Object.hasOwn(m, k))) return false;", replace: "  if (!keys.every((k) => Object.hasOwn(m, k))) return false;" }],
    run: unit("review.test.mjs"), fails: ["C9 review: a built review passes the saved-data check; changed or foreign data does not"] },

  // ---- saving (review-storage.test.mjs) ----
  { id: "F49", what: "The lesson is never written", edits: [{ file: "public/js/storage.js", find: "  storage.setItem(REVIEW_KEY, JSON.stringify(review));", replace: "  void review;" }],
    run: unit("review-storage.test.mjs"), fails: ["C9 storage: the lesson is saved and loads back for the same finished game"] },
  { id: "F50", what: "Corrupt saved lessons are kept", edits: [{ file: "public/js/storage.js", find: "  if (!review) storage.removeItem(REVIEW_KEY);", replace: "" }],
    run: unit("review-storage.test.mjs"), fails: ["C9 storage: corrupt, unknown or another game's lesson is thrown away"] },

  // ---- templates (review-text.test.mjs) ----
  { id: "F51", what: "An em dash in a template", edits: [{ file: "public/js/review-text.js", find: 'name: "Keep your pieces safe",', replace: 'name: "Keep your pieces safe \u2014 always",' }],
    run: unit("review-text.test.mjs"), fails: ["C11 templates: house style: no em dashes, UK spelling, short plain sentences, no banned names"] },
  { id: "F52", what: "fill leaves gaps empty", edits: [{ file: "public/js/review-text.js", find: "    if (!Object.hasOwn(values, key)) throw new Error(`no value for ${key}`);", replace: '    if (!Object.hasOwn(values, key)) return "";' }],
    run: unit("review-text.test.mjs"), fails: ["C11 templates: fill puts in the real values and refuses to leave a gap"] },
  { id: "F53", what: "The lesson screen writes its own words", edits: [{ file: "public/js/review-screen.js", find: "  ui.seeLesson.textContent = TEXT.seeLesson;", replace: '  ui.seeLesson.textContent = "See your lesson";' }],
    run: unit("review-text.test.mjs"), fails: ["C11 templates: the lesson screen code and page hold no words of their own"] },

  // ---- pattern finder with the real engine (test/engine/patterns.test.mjs) ----
  { id: "F54", what: "(a) is never found", edits: [{ file: "public/js/patterns.js", find: "  if (chess.turn() === colour) return []; // asked after colour has moved: the opponent is to move", replace: "  return [];" }],
    run: engineTest("patterns.test.mjs"), fails: ["C1 patterns (a) left a piece unprotected: finds all 22 fixture positions (at least 10)"] },
  { id: "F55", what: "(a) is reported without the engine's confirmation", edits: [{ file: "public/js/review.js", find: "        if (!line) continue;\n        const net = -lineOutcome(fenBefore, line, c);\n        if (net < ANALYSIS.minPoints) continue;", replace: "        const net = line ? -lineOutcome(fenBefore, line, c) : l.gain;" }, { file: "public/js/review.js", find: "        const takeMove = taker.move(moveOf(line[1]));", replace: "        const takeMove = line ? taker.move(moveOf(line[1])) : { piece: l.attacker, from: l.attackerSquare };" }, { file: "public/js/review.js", find: "        const forPieces = wonBack(fenBefore, line, c, l.piece, l.square, net);", replace: "        const forPieces = line ? wonBack(fenBefore, line, c, l.piece, l.square, net) : [];" }, { file: "public/js/review.js", find: "          if (cand.move === played || lineScore(cand) - v.mine.score < ANALYSIS.confirmCp) continue;", replace: "          if (cand.move === played) continue;" }, { file: "public/js/review.js", find: "          if (own.score - v.mine.score < ANALYSIS.confirmCp) continue;\n          if (!savesPiece(fenBefore, { move: cand.move, pv: own.pv }, startSquare, c)) continue;\n", replace: "" }],
    run: engineTest("patterns.test.mjs"), fails: ["C2 patterns (a) left a piece unprotected: reports none of the 12 look-alike positions (at least 5)"] },
  { id: "F56", what: "(b) is never found", edits: [{ file: "public/js/patterns.js", find: "    if (gain >= minGain) found.push({ move: uciOf(m)", replace: "    if (false) found.push({ move: uciOf(m)" }],
    run: engineTest("patterns.test.mjs"), fails: ["C1 patterns (b) missed a free capture: finds all 14 fixture positions (at least 10)"] },
  { id: "F57", what: "(b) counts captures of guarded pieces and skips the engine's confirmation", edits: [
      { file: "public/js/patterns.js", find: "    if (gain >= minGain) found.push({ move: uciOf(m)", replace: "    if (true) found.push({ move: uciOf(m)" },
      { file: "public/js/review.js", find: "      if (cap.gain >= ANALYSIS.minPoints && nearBest && cp >= ANALYSIS.captureCp && capOutcome >= ANALYSIS.minPoints) {", replace: "      if (true) {" }],
    run: engineTest("patterns.test.mjs"), fails: ["C2 patterns (b) missed a free capture: reports none of the 8 look-alike positions (at least 5)"] },
  { id: "F58", what: "(c) is never found", edits: [{ file: "public/js/review.js", find: "  const mateAvailable = best.mate > 0 && best.mate <= 2;", replace: "  const mateAvailable = false;" }],
    run: engineTest("patterns.test.mjs"), fails: ["C1 patterns (c) missed a mate: finds all 14 fixture positions (at least 10)"] },
  { id: "F59", what: "(c) is reported even when the player found a mate", edits: [{ file: "public/js/review.js", find: "    const kept = mine.mateIn !== null && mine.mateIn <= best.mate;", replace: "    const kept = false;" }],
    run: engineTest("patterns.test.mjs"), fails: ["C2 patterns (c) missed a mate: reports none of the 5 look-alike positions (at least 5)"] },
  { id: "F60", what: "A fixture loses its source", edits: [{ file: "test/fixtures/patterns.json", find: '"url": "https://lichess.org/game/2VmMkxXp/black#54"', replace: '"url": ""' }],
    run: engineTest("patterns.test.mjs"), fails: ["C1 patterns: every positive fixture records its source"] },

  // ---- browser: the lesson (review.spec.mjs) ----
  { id: "G01", what: "Confirming searches take 900 ms, too slow for 20 seconds", edits: [{ file: "public/js/review.js", find: "  confirmMs: 250,", replace: "  confirmMs: 900," }],
    run: browser("review.spec.mjs", "40-move game"), fails: ["C8 the lesson for a 40-move game is ready within 20 seconds, with progress, and the page never freezes"] },
  { id: "G02", what: "The page is blocked for 300 ms after each move of the analysis", edits: [{ file: "public/js/review.js", find: "    done++;\n    onProgress(done, playerPlies.length);", replace: "    done++;\n    { const until = performance.now() + 300; while (performance.now() < until) {} }\n    onProgress(done, playerPlies.length);" }],
    run: browser("review.spec.mjs", "40-move game"), fails: ["C8 the lesson for a 40-move game is ready within 20 seconds, with progress, and the page never freezes"] },
  { id: "G03", what: "The moves are not drawn on the board", edits: [{ file: "public/js/review-screen.js", find: "      board.addArrow(ARROW_TYPE.danger, m.played.slice(0, 2), m.played.slice(2, 4));\n      board.addArrow(ARROW_TYPE.success, m.better.slice(0, 2), m.better.slice(2, 4));", replace: "" }],
    run: browser("review.spec.mjs", "one named lesson"), fails: ["C5 C6 the lesson shows one named lesson and at most three moments in priority order, each with the position, both moves and a filled sentence"] },
  { id: "G04", what: "No second try: the answer comes after one wrong move", edits: [{ file: "public/js/review-screen.js", find: "    if (tries < 2) {", replace: "    if (tries < 1) {" }],
    run: browser("review.spec.mjs", "Try again"), fails: ['C7 Try again: a wrong move gets one more try, then the answer; the better move gets "That\'s it!"'] },
  { id: "G05", what: "The saved lesson is ignored after a reload", edits: [{ file: "public/js/review-screen.js", find: "    const saved = loadReview(storage, game);", replace: "    const saved = null;" }],
    run: browser("review.spec.mjs", "kept after a reload"), fails: ["C9 the lesson is kept after a reload without looking at the game again; corrupt saved lesson data is thrown away"] },
  { id: "G06", what: "No good point is given", edits: [{ file: "public/js/review-screen.js", find: "[words.text, words.positive].filter(Boolean).join(\" \")", replace: "[words.text].join(\" \")" }],
    run: browser("review.spec.mjs", "no mistakes found shows"), fails: ["C10 a game with no mistakes found shows the encouraging message and one good point"] },
  { id: "G07", what: "A lost game is treated as won", edits: [{ file: "public/js/review.js", find: "    lost: Boolean(result && result.winner && result.winner !== game.colour),", replace: "    lost: false," }],
    run: browser("review.spec.mjs", "softer message"), fails: ["C10 a lost game with no mistakes found gets the softer message"] },
  { id: "G08", what: "No lesson after a resignation", edits: [{ file: "public/js/review-screen.js", find: "    if (!game || !game.isOver()) {", replace: "    if (!game || !game.isOver() || game.resigned) {" }],
    run: browser("review.spec.mjs", "after a resignation"), fails: ["C8 the lesson starts after a resignation in a game played on the board"] },
  { id: "G09", what: "A failed engine leaves the lesson waiting for ever", edits: [{ file: "public/js/review-screen.js", find: "    if (engineFailed()) {\n      state = \"failed\";\n      draw();\n      return;\n    }\n    let findings;", replace: "    if (engineFailed()) {\n      draw();\n      return;\n    }\n    let findings;" }],
    run: browser("review.spec.mjs", "cannot load"), fails: ["C8 if the engine cannot load, the lesson says the computer could not look at the game"] },

  // ---- browser: loading (loading.spec.mjs) ----
  { id: "G10", what: "The still-loading note waits 60 seconds", edits: [{ file: "public/js/app.js", find: "const STILL_LOADING_MS = 6_000;", replace: "const STILL_LOADING_MS = 60_000;" }],
    run: browser("loading.spec.mjs", "slow engine download"), fails: ['C14 a slow engine download shows "Still loading the computer..." and then the game plays, with no false failure'] },
  { id: "G11", what: "Timers keep counting while the page is hidden", edits: [{ file: "public/js/timers.js", find: "    if (hidden()) pause();\n    else run();", replace: "    run();" }, { file: "public/js/timers.js", find: "  if (!hidden()) run();\n  return {", replace: "  run();\n  return {" }],
    run: browser("loading.spec.mjs", "hidden"), fails: ["C14 while the page is hidden, a stalled engine download does not count towards the load timeout", 'C14 while the page is hidden, a search that stops answering does not show "could not start"'] },
  { id: "G12", what: "A stuck search is allowed 50 seconds", edits: [{ file: "public/js/app.js", find: "const SEARCH_GRACE_MS = 5_000;", replace: "const SEARCH_GRACE_MS = 50_000;" }],
    run: browser("loading.spec.mjs", "visible still ends"), fails: ["C14 a search that stops answering while the page is visible still ends with the failure message"] },

  // ---- browser: layout (layout-lesson.spec.mjs) ----
  { id: "G13", what: "The storage note takes 900 px of height", edits: [{ file: "public/css/app.css", find: ".note { font-size: 13px; color: #8a3b12; }", replace: ".note { font-size: 13px; color: #8a3b12; padding-bottom: 900px; }" }],
    run: browser("layout-lesson.spec.mjs", "game screen fits"), fails: SIZES.map((s) => `C15 the game screen fits without scrolling with the storage note showing at ${s}`) },
  { id: "G14", what: "The lesson buttons are 420 px tall (a scrolling text box cannot make room for them)", edits: [{ file: "public/css/app.css", find: ".lesson button { padding: 6px 6px;", replace: ".lesson button { padding: 200px 6px;" }],
    run: browser("layout-lesson.spec.mjs", "lesson screen fits"), fails: SIZES.flatMap((s) => [`C15 the lesson screen fits without scrolling at ${s}`, `C15 the lesson screen fits without scrolling with the storage note showing at ${s}`]) },

  // ---- browser: lesson security (security-lesson.spec.mjs) ----
  { id: "G15", what: "Opening the lesson loads a picture from another site", edits: [{ file: "public/js/review-screen.js", find: '  function openLesson() {\n    if (state !== "ready") return;', replace: '  function openLesson() {\n    if (state !== "ready") return;\n    new Image().src = "https://example.invalid/pixel.png";' }],
    run: browser("security-lesson.spec.mjs", "asks no other site"), fails: ["security: the lesson asks no other site for anything and breaks no Content Security Policy rule"] },
  { id: "G16", what: "Saved moments are not checked and their sentences are written as HTML", edits: [
      { file: "public/js/review.js", find: "  if (!Array.isArray(data.moments) || data.moments.length > 3 || !data.moments.every(validMoment)) return null;", replace: "  if (!Array.isArray(data.moments)) return null;" },
      { file: "public/js/review-screen.js", find: '      ui.lessonText.textContent = momentSentences(m).join(" ");', replace: '      ui.lessonText.innerHTML = momentSentences(m).join(" ");' }],
    run: browser("security-lesson.spec.mjs", "tampered"), fails: ["security: tampered saved lesson data is thrown away, never shown as page content"] },

  // ---- fix round 2 ----
  { id: "H01", what: "(a) names the statically loose piece even when the engine does not show it lost", edits: [{ file: "public/js/review.js", find: "        if (!line) continue;\n        const net = -lineOutcome(fenBefore, line, c);\n        if (net < ANALYSIS.minPoints) continue;", replace: "        const net = line ? -lineOutcome(fenBefore, line, c) : l.gain;" }, { file: "public/js/review.js", find: "        const takeMove = taker.move(moveOf(line[1]));", replace: "        const takeMove = line ? taker.move(moveOf(line[1])) : { piece: l.attacker, from: l.attackerSquare };" }, { file: "public/js/review.js", find: "        const forPieces = wonBack(fenBefore, line, c, l.piece, l.square, net);", replace: "        const forPieces = line ? wonBack(fenBefore, line, c, l.piece, l.square, net) : [];" }],
    run: engineTest("patterns.test.mjs"), fails: ["C2 patterns (a) left a piece unprotected: reports none of the 12 look-alike positions (at least 5)"] },
  { id: "H12", what: "A lost-piece lesson is given even when the played move lets the opponent force mate", edits: [{ file: "public/js/review.js", find: "    if (loose.length && v.best.move !== played && !mateAgainst && !farAhead) {", replace: "    if (loose.length && v.best.move !== played && !farAhead) {" }],
    run: unit("review.test.mjs"), fails: ["C1 C4 review (a): no lost-piece lesson when the played move lets the opponent force mate"] },
  { id: "H10", what: "The engine is not asked about the opponent taking the loose piece", edits: [{ file: "public/js/review.js", find: "    if (take) {\n      afterPlayed.move(take);", replace: "    if (false) {\n      afterPlayed.move(take);" }],
    run: unit("review.test.mjs"), fails: ["C1 C4 review (a): when the engine's line does not take the loose piece, the engine is asked about taking it; a capture that costs the opponent too much means no finding"] },
  { id: "H11", what: "Taking the loose piece counts as winning it however much it costs the opponent", edits: [{ file: "public/js/review.js", find: "        if (line && lineScore(line) <= v.mine.score + ANALYSIS.takeCp) return", replace: "        if (line) return" }],
    run: unit("review.test.mjs"), fails: ["C1 C4 review (a): when the engine's line does not take the loose piece, the engine is asked about taking it; a capture that costs the opponent too much means no finding"] },
  { id: "H02", what: "(a) does not check that the better move keeps the piece", edits: [{ file: "public/js/review.js", find: "  const taken = pieceTakenInLine(fen, line.pv?.length ? line.pv : [line.move], square);\n  if (taken && taken.net >= ANALYSIS.minPoints) return false;", replace: "  return true;" }],
    run: unit("review.test.mjs"), fails: ["C4 review (a): the better move must keep the piece; one that leaves it where it can be won is not offered"] },
  { id: "H03", what: "What the played move captured is not counted", edits: [{ file: "public/js/patterns.js", find: " - (firstCapture ? VALUE[firstCapture] : 0) - takenByPiece;", replace: " - takenByPiece;" }],
    run: unit("patterns.test.mjs"), fails: ["C1 C2 patterns (a): what the played move captured counts against a piece lost straight after"] },
  { id: "H04", what: "A recapture straight after is not counted", edits: [{ file: "public/js/patterns.js", find: "const net = VALUE[target.type] - (back ? VALUE[back] : 0)", replace: "const net = VALUE[target.type]" }],
    run: unit("patterns.test.mjs"), fails: ["C1 C2 patterns (a): following a piece through a line counts only a real loss of that piece"] },
  { id: "H05", what: "(b) no longer needs the engine to rate the capture among its best moves", edits: [{ file: "public/js/review.js", find: "      if (cap.gain >= ANALYSIS.minPoints && nearBest && cp >= ANALYSIS.captureCp && capOutcome >= ANALYSIS.minPoints) {", replace: "      if (cap.gain >= ANALYSIS.minPoints && cp >= ANALYSIS.captureCp && capOutcome >= ANALYSIS.minPoints) {" }],
    run: unit("review.test.mjs"), fails: ["C1 C4 review (b): a capture the engine does not rate among its best moves is not reported, even if the played move did worse"] },
  { id: "H06", what: "The lesson's searches no longer race the engine failing or a time limit", edits: [{ file: "public/js/app.js", find: "  engine: lessonEngine,", replace: "  engine," }],
    run: browser("review-engine.spec.mjs"), fails: ["C8 if the engine stops answering while it looks at the game, the lesson says it could not look at the game", "C7 if the engine stops answering during a try, the lesson says so and offers no more tries"] },
  { id: "H07", what: "A try whose search fails is treated as a wrong move", edits: [{ file: "public/js/review-screen.js", find: "      if (my !== token || !open) return;\n      tryState = \"failed\";\n      ui.tryFeedback.textContent = TEXT.failed;\n      draw();\n      return;", replace: "      right = false;" }],
    run: browser("review-engine.spec.mjs", "during a try"), fails: ["C7 if the engine stops answering during a try, the lesson says so and offers no more tries"] },
  { id: "H08", what: "The opening name may wrap onto two lines again", edits: [{ file: "public/css/app.css", find: ".opening { min-height: 1.3em; color: #4a4a4a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }", replace: ".opening { min-height: 1.3em; color: #4a4a4a; }" }],
    run: browser("layout-fonts.spec.mjs", "320x568"), fails: ["C15 with a very wide font, the lesson screen fits with the storage note showing at 320x568"] },
  { id: "H09", what: "The hand-built positive fixture loses its reason", edits: [{ file: "test/fixtures/patterns.json", find: '"why": "Found by the fix round 2 review: the player swaps queens, but the bishop on h4 could have taken the rook on d8 for free."', replace: '"why": ""' }],
    run: engineTest("patterns.test.mjs"), fails: ["C1 patterns: every positive fixture records its source"] },

  // ---- fix round 3 ----
  { id: "I01", what: "The loss is the piece's value, not the whole line's result", edits: [{ file: "public/js/review.js", find: "        const net = -lineOutcome(fenBefore, line, c);", replace: "        const net = VALUE[l.piece];" }],
    run: unit("review.test.mjs"), fails: ["C1 C6 review (a): the loss is counted over the whole line, and the sentence names what is won back"] },
  { id: "I02", what: "Once the player is behind, any take counts again", edits: [{ file: "public/js/review.js", find: "        if (line && lineScore(line) <= v.mine.score + ANALYSIS.takeCp) return", replace: "        if (line && lineScore(line) <= Math.max(v.mine.score + ANALYSIS.takeCp, -ANALYSIS.takeCp)) return" }],
    run: unit("review.test.mjs"), fails: ["C4 review (a): when the player is far behind, a take that costs the opponent a lot still does not count"] },
  { id: "I03", what: "The better move's own search is not checked", edits: [{ file: "public/js/review.js", find: "          if (own.score - v.mine.score < ANALYSIS.confirmCp) continue;\n", replace: "" }],
    run: unit("review.test.mjs"), fails: ["C4 review (a): the better move gets its own search, and is dropped if that search shows it is not better"] },
  { id: "I04", what: "A take anywhere in the engine's line counts", edits: [{ file: "public/js/review.js", find: "    if (reply && reply.slice(2, 4) === l.square) {", replace: "    if (v.mine.pv.slice(1).some((x) => x.slice(2, 4) === l.square)) return v.mine.pv;\n    if (reply && reply.slice(2, 4) === l.square) {" }],
    run: unit("review.test.mjs"), fails: ["C4 review (a): a piece taken several moves deep in the engine's line does not count"] },
  { id: "I05", what: "What is won back is never named", edits: [{ file: "public/js/review.js", find: "  return got.sort((x, y) => VALUE[y] - VALUE[x]);", replace: "  return [];" }],
    run: [NODE, "--test", "--test-timeout=600000", "test/unit/review.test.mjs", "test/engine/patterns.test.mjs"], fails: ["C1 C6 review (a): the loss is counted over the whole line, and the sentence names what is won back", "C6 patterns (a): a queen lost after taking a pawn, with a rook won back later, is never called a queen for a pawn"] },
  { id: "I06", what: "A capture no longer has to stay 3 points up over its own line", edits: [{ file: "public/js/review.js", find: "      if (cap.gain >= ANALYSIS.minPoints && nearBest && cp >= ANALYSIS.captureCp && capOutcome >= ANALYSIS.minPoints) {", replace: "      if (cap.gain >= ANALYSIS.minPoints && nearBest && cp >= ANALYSIS.captureCp) {" }],
    run: engineTest("patterns.test.mjs"), fails: ["C2 patterns (b) missed a free capture: reports none of the 8 look-alike positions (at least 5)"] },
  { id: "I07", what: "Confirming searches take four times as long", edits: [{ file: "public/js/review.js", find: "  confirmMs: 250,", replace: "  confirmMs: 1000," }],
    run: browser("review-messy.spec.mjs"), fails: ["C8 the lesson for a messy 40-move beginner-style game is ready within 20 seconds"] },
  // ---- fix round 3, node-limited analysis (agreed by the owner on 2026-12-05) ----
  { id: "N01", what: "The engine ignores the node count and searches by time", edits: [{ file: "public/js/engine.js", find: "this.send(level.nodes ? `go nodes ${level.nodes}` : `go movetime ${level.movetimeMs}`);", replace: "this.send(`go movetime ${level.movetimeMs}`);" }],
    run: unit("review-nodes.test.mjs"), fails: ["C8 engine: a level with a node count searches with go nodes; the computer's levels never do"] },
  { id: "N02", what: "Analysis searches are not node-limited", edits: [{ file: "public/js/review.js", find: " nodes: Math.round(movetimeMs * ANALYSIS.nodesPerMs),", replace: "" }],
    run: unit("review-nodes.test.mjs"), fails: ["C8 review: every analysis and try search is node-limited and starts from a clean engine memory"] },
  { id: "N03", what: "The engine memory is not cleared before the first look at a position", edits: [{ file: "public/js/review.js", find: "    await engine.newGame?.(); // a clean engine memory before every analysis search\n    const result = await engine.search(fenBefore,", replace: "    const result = await engine.search(fenBefore," }],
    run: unit("review-nodes.test.mjs"), fails: ["C8 review: every analysis and try search is node-limited and starts from a clean engine memory"] },
  { id: "N04", what: "Beginner searches by node count", edits: [{ file: "public/js/levels.js", find: "    minReplyMs: 400,\n  },\n  improver: {", replace: "    minReplyMs: 400,\n    nodes: 1000,\n  },\n  improver: {" }],
    run: unit("review-nodes.test.mjs"), fails: ["C8 engine: a level with a node count searches with go nodes; the computer's levels never do"] },

  // ---- fix round 4 ----
  { id: "J01", what: "Every capture in the line is named as won back, whether or not it adds up", edits: [{ file: "public/js/review.js", find: "  if (all.length && VALUE[piece] - sum(all) === net) return all;", replace: "  if (all.length) return all;" }],
    run: [NODE, "--test", "--test-timeout=600000", "test/unit/review.test.mjs", "test/engine/patterns.test.mjs"], fails: ["C6 review (a): pieces won back are named only when they add up to the net loss", "C6 patterns (a): pieces won back are named only when they add up to the loss"] },
  { id: "J02", what: "Each piece won back is listed on its own (a pawn and a pawn)", edits: [{ file: "public/js/review.js", find: "    return n === 1 ? fill(MOMENT.forOne, { piece: name(p) }) : fill(MOMENT.forSeveral, { count: COUNT_WORD[n] ?? n, pieces: PIECE_PLURAL[p] });", replace: "    return Array(n).fill(fill(MOMENT.forOne, { piece: name(p) })).join(MOMENT.forJoin);" }],
    run: unit("review.test.mjs"), fails: ["C6 review (a): plain words for what comes back: two pawns, not a pawn and a pawn; no 'unprotected' unless it was"] },
  { id: "J03", what: "With nothing named, the trade sentence is used anyway", edits: [{ file: "public/js/review.js", find: "m.forPieces.length ? MOMENT.unprotectedTrade : MOMENT.unprotectedPlain", replace: "MOMENT.unprotectedTrade" }],
    run: unit("review.test.mjs"), fails: ["C6 review (a): plain words for what comes back: two pawns, not a pawn and a pawn; no 'unprotected' unless it was"] },
  { id: "J04", what: "A guarded piece is called unprotected and free", edits: [{ file: "public/js/review.js", find: "            free: !guarded && forPieces.length === 0 && net >= VALUE[l.piece], forPieces,", replace: "            free: forPieces.length === 0 && net >= VALUE[l.piece], forPieces," }],
    run: engineTest("patterns.test.mjs"), fails: ["C6 patterns (a): pieces won back are named only when they add up to the loss"] },
  { id: "J05", what: "A capture on the square the player took on still counts as missed", edits: [{ file: "public/js/review.js", find: "f.move !== played && f.square !== played.slice(2, 4) && playedGain < f.gain - 2", replace: "f.move !== played && playedGain < f.gain - 2" }],
    run: [NODE, "--test", "--test-timeout=600000", "test/unit/review.test.mjs", "test/engine/patterns.test.mjs"], fails: ["C4 review (b): no missed capture when the player took that piece another way, or won about as much", "C2 patterns (b) missed a free capture: reports none of the 8 look-alike positions (at least 5)"] },
  { id: "J06", what: "A capture still counts as missed when the player won about as much elsewhere", edits: [{ file: "public/js/review.js", find: "f.move !== played && f.square !== played.slice(2, 4) && playedGain < f.gain - 2", replace: "f.move !== played && f.square !== played.slice(2, 4)" }],
    run: unit("review.test.mjs"), fails: ["C4 review (b): no missed capture when the player took that piece another way, or won about as much"] },

  { id: "J07", what: "What the followed piece captured on its way is not counted", edits: [{ file: "public/js/patterns.js", find: " - (firstCapture ? VALUE[firstCapture] : 0) - takenByPiece;", replace: " - (firstCapture ? VALUE[firstCapture] : 0);" }],
    run: unit("patterns.test.mjs"), fails: ["C1 C2 patterns (a): a piece that itself takes the queen before it is taken is a swap, not a loss"] },
  { id: "J08", what: "A lost-piece lesson is given even while the player is far ahead", edits: [{ file: "public/js/review.js", find: " && !mateAgainst && !farAhead) {", replace: " && !mateAgainst) {" }],
    run: unit("review.test.mjs"), fails: ["C4 review (a): no lost-piece lesson while the played move still leaves the player far ahead"] },

  // ---- slow: strength ----
  { id: "S1", slow: true, what: "Beginner never slips, so it is far too strong", edits: [{ file: "public/js/levels.js", find: "slipChance: 0.58", replace: "slipChance: 0" }],
    env: { STRENGTH_LEVELS: "beginner" }, run: [NODE, "--test", "--test-timeout=7200000", "test/engine/strength.test.mjs"],
    fails: ["C8 strength: beginner scores between 30% and 70% over 50 games against the greedy bot"] },
];

function freshCopy(id) {
  const dir = mkdtempSync(join(tmpdir(), `fail-first-${id}-`));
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
