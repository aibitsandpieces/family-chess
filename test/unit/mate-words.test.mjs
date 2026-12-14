// Phase 2g criterion 6b (the owner's three wording fixes, plain code): the mate-in-two explanation
// names a capture ("After your rook takes the bishop on c8, ..."), a capture with promotion and en
// passant; the mate-in-one words name a capture, the new piece of a promotion, both, and en passant;
// en passant reads "takes ... en passant" everywhere in the mate line. Each fixture's claim is proved
// by plain code, and the lesson and a practice card say exactly the same.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { forcesMateInTwo, uciOf } from "../../public/js/patterns.js";
import { isMateMove, momentSentences, provedMate } from "../../public/js/review.js";
import { cardFromMoment, explanation } from "../../public/js/practice.js";
import { firstSentence, mateSentence, replySentence, switchSentence } from "../../public/js/mate-line.js";
import { MATE_LINE, MOMENT } from "../../public/js/review-text.js";

export const WORD_FIXTURES = [
  // mate in one
  { id: "m1-capture", fen: "r5k1/5ppp/8/8/8/8/8/R5K1 w - - 0 30", better: "a1a8", mateIn: 1, words: "Your rook could have taken the rook on a8 and given checkmate at once." },
  { id: "m1-promote", fen: "k7/2P5/1K6/8/8/8/8/8 w - - 0 50", better: "c7c8q", mateIn: 1, words: "Your pawn could have moved from c7 to c8, become a queen and given checkmate at once." },
  { id: "m1-capture-promote", fen: "k1r5/1P6/1K6/8/8/8/8/8 w - - 0 50", better: "b7c8q", mateIn: 1, words: "Your pawn could have taken the rook on c8, become a queen and given checkmate at once." },
  { id: "m1-en-passant", fen: "3rkr2/5p2/1N6/3pP3/8/8/8/4R1K1 w - d6 0 2", better: "e5d6", mateIn: 1, words: "Your pawn could have taken the pawn on d5 en passant, landing on d6, and given checkmate at once." },
  { id: "m1-plain", fen: "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 30", better: "a1a8", mateIn: 1, words: "Your rook could have moved from a1 to a8 and given checkmate at once." },
  // mate in two
  { id: "m2-capture", fen: "R1b3k1/4pp2/3p2p1/2pP3p/2P1PP2/2Q2B1P/5qPK/1r6 w - - 0 28", better: "a8c8", mateIn: 2, words: "After your rook takes the bishop on c8, whatever the computer replies, you can give checkmate on your next move." },
  { id: "m2-capture-promote", fen: "k1r5/1P6/2K5/8/8/8/8/7R w - - 0 50", better: "b7c8q", mateIn: 2, words: "After your pawn takes the rook on c8 and becomes a queen, whatever the computer replies, you can give checkmate on your next move." },
  { id: "m2-en-passant", fen: "3rkr2/5p2/8/3pP3/8/8/8/2Q1R1K1 w - d6 0 2", better: "e5d6", mateIn: 2, words: "After your pawn takes the pawn on d5 en passant and lands on d6, whatever the computer replies, you can give checkmate on your next move." },
  { id: "m2-plain", fen: "k7/8/2K5/8/8/8/8/7R w - - 0 1", better: "c6b6", mateIn: 2, words: "After your king goes from c6 to b6, whatever the computer replies, you can give checkmate on your next move." },
];

export function moment(f) {
  const chess = new Chess(f.fen);
  const played = chess.moves({ verbose: true }).map(uciOf).find((u) => u !== f.better && !isMateMove(f.fen, u) && !forcesMateInTwo(f.fen, u));
  return {
    type: "mate", ply: 40, moveNumber: 21, fenBefore: f.fen, played, playedPiece: chess.get(played.slice(0, 2)).type, better: f.better,
    betterPiece: chess.get(f.better.slice(0, 2)).type, betterScore: 9998, betterOutcome: 0, points: 100, mateIn: f.mateIn,
  };
}

test("C6b words: each fixture's move is proved by plain code (mate in one: checkmate; mate in two: every reply allows a checkmate)", () => {
  for (const f of WORD_FIXTURES.filter((x) => x.words)) {
    if (f.mateIn === 1) assert.ok(isMateMove(f.fen, f.better), f.id);
    else assert.ok(forcesMateInTwo(f.fen, f.better), f.id);
    assert.ok(provedMate(moment(f)), f.id);
  }
});

test("C6b words: the lesson names a capture, a promotion, both, and en passant, in mate in one and mate in two", () => {
  for (const f of WORD_FIXTURES.filter((x) => x.words)) assert.equal(momentSentences(moment(f))[1], f.words, f.id);
});

test("C6b words: a practice card made from the moment says exactly the same", () => {
  for (const f of WORD_FIXTURES.filter((x) => x.words)) {
    const m = moment(f);
    const card = cardFromMoment(m, "2026-12-14");
    assert.ok(card, f.id);
    assert.equal(explanation(card, momentSentences), momentSentences(m).join(" "), f.id);
    assert.ok(explanation(card, momentSentences).includes(f.words), f.id);
  }
});

test("C6b words: en passant reads \"takes ... en passant\" in every part of the mate line, never \"by en passant\"", () => {
  const all = JSON.stringify({ MATE_LINE, MOMENT });
  assert.ok(!all.includes("by en passant"));
  const white = "3rkr2/5p2/8/3pP3/8/8/8/2Q1R1K1 w - d6 0 2";
  assert.equal(firstSentence(white, "e5d6"), "Your pawn takes the pawn on d5 en passant and lands on d6. That is check.");
  assert.equal(switchSentence(white, "e5d6"), "Here is how the checkmate goes after your pawn takes the pawn on d5 en passant and lands on d6.");
  const mateFen = "3rkr2/5p2/1N6/3pP3/8/8/8/4R1K1 w - d6 0 2";
  assert.equal(mateSentence(mateFen, "e5d6"), "Your pawn takes the pawn on d5 en passant and lands on d6. That is checkmate.");
  const black = "4k3/8/8/8/2pP4/8/8/4K3 b - d3 0 1";
  assert.equal(replySentence(black, "c4d3"), "The computer's pawn takes your pawn on d4 en passant and lands on d3.");
});
