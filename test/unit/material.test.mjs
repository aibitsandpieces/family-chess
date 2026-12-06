// Phase 2d criterion 2: the pieces each side has taken (in the fixed order) and the material
// difference are right, including promotion, en passant, castling, undo, take-back and a reload.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { barsFor, materialDifference, takenPieces } from "../../public/js/material.js";
import { Game } from "../../public/js/game.js";
import { newCoachData } from "../../public/js/coach-state.js";

function play(fen, moves) {
  const c = new Chess(fen);
  for (const u of moves) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  return c;
}

test("C2 material: taken pieces in the order queen, rooks, bishops, knights, pawns, and the difference", () => {
  const d = play("r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3", ["f3e5", "c6e5"]);
  assert.deepEqual(takenPieces(d.history({ verbose: true })), { w: ["p"], b: ["n"] });
  assert.equal(materialDifference(d.fen()), -2);
  // order: queen, rooks, bishops, knights, pawns
  assert.deepEqual(takenPieces(play("4k3/8/8/8/8/8/8/4K3 w - - 0 1", []).history({ verbose: true })), { w: [], b: [] });
  assert.deepEqual(takenPieces([{ color: "w", captured: "p" }, { color: "w", captured: "n" }, { color: "w", captured: "q" }, { color: "w", captured: "b" }, { color: "w", captured: "r" }, { color: "b", captured: "p" }]),
    { w: ["q", "r", "b", "n", "p"], b: ["p"] });
  assert.equal(materialDifference("4k3/8/8/8/8/8/8/4K3 w - - 0 1"), 0);
});

test("C2 material: en passant takes a pawn; castling takes nothing", () => {
  const c = play("4k3/3p4/8/4P3/8/8/8/R3K3 b Q - 0 1", ["d7d5", "e5d6", "e8d7", "e1c1"]);
  const bars = barsFor(c, "white");
  assert.deepEqual(bars.player, { taken: ["p"], ahead: 5 + 1 });
  assert.deepEqual(bars.computer, { taken: [], ahead: 0 });
});

test("C2 material: a promotion counts as the piece it became; a promoted piece taken counts as that piece", () => {
  const c = play("4k3/1P6/8/8/8/8/8/4K3 w - - 0 1", ["b7b8q"]);
  assert.deepEqual(barsFor(c, "white").player, { taken: [], ahead: 9 });
  assert.deepEqual(barsFor(c, "black").computer, { taken: [], ahead: 9 });
  assert.deepEqual(barsFor(c, "black").player, { taken: [], ahead: 0 });
  const d = play("1r2k3/P7/8/8/8/8/8/4K3 w - - 0 1", ["a7b8n"]); // takes a rook and becomes a knight
  assert.deepEqual(barsFor(d, "white").player, { taken: ["r"], ahead: 3 });
  const e = play("4k3/1P6/8/8/8/8/1r6/4K3 w - - 0 1", ["b7b8q", "b2b8"]);
  assert.deepEqual(barsFor(e, "black").player, { taken: ["q"], ahead: 5 });
});

test("C2 material: undo, take-back and a reload give the same bars as the moves that remain", () => {
  const coach = newCoachData("beginner", true, 3);
  const g = new Game({ colour: "white", level: "beginner", coach });
  for (const [u, who] of [["e2e4", "p"], ["d7d5", "c"], ["e4d5", "p"], ["d8d5", "c"], ["b1c3", "p"], ["d5e5", "c"]]) {
    if (who === "p") assert.ok(g.playerMove(u.slice(0, 2), u.slice(2, 4)));
    else g.computerMove(u);
  }
  assert.deepEqual(barsFor(g.chess, "white"), { player: { taken: ["p"], ahead: 0 }, computer: { taken: ["p"], ahead: 0 } });
  const reloaded = new Game(JSON.parse(JSON.stringify(g)));
  assert.deepEqual(barsFor(reloaded.chess, "white"), barsFor(g.chess, "white"));
  g.undo(); // back to before b1c3
  assert.deepEqual(g.moves, ["e2e4", "d7d5", "e4d5", "d8d5"]);
  assert.deepEqual(barsFor(g.chess, "white"), { player: { taken: ["p"], ahead: 0 }, computer: { taken: ["p"], ahead: 0 } });
  g.undo(); // back to before e4d5
  assert.deepEqual(barsFor(g.chess, "white"), { player: { taken: [], ahead: 0 }, computer: { taken: [], ahead: 0 } });
  assert.ok(g.playerMove("e4", "d5"));
  assert.deepEqual(barsFor(g.chess, "white").player, { taken: ["p"], ahead: 1 });
  assert.ok(g.takeBack()); // the coach's take-back: only the player's move
  assert.deepEqual(barsFor(g.chess, "white").player, { taken: [], ahead: 0 });
});
