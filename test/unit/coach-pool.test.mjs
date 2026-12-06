// Phase 2b: the coach's engines. Every coach search must be exactly what a search on its own
// gives (a clean engine memory straight before it), however many searches are asked for at once
// and however they are shared out (criterion 12: the same position always gives the same answer).
import { test } from "node:test";
import assert from "node:assert/strict";
import { cachedEngine, enginePool } from "../../public/js/coach.js";

// A pretend engine that, like the real Engine class, runs its commands one at a time in the order
// they were given, and logs them.
function fakeEngine(name, log) {
  let queue = Promise.resolve();
  const later = (what, value) => {
    const run = queue.then(() => new Promise((resolve) => setTimeout(() => {
      log.push(`${name}:${what}`);
      resolve(value);
    }, 5)));
    queue = run;
    return run;
  };
  return {
    newGame: () => later("new"),
    search: (fen) => later(`search ${fen}`, { bestMove: "a1a2", lines: [{ multipv: 1, move: "a1a2", cp: 0, pv: ["a1a2"] }] }),
    stop: () => {},
  };
}

const LEVEL = { multiPv: 1, nodes: 1000, skillLevel: 20, withPv: true };

test("C12 coach engines: searches asked for at once never split a clean memory from its search", async () => {
  for (const count of [1, 2]) {
    const log = [];
    const engines = Array.from({ length: count }, (_, i) => fakeEngine(`e${i}`, log));
    const eng = cachedEngine(enginePool(engines));
    await Promise.all(["p1", "p2", "p3", "p4", "p5"].map((fen) => eng.search(fen, LEVEL)));
    for (let i = 0; i < count; i++) {
      const mine = log.filter((l) => l.startsWith(`e${i}:`)).map((l) => l.split(":")[1]);
      assert.ok(mine.length > 0, `engine ${i} was used`);
      for (let k = 0; k < mine.length; k += 2) {
        assert.equal(mine[k], "new", `engine ${i}: ${mine.join(", ")}`);
        assert.match(mine[k + 1], /^search /, `engine ${i}: ${mine.join(", ")}`);
      }
    }
  }
});

test("C12 coach engines: with one engine and no pool given, searches asked for at once still run one after another", async () => {
  const log = [];
  const eng = cachedEngine(fakeEngine("e0", log));
  await Promise.all(["p1", "p2", "p3"].map((fen) => eng.search(fen, LEVEL)));
  assert.deepEqual(log.map((l) => l.split(":")[1]), ["new", "search p1", "new", "search p2", "new", "search p3"]);
});
