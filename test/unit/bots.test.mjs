import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { seededRandom } from "../../public/js/random.js";
import { greedyMove, randomMove } from "../engine/bots.mjs";

test("C8 greedy bot: takes the most valuable undefended piece", () => {
  // White can take the undefended rook on a4 (Qxa4), the knight on d4 (defended by the rook
  // and queen) or the queen on g4 (defended by the pawn on h5). Only the rook is undefended.
  const chess = new Chess("6k1/8/8/7p/r2n2q1/2P5/8/3QK3 w - - 0 1");
  const random = seededRandom(1);
  for (let i = 0; i < 20; i++) assert.equal(greedyMove(chess, random), "d1a4");
});

test("C8 greedy bot: does not go for defended pieces; otherwise plays a random legal move", () => {
  // The only capture is the black pawn on d5, defended by the pawn on e6.
  const chess = new Chess("4k3/8/4p3/3p4/4P3/8/8/4K3 w - - 0 1");
  const random = seededRandom(2);
  const seen = new Set();
  let takes = 0;
  for (let i = 0; i < 200; i++) {
    const move = greedyMove(chess, random);
    seen.add(move);
    if (move === "e4d5") takes++;
  }
  assert.ok(takes < 60, `took the defended pawn ${takes} times out of 200: it should be no more likely than any other move`);
  const legal = chess.moves({ verbose: true }).map((m) => m.from + m.to);
  for (const m of seen) assert.ok(legal.includes(m), m);
  assert.ok(seen.size > 2, "picks among the other moves at random");
});

test("C7 random mover: only legal moves, spread across them", () => {
  const chess = new Chess();
  const random = seededRandom(3);
  const seen = new Set();
  for (let i = 0; i < 400; i++) seen.add(randomMove(chess, random));
  assert.equal(seen.size, 20);
});

test("C8 greedy bot: of two undefended pieces it always takes the more valuable one", () => {
  // White's queen can take a free rook on a4 or a free pawn on d5. Nothing defends either.
  const chess = new Chess("6k1/8/8/3p4/r7/8/8/3QK3 w - - 0 1");
  const captures = chess.moves({ verbose: true }).filter((m) => m.captured).map((m) => m.from + m.to).sort();
  assert.deepEqual(captures, ["d1a4", "d1d5"]);
  for (let seed = 1; seed <= 50; seed++) {
    const random = seededRandom(seed);
    for (let i = 0; i < 4; i++) assert.equal(greedyMove(chess, random), "d1a4", `seed ${seed}`);
  }
});
