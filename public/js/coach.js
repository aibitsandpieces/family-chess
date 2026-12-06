// The coach during play: hints, the blunder warning, the reminder and the nudge. Built on the
// Phase 2a pattern finder (patterns.js) with the engine confirming every claim, using the same
// fixed-work (node-limited) searches as the lesson, each from a clean engine memory. When a
// check is not confirmed, the coach says nothing. All words come from review-text.js.
import { Chess } from "../vendor/chess.js@1.4.0/dist/esm/chess.js";
import {
  freeCaptures, forcesMateInTwo, isCastle, lineOutcome, loosePieces, mateInOne, moveOf, passPosition, uciOf,
} from "./patterns.js";
import { ANALYSIS, evaluateMove, findAt, isMateMove, lineScore, savesPiece, searchLevel } from "./review.js";
import { START_FEN } from "./game.js";
import { COACH_LEVELS, LEVELS, REPLY_LIMIT_MS } from "./levels.js";
import { COACH, PIECE_NAME, fill } from "./review-text.js";

// ---- Coach settings (not level settings: those are COACH_LEVELS in levels.js) ----
export const COACH_SETTINGS = {
  fastMs: 3000, // a move faster than this (visible time) is very fast
  hintPauseMs: 3000, // visible time before a hint's third step (the move) can be shown
  hintWaitMs: 3000, // the longest a hint waits for the turn check after the tap
  warningBudgetMaxMs: 1500, // the longest the warning check may take after the move (visible time)
  replyMarginMs: 600, // kept for stopping, the computer's own search and drawing its move, inside the 2 s reply limit
  remindersPerGame: 4,
  reminderFromMove: 5, // a fast move counts for the reminder from the player's 5th move on
  recordWindow: 5, // the warning budget looks at this many recent games
  recordKeep: 10, // games kept in the record
  cleanMinMoves: 10, // a game needs at least this many player moves to count as clean
  mistakesKeep: 100, // mistakes kept for later practice
  behindCp: 500, // no capture or danger hint, and no nudge, while the player is this far behind
};

// The warning check's time budget at a level: as long as the 2 s reply limit allows once the
// computer's own search (movetimeMs) and a margin are kept back, and at most warningBudgetMaxMs.
// Beginner 1300 ms, Improver 1150 ms, Club 900 ms.
export function warningBudgetMs(level) {
  return Math.min(COACH_SETTINGS.warningBudgetMaxMs, REPLY_LIMIT_MS - LEVELS[level].movetimeMs - COACH_SETTINGS.replyMarginMs);
}

export const COACH_KEY = "family-chess:coach";
export const RECORD_KEY = "family-chess:record";
export const MISTAKES_KEY = "family-chess:mistakes";
export const COACH_DATA_VERSION = 1;

// ---- Engine with remembered results ----

// Wraps an engine (or a pool of engines, see enginePool) so a search already made for the same
// position and settings is answered from memory. Every real search is made after a clean engine
// memory (ucinewgame) with a node count, so a remembered answer is exactly what a new search would
// give: the order of searches, and which engine made them, do not matter. live(): false once the
// work is no longer wanted (a search is then refused). Searches asked for twice at once are made
// once.
export function cachedEngine(engine, { live = () => true, cache = new Map() } = {}) {
  const keyOf = (fen, level) => `${fen}|${level.multiPv}|${level.nodes}|${level.skillLevel}|${Boolean(level.withPv)}`;
  const pending = new Map();
  // through a pool, so that a clean memory and its search are never split by another search
  const pool = engine.searchFresh ? engine : enginePool([engine]);
  const fresh = (fen, level) => pool.searchFresh(fen, level, live);
  return {
    cache,
    has: (fen, level) => cache.has(keyOf(fen, level)),
    newGame: async () => {}, // each real search below starts with its own
    async search(fen, level) {
      if (!level.nodes) throw new Error("nodes");
      const key = keyOf(fen, level);
      if (cache.has(key)) return cache.get(key);
      if (pending.has(key)) return pending.get(key);
      if (!live()) throw new Error("cancelled");
      const run = (async () => {
        const result = await fresh(fen, level);
        if (!live()) throw new Error("cancelled"); // a stopped search's answer is never kept
        cache.set(key, result);
        return result;
      })();
      pending.set(key, run);
      try {
        return await run;
      } finally {
        pending.delete(key);
      }
    },
  };
}

