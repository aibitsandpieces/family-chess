// Acceptance criterion 7: the computer never plays an illegal move.
// Plays LEGALITY_GAMES complete games at each level against a random legal mover,
// checking every computer move with chess.js. LEGALITY_LEVELS=club runs one level only.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { LEGALITY_GAMES, LEVEL_IDS, STRENGTH_TARGETS } from "../../public/js/levels.js";
import { randomMove } from "./bots.mjs";
import { playGame } from "./harness.mjs";
import { createNodeEngine } from "./node-engine.mjs";

const levels = process.env.LEGALITY_LEVELS ? process.env.LEGALITY_LEVELS.split(",") : LEVEL_IDS;
const engine = await createNodeEngine();
after(() => engine.terminate());

for (const levelId of levels) {
  test(`C7 legality: ${levelId} plays only legal moves over ${LEGALITY_GAMES} complete games against a random mover`, async () => {
    let computerMoves = 0;
    const outcomes = {};
    for (let i = 0; i < LEGALITY_GAMES; i++) {
      const r = await playGame({
        engine, levelId, engineColour: i % 2 === 0 ? "white" : "black", bot: randomMove,
        seed: 7000 + i, maxPlies: STRENGTH_TARGETS.maxPlies,
      });
      assert.deepEqual(r.illegal, [], `game ${i}: illegal computer move`);
      assert.ok(r.reason !== "move cap" || r.plies === STRENGTH_TARGETS.maxPlies, `game ${i} ended early`);
      computerMoves += Math.ceil(r.plies / 2);
      outcomes[`${r.outcome}:${r.reason}`] = (outcomes[`${r.outcome}:${r.reason}`] ?? 0) + 1;
    }
    console.log(`legality ${levelId}: ${LEGALITY_GAMES} games, about ${computerMoves} computer moves, all legal. ${JSON.stringify(outcomes)}`);
  });
}
