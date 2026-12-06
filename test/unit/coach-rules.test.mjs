// Phase 2b: the coach's rules that need no engine: the pass position, the reminder, the nudge's
// "just left" check, the warning budget, the fast-move note and "on your own".
import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { passPosition } from "../../public/js/patterns.js";
import {
  COACH_SETTINGS, addGame, emptyRecord, fastNote, isNewCapture, markLesson, reminderDue, warningBudget,
} from "../../public/js/coach.js";
import { newCoachData, onYourOwn } from "../../public/js/coach-state.js";
import { Game } from "../../public/js/game.js";
import { COACH_LEVELS } from "../../public/js/levels.js";

test("C2 C3 coach pass position: the other side to move, en passant cleared, castling rights kept, counters right", () => {
  // White has just pushed e2e4 in reply: black to move with an en passant square
  const fen = "rnbqkbnr/ppp1pppp/8/8/3pP3/5N2/PPPP1PPP/RNBQKB1R b KQkq e3 0 3";
  const pass = passPosition(fen);
  assert.equal(pass, "rnbqkbnr/ppp1pppp/8/8/3pP3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 4");
  assert.doesNotThrow(() => new Chess(pass));
  // white passes: same move number, black to move, castling rights unchanged
  assert.equal(passPosition("r3k2r/8/8/8/8/8/8/R3K2R w Kq - 5 20"), "r3k2r/8/8/8/8/8/8/R3K2R b Kq - 5 20");
});

test("C2 C3 coach pass position: refused when the side to move is in check (the swap would be illegal)", () => {
  // white is in check from the queen on h4: after a pass, black could take the king
  assert.equal(passPosition("rnb1kbnr/pppp1ppp/8/4p3/5PPq/8/PPPPP2P/RNBQKBNR w KQkq - 1 3"), null);
  assert.equal(passPosition("4k3/8/8/8/8/8/4r3/4K3 w - - 0 1"), null);
  assert.equal(passPosition("not a fen"), null);
  // the side not to move may be put in check by the pass: that is a legal position
  assert.ok(passPosition("4k3/8/8/8/8/8/8/R3K3 b - - 0 1"));
});

// A game with coach data, the player white, all Beginner features on.
function coachedGame(level = "beginner") {
  return new Game({ colour: "white", level, coach: newCoachData(level, true, COACH_LEVELS[level].warnings) });
}

// Plays the player's move (with a time) and the computer's reply.
function play(game, uci, ms, reply) {
  game.playerMove(uci.slice(0, 2), uci.slice(2, 4), uci[4], ms);
  if (reply) game.computerMove(reply);
}

const SLOW = 8000;
const FAST = 1200;
const OPENING = [["e2e4", "e7e5"], ["g1f3", "b8c6"], ["f1c4", "g8f6"], ["d2d3", "f8c5"], ["c2c3", "d7d6"], ["b1d2", "a7a6"], ["h2h3", "h7h6"]];

test("C6 coach reminder: shown after a very fast move from the player's 5th move on, not before", () => {
  const g = coachedGame();
  for (let i = 0; i < 3; i++) play(g, OPENING[i][0], FAST, OPENING[i][1]);
  assert.equal(reminderDue(g).due, false, "a fast 3rd move does not count");
  play(g, OPENING[3][0], SLOW, OPENING[3][1]);
  assert.equal(reminderDue(g).due, false, "a slow move does not count");
  play(g, OPENING[4][0], FAST, OPENING[4][1]);
  const due = reminderDue(g);
  assert.equal(due.due, true);
  assert.equal(due.reason, "fast");
  assert.equal(due.turnIndex, 6);
});

test("C6 coach reminder: shown just after a warning; never on two turns in a row; at most four a game", () => {
  const g = coachedGame();
  play(g, "e2e4", SLOW, "e7e5");
  g.coach.remindNext = true;
  assert.deepEqual(reminderDue(g), { due: true, reason: "warning", turnIndex: 2 });
  g.coach.lastReminder = 1; // shown before the previous move
  assert.equal(reminderDue(g).due, false, "never on consecutive turns");
  g.coach.lastReminder = 2; // already shown on this turn
  assert.equal(reminderDue(g).due, false);
  g.coach.lastReminder = -1;
  g.coach.counts.reminders = COACH_SETTINGS.remindersPerGame;
  assert.equal(reminderDue(g).due, false, "at most four");
  g.coach.counts.reminders = 0;
  g.coach.features.reminder = false;
  assert.equal(reminderDue(g).due, false, "only with the reminder on");
});

test("C6 coach reminder: no trigger from a timer or from a move that was the only legal one", () => {
  const g = coachedGame();
  for (let i = 0; i < 5; i++) play(g, OPENING[i][0], SLOW, OPENING[i][1]);
  assert.equal(reminderDue(g).due, false, "slow moves only: nothing, however long the game");
  // a fast 5th move that was the only legal move (out of check) does not count
  const g2 = new Game({ startFen: "r5k1/8/8/8/8/8/1P5P/7K w - - 0 1", colour: "white", level: "beginner", coach: newCoachData("beginner", true, 3) });
  for (const [p, c] of [["b2b3", "g8h8"], ["b3b4", "h8g8"], ["b4b5", "g8h8"], ["b5b6", "a8a1"]]) play(g2, p, SLOW, c);
  assert.equal(g2.legalMoves().length, 1);
  play(g2, "h1g2", FAST, "h8g8");
  assert.equal(reminderDue(g2).due, false);
});

