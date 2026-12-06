import { test } from "node:test";
import assert from "node:assert/strict";
import { LEGALITY_GAMES, LEVELS, LEVEL_IDS, REPLY_LIMIT_MS, STRENGTH_TARGETS } from "../../public/js/levels.js";

test("C2 levels: exactly Beginner, Learner, Improver and Club, in that order", () => {
  assert.deepEqual(LEVEL_IDS, ["beginner", "learner", "improver", "club"]);
  assert.deepEqual(LEVEL_IDS.map((id) => LEVELS[id].label), ["Beginner", "Learner", "Improver", "Club"]);
});

test("C6 levels: every level searches for a time limit and replies well inside 2 seconds", () => {
  assert.equal(REPLY_LIMIT_MS, 2000);
  for (const id of LEVEL_IDS) {
    const level = LEVELS[id];
    assert.ok(Number.isInteger(level.movetimeMs) && level.movetimeMs > 0, `${id} movetimeMs`);
    assert.equal(level.depth, undefined, `${id} must not use a fixed depth`);
    // search time plus a generous allowance for start-up and messaging stays under the limit
    assert.ok(Math.max(level.movetimeMs + 500, level.minReplyMs) < REPLY_LIMIT_MS, `${id} too slow`);
    assert.ok(level.minReplyMs >= 300 && level.minReplyMs <= 500, `${id} minReplyMs near 400`);
  }
});

test("levels: weakening is done in plain code, not only through Skill Level", () => {
  for (const id of LEVEL_IDS) {
    const level = LEVELS[id];
    assert.ok(level.multiPv >= 2, `${id} chooses among several candidates`);
    assert.ok(level.slipChance > 0 && level.slipChance < 1, `${id} has a set chance of a slip`);
    assert.ok(["legal", "candidates", "human"].includes(level.slipFrom), `${id} slipFrom`);
    assert.ok(Number.isInteger(level.skillLevel) && level.skillLevel >= 0 && level.skillLevel <= 20, `${id} skillLevel`);
  }
  // easier levels slip more often
  assert.ok(LEVELS.beginner.slipChance > LEVELS.improver.slipChance);
  assert.ok(LEVELS.improver.slipChance > LEVELS.club.slipChance);
});

test("C7 C8 levels: test sizes and strength targets are the ones the owner set", () => {
  assert.ok(LEGALITY_GAMES >= 20);
  assert.ok(STRENGTH_TARGETS.games >= 50);
  assert.equal(STRENGTH_TARGETS.maxPlies, 400);
  assert.deepEqual(STRENGTH_TARGETS.beginner, { min: 0.3, max: 0.7 });
  assert.deepEqual(STRENGTH_TARGETS.improver, { min: 0.8, max: 1 });
  assert.deepEqual(STRENGTH_TARGETS.club, { min: 0.95, max: 1 });
});
