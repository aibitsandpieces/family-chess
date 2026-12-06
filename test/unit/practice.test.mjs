// Phase 2c "Your mistakes": cards from lesson moments and warnings, the 1, 3, 7 and 14 day
// gaps, sessions, judging and the saved cards. Dates are passed in, so the tests control them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import {
  GAPS, PRACTICE_SETTINGS, addCard, addDays, addLessonCards, answerCard, cardFromMoment, cardFromWarning, cardKey, dueCards, emptyCards,
  explanation, judgeCard, playedSentence, sessionCards, validCards,
} from "../../public/js/practice.js";
import { momentSentences } from "../../public/js/review.js";
import { uciOf } from "../../public/js/patterns.js";

// A knight left where a pawn takes it: 1. ... the knight on c3 went to d5? Kept simple: the facts
// only need to be legal and match the board.
const FEN = "4k3/8/4p3/8/8/2N5/8/4K3 w - - 0 1"; // white knight c3, black pawn e6
const FEN2 = "4k3/8/8/2p5/8/5N2/8/4K3 w - - 0 1"; // white knight f3, black pawn c5
const MATE_FEN = "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1"; // Ra8 is mate

function moment(fen, played, better, type = "unprotected", extra = {}) {
  const chess = new Chess(fen);
  const base = {
    type, ply: 10, moveNumber: 6, fenBefore: fen, played, playedPiece: chess.get(played.slice(0, 2)).type, better,
    betterPiece: chess.get(better.slice(0, 2)).type, betterScore: 50, betterOutcome: 0, points: 3,
  };
  if (type === "unprotected") return { ...base, lostSquare: played.slice(2, 4), lostPiece: "n", attacker: "p", attackerSquare: "e6", free: true, forPieces: [], ...extra };
  if (type === "capture") return { ...base, captured: "n", free: true, ...extra };
  if (type === "mate") return { ...base, mateIn: 1, ...extra };
  return { ...base, rule: "queenEarly", ...extra };
}
const warning = (fen, played, better) => ({
  date: "2026-12-06", level: "beginner", fenBefore: fen, played, better, lostPiece: "n", lostSquare: played.slice(2, 4), takenBack: false,
});

test("C1 practice: lesson moments of types a, b and c become cards, opening moments do not", () => {
  assert.equal(cardFromMoment(moment(FEN, "c3d5", "c3b5"), "2026-12-06").source, "lesson");
  assert.equal(cardFromMoment(moment(FEN, "c3d5", "c3b5", "capture"), "2026-12-06").m.type, "capture");
  assert.equal(cardFromMoment(moment(MATE_FEN, "g1f1", "a1a8", "mate"), "2026-12-06").m.type, "mate");
  assert.equal(cardFromMoment(moment(FEN, "c3d5", "c3b5", "opening"), "2026-12-06"), null);
  const store = addLessonCards(emptyCards(), "abc1", [moment(FEN, "c3d5", "c3b5"), moment(FEN2, "f3d4", "f3e5", "opening")], "2026-12-06");
  assert.equal(store.cards.length, 1);
  assert.deepEqual(store.games, ["abc1"]);
});

test("C1 practice: a warning becomes a card, and a game's lesson adds cards only once", () => {
  let store = addCard(emptyCards(), cardFromWarning(warning(FEN, "c3d5", "c3b5"), "2026-12-06"));
  assert.equal(store.cards.length, 1);
  assert.equal(store.cards[0].source, "warning");
  store = addLessonCards(store, "g1", [moment(FEN2, "f3d4", "f3e5")], "2026-12-06");
  const again = addLessonCards(store, "g1", [moment(FEN2, "f3d4", "f3e5")], "2026-12-20");
  assert.equal(again, store, "the same game adds nothing again");
});

test("C1 practice: no duplicates; a lesson moment and a warning for the same move are one card, with the lesson's facts", () => {
  let store = addCard(emptyCards(), cardFromWarning(warning(FEN, "c3d5", "c3b5"), "2026-12-06"));
  store = addCard(store, cardFromMoment(moment(FEN, "c3d5", "c3b5"), "2026-12-07"));
  assert.equal(store.cards.length, 1);
  assert.equal(store.cards[0].source, "lesson");
  assert.equal(store.cards[0].due, "2026-12-07", "the dates are kept");
  // the same position with other move numbers (half-move clock) is the same card
  const sameSpot = FEN.replace(" 0 1", " 4 9");
  store = addCard(store, cardFromWarning(warning(sameSpot, "c3d5", "c3b5"), "2026-12-08"));
  assert.equal(store.cards.length, 1);
  assert.equal(store.cards[0].key, cardKey(FEN, "c3d5"));
  // another move from the same position is another card
  store = addCard(store, cardFromWarning(warning(FEN, "c3b5", "c3e4"), "2026-12-08"));
  assert.equal(store.cards.length, 2);
});

