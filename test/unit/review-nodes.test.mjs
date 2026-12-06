// Agreed by the owner on 2026-12-05 (fix round 3): the after-game analysis and try judging use node-limited
// searches, each after a clean engine memory, so the same game gives the same lesson every run.
// The computer's own moves stay time-limited.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { Engine } from "../../public/js/engine.js";
import { LEVELS, LEVEL_IDS } from "../../public/js/levels.js";
import { analyseGame, judgeTry } from "../../public/js/review.js";
import { START_FEN } from "../../public/js/game.js";
import { uciOf } from "../../public/js/patterns.js";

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
      if (command.startsWith("go ")) setTimeout(() => { emit("info depth 3 multipv 1 score cp 10 pv e2e4"); emit("bestmove e2e4"); }, 2);
    },
  };
}

test("C8 engine: a level with a node count searches with go nodes; the computer's levels never do", async () => {
  const t = fakeTransport();
  const engine = new Engine(t);
  await engine.init();
  await engine.search(START_FEN, { movetimeMs: 100, multiPv: 1, skillLevel: 20, nodes: 12345 });
  assert.ok(t.sent.includes("go nodes 12345"));
  assert.ok(!t.sent.some((c) => c.startsWith("go movetime")));
  for (const id of LEVEL_IDS) assert.equal(LEVELS[id].nodes, undefined, `${id} must stay time-limited`);
});

// A pretend engine that records whether its memory was cleared before each search.
function recordingEngine() {
  const log = [];
  let clean = false;
  return {
    log,
    async newGame() {
      clean = true;
    },
    async search(fen, level) {
      log.push({ nodes: level.nodes, clean });
      clean = false;
      const first = uciOf(new Chess(fen).moves({ verbose: true })[0]);
      return { bestMove: first, lines: [{ multipv: 1, move: first, cp: 0, pv: [first] }] };
    },
  };
}

test("C8 review: every analysis and try search is node-limited and starts from a clean engine memory", async () => {
  const engine = recordingEngine();
  // quiet developing moves: several short looks in a row, with nothing between them
  await analyseGame({ engine, game: { startFen: START_FEN, moves: ["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "g8f6", "d2d3"], colour: "white" } });
  const moment = {
    type: "capture", fenBefore: "4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1", played: "e1f2", better: "d1d5", betterScore: 300, betterOutcome: 3, mateIn: undefined,
  };
  await judgeTry({ engine, moment, uci: "d1d4" });
  assert.ok(engine.log.length > 4);
  for (const s of engine.log) {
    assert.ok(Number.isInteger(s.nodes) && s.nodes > 0, "a node count");
    assert.equal(s.clean, true, "a clean memory first");
  }
});
