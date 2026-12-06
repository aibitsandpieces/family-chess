// The pattern finder's plain-code checks. No engine here: review.js asks the engine to confirm
// every pattern these functions find, and drops any pattern the engine does not confirm.
import { Chess } from "../vendor/chess.js@1.4.0/dist/esm/chess.js";
import { START_FEN } from "./game.js";

// Piece values in points (the same values as the greedy test bot).
export const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

export const uciOf = (m) => m.from + m.to + (m.promotion ?? "");
export const moveOf = (uci) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });

// The same position with the other side to move (en passant cleared, so the FEN stays valid).
export function withTurn(fen, turn) {
  const f = fen.split(" ");
  f[1] = turn;
  f[3] = "-";
  return f.join(" ");
}

// The coach's "pass": the same position with the other side to move, as if the side to move
// had passed, so the coach can ask what the opponent threatens. Returns null when that position
// would not be legal: the side to move is in check (passing would leave its king in check).
// En passant is cleared (the double pawn push is no longer the last move), castling rights stay
// exactly as they are, and the move counters follow the new side to move.
export function passPosition(fen) {
  let chess;
  try {
    chess = new Chess(fen);
  } catch {
    return null;
  }
  if (chess.inCheck()) return null;
  const f = fen.split(" ");
  const turn = f[1];
  f[1] = turn === "w" ? "b" : "w";
  f[3] = "-";
  if (turn === "b") f[5] = String(Number(f[5]) + 1);
  const out = f.join(" ");
  try {
    const check = new Chess(out);
    // the side that passed must not be in check; the side now to move may be
    if (check.fen() !== out) return null;
  } catch {
    return null;
  }
  return out;
}

// Material for colour ("w" or "b") minus the other side's material, in points.
export function materialBalance(chess, colour) {
  let sum = 0;
  for (const row of chess.board()) {
    for (const sq of row) if (sq) sum += sq.color === colour ? VALUE[sq.type] : -VALUE[sq.type];
  }
  return sum;
}

// Order for choosing who captures: least valuable first, the king last.
const ORDER = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

// Only the side to move's pieces that attack the square can capture there, so only their legal
// moves are looked at (chess.js lists attackers in the same board order as its full move list,
// so the same capture is chosen as from the full list; much faster, which the coach needs).
function cheapestCaptureOn(chess, square) {
  let best = null;
  for (const from of chess.attackers(square)) {
    for (const m of chess.moves({ square: from, verbose: true })) {
      if (m.to !== square || !m.captured || m.flags.includes("e")) continue;
      if (m.promotion && m.promotion !== "q") continue;
      if (!best || ORDER[m.piece] < ORDER[best.piece]) best = m;
    }
  }
  return best;
}

// Static exchange on one square: what the side to move gains, in points, by starting (or not
// starting) a capture sequence there, always capturing with its least valuable piece.
// Only legal moves count, so a pinned piece does not capture. Returns at least 0.
export function exchangeGain(chess, square) {
  const capture = cheapestCaptureOn(chess, square);
  if (!capture) return 0;
  chess.move(capture);
  const reply = exchangeGain(chess, square);
  chess.undo();
  return Math.max(0, VALUE[capture.captured] - reply);
}

// What one capture move gains, in points, once the exchange on its square plays out.
export function captureGain(chess, move) {
  const m = chess.move(move);
  const reply = exchangeGain(chess, m.to);
  chess.undo();
  return (m.captured ? VALUE[m.captured] : 0) - reply;
}

// The opponent's cheapest capture on a square (who would take), or null.
export function attackerOn(chess, square) {
  return cheapestCaptureOn(chess, square);
}

// (a) Pieces of colour that the side to move (the opponent) can win on their square,
// with net gain at least minGain. Kings are left out. Most valuable loss first.
// Results of the slower plain-code checks, remembered by position (they depend on nothing else),
// because the coach and the lesson ask about the same positions several times.
const remembered = new Map();
function remember(key, work) {
  if (remembered.has(key)) return remembered.get(key);
  const value = work();
  if (remembered.size > 4000) remembered.clear();
  remembered.set(key, value);
  return value;
}

export function loosePieces(fen, colour, minGain = 3) {
  const found = remember(`loose|${fen}|${colour}|${minGain}`, () => findLoosePieces(fen, colour, minGain));
  return found.map((l) => ({ ...l }));
}

