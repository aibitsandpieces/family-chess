import { test } from "node:test";
import assert from "node:assert/strict";
import { Game } from "../../public/js/game.js";
import { GAME_KEY, PREFS_KEY, clearGame, loadGame, loadPrefs, safeStorage, saveGame, savePrefs } from "../../public/js/storage.js";

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    map,
  };
}

test("C11 storage: a saved game loads back with position, colour, level and undo count", () => {
  const s = memoryStorage();
  const g = new Game({ colour: "white", level: "club" });
  g.playerMove("e2", "e4");
  g.computerMove("c7c5");
  g.undo();
  g.playerMove("d2", "d4");
  saveGame(s, g);
  const back = loadGame(s);
  assert.equal(back.fen(), g.fen());
  assert.equal(back.colour, "white");
  assert.equal(back.level, "club");
  assert.equal(back.undoCount, 1);
});

test("C11 storage: corrupt or unknown saved data is thrown away, not used", () => {
  for (const text of ["{not json", JSON.stringify({ version: 99 }), JSON.stringify({ version: 1, moves: ["x"] })]) {
    const s = memoryStorage();
    s.setItem(GAME_KEY, text);
    assert.equal(loadGame(s), null);
    assert.equal(s.getItem(GAME_KEY), null);
  }
  const empty = memoryStorage();
  assert.equal(loadGame(empty), null);
  saveGame(empty, new Game({ colour: "white", level: "beginner" }));
  clearGame(empty);
  assert.equal(loadGame(empty), null);
});

test("C2 storage: last colour and level choices are remembered, with safe defaults", () => {
  const s = memoryStorage();
  assert.deepEqual(loadPrefs(s), { colour: "white", level: "beginner" });
  savePrefs(s, { colour: "random", level: "improver" });
  assert.deepEqual(loadPrefs(s), { colour: "random", level: "improver" });
  s.setItem(PREFS_KEY, JSON.stringify({ colour: "purple", level: "club" }));
  assert.deepEqual(loadPrefs(s), { colour: "white", level: "beginner" });
  s.setItem(PREFS_KEY, "{bad");
  assert.deepEqual(loadPrefs(s), { colour: "white", level: "beginner" });
});

test("C11 storage: a saved game or choice naming a level such as constructor, __proto__ or toString is not used", () => {
  for (const level of ["constructor", "__proto__", "toString"]) {
    const s = memoryStorage();
    const good = new Game({ colour: "white", level: "beginner" }).toJSON();
    s.setItem(GAME_KEY, JSON.stringify({ ...good, level }));
    assert.equal(loadGame(s), null, level);
    assert.equal(s.getItem(GAME_KEY), null, level);
    s.setItem(PREFS_KEY, JSON.stringify({ colour: "black", level }));
    assert.deepEqual(loadPrefs(s), { colour: "white", level: "beginner" }, level);
  }
});

test("C11 storage: when the device storage is full or blocked, nothing throws and the failure is reported once", () => {
  let reported = 0;
  const full = {
    getItem: () => null,
    setItem: () => {
      throw new Error("QuotaExceededError");
    },
    removeItem: () => {},
  };
  const s = safeStorage(() => full, () => reported++);
  const g = new Game({ colour: "white", level: "beginner" });
  saveGame(s, g);
  savePrefs(s, { colour: "black", level: "club" });
  assert.equal(reported, 1);
  assert.equal(s.failed, true);

  let blockedReports = 0;
  const blocked = safeStorage(() => {
    throw new Error("SecurityError");
  }, () => blockedReports++);
  assert.equal(loadGame(blocked), null);
  assert.deepEqual(loadPrefs(blocked), { colour: "white", level: "beginner" });
  saveGame(blocked, g);
  clearGame(blocked);
  assert.equal(blockedReports, 1);

  const fine = safeStorage(() => memoryStorage(), () => assert.fail("should not report"));
  saveGame(fine, g);
  assert.equal(fine.failed, false);
});
