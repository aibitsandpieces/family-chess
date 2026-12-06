import { test } from "node:test";
import assert from "node:assert/strict";
import { openingCandidates } from "../../public/js/patterns.js";
import { START_FEN } from "../../public/js/game.js";

const moves = (text) => text.trim().split(/\s+/);
const rulesFound = (text, colour = "w", rule) =>
  openingCandidates(START_FEN, moves(text), colour).filter((c) => !rule || c.rule === rule);

// ---- queenEarly ----
test("C3 opening rule queenEarly fails: the queen comes out on move 2 with every knight and bishop at home", () => {
  assert.deepEqual(rulesFound("e2e4 e7e5 d1h5", "w", "queenEarly"), [{ rule: "queenEarly", ply: 2, moveNumber: 2 }]);
  assert.deepEqual(rulesFound("e2e4 e7e5 g1f3 d8f6", "b", "queenEarly"), [{ rule: "queenEarly", ply: 3, moveNumber: 2 }]);
});

test("C3 opening rule queenEarly passes: after two minor pieces, when recapturing, when answering check, or after move 6", () => {
  assert.deepEqual(rulesFound("e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 d1e2", "w", "queenEarly"), [], "two pieces out first");
  assert.deepEqual(rulesFound("e2e4 d7d5 e4d5 d8d5", "b", "queenEarly"), [], "recaptures on d5");
  assert.deepEqual(rulesFound("e2e4 d7d6 f1b5 d8d7", "b", "queenEarly"), [], "blocks a check");
  assert.deepEqual(rulesFound("a2a3 a7a6 b2b3 b7b6 c2c3 c7c6 h2h3 h7h6 g2g3 g7g6 f2f3 f7f6 d1c2", "w", "queenEarly"), [], "move 7");
});

// ---- samePiece ----
test("C3 opening rule samePiece fails: a knight moves twice while others are at home", () => {
  assert.deepEqual(rulesFound("g1f3 e7e5 f3g5", "w", "samePiece"), [{ rule: "samePiece", ply: 2, moveNumber: 2 }]);
  assert.deepEqual(rulesFound("e2e4 g8f6 d2d3 f6g4", "b", "samePiece"), [{ rule: "samePiece", ply: 3, moveNumber: 2 }]);
});

test("C3 opening rule samePiece passes: a capture, a retreat from a pawn attack, or once most pieces are out", () => {
  assert.deepEqual(rulesFound("g1f3 e7e5 f3e5", "w", "samePiece"), [], "captures");
  assert.deepEqual(rulesFound("b1c3 d7d5 e2e4 d5d4 c3e2", "w", "samePiece"), [], "the pawn on d4 attacks the knight");
  assert.deepEqual(rulesFound("g1f3 a7a6 b1c3 a6a5 f1c4 a5a4 f3g5", "w", "samePiece"), [], "only one piece still at home");
  assert.deepEqual(rulesFound("g1f3 e7e5 b1c3 d7d5", "w", "samePiece"), [], "different pieces");
});

// ---- kingCentre ----
const tenMoves = "e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 a2a3 a7a6 h2h3 h7h6 b2b3 b7b6 a3a4 a6a5 h3h4 h6h5 b3b4 g7g6 c1b2 c8b7";
test("C3 opening rule kingCentre fails: ten moves without castling although castling was possible", () => {
  assert.deepEqual(rulesFound(tenMoves, "w", "kingCentre"), [{ rule: "kingCentre", ply: 18, moveNumber: 10 }]);
});

test("C3 opening rule kingCentre passes: castled, castling never possible, or fewer than ten moves", () => {
  const castled = "e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 e1g1 a7a6 h2h3 h7h6 b2b3 b7b6 a2a4 a6a5 h3h4 h6h5 b3b4 g7g6 c1b2 c8b7";
  assert.deepEqual(rulesFound(castled, "w", "kingCentre"), [], "castled on move 4");
  const blocked = "a2a3 a7a6 a3a4 a6a5 b2b3 b7b6 h2h3 h7h6 h3h4 h6h5 g2g3 g7g6 b3b4 b6b5 c2c3 c7c6 c3c4 c6c5 g3g4 g6g5";
  assert.deepEqual(rulesFound(blocked, "w", "kingCentre"), [], "pieces never left, so castling was never legal");
  assert.deepEqual(rulesFound(tenMoves.split(" ").slice(0, 16).join(" "), "w", "kingCentre"), [], "only eight moves");
});

// ---- centrePawn ----
test("C3 opening rule centrePawn fails: no d-pawn or e-pawn move in the first three moves", () => {
  assert.deepEqual(rulesFound("g1f3 g8f6 g2g3 g7g6 f1g2", "w", "centrePawn"), [{ rule: "centrePawn", ply: 4, moveNumber: 3 }]);
  assert.deepEqual(rulesFound("e2e4 a7a6 d2d4 h7h6 g1f3 c7c5", "b", "centrePawn"), [{ rule: "centrePawn", ply: 5, moveNumber: 3 }]);
});

test("C3 opening rule centrePawn passes: a centre pawn moved within three moves, or fewer than three moves", () => {
  assert.deepEqual(rulesFound("g1f3 g8f6 d2d4", "w", "centrePawn"), []);
  assert.deepEqual(rulesFound("g1f3 g8f6 g2g3 d7d5 e2e3", "w", "centrePawn"), []);
  assert.deepEqual(rulesFound("g1f3 g8f6", "w", "centrePawn"), []);
});

test("C3 opening rules apply only to games from the standard start", () => {
  assert.deepEqual(openingCandidates("4k3/8/8/8/8/8/8/3QK3 w - - 0 1", ["d1h5"], "w"), []);
  // the standard start without white's h-pawn: the same early queen move is not judged
  const noHPawn = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPP1/RNBQKBNR w KQkq - 0 1";
  assert.deepEqual(openingCandidates(noHPawn, ["e2e4", "e7e5", "d1h5"], "w"), []);
});
