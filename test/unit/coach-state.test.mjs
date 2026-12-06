// Phase 2b: the coach data saved with a game (version 2), the Coach switch, the record of recent
// games and the mistakes kept for later practice. Anything corrupt is thrown away.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Game, START_FEN } from "../../public/js/game.js";
import { newCoachData } from "../../public/js/coach-state.js";
import { COACH_LEVELS, LEVELS } from "../../public/js/levels.js";
import { COACH_KEY, MISTAKES_KEY, RECORD_KEY, coachOnFor, gameId } from "../../public/js/coach.js";
import {
  GAME_KEY, loadCoachSettings, loadGame, loadMistakes, loadRecord, saveCoachSetting, saveGame, saveMistakes, saveRecord,
} from "../../public/js/storage.js";

function memoryStorage() {
  const map = new Map();
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k), map };
}

test("C10 coach settings: the Coach switch defaults per level (Beginner all, Improver warning and hints, Club off)", () => {
  assert.equal(coachOnFor(null, "beginner"), true);
  assert.equal(coachOnFor(null, "improver"), true);
  assert.equal(coachOnFor(null, "club"), false);
  const b = newCoachData("beginner", true, 3);
  assert.deepEqual(b.features, { hints: true, warning: true, reminder: true, nudge: true });
  assert.deepEqual(b.budgets, { hints: 5, warnings: 3, nudges: 2 });
  const i = newCoachData("improver", true, 2);
  assert.deepEqual(i.features, { hints: true, warning: true, reminder: false, nudge: false });
  assert.deepEqual(i.budgets, { hints: 3, warnings: 2, nudges: 0 });
  const off = newCoachData("club", false, 1);
  assert.deepEqual(off.features, { hints: false, warning: false, reminder: false, nudge: false });
  assert.deepEqual(off.budgets, { hints: 0, warnings: 0, nudges: 0 });
  const clubOn = newCoachData("club", true, 1);
  assert.deepEqual(clubOn.features, { hints: true, warning: true, reminder: false, nudge: false });
});

test("C10 coach settings: the switch is remembered per level on the device; corrupt settings are thrown away", () => {
  const s = memoryStorage();
  assert.equal(loadCoachSettings(s), null);
  saveCoachSetting(s, "beginner", false);
  saveCoachSetting(s, "club", true);
  const back = loadCoachSettings(s);
  assert.equal(coachOnFor(back, "beginner"), false);
  assert.equal(coachOnFor(back, "club"), true);
  assert.equal(coachOnFor(back, "improver"), true, "a level never set keeps its default");
  for (const bad of ["{not json", JSON.stringify({ version: 2, on: {} }), JSON.stringify({ version: 1, on: { expert: true } }),
    JSON.stringify({ version: 1, on: { beginner: "yes" } }), JSON.stringify({ version: 1, on: {}, extra: 1 }), '{"version":1,"on":{"__proto__":true}}', '{"version":1,"on":{"constructor":false}}']) {
    s.setItem(COACH_KEY, bad);
    assert.equal(loadCoachSettings(s), null, bad);
    assert.equal(s.getItem(COACH_KEY), null, bad);
  }
});

function coachedGame() {
  return new Game({ colour: "white", level: "beginner", coach: newCoachData("beginner", true, 3) });
}

test("C8 coach game save: version 2 keeps the coach settings, help counts and move times; version 1 still loads, coach off", () => {
  const g = coachedGame();
  g.playerMove("e2", "e4", undefined, 2345);
  g.computerMove("e7e5");
  g.coach.counts.hints = 2;
  g.coach.counts.warnings = 1;
  const json = JSON.parse(JSON.stringify(g));
  assert.equal(json.version, 2);
  assert.deepEqual(json.coach.moveTimes, [2300, null]);
  const back = Game.fromJSON(json);
  assert.deepEqual(back.coach, g.coach);
  assert.equal(back.fen(), g.fen());
  const old = Game.fromJSON({ version: 1, startFen: START_FEN, moves: ["e2e4"], colour: "white", level: "beginner", undoCount: 0, resigned: false });
  assert.equal(old.coach, null);
  assert.equal(old.toJSON().version, 1, "a game without coach data is still saved as version 1");
});

