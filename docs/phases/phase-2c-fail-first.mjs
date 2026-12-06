// Phase 2c fail-first evidence.
//
// For every new (or changed) test of Phase 2c, this script shows that it FAILS against a
// deliberately broken copy of the code. Each mutation is applied to a fresh throwaway copy of the
// committed code (git archive HEAD into scratch/, which is never committed), never to the repo
// itself, and nothing broken is ever committed. Same runner as docs/phases/phase-2b-fail-first.mjs.
//
// Usage (from the repo root):
//   node docs/phases/phase-2c-fail-first.mjs            run every mutation
//   node docs/phases/phase-2c-fail-first.mjs P01 Q04    run chosen mutations
//   node docs/phases/phase-2c-fail-first.mjs --check    check every mutation still applies
// Output: raw test output for each mutation, then a summary that checks every listed test failed.

import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const repo = process.cwd();
const NODE = process.execPath;
const unit = (file) => [NODE, "--test", `test/unit/${file}`];
const browser = (files, grep) => ["npx", "playwright", "test", ...files.split(" ").map((f) => `test/browser/${f}`), "--reporter=list", "--no-deps", ...(grep ? ["-g", grep] : [])];
const SIZES = ["320x568", "360x640", "390x844", "412x915", "1280x800"];
const css = (rule) => ({ file: "public/css/app.css", append: `\n${rule}\n` });

const PR = "public/js/practice.js";
const PZ = "public/js/puzzles.js";
const MT = "public/js/mates.js";
const HI = "public/js/history.js";
const TX = "public/js/review-text.js";
const APP = "public/js/app.js";

