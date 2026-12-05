// Chooses the computer's move from Stockfish's candidate lines, weakened in plain code.
import { pick } from "./random.js";
import { SLIP_KINDS } from "./slips.js";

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
// chess: the chess.js game (needed for "human" slips, which look at the position).
// Returns { move, slipped, slipKind? }.
export function chooseMove({ lines, legalMoves, bestMove, level, random, chess }) {
  const legal = new Set(legalMoves);
  const usable = lines.filter((l) => legal.has(l.move));
  if (legalMoves.length === 0) throw new Error("no legal moves");

  if (level.slipFrom === "human") {
    if (random() < level.slipChance) {
      const slip = humanSlip({ chess, usable, legal, kinds: level.slipKinds, random });
      if (slip) return slip;
    }
  } else if (random() < level.slipChance) {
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

// A human-style slip: choose one of the slip kinds that applies here (weighted by the level's
// slipKinds), then one of its moves, preferring a move the engine listed as a candidate (the
// most natural looking). Returns null when no kind applies, so there is no slip at all.
export function humanSlip({ chess, usable, legal, kinds, random }) {
  const options = [];
  for (const [id, weight] of Object.entries(kinds)) {
    if (!(weight > 0) || !Object.hasOwn(SLIP_KINDS, id)) continue;
    const moves = SLIP_KINDS[id](chess).filter((m) => legal.has(m));
    if (moves.length) options.push({ id, weight, moves });
  }
  if (options.length === 0) return null;
  const total = options.reduce((sum, o) => sum + o.weight, 0);
  let r = random() * total;
  let chosen = options[options.length - 1];
  for (const o of options) {
    if (r < o.weight) {
      chosen = o;
      break;
    }
    r -= o.weight;
  }
  const kindMoves = new Set(chosen.moves);
  const natural = usable.map((l) => l.move).filter((m) => kindMoves.has(m));
  return { move: pick(natural.length ? natural : chosen.moves, random), slipped: true, slipKind: chosen.id };
}
