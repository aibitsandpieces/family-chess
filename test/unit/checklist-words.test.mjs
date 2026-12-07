// Phase 2d, after the fresh review (2026-12-07): the checklist's sentences, checked whole, are true
// for the positions the reviewer found (S1 in check with nothing else attacked, S2 a discovered check
// and a castling check) and name promotion choices once per move (N4).
import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { factLines } from "../../public/js/checklist-screen.js";
import { attackedPieces, captures, checkingMoves, theirMove } from "../../public/js/checklist.js";

const moveOf = (fen, uci) => new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });

test("S1 checklist words: in check with nothing else attacked, the second sentence says other pieces", () => {
  const fen = "4k3/8/8/8/8/8/3q4/4K3 w - - 0 1";
  assert.deepEqual(factLines("attacked", attackedPieces(fen, "white")), ["Your king is in check.", "None of your other pieces are attacked."]);
  // not in check, nothing attacked: the plain sentence
  assert.deepEqual(factLines("attacked", attackedPieces(new Chess().fen(), "white")), ["None of your pieces are attacked."]);
  // in check and a piece attacked: no "none" sentence at all
  const both = factLines("attacked", attackedPieces("4k3/8/8/8/8/2N5/3q4/4K3 w - - 0 1", "white"));
  assert.equal(both[0], "Your king is in check.");
  assert.ok(!both.some((l) => l.startsWith("None")));
});

test("S2 R2 checklist words: a check after the computer's move is said last, without naming which piece gives it", () => {
  // the knight moves away and uncovers the rook's check (a discovered check)
  const discovered = moveOf("4r1k1/8/8/4n3/8/8/3P4/4K3 b - - 0 1", "e5c4");
  assert.deepEqual(factLines("move", theirMove(discovered.after, discovered)), [
    "The computer moved its knight from e5 to c4.", "The lit squares are the squares it attacks now.", "Your king is in check now.",
  ]);
  // castling that gives check with the rook
  const castled = moveOf("r3k3/8/8/8/8/8/8/3K4 b q - 0 1", "e8c8");
  assert.deepEqual(factLines("move", theirMove(castled.after, castled)), [
    "The computer castled on the queen's side. Its king moved from e8 to c8 and its rook from a8 to d8.",
    "The lit squares are the squares its king and rook attack now.", "Your king is in check now.",
  ]);
  for (const lines of [factLines("move", theirMove(discovered.after, discovered)), factLines("move", theirMove(castled.after, castled))]) {
    assert.ok(!lines.some((l) => /^It gives check/.test(l)));
    // R2 (after the re-check): the check sentence comes last, so "it" in the sentence before it
    // still means the piece that moved
    assert.equal(lines.at(-1), "Your king is in check now.");
    assert.match(lines.at(-2), /^The lit squares are the squares (it attacks|its king and rook attack) now\.$/);
  }
});

test("N4 checklist words: one line for each promotion move, naming its choices; a check names only the pieces that give it", () => {
  const fen = "r6k/1P6/8/8/8/8/8/K7 w - - 0 1"; // the pawn on b7 can take the rook on a8
  assert.deepEqual(factLines("captures", captures(fen)), [
    "Your pawn on b7 can take the rook on a8 and become a queen, rook, bishop or knight. The rook is defended by no pieces.",
  ]);
  assert.deepEqual(factLines("checks", checkingMoves(fen)), ["Your pawn from b7 to a8 gives check if it becomes a queen or rook."]);
  // a knight promotion that checks, and a queen or rook that does not
  const knight = "8/1P1k4/8/8/8/8/8/K7 w - - 0 1";
  assert.deepEqual(factLines("checks", checkingMoves(knight)), [
    "Your pawn from b7 to b8 gives check if it becomes a knight.",
  ]);
  // other moves keep one line each
  const lines = factLines("checks", checkingMoves("4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1"));
  assert.deepEqual(lines, ["Your rook from a1 to a8 gives check.", "Your rook from h1 to h8 gives check."]);
});