const MUTATIONS = [
  // ---- unit: practice cards (practice.test.mjs) ----
  { id: "P01", what: "The next gap counts from the due date, not the day of the answer", edits: [{ file: PR, find: "next = { ...card, gap: GAPS[at + 1], due: addDays(today, GAPS[at + 1]) };", replace: "next = { ...card, gap: GAPS[at + 1], due: addDays(card.due, GAPS[at + 1]) };" }],
    run: unit("practice.test.mjs"), fails: ["C1 practice: a new card is due the next day, and right first answers move it to 3, 7 and 14 days, then clear it"] },
  { id: "P02", what: "A wrong answer keeps the card's gap", edits: [{ file: PR, find: "next = { ...card, gap: 1, due: addDays(today, 1) };", replace: "next = { ...card, due: addDays(today, card.gap) };" }],
    run: unit("practice.test.mjs"), fails: ["C1 C2 practice: a wrong first answer sends a card back to the 1-day gap"] },
  { id: "P03", what: "Opening moments become cards too", edits: [{ file: PR, find: 'const CARD_TYPES = ["unprotected", "capture", "mate"];', replace: 'const CARD_TYPES = ["unprotected", "capture", "mate", "opening"];' }],
    run: unit("practice.test.mjs"), fails: ["C1 practice: lesson moments of types a, b and c become cards, opening moments do not"] },
  { id: "P04", what: "A card is added even when one with the same key is there", edits: [{ file: PR, find: "  if (at === -1) {\n    cards = [...store.cards, card];", replace: "  if (true) {\n    cards = [...store.cards, card];" }],
    run: unit("practice.test.mjs"), fails: ["C1 practice: no duplicates; a lesson moment and a warning for the same move are one card, with the lesson's facts"] },
  { id: "P05", what: "A lesson moment does not replace a warning's facts", edits: [{ file: PR, find: '    else if (old.source === "warning" && card.source === "lesson") next = { ...old, source: "lesson", m: card.m };\n', replace: "" }],
    run: unit("practice.test.mjs"), fails: ["C1 practice: no duplicates; a lesson moment and a warning for the same move are one card, with the lesson's facts"] },
  { id: "P06", what: "A game's lesson adds its cards again", edits: [{ file: PR, find: "  if (store.games.includes(gameId)) return store;\n", replace: "" }],
    run: unit("practice.test.mjs"), fails: ["C1 practice: a warning becomes a card, and a game's lesson adds cards only once"] },
  { id: "P07", what: "A cleared card stays cleared when the mistake is made again", edits: [{ file: PR, find: "    if (old.cleared) next = { ...card, made: old.made };\n    else if", replace: "    if (false) next = old;\n    else if" }],
    run: unit("practice.test.mjs"), fails: ["C1 practice: a cleared card comes back at the 1-day gap when the same mistake is made again"] },
  { id: "P08", what: "A session has six cards", edits: [{ file: PR, find: "sessionCards: 5,", replace: "sessionCards: 6," }],
    run: unit("practice.test.mjs"), fails: ["C1 practice: a session has at most five cards, the most overdue first, then the oldest"] },
  { id: "P09", what: "Due cards come in the order they were made, not the most overdue first", edits: [{ file: PR, find: ".sort((x, y) => (x.c.due < y.c.due ? -1 : x.c.due > y.c.due ? 1 : x.i - y.i))", replace: ".sort((x, y) => x.i - y.i)" }],
    run: unit("practice.test.mjs"), fails: ["C1 practice: a session has at most five cards, the most overdue first, then the oldest"] },
  { id: "P10", what: "When full, the oldest card goes first even if a cleared one could go", edits: [{ file: PR, find: "    const i = list.findIndex((c) => c.cleared);", replace: "    const i = -1;" }],
    run: unit("practice.test.mjs"), fails: ["C1 practice: at most 200 cards; the oldest cleared go first, then the oldest active"] },
  { id: "P11", what: "A saved card's gap is not checked", edits: [{ file: PR, find: "!GAPS.includes(c.gap) || ", replace: "" }],
    run: unit("practice.test.mjs"), fails: ["C8 practice: corrupt saved cards are thrown away, field by field"] },
  { id: "P12", what: "The played move is not refused", edits: [{ file: PR, find: "if (!legal.includes(uci) || uci === card.m.played) return \"wrong\";", replace: "if (!legal.includes(uci)) return \"wrong\";\n  if (uci === card.m.played) return \"right\";" }],
    run: unit("practice.test.mjs"), fails: ["C2 practice: the played move is always refused and the better move accepted, with or without the engine"] },
  { id: "P13", what: "Without the engine another move is called wrong", edits: [{ file: PR, find: '  if (!engineOk) return "unchecked";', replace: '  if (!engineOk) return "wrong";' }],
    run: unit("practice.test.mjs"), fails: ["C2 practice: without the engine any other move is left unjudged, except a mate on a mate card"] },
  { id: "P14", what: "A warning card's better move gets no fresh search (score 0)", edits: [{ file: PR, find: "betterScore: e.score, betterOutcome:", replace: "betterScore: 0, betterOutcome:" }],
    run: unit("practice.test.mjs"), fails: ["C2 practice: a warning card is judged by the lesson's Try again rule, the better move scored by a fresh search"] },
  { id: "P15", what: "A lesson card's saved score is ignored", edits: [{ file: PR, find: '  if (card.source === "lesson") return card.m;\n', replace: '  if (card.source === "lesson") return { ...card.m, betterScore: 0 };\n' }],
    run: unit("practice.test.mjs"), fails: ["C2 practice: a lesson card uses its saved score for the better move"] },
  { id: "P16", what: "The words before a try name the better move", edits: [{ file: PR, find: "  return fill(MOMENT.played, { playedPiece: PIECE_NAME[pieceAt(m.fenBefore, m.played.slice(0, 2))], playedFrom: m.played.slice(0, 2), playedTo: m.played.slice(2, 4) });", replace: "  return `${fill(MOMENT.played, { playedPiece: PIECE_NAME[pieceAt(m.fenBefore, m.played.slice(0, 2))], playedFrom: m.played.slice(0, 2), playedTo: m.played.slice(2, 4) })} ${m.better}`;" }],
    run: unit("practice.test.mjs"), fails: ["C2 practice: the words before and after the answer"] },
  { id: "P17", what: "Dates are counted as 30-day months", edits: [{ file: PR, find: "  return Math.round(Date.UTC(y, m - 1, d) / 86400000);\n}\n\nexport function addDays", replace: "  return y * 360 + (m - 1) * 30 + d - 1;\n}\n\nexport function addDays" }],
    run: unit("practice.test.mjs"), fails: ["C1 practice: dates step over months and years"] },
  { id: "P18", what: "Every saved card is refused", edits: [{ file: PR, find: 'return typeof c.key === "string" && c.key === cardKey(c.m.fenBefore, c.m.played);', replace: 'return typeof c.key === "string" && c.key !== cardKey(c.m.fenBefore, c.m.played);' }],
    run: unit("practice.test.mjs"), fails: ["C8 practice: well-formed saved cards are accepted"] },

  // ---- unit: the behind rule for cards (practice-behind.test.mjs), after the truth check ----
  { id: "PB01", what: "The cards' behind setting is not the coach's", edits: [{ file: PR, find: "  behindCp: COACH_SETTINGS.behindCp,", replace: "  behindCp: 600," }],
    run: unit("practice-behind.test.mjs"), fails: ["C1 practice behind rule: the setting is the coach's behindCp (500 cp)", "C1 practice behind rule: no card from a lesson moment whose better move still leaves the player 500 cp or more behind"] },
  { id: "PB02", what: "A lesson moment far behind still becomes a card", edits: [{ file: PR, find: " || !keepFacts(moment, moment.betterScore)) return null;", replace: " || !keepFacts(moment, null)) return null;" }],
    run: unit("practice-behind.test.mjs"), fails: ["C1 practice behind rule: no card from a lesson moment whose better move still leaves the player 500 cp or more behind"] },
  { id: "PB03", what: "A warning far behind still becomes a card", edits: [{ file: PR, find: "  if (!keepFacts(item, betterScore)) return null;", replace: "  if (!keepFacts(item, null)) return null;" }],
    run: unit("practice-behind.test.mjs"), fails: ["C1 practice behind rule: no card from a warning whose better move still leaves the player 500 cp or more behind", "C1 practice behind rule: a warning shown during play passes its score for the better move"] },
  { id: "PB04", what: "A warning shown during play does not pass its score", edits: [{ file: PR, find: "  return cardFromWarning(item, today, finding.betterScore);", replace: "  return cardFromWarning(item, today);" }],
    run: unit("practice-behind.test.mjs"), fails: ["C1 practice behind rule: a warning shown during play passes its score for the better move"] },
  { id: "PB05", what: "Exactly 500 cp behind still gets a card", edits: [{ file: PR, find: "betterScore <= -PRACTICE_SETTINGS.behindCp;", replace: "betterScore < -PRACTICE_SETTINGS.behindCp;" }],
    run: unit("practice-behind.test.mjs"), fails: ["C1 practice behind rule: no card from a lesson moment whose better move still leaves the player 500 cp or more behind", "C1 practice behind rule: no card from a warning whose better move still leaves the player 500 cp or more behind"] },

  // ---- after the Phase 2c fresh review (practice-review.test.mjs, practice-fixes.spec.mjs) ----
  { id: "R01", what: "An under-promotion better move still makes a card", edits: [{ file: "public/js/practice.js", find: "  if (m.better.length === 5 && m.better[4] !== \"q\") return false;\n", replace: "" }],
    run: unit("practice-review.test.mjs"), fails: ["C1 practice review N2: no card when the better move promotes to anything but a queen"] },
  { id: "R02", what: "A played move that mates still makes a card", edits: [{ file: "public/js/practice.js", find: "  return !(mateCheck && (isMateMove(m.fenBefore, m.played) || forcesMateInTwo(m.fenBefore, m.played)));", replace: "  return true;" }],
    run: unit("practice-review.test.mjs"), fails: ["C1 practice review S1: no card when the played move is itself a mate in one or two (plain code)"] },
  { id: "R03", what: "A saved lesson card's score is not checked when loaded", edits: [{ file: "public/js/practice.js", find: "keepFacts(card.m, card.source === \"lesson\" ? card.m.betterScore : null, options)", replace: "keepFacts(card.m, null, options)" }],
    run: unit("practice-review.test.mjs"), fails: ["C1 practice review S1: a saved lesson card far behind fails the checks when loaded"] },
  { id: "R04", what: "A warning card far behind is never dropped", edits: [{ file: "public/js/practice.js", find: "    return { drop: tooFarBehind(moment.betterScore), moment };", replace: "    return { drop: false, moment };" }],
    run: [NODE, "--test", "test/unit/practice-review.test.mjs"], fails: ["C1 practice review S1: a warning card is dropped quietly when its fresh search shows the player 500 cp or more behind", "C1 practice review S1: fixture: an imported warning far behind is dropped by the real engine's fresh search"] },
  { id: "R05", what: "A try is judged against a lost position", edits: [{ file: "public/js/practice.js", find: "    if (tooFarBehind(m.betterScore)) return \"unchecked\"; // never judged against a lost position\n", replace: "" }],
    run: unit("practice-review.test.mjs"), fails: ["C1 practice review S1: a warning card is dropped quietly when its fresh search shows the player 500 cp or more behind"] },
  { id: "R06", what: "One bad card throws away every card", edits: [{ file: "public/js/practice.js", find: "    if (!ok) continue;", replace: "    if (!ok) return null;" }],
    run: unit("practice-review.test.mjs"), fails: ["C8 practice review S2: one bad card is dropped and the rest kept, with the cleared count", "C8 practice review S2: loading drops a bad card and saves the rest; a store thrown away is not imported again"] },
  { id: "R07", what: "The import mark is not looked at", edits: [{ file: "public/js/storage.js", find: "  return storage.getItem(IMPORT_KEY) !== null || storage.getItem(CARDS_KEY) !== null;", replace: "  return storage.getItem(CARDS_KEY) !== null;" }],
    run: unit("practice-review.test.mjs"), fails: ["C8 practice review S2: loading drops a bad card and saves the rest; a store thrown away is not imported again"] },
  { id: "R08", what: "Saving cards does not mark the import done", edits: [{ file: "public/js/storage.js", find: "  if (storage.getItem(IMPORT_KEY) === null) storage.setItem(IMPORT_KEY, \"1\");\n", replace: "" }],
    run: unit("practice-review.test.mjs"), fails: ["C8 practice review S2: loading drops a bad card and saves the rest; a store thrown away is not imported again"] },
  { id: "R09", what: "Today's puzzle results can be trimmed away", edits: [{ file: "public/js/puzzles.js", find: "  const keep = [...Object.keys(days).filter((d) => d !== date).sort().slice(-(PUZZLE_SETTINGS.keepDays - 1)), date];", replace: "  const keep = Object.keys(days).sort().slice(-PUZZLE_SETTINGS.keepDays);" }],
    run: unit("practice-review.test.mjs"), fails: ["C8 practice review N4: today's puzzle results are always kept, so a replay is not counted again"] },
  { id: "R10", what: "History dates are only checked for their shape", edits: [{ file: "public/js/history.js", find: "  if (!validDate(g.date) ||", replace: "  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(g.date) ||" }],
    run: unit("practice-review.test.mjs"), fails: ["C8 practice review N4 N1: history dates must be real dates; the last recorded game is checked"] },
  { id: "R11", what: "A lost rook does not end the practice", edits: [{ file: "public/js/mates.js", find: "  if (startFen && whitePieces(chess) < whitePieces(new Chess(startFen))) return \"lost\";\n", replace: "" }],
    run: unit("practice-review.test.mjs"), fails: ["C4 mates review N5: the king taking any piece ends the practice, not won, even with one rook left"] },
  { id: "R12", what: "Progress bars by totals, not per game", edits: [{ file: "public/js/progress-screen.js", find: "          barOf: (v) => (v.games > 0 ? v.value / v.games : 0),", replace: "          barOf: (v) => v.value," }],
    run: browser("practice-fixes.spec.mjs", "S3"), fails: ["C5 progress review S3: lesson counts say how many games they come from, and the bars are per game"] },
  { id: "R13", what: "A history entry's id is the game's moves alone", edits: [{ file: "public/js/app.js", find: "  const entryId = gameId(`${id}|${game.level}|${today()}`, [String(Date.now()), String(Math.random())]);", replace: "  const entryId = id;" }],
    run: browser("practice-fixes.spec.mjs", "N1"), fails: ["C5 progress review N1: the same moves played in two games, in one page load, are two entries in the history"] },
  { id: "R14", what: "The end of a session never says more are waiting", edits: [{ file: "public/js/practice-screen.js", find: "    return dueCards(loadCards(storage), today()).length > 0 ? PRACTICE.moreWaiting : PRACTICE.done;", replace: "    return PRACTICE.done;" }],
    run: browser("practice-fixes.spec.mjs", "more are waiting"), fails: ["C2 practice review N3: the end of a session says more are waiting when cards are still due"] },
  { id: "R15", what: "The first puzzle prompt stays after the first move", edits: [{ file: "public/js/puzzles-screen.js", find: "    el.text.textContent = `${PUZZLES.followUp[p.theme] ?? \"\"} ${PUZZLES.youPlay[playerColour(p)]}`.trim();\n", replace: "" }],
    run: browser("practice-fixes.spec.mjs", "prompt changes"), fails: ["C3 puzzles review N3: after the first move of a longer puzzle the prompt changes to a true line"] },
  { id: "R16", what: "The tenth puzzle does not say all ten are done", edits: [{ file: "public/js/puzzles-screen.js", find: "list.every((q) => doneToday(q.id)) ? `${finishedWords} ${PUZZLES.allDone}` : finishedWords;", replace: "finishedWords;" }],
    run: browser("practice-fixes.spec.mjs", "tenth puzzle"), fails: ["C3 puzzles review N3: the tenth puzzle of the day says at once that all ten are done"] },
  { id: "R17", what: "Leaving practice neither stops nor refuses its searches", edits: [{ file: "public/js/app.js", find: "  newGame: async () => {\n    if (!extra) throw new Error(LEFT);\n    await engineReady;\n    if (!extra) throw new Error(LEFT);\n", replace: "  newGame: async () => {\n    await engineReady;\n" }, { file: "public/js/app.js", find: "  search: async (fen, level) => {\n    if (!extra) throw new Error(LEFT);\n    await engineReady;\n    if (!extra) throw new Error(LEFT);\n", replace: "  search: async (fen, level) => {\n    await engineReady;\n" }, { file: "public/js/app.js", find: "  engine.stop();\n  extras[closing].close();", replace: "  extras[closing].close();" }],
    run: browser("practice-fixes.spec.mjs", "N6"), fails: ["C2 practice review N6: leaving practice in the middle of a search sends no more practice searches, and the computer's first reply stays under 2 s"] },
  { id: "R18", what: "The saved lesson is not imported", edits: [{ file: "public/js/app.js", find: "  if (lesson) cards = addLessonCards(cards, lesson.id, lesson.moments, date);\n", replace: "" }],
    run: browser("practice-fixes.spec.mjs", "saved lesson"), fails: ["C1 practice review N7: the first time, the saved lesson's moments become cards"] },
  { id: "R19", what: "Another checkmate is not called a different move that works", edits: [{ file: "public/js/puzzles-screen.js", find: "${words === PUZZLES.alt ? `${PUZZLES.alt} ` : \"\"}", replace: "" }],
    run: browser("practice-fixes.spec.mjs", "That works too"), fails: ["C3 puzzles review N7: another checkmate in a mate-in-one puzzle gets \"That works too!\""] },
  { id: "R20", what: "The last recorded game is not checked", edits: [{ file: "public/js/history.js", find: "typeof data.game === \"string\" && ID.test(data.game) && typeof data.id === \"string\" && ID.test(data.id) ? data : null", replace: "data" }],
    run: unit("practice-review.test.mjs"), fails: ["C8 practice review N4 N1: history dates must be real dates; the last recorded game is checked"] },
  { id: "R21", what: "A warning far behind is not dropped (browser)", edits: [{ file: "public/js/practice.js", find: "    return { drop: tooFarBehind(moment.betterScore), moment };", replace: "    return { drop: false, moment };" }],
    run: browser("practice-fixes.spec.mjs", "dropped quietly"), fails: ["C1 practice review S1: a warning card whose fresh search shows the player far behind is dropped quietly, never shown"] },
  { id: "R22", what: "A damaged store is imported again (browser)", edits: [{ file: "public/js/storage.js", find: "  return storage.getItem(IMPORT_KEY) !== null || storage.getItem(CARDS_KEY) !== null;", replace: "  return storage.getItem(CARDS_KEY) !== null;" }],
    run: browser("practice-fixes.spec.mjs", "never imported again"), fails: ["C8 practice review S2: a damaged card store is thrown away and never imported again"] },
  { id: "R23", what: "One bad card throws away every card (browser)", edits: [{ file: "public/js/practice.js", find: "    if (!ok) continue;", replace: "    if (!ok) return null;" }],
    run: browser("practice-fixes.spec.mjs", "cleared count are kept"), fails: ["C8 practice review S2: one bad card is dropped and the other cards and the cleared count are kept"] },

  // ---- after the re-check of the fresh review fixes ----
  { id: "Q1", what: "The history memo is not reset when a new game starts", edits: [{ file: "public/js/app.js", find: "  historyNoted = null;\n", replace: "" }],
    run: browser("practice-fixes.spec.mjs", "N1"), fails: ["C5 progress review N1: the same moves played in two games, in one page load, are two entries in the history"] },
  { id: "Q2", what: "Loading cards runs the slow mate check", edits: [{ file: "public/js/practice.js", find: "keepCard(c, { mateCheck: false })", replace: "keepCard(c)" }],
    run: unit("practice-recheck.test.mjs"), fails: ["C8 practice recheck R2: loading cards does not run the played-move mate check; showing a card does"] },
  { id: "Q3", what: "The text box stays blank while a card is got ready", edits: [{ file: "public/js/practice-screen.js", find: "    el.text.textContent = PRACTICE.preparing;", replace: "    el.text.textContent = \"\";" }],
    run: browser("practice-fixes.spec.mjs", "R3"), fails: ["C1 practice recheck R3: while a warning card's search runs, the text box says the card is being got ready"] },
  { id: "Q4", what: "Well done twice at the end of a session", edits: [{ file: "public/js/review-text.js", find: "  moreWaiting: \"More mistakes are waiting.", replace: "  moreWaiting: \"Well done. More mistakes are waiting." }],
    run: browser("practice-fixes.spec.mjs", "more are waiting"), fails: ["C2 practice review N3: the end of a session says more are waiting when cards are still due"] },

  // ---- unit: puzzles (puzzles.test.mjs, puzzles-file.test.mjs) ----
  { id: "Q01", what: "The sets repeat after 31 days", edits: [{ file: PZ, find: "cycleDays: 30,", replace: "cycleDays: 31," }],
    run: unit("puzzles.test.mjs"), fails: ["C3 puzzles: the day's set changes with the date and repeats after 30 days"] },
  { id: "Q02", what: "The day's puzzles are not put easiest first", edits: [{ file: PZ, find: "    out.push(...slice.sort((a, b) => a.rating - b.rating));", replace: "    out.push(...slice);" }],
    run: unit("puzzles.test.mjs"), fails: ["C3 puzzles: ten a day from the file, mate in one, then hanging piece, then mate in two, each easiest first"] },
  { id: "Q03", what: "The opponent's first move is not played", edits: [{ file: PZ, find: "  chess.move(moveOf(moves[0]));\n  return { fen: chess.fen(), step: 1, free: false, last: moves[0] };", replace: "  return { fen: chess.fen(), step: 1, free: false, last: moves[0] };" }],
    run: unit("puzzles.test.mjs"), fails: ["C3 puzzles: the opponent's first move is played, and the player's colour is the side to move after it", "C3 puzzles: the solution is accepted, step by step, with the puzzle's own replies"] },
  { id: "Q04", what: "The puzzle's reply is not played", edits: [{ file: PZ, find: "  const next = after(played.fen(), reply);\n  return { verdict: \"right\", solved: false,", replace: "  const next = played;\n  return { verdict: \"right\", solved: false," }],
    run: unit("puzzles.test.mjs"), fails: ["C3 puzzles: the solution is accepted, step by step, with the puzzle's own replies"] },
  { id: "Q05", what: "A wrong move is accepted", edits: [{ file: PZ, find: '  return { verdict: "wrong", solved: false, state, reply: null };\n}\n\n// The solution move is played', replace: '  return { verdict: "alt", solved: true, state, reply: null };\n}\n\n// The solution move is played' }],
    run: unit("puzzles.test.mjs"), fails: ["C3 puzzles: a wrong move is refused and the position stays"] },
  { id: "Q06", what: "Another checkmate is not accepted", edits: [{ file: PZ, find: "  if (played.isCheckmate()) return { verdict: uci === expected", replace: "  if (played.isCheckmate() && uci === expected) return { verdict: uci === expected" }],
    run: unit("puzzles.test.mjs"), fails: ["C3 puzzles: any other checkmate is accepted (rule i)"] },
  { id: "Q07", what: "Another first move that forces mate in two is refused", edits: [{ file: PZ, find: 'if (puzzle.theme === "mate2" && state.step === 1 && forcesMateInTwo(state.fen, uci)) {', replace: "if (false) {" }],
    run: unit("puzzles.test.mjs"), fails: ["C3 puzzles: in a mate in two, another first move proved to force mate is accepted, then any mate ends it (rule ii)"] },
  { id: "Q08", what: "An alternative 100 cp worse is accepted", edits: [{ file: PZ, find: "altCp: 50,", replace: "altCp: 100," }],
    run: unit("puzzles.test.mjs"), fails: ["C3 puzzles: in a hanging-piece puzzle, a move that wins as much and is rated within 50 cp is accepted (rule iii)"] },
  { id: "Q09", what: "Without the engine an alternative is called wrong", edits: [{ file: PZ, find: '    if (!engineOk) return { verdict: "unchecked", solved: false, state, reply: null };', replace: '    if (!engineOk) return { verdict: "wrong", solved: false, state, reply: null };' }],
    run: unit("puzzles.test.mjs"), fails: ["C3 puzzles: in a hanging-piece puzzle, a move that wins as much and is rated within 50 cp is accepted (rule iii)"] },
  { id: "Q10", what: "Show me ends the puzzle at once", edits: [{ file: PZ, find: "  if (state.free || played.isCheckmate()) return { solved: true,", replace: "  if (true) return { solved: true," }],
    run: unit("puzzles.test.mjs"), fails: ["C3 puzzles: Show me plays the solution move and the puzzle goes on"] },
  { id: "Q11", what: "A puzzle solved twice is counted twice", edits: [{ file: PZ, find: "  if (day && (day.solved.includes(id) || day.shown.includes(id))) return record;\n  return { ...record, days: withDay(record, date, (d) => ({ ...d, solved:", replace: "  return { ...record, days: withDay(record, date, (d) => ({ ...d, solved:" }],
    run: unit("puzzles.test.mjs"), fails: ["C8 puzzles: saved results are checked field by field, and solved puzzles counted once"] },
  { id: "Q12", what: "Saved puzzle IDs are not checked", edits: [{ file: PZ, find: '!list.every((id) => typeof id === "string" && PUZZLE_ID.test(id))', replace: "false" }],
    run: unit("puzzles.test.mjs"), fails: ["C8 puzzles: saved results are checked field by field, and solved puzzles counted once"] },
  { id: "Q13", what: "Any puzzle file is accepted", edits: [{ file: PZ, find: '  if (!data || typeof data !== "object" || typeof data.source !== "string") return false;', replace: "  return Boolean(data);" }],
    run: unit("puzzles.test.mjs"), fails: ["C3 puzzles: a broken puzzle file is refused"] },
  { id: "F01", what: "The committed puzzle file is changed", edits: [{ file: "public/data/puzzles.json", append: " " }],
    run: unit("puzzles-file.test.mjs"), fails: ["C3 puzzles file: the committed file is the one the picker made (SHA-256)"] },
  { id: "F02", what: "A mate in one puzzle's answer is not checkmate", edits: [{ file: "public/data/puzzles.json", find: '"moves": "d4e6 d6h2"', replace: '"moves": "d4e6 d6d5"' }],
    run: unit("puzzles-file.test.mjs"), fails: ["C3 puzzles file: the committed file is the one the picker made (SHA-256)", "C3 puzzles file: every puzzle keeps the plain-code rules (mates proved, no under-promotion)"] },
  { id: "F03", what: "A puzzle's source is not recorded", edits: [{ file: "data/puzzles/sources.tsv", find: "000rZ\tmate1\t697\thttps://lichess.org/game/seIMDWkD#25\tkingsideAttack mate mateIn1 oneMove opening\n", replace: "" }],
    run: unit("puzzles-file.test.mjs"), fails: ["C3 puzzles file: every puzzle has its source recorded: Lichess ID, theme, rating within the limits, game URL"] },
  { id: "F04", what: "Five mate in one puzzles a day (the file holds too few for 30 days)", edits: [{ file: PZ, find: "perDay: { mate1: 4, hanging: 4, mate2: 2 },", replace: "perDay: { mate1: 5, hanging: 4, mate2: 2 }," }],
    run: unit("puzzles-file.test.mjs"), fails: ["C3 puzzles file: 120 mate in one, 120 hanging piece and 60 mate in two, enough for 30 days", "C3 puzzles file: each day's ten come from the file and the set changes by date"] },
  { id: "F05", what: "Every day gets the same set", edits: [{ file: PZ, find: "  const k = setIndex(date);", replace: "  const k = 0;" }],
    run: unit("puzzles-file.test.mjs"), fails: ["C3 puzzles file: each day's ten come from the file and the set changes by date"] },

  // ---- unit: checkmate practice (mates.test.mjs) ----
  { id: "M01", what: "A start position gives check", edits: [{ file: MT, find: '"8/8/8/4k3/8/8/8/3QK3 w - - 0 1"', replace: '"8/8/8/4k3/8/8/8/4QK2 w - - 0 1"' }],
    run: unit("mates.test.mjs"), fails: ["C4 mates: three start positions for each drill, White to move, no check, not stalemate, nothing the king can take"] },
  { id: "M02", what: "Checkmate is taken for stalemate", edits: [{ file: MT, find: "  return chess.isStalemate();\n}", replace: "  return chess.isGameOver();\n}" }],
    run: unit("mates.test.mjs"), fails: ["C4 mates: a move that would be stalemate is spotted, a check or a mate is not"] },
  { id: "M03", what: "Stalemate counts as won", edits: [{ file: MT, find: '  if (chess.isCheckmate()) return "won";', replace: '  if (chess.isCheckmate() || chess.isStalemate()) return "won";' }],
    run: unit("mates.test.mjs"), fails: ["C4 mates: only checkmate counts as won; stalemate, a lost piece and the fifty-move rule do not"] },
  { id: "M04", what: "The next start position is not remembered", edits: [{ file: MT, find: "next: { ...record.next, [drill]: (record.next[drill] + 1) % DRILLS[drill].length }", replace: "next: { ...record.next }" }],
    run: unit("mates.test.mjs"), fails: ["C4 mates: the record keeps wins and the next start position, and corrupt data is thrown away (C8)"] },
  { id: "M05", what: "The defence does not clear the engine's memory first", edits: [{ file: MT, find: "  await engine.newGame?.();\n  const r = await engine.search(fen, searchLevel(1, MATE_SETTINGS.defenceMs));", replace: "  const r = await engine.search(fen, searchLevel(1, MATE_SETTINGS.defenceMs));" }],
    run: unit("mates.test.mjs"), fails: ["C4 mates: the defence is the engine's best move, asked with a node count after a clean memory"] },
  { id: "M06", what: "Checkmate is never noticed", edits: [{ file: MT, find: '  if (chess.isCheckmate()) return "won";', replace: "" }],
    run: unit("mates.test.mjs"), fails: ["C4 mates: only checkmate counts as won; stalemate, a lost piece and the fifty-move rule do not", ...["kq", "kr", "rr"].map((d) => `C4 mates: ${d} can be won by correct play against the engine's defence, never through stalemate`)] },

  // ---- unit: history, progress and suggestions (history.test.mjs) ----
  { id: "H01", what: "The progress view compares groups of 9 games", edits: [{ file: HI, find: "window: 10,", replace: "window: 9," }],
    run: unit("history.test.mjs"), fails: ["C5 progress: nothing is shown with fewer than 10 finished games", "C5 progress: with 10 to 19 games only the last 10 are shown", "C5 progress: the last 10 games against the 10 before give the right counts"] },
  { id: "H02", what: "Lesson counts show with only 4 lessons", edits: [{ file: HI, find: "minLessons: 5,", replace: "minLessons: 4," }],
    run: unit("history.test.mjs"), fails: ["C5 progress: lesson counts are left out when fewer than 5 games in a group have a lesson"] },
  { id: "H03", what: "A game's lesson counts are written over", edits: [{ file: HI, find: "g.id === id && g.counts === null ?", replace: "g.id === id ?" }],
    run: unit("history.test.mjs"), fails: ["C5 progress: a game is added once, and its lesson counts once"] },
  { id: "H04", what: "6.5 out of 10 suggests moving up", edits: [{ file: HI, find: "upAt: 0.7,", replace: "upAt: 0.65," }],
    run: unit("history.test.mjs"), fails: ["C7 levels: 70 per cent or more over the last 10 unaided games suggests the next level up"] },
  { id: "H05", what: "Exactly 30 per cent suggests moving down", edits: [{ file: HI, find: "if (score < HISTORY_SETTINGS.downBelow && at > 0)", replace: "if (score <= HISTORY_SETTINGS.downBelow && at > 0)" }],
    run: unit("history.test.mjs"), fails: ["C7 levels: below 30 per cent suggests the next level down"] },
  { id: "H06", what: "Games with help count for the suggestion", edits: [{ file: HI, find: "history.games.filter((g) => g.level === level && g.onYourOwn)", replace: "history.games.filter((g) => g.level === level)" }],
    run: unit("history.test.mjs"), fails: ["C7 levels: only the last 10 games at that level played on your own count"] },
  { id: "H07", what: "A saved game with no player moves is kept", edits: [{ file: HI, find: " || !count(g.playerMoves) || g.playerMoves < 1) return false;", replace: " || !count(g.playerMoves)) return false;" }],
    run: unit("history.test.mjs"), fails: ["C8 history: corrupt saved history is thrown away, field by field"] },
  { id: "H08", what: "70 games are kept", edits: [{ file: HI, find: "keep: 60,", replace: "keep: 70," }],
    run: unit("history.test.mjs"), fails: ["C5 progress: a game is added once, and its lesson counts once"] },

  // ---- unit: words, names and the edited level list ----
  { id: "W01", what: "A screen is called the daily puzzle", edits: [{ file: TX, find: '  puzzles: "Puzzles",', replace: '  puzzles: "Daily puzzle",' }],
    run: [NODE, "--test", "test/unit/practice-text.test.mjs", "test/unit/names-2c.test.mjs"], fails: ["C9 practice templates: house style: no em dashes, UK spelling, short plain sentences, no banned names, no streaks or timers", "C9 names: no shipped file says daily puzzle or insights"] },
  { id: "W02", what: "A screen has words of its own", edits: [{ file: "public/js/puzzles-screen.js", find: "    el.feedback.textContent = allDone ? PUZZLES.allDone : \"\";", replace: "    el.feedback.textContent = allDone ? \"All done for today\" : \"\";" }],
    run: unit("practice-text.test.mjs"), fails: ["C9 practice templates: the new code and page sections hold no words of their own"] },
  { id: "W03", what: "The progress view writes HTML", edits: [{ file: "public/js/progress-screen.js", find: '    if (text !== undefined) e.textContent = text;', replace: '    if (text !== undefined) e.innerHTML = text;' }],
    run: unit("practice-text.test.mjs"), fails: ["C8 practice screens: text is set with textContent, never as HTML"] },
  { id: "W04", what: "The progress view uses a verdict word", edits: [{ file: TX, find: '  own: "Games on your own",', replace: '  own: "Games on your own (better!)",' }],
    run: unit("practice-text.test.mjs"), fails: ["C9 practice templates: house style: no em dashes, UK spelling, short plain sentences, no banned names, no streaks or timers"] },
  { id: "L01", what: "No Learner level", edits: [{ file: "public/js/levels.js", find: "  learner: {\n    label: \"Learner\",", replace: "  zzz: {\n    label: \"Learner\"," }],
    run: [NODE, "--test", "test/unit/levels.test.mjs", "test/unit/history.test.mjs"], fails: ["C2 levels: exactly Beginner, Learner, Improver and Club, in that order", "C7 levels: 70 per cent or more over the last 10 unaided games suggests the next level up"] },
  { id: "L02", what: "No Learner level (the setup screen)", edits: [{ file: "public/js/levels.js", find: "  learner: {\n    label: \"Learner\",", replace: "  zzz: {\n    label: \"Learner\"," }],
    run: browser("setup.spec.mjs", "Beginner, Learner"), fails: ["C2 the player chooses white, black or random, and Beginner, Learner, Improver or Club"] },

  // ---- browser: practice (practice.spec.mjs) ----
  { id: "BP01", what: "A card shows the answer when it opens", edits: [{ file: "public/js/practice-screen.js", find: "    board.addArrow(ARROW_TYPE.danger, c.m.played.slice(0, 2), c.m.played.slice(2, 4));\n    waitForTry();", replace: "    board.addArrow(ARROW_TYPE.danger, c.m.played.slice(0, 2), c.m.played.slice(2, 4));\n    board.addArrow(ARROW_TYPE.success, c.m.better.slice(0, 2), c.m.better.slice(2, 4));\n    waitForTry();" }],
    run: browser("practice.spec.mjs", "nothing of the answer"), fails: ["C2 practice: a card shows the position and the played move, and nothing of the answer before a try"] },
  { id: "BP02", what: "The screen counts every first answer as right", edits: [{ file: "public/js/practice-screen.js", find: 'answerCard(loadCards(storage), c.key, verdict === "right", today())', replace: "answerCard(loadCards(storage), c.key, true, today())" }],
    run: browser("practice.spec.mjs", "1-day gap|1 day"), fails: ["C2 practice: the played move is refused; Show me comes only then; the card goes back to the 1-day gap", "C2 practice: another move is judged by the engine with the Try again rules; a right second try reveals but the card still goes back to 1 day"] },
  { id: "BP03", what: "The screen counts every first answer as wrong", edits: [{ file: "public/js/practice-screen.js", find: 'answerCard(loadCards(storage), c.key, verdict === "right", today())', replace: "answerCard(loadCards(storage), c.key, false, today())" }],
    run: browser("practice.spec.mjs", "3-day gap"), fails: ["C2 practice: the better move is right at once and moves the card to the 3-day gap"] },
  { id: "BP04", what: "The offer counts cards that are not due", edits: [{ file: APP, find: "  const due = dueCards(loadCards(storage), today()).length;", replace: "  const due = loadCards(storage).cards.length;" }],
    run: browser("practice.spec.mjs", "offers practice"), fails: ["C1 practice: the start screen offers practice only when cards are due"] },
  { id: "BP05", what: "A finished game's lesson adds no cards", edits: [{ file: APP, find: "  saveCards(storage, addLessonCards(loadCards(storage), id, review.moments, today()));\n", replace: "" }],
    run: browser("practice.spec.mjs", "lesson moments become cards"), fails: ["C1 practice: a finished game's lesson moments become cards, and the game goes into the history"] },
  { id: "BP06", what: "A warning adds no card", edits: [{ file: APP, find: "      addWarningCard(finding);\n", replace: "" }],
    run: browser("practice.spec.mjs", "warning shown during play"), fails: ["C1 practice: a warning shown during play becomes a card"] },
  { id: "BP07", what: "Warnings kept since Phase 2b are not imported", edits: [{ file: APP, find: "  for (const item of loadMistakes(storage).items) cards = addCard(cards, cardFromWarning(item, date));\n", replace: "" }],
    run: browser("practice.spec.mjs", "kept since Phase 2b"), fails: ["C1 practice: the first time, warnings kept since Phase 2b become cards"] },
  { id: "BP08", what: "Three wrong tries before the answer", edits: [{ file: "public/js/practice-screen.js", find: "    if (tries < 2) {", replace: "    if (tries < 3) {" }],
    run: browser("practice.spec.mjs", "two wrong tries"), fails: ["C2 practice: two wrong tries show the answer"] },
  { id: "BP09", what: "A finished game is not added to the history", edits: [{ file: APP, find: "  saveHistory(storage, addHistoryGame(history, {", replace: "  void (history, {" }],
    run: browser("practice.spec.mjs", "lesson moments become cards"), fails: ["C1 practice: a finished game's lesson moments become cards, and the game goes into the history"] },

  { id: "BP10", what: "Without the engine another move is called wrong", edits: [{ file: PR, find: '  if (!engineOk) return "unchecked";', replace: '  if (!engineOk) return "wrong";' }],
    run: browser("practice.spec.mjs", "not working"), fails: ["C2 practice: when the computer is not working, the better move is still right and other moves are not judged"] },

  // ---- browser: puzzles (puzzles.spec.mjs) ----
  { id: "BQ01", what: "The opponent's first move is not played", edits: [{ file: PZ, find: "  chess.move(moveOf(moves[0]));\n  return { fen: chess.fen(), step: 1, free: false, last: moves[0] };", replace: "  return { fen: chess.fen(), step: 1, free: false, last: moves[0] };" }],
    run: browser("puzzles.spec.mjs", "first puzzle comes from the file"), fails: ["C3 puzzles: the day's first puzzle comes from the file, after the opponent's move"] },
  { id: "BQ02", what: "A solved puzzle is not saved", edits: [{ file: "public/js/puzzles-screen.js", find: "      savePuzzleRecord(storage, shown ? markShown(r, date, p.id) : markSolved(r, date, p.id));", replace: "      if (shown) savePuzzleRecord(storage, markShown(r, date, p.id));" }],
    run: browser("puzzles.spec.mjs", "correct solution is accepted"), fails: ["C3 puzzles: the correct solution is accepted and counted"] },
  { id: "BQ03", what: "A wrong move is accepted", edits: [{ file: PZ, find: '  return { verdict: "wrong", solved: false, state, reply: null };\n}\n\n// The solution move is played', replace: '  return { verdict: "alt", solved: true, state, reply: null };\n}\n\n// The solution move is played' }],
    run: browser("puzzles.spec.mjs", "wrong move is refused"), fails: ["C3 puzzles: a wrong move is refused, the position stays, and Show me plays the answer (not counted as solved)"] },
  { id: "BQ04", what: "The puzzle's reply is not played", edits: [{ file: PZ, find: "  const next = after(played.fen(), reply);\n  return { verdict: \"right\", solved: false,", replace: "  const next = played;\n  return { verdict: \"right\", solved: false," }],
    run: browser("puzzles.spec.mjs", "several moves"), fails: ["C3 puzzles: a puzzle of several moves is solved step by step, the computer playing the puzzle's replies"] },
  { id: "BQ05", what: "The date is not used", edits: [{ file: PZ, find: "  const k = setIndex(date);", replace: "  const k = 0;" }],
    run: browser("puzzles.spec.mjs", "changes by date"), fails: ["C3 puzzles: the day's set changes by date"] },
  { id: "BQ06", what: "A broken puzzle file is used", edits: [{ file: PZ, find: '  if (!data || typeof data !== "object" || typeof data.source !== "string") return false;', replace: "  return Boolean(data);" }],
    run: browser("puzzles.spec.mjs", "cannot be read"), fails: ["C3 puzzles: a puzzle file that cannot be read shows a plain message"] },

  // ---- browser: checkmate practice (mates.spec.mjs) ----
  { id: "BM01", what: "The next start position is not remembered", edits: [{ file: MT, find: "next: { ...record.next, [drill]: (record.next[drill] + 1) % DRILLS[drill].length }", replace: "next: { ...record.next }" }],
    run: browser("mates.spec.mjs", "offered by name"), fails: ["C4 mates: the three kinds are offered by name, never called drills, each with its method"] },
  { id: "BM02", what: "The engine does not defend", edits: [{ file: "public/js/mates-screen.js", find: "    if (finished()) return;\n    mode = \"thinking\";", replace: "    if (finished()) return;\n    mode = \"playing\";\n    setInput(true);\n    draw();\n    return;\n    mode = \"thinking\";" }],
    run: browser("mates.spec.mjs", "engine defends"), fails: ["C4 mates: the engine defends with a legal king move after each of the player's moves"] },
  { id: "BM03", what: "No warning before a stalemate move", edits: [{ file: MT, find: "  return chess.isStalemate();\n}", replace: "  return chess.isStalemate() && false;\n}" }],
    run: browser("mates.spec.mjs", "queen and king is won"), fails: ["C4 mates: queen and king is won by correct play; a stalemate move is warned before it is played, and stalemate is never a win"] },
  { id: "BM04", what: "Stalemate counts as won", edits: [{ file: MT, find: '  if (chess.isCheckmate()) return "won";', replace: '  if (chess.isCheckmate() || chess.isStalemate()) return "won";' }],
    run: browser("mates.spec.mjs", "queen and king is won"), fails: ["C4 mates: queen and king is won by correct play; a stalemate move is warned before it is played, and stalemate is never a win"] },

  // ---- browser: progress and suggestions (progress.spec.mjs) ----
  { id: "BG01", what: "The progress view compares groups of 9 games", edits: [{ file: HI, find: "window: 10,", replace: "window: 9," }],
    run: browser("progress.spec.mjs", "C5"), fails: ["C5 progress: the last 10 games against the 10 before show the right counts", "C5 progress: with 10 to 19 games only the last 10 are shown", "C5 progress: nothing is shown when there is too little data"] },
  { id: "BG02", what: "The suggestion's button starts a game", edits: [{ file: APP, find: "  ui.setup.elements.level.value = to;\n  showCoachSwitch();\n  showLevelHint();\n});", replace: "  ui.setup.elements.level.value = to;\n  showCoachSwitch();\n  showLevelHint();\n  startGame(ui.setup.elements.colour.value, to);\n});" }],
    run: browser("progress.spec.mjs", "moving up"), fails: ["C7 levels: 7 out of 10 unaided games at a level suggests moving up; the choice is the player's"] },
  { id: "BG03", what: "The suggestion changes the level by itself", edits: [{ file: APP, find: "  ui.levelHintChoose.dataset.to = s.to;\n}", replace: "  ui.levelHintChoose.dataset.to = s.to;\n  if (s.direction === \"up\") ui.setup.elements.level.value = s.to;\n}" }],
    run: browser("progress.spec.mjs", "moving up"), fails: ["C7 levels: 7 out of 10 unaided games at a level suggests moving up; the choice is the player's"] },
  { id: "BG04", what: "Games with help count for the suggestion", edits: [{ file: HI, find: "history.games.filter((g) => g.level === level && g.onYourOwn)", replace: "history.games.filter((g) => g.level === level)" }],
    run: browser("progress.spec.mjs", "moving down"), fails: ["C7 levels: below 3 out of 10 suggests moving down; exactly the thresholds' other side shows nothing"] },

  // ---- browser: layout (layout-practice.spec.mjs). Each makes one kind of screen taller than any phone. ----
  { id: "BL01", what: "The start screen's extra row is far too tall", edits: [css(".start-extras { min-height: 1200px; }")],
    run: browser("layout-practice.spec.mjs", "start screen"), fails: SIZES.map((s) => `C10 with a wide font, the start screen with the practice offer, the suggestion and the storage note fits at ${s}`) },
  { id: "BL02", what: "The start screen keeps the board picture on small phones", edits: [{ file: "public/css/app.css", find: '  body[data-screen="setup"][data-start-extra="true"] .board { display: none; }\n', replace: "" }],
    run: browser("layout-practice.spec.mjs", "start screen"), fails: ["320x568", "360x640"].map((s) => `C10 with a wide font, the start screen with the practice offer, the suggestion and the storage note fits at ${s}`) },
  { id: "BL03", what: "The practice screens' text box is far too tall", edits: [css(".extra-text { min-height: 1200px !important; } .choices-list { min-height: 1200px; }")],
    run: browser("layout-practice.spec.mjs", "practice card|a puzzle fits|checkmate practice fits"), fails: SIZES.flatMap((s) => [`C10 with a wide font, a practice card with its explanation fits at ${s}`, `C10 with a wide font, a puzzle fits at ${s}`, `C10 with a wide font, checkmate practice fits, choosing and playing, at ${s}`]) },
  { id: "BL04", what: "The progress rows are far too tall", edits: [css(".progress-body .row { min-height: 300px; } .progress-body { overflow: visible !important; }")],
    run: browser("layout-practice.spec.mjs", "progress view"), fails: SIZES.map((s) => `C10 with a wide font, the progress view with every row fits at ${s}`) },

  // ---- browser: security (security-practice.spec.mjs) ----
  { id: "BS01", what: "Saved cards and history are not checked, and the progress view writes HTML", edits: [
    { file: PR, find: "export function validCards(data) {", replace: "export function validCards(data) {\n  return data;" },
    { file: HI, find: "export function validHistory(data) {", replace: "export function validHistory(data) {\n  return data;" },
    { file: "public/js/progress-screen.js", find: '    if (text !== undefined) e.textContent = text;', replace: '    if (text !== undefined) e.innerHTML = text;' },
  ], run: browser("security-practice.spec.mjs", "hostile saved data"), fails: ["C8 security: hostile saved data in every new key is thrown away and never becomes part of the page"] },
  { id: "BS02", what: "Saved cards that are not JSON stop the page", edits: [{ file: "public/js/storage.js", find: "  let checked = null;\n  try {\n    checked = checkCards(JSON.parse(text));\n  } catch {\n    checked = null;\n  }", replace: "  const checked = checkCards(JSON.parse(text));" }],
    run: browser("security-practice.spec.mjs", "not even JSON"), fails: ["C8 security: data that is not even JSON is thrown away"] },
  { id: "BS03", what: "The puzzles screen asks another site for something", edits: [{ file: "public/js/puzzles-screen.js", find: "  async function open() {", replace: "  async function open() {\n    fetch(\"https://example.invalid/p\").catch(() => {});" }],
    run: browser("security-practice.spec.mjs", "ask no other site"), fails: ["C8 security: the new screens ask no other site for anything and break no policy"] },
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