function findLoosePieces(fen, colour, minGain) {
  const chess = new Chess(fen);
  if (chess.turn() === colour) return []; // asked after colour has moved: the opponent is to move
  const found = [];
  for (const row of chess.board()) {
    for (const sq of row) {
      if (!sq || sq.color !== colour || sq.type === "k") continue;
      const gain = exchangeGain(chess, sq.square);
      if (gain >= minGain) {
        const attacker = attackerOn(chess, sq.square);
        found.push({ square: sq.square, piece: sq.type, gain, attacker: attacker.piece, attackerSquare: attacker.from });
      }
    }
  }
  return found.sort((x, y) => y.gain - x.gain || VALUE[y.piece] - VALUE[x.piece]);
}

// (b) Captures for the side to move of a piece worth at least minValue that win at least
// minGain points once the exchange plays out. Biggest gain first.
export function freeCaptures(fen, minValue = 3, minGain = 3) {
  const chess = new Chess(fen);
  const found = [];
  for (const m of chess.moves({ verbose: true })) {
    if (!m.captured || VALUE[m.captured] < minValue || (m.promotion && m.promotion !== "q")) continue;
    const gain = captureGain(chess, m);
    if (gain >= minGain) found.push({ move: uciOf(m), piece: m.piece, from: m.from, square: m.to, captured: m.captured, gain });
  }
  return found.sort((x, y) => y.gain - x.gain);
}

// (c) A move that checkmates at once, or null.
export function mateInOne(chess) {
  for (const m of chess.moves({ verbose: true })) {
    chess.move(m);
    const mate = chess.isCheckmate();
    chess.undo();
    if (mate) return uciOf(m);
  }
  return null;
}

// (c) True when the move forces mate next move: it is not mate itself, and every reply
// allows a mate in one. Proved by trying every reply.
export function forcesMateInTwo(fen, uci) {
  const chess = new Chess(fen);
  try {
    chess.move(moveOf(uci));
  } catch {
    return false;
  }
  if (chess.isGameOver()) return false;
  for (const reply of chess.moves({ verbose: true })) {
    chess.move(reply);
    const mate = mateInOne(chess);
    chess.undo();
    if (!mate) return false;
  }
  return true;
}

// What the side to move can still win with captures alone (a small capture search: each side
// may also stop capturing). Used to finish an engine line that was cut short.
// Every capture the side to move can make (en passant included), found through the attackers of
// each enemy piece: the same moves as the full move list's captures, much faster.
export function captureMoves(chess) {
  const them = chess.turn() === "w" ? "b" : "w";
  const out = [];
  const movesFrom = new Map(); // each attacking piece's legal moves, made once
  for (const row of chess.board()) {
    for (const sq of row) {
      if (!sq || sq.color !== them || sq.type === "k") continue;
      for (const from of chess.attackers(sq.square)) {
        if (!movesFrom.has(from)) movesFrom.set(from, chess.moves({ square: from, verbose: true }));
        for (const m of movesFrom.get(from)) if (m.to === sq.square && m.captured) out.push(m);
      }
    }
  }
  if (chess.fen().split(" ")[3] !== "-") {
    for (const m of chess.moves({ piece: "p", verbose: true })) if (m.flags.includes("e")) out.push(m);
  }
  return out;
}

export function captureSearch(chess, depth = 2) {
  if (depth === 0) return 0;
  return remember(`capture|${chess.fen()}|${depth}`, () => searchCaptures(chess, depth));
}

function searchCaptures(chess, depth) {
  let best = 0;
  for (const m of captureMoves(chess)) {
    if (!m.captured) continue;
    if (m.promotion && m.promotion !== "q") continue;
    chess.move(m);
    const gain = VALUE[m.captured] + (m.promotion ? VALUE.q - VALUE.p : 0) - captureSearch(chess, depth - 1);
    chess.undo();
    if (gain > best) best = gain;
  }
  return best;
}

// Material outcome of a line: replay up to `plies` half-moves (carried on while the last move
// was a capture, up to `maxPlies`), then add what the side to move can still win by captures
// (engine lines found in a short time are sometimes cut short in the middle of an exchange).
// Returns colour's balance change in points.
export function lineOutcome(fen, line, colour, plies = 6, maxPlies = 10) {
  const chess = new Chess(fen);
  const start = materialBalance(chess, colour);
  let played = 0;
  for (const uci of line) {
    if (played >= maxPlies) break;
    if (played >= plies) {
      const last = chess.history({ verbose: true }).at(-1);
      if (!last || !last.captured) break;
    }
    try {
      chess.move(moveOf(uci));
    } catch {
      break;
    }
    played++;
  }
  const rest = chess.isGameOver() ? 0 : captureSearch(chess);
  return materialBalance(chess, colour) - start + (chess.turn() === colour ? rest : -rest);
}

