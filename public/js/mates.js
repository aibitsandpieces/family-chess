// Checkmate practice (Phase 2c): queen and king, rook and king, and two rooks against a lone
// king, from a few start positions, the engine defending. Plain code (chess.js) says when it is
// checkmate and warns before a move that would be stalemate. Never called "drills" on screen.
import { Chess } from "../vendor/chess.js@1.4.0/dist/esm/chess.js";
import { moveOf, uciOf } from "./patterns.js";
import { searchLevel } from "./review.js";

export const DRILLS_KEY = "family-chess:drills";
export const DRILLS_VERSION = 1;
export const MATE_SETTINGS = {
  defenceMs: 300, // the defending king's search, as a node count (searchLevel)
  minReplyMs: 400, // the reply never comes sooner than this
};

// The player is always White, the computer a lone black king. Each start position: no check, not
// stalemate, and no white piece the king can take at once (test/unit/mates.test.mjs checks).
export const DRILLS = {
  kq: [
    "8/8/8/4k3/8/8/8/3QK3 w - - 0 1",
    "8/8/3k4/8/8/8/6Q1/6K1 w - - 0 1",
    "8/8/8/8/4k3/8/Q7/K7 w - - 0 1",
  ],
  kr: [
    "8/8/8/4k3/8/8/8/R3K3 w - - 0 1",
    "8/8/3k4/8/8/8/8/5RK1 w - - 0 1",
    "8/8/8/3k4/8/8/7R/7K w - - 0 1",
  ],
  rr: [
    "8/8/8/4k3/8/8/8/R3K2R w - - 0 1",
    "8/8/3k4/8/8/8/8/1R2K1R1 w - - 0 1",
    "8/8/8/8/3k4/8/R7/R3K3 w - - 0 1",
  ],
};
export const DRILL_IDS = Object.keys(DRILLS);

// True when the move would leave the defending king with no legal move while not in check.
export function wouldStalemate(fen, uci) {
  const chess = new Chess(fen);
  try {
    chess.move(moveOf(uci));
  } catch {
    return false;
  }
  return chess.isStalemate();
}

const whitePieces = (chess) => chess.board().flat().filter((sq) => sq && sq.color === "w").length;

// How the drill stands: "playing", "won" (checkmate), "stalemate", "lost" (the king took one of
// the player's pieces: given the start position, this ends it, not won, even with two rooks where
// one is left), "nomate" (mate is no longer possible), or "draw" (fifty-move rule or threefold
// repetition).
export function drillState(chess, startFen = null) {
  if (chess.isCheckmate()) return "won";
  if (chess.isStalemate()) return "stalemate";
  if (startFen && whitePieces(chess) < whitePieces(new Chess(startFen))) return "lost";
  if (chess.isInsufficientMaterial()) return "nomate";
  if (chess.isDraw() || chess.isThreefoldRepetition()) return "draw";
  return "playing";
}

// The defending king's move: the engine's best at full strength (node-limited, clean memory), so
// it runs from mate for as long as it can and the same position always gets the same reply.
export async function defendingMove(engine, fen) {
  await engine.newGame?.();
  const r = await engine.search(fen, searchLevel(1, MATE_SETTINGS.defenceMs));
  const best = (r.lines.find((l) => l.multipv === 1) ?? r.lines[0])?.move ?? r.bestMove;
  const legal = new Chess(fen).moves({ verbose: true }).map(uciOf);
  if (!legal.includes(best)) throw new Error("no-defence");
  return best;
}

// ---- Saved record: wins per drill and the next start position ----

const exactKeys = (o, keys) => o && typeof o === "object" && !Array.isArray(o)
  && Object.keys(o).length === keys.length && keys.every((k) => Object.hasOwn(o, k));
const count = (x) => Number.isInteger(x) && x >= 0 && x <= 1e6;

export const emptyDrillRecord = () => ({
  version: DRILLS_VERSION,
  won: Object.fromEntries(DRILL_IDS.map((d) => [d, 0])),
  next: Object.fromEntries(DRILL_IDS.map((d) => [d, 0])),
});

export function validDrillRecord(data) {
  if (!exactKeys(data, ["version", "won", "next"]) || data.version !== DRILLS_VERSION) return null;
  if (!exactKeys(data.won, DRILL_IDS) || !DRILL_IDS.every((d) => count(data.won[d]))) return null;
  if (!exactKeys(data.next, DRILL_IDS) || !DRILL_IDS.every((d) => Number.isInteger(data.next[d]) && data.next[d] >= 0 && data.next[d] < DRILLS[d].length)) return null;
  return data;
}

// The start position for a drill now, and the record with the following one remembered.
export function takeStart(record, drill) {
  const fen = DRILLS[drill][record.next[drill]];
  return { fen, record: { ...record, next: { ...record.next, [drill]: (record.next[drill] + 1) % DRILLS[drill].length } } };
}

export function markWon(record, drill) {
  return { ...record, won: { ...record.won, [drill]: record.won[drill] + 1 } };
}