// Several engines used as one: each fresh search (a clean memory, then the search) goes to the
// engine with the least work queued, so independent searches run side by side on a phone's cores.
// On one engine, fresh searches run strictly one after another: a clean memory and its search are
// never split by another search, so every answer is exactly that of a search on its own.
export function enginePool(engines) {
  const queued = engines.map(() => 0);
  const chains = engines.map(() => Promise.resolve());
  return {
    engines,
    async searchFresh(fen, level, live = () => true) {
      const i = queued.indexOf(Math.min(...queued));
      queued[i]++;
      const run = chains[i].then(async () => {
        if (!live()) throw new Error("cancelled");
        await engines[i].newGame();
        if (!live()) throw new Error("cancelled");
        return engines[i].search(fen, level);
      });
      chains[i] = run.catch(() => {});
      try {
        return await run;
      } finally {
        queued[i]--;
      }
    },
  };
}

// ---- The turn check: what the coach knows about the position before the player moves ----

const playerMovesIn = (startFen, moves, c) => {
  const chess = new Chess(startFen);
  let n = 0;
  for (const uci of moves) {
    if (chess.turn() === c) n++;
    chess.move(moveOf(uci));
  }
  return n;
};

const lookAt = async (engine, fen, legalSet) => {
  const result = await engine.search(fen, searchLevel(ANALYSIS.multiPv, ANALYSIS.confirmMs));
  return result.lines.filter((l) => legalSet.has(l.move)).sort((x, y) => x.multipv - y.multipv);
};

// Mate in one or two, as the lesson's (c): the engine reports it and plain code proves it.
function mateFact(fen, best) {
  if (!(best.mate > 0 && best.mate <= 2)) return null;
  let move = null;
  if (best.mate === 1) move = isMateMove(fen, best.move) ? best.move : mateInOne(new Chess(fen));
  else if (forcesMateInTwo(fen, best.move)) move = best.move;
  return move ? { kind: "mate", move, mateIn: best.mate } : null;
}

// A free piece to take, as the lesson's (b) without a played move: the capture wins at least 3
// points once the exchange plays out (plain code), the engine rates it within 100 cp of its best,
// and over the engine's line for it the player stays at least 3 points up.
async function captureFact(engine, fen, lines, c) {
  const free = freeCaptures(fen, ANALYSIS.minPoints, ANALYSIS.minPoints);
  if (!free.length) return null;
  const cap = free[0];
  const e = await evaluateMove(engine, fen, cap.move, lines, ANALYSIS.confirmMs);
  if (cap.gain < ANALYSIS.minPoints) return null;
  if (e.score < lineScore(lines[0]) - ANALYSIS.captureCp) return null;
  if (lineOutcome(fen, e.pv, c) < ANALYSIS.minPoints) return null;
  // "free" only when nothing at all can take back on that square after the capture
  const after = new Chess(fen);
  after.move(moveOf(cap.move));
  const unguarded = !after.moves({ verbose: true }).some((m) => m.to === cap.square && m.captured);
  return { kind: "capture", move: cap.move, square: cap.square, captured: cap.captured, gain: cap.gain, free: unguarded };
}

// A piece in danger: if the player passed, the opponent could win it for 3 or more. The engine
// confirms it as the lesson confirms a lost piece: in the pass position the cheapest attacker's
// take is within 150 cp of the opponent's best move (or the opponent's best line takes it at
// once), and over that line the player ends at least 3 points down. And the engine's best move
// for the player (with its own search) keeps the piece. Not when the player is 1000 cp or more
// ahead or behind.
async function dangerFact(engine, fen, lines, c) {
  const pass = passPosition(fen);
  if (!pass) return null;
  const best = lines[0];
  // Not while the player is already far ahead or far behind: there the engine's short lines,
  // and so the count of what is lost, are not reliable (found by the Phase 2b truth check).
  if (Math.abs(lineScore(best)) >= ANALYSIS.farAheadCp) return null;
  const loose = loosePieces(pass, c, ANALYSIS.minPoints);
  if (!loose.length) return null;
  const oppResult = await engine.search(pass, searchLevel(1, ANALYSIS.takeMs));
  const opp = oppResult.lines.find((x) => x.multipv === 1) ?? oppResult.lines[0];
  if (!opp) return null;
  const oppScore = lineScore(opp);
  const bestOwn = await evaluateMove(engine, fen, best.move, [], ANALYSIS.altMs);
  for (const l of loose) {
    let line = null;
    const chess = new Chess(pass);
    const take = chess.moves({ verbose: true }).find((m) => m.from === l.attackerSquare && m.to === l.square);
    if (take) {
      chess.move(take);
      if (chess.isGameOver()) {
        line = [uciOf(take)];
      } else {
        const r = await engine.search(chess.fen(), searchLevel(1, ANALYSIS.takeMs));
        const after = r.lines.find((x) => x.multipv === 1) ?? r.lines[0];
        if (after && lineScore(after) <= -oppScore + ANALYSIS.takeCp) line = [uciOf(take), ...(after.pv ?? [after.move])];
      }
    }
    if (!line && opp.pv?.length) {
      const check = new Chess(pass);
      const m = check.moves({ verbose: true }).find((x) => uciOf(x) === opp.pv[0]);
      if (m && m.to === l.square && m.captured === l.piece) line = opp.pv;
    }
    if (!line) continue;
    if (-lineOutcome(pass, line, c) < ANALYSIS.minPoints) continue;
    if (!savesPiece(fen, { move: best.move, pv: bestOwn.pv }, l.square, c)) continue;
    return { kind: "danger", move: best.move, square: l.square, piece: l.piece };
  }
  return null;
}