test("C1 practice: a new card is due the next day, and right first answers move it to 3, 7 and 14 days, then clear it", () => {
  let store = addCard(emptyCards(), cardFromWarning(warning(FEN, "c3d5", "c3b5"), "2026-12-06"));
  const key = store.cards[0].key;
  assert.deepEqual(dueCards(store, "2026-12-06"), []);
  assert.equal(dueCards(store, "2026-12-07").length, 1);
  assert.equal(store.cards[0].gap, 1);
  store = answerCard(store, key, true, "2026-12-07");
  assert.equal(store.cards[0].gap, 3);
  assert.equal(store.cards[0].due, "2026-12-10");
  assert.deepEqual(dueCards(store, "2026-12-09"), []);
  // answered two days late: the next gap counts from the day of the answer
  store = answerCard(store, key, true, "2026-12-12");
  assert.equal(store.cards[0].gap, 7);
  assert.equal(store.cards[0].due, "2026-12-19");
  store = answerCard(store, key, true, "2026-12-19");
  assert.equal(store.cards[0].gap, 14);
  assert.equal(store.cards[0].due, "2027-01-02");
  assert.equal(store.cleared, 0);
  store = answerCard(store, key, true, "2027-01-02");
  assert.equal(store.cards[0].cleared, true);
  assert.equal(store.cleared, 1);
  assert.deepEqual(dueCards(store, "2027-06-01"), [], "a cleared card never comes back by itself");
  assert.deepEqual(GAPS, [1, 3, 7, 14]);
});

test("C1 C2 practice: a wrong first answer sends a card back to the 1-day gap", () => {
  let store = addCard(emptyCards(), cardFromWarning(warning(FEN, "c3d5", "c3b5"), "2026-12-06"));
  const key = store.cards[0].key;
  store = answerCard(store, key, true, "2026-12-07");
  store = answerCard(store, key, true, "2026-12-10");
  assert.equal(store.cards[0].gap, 7);
  store = answerCard(store, key, false, "2026-12-17");
  assert.equal(store.cards[0].gap, 1);
  assert.equal(store.cards[0].due, "2026-12-18");
});

test("C1 practice: a cleared card comes back at the 1-day gap when the same mistake is made again", () => {
  let store = addCard(emptyCards(), cardFromWarning(warning(FEN, "c3d5", "c3b5"), "2026-12-06"));
  const key = store.cards[0].key;
  for (const d of ["2026-12-07", "2026-12-10", "2026-12-17", "2026-12-31"]) store = answerCard(store, key, true, d);
  assert.equal(store.cards[0].cleared, true);
  store = addCard(store, cardFromMoment(moment(FEN, "c3d5", "c3b5"), "2027-02-01"));
  assert.equal(store.cards.length, 1);
  assert.equal(store.cards[0].cleared, false);
  assert.equal(store.cards[0].gap, 1);
  assert.equal(store.cards[0].due, "2027-02-02");
  assert.equal(store.cleared, 1, "the count of cleared cards never goes down");
});

