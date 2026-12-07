// Phase 2e, criterion 3, with the real engine (the same file the browser uses, run in Node as
// test/unit/mates.test.mjs does): the computer's reply in a mate in two is the node-limited search's
// best move, the same on every run, and after it plain code always finds a checkmate.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { uciOf } from "../../public/js/patterns.js";
import { chooseDefence, fenAfter, matingMoves } from "../../public/js/mate-line.js";
import { createNodeEngine } from "../engine/node-engine.mjs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const positions = [
  ...JSON.parse(read("../fixtures/patterns.json")).positives.filter((x) => x.type === "mate" && x.mateIn === 2)
    .map((x) => ({ fen: x.fen, first: x.answer, from: `pattern ${x.id}` })),
  ...JSON.parse(read("../../public/data/puzzles.json")).mate2.slice(0, 6).map((x) => {
    const moves = x.moves.split(" ");
    return { fen: fenAfter(x.fen, moves[0]), first: moves[1], from: `puzzle ${x.id}` };
  }),
  { fen: "k7/8/2K5/8/8/8/8/7R w - - 0 1", first: "c6b6", from: "quiet" },
  { fen: "r1bq3r/pp1nbkp1/2p1p2p/8/2BP4/1PN3P1/P3QP1P/3R1RK1 w - - 0 20", first: "e2e6", from: "two replies" },
];

const engine = await createNodeEngine();
after(() => engine.terminate());

test("C3 mate line engine: the reply is the engine's, identical on three runs, legal, and a checkmate always follows", async () => {
  for (const p of positions) {
    const fen = fenAfter(p.fen, p.first);
    const legal = new Chess(fen).moves({ verbose: true }).map(uciOf);
    const runs = [];
    for (let i = 0; i < 3; i++) runs.push(await chooseDefence(engine, fen));
    assert.equal(runs[0].by, "engine", p.from);
    assert.ok(legal.includes(runs[0].reply), p.from);
    assert.deepEqual(runs[1], runs[0], `${p.from}: run 2`);
    assert.deepEqual(runs[2], runs[0], `${p.from}: run 3`);
    assert.ok(matingMoves(fenAfter(fen, runs[0].reply)).length > 0, `${p.from}: no checkmate after the reply`);
  }
});