test("C8 coach game save: corrupt version 2 data is thrown away, not used", () => {
  const good = (() => {
    const g = coachedGame();
    g.playerMove("e2", "e4", undefined, 1000);
    g.computerMove("e7e5");
    return JSON.parse(JSON.stringify(g));
  })();
  const variant = (f) => {
    const copy = JSON.parse(JSON.stringify(good));
    f(copy);
    return copy;
  };
  const bad = [
    variant((d) => delete d.coach),
    variant((d) => (d.coach = null)),
    variant((d) => (d.extra = 1)),
    variant((d) => (d.coach.counts.hints = -1)),
    variant((d) => (d.coach.counts.hints = 1.5)),
    variant((d) => delete d.coach.counts.takeBacks),
    variant((d) => (d.coach.counts.surprise = 0)),
    variant((d) => (d.coach.moveTimes = [1000])),
    variant((d) => (d.coach.moveTimes = [1000, 500])), // the computer's move never has a time
    variant((d) => (d.coach.moveTimes = ["<b>1000</b>", null])),
    variant((d) => (d.coach.features.reminder = "yes")),
    variant((d) => (d.coach.on = false)), // features on with the switch off
    variant((d) => (d.coach.budgets.warnings = 99)),
    variant((d) => (d.coach.lastReminder = -2)),
    variant((d) => (d.coach.hintPly = 7)),
    variant((d) => (d.resigned = "no")),
    variant((d) => { d.level = "club"; d.coach.features.reminder = true; }), // Club has no reminder
  ];
  for (const data of bad) assert.throws(() => Game.fromJSON(data), JSON.stringify(data.coach ?? data));
  const s = memoryStorage();
  for (const data of bad) {
    s.setItem(GAME_KEY, JSON.stringify(data));
    assert.equal(loadGame(s), null);
    assert.equal(s.getItem(GAME_KEY), null);
  }
  s.setItem(GAME_KEY, JSON.stringify(good));
  assert.ok(loadGame(s));
});

test("C4 C8 coach take-back: takes back only the player's move before the reply, counts as a take-back, not an undo", () => {
  const g = coachedGame();
  g.playerMove("e2", "e4", undefined, 900);
  g.computerMove("e7e5");
  g.playerMove("d1", "h5", undefined, 700);
  const before = g.fens[1];
  assert.equal(g.takeBack(), true);
  assert.equal(g.fen(), before);
  assert.deepEqual(g.moves, ["e2e4", "e7e5"]);
  assert.deepEqual(g.coach.moveTimes, [900, null]);
  assert.equal(g.coach.counts.takeBacks, 1);
  assert.equal(g.undoCount, 0);
  assert.equal(g.takeBack(), false, "nothing to take back on the player's turn");
  g.playerMove("g1", "f3", undefined, 4000);
  g.computerMove("b8c6");
  g.undo();
  assert.deepEqual(g.coach.moveTimes, [900, null], "undo takes the move times back too");
  assert.equal(g.undoCount, 1);
});

test("C8 coach save: a hint or nudge on a turn later taken back is forgotten, so the save stays valid and gives no stale free hint", () => {
  const g = coachedGame();
  g.playerMove("e2", "e4", undefined, 5000);
  g.computerMove("e7e5");
  g.playerMove("g1", "f3", undefined, 5000);
  g.computerMove("b8c6");
  g.coach.hintPly = g.moves.length; // the hint on this turn was paid for (as the hint button does)
  g.coach.nudgedPly = g.moves.length;
  g.coach.counts.hints = 1;
  g.undo();
  assert.equal(g.coach.hintPly, -1);
  assert.equal(g.coach.nudgedPly, -1);
  assert.ok(Game.fromJSON(JSON.parse(JSON.stringify(g))), "the game reloads after hint, undo");
  // reaching half-move 4 again by other moves: no free hint left over
  g.playerMove("d2", "d4", undefined, 5000);
  g.computerMove("d7d5");
  assert.equal(g.moves.length, 4);
  assert.notEqual(g.coach.hintPly, g.moves.length);
  // a take-back on the hinted turn keeps it (the same position comes back)
  g.coach.hintPly = g.moves.length;
  g.playerMove("c1", "f4", undefined, 5000);
  g.takeBack();
  assert.equal(g.coach.hintPly, g.moves.length);
});

