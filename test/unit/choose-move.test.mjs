import { test } from "node:test";
import assert from "node:assert/strict";
import { chooseMove, scoreOf } from "../../public/js/choose-move.js";
import { seededRandom } from "../../public/js/random.js";

const level = { windowCp: 50, slipChance: 0, slipFrom: "candidates" };
const lines = [
  { move: "e2e4", cp: 40 },
  { move: "d2d4", cp: 30 },
  { move: "a2a3", cp: -60 },
];
const legalMoves = ["e2e4", "d2d4", "a2a3", "h2h3", "g1f3"];

test("scoreOf: mates rank above any centipawn score and quicker mates rank higher", () => {
  assert.ok(scoreOf({ mate: 1 }) > scoreOf({ mate: 3 }));
  assert.ok(scoreOf({ mate: 5 }) > scoreOf({ cp: 5000 }));
  assert.ok(scoreOf({ mate: -1 }) < scoreOf({ mate: -4 }));
  assert.ok(scoreOf({ mate: -4 }) < scoreOf({ cp: -5000 }));
});

test("chooseMove: without a slip it only picks candidates within the window of the best", () => {
  const random = seededRandom(1);
  const seen = new Set();
  for (let i = 0; i < 200; i++) seen.add(chooseMove({ lines, legalMoves, level, random }).move);
  assert.deepEqual([...seen].sort(), ["d2d4", "e2e4"]);
});

test("chooseMove: slips happen at the set chance", () => {
  const random = seededRandom(7);
  let slips = 0;
  const n = 4000;
  for (let i = 0; i < n; i++) if (chooseMove({ lines, legalMoves, level: { ...level, slipChance: 0.3 }, random }).slipped) slips++;
  assert.ok(Math.abs(slips / n - 0.3) < 0.03, `slip rate ${slips / n}`);
});

test("chooseMove: a 'legal' slip can play any legal move; a 'candidates' slip stays in the list", () => {
  const random = seededRandom(3);
  const legalSlips = new Set();
  const candidateSlips = new Set();
  for (let i = 0; i < 500; i++) {
    legalSlips.add(chooseMove({ lines, legalMoves, level: { ...level, slipChance: 1, slipFrom: "legal" }, random }).move);
    candidateSlips.add(chooseMove({ lines, legalMoves, level: { ...level, slipChance: 1 }, random }).move);
  }
  assert.deepEqual([...legalSlips].sort(), [...legalMoves].sort());
  assert.deepEqual([...candidateSlips].sort(), ["a2a3", "d2d4", "e2e4"]);
});

test("C7 chooseMove: never returns a move that is not legal, even if the engine lists one", () => {
  const random = seededRandom(11);
  const bad = [{ move: "e2e5", cp: 900 }, ...lines];
  for (let i = 0; i < 300; i++) {
    for (const slipChance of [0, 0.5, 1]) {
      const { move } = chooseMove({ lines: bad, legalMoves, level: { ...level, slipChance }, random });
      assert.ok(legalMoves.includes(move), move);
    }
  }
  // no usable lines at all: falls back to a legal move
  const { move } = chooseMove({ lines: [], legalMoves, bestMove: "zzzz", level, random });
  assert.ok(legalMoves.includes(move));
});