test("C7 coach nudge: a free capture counts as just left only if it was not there before the computer's move", () => {
  // Before the computer's move: black to move; the white knight on e5 can take nothing.
  const before = "r1bqkb1r/pppp1ppp/2n2n2/4N3/4P3/8/PPPP1PPP/RNBQKB1R b KQkq - 0 4";
  // Black plays Nd4?? no: the bishop to d6 would be free? Use a knight left on g4 after Ng4.
  const capture = { square: "g4", captured: "n" };
  assert.equal(isNewCapture(before, capture), true, "the knight was not on g4 before");
  // The same piece already free before the computer's move: not new.
  const already = "r1bqkb1r/pppp1ppp/2n5/4N3/4P1n1/8/PPPP1PPP/RNBQKB1R b KQkq - 0 4";
  assert.equal(isNewCapture(already, { square: "g4", captured: "n" }), false);
  // The computer was in check before its move: the coach cannot tell, so no nudge.
  assert.equal(isNewCapture("4k3/8/8/8/8/8/8/4R1K1 b - - 0 1", { square: "e2", captured: "n" }), false);
});

test("C5 coach warning budget: shrinks by one for each clean game among the last five at the level, and grows back", () => {
  const entry = (n, over = {}) => ({
    id: n.toString(16).padStart(4, "0"), level: "beginner", date: "2026-12-06", playerMoves: 20, onYourOwn: false,
    warningsOn: true, warnings: 0, lesson: "clean", ...over,
  });
  let record = emptyRecord();
  assert.equal(warningBudget("beginner", record), 3);
  record = addGame(record, entry(1));
  assert.equal(warningBudget("beginner", record), 2);
  record = addGame(record, entry(2));
  record = addGame(record, entry(3));
  assert.equal(warningBudget("beginner", record), 0, "never below nothing");
  record = addGame(record, entry(4));
  assert.equal(warningBudget("beginner", record), 0);
  // games that are not clean bring it back as they push clean ones out of the last five
  for (let i = 5; i <= 9; i++) record = addGame(record, entry(i, { warnings: 1 }));
  assert.equal(warningBudget("beginner", record), 3);
  // a short game, a game with a lost piece in its lesson, or one with a warning is not clean
  for (const over of [{ playerMoves: 9 }, { lesson: "lost" }, { warnings: 2 }]) {
    assert.equal(warningBudget("beginner", addGame(emptyRecord(), entry(20, over))), 3, JSON.stringify(over));
  }
  // an unfinished lesson, another level, or warnings off do not count at all
  let mixed = emptyRecord();
  for (const [i, over] of [[30, { lesson: null }], [31, { level: "improver" }], [32, { warningsOn: false }]]) mixed = addGame(mixed, entry(i, over));
  assert.equal(warningBudget("beginner", mixed), 3);
  assert.equal(warningBudget("improver", mixed), 1);
  // only the last five finished games at the level are looked at
  let six = emptyRecord();
  six = addGame(six, entry(40));
  for (let i = 41; i <= 45; i++) six = addGame(six, entry(i, { lesson: "lost" }));
  assert.equal(warningBudget("beginner", six), 3);
  // the lesson's verdict is filled in later
  const pending = addGame(emptyRecord(), entry(50, { lesson: null }));
  assert.equal(warningBudget("beginner", markLesson(pending, entry(50).id, false)), 2);
  assert.equal(warningBudget("beginner", markLesson(pending, entry(50).id, true)), 3);
});

test("C9 coach fast-move note: only for a lesson mistake after a move faster than 3 seconds", () => {
  const lost = { type: "unprotected", lostPiece: "n" };
  assert.equal(fastNote(lost, 2900), "You moved quickly here. Taking a moment to check might have saved your knight.");
  assert.equal(fastNote(lost, 3000), null);
  assert.equal(fastNote(lost, null), null);
  assert.match(fastNote({ type: "capture", captured: "b", free: true }, 500), /free bishop/);
  // a capture the opponent could take back is never called free
  assert.equal(fastNote({ type: "capture", captured: "q", free: false }, 500), "You moved quickly here. Taking a moment to check might have helped you spot the queen you could win.");
  assert.match(fastNote({ type: "mate" }, 500), /checkmate/);
  assert.equal(fastNote({ type: "opening", rule: "queenEarly" }, 500), null);
});

test("C8 coach: a game is on your own only with no hints, warnings, nudges, take-backs or undos", () => {
  const g = coachedGame();
  assert.equal(onYourOwn(g), true);
  for (const key of ["hints", "nothingFound", "warnings", "nudges", "takeBacks"]) {
    const h = coachedGame();
    h.coach.counts[key] = 1;
    assert.equal(onYourOwn(h), false, key);
  }
  const reminded = coachedGame();
  reminded.coach.counts.reminders = 3;
  assert.equal(onYourOwn(reminded), true, "reminders do not count as help");
  const undone = coachedGame();
  play(undone, "e2e4", SLOW, "e7e5");
  undone.undo();
  assert.equal(onYourOwn(undone), false, "an undo counts as help");
  const old = new Game({ colour: "white", level: "beginner" });
  assert.equal(onYourOwn(old), true);
});
