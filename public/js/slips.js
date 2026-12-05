// Human-style slips for the Beginner level, in plain code. Each slip kind looks at the
// position (a chess.js game with the computer to move) and returns the moves that make that
// kind of mistake, in UCI form, or [] when the kind does not apply here.
// choose-move.js picks a kind among those that apply; a slip never falls back to a random
// legal move.
import { Chess } from "../vendor/chess.js@1.4.0/dist/esm/chess.js";
import { captureGain, exchangeGain, uciOf, withTurn } from "./patterns.js";

const other = (colour) => (colour === "w" ? "b" : "w");

// Squares of colour's pieces (not the king) that the opponent could win now (gain of 1 or more),
// judged in `fen` with the opponent to move.
function threatenedSquares(fen, colour) {
  const chess = new Chess(withTurn(fen, other(colour)));
  const out = new Set();
  for (const row of chess.board()) {
    for (const sq of row) {
      if (sq && sq.color === colour && sq.type !== "k" && exchangeGain(chess, sq.square) >= 1) out.add(sq.square);
    }
  }
  return out;
}

function stillThreatened(chess, square, colour) {
  const p = chess.get(square);
  if (!p || p.color !== colour) return false;
  const view = new Chess(withTurn(chess.fen(), other(colour)));
  return exchangeGain(view, square) >= 1;
}

// 1. Overlooking the threat made by the opponent's last move: that move newly lets the opponent
// win one of our pieces, and the slip leaves the piece there, still able to be won.
export function overlookThreat(chess) {
  const last = chess.history({ verbose: true }).at(-1);
  if (!last) return [];
  const me = chess.turn();
  const now = threatenedSquares(chess.fen(), me);
  if (now.size === 0) return [];
  const before = new Chess(last.before);
  const already = threatenedSquares(before.fen(), me);
  const fresh = [...now].filter((sq) => !already.has(sq));
  if (fresh.length === 0) return [];
  const out = [];
  for (const m of chess.moves({ verbose: true })) {
    chess.move(m);
    const ignored = fresh.some((sq) => stillThreatened(chess, sq, me));
    chess.undo();
    if (ignored) out.push(uciOf(m));
  }
  return out;
}

// 2. Missing an available capture: a capture that wins material is there, and the slip plays
// a move that captures nothing.
export function missCapture(chess) {
  const moves = chess.moves({ verbose: true });
  const winning = moves.some((m) => m.captured && captureGain(chess, m) >= 1);
  if (!winning) return [];
  return moves.filter((m) => !m.captured).map(uciOf);
}

// 3. Moving a piece to a square where it can be taken: after the move the opponent can win
// that piece (gain of 1 or more). Moves that give checkmate are left out. (A king move is never
// one of these: the rules never let a king stand where it can be taken.)
export function hangPiece(chess) {
  const out = [];
  for (const m of chess.moves({ verbose: true })) {
    chess.move(m);
    const mate = chess.isCheckmate();
    const gain = mate ? 0 : exchangeGain(chess, m.to);
    chess.undo();
    if (gain >= 1) out.push(uciOf(m));
  }
  return out;
}

export const SLIP_KINDS = { overlookThreat, missCapture, hangPiece };
export const SLIP_KIND_IDS = Object.keys(SLIP_KINDS);