const HOME_MINOR = { w: ["b1", "g1", "c1", "f1"], b: ["b8", "g8", "c8", "f8"] };

// An opening reminder: only in the player's first ten moves from the standard start, from the
// kind of the engine's best move.
function openingFact(fen, best, c, startFen, moveNumber) {
  if (startFen !== START_FEN || moveNumber > 10) return null;
  const m = new Chess(fen).moves({ verbose: true }).find((x) => uciOf(x) === best.move);
  if (!m) return null;
  let reminder = null;
  if (isCastle(m)) reminder = "castle";
  else if ((m.piece === "n" || m.piece === "b") && HOME_MINOR[c].includes(m.from)) reminder = "develop";
  else if (m.piece === "p" && (m.from[0] === "d" || m.from[0] === "e") && moveNumber <= 3) reminder = "centre";
  return reminder ? { kind: "opening", move: best.move, reminder } : null;
}

// Everything the coach may say on this turn, from one look at the position.
// Returns { hint, capture } or null if the engine gave nothing: hint is the one hint to give
// ({ kind: "mate" | "danger" | "capture" | "opening" | "none", ... }); capture is the confirmed
// free capture (for the nudge), or null.
export async function turnCheck({ engine, startFen, moves, colour }) {
  const c = colour[0];
  const chess = new Chess(startFen);
  for (const uci of moves) chess.move(moveOf(uci));
  if (chess.isGameOver() || chess.turn() !== c) return null;
  const fen = chess.fen();
  const legal = chess.moves({ verbose: true });
  const lines = await lookAt(engine, fen, new Set(legal.map(uciOf)));
  if (!lines.length) return null;
  const best = lines[0];
  const mate = mateFact(fen, best);
  // Not while the player is already 500 cp or more behind by this look: in a lost position a
  // "free piece" can be a trap these searches do not see (agreed 2026-12-06 after the truth
  // check). Mate hints and opening reminders still come.
  const behind = lineScore(best) <= -COACH_SETTINGS.behindCp;
  const capture = mate || behind ? null : await captureFact(engine, fen, lines, c);
  const danger = mate || behind ? null : await dangerFact(engine, fen, lines, c);
  let hint = mate;
  if (!hint && danger && capture) hint = best.move === capture.move ? capture : danger;
  if (!hint) hint = danger ?? capture;
  if (!hint) hint = openingFact(fen, best, c, startFen, playerMovesIn(startFen, moves, c) + 1);
  if (!hint) hint = { kind: "none" };
  if (hint.move) {
    const from = hint.move.slice(0, 2);
    hint = { ...hint, from, to: hint.move.slice(2, 4), movePiece: chess.get(from).type };
  }
  // Step 2 marks the piece in danger, otherwise the player's own piece that makes the move.
  if (hint.kind === "danger") hint = { ...hint, focus: hint.square, focusPiece: hint.piece };
  else if (hint.move) hint = { ...hint, focus: hint.from, focusPiece: hint.movePiece };
  return { fen, hint, capture };
}

