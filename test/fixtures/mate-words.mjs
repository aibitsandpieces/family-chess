// Phase 2g: hand-built positions for the owner's wording fixes (a capture, a promotion, both and en
// passant, in mate in one and mate in two; castling added after the fresh review), each proved by plain code in test/unit/mate-words.test.mjs,
// and the words the lesson and a practice card must show. Used by the unit and browser tests.
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { forcesMateInTwo, uciOf } from "../../public/js/patterns.js";
import { isMateMove } from "../../public/js/review.js";

export const WORD_FIXTURES = [
  // mate in one
  { id: "m1-capture", fen: "r5k1/5ppp/8/8/8/8/8/R5K1 w - - 0 30", better: "a1a8", mateIn: 1, words: "Your rook could have taken the rook on a8 and given checkmate at once." },
  { id: "m1-promote", fen: "k7/2P5/1K6/8/8/8/8/8 w - - 0 50", better: "c7c8q", mateIn: 1, words: "Your pawn could have moved from c7 to c8, become a queen and given checkmate at once." },
  { id: "m1-capture-promote", fen: "k1r5/1P6/1K6/8/8/8/8/8 w - - 0 50", better: "b7c8q", mateIn: 1, words: "Your pawn could have taken the rook on c8, become a queen and given checkmate at once." },
  { id: "m1-en-passant", fen: "3rkr2/5p2/1N6/3pP3/8/8/8/4R1K1 w - d6 0 2", better: "e5d6", mateIn: 1, words: "Your pawn could have taken the pawn on d5 en passant, landing on d6, and given checkmate at once." },
  { id: "m1-castle", fen: "8/8/8/8/8/1Q6/8/k3K2R w K - 0 1", better: "e1g1", mateIn: 1, words: "You could have castled, moving your king from e1 to g1, and given checkmate at once." },
  { id: "m1-plain", fen: "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 30", better: "a1a8", mateIn: 1, words: "Your rook could have moved from a1 to a8 and given checkmate at once." },
  // mate in two
  { id: "m2-capture", fen: "R1b3k1/4pp2/3p2p1/2pP3p/2P1PP2/2Q2B1P/5qPK/1r6 w - - 0 28", better: "a8c8", mateIn: 2, words: "After your rook takes the bishop on c8, whatever the computer replies, you can give checkmate on your next move." },
  { id: "m2-capture-promote", fen: "k1r5/1P6/2K5/8/8/8/8/7R w - - 0 50", better: "b7c8q", mateIn: 2, words: "After your pawn takes the rook on c8 and becomes a queen, whatever the computer replies, you can give checkmate on your next move." },
  { id: "m2-en-passant", fen: "3rkr2/5p2/8/3pP3/8/8/8/2Q1R1K1 w - d6 0 2", better: "e5d6", mateIn: 2, words: "After your pawn takes the pawn on d5 en passant and lands on d6, whatever the computer replies, you can give checkmate on your next move." },
  { id: "m2-castle", fen: "8/8/1Q6/8/8/8/k7/4K2R w K - 0 1", better: "e1g1", mateIn: 2, words: "After you castle, moving your king from e1 to g1, whatever the computer replies, you can give checkmate on your next move." },
  { id: "m2-plain", fen: "k7/8/2K5/8/8/8/8/7R w - - 0 1", better: "c6b6", mateIn: 2, words: "After your king goes from c6 to b6, whatever the computer replies, you can give checkmate on your next move." },
];

// A mate moment as the lesson saves it, with a played move that is not a mate.
export function moment(f) {
  const chess = new Chess(f.fen);
  const played = chess.moves({ verbose: true }).map(uciOf).find((u) => u.length === 4 && u !== f.better && !isMateMove(f.fen, u) && !forcesMateInTwo(f.fen, u));
  return {
    type: "mate", ply: 40, moveNumber: 21, fenBefore: f.fen, played, playedPiece: chess.get(played.slice(0, 2)).type, better: f.better,
    betterPiece: chess.get(f.better.slice(0, 2)).type, betterScore: 9998, betterOutcome: 0, points: 100, mateIn: f.mateIn,
  };
}

