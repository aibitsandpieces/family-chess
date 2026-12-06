// Today's puzzles (Phase 2c): ten easy puzzles a day from the committed file
// public/data/puzzles.json (Lichess puzzle database, CC0). Judged by the puzzle's own solution
// moves, with only these other moves accepted (agreed at the Phase 2c clarify gate):
//  (i) any move that gives checkmate (plain code), at any step;
//  (ii) in a mate in two, at the first move, a move that plain code proves forces mate next move
//       (play goes on with the engine's defence, and any mate ends it);
//  (iii) in a hanging-piece puzzle, a move that wins at least as much material as the solution move
//       by plain code and that a node-limited search rates within altCp of it (the puzzle ends,
//       solved).
// No timer and no count of days in a row.
import { Chess } from "../vendor/chess.js@1.4.0/dist/esm/chess.js";
import { captureGain, forcesMateInTwo, mateInOne, moveOf, uciOf } from "./patterns.js";
import { ANALYSIS, evaluateMove, searchLevel } from "./review.js";
import { validDate } from "./practice.js";

export const PUZZLES_KEY = "family-chess:puzzles";
export const PUZZLES_VERSION = 1;
export const PUZZLE_SETTINGS = {
  perDay: { mate1: 4, hanging: 4, mate2: 2 }, // in this order, each easiest first
  cycleDays: 30, // the sets repeat after this many days
  firstDay: "2026-01-01",
  altCp: 50, // (iii): an equal alternative is rated within this many centipawns of the solution move
  replyMs: 300, // the engine's defence after an accepted alternative in a mate in two
  keepDays: 30, // days of results kept
  tries: 2, // tries at each step before the move is shown
};
export const THEMES = Object.keys(PUZZLE_SETTINGS.perDay);

const PUZZLE_ID = /^[0-9A-Za-z]{5,8}$/;
const exactKeys = (o, keys) => o && typeof o === "object" && !Array.isArray(o)
  && Object.keys(o).length === keys.length && keys.every((k) => Object.hasOwn(o, k));

const dayNumber = (date) => {
  const [y, m, d] = date.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
};

// Which of the 30 sets a date gets.
export function setIndex(date) {
  const n = PUZZLE_SETTINGS.cycleDays;
  return (((dayNumber(date) - dayNumber(PUZZLE_SETTINGS.firstDay)) % n) + n) % n;
}

// Today's puzzles: [{ theme, id, fen, moves, rating }], mate in one, then hanging piece, then
// mate in two, each easiest first.
export function todaysPuzzles(data, date) {
  const k = setIndex(date);
  const out = [];
  for (const theme of THEMES) {
    const per = PUZZLE_SETTINGS.perDay[theme];
    const slice = data[theme].slice(k * per, k * per + per).map((p) => ({ theme, ...p }));
    out.push(...slice.sort((a, b) => a.rating - b.rating));
  }
  return out;
}

// True when the puzzle file has the shape the game needs (it comes from this site, but a broken
// file must never break the page).
export function validPuzzleData(data) {
  if (!data || typeof data !== "object" || typeof data.source !== "string") return false;
  return THEMES.every((t) => Array.isArray(data[t]) && data[t].length >= PUZZLE_SETTINGS.perDay[t] * PUZZLE_SETTINGS.cycleDays
    && data[t].every((p) => exactKeys(p, ["id", "fen", "moves", "rating"]) && PUZZLE_ID.test(p.id) && typeof p.fen === "string"
      && typeof p.moves === "string" && /^([a-h][1-8][a-h][1-8][qrbn]?)( [a-h][1-8][a-h][1-8][qrbn]?)+$/.test(p.moves) && Number.isInteger(p.rating)));
}

// ---- Playing a puzzle ----

// The start: the puzzle's first move (the opponent's) is played; the player's first move is next.
// { fen, step, free, last }: fen is the position the player moves in, step the index of the
// solution move expected, free true once an accepted alternative left the solution's line, last
// the move just played by the opponent.
export function puzzleStart(puzzle) {
  const moves = puzzle.moves.split(" ");
  const chess = new Chess(puzzle.fen);
  chess.move(moveOf(moves[0]));
  return { fen: chess.fen(), step: 1, free: false, last: moves[0] };
}

export const playerColour = (puzzle) => puzzleStart(puzzle).fen.split(" ")[1];

function after(fen, uci) {
  const chess = new Chess(fen);
  chess.move(moveOf(uci));
  return chess;
}

// The engine's reply (best move, node-limited, clean memory), or, without the engine, the first
// legal reply: only used after a move proved to force mate next move, so every reply loses.
async function defence(engine, fen, engineOk) {
  const chess = new Chess(fen);
  if (engineOk) {
    try {
      await engine.newGame?.();
      const r = await engine.search(fen, searchLevel(1, PUZZLE_SETTINGS.replyMs));
      const best = (r.lines.find((l) => l.multipv === 1) ?? r.lines[0])?.move ?? r.bestMove;
      if (chess.moves({ verbose: true }).some((m) => uciOf(m) === best)) return best;
    } catch {
      // fall through to the first legal reply
    }
  }
  return uciOf(chess.moves({ verbose: true })[0]);
}

