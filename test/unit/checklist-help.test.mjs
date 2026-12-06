// Phase 2d criteria 4 and J25: the checklist's Show me counts as help, kept in version 2's coach data
// as `checks`, checked field by field; a game saved before Phase 2d (no checks) still loads; tampered
// values are thrown away; a version 1 game has nowhere to count it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Game } from "../../public/js/game.js";
import { countCheck, newCoachData, onYourOwn } from "../../public/js/coach-state.js";
import { GAME_KEY, loadGame, saveGame } from "../../public/js/storage.js";

function memoryStorage() {
  const map = new Map();
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k), map };
}

test("C4 checklist help: a new game counts checks from 0; each Show me adds one and the game is no longer on your own", () => {
  for (const on of [true, false]) {
    const g = new Game({ colour: "white", level: "beginner", coach: newCoachData("beginner", on, 3) });
    assert.equal(g.coach.counts.checks, 0);
    assert.equal(onYourOwn(g), true);
    assert.equal(countCheck(g), true);
    assert.equal(countCheck(g), true);
    assert.equal(g.coach.counts.checks, 2);
    assert.equal(onYourOwn(g), false);
    const s = memoryStorage();
    saveGame(s, g);
    const back = loadGame(s);
    assert.equal(back.coach.counts.checks, 2);
    assert.equal(onYourOwn(back), false);
  }
});

test("C4 checklist help: a version 2 game saved before Phase 2d (no checks) still loads and counts as 0", () => {
  const g = new Game({ colour: "white", level: "beginner", coach: newCoachData("beginner", true, 3) });
  const data = JSON.parse(JSON.stringify(g));
  delete data.coach.counts.checks;
  const s = memoryStorage();
  s.setItem(GAME_KEY, JSON.stringify(data));
  const back = loadGame(s);
  assert.ok(back);
  assert.equal(back.coach.counts.checks, undefined);
  assert.equal(onYourOwn(back), true);
  assert.equal(countCheck(back), true);
  assert.equal(back.coach.counts.checks, 1);
  saveGame(s, back);
  assert.equal(loadGame(s).coach.counts.checks, 1);
});

test("C4 checklist help: tampered checks counts are thrown away", () => {
  const g = new Game({ colour: "white", level: "beginner", coach: newCoachData("beginner", true, 3) });
  for (const bad of [-1, 1.5, "1", null, true, 100001]) {
    const data = JSON.parse(JSON.stringify(g));
    data.coach.counts.checks = bad;
    const s = memoryStorage();
    s.setItem(GAME_KEY, JSON.stringify(data));
    assert.equal(loadGame(s), null, String(bad));
    assert.equal(s.getItem(GAME_KEY), null);
  }
  const data = JSON.parse(JSON.stringify(g));
  data.coach.counts.Checks = 0; // an unknown key is still refused
  const s = memoryStorage();
  s.setItem(GAME_KEY, JSON.stringify(data));
  assert.equal(loadGame(s), null);
});

test("C4 checklist help: a version 1 game (no coach data) has nowhere to count Show me", () => {
  const g = new Game({ colour: "white", level: "beginner" });
  assert.equal(g.coach, null);
  assert.equal(countCheck(g), false);
});
