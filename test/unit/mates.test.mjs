// Phase 2c checkmate practice: the start positions, the stalemate warning, the endings, the
// engine's defence and the saved record.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import {
  DRILLS, DRILL_IDS, defendingMove, drillState, emptyDrillRecord, markWon, takeStart, validDrillRecord, wouldStalemate,
} from "../../public/js/mates.js";
import { uciOf } from "../../public/js/patterns.js";
import { searchLevel } from "../../public/js/review.js";
import { createNodeEngine } from "../engine/node-engine.mjs";

const PIECES = { kq: "KQ", kr: "KR", rr: "KRR" };

test("C4 mates: three start positions for each drill, White to move, no check, not stalemate, nothing the king can take", () => {
  assert.deepEqual(DRILL_IDS, ["kq", "kr", "rr"]);
  for (const id of DRILL_IDS) {
    assert.equal(DRILLS[id].length, 3);
    for (const fen of DRILLS[id]) {
      const chess = new Chess(fen);
      assert.equal(chess.turn(), "w");
      assert.equal(chess.isCheck(), false);
      assert.equal(chess.isGameOver(), false);
      const white = chess.board().flat().filter((s) => s && s.color === "w").map((s) => s.type.toUpperCase()).sort().join("");
      const black = chess.board().flat().filter((s) => s && s.color === "b").map((s) => s.type);
      assert.equal(white, [...PIECES[id]].sort().join(""), `${id} ${fen}`);
      assert.deepEqual(black, ["k"]);
      // after any white move that keeps every piece safe there is a game: here, simply, the king
      // cannot take a piece if it were Black's move now
      const asBlack = new Chess(fen.replace(" w ", " b "));
      assert.equal(asBlack.isCheck(), false, `the black king is not in check: ${fen}`);
      assert.equal(asBlack.moves({ verbose: true }).some((m) => m.captured), false, fen);
    }
  }
});

test("C4 mates: a move that would be stalemate is spotted, a check or a mate is not", () => {
  const fen = "k7/8/8/1Q6/8/8/8/K7 w - - 0 1";
  assert.equal(wouldStalemate(fen, "b5b6"), true);
  assert.equal(wouldStalemate(fen, "b5b7"), false, "the king takes the queen: not stalemate");
  assert.equal(wouldStalemate(fen, "b5a5"), false, "check");
  assert.equal(wouldStalemate("k7/8/1K6/8/8/8/8/7Q w - - 0 1", "h1h8"), false, "checkmate is not stalemate");
  assert.equal(wouldStalemate(fen, "b5b9"), false, "not a move");
});

test("C4 mates: only checkmate counts as won; stalemate, a lost piece and the fifty-move rule do not", () => {
  assert.equal(drillState(new Chess("k7/1Q6/1K6/8/8/8/8/8 b - - 0 1")), "won");
  assert.equal(drillState(new Chess("k7/8/1Q6/8/8/8/8/K7 b - - 0 1")), "stalemate");
  assert.equal(drillState(new Chess("8/8/8/4k3/8/8/8/4K3 w - - 0 1")), "nomate");
  assert.equal(drillState(new Chess("8/8/8/4k3/8/8/8/R3K3 w - - 100 80")), "draw");
  assert.equal(drillState(new Chess(DRILLS.kq[0])), "playing");
});

test("C4 mates: the record keeps wins and the next start position, and corrupt data is thrown away (C8)", () => {
  let r = emptyDrillRecord();
  const seen = [];
  for (let i = 0; i < 4; i++) {
    const t = takeStart(r, "kr");
    seen.push(t.fen);
    r = t.record;
  }
  assert.deepEqual(seen, [DRILLS.kr[0], DRILLS.kr[1], DRILLS.kr[2], DRILLS.kr[0]]);
  r = markWon(r, "kq");
  assert.equal(r.won.kq, 1);
  assert.ok(validDrillRecord(JSON.parse(JSON.stringify(r))));
  const bad = [
    (s) => (s.version = 2),
    (s) => (s.won.kq = -1),
    (s) => (s.won.kq = "1"),
    (s) => (s.won.extra = 1),
    (s) => (s.next.kr = 3),
    (s) => delete s.next.rr,
    (s) => (s.extra = 1),
  ];
  for (const [i, change] of bad.entries()) {
    const s = JSON.parse(JSON.stringify(r));
    change(s);
    assert.equal(validDrillRecord(s), null, `change ${i} must be refused`);
  }
});

test("C4 mates: the defence is the engine's best move, asked with a node count after a clean memory", async () => {
  const asked = [];
  const engine = {
    newGame: async () => asked.push("new"),
    search: async (fen, level) => {
      asked.push(level);
      return { bestMove: "e5e6", lines: [{ multipv: 1, move: "e5e6", cp: -900 }] };
    },
  };
  const fen = new Chess(DRILLS.kq[0]).fen().replace(" w ", " b ");
  assert.equal(await defendingMove(engine, fen), "e5e6");
  assert.equal(asked[0], "new");
  assert.deepEqual(asked[1], searchLevel(1, 300));
  const wrong = { newGame: async () => {}, search: async () => ({ bestMove: "a1a2", lines: [{ multipv: 1, move: "a1a2" }] }) };
  await assert.rejects(defendingMove(wrong, fen), "an illegal answer is never played");
});

// Correct play wins: White's moves from the engine at full strength, Black's from the game's own
// defence, from the first start position of each drill (the truth check plays all nine).
const engine = await createNodeEngine();
after(() => engine.terminate());

for (const id of DRILL_IDS) {
  test(`C4 mates: ${id} can be won by correct play against the engine's defence, never through stalemate`, async () => {
    const chess = new Chess(DRILLS[id][0]);
    for (let i = 0; i < 80 && drillState(chess) === "playing"; i++) {
      if (chess.turn() === "w") {
        await engine.newGame();
        const r = await engine.search(chess.fen(), searchLevel(1, 150));
        const move = (r.lines.find((l) => l.multipv === 1) ?? r.lines[0]).move;
        assert.equal(wouldStalemate(chess.fen(), move), false);
        chess.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] });
      } else {
        const reply = await defendingMove(engine, chess.fen());
        assert.ok(chess.moves({ verbose: true }).map(uciOf).includes(reply));
        chess.move({ from: reply.slice(0, 2), to: reply.slice(2, 4) });
      }
    }
    assert.equal(drillState(chess), "won", chess.fen());
  });
}
