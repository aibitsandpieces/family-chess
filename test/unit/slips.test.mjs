import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { SLIP_KINDS, SLIP_KIND_IDS, hangPiece, missCapture, overlookThreat } from "../../public/js/slips.js";
import { chooseMove } from "../../public/js/choose-move.js";
import { LEVELS } from "../../public/js/levels.js";
import { seededRandom } from "../../public/js/random.js";

function played(moves, fen) {
  const chess = new Chess(fen);
  for (const m of moves) chess.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
  return chess;
}
const legalOf = (chess) => chess.moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ""));

test("C12 slip overlookThreat: after a pawn attacks the knight, the slip leaves the knight where it can be won", () => {
  const chess = played(["e2e4", "b8c6", "d2d4", "g8f6", "d4d5"]);
  const moves = overlookThreat(chess);
  assert.ok(moves.includes("a7a6"), "a quiet move that ignores the threat");
  assert.ok(moves.includes("f6e4"), "a capture elsewhere that still ignores the threat");
  for (const saving of ["c6e5", "c6b8", "c6a5"]) assert.ok(!moves.includes(saving), `${saving} saves the knight`);
});

test("C12 slip overlookThreat: does not apply with no last move, or when the threat was already there before it", () => {
  assert.deepEqual(overlookThreat(new Chess("r3k3/8/8/8/8/8/8/N3K3 b - - 0 1")), []);
  const old = played(["e2e4", "b8c6", "d2d4", "g8f6", "d4d5", "a7a6", "h2h3"]);
  assert.deepEqual(overlookThreat(old), []);
  assert.deepEqual(overlookThreat(played(["e2e4"])), []);
});

test("C12 slip missCapture: with a winning capture on the board, the slip plays a move that captures nothing", () => {
  const chess = new Chess("r3k3/8/8/8/8/8/8/N3K3 b - - 0 1");
  const moves = missCapture(chess);
  assert.ok(moves.includes("a8b8") && moves.includes("e8d7"));
  assert.ok(!moves.includes("a8a1"), "the capture itself is not a slip");
  for (const m of moves) assert.equal(chess.move({ from: m.slice(0, 2), to: m.slice(2, 4) }).captured, undefined) || chess.undo();
});

test("C12 slip missCapture: does not apply when no capture wins material", () => {
  assert.deepEqual(missCapture(new Chess("r3k3/8/8/8/8/8/P7/1K6 b - - 0 1")), [], "the only capture loses the rook");
  assert.deepEqual(missCapture(new Chess()), [], "no captures at all");
});

test("C12 slip hangPiece: the slip moves a piece to a square where it can be won", () => {
  const chess = new Chess("4k3/3q4/8/8/8/2P5/8/4K3 b - - 0 1");
  const moves = hangPiece(chess);
  assert.ok(moves.includes("d7d4"), "the queen walks into the pawn");
  assert.deepEqual([...moves].sort(), ["d7d1", "d7d2", "d7d4"], "into the pawn, or next to the white king with no guard");
  assert.ok(!moves.includes("d7d6"), "a safe square");
  assert.ok(!moves.some((m) => m.startsWith("e8")), "king moves are never this slip");
});

test("C12 slip hangPiece: does not apply when no move puts a piece where it can be won", () => {
  assert.deepEqual(hangPiece(new Chess()), []);
});

test("C12 chooseMove human: every slip comes from one of the slip kinds, and says which", () => {
  const level = { windowCp: 50, slipChance: 1, slipFrom: "human", slipKinds: { overlookThreat: 1, missCapture: 1, hangPiece: 1 } };
  const positions = [
    played(["e2e4", "b8c6", "d2d4", "g8f6", "d4d5"]),
    new Chess("r3k3/8/8/8/8/8/8/N3K3 b - - 0 1"),
    new Chess("4k3/3q4/8/8/8/2P5/8/4K3 b - - 0 1"),
  ];
  const kindsSeen = new Set();
  for (const chess of positions) {
    const legalMoves = legalOf(chess);
    const lines = [{ move: legalMoves[0], cp: 0 }];
    for (let seed = 1; seed <= 40; seed++) {
      const r = chooseMove({ lines, legalMoves, level, random: seededRandom(seed), chess });
      assert.equal(r.slipped, true);
      assert.ok(SLIP_KIND_IDS.includes(r.slipKind), `unknown kind ${r.slipKind}`);
      assert.ok(SLIP_KINDS[r.slipKind](chess).includes(r.move), `${r.move} is not a ${r.slipKind} move`);
      kindsSeen.add(r.slipKind);
    }
  }
  assert.deepEqual([...kindsSeen].sort(), [...SLIP_KIND_IDS].sort());
});

test("C12 chooseMove human: when no slip kind applies there is no slip, never a random legal move", () => {
  const level = { windowCp: 50, slipChance: 1, slipFrom: "human", slipKinds: { overlookThreat: 1, missCapture: 1, hangPiece: 1 } };
  const chess = new Chess();
  const legalMoves = legalOf(chess);
  const lines = [{ move: "e2e4", cp: 40 }, { move: "d2d4", cp: 35 }, { move: "a2a3", cp: -80 }];
  for (let seed = 1; seed <= 50; seed++) {
    const r = chooseMove({ lines, legalMoves, level, random: seededRandom(seed), chess });
    assert.equal(r.slipped, false);
    assert.ok(["e2e4", "d2d4"].includes(r.move), r.move);
  }
});

test("C12 chooseMove human: a kind with weight 0 is never used, and engine candidates of the kind are preferred", () => {
  const chess = new Chess("4k3/3q4/8/8/8/2P5/8/4K3 b - - 0 1");
  const legalMoves = legalOf(chess);
  const lines = [{ move: "d7d6", cp: 0 }, { move: "d7d4", cp: -900 }];
  const level = { windowCp: 50, slipChance: 1, slipFrom: "human", slipKinds: { overlookThreat: 1, missCapture: 1, hangPiece: 0 } };
  for (let seed = 1; seed <= 20; seed++) {
    assert.equal(chooseMove({ lines, legalMoves, level, random: seededRandom(seed), chess }).slipped, false);
  }
  const onlyHang = { ...level, slipKinds: { hangPiece: 1 } };
  assert.ok(hangPiece(chess).includes("d7d4"));
  for (let seed = 1; seed <= 20; seed++) {
    assert.equal(chooseMove({ lines, legalMoves, level: onlyHang, random: seededRandom(seed), chess }).move, "d7d4");
  }
});

test("C12 levels: Beginner slips are human-style slips, using only the defined slip kinds", () => {
  const b = LEVELS.beginner;
  assert.equal(b.slipFrom, "human");
  const kinds = Object.keys(b.slipKinds);
  assert.ok(kinds.length > 0);
  for (const k of kinds) assert.ok(SLIP_KIND_IDS.includes(k), `${k} is not a slip kind`);
  assert.ok(kinds.every((k) => b.slipKinds[k] > 0));
  for (const id of ["improver", "club"]) assert.equal(LEVELS[id].slipFrom, "candidates");
});
