import { test } from "node:test";
import assert from "node:assert/strict";
import { Game } from "../../public/js/game.js";
import { buildReview } from "../../public/js/review.js";
import { REVIEW_KEY, clearReview, loadReview, saveReview } from "../../public/js/storage.js";

function memoryStorage() {
  const map = new Map();
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k), map };
}

function finishedGame() {
  const g = new Game({ colour: "white", level: "beginner" });
  g.playerMove("e2", "e4");
  g.computerMove("e7e5");
  g.playerMove("d1", "h5");
  g.resign();
  return g;
}
const moment = {
  type: "opening", ply: 2, moveNumber: 2, fenBefore: "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2",
  played: "d1h5", playedPiece: "q", better: "g1f3", betterPiece: "n", betterScore: 50, betterOutcome: 0, points: 0, rule: "queenEarly",
};

test("C9 storage: the lesson is saved and loads back for the same finished game", () => {
  const s = memoryStorage();
  const g = finishedGame();
  const review = buildReview(g, [moment], g.result());
  saveReview(s, review);
  assert.deepEqual(loadReview(s, g), review);
  clearReview(s);
  assert.equal(loadReview(s, g), null);
});

test("C9 storage: corrupt, unknown or another game's lesson is thrown away", () => {
  const g = finishedGame();
  const good = buildReview(g, [moment], g.result());
  const cases = [
    "{not json",
    JSON.stringify({ ...good, version: 9 }),
    JSON.stringify({ ...good, game: "something else" }),
    JSON.stringify({ ...good, moments: [{ ...moment, better: "g1g5" }] }),
    JSON.stringify({ ...good, moments: [{ ...moment, rule: "<script>" }] }),
    JSON.stringify({ ...good, lesson: "__proto__" }),
    JSON.stringify([good]),
    "null",
  ];
  for (const text of cases) {
    const s = memoryStorage();
    s.setItem(REVIEW_KEY, text);
    assert.equal(loadReview(s, g), null, text.slice(0, 60));
    assert.equal(s.getItem(REVIEW_KEY), null, "thrown away");
  }
});
