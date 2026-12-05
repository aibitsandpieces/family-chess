// Chooses the computer's move from Stockfish's candidate lines, weakened in plain code.
import { pick } from "./random.js";

const MATE = 100000;

// One comparable number for a candidate, from the side to move's point of view.
export function scoreOf(line) {
  if (line.mate !== undefined && line.mate !== null) {
    return line.mate > 0 ? MATE - line.mate : -MATE - line.mate;
  }
  return line.cp ?? 0;
}

// lines: [{ move: "e2e4", cp?: number, mate?: number }] from the engine (any order).
// legalMoves: every legal move in UCI form, from chess.js.
// level: one entry from LEVELS. random: a function returning a number in [0, 1).
// Returns { move, slipped }.
export function chooseMove({ lines, legalMoves, bestMove, level, random }) {
  const legal = new Set(legalMoves);
  const usable = lines.filter((l) => legal.has(l.move));
  if (legalMoves.length === 0) throw new Error("no legal moves");

  if (random() < level.slipChance) {
    const pool = level.slipFrom === "legal" || usable.length === 0 ? legalMoves : usable.map((l) => l.move);
    return { move: pick(pool, random), slipped: true };
  }
  if (usable.length === 0) {
    return { move: legal.has(bestMove) ? bestMove : pick(legalMoves, random), slipped: false };
  }
  const best = Math.max(...usable.map(scoreOf));
  const near = usable.filter((l) => best - scoreOf(l) <= level.windowCp).map((l) => l.move);
  return { move: pick(near, random), slipped: false };
}
