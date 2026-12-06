import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import {
  exchangeGain, forcesMateInTwo, freeCaptures, lineOutcome, loosePieces, materialBalance, mateInOne,
} from "../../public/js/patterns.js";

test("C1 C2 patterns: static exchange counts legal captures only, cheapest attacker first", () => {
  // white to move; black knight on d5 undefended, white rook on d1 can take it
  assert.equal(exchangeGain(new Chess("4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1"), "d5"), 3);
  // the same knight guarded by a pawn: rook takes knight, pawn takes rook, so not worth starting
  assert.equal(exchangeGain(new Chess("4k3/8/2p5/3n4/8/8/8/3RK3 w - - 0 1"), "d5"), 0);
  // a pinned piece cannot capture: the white bishop on e2 is pinned to the king by the rook on e8
  assert.equal(exchangeGain(new Chess("4r1k1/8/8/8/8/8/4B3/3nK3 w - - 0 1"), "d1"), 3, "the king may take the knight");
  assert.equal(exchangeGain(new Chess("4r1k1/8/8/8/8/2n5/4B3/4K3 w - - 0 1"), "c3"), 0, "a pinned bishop may not take");
});

test("C1 C2 patterns (a): a piece the opponent can win for 3 or more is found; a guarded or safe piece is not", () => {
  // white just played a knight to e4, into the d5 pawn; black to move
  assert.deepEqual(loosePieces("4k3/8/8/3p4/4N3/8/8/4K3 b - - 0 1", "w"), [{ square: "e4", piece: "n", gain: 3, attacker: "p", attackerSquare: "d5" }]);
  assert.deepEqual(loosePieces("4k3/8/8/3p4/4Q3/5P2/8/4K3 b - - 0 1", "w").map((l) => l.gain), [8], "guarded queen for a pawn still loses 8");
  assert.deepEqual(loosePieces("4k3/8/8/3p4/4N3/5P2/8/4K3 b - - 0 1", "w"), [], "guarded knight for a pawn loses only 2");
  assert.deepEqual(loosePieces("4k3/8/8/8/4N3/8/8/4K3 b - - 0 1", "w"), [], "nothing attacks it");
  assert.deepEqual(loosePieces("4k3/8/8/4r3/4N3/5P2/8/4K3 b - - 0 1", "w"), [], "rook takes a guarded knight: not worth it");
  assert.deepEqual(loosePieces("4k3/8/8/3p4/4N3/8/8/4K3 w - - 0 1", "w"), [], "only asked once the player has moved");
});

test("C1 C2 patterns (b): a capture that wins 3 or more is free; a guarded piece or a losing capture is not", () => {
  assert.deepEqual(freeCaptures("4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1").map((f) => [f.move, f.gain]), [["d1d5", 3]]);
  assert.deepEqual(freeCaptures("4k3/8/2p5/3n4/8/8/8/3RK3 w - - 0 1"), [], "the knight is guarded by a pawn");
  assert.deepEqual(freeCaptures("4k3/8/2p5/3q4/8/8/8/3RK3 w - - 0 1").map((f) => [f.move, f.gain]), [["d1d5", 4]], "rook for queen wins 4");
  assert.deepEqual(freeCaptures("4k3/8/8/3p4/8/8/8/3RK3 w - - 0 1"), [], "a pawn is worth less than 3");
  assert.deepEqual(freeCaptures("4k3/8/2p5/3r4/8/2N5/8/4K3 w - - 0 1"), [], "knight for a guarded rook wins only 2");
});

test("C1 patterns (c): mate in one and a forced mate in two are proved by trying every move", () => {
  assert.equal(mateInOne(new Chess("6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1")), "d1d8");
  assert.equal(mateInOne(new Chess("6k1/5pp1/7p/8/8/8/5PPP/3R2K1 w - - 0 1")), null, "the king can escape to h7");
  // two rooks: Rd7 then Re8 mate
  assert.equal(forcesMateInTwo("6k1/5ppp/8/8/8/8/5PPP/3RR1K1 w - - 0 1", "d1d8"), false, "already mate in one, not two");
  assert.equal(forcesMateInTwo("7k/8/8/8/8/8/R7/1R4K1 w - - 0 1", "b1b7"), true, "ladder mate");
  assert.equal(forcesMateInTwo("7k/8/8/8/8/8/R7/1R4K1 w - - 0 1", "g1f2"), false);
});

