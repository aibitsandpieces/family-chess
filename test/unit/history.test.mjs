// Phase 2c: the history of finished games, the progress view's counts, and the move up or down
// suggestion.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  HISTORY_SETTINGS, addHistoryGame, addLessonCounts, emptyHistory, progress, resultFor, suggestion, validHistory,
} from "../../public/js/history.js";
import { LEVEL_IDS } from "../../public/js/levels.js";

let n = 0;
function game(over = {}) {
  n++;
  return {
    id: n.toString(16).padStart(4, "0"), date: "2026-12-06", level: "beginner", result: "win", onYourOwn: true, coach: true, playerMoves: 20,
    counts: { unprotected: 0, capture: 0, mate: 0 }, ...over,
  };
}
const historyOf = (games) => games.reduce(addHistoryGame, emptyHistory());

test("C5 progress: nothing is shown with fewer than 10 finished games", () => {
  assert.deepEqual(progress(emptyHistory()), { enough: false, need: 10 });
  assert.deepEqual(progress(historyOf(Array.from({ length: 9 }, () => game()))), { enough: false, need: 1 });
});

test("C5 progress: with 10 to 19 games only the last 10 are shown", () => {
  const p = progress(historyOf(Array.from({ length: 14 }, () => game({ counts: { unprotected: 1, capture: 0, mate: 0 } }))));
  assert.equal(p.enough, true);
  assert.equal(p.before, null);
  assert.equal(p.last.games, 10);
  assert.equal(p.last.lessons.unprotected, 10);
});

test("C5 progress: the last 10 games against the 10 before give the right counts", () => {
  const before = [
    ...Array.from({ length: 6 }, (_, i) => game({ counts: { unprotected: 2, capture: 1, mate: i === 0 ? 1 : 0 }, result: "loss", onYourOwn: false })),
    ...Array.from({ length: 4 }, () => game({ counts: null, result: "draw", level: "learner" })),
  ];
  const last = [
    ...Array.from({ length: 7 }, (_, i) => game({ counts: { unprotected: i < 3 ? 1 : 0, capture: 1, mate: 0 }, result: i < 5 ? "win" : "loss", onYourOwn: i < 4 })),
    ...Array.from({ length: 3 }, () => game({ counts: { unprotected: 0, capture: 0, mate: 2 }, level: "learner", result: "draw" })),
  ];
  const old = Array.from({ length: 5 }, () => game({ counts: { unprotected: 9, capture: 9, mate: 9 } })); // older than both groups
  const p = progress(historyOf([...old, ...before, ...last]));
  assert.equal(p.enough, true);
  assert.deepEqual(p.last.lessons, { unprotected: 3, capture: 7, mate: 6 });
  assert.equal(p.last.lessonGames, 10);
  assert.equal(p.last.onYourOwn, 3 + 4);
  assert.deepEqual(p.last.byLevel, { beginner: { win: 5, draw: 0, loss: 2 }, learner: { win: 0, draw: 3, loss: 0 } });
  assert.deepEqual(p.before.lessons, { unprotected: 12, capture: 6, mate: 1 });
  assert.equal(p.before.lessonGames, 6);
  assert.equal(p.before.onYourOwn, 4);
  assert.deepEqual(p.before.byLevel, { beginner: { win: 0, draw: 0, loss: 6 }, learner: { win: 0, draw: 4, loss: 0 } });
});

test("C5 progress: lesson counts are left out when fewer than 5 games in a group have a lesson", () => {
  const games = Array.from({ length: 10 }, (_, i) => game({ counts: i < 4 ? { unprotected: 1, capture: 1, mate: 1 } : null }));
  const p = progress(historyOf(games));
  assert.equal(p.last.lessons, null);
  assert.equal(p.last.lessonGames, 4);
  assert.equal(HISTORY_SETTINGS.minLessons, 5);
});

