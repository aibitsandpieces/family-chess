// Phase 2d criterion 4: every fact the checklist's Show me gives is true. Each step is checked on
// hand-built positions (pins, en passant, promotion, castling, check) with the expected facts written
// out, and against an independent brute-force count from chess.js's own legal moves on positions
// from the fixture games (the truth script, docs/phases/phase-2d-checklist-truth.mjs, runs all of them).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { STEP_IDS, attackedPieces, captures, checkingMoves, litSquares, stepFacts, theirMove, threats } from "../../public/js/checklist.js";
import { bruteStep1, bruteStep2, bruteStep3, bruteStep4, bruteStep5 } from "./checklist-brute.mjs";

const lan = (m) => `${m.from}${m.to}${m.promotion ?? ""}`;
function lastMoveOf(fenBefore, uci) {
  const c = new Chess(fenBefore);
  return c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
}
const items = (a) => a.items.map((i) => [i.square, i.piece, i.attackers, i.defenders]);

test("C4 checklist: six steps in the fixed order, the last without facts", () => {
  assert.deepEqual(STEP_IDS, ["move", "attacked", "checks", "captures", "threats", "safe"]);
  assert.equal(stepFacts("safe", { fen: new Chess().fen(), colour: "white", lastMove: null }), null);
});

test("C4 checklist pins: a pinned attacker is not counted, and the pinned piece gives no false capture", () => {
  // the black knight on e7 is pinned to its king by the rook on e1, so only the pawn on c6 can take d5
  const fen = "4k3/4n3/2p5/3N4/8/8/8/4RK2 w - - 0 1";
  assert.deepEqual(items(attackedPieces(fen, "white")), [["d5", "n", ["c6"], []]]);
  // the knight on e7 cannot take back on e7's neighbours; the king cannot take on e7 (the rook guards it)
  assert.deepEqual(captures(fen).map((m) => [lan(m), m.captured, m.defenders]), [["e1e7", "n", []], ["d5e7", "n", []]]);
  assert.deepEqual(checkingMoves(fen).map(lan), ["e1e7", "d5f6", "d5c7"]);
  assert.deepEqual(threats(fen).map((m) => [lan(m), m.targets.map((t) => t.square)]), [["e1c1", ["c6"]], ["e1e6", ["c6"]], ["d5b4", ["c6"]]]);
});

test("C4 checklist pins: a defender that would be pinned is not counted; one that blocks a pin is", () => {
  // the queen on a7 attacks the bishop on d4; the knight on e3 stands between the bishop and the king,
  // so after the rook takes e3 the bishop can still take back
  const fen = "4k3/q7/8/4r3/3B4/4N3/8/6K1 w - - 0 1";
  assert.deepEqual(items(attackedPieces(fen, "white")), [["d4", "b", ["a7"], []], ["e3", "n", ["e5"], ["d4"]]]);
  // a defender may take back along the line of its own pin: after the bishop on c5 takes d4, the
  // bishop on e3 (pinned to its king on g1) can still take back on d4
  const alongPin = "4k3/8/8/2b5/3N4/4B3/8/6K1 w - - 0 1";
  assert.deepEqual(items(attackedPieces(alongPin, "white")), [["d4", "n", ["c5"], ["e3"]]]);
  // the rook on d1 is pinned along the first rank by the rook on a1, so it cannot take back on d4
  const pinned = "4k3/8/8/2b5/3N4/8/8/r2R2K1 w - - 0 1";
  assert.deepEqual(items(attackedPieces(pinned, "white")), [["d1", "r", ["a1"], []], ["d4", "n", ["c5"], []]]);
});

test("C4 checklist en passant: the capture names the pawn taken and the square it leaves", () => {
  const before = "8/3pk3/8/4P3/8/8/8/4K3 b - - 0 1";
  const last = lastMoveOf(before, "d7d5");
  const fen = last.after;
  const move = theirMove(fen, last);
  assert.deepEqual([move.piece, move.from, move.to, move.captured, move.check, move.attacks], ["p", "d7", "d5", null, false, ["c4", "e4"]]);
  const c = captures(fen);
  assert.deepEqual(c.map((m) => [lan(m), m.captured, m.capturedSquare, m.enPassant, m.defenders]), [["e5d6", "p", "d5", true, ["e7"]]]);
  assert.deepEqual(checkingMoves(fen).map(lan), ["e5d6"]);
  // the computer's en passant capture: what it took and where
  const theirs = lastMoveOf("4k3/8/8/8/3Pp3/8/8/4K3 b - d3 0 1", "e4d3");
  const t = theirMove(theirs.after, theirs);
  assert.deepEqual([t.captured, t.capturedSquare], ["p", "d4"]);
});

test("C4 checklist promotion: each promotion piece is its own move; a pawn that already attacked a piece makes no new threat", () => {
  const fen = "r6k/1P6/8/8/8/8/8/K7 w - - 0 1"; // white is in check from the rook on a8
  const a = attackedPieces(fen, "white");
  assert.deepEqual([a.check, a.king, a.checkers, a.items], [true, "a1", ["a8"], []]);
  assert.deepEqual(captures(fen).map((m) => [lan(m), m.captured, m.defenders]), [["b7a8q", "r", []], ["b7a8r", "r", []], ["b7a8b", "r", []], ["b7a8n", "r", []]]);
  assert.deepEqual(checkingMoves(fen).map(lan), ["b7a8q", "b7a8r"]);
  assert.deepEqual(threats(fen), []);
  // promotion without capture: b8 as a queen or a rook attacks the rook on a8, which the pawn on b7
  // already attacked, so it is not a new threat; as a knight it attacks d7
  const quiet = "r6k/1P6/8/3n4/8/8/8/K7 w - - 0 1";
  assert.deepEqual(threats(quiet).filter((m) => m.from === "b7").map((m) => [lan(m), m.targets.map((t) => t.piece + t.square)]), []);
  const knightFork = "7k/1P1n4/8/8/8/8/8/K7 w - - 0 1";
  assert.deepEqual(threats(knightFork).filter((m) => m.from === "b7").map((m) => [lan(m), m.targets.map((t) => t.piece + t.square)]), [["b7b8n", ["nd7"]]]);
});