test("C1 patterns: material outcome follows the line and carries on through captures", () => {
  const fen = "4k3/8/8/3p4/8/2N5/8/4K3 w - - 0 1";
  assert.equal(lineOutcome(fen, ["c3e4", "d5e4"], "w"), -3);
  assert.equal(lineOutcome(fen, ["c3d5"], "w"), 1);
  assert.equal(materialBalance(new Chess(fen), "w"), 2);
  // stops after 6 half-moves unless the last move was a capture
  const long = ["c3b5", "e8d7", "b5a7", "d7c7", "e1d2", "c7b7", "a7c6", "b7c6"];
  assert.equal(lineOutcome(fen, long, "w"), 0, "the knight is lost only on the 8th half-move, after a quiet 6th");
});

test("C1 patterns: a line cut short still counts a capture left hanging at its end", () => {
  const fen = "4k3/8/8/3p4/8/2N5/8/4K3 w - - 0 1";
  assert.equal(lineOutcome(fen, ["c3e4"], "w"), -3, "the pawn takes the knight even though the line stops");
  assert.equal(lineOutcome(fen, ["c3b5"], "w"), 0, "nothing hangs");
  assert.equal(lineOutcome("4k3/8/2p5/3p4/8/2N5/8/4K3 w - - 0 1", ["c3d5"], "w"), -2, "knight for pawn, then the pawn recaptures");
});

test("C1 C2 patterns (a): following a piece through a line counts only a real loss of that piece", async () => {
  const { pieceTakenInLine } = await import("../../public/js/patterns.js");
  const fen = "4k3/7p/8/3p4/8/2N5/7P/4K3 w - - 0 1";
  // the knight walks to e4 and the pawn takes it: lost for nothing
  assert.deepEqual(pieceTakenInLine(fen, ["c3e4", "d5e4"], "c3"), { piece: "n", square: "e4", capturer: "p", capturerFrom: "d5", net: 3, forPiece: null });
  // the knight is not taken
  assert.equal(pieceTakenInLine(fen, ["c3b5", "e8d7"], "c3"), null);
  // a queen swap: the queen takes a queen and is taken back, so nothing is lost
  const swap = "3r2k1/pp3ppp/8/3q4/7B/8/PP3PPP/3Q1RK1 w - - 0 1";
  assert.equal(pieceTakenInLine(swap, ["d1d5", "d8d5"], "d1").net, 0);
  // knight taken by a pawn that is then taken back: a knight for a pawn
  const back = "4k3/7p/8/3p4/8/2N2P2/7P/4K3 w - - 0 1";
  assert.deepEqual(pieceTakenInLine(back, ["c3e4", "d5e4", "f3e4"], "c3"), { piece: "n", square: "e4", capturer: "p", capturerFrom: "d5", net: 2, forPiece: "p" });
});

test("C1 C2 patterns (a): a piece that itself takes the queen before it is taken is a swap, not a loss", async () => {
  const { pieceTakenInLine } = await import("../../public/js/patterns.js");
  const fen = "3qk3/8/8/8/8/8/8/3QK3 w - - 0 1";
  // the white queen goes to d2, later takes the black queen on d8 and is taken by the king
  assert.equal(pieceTakenInLine(fen, ["d1d2", "e8e7", "d2d8", "e7d8"], "d1").net, 0);
});

test("C1 C2 patterns (a): what the played move captured counts against a piece lost straight after", async () => {
  const { pieceTakenInLine } = await import("../../public/js/patterns.js");
  // the rook takes a knight on g4, and the c3 knight is then taken by a pawn: a knight for a knight
  const fen = "4k3/8/8/3p4/6n1/2N5/8/4K1R1 w - - 0 1";
  assert.equal(pieceTakenInLine(fen, ["g1g4", "d5d4", "e1f2", "d4c3"], "c3").net, 0);
});
