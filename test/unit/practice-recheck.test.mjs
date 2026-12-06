// Phase 2c, after the re-check of the fresh review fixes (R2): loading saved cards runs only the
// cheap checks (shape, promotion, saved score); the played-move mate check runs only when a card is
// made and before a card is shown.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { cardKey, checkCards, prepareCard } from "../../public/js/practice.js";
import { forcesMateInTwo, uciOf } from "../../public/js/patterns.js";

const MATE2 = "7k/8/8/8/8/8/1R6/R5K1 w - - 0 1";
const forcing = new Chess(MATE2).moves({ verbose: true }).map(uciOf).find((m) => forcesMateInTwo(MATE2, m));
const neverAsked = { newGame: async () => assert.fail("no engine"), search: async () => assert.fail("no engine") };

// A saved warning card whose played move forces mate in two (it could not be made today, but a
// card saved earlier could hold it).
const card = {
  key: cardKey(MATE2, forcing), source: "warning", made: "2026-12-06", due: "2026-12-07", gap: 1, cleared: false,
  m: { date: "2026-12-06", level: "beginner", fenBefore: MATE2, played: forcing, better: "g1f1", lostPiece: "r", lostSquare: forcing.slice(2, 4), takenBack: false },
};

test("C8 practice recheck R2: loading cards does not run the played-move mate check; showing a card does", async () => {
  assert.ok(forcing);
  const checked = checkCards({ version: 1, cards: [card], cleared: 0, games: [] });
  assert.equal(checked.dropped, 0, "kept when loaded: only the cheap checks run");
  assert.deepEqual(await prepareCard({ engine: neverAsked, card }), { drop: true, moment: null }, "dropped before it is shown");
});
