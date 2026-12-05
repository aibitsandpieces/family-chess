import { test } from "node:test";
import assert from "node:assert/strict";
import { Engine, parseInfo } from "../../public/js/engine.js";

// A pretend engine that answers like Stockfish and records every command.
function fakeTransport() {
  const sent = [];
  let emit = () => {};
  const t = {
    sent,
    onLine: (f) => (emit = f),
    send(command) {
      sent.push(command);
      if (command === "uci") queueMicrotask(() => emit("uciok"));
      if (command === "isready") queueMicrotask(() => emit("readyok"));
      if (command.startsWith("go ")) {
        setTimeout(() => {
          emit("info depth 5 seldepth 7 multipv 1 score cp 31 nodes 900 pv e2e4 e7e5");
          emit("info depth 5 seldepth 7 multipv 2 score mate -3 nodes 900 pv a2a3 e7e5");
          emit("bestmove e2e4 ponder e7e5");
        }, 5);
      }
      if (command === "stop") t.stopped = true;
    },
  };
  return t;
}

test("parseInfo: reads multipv, centipawn and mate scores and the first move", () => {
  assert.deepEqual(parseInfo("info depth 12 seldepth 18 multipv 2 score cp -45 nodes 1 pv g1f3 d7d5"), {
    multipv: 2, depth: 12, cp: -45, move: "g1f3",
  });
  assert.deepEqual(parseInfo("info depth 3 score mate 2 pv d1h5"), { multipv: 1, depth: 3, mate: 2, move: "d1h5" });
  assert.equal(parseInfo("info string NNUE evaluation"), null);
  assert.equal(parseInfo("bestmove e2e4"), null);
});

test("C6 Engine: searches use a time limit (go movetime), never a fixed depth", async () => {
  const t = fakeTransport();
  const engine = new Engine(t);
  await engine.init();
  const result = await engine.search("8/8/8/8/8/8/8/K6k w - - 0 1", { movetimeMs: 123, multiPv: 2, skillLevel: 4 });
  assert.ok(t.sent.includes("go movetime 123"));
  assert.ok(!t.sent.some((c) => /\bdepth\b/.test(c)), t.sent.join(" | "));
  assert.ok(t.sent.includes("setoption name Skill Level value 4"));
  assert.ok(t.sent.includes("setoption name MultiPV value 2"));
  assert.equal(result.bestMove, "e2e4");
  assert.deepEqual(result.lines.map((l) => l.move), ["e2e4", "a2a3"]);
});

test("Engine: searches queue one after another, and stop is sent only during a search", async () => {
  const t = fakeTransport();
  const engine = new Engine(t);
  await engine.init();
  engine.stop();
  assert.ok(!t.sent.includes("stop"));
  const level = { movetimeMs: 10, multiPv: 1, skillLevel: 0 };
  const a = engine.search("fen-a", level);
  const b = engine.search("fen-b", level);
  await new Promise((r) => setTimeout(r, 1));
  engine.stop();
  await Promise.all([a, b]);
  assert.ok(t.stopped);
  const positions = t.sent.filter((c) => c.startsWith("position"));
  assert.deepEqual(positions, ["position fen fen-a", "position fen fen-b"]);
});