test("C8 coach record and mistakes: saved and loaded back; corrupt or tampered data is thrown away", () => {
  const s = memoryStorage();
  const id = gameId(START_FEN, ["e2e4"]);
  assert.match(id, /^[0-9a-f]{16}$/);
  assert.deepEqual(loadRecord(s), { version: 1, games: [] });
  const entry = { id, level: "beginner", date: "2026-12-06", playerMoves: 12, onYourOwn: false, warningsOn: true, warnings: 1, lesson: null };
  saveRecord(s, { version: 1, games: [entry] });
  assert.deepEqual(loadRecord(s).games, [entry]);
  const mistake = {
    date: "2026-12-06", level: "beginner", fenBefore: "2r3k1/p1q2pp1/Q3p2p/b1Np4/2nP1P2/4P1P1/5K1P/2B1N3 b - - 3 33",
    played: "c7b6", better: "c8b8", lostPiece: "r", lostSquare: "c8", takenBack: true,
  };
  saveMistakes(s, { version: 1, items: [mistake] });
  assert.deepEqual(loadMistakes(s).items, [mistake]);
  const badRecords = [
    { version: 2, games: [] }, { version: 1, games: [{ ...entry, id: "<img src=x>" }] }, { version: 1, games: [{ ...entry, level: "expert" }] },
    { version: 1, games: [{ ...entry, lesson: "maybe" }] }, { version: 1, games: [{ ...entry, extra: 1 }] },
    { version: 1, games: new Array(11).fill(entry) },
  ];
  for (const bad of badRecords) {
    s.setItem(RECORD_KEY, JSON.stringify(bad));
    assert.deepEqual(loadRecord(s), { version: 1, games: [] }, JSON.stringify(bad));
    assert.equal(s.getItem(RECORD_KEY), null);
  }
  const badMistakes = [
    { version: 1, items: [{ ...mistake, played: "<script>" }] }, { version: 1, items: [{ ...mistake, played: "a1a8" }] },
    { version: 1, items: [{ ...mistake, fenBefore: "<img onerror=alert(1)>" }] }, { version: 1, items: [{ ...mistake, lostPiece: "k" }] },
    { version: 1, items: [{ ...mistake, takenBack: "yes" }] }, { version: 1, items: new Array(101).fill(mistake) },
  ];
  for (const bad of badMistakes) {
    s.setItem(MISTAKES_KEY, JSON.stringify(bad));
    assert.deepEqual(loadMistakes(s), { version: 1, items: [] }, JSON.stringify(bad).slice(0, 80));
    assert.equal(s.getItem(MISTAKES_KEY), null);
  }
  s.setItem(MISTAKES_KEY, "{not json");
  assert.deepEqual(loadMistakes(s), { version: 1, items: [] });
});

test("C15 coach: the coach never changes how the computer plays (its settings and move choice read nothing of the coach)", async () => {
  const { readFileSync } = await import("node:fs");
  for (const file of ["choose-move.js", "slips.js", "engine.js"]) {
    const code = readFileSync(new URL(`../../public/js/${file}`, import.meta.url), "utf8");
    assert.ok(!/coach/i.test(code), `${file} mentions the coach`);
  }
  for (const id of Object.keys(LEVELS)) {
    assert.deepEqual(Object.keys(LEVELS[id]).filter((k) => /coach|hint|warning|nudge|reminder/i.test(k)), [], id);
    assert.ok(COACH_LEVELS[id]);
  }
});