// The searches the warning check may need whatever the player plays: the look and each
// candidate's own search (the better move it may name). Run while the player thinks, so that
// after the move only the played move's own search and the take are left. (A first try that
// prepared only the best candidate left up to 1.2 s of searching after some moves here.)
// Then, still while the player thinks, the plain-code checks that depend only on the position
// are made once (their results are remembered by position in patterns.js): which of the player's
// moves would leave a piece loose, and the counts the check makes for each candidate. This only
// moves work earlier, so less is left after the move; no answer changes.
export async function prepareWarning({ engine, fen }) {
  const chess = new Chess(fen);
  const c = chess.turn();
  const legal = chess.moves({ verbose: true });
  const lines = await lookAt(engine, fen, new Set(legal.map(uciOf)));
  for (const l of lines) {
    const own = await evaluateMove(engine, fen, l.move, [], ANALYSIS.altMs);
    lineOutcome(fen, own.pv, c);
    lineOutcome(fen, l.pv?.length ? l.pv : [l.move], c);
    const after = new Chess(fen);
    after.move(moveOf(l.move));
    if (!after.isGameOver()) loosePieces(after.fen(), c, ANALYSIS.minPoints);
  }
  for (let i = 0; i < legal.length; i++) {
    warningPossible(fen, uciOf(legal[i]), c);
    if (i % 4 === 3) await new Promise((resolve) => setTimeout(resolve, 0)); // keep the page answering
  }
}

// True when the warning check could find something for this move (plain code, no engine): it
// leaves a piece where it can be won for 3 or more, and the player had a choice of moves.
export function warningPossible(fenBefore, played, c) {
  const chess = new Chess(fenBefore);
  if (chess.moves().length <= 1) return false;
  try {
    chess.move(moveOf(played));
  } catch {
    return false;
  }
  return !chess.isGameOver() && loosePieces(chess.fen(), c, ANALYSIS.minPoints).length > 0;
}

// Starts, side by side, every search the warning check can need for the move just played: the
// played move's own search, the take of each piece it leaves loose, and (if not made while the
// player thought) the look and each candidate's own search. With a pool of engines this takes
// about as long as the slowest search, not the sum; warningCheck then finds them remembered.
// Nothing here decides anything: the same searches with the same node counts as warningCheck.
export async function prefetchWarning({ engine, startFen, moves, colour }) {
  const c = colour[0];
  const chess = new Chess(startFen);
  for (const uci of moves.slice(0, -1)) chess.move(moveOf(uci));
  const fenBefore = chess.fen();
  const played = moves.at(-1);
  if (chess.turn() !== c || !warningPossible(fenBefore, played, c)) return;
  const after = new Chess(fenBefore);
  after.move(moveOf(played));
  const jobs = [engine.search(after.fen(), searchLevel(1, ANALYSIS.confirmMs))];
  for (const l of loosePieces(after.fen(), c, ANALYSIS.minPoints)) {
    const t = new Chess(after.fen());
    const take = t.moves({ verbose: true }).find((m) => m.from === l.attackerSquare && m.to === l.square);
    if (!take) continue;
    t.move(take);
    if (!t.isGameOver()) jobs.push(engine.search(t.fen(), searchLevel(1, ANALYSIS.takeMs)));
  }
  jobs.push((async () => {
    const lines = await lookAt(engine, fenBefore, new Set(chess.moves({ verbose: true }).map(uciOf)));
    await Promise.all(lines.map((l) => evaluateMove(engine, fenBefore, l.move, [], ANALYSIS.altMs)));
  })());
  await Promise.allSettled(jobs);
}

// The warning check for the player's move just played (the last move in `moves`): exactly the
// lesson's (a) finding for that move, or null.
export async function warningCheck({ engine, startFen, moves, colour }) {
  const c = colour[0];
  const chess = new Chess(startFen);
  for (const uci of moves.slice(0, -1)) chess.move(moveOf(uci));
  if (chess.turn() !== c) return null;
  const fenBefore = chess.fen();
  const played = moves.at(-1);
  if (!warningPossible(fenBefore, played, c)) return null;
  const legal = chess.moves({ verbose: true });
  const finding = await findAt({
    engine, game: { startFen, moves, colour }, c, ply: moves.length - 1, moveNumber: playerMovesIn(startFen, moves.slice(0, -1), c) + 1,
    fenBefore, played, legal, openings: [], confirmedRules: new Set(), only: "unprotected",
  });
  return finding?.type === "unprotected" ? finding : null;
}

// ---- Rules without the engine ----

