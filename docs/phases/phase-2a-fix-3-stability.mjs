// Fix round 3: analyses each messy game in test/fixtures/messy-games.json 3 times back to back
// and checks that the findings, moments and lesson are identical each time.
// Usage (from the repo root): node docs/phases/phase-2a-fix-3-stability.mjs [runs]
import { readFileSync } from "node:fs";
import { createNodeEngine } from "../../test/engine/node-engine.mjs";
import { analyseGame, buildReview, lessonWords } from "../../public/js/review.js";
import { START_FEN } from "../../public/js/game.js";

const RUNS = Number(process.argv[2] ?? 3);
const { games } = JSON.parse(readFileSync(new URL("../../test/fixtures/messy-games.json", import.meta.url), "utf8"));
const engine = await createNodeEngine();
let same = 0;
for (const g of games) {
  const sigs = [];
  for (let i = 0; i < RUNS; i++) {
    const game = { startFen: START_FEN, moves: g.moves, colour: g.playerColour };
    const t = Date.now();
    const findings = await analyseGame({ engine, game });
    const review = buildReview(game, findings, { winner: null, reason: "resignation" });
    const sig = `lesson "${lessonWords(review).name}"; moments ${JSON.stringify(review.moments)}; findings ${findings.map((f) => `${f.moveNumber}:${f.type}:${f.played}>${f.better}`).join(" ")}`;
    sigs.push(sig);
    console.log(`game ${g.seed} run ${i + 1} (${Date.now() - t} ms): ${sig.replace(/moments \[.*?\]; /, `moments ${review.moments.map((m) => `${m.moveNumber}:${m.type}`).join(",")}; `)}`);
  }
  const ok = sigs.every((x) => x === sigs[0]);
  if (ok) same++;
  console.log(`game ${g.seed}: ${ok ? "IDENTICAL" : "DIFFERENT"} on ${RUNS} runs (moments compared in full)`);
}
console.log(`${same} of ${games.length} games identical on every run`);
process.exit(0);
