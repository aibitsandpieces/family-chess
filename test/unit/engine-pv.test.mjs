import { test } from "node:test";
import assert from "node:assert/strict";
import { Engine, parsePv } from "../../public/js/engine.js";

function fakeTransport() {
  const sent = [];
  let emit = () => {};
  return {
    sent,
    onLine: (f) => (emit = f),
    send(command) {
      sent.push(command);
      if (command === "uci") queueMicrotask(() => emit("uciok"));
      if (command === "isready") queueMicrotask(() => emit("readyok"));
      if (command.startsWith("go ")) {
        setTimeout(() => {
          emit("info depth 9 multipv 1 score cp 31 nodes 900 pv e2e4 e7e5 g1f3");
          emit("info depth 9 multipv 2 score mate 2 nodes 900 pv d1h5 g8f6 h5f7");
          emit("bestmove e2e4 ponder e7e5");
        }, 5);
      }
    },
  };
}

test("C1 review engine: parsePv reads the whole line of moves", () => {
  assert.deepEqual(parsePv("info depth 9 multipv 2 score cp 4 nodes 1 pv g1f3 d7d5 c2c4"), ["g1f3", "d7d5", "c2c4"]);
  assert.deepEqual(parsePv("info string NNUE evaluation"), []);
});

test("C1 review engine: with withPv each line carries its whole move list; without it, lines are unchanged", async () => {
  const engine = new Engine(fakeTransport());
  await engine.init();
  const withPv = await engine.search("8/8/8/8/8/8/8/K6k w - - 0 1", { movetimeMs: 50, multiPv: 2, skillLevel: 20, withPv: true });
  assert.deepEqual(withPv.lines.map((l) => l.pv), [["e2e4", "e7e5", "g1f3"], ["d1h5", "g8f6", "h5f7"]]);
  assert.equal(withPv.lines[1].mate, 2);
  const plain = await engine.search("8/8/8/8/8/8/8/K6k w - - 0 1", { movetimeMs: 50, multiPv: 2, skillLevel: 4 });
  assert.deepEqual(plain.lines[0], { multipv: 1, depth: 9, cp: 31, move: "e2e4" });
});