// The nudge: the turn check's free capture must be new, not there before the computer's move
// (judged by plain code with the player to move in the position before that move).
export function isNewCapture(fenBeforeComputer, capture) {
  const before = passPosition(fenBeforeComputer);
  if (!before) return false; // the computer was in check: cannot tell, so no nudge
  return !freeCaptures(before, ANALYSIS.minPoints, ANALYSIS.minPoints)
    .some((f) => f.square === capture.square && f.captured === capture.captured);
}

// The reminder at the start of a player turn: { due, reason } (reason "warning" or "fast").
export function reminderDue(game) {
  const coach = game.coach;
  if (!coach?.features.reminder || !game.isPlayerTurn()) return { due: false };
  if (coach.counts.reminders >= COACH_SETTINGS.remindersPerGame) return { due: false };
  const c = game.colour[0];
  const turnIndex = playerMovesIn(game.startFen, game.moves, c) + 1;
  if (coach.lastReminder === turnIndex || coach.lastReminder === turnIndex - 1) return { due: false };
  if (coach.remindNext) return { due: true, reason: "warning", turnIndex };
  // the player's previous move: fast, his 5th or later, with more than one legal move
  let lastPly = -1;
  for (let ply = game.moves.length - 1; ply >= 0; ply--) {
    if (game.isPlayerPly(ply)) {
      lastPly = ply;
      break;
    }
  }
  if (lastPly < 0 || turnIndex - 1 < COACH_SETTINGS.reminderFromMove) return { due: false };
  const t = coach.moveTimes[lastPly];
  if (t === null || t >= COACH_SETTINGS.fastMs) return { due: false };
  const chess = new Chess(game.startFen);
  for (const uci of game.moves.slice(0, lastPly)) chess.move(moveOf(uci));
  if (chess.moves().length <= 1) return { due: false };
  return { due: true, reason: "fast", turnIndex };
}

// ---- The player's record and the warning budget ----

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const SQUARE = /^[a-h][1-8]$/;
const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const PIECE = /^[pnbrq]$/;
const ID = /^[0-9a-f]{1,16}$/;
const isInt = (x) => Number.isInteger(x);
const exactKeys = (o, keys) => o && typeof o === "object" && !Array.isArray(o)
  && Object.keys(o).length === keys.length && keys.every((k) => Object.hasOwn(o, k));

// A short fixed id for a game (its start position and moves), so its record can be found again.
export function gameId(startFen, moves) {
  const text = `${startFen}|${moves.join(" ")}`;
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
}

const RECORD_GAME_KEYS = ["id", "level", "date", "playerMoves", "onYourOwn", "warningsOn", "warnings", "lesson"];

function validRecordGame(g) {
  return exactKeys(g, RECORD_GAME_KEYS) && ID.test(g.id) && typeof g.level === "string" && Object.hasOwn(LEVELS, g.level)
    && typeof g.date === "string" && ISO_DATE.test(g.date) && isInt(g.playerMoves) && g.playerMoves >= 0 && g.playerMoves <= 10000
    && typeof g.onYourOwn === "boolean" && typeof g.warningsOn === "boolean" && isInt(g.warnings) && g.warnings >= 0 && g.warnings <= 100
    && (g.lesson === null || g.lesson === "clean" || g.lesson === "lost");
}

// The record of recent finished games, or null if the data is not exactly right.
export function validRecord(data) {
  if (!exactKeys(data, ["version", "games"]) || data.version !== COACH_DATA_VERSION) return null;
  if (!Array.isArray(data.games) || data.games.length > COACH_SETTINGS.recordKeep || !data.games.every(validRecordGame)) return null;
  return data;
}

export const emptyRecord = () => ({ version: COACH_DATA_VERSION, games: [] });

// Adds a finished game to the record (once; the newest games are kept).
export function addGame(record, entry) {
  if (record.games.some((g) => g.id === entry.id)) return record;
  return { ...record, games: [...record.games, entry].slice(-COACH_SETTINGS.recordKeep) };
}

// Notes what the game's lesson found: "lost" if it found a lost piece ((a)), otherwise "clean".
export function markLesson(record, id, lostPiece) {
  return { ...record, games: record.games.map((g) => (g.id === id ? { ...g, lesson: lostPiece ? "lost" : "clean" } : g)) };
}

export const isClean = (g) => g.playerMoves >= COACH_SETTINGS.cleanMinMoves && g.warnings === 0 && g.lesson === "clean";

