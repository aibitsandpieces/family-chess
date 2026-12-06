// Phase 2b acceptance criterion 3: every hint, warning and nudge comes from an engine-confirmed
// fact. With a pretend engine that does not confirm what plain code sees, the coach says nothing;
// with one that does, it speaks. So the engine, not plain code alone, decides.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { cachedEngine, turnCheck, warningCheck } from "../../public/js/coach.js";
import { freeCaptures, loosePieces, uciOf } from "../../public/js/patterns.js";
import { START_FEN } from "../../public/js/game.js";

// A pretend engine: answers(fen) gives the lines for a position (side to move's view); any other
// position gets its first legal move scored 0.
function fakeEngine(answers = {}) {
  const searched = [];
  return {
    searched,
    newGame: async () => {},
    async search(fen, level) {
      searched.push(fen);
      assert.ok(level.nodes > 0, "every coach search has a node count");
      const lines = answers[fen] ?? [{ move: uciOf(new Chess(fen).moves({ verbose: true })[0]), cp: 0 }];
      return { bestMove: lines[0].move, lines: lines.map((l, i) => ({ multipv: i + 1, pv: [l.move], ...l })) };
    },
  };
}

const FREE_KNIGHT = "4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1";

test("C3 coach: a free capture that plain code sees but the engine does not confirm gives no hint and no nudge fact", async () => {
  assert.ok(freeCaptures(FREE_KNIGHT, 3, 3).some((f) => f.move === "d1d5"), "plain code sees the free knight");
  const refuse = fakeEngine({ [FREE_KNIGHT]: [{ move: "e1e2", cp: 0 }, { move: "d1d5", cp: -600 }] });
  const facts = await turnCheck({ engine: cachedEngine(refuse), startFen: FREE_KNIGHT, moves: [], colour: "white" });
  assert.equal(facts.hint.kind, "none");
  assert.equal(facts.capture, null);
  // the same position, when the engine does confirm it, gives the capture hint
  const after = new Chess(FREE_KNIGHT);
  after.move("Rxd5");
  const confirm = fakeEngine({ [FREE_KNIGHT]: [{ move: "d1d5", cp: 450 }, { move: "e1e2", cp: 0 }], [after.fen()]: [{ move: "e8e7", cp: -450 }] });
  const yes = await turnCheck({ engine: cachedEngine(confirm), startFen: FREE_KNIGHT, moves: [], colour: "white" });
  assert.equal(yes.hint.kind, "capture");
  assert.equal(yes.hint.move, "d1d5");
});

test("C3 coach: a mate the engine reports but plain code cannot prove gives no mate hint", async () => {
  const fen = "4k3/8/8/8/8/8/8/3QK3 w - - 0 1";
  const engine = fakeEngine({ [fen]: [{ move: "d1d7", mate: 1 }] });
  const facts = await turnCheck({ engine: cachedEngine(engine), startFen: fen, moves: [], colour: "white" });
  assert.notEqual(facts.hint.kind, "mate");
});

test("C3 coach: a piece plain code sees in danger is not called in danger unless the engine confirms it is lost", async () => {
  // White to move; the white knight on d4 is attacked by the e5 pawn.
  const fen = "4k3/8/8/4p3/3N4/8/8/4K3 w - - 0 1";
  const pass = "4k3/8/8/4p3/3N4/8/8/4K3 b - - 0 1";
  assert.ok(loosePieces(pass, "w", 3).some((l) => l.square === "d4"), "plain code sees the knight can be won after a pass");
  // the engine rates taking the knight as a blunder for Black (the take is far below Black's best)
  const take = new Chess(pass);
  take.move("exd4");
  const engine = fakeEngine({ [pass]: [{ move: "e8e7", cp: 0, pv: ["e8e7"] }], [take.fen()]: [{ move: "e1e2", cp: 900 }] });
  const facts = await turnCheck({ engine: cachedEngine(engine), startFen: fen, moves: [], colour: "white" });
  assert.notEqual(facts.hint.kind, "danger");
});

test("C3 coach: a move that leaves a piece where plain code says it can be won gets no warning unless the engine confirms", async () => {
  // White plays Nc4, where the d5 pawn attacks it; the pretend engine sees nothing wrong with it.
  const fen = "4k3/8/8/3p4/8/8/1N6/4K3 w - - 0 1";
  const after = new Chess(fen);
  after.move("Nc4");
  assert.ok(loosePieces(after.fen(), "w", 3).length > 0, "plain code sees the knight can be won");
  const engine = fakeEngine({ [fen]: [{ move: "b2d3", cp: 0 }, { move: "b2c4", cp: -10 }], [after.fen()]: [{ move: "e8e7", cp: 10 }] });
  const finding = await warningCheck({ engine: cachedEngine(engine), startFen: fen, moves: ["b2c4"], colour: "white" });
  assert.equal(finding, null);
  assert.ok(engine.searched.length > 0, "the engine was asked");
});

test("C3 C11 coach: a move that leaves nothing loose never asks the engine at all (no delay)", async () => {
  const engine = fakeEngine();
  const finding = await warningCheck({ engine: cachedEngine(engine), startFen: "4k3/8/8/8/8/8/1N6/4K3 w - - 0 1", moves: ["b2d3"], colour: "white" });
  assert.equal(finding, null);
  assert.equal(engine.searched.length, 0);
});

test("C12 coach: the remembered-results engine refuses work once it is cancelled, and never keeps a stopped answer", async () => {
  let live = true;
  const engine = fakeEngine();
  const cached = cachedEngine(engine, { live: () => live });
  const level = { multiPv: 1, nodes: 100, skillLevel: 20, withPv: true };
  await cached.search(FREE_KNIGHT, level);
  assert.equal(engine.searched.length, 1);
  await cached.search(FREE_KNIGHT, level);
  assert.equal(engine.searched.length, 1, "the same search is answered from memory");
  live = false;
  await assert.rejects(cached.search("4k3/8/8/8/8/8/8/4K2R w K - 0 1", level), /cancelled/);
  await assert.rejects(cached.search(FREE_KNIGHT, { ...level, nodes: 0 }), /nodes/);
});

test("C3 coach: 500 cp or more behind there is no capture or danger hint and no nudge fact; a mate or an opening reminder still comes", async () => {
  const after = new Chess(FREE_KNIGHT);
  after.move("Rxd5");
  const lines = (cp) => ({ [FREE_KNIGHT]: [{ move: "d1d5", cp }, { move: "e1e2", cp: cp - 50 }], [after.fen()]: [{ move: "e8e7", cp: -cp }] });
  const behind = await turnCheck({ engine: cachedEngine(fakeEngine(lines(-600))), startFen: FREE_KNIGHT, moves: [], colour: "white" });
  assert.equal(behind.hint.kind, "none");
  assert.equal(behind.capture, null);
  const justBehind = await turnCheck({ engine: cachedEngine(fakeEngine(lines(-499))), startFen: FREE_KNIGHT, moves: [], colour: "white" });
  assert.equal(justBehind.hint.kind, "capture", "499 cp behind still gets the capture hint");
  const opening = await turnCheck({ engine: cachedEngine(fakeEngine({ [START_FEN]: [{ move: "e2e4", cp: -700 }] })), startFen: START_FEN, moves: [], colour: "white" });
  assert.equal(opening.hint.kind, "opening");
  const mateFen = "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1";
  const mate = await turnCheck({ engine: cachedEngine(fakeEngine({ [mateFen]: [{ move: "d1d8", mate: 1 }] })), startFen: mateFen, moves: [], colour: "white" });
  assert.equal(mate.hint.kind, "mate");
});