test("C5 progress: a game is added once, and its lesson counts once", () => {
  const g = game({ counts: null });
  let h = addHistoryGame(emptyHistory(), g);
  assert.equal(addHistoryGame(h, g), h);
  h = addLessonCounts(h, g.id, { unprotected: 2, capture: 1, mate: 0, opening: 3 });
  assert.deepEqual(h.games[0].counts, { unprotected: 2, capture: 1, mate: 0 });
  h = addLessonCounts(h, g.id, { unprotected: 9, capture: 9, mate: 9, opening: 0 });
  assert.equal(h.games[0].counts.unprotected, 2);
  let many = emptyHistory();
  for (let i = 0; i < 70; i++) many = addHistoryGame(many, game());
  assert.equal(many.games.length, 60);
  assert.deepEqual(resultFor({ winner: "white" }, "white"), "win");
  assert.deepEqual(resultFor({ winner: "black" }, "white"), "loss");
  assert.deepEqual(resultFor({ winner: null }, "white"), "draw");
});

// ---- The suggestion (criterion 7) ----

const tenAt = (level, wins, draws, extra = {}) => Array.from({ length: 10 }, (_, i) => game({ level, result: i < wins ? "win" : i < wins + draws ? "draw" : "loss", ...extra }));

test("C7 levels: 70 per cent or more over the last 10 unaided games suggests the next level up", () => {
  assert.deepEqual(suggestion(historyOf(tenAt("beginner", 7, 0)), "beginner"), { direction: "up", to: "learner", wins: 7, draws: 0, losses: 3 });
  assert.deepEqual(suggestion(historyOf(tenAt("learner", 6, 2)), "learner"), { direction: "up", to: "improver", wins: 6, draws: 2, losses: 2 }, "a draw counts half: 7 out of 10");
  assert.equal(suggestion(historyOf(tenAt("beginner", 6, 1)), "beginner"), null, "6.5 out of 10");
  assert.equal(suggestion(historyOf(tenAt("club", 10, 0)), "club"), null, "nothing above Club");
});

test("C7 levels: below 30 per cent suggests the next level down", () => {
  assert.deepEqual(suggestion(historyOf(tenAt("improver", 2, 1)), "improver"), { direction: "down", to: "learner", wins: 2, draws: 1, losses: 7 });
  assert.equal(suggestion(historyOf(tenAt("improver", 3, 0)), "improver"), null, "exactly 30 per cent");
  assert.equal(suggestion(historyOf(tenAt("beginner", 0, 0)), "beginner"), null, "nothing below Beginner");
});

test("C7 levels: only the last 10 games at that level played on your own count", () => {
  assert.equal(suggestion(historyOf(tenAt("beginner", 9, 0).slice(0, 9)), "beginner"), null, "nine games are not enough");
  assert.equal(suggestion(historyOf(tenAt("beginner", 10, 0, { onYourOwn: false })), "beginner"), null, "games with help do not count");
  const mixed = [...tenAt("beginner", 0, 0), ...tenAt("learner", 10, 0), ...tenAt("beginner", 8, 0)];
  assert.equal(suggestion(historyOf(mixed), "beginner").direction, "up", "the last 10 at the level, other levels in between");
  assert.deepEqual(LEVEL_IDS, ["beginner", "learner", "improver", "club"]);
});

// ---- Checking saved data (criterion 8) ----

test("C8 history: corrupt saved history is thrown away, field by field", () => {
  const good = historyOf([game(), game({ counts: null })]);
  assert.ok(validHistory(JSON.parse(JSON.stringify(good))));
  const bad = [
    (s) => (s.version = 2),
    (s) => (s.extra = 1),
    (s) => (s.games = {}),
    (s) => (s.games[0].id = "<img>"),
    (s) => (s.games[0].level = "master"),
    (s) => (s.games[0].result = "won"),
    (s) => (s.games[0].date = "06/12/2026"),
    (s) => (s.games[0].onYourOwn = "yes"),
    (s) => (s.games[0].coach = 1),
    (s) => (s.games[0].playerMoves = 0),
    (s) => (s.games[0].playerMoves = 1.5),
    (s) => (s.games[0].counts = { unprotected: 1, capture: 0 }),
    (s) => (s.games[0].counts.mate = -1),
    (s) => (s.games[0].extra = true),
    (s) => s.games.push(s.games[0]),
    (s) => (s.games = Array.from({ length: 61 }, (_, i) => ({ ...s.games[0], id: i.toString(16) }))),
  ];
  for (const [i, change] of bad.entries()) {
    const s = JSON.parse(JSON.stringify(good));
    change(s);
    assert.equal(validHistory(s), null, `change ${i} must be refused`);
  }
});