// This game's warning budget: the level's starting budget, less the clean games among the last
// five finished games at that level with warnings on (a game whose lesson did not finish is
// skipped). It grows back when recent games are not clean.
export function warningBudget(level, record) {
  const base = COACH_LEVELS[level].warnings;
  const recent = record.games.filter((g) => g.level === level && g.warningsOn && g.lesson !== null).slice(-COACH_SETTINGS.recordWindow);
  return Math.max(0, base - recent.filter(isClean).length);
}

// ---- Mistakes kept for later practice (the practice screen comes in Phase 2c) ----

const MISTAKE_KEYS = ["date", "level", "fenBefore", "played", "better", "lostPiece", "lostSquare", "takenBack"];

export function validMistake(m) {
  if (!exactKeys(m, MISTAKE_KEYS)) return false;
  if (typeof m.date !== "string" || !ISO_DATE.test(m.date) || typeof m.level !== "string" || !Object.hasOwn(LEVELS, m.level)) return false;
  if (typeof m.played !== "string" || !UCI.test(m.played) || typeof m.better !== "string" || !UCI.test(m.better)) return false;
  if (typeof m.lostPiece !== "string" || !PIECE.test(m.lostPiece) || typeof m.lostSquare !== "string" || !SQUARE.test(m.lostSquare)) return false;
  if (typeof m.takenBack !== "boolean" || typeof m.fenBefore !== "string") return false;
  let chess;
  try {
    chess = new Chess(m.fenBefore);
  } catch {
    return false;
  }
  const legal = new Set(chess.moves({ verbose: true }).map(uciOf));
  return legal.has(m.played) && legal.has(m.better);
}

export function validMistakes(data) {
  if (!exactKeys(data, ["version", "items"]) || data.version !== COACH_DATA_VERSION) return null;
  if (!Array.isArray(data.items) || data.items.length > COACH_SETTINGS.mistakesKeep || !data.items.every(validMistake)) return null;
  return data;
}

export const emptyMistakes = () => ({ version: COACH_DATA_VERSION, items: [] });

export function addMistake(mistakes, item) {
  return { ...mistakes, items: [...mistakes.items, item].slice(-COACH_SETTINGS.mistakesKeep) };
}

// ---- The Coach switch, remembered per level ----

export function validCoachSettings(data) {
  if (!exactKeys(data, ["version", "on"]) || data.version !== COACH_DATA_VERSION) return null;
  const levels = Object.keys(LEVELS);
  if (!data.on || typeof data.on !== "object" || Array.isArray(data.on)) return null;
  if (!Object.keys(data.on).every((k) => levels.includes(k) && typeof data.on[k] === "boolean")) return null;
  return data;
}

export const coachOnFor = (settings, level) => (settings && Object.hasOwn(settings.on, level) ? settings.on[level] : COACH_LEVELS[level].on);

// ---- Words (all from review-text.js) ----

const name = (letter) => PIECE_NAME[letter];

// The words for one hint step (1, 2 or 3).
export function hintWords(hint, step) {
  if (hint.kind === "none") return COACH.nothing;
  if (step === 1) {
    if (hint.kind === "mate") return hint.mateIn === 1 ? COACH.idea.mate1 : COACH.idea.mate2;
    if (hint.kind === "opening") return COACH.idea[hint.reminder];
    if (hint.kind === "capture") return hint.free ? COACH.idea.capture : COACH.idea.win;
    return COACH.idea[hint.kind];
  }
  if (step === 2) return fill(COACH.pieceStep, { piece: name(hint.focusPiece), square: hint.focus });
  return fill(COACH.moveStep, { piece: name(hint.movePiece), from: hint.from, to: hint.to });
}

// The nudge's words: "unprotected" only when nothing can take back the piece it names.
export function nudgeWords(capture) {
  return capture.free ? COACH.nudge : COACH.nudgeWin;
}

export function warningNamed(finding) {
  return fill(COACH.warningNamed, { piece: name(finding.lostPiece), square: finding.lostSquare });
}

// The lesson's note when a mistake followed a very fast move, or null.
export function fastNote(moment, ms) {
  if (ms === null || ms === undefined || ms >= COACH_SETTINGS.fastMs) return null;
  if (moment.type === "unprotected") return fill(COACH.fast.unprotected, { lostPiece: name(moment.lostPiece) });
  if (moment.type === "capture") return fill(moment.free ? COACH.fast.capture : COACH.fast.captureWin, { captured: name(moment.captured) });
  if (moment.type === "mate") return COACH.fast.mate;
  return null;
}

export function today(date = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}
