// The "Before you move" checklist's facts (Phase 2d), worked out in plain code from the position
// alone: never the engine, never a judgement of which move is best. This file holds no words; the
// checklist screen turns these facts into sentences from review-text.js.
//
// One meaning of "attacks" is used everywhere: a piece attacks a square when it could legally take
// on that square on its side's turn (a piece pinned to its own king does not attack where it cannot
// go). Lists come in a fixed order: king, queen, rook, bishop, knight, pawn, then by square from a1
// along the first rank to h1, then the second rank, and so on to h8.
import { Chess } from "../vendor/chess.js@1.4.0/dist/esm/chess.js";

export const STEP_IDS = ["move", "attacked", "checks", "captures", "threats", "safe"];
export const STEPS_WITH_SHOW_ME = 5; // steps 1 to 5 have Show me; step 6 has none

const PIECE_ORDER = { k: 0, q: 1, r: 2, b: 3, n: 4, p: 5 };
const PROMOTION_ORDER = { q: 0, r: 1, b: 2, n: 3 };
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const FILES = "abcdefgh";
const SQUARES = [];
for (let rank = 1; rank <= 8; rank++) for (const file of FILES) SQUARES.push(`${file}${rank}`);

const other = (c) => (c === "w" ? "b" : "w");
const squareIndex = (sq) => (Number(sq[1]) - 1) * 8 + FILES.indexOf(sq[0]);
const scratch = (fen) => new Chess(fen, { skipValidation: true });

export function bySquare(a, b) {
  return squareIndex(a) - squareIndex(b);
}

function byPieceThenSquare(a, b) {
  return PIECE_ORDER[a.piece] - PIECE_ORDER[b.piece] || bySquare(a.from ?? a.square, b.from ?? b.square)
    || (a.to && b.to ? bySquare(a.to, b.to) : 0) || (PROMOTION_ORDER[a.promotion] ?? -1) - (PROMOTION_ORDER[b.promotion] ?? -1);
}

function kingSquare(chess, colour) {
  return SQUARES.find((sq) => {
    const p = chess.get(sq);
    return p && p.type === "k" && p.color === colour;
  }) ?? null;
}

// True when the piece on `from` could legally take on `to` on its side's turn (whatever stands on
// `to`, except its own king): it reaches `to`, and its own king is not attacked afterwards.
export function legalAttack(fen, from, to) {
  if (from === to) return false;
  const chess = scratch(fen);
  const piece = chess.get(from);
  if (!piece) return false;
  const there = chess.get(to);
  if (there && there.type === "k" && there.color === piece.color) return false;
  if (!chess.attackers(to, piece.color).includes(from)) return false;
  chess.remove(from);
  chess.remove(to);
  chess.put({ type: piece.type, color: piece.color }, to);
  const king = piece.type === "k" ? to : kingSquare(chess, piece.color);
  return !king || !chess.isAttacked(king, other(piece.color));
}

// Every piece of `colour` that attacks `square`, in the fixed order.
export function attackersOf(fen, square, colour) {
  const chess = scratch(fen);
  return chess.attackers(square, colour)
    .filter((from) => legalAttack(fen, from, square))
    .map((from) => ({ square: from, piece: chess.get(from).type }))
    .sort(byPieceThenSquare)
    .map((a) => a.square);
}

// Every square the piece on `square` attacks (its own king's square left out), in square order.
export function attackedSquares(fen, square) {
  return SQUARES.filter((to) => legalAttack(fen, square, to));
}

// The position after `from` takes on `to` (whatever stood there is removed); the turn is left alone.
function afterTaking(fen, from, to) {
  const chess = scratch(fen);
  const piece = chess.get(from);
  chess.remove(from);
  chess.remove(to);
  // a pawn that takes on the last rank becomes a queen, as the board's promotion does by default
  const promotes = piece.type === "p" && (to[1] === "1" || to[1] === "8");
  chess.put({ type: promotes ? "q" : piece.type, color: piece.color }, to);
  return chess.fen();
}

// Step 1: what the computer's last move did. lastMove: chess.js's verbose move (or null).
export function theirMove(fen, lastMove) {
  if (!lastMove) return { none: true };
  const chess = scratch(fen);
  const castle = lastMove.flags.includes("k") ? "king" : lastMove.flags.includes("q") ? "queen" : null;
  const fact = {
    none: false,
    piece: lastMove.piece,
    from: lastMove.from,
    to: lastMove.to,
    promotion: lastMove.promotion ?? null,
    captured: lastMove.captured ?? null,
    capturedSquare: null,
    castle,
    rookFrom: null,
    rookTo: null,
    check: chess.inCheck(),
    movedSquares: [lastMove.to],
  };
  if (fact.captured) fact.capturedSquare = lastMove.flags.includes("e") ? `${lastMove.to[0]}${lastMove.from[1]}` : lastMove.to;
  if (castle) {
    const rank = lastMove.to[1];
    fact.rookFrom = `${castle === "king" ? "h" : "a"}${rank}`;
    fact.rookTo = `${castle === "king" ? "f" : "d"}${rank}`;
    fact.movedSquares = [lastMove.to, fact.rookTo];
  }
  const lit = new Set();
  for (const sq of fact.movedSquares) for (const t of attackedSquares(fen, sq)) lit.add(t);
  fact.attacks = [...lit].sort(bySquare);
  return fact;
}

