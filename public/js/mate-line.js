// Phase 2e: the whole line of a mate in two, in plain code (chess.js) and one engine search.
// After the first move, the computer's reply is the engine's best (one node-limited search from a
// clean memory, so the same position always gives the same reply), or a fixed fallback (the first
// legal reply in sorted UCI order) when the engine cannot be asked. Plain code checks that a
// checkmate exists after the reply. No drawing and no engine search changes how the computer plays.
// Every word comes from review-text.js.
import { Chess } from "../vendor/chess.js@1.4.0/dist/esm/chess.js";
import { forcesMateInTwo, mateInOne, moveOf, uciOf } from "./patterns.js";
import { ANALYSIS, isMateMove, searchLevel } from "./review.js";
import { MATE_LINE, PIECE_NAME, fill } from "./review-text.js";

// The position after a move.
export function fenAfter(fen, uci) {
  const chess = new Chess(fen);
  chess.move(moveOf(uci));
  return chess.fen();
}

const legalUcis = (fen) => new Chess(fen).moves({ verbose: true }).map(uciOf).sort();

// True when, after the reply, the side to move has a checkmate.
export function mateAfter(fen, reply) {
  const chess = new Chess(fen);
  try {
    chess.move(moveOf(reply));
  } catch {
    return false;
  }
  return mateInOne(chess) !== null;
}

// The fixed fallback reply: the first legal reply in sorted UCI order after which a checkmate
// exists (after a proved first move every reply allows one).
export function fallbackReply(fen) {
  const legal = legalUcis(fen);
  return legal.find((uci) => mateAfter(fen, uci)) ?? legal[0] ?? null;
}

// The computer's reply after the first move: { reply, by } with by "engine" or "fallback".
// engine may be null (it has failed); a search that fails, times out or gives a move that is not
// legal, or after which plain code finds no checkmate, gives the fallback.
export async function chooseDefence(engine, fen) {
  if (engine) {
    try {
      await engine.newGame?.();
      const result = await engine.search(fen, searchLevel(1, ANALYSIS.defenceMs));
      const line = result.lines.find((l) => l.multipv === 1) ?? result.lines[0];
      const move = line?.move;
      if (move && legalUcis(fen).includes(move) && mateAfter(fen, move)) return { reply: move, by: "engine" };
    } catch {
      // the engine stopped working or ran out of time: the fallback below
    }
  }
  return { reply: fallbackReply(fen), by: "fallback" };
}

// Every checkmating move in the position, in sorted UCI order.
export function matingMoves(fen) {
  return legalUcis(fen).filter((uci) => isMateMove(fen, uci));
}

// The checkmate shown as the answer: { move, skip } or null when there is none. A move that is
// not a promotion, or promotes to a queen, comes first (the board always promotes to a queen);
// when only an underpromotion mates, skip is true: the player cannot enter it, so it is shown.
export function answerMate(fen) {
  const mates = matingMoves(fen);
  const enterable = mates.find((uci) => uci.length === 4 || uci[4] === "q");
  if (enterable) return { move: enterable, skip: false };
  return mates.length ? { move: mates[0], skip: true } : null;
}

// Which first move the second half starts from (agreed at the clarify gate, Q8): the player's own
// right try when plain code proves it forces mate in two, otherwise the moment's better move.
// { first, switched } where switched says the board leaves the player's own try for the better move.
export function firstMoveFor(fenBefore, better, tried) {
  if (!tried || tried === better) return { first: better, switched: false };
  if (forcesMateInTwo(fenBefore, tried)) return { first: tried, switched: false };
  return { first: better, switched: true };
}

// The whole line: the four positions and three moves, or null when it cannot be made.
export function makeLine(fenBefore, first, reply, mate) {
  try {
    const fens = [fenBefore];
    for (const uci of [first, reply, mate]) fens.push(fenAfter(fens.at(-1), uci));
    if (!new Chess(fens[3]).isCheckmate()) return null;
    return { fens, moves: [first, reply, mate] };
  } catch {
    return null;
  }
}

// ---- Words ----

// The facts of a move, and its kind: castle, enPassant, capturePromote, promote, capture or plain.
function moveFacts(fen, uci) {
  const chess = new Chess(fen);
  const m = chess.move(moveOf(uci));
  const enPassant = m.flags.includes("e");
  const kind = m.flags.includes("k") || m.flags.includes("q") ? "castle"
    : enPassant ? "enPassant"
      : m.promotion ? (m.captured ? "capturePromote" : "promote")
        : m.captured ? "capture" : "plain";
  return {
    kind, piece: PIECE_NAME[m.piece], from: m.from, to: m.to,
    captured: m.captured ? PIECE_NAME[m.captured] : null,
    promo: m.promotion ? PIECE_NAME[m.promotion] : null,
    square: enPassant ? `${m.to[0]}${m.from[1]}` : null, // where the pawn taken by en passant stood
    check: chess.inCheck(),
  };
}

// The template for a move of each kind, for each part of the line (all in review-text.js).
const FORMS = {
  first: { plain: "first", capture: "firstCapture", castle: "firstCastle", promote: "firstPromote", capturePromote: "firstCapturePromote", enPassant: "firstEnPassant" },
  switch: { plain: "switchNote", capture: "switchCapture", castle: "switchCastle", promote: "switchPromote", capturePromote: "switchCapturePromote", enPassant: "switchEnPassant" },
  reply: { plain: "reply", capture: "replyCapture", castle: "replyCastle", promote: "replyPromote", capturePromote: "replyCapturePromote", enPassant: "replyEnPassant" },
  mate: { plain: "mate", capture: "mateCapture", castle: "mateCastle", promote: "matePromote", capturePromote: "mateCapturePromote", enPassant: "mateEnPassant" },
};
function sentence(part, fen, uci) {
  const f = moveFacts(fen, uci);
  return { text: fill(MATE_LINE[FORMS[part][f.kind]], f), check: f.check };
}

// The computer's reply.
export const replySentence = (fen, uci) => sentence("reply", fen, uci).text;

// The mating move, in two short sentences.
export const mateSentence = (fen, uci) => sentence("mate", fen, uci).text;

// The first move, in the replay.
export function firstSentence(fen, uci) {
  const { text, check } = sentence("first", fen, uci);
  return check ? `${text} ${MATE_LINE.check}` : text;
}

// Said before the board leaves the player's own right try for the moment's better move.
export const switchSentence = (fen, uci) => sentence("switch", fen, uci).text;

// The sentence for each step of the replay (1: the first move, 2: the reply, 3: the mate).
export function stepSentence(line, step) {
  if (step === 1) return firstSentence(line.fens[0], line.moves[0]);
  if (step === 2) return replySentence(line.fens[1], line.moves[1]);
  return mateSentence(line.fens[2], line.moves[2]);
}
