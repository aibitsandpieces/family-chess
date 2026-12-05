// Acceptance criterion 8: each level's score against the scripted greedy bot.
// Score = (wins + draws / 2) / games. Targets live in public/js/levels.js.
// STRENGTH_LEVELS=beginner runs one level only (CI runs the levels in parallel).
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { LEVEL_IDS, STRENGTH_TARGETS } from "../../public/js/levels.js";
import { greedyMove } from "./bots.mjs";
import { playGame, scoreOf } from "./harness.mjs";
import { createNodeEngine } from "./node-engine.mjs";

const levels = process.env.STRENGTH_LEVELS ? process.env.STRENGTH_LEVELS.split(",") : LEVEL_IDS;
const engine = await createNodeEngine();
after(() => engine.terminate());

for (const levelId of levels) {
  const target = STRENGTH_TARGETS[levelId];
  test(`C8 strength: ${levelId} scores between ${target.min * 100}% and ${target.max * 100}% over ${STRENGTH_TARGETS.games} games against the greedy bot`, async () => {
    const results = [];
    const started = Date.now();
    for (let i = 0; i < STRENGTH_TARGETS.games; i++) {
      const r = await playGame({
        engine, levelId, engineColour: i % 2 === 0 ? "white" : "black", bot: greedyMove,
        seed: 1000 + i, maxPlies: STRENGTH_TARGETS.maxPlies,
      });
      assert.deepEqual(r.illegal, []);
      results.push(r);
    }
    const s = scoreOf(results);
    const reasons = {};
    for (const r of results) reasons[`${r.outcome}:${r.reason}`] = (reasons[`${r.outcome}:${r.reason}`] ?? 0) + 1;
    console.log(`strength ${levelId}: ${JSON.stringify(s)} ${JSON.stringify(reasons)} in ${Math.round((Date.now() - started) / 1000)}s`);
    assert.ok(s.score >= target.min && s.score <= target.max, `${levelId} scored ${(s.score * 100).toFixed(1)}%`);
  });
}