// Judges the player's move. Returns { verdict, solved, state, reply }:
//  verdict "right" (the solution move), "alt" (an accepted other move), "wrong", or "unchecked"
//  (the engine could not be asked, so nothing is said either way);
//  solved true when the puzzle is finished; state the next state (after the opponent's reply).
export async function judgePuzzleMove({ engine, puzzle, state, uci, engineOk = true }) {
  const moves = puzzle.moves.split(" ");
  const chess = new Chess(state.fen);
  const move = chess.moves({ verbose: true }).find((m) => uciOf(m) === uci);
  if (!move) return { verdict: "wrong", solved: false, state, reply: null };
  const expected = state.free ? null : moves[state.step];
  const played = after(state.fen, uci);
  if (played.isCheckmate()) return { verdict: uci === expected ? "right" : "alt", solved: true, state: { ...state, fen: played.fen(), last: uci }, reply: null };
  if (uci === expected) return advance(puzzle, state, uci);
  if (state.free) return { verdict: "wrong", solved: false, state, reply: null };
  if (puzzle.theme === "mate2" && state.step === 1 && forcesMateInTwo(state.fen, uci)) {
    const reply = await defence(engine, played.fen(), engineOk);
    const next = after(played.fen(), reply);
    return { verdict: "alt", solved: false, state: { fen: next.fen(), step: state.step + 2, free: true, last: reply }, reply };
  }
  if (puzzle.theme === "hanging") {
    const board = new Chess(state.fen);
    const solution = board.moves({ verbose: true }).find((m) => uciOf(m) === expected);
    if (!solution || captureGain(new Chess(state.fen), move) < captureGain(new Chess(state.fen), solution)) return { verdict: "wrong", solved: false, state, reply: null };
    if (!engineOk) return { verdict: "unchecked", solved: false, state, reply: null };
    try {
      const alt = await evaluateMove(engine, state.fen, uci, [], ANALYSIS.tryMovetimeMs);
      const sol = await evaluateMove(engine, state.fen, expected, [], ANALYSIS.tryMovetimeMs);
      if (alt.score >= sol.score - PUZZLE_SETTINGS.altCp) return { verdict: "alt", solved: true, state: { ...state, fen: played.fen(), last: uci }, reply: null };
    } catch {
      return { verdict: "unchecked", solved: false, state, reply: null };
    }
  }
  return { verdict: "wrong", solved: false, state, reply: null };
}

// The solution move is played: the opponent's reply follows, or the puzzle is finished.
function advance(puzzle, state, uci) {
  const moves = puzzle.moves.split(" ");
  const played = after(state.fen, uci);
  if (state.step >= moves.length - 1) return { verdict: "right", solved: true, state: { ...state, fen: played.fen(), last: uci }, reply: null };
  const reply = moves[state.step + 1];
  const next = after(played.fen(), reply);
  return { verdict: "right", solved: false, state: { fen: next.fen(), step: state.step + 2, free: false, last: reply }, reply };
}

// The move "Show me" plays at this step: the solution move, or after an accepted alternative a
// mate in one found by plain code.
export function answerMove(puzzle, state) {
  if (!state.free) return puzzle.moves.split(" ")[state.step];
  return mateInOne(new Chess(state.fen));
}

// Plays the shown move: like the solution move (the opponent's reply follows), or the mate.
export function playAnswer(puzzle, state) {
  const uci = answerMove(puzzle, state);
  const played = after(state.fen, uci);
  if (state.free || played.isCheckmate()) return { solved: true, state: { ...state, fen: played.fen(), last: uci }, reply: null, uci };
  return { ...advance(puzzle, state, uci), uci };
}

// ---- Saved results ----

export const emptyPuzzleRecord = () => ({ version: PUZZLES_VERSION, days: {}, total: 0 });

function validDay(d) {
  if (!exactKeys(d, ["solved", "shown"])) return false;
  for (const list of [d.solved, d.shown]) {
    if (!Array.isArray(list) || list.length > 50 || !list.every((id) => typeof id === "string" && PUZZLE_ID.test(id))) return false;
    if (new Set(list).size !== list.length) return false;
  }
  return !d.solved.some((id) => d.shown.includes(id));
}

export function validPuzzleRecord(data) {
  if (!exactKeys(data, ["version", "days", "total"]) || data.version !== PUZZLES_VERSION) return null;
  if (!data.days || typeof data.days !== "object" || Array.isArray(data.days)) return null;
  const dates = Object.keys(data.days);
  if (dates.length > PUZZLE_SETTINGS.keepDays || !dates.every((d) => validDate(d) && validDay(data.days[d]))) return null;
  if (!Number.isInteger(data.total) || data.total < 0 || data.total > 1e6) return null;
  return data;
}

function withDay(record, date, change) {
  const day = record.days[date] ?? { solved: [], shown: [] };
  const days = { ...record.days, [date]: change(day) };
  // today's entry is always kept (even if the clock went back), so a replay is never counted again
  const keep = [...Object.keys(days).filter((d) => d !== date).sort().slice(-(PUZZLE_SETTINGS.keepDays - 1)), date];
  return Object.fromEntries(keep.map((d) => [d, days[d]]));
}

// A puzzle finished without "Show me" (counted once a day).
export function markSolved(record, date, id) {
  const day = record.days[date];
  if (day && (day.solved.includes(id) || day.shown.includes(id))) return record;
  return { ...record, days: withDay(record, date, (d) => ({ ...d, solved: [...d.solved, id] })), total: record.total + 1 };
}

// A puzzle where the answer was shown (it does not count as solved that day).
export function markShown(record, date, id) {
  const day = record.days[date];
  if (day && (day.solved.includes(id) || day.shown.includes(id))) return record;
  return { ...record, days: withDay(record, date, (d) => ({ ...d, shown: [...d.shown, id] })) };
}

// Puzzles solved on the seven days up to and including today.
export function solvedThisWeek(record, today) {
  const t = dayNumber(today);
  return Object.entries(record.days).filter(([d]) => t - dayNumber(d) >= 0 && t - dayNumber(d) < 7).reduce((n, [, v]) => n + v.solved.length, 0);
}