// Step 2: which of my pieces are attacked, and by how many; how many could take back.
// Defended by: my pieces that could legally take back after the cheapest attacker takes.
export function attackedPieces(fen, colour) {
  const chess = scratch(fen);
  const me = colour[0];
  const king = kingSquare(chess, me);
  const check = Boolean(king) && chess.isAttacked(king, other(me));
  const items = [];
  for (const square of SQUARES) {
    const p = chess.get(square);
    if (!p || p.color !== me || p.type === "k") continue;
    const attackers = attackersOf(fen, square, other(me));
    if (attackers.length === 0) continue;
    const cheapest = [...attackers].sort((a, b) => VALUE[chess.get(a).type] - VALUE[chess.get(b).type] || 0)[0];
    const after = afterTaking(fen, cheapest, square);
    items.push({ square, piece: p.type, attackers, takenBy: cheapest, defenders: attackersOf(after, square, me) });
  }
  items.sort(byPieceThenSquare);
  return { check, king, checkers: check ? chess.attackers(king, other(me)).sort(bySquare) : [], items };
}

function legalMoves(fen) {
  return new Chess(fen).moves({ verbose: true });
}

const castleOf = (m) => (m.flags.includes("k") ? "king" : m.flags.includes("q") ? "queen" : null);

// Step 3: every legal move that gives check (which of them mates is never said).
export function checkingMoves(fen) {
  return legalMoves(fen)
    .filter((m) => m.san.includes("+") || m.san.includes("#"))
    .map((m) => ({ from: m.from, to: m.to, piece: m.piece, promotion: m.promotion ?? null, castle: castleOf(m) }))
    .sort(byPieceThenSquare);
}

// Step 4: every legal capture, what it takes, and how many of their pieces could take back on that
// square afterwards.
export function captures(fen) {
  return legalMoves(fen)
    .filter((m) => m.captured)
    .map((m) => {
      const enPassant = m.flags.includes("e");
      const after = m.after;
      return {
        from: m.from, to: m.to, piece: m.piece, captured: m.captured, promotion: m.promotion ?? null, enPassant,
        capturedSquare: enPassant ? `${m.to[0]}${m.from[1]}` : m.to,
        defenders: attackersOf(after, m.to, other(m.color)),
      };
    })
    .sort(byPieceThenSquare);
}

// Step 5: every legal move that takes nothing after which the piece moved attacks one of their
// pieces (not the king) that it did not attack before. A castling move counts for the king and for
// the rook. Pieces uncovered by the move ("discovered attacks") are not this step's facts.
export function threats(fen) {
  const out = [];
  for (const m of legalMoves(fen)) {
    if (m.captured) continue;
    const castle = castleOf(m);
    const movers = castle
      ? [[m.from, m.to], [`${castle === "king" ? "h" : "a"}${m.from[1]}`, `${castle === "king" ? "f" : "d"}${m.from[1]}`]]
      : [[m.from, m.to]];
    const after = m.after;
    const chess = scratch(after);
    for (const [from, to] of movers) {
      const targets = [];
      for (const sq of SQUARES) {
        const p = chess.get(sq);
        if (!p || p.color === m.color || p.type === "k") continue;
        if (legalAttack(after, to, sq) && !legalAttack(fen, from, sq)) targets.push({ square: sq, piece: p.type });
      }
      if (targets.length === 0) continue;
      targets.sort((a, b) => PIECE_ORDER[a.piece] - PIECE_ORDER[b.piece] || bySquare(a.square, b.square));
      out.push({
        from: m.from, to: m.to, piece: m.piece, promotion: m.promotion ?? null, castle,
        mover: to, moverPiece: chess.get(to).type, targets,
      });
    }
  }
  return out.sort(byPieceThenSquare);
}

// The squares each step lights on the board.
export function litSquares(step, facts) {
  const set = new Set();
  if (step === "move" && !facts.none) for (const s of [...facts.movedSquares, ...facts.attacks]) set.add(s);
  if (step === "attacked") {
    if (facts.check) set.add(facts.king);
    for (const i of facts.items) set.add(i.square);
  }
  if (step === "checks" || step === "captures") for (const m of facts) set.add(m.to);
  if (step === "captures") for (const m of facts) set.add(m.capturedSquare);
  if (step === "threats") for (const m of facts) set.add(m.mover);
  return [...set].sort(bySquare);
}

// All the facts for one step. fen: the position on the player's turn; colour: "white" or "black";
// lastMove: the computer's last move (chess.js verbose) or null.
export function stepFacts(step, { fen, colour, lastMove }) {
  switch (step) {
    case "move": return theirMove(fen, lastMove);
    case "attacked": return attackedPieces(fen, colour);
    case "checks": return checkingMoves(fen);
    case "captures": return captures(fen);
    case "threats": return threats(fen);
    default: return null;
  }
}