test("C1 practice: a session has at most five cards, the most overdue first, then the oldest", () => {
  let store = emptyCards();
  const chess = new Chess("3qk3/8/8/8/8/8/8/RNB1KBNR w - - 0 1"); // a black queen, so no move here is a mate in two (changed after the Phase 2c fresh review)
  const moves = chess.moves({ verbose: true }).map(uciOf).slice(0, 8);
  const days = ["2026-12-03", "2026-12-01", "2026-12-05", "2026-12-01", "2026-12-02", "2026-12-04", "2026-12-06", "2026-12-07"];
  moves.forEach((mv, i) => {
    store = addCard(store, cardFromWarning({ ...warning(chess.fen(), mv, moves[(i + 1) % moves.length]), lostPiece: "n" }, days[i]));
  });
  const session = sessionCards(store, "2026-12-07");
  assert.equal(PRACTICE_SETTINGS.sessionCards, 5);
  assert.equal(session.length, 5);
  assert.deepEqual(session.map((c) => c.due), ["2026-12-02", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"]);
  assert.deepEqual(session.slice(0, 2).map((c) => c.m.played), [moves[1], moves[3]], "the same day: the older card first");
});

function rookPositions() {
  const fens = [];
  for (const wk of ["a1", "b1", "c1", "d1", "e1", "f1", "g1", "h1", "a2", "b2", "c2", "d2", "e2", "f2", "g2", "h2"]) {
    for (const r of ["a5", "b5", "c5", "d5", "e5", "f5", "g5", "h5", "a6", "b6", "c6", "d6", "e6", "f6"]) {
      const c = new Chess();
      c.clear();
      c.put({ type: "k", color: "w" }, wk);
      c.put({ type: "k", color: "b" }, "h8");
      c.put({ type: "r", color: "w" }, r);
      if (!c.isCheck()) fens.push(c.fen());
    }
  }
  return fens;
}
const rookCard = (fen) => {
  const ms = new Chess(fen).moves({ verbose: true }).filter((m) => m.piece === "r").map(uciOf);
  return cardFromWarning({ ...warning(fen, ms[0], ms[1]), lostPiece: "r" }, "2026-12-06");
};

test("C1 practice: at most 200 cards; the oldest cleared go first, then the oldest active", () => {
  const fens = rookPositions();
  assert.ok(fens.length > 202);
  assert.equal(PRACTICE_SETTINGS.maxCards, 200);
  let store = emptyCards();
  for (let i = 0; i < 200; i++) store = addCard(store, rookCard(fens[i]));
  const key3 = store.cards[3].key;
  for (const d of ["2026-12-07", "2026-12-10", "2026-12-17", "2026-12-31"]) store = answerCard(store, key3, true, d);
  store = addCard(store, rookCard(fens[200]));
  assert.equal(store.cards.length, 200);
  assert.equal(store.cards.some((c) => c.key === key3), false, "the cleared card went first");
  assert.equal(store.cards[0].m.fenBefore, fens[0]);
  store = addCard(store, rookCard(fens[201]));
  assert.equal(store.cards.length, 200);
  assert.equal(store.cards[0].m.fenBefore, fens[1], "then the oldest active card");
});

// ---- Checking saved cards (criterion 8) ----

function savedStore() {
  let store = addCard(emptyCards(), cardFromWarning(warning(FEN, "c3d5", "c3b5"), "2026-12-06"));
  store = addLessonCards(store, "a1b2c3", [moment(FEN2, "f3d4", "f3e5", "capture"), moment(MATE_FEN, "g1f1", "a1a8", "mate")], "2026-12-06");
  return JSON.parse(JSON.stringify(store));
}

test("C8 practice: well-formed saved cards are accepted", () => {
  assert.ok(validCards(savedStore()));
  assert.ok(validCards(emptyCards()));
});

test("C8 practice: corrupt saved cards are thrown away, field by field", () => {
  const bad = [
    (s) => (s.version = 2),
    (s) => (s.extra = 1),
    (s) => (s.cleared = -1),
    (s) => (s.cleared = "3"),
    (s) => (s.games = ["<img>"]),
    (s) => (s.cards = {}),
    (s) => (s.cards[0].gap = 2),
    (s) => (s.cards[0].due = "2026-13-40"),
    (s) => (s.cards[0].made = "yesterday"),
    (s) => (s.cards[0].cleared = "no"),
    (s) => (s.cards[0].source = "web"),
    (s) => (s.cards[0].key = "x"),
    (s) => (s.cards[0].extra = true),
    (s) => delete s.cards[0].due,
    (s) => (s.cards[0].m.played = "c3c7"), // not a legal move
    (s) => (s.cards[0].m.fenBefore = "<script>alert(1)</script>"),
    (s) => (s.cards[0].m.lostPiece = "<b>"),
    (s) => (s.cards[1].m.type = "opening"),
    (s) => (s.cards[1].m.betterPiece = "q"),
    (s) => (s.cards[2].m.mateIn = 3),
    (s) => s.cards.push(s.cards[0]), // a duplicate
    (s) => (s.cards = Array.from({ length: 201 }, () => s.cards[0])),
  ];
  for (const [i, change] of bad.entries()) {
    const s = savedStore();
    change(s);
    assert.equal(validCards(s), null, `change ${i} must be refused`);
  }
});

// ---- Judging (criterion 2) ----

const neverAsked = { newGame: async () => assert.fail("no engine"), search: async () => assert.fail("no engine") };

test("C2 practice: the played move is always refused and the better move accepted, with or without the engine", async () => {
  const card = cardFromWarning(warning(FEN, "c3d5", "c3b5"), "2026-12-06");
  assert.equal(await judgeCard({ engine: neverAsked, card, uci: "c3d5" }), "wrong");
  assert.equal(await judgeCard({ engine: neverAsked, card, uci: "c3b5" }), "right");
  assert.equal(await judgeCard({ engine: neverAsked, card, uci: "c3b5", engineOk: false }), "right");
  assert.equal(await judgeCard({ engine: neverAsked, card, uci: "e1f8" }), "wrong", "an illegal move");
});

test("C2 practice: without the engine any other move is left unjudged, except a mate on a mate card", async () => {
  const card = cardFromWarning(warning(FEN, "c3d5", "c3b5"), "2026-12-06");
  assert.equal(await judgeCard({ engine: neverAsked, card, uci: "c3e4", engineOk: false }), "unchecked");
  const mateCard = cardFromMoment(moment("6k1/5ppp/8/8/8/8/R7/R5K1 w - - 0 1", "g1f1", "a1a8", "mate"), "2026-12-06");
  assert.equal(await judgeCard({ engine: neverAsked, card: mateCard, uci: "a2a8", engineOk: false }), "right", "another mate in one");
  const broken = { newGame: async () => {}, search: async () => Promise.reject(new Error("stopped")) };
  assert.equal(await judgeCard({ engine: broken, card, uci: "c3e4" }), "unchecked", "an engine that stops answering");
});

// A pretend engine: one line per position, 0 for any other.
const key = (fen) => fen.split(" ").slice(0, 4).join(" ");
function fakeEngine(table) {
  return {
    async newGame() {},
    async search(fen) {
      const l = table[key(fen)];
      const first = uciOf(new Chess(fen).moves({ verbose: true })[0]);
      return { bestMove: l?.move ?? first, lines: [{ multipv: 1, move: l?.move ?? first, cp: l?.cp ?? 0, pv: [l?.move ?? first] }] };
    },
  };
}
const afterMove = (fen, uci) => {
  const c = new Chess(fen);
  c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4) });
  return c.fen();
};

