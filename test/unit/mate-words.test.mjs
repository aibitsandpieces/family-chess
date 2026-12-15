// Phase 2g criterion 6b (the owner's three wording fixes, plain code): the mate-in-two explanation
// names a capture ("After your rook takes the bishop on c8, ..."), a capture with promotion and en
// passant; the mate-in-one words name a capture, the new piece of a promotion, both, and en passant;
// en passant reads "takes ... en passant" everywhere in the mate line. Each fixture's claim is proved
// by plain code, and the lesson and a practice card say exactly the same.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { forcesMateInTwo } from "../../public/js/patterns.js";
import { isMateMove, momentSentences, provedMate } from "../../public/js/review.js";
import { cardFromMoment, explanation } from "../../public/js/practice.js";
import { firstSentence, mateSentence, replySentence, switchSentence } from "../../public/js/mate-line.js";
import { MATE_LINE, MOMENT } from "../../public/js/review-text.js";
import { WORD_FIXTURES, moment } from "../fixtures/mate-words.mjs";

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