// Follows one piece through an engine line and says whether the line wins it.
// fen: the position the line starts from; line: moves in UCI form; square: where the piece
// stands in `fen` (the piece is followed if it moves). Looks at most `plies` half-moves.
// Returns null when the piece is not taken, otherwise { piece, square, capturer, capturerFrom,
// net, forPiece }: net is the piece's value less what the line's first move captured, less what the
// piece itself captured on its way, and less a recapture on that square straight after; forPiece
// is what was got back straight after (or null).
export function pieceTakenInLine(fen, line, square, plies = 8) {
  const chess = new Chess(fen);
  const target = chess.get(square);
  if (!target || target.type === "k") return null;
  let at = square;
  let firstCapture = null;
  let takenByPiece = 0; // what the followed piece itself captured on its way (for example a queen swap)
  for (let i = 0; i < Math.min(plies, line.length); i++) {
    let move;
    try {
      move = chess.move(moveOf(line[i]));
    } catch {
      return null;
    }
    const byPiece = move.color === target.color && move.from === at;
    if (i === 0 && move.captured && !byPiece) firstCapture = move.captured;
    if (byPiece) {
      if (move.captured) takenByPiece += VALUE[move.captured];
      at = move.to;
      continue;
    }
    if (move.color !== target.color && move.to === at && move.captured === target.type) {
      let back = null;
      const next = line[i + 1];
      if (next) {
        try {
          const r = chess.move(moveOf(next));
          if (r.to === at && r.captured) back = r.captured;
        } catch {
          // a broken line ends here
        }
      }
      const got = back ?? firstCapture;
      const net = VALUE[target.type] - (back ? VALUE[back] : 0) - (firstCapture ? VALUE[firstCapture] : 0) - takenByPiece;
      return { piece: target.type, square: at, capturer: move.piece, capturerFrom: move.from, net, forPiece: got };
    }
  }
  return null;
}

// ---- (d) opening principles ----

const HOME = {
  w: { n: ["b1", "g1"], b: ["c1", "f1"], king: "e1" },
  b: { n: ["b8", "g8"], b: ["c8", "f8"], king: "e8" },
};

export const RULES = ["queenEarly", "samePiece", "kingCentre", "centrePawn"];

export function minorsAtHome(chess, colour) {
  let n = 0;
  for (const type of ["n", "b"]) {
    for (const sq of HOME[colour][type]) {
      const p = chess.get(sq);
      if (p && p.color === colour && p.type === type) n++;
    }
  }
  return n;
}

export function isCastle(m) {
  return m.flags.includes("k") || m.flags.includes("q");
}

const isCentrePawnMove = (m) => m.piece === "p" && (m.from[0] === "d" || m.from[0] === "e");

// True when the piece on `square` could be won by the opponent (attacked by a pawn,
// or a static exchange gain above 0), judged with the opponent to move.
function pieceUnderAttack(fen, square, colour) {
  const chess = new Chess(withTurn(fen, colour === "w" ? "b" : "w"));
  if (exchangeGain(chess, square) > 0) return true;
  return chess.moves({ verbose: true }).some((m) => m.to === square && m.piece === "p");
}

// Whether `move` (verbose, not yet played) breaks `rule` in the position `chess`.
// ctx: { moveNumber (the player's own move number), movedOnce (squares of the player's
// knights and bishops that have moved exactly once), lastOpponentMove }.
export function breaksRule(rule, chess, move, ctx) {
  const colour = chess.turn();
  if (rule === "queenEarly") {
    if (move.piece !== "q" || ctx.moveNumber > 6) return false;
    if (4 - minorsAtHome(chess, colour) >= 2) return false; // two or more have left home
    if (chess.inCheck()) return false;
    if (move.captured && VALUE[move.captured] >= 3) return false;
    if (move.captured && ctx.lastOpponentMove?.captured && ctx.lastOpponentMove.to === move.to) return false;
    return true;
  }
  if (rule === "samePiece") {
    if (!["n", "b"].includes(move.piece) || ctx.moveNumber > 10) return false;
    if (!ctx.movedOnce.has(move.from)) return false;
    if (minorsAtHome(chess, colour) < 2) return false;
    if (chess.inCheck() || move.captured) return false;
    if (pieceUnderAttack(chess.fen(), move.from, colour)) return false;
    return true;
  }
  if (rule === "centrePawn") return !isCentrePawnMove(move);
  if (rule === "kingCentre") return !isCastle(move);
  return false;
}