test("C2 practice: a warning card is judged by the lesson's Try again rule, the better move scored by a fresh search", async () => {
  const card = cardFromWarning(warning(FEN, "c3d5", "c3b5"), "2026-12-06");
  // the better move scores +100 for White (-100 for Black to move after it); a try 120 cp worse is
  // within 150 cp, one 200 cp worse is not
  const engine = fakeEngine({
    [key(afterMove(FEN, "c3b5"))]: { cp: -100 },
    [key(afterMove(FEN, "c3e4"))]: { cp: 20 },
    [key(afterMove(FEN, "c3a4"))]: { cp: 100 },
  });
  assert.equal(await judgeCard({ engine, card, uci: "c3e4" }), "right");
  assert.equal(await judgeCard({ engine, card, uci: "c3a4" }), "wrong");
});

test("C2 practice: a lesson card uses its saved score for the better move", async () => {
  const card = cardFromMoment(moment(FEN, "c3d5", "c3b5", "unprotected", {}), "2026-12-06");
  card.m.betterScore = 300;
  const engine = fakeEngine({ [key(afterMove(FEN, "c3e4"))]: { cp: -160 }, [key(afterMove(FEN, "c3a4"))]: { cp: -140 } });
  assert.equal(await judgeCard({ engine, card, uci: "c3e4" }), "right", "160 is within 150 of 300");
  assert.equal(await judgeCard({ engine, card, uci: "c3a4" }), "wrong", "140 is not");
});

test("C2 practice: the words before and after the answer", () => {
  const card = cardFromWarning(warning(FEN, "c3d5", "c3b5"), "2026-12-06");
  assert.equal(playedSentence(card), "You moved your knight from c3 to d5.");
  assert.equal(explanation(card, momentSentences), "You moved your knight from c3 to d5. That left your knight on d5 where it could be taken. A better move was your knight from c3 to b5, which kept it safe.");
  const before = playedSentence(card);
  assert.ok(!before.includes("b5"), "nothing of the answer before a try");
  const lesson = cardFromMoment(moment(FEN2, "f3d4", "f3e5", "capture"), "2026-12-06");
  assert.equal(explanation(lesson, momentSentences), momentSentences(lesson.m).join(" "));
});

test("C1 practice: dates step over months and years", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
  assert.equal(addDays("2026-03-28", 3), "2026-03-31");
});
