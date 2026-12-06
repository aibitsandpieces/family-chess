// Phase 2c behind rule for practice cards (agreed by the overseer after the Phase 2c truth check,
// 2026-12-06): no card when the better move's saved score still leaves the player 500 cp or more
// behind, the same setting as the coach's behind rule.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PRACTICE_SETTINGS, addLessonCards, cardFromFinding, cardFromMoment, cardFromWarning, emptyCards, tooFarBehind } from "../../public/js/practice.js";
import { COACH_SETTINGS } from "../../public/js/coach.js";

const FEN = "4k3/8/4p3/8/8/2N5/8/4K3 w - - 0 1";
const moment = (betterScore) => ({
  type: "unprotected", ply: 10, moveNumber: 6, fenBefore: FEN, played: "c3d5", playedPiece: "n", better: "c3b5", betterPiece: "n",
  betterScore, betterOutcome: 0, points: 3, lostSquare: "d5", lostPiece: "n", attacker: "p", attackerSquare: "e6", free: true, forPieces: [],
});
const warning = { date: "2026-12-06", level: "beginner", fenBefore: FEN, played: "c3d5", better: "c3b5", lostPiece: "n", lostSquare: "d5", takenBack: false };

test("C1 practice behind rule: the setting is the coach's behindCp (500 cp)", () => {
  assert.equal(PRACTICE_SETTINGS.behindCp, COACH_SETTINGS.behindCp);
  assert.equal(PRACTICE_SETTINGS.behindCp, 500);
});

test("C1 practice behind rule: no card from a lesson moment whose better move still leaves the player 500 cp or more behind", () => {
  assert.equal(cardFromMoment(moment(-500), "2026-12-06"), null);
  assert.equal(cardFromMoment(moment(-1705), "2026-12-06"), null);
  assert.ok(cardFromMoment(moment(-499), "2026-12-06"));
  assert.ok(cardFromMoment(moment(914), "2026-12-06"), "a winning side still gets its card");
  const store = addLessonCards(emptyCards(), "abc1", [moment(-1544)], "2026-12-06");
  assert.equal(store.cards.length, 0);
  assert.deepEqual(store.games, ["abc1"], "the game is still noted, so a reload adds nothing");
});

test("C1 practice behind rule: no card from a warning whose better move still leaves the player 500 cp or more behind", () => {
  assert.equal(cardFromWarning(warning, "2026-12-06", -500), null);
  assert.ok(cardFromWarning(warning, "2026-12-06", -499));
  assert.ok(cardFromWarning(warning, "2026-12-06"), "a warning kept since Phase 2b has no saved score: the rule cannot apply");
  assert.equal(tooFarBehind(null), false);
  assert.equal(tooFarBehind(undefined), false);
});

test("C1 practice behind rule: a warning shown during play passes its score for the better move", () => {
  const finding = { fenBefore: FEN, played: "c3d5", better: "c3b5", lostPiece: "n", lostSquare: "d5", betterScore: -620 };
  assert.equal(cardFromFinding(finding, "learner", "2026-12-06"), null);
  const card = cardFromFinding({ ...finding, betterScore: 120 }, "learner", "2026-12-06");
  assert.deepEqual(card.m, { ...warning, level: "learner" });
  assert.equal(card.due, "2026-12-07");
});