// Replays a game and calls visit(step) for each of the player's moves, with
// { ply, move, chess (before the move), legal, ctx }.
function replayPlayerMoves(startFen, moves, colour, visit) {
  const chess = new Chess(startFen);
  const movedOnce = new Set();
  const movedTwice = new Set();
  let moveNumber = 0;
  let lastOpponentMove = null;
  for (let ply = 0; ply < moves.length; ply++) {
    const legal = chess.moves({ verbose: true });
    const move = legal.find((m) => uciOf(m) === moves[ply]);
    if (!move) return;
    if (chess.turn() === colour) {
      moveNumber++;
      if (visit({ ply, move, chess, legal, ctx: { moveNumber, movedOnce, lastOpponentMove } }) === false) return;
      if (["n", "b"].includes(move.piece)) {
        if (movedOnce.has(move.from)) {
          movedOnce.delete(move.from);
          movedTwice.add(move.to);
        } else if (movedTwice.has(move.from)) {
          movedTwice.delete(move.from);
          movedTwice.add(move.to);
        } else movedOnce.add(move.to);
      }
    } else {
      movedOnce.delete(move.to); // a captured piece is no longer tracked
      movedTwice.delete(move.to);
      lastOpponentMove = move;
    }
    chess.move(move);
  }
}

// The context breaksRule needs for the player's move at `ply`.
export function ruleContext(startFen, moves, colour, ply) {
  let found = null;
  replayPlayerMoves(startFen, moves, colour, (step) => {
    if (step.ply === ply) {
      found = { moveNumber: step.ctx.moveNumber, movedOnce: new Set(step.ctx.movedOnce), lastOpponentMove: step.ctx.lastOpponentMove };
      return false;
    }
    return true;
  });
  return found;
}

// Plain-code opening checks over a whole game, only for games from the standard start.
// Returns every break found, in order: { rule, ply, moveNumber }. review.js confirms each
// with the engine and keeps the first confirmed break of each rule.
//  queenEarly: queen moved in moves 1 to 6 while fewer than two knights and bishops have left
//    home (not when capturing a piece worth 3 or more, recapturing, or answering check).
//  samePiece: a knight or bishop makes its second move in moves 1 to 10 while two or more
//    knights and bishops are still at home (not a capture, not answering check, not when the
//    piece was attacked).
//  kingCentre: after move 10 the player never castled and the king is still at home, though
//    castling was legal before one of moves 6 to 10; the moment is the last such move.
//  centrePawn: none of moves 1 to 3 moves the d-pawn or the e-pawn; the moment is move 3.
export function openingCandidates(startFen, moves, colour) {
  if (startFen !== START_FEN) return [];
  const out = [];
  let castled = false;
  let centrePawnMoved = false;
  let lastCastleChance = null;
  replayPlayerMoves(startFen, moves, colour, ({ ply, move, chess, legal, ctx }) => {
    const n = ctx.moveNumber;
    if (n > 10) return false;
    if (breaksRule("queenEarly", chess, move, ctx)) out.push({ rule: "queenEarly", ply, moveNumber: n });
    if (breaksRule("samePiece", chess, move, ctx)) out.push({ rule: "samePiece", ply, moveNumber: n });
    if (isCentrePawnMove(move)) centrePawnMoved = true;
    if (n === 3 && !centrePawnMoved) out.push({ rule: "centrePawn", ply, moveNumber: n });
    if (isCastle(move)) castled = true;
    else if (n >= 6 && !castled && legal.some(isCastle)) lastCastleChance = { ply, moveNumber: n };
    if (n === 10 && !castled && lastCastleChance) {
      const after = new Chess(chess.fen());
      after.move(move);
      const king = after.get(HOME[colour].king);
      if (king && king.type === "k" && king.color === colour) out.push({ rule: "kingCentre", ...lastCastleChance });
    }
    return true;
  });
  return out.sort((x, y) => x.ply - y.ply);
}

// Does a candidate alternative move keep the rule? (Castling is the only move that keeps
// kingCentre, and only a d-pawn or e-pawn move keeps centrePawn.)
export function keepsRule(rule, fen, uci, ctx) {
  const chess = new Chess(fen);
  const move = chess.moves({ verbose: true }).find((m) => uciOf(m) === uci);
  if (!move) return false;
  return !breaksRule(rule, chess, move, ctx);
}

// Moves that keep kingCentre or centrePawn, searched one by one when none of the engine's
// candidates keeps the rule.
export function ruleKeepingMoves(rule, fen) {
  const legal = new Chess(fen).moves({ verbose: true });
  if (rule === "kingCentre") return legal.filter(isCastle).map(uciOf);
  if (rule === "centrePawn") return legal.filter(isCentrePawnMove).map(uciOf);
  return [];
}