test("C4 checklist castling: the computer's castling lights the king's and the rook's squares; the player's castling counts for both pieces", () => {
  const last = lastMoveOf("4k2r/8/8/8/8/8/8/4K3 b k - 1 1", "e8g8");
  const m = theirMove(last.after, last);
  assert.deepEqual([m.castle, m.from, m.to, m.rookFrom, m.rookTo, m.movedSquares], ["king", "e8", "g8", "h8", "f8", ["g8", "f8"]]);
  assert.deepEqual(m.attacks, ["f1", "f2", "f3", "f4", "f5", "f6", "f7", "g7", "h7", "a8", "b8", "c8", "d8", "e8", "f8", "h8"]);
  const fen = "4k3/8/5n2/8/8/8/8/4K2R w K - 0 1";
  assert.deepEqual(threats(fen).map((t) => [lan(t), t.castle, t.mover, t.targets.map((x) => x.square)]), [
    ["e1g1", "king", "f1", ["f6"]], ["h1f1", null, "f1", ["f6"]], ["h1h6", null, "h6", ["f6"]],
  ]);
  assert.deepEqual(checkingMoves(fen).map(lan), ["h1h8"]);
});

test("C4 checklist check: the king in check is said first; the checking piece and the captures are right", () => {
  const fen = "4k3/8/8/8/8/8/3q4/4K3 w - - 0 1";
  const a = attackedPieces(fen, "white");
  assert.deepEqual([a.check, a.checkers, a.items], [true, ["d2"], []]);
  assert.deepEqual(captures(fen).map((m) => [lan(m), m.defenders]), [["e1d2", []]]);
  assert.deepEqual(litSquares("attacked", a), ["e1"]);
  const last = lastMoveOf("4k3/8/8/8/8/8/8/3qK3 b - - 0 1", "d1d2");
  // a queen next to the king gives check and attacks the squares around it
  const t = theirMove(last.after, last);
  assert.equal(t.check, true);
  assert.ok(t.attacks.includes("e1"));
});

test("C4 checklist: no computer move yet is a fact of its own; empty steps are empty", () => {
  const start = new Chess().fen();
  assert.deepEqual(theirMove(start, null), { none: true });
  assert.deepEqual(attackedPieces(start, "white").items, []);
  assert.deepEqual(checkingMoves(start), []);
  assert.deepEqual(captures(start), []);
  assert.deepEqual(threats(start), []);
  assert.deepEqual(litSquares("move", { none: true }), []);
});

test("C4 checklist: the facts never rank moves (no score, no best move, nothing about mate)", () => {
  const fen = "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1"; // Rd8 is mate
  const checks = checkingMoves(fen);
  assert.deepEqual(checks.map(lan), ["d1d8"]);
  for (const m of [...checks, ...captures(fen), ...threats(fen)]) {
    for (const key of Object.keys(m)) assert.ok(!/mate|best|score|good|bad|safe/i.test(key), key);
  }
});

// Every position of a fixture game (both sides to move), against the brute-force count.
test("C4 checklist: every step agrees with chess.js's own legal moves on the positions of a fixture game", () => {
  const games = JSON.parse(readFileSync(new URL("../fixtures/messy-games.json", import.meta.url), "utf8")).games.slice(0, 1);
  let positions = 0;
  for (const g of games) {
    const chess = new Chess();
    for (const uci of g.moves) {
      const last = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      const fen = chess.fen();
      const colour = chess.turn() === "w" ? "white" : "black";
      positions++;
      const m = theirMove(fen, last);
      assert.deepEqual(m.attacks, bruteStep1(fen, m.movedSquares), `step 1 ${fen}`);
      assert.deepEqual(attackedPieces(fen, colour).items.map((i) => ({ square: i.square, attackers: i.attackers.length, defenders: i.defenders.length }))
        .sort((a, b) => (a.square < b.square ? -1 : 1)), bruteStep2(fen, colour).sort((a, b) => (a.square < b.square ? -1 : 1)), `step 2 ${fen}`);
      assert.deepEqual(checkingMoves(fen).map(lan).sort(), bruteStep3(fen), `step 3 ${fen}`);
      assert.deepEqual(captures(fen).map((c) => ({ lan: lan(c), defenders: c.defenders.length })).sort((a, b) => (a.lan < b.lan ? -1 : 1)), bruteStep4(fen), `step 4 ${fen}`);
      assert.deepEqual(threats(fen).map((t) => `${lan(t)}:${t.mover}:${t.targets.map((x) => x.square).sort().join(",")}`).sort(),
        bruteStep5(fen).map((s) => { const [a, b, c] = s.split(":"); return `${a}:${b}:${c.split(",").sort().join(",")}`; }).sort(), `step 5 ${fen}`);
    }
  }
  assert.ok(positions > 50, `${positions} positions`);
});
