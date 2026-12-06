// Fix round 2: runs the review's positions and the 40-move game through the lesson analysis N times.
// Usage (from the repo root): node docs/phases/phase-2a-fix-2-repeats.mjs 5
import { createNodeEngine } from "../../test/engine/node-engine.mjs";
import { analyseGame, buildReview, lessonWords, momentSentences } from "../../public/js/review.js";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { readFileSync } from "node:fs";
const e = await createNodeEngine();
const N = Number(process.argv[2] ?? 5);
const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const moves40 = JSON.parse(readFileSync(new URL("../../test/fixtures/game-40-moves.json", import.meta.url), "utf8")).moves;
const cases = [
  ["queen swap", "3r2k1/pp3ppp/8/3q4/7B/8/PP3PPP/3Q1RK1 w - - 0 1", ["d1d5"]],
  ["knight trade", "r2r2k1/pp3ppp/8/3n4/7B/4N3/PP3PPP/5RK1 w - - 0 1", ["e3d5"]],
  ["game move 28", "4r1k1/1Q3rpp/p3b3/q4B2/3N4/2NP4/nP4PP/2KR3R w - - 1 28", ["c1b1"]],
  ["game move 35", "1r1r2k1/3B2pp/p7/q4R2/3N4/2Nn4/bP4PP/2KR4 w - - 0 35", ["c1c2"]],
];
for (const [name, fen, moves] of cases) {
  for (let i = 1; i <= N; i++) {
    const f = await analyseGame({ engine: e, game: { startFen: fen, moves, colour: new Chess(fen).turn() === "w" ? "white" : "black" } });
    console.log(`${name} run ${i}: ${f.length ? f.map((x) => `${x.type}: ${momentSentences(x).join(" ")}`).join(" | ") : "no finding"}`);
  }
}
for (let i = 1; i <= N; i++) {
  const t = Date.now();
  const game = { startFen: START, moves: moves40, colour: "white" };
  const f = await analyseGame({ engine: e, game });
  const r = buildReview(game, f, { winner: "black", reason: "resignation" });
  console.log(`40-move game run ${i} (${Date.now() - t} ms): lesson "${lessonWords(r).name}"; moments ${r.moments.map((m) => `move ${m.moveNumber} ${m.type} ${m.played}`).join(", ")}; all findings ${f.map((x) => `${x.moveNumber}:${x.type}`).join(" ")}`);
}
process.exit(0);
