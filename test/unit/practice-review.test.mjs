// Phase 2c, after the fresh review: the card checks when a card is made, loaded and shown (S1, N2),
// saved cards checked one by one and the import kept apart (S2), puzzle and history dates (N4),
// and a lost piece ending checkmate practice (N5).
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import {
  CARDS_KEY, IMPORT_KEY, addCard, cardFromMoment, cardFromWarning, checkCards, dropCard, emptyCards, judgeCard, keepCard, prepareCard,
} from "../../public/js/practice.js";
import { importDone, loadCards, saveCards } from "../../public/js/storage.js";
import { emptyPuzzleRecord, markSolved, validPuzzleRecord } from "../../public/js/puzzles.js";
import { validHistory, validLast } from "../../public/js/history.js";
import { DRILLS, drillState } from "../../public/js/mates.js";
import { uciOf } from "../../public/js/patterns.js";
import { createNodeEngine } from "../engine/node-engine.mjs";

const FEN = "4k3/8/4p3/8/8/2N5/8/4K3 w - - 0 1";
// Black has a queen more: after Nb5 (the better move) White is still far behind.
const BEHIND = "3qk3/8/4p3/8/8/2N5/8/4K3 w - - 0 1";
const warning = (fen = FEN, played = "c3d5", better = "c3b5") => ({
  date: "2026-12-06", level: "beginner", fenBefore: fen, played, better, lostPiece: "n", lostSquare: played.slice(2, 4), takenBack: false,
});
const moment = (over = {}) => {
  const fen = over.fenBefore ?? FEN;
  const c = new Chess(fen);
  const played = over.played ?? "c3d5";
  const better = over.better ?? "c3b5";
  return {
    type: "capture", ply: 10, moveNumber: 6, fenBefore: fen, played, playedPiece: c.get(played.slice(0, 2)).type, better,
    betterPiece: c.get(better.slice(0, 2)).type, betterScore: 100, betterOutcome: 3, points: 3, captured: "n", free: true, ...over,
  };
};
const key = (fen) => fen.split(" ").slice(0, 4).join(" ");
function fakeEngine(table = {}) {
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
  c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return c.fen();
};
// A pretend device storage.
function memoryStorage(init = {}) {
  const data = new Map(Object.entries(init));
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k), data };
}

// ---- N2 and S1: the checks when a card is made ----

test("C1 practice review N2: no card when the better move promotes to anything but a queen", () => {
  const fen = "8/4P1k1/8/8/8/8/8/4K3 w - - 0 1";
  assert.equal(cardFromWarning(warning(fen, "e1d1", "e7e8n"), "2026-12-06"), null);
  assert.equal(cardFromWarning(warning(fen, "e1d1", "e7e8r"), "2026-12-06"), null);
  assert.ok(cardFromWarning(warning(fen, "e1d1", "e7e8q"), "2026-12-06"));
  assert.equal(cardFromMoment(moment({ fenBefore: fen, played: "e1d1", better: "e7e8b", betterPiece: "p" }), "2026-12-06"), null);
});

test("C1 practice review S1: no card when the played move is itself a mate in one or two (plain code)", () => {
  const mate1 = "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1"; // Ra8 is mate
  assert.equal(cardFromWarning(warning(mate1, "a1a8", "g1f1"), "2026-12-06"), null);
  assert.equal(cardFromMoment(moment({ fenBefore: mate1, played: "a1a8", better: "g1f1" }), "2026-12-06"), null);
  const mate2 = "7k/8/8/8/8/8/1R6/R5K1 w - - 0 1";
  const forcing = new Chess(mate2).moves({ verbose: true }).map(uciOf).find((m) => {
    const c = new Chess(afterMove(mate2, m));
    return !c.isCheckmate() && c.moves({ verbose: true }).every((r) => {
      c.move(r);
      const ok = c.moves({ verbose: true }).some((x) => {
        c.move(x);
        const mate = c.isCheckmate();
        c.undo();
        return mate;
      });
      c.undo();
      return ok;
    });
  });
  assert.ok(forcing);
  assert.equal(cardFromWarning(warning(mate2, forcing, "g1f1"), "2026-12-06"), null);
});

// ---- S1: the checks when cards are loaded and shown ----

test("C1 practice review S1: a saved lesson card far behind fails the checks when loaded", () => {
  const card = { ...cardFromMoment(moment(), "2026-12-06") };
  card.m = { ...card.m, betterScore: -600 };
  assert.equal(keepCard(card), false);
  const store = { version: 1, cards: [card, cardFromWarning(warning(FEN, "c3a4", "c3b5"), "2026-12-06")], cleared: 3, games: [] };
  const checked = checkCards(JSON.parse(JSON.stringify(store)));
  assert.equal(checked.dropped, 1);
  assert.deepEqual(checked.store.cards.map((c) => c.m.played), ["c3a4"]);
  assert.equal(checked.store.cleared, 3);
});

test("C1 practice review S1: a warning card is dropped quietly when its fresh search shows the player 500 cp or more behind", async () => {
  const card = cardFromWarning(warning(BEHIND), "2026-12-06");
  assert.ok(card, "an imported warning has no saved score, so it is made");
  const behind = fakeEngine({ [key(afterMove(BEHIND, "c3b5"))]: { cp: 520 } });
  assert.deepEqual(await prepareCard({ engine: behind, card }), { drop: true, moment: (await prepareCard({ engine: behind, card })).moment });
  const fine = fakeEngine({ [key(afterMove(BEHIND, "c3b5"))]: { cp: 480 } });
  const p = await prepareCard({ engine: fine, card });
  assert.equal(p.drop, false);
  assert.equal(p.moment.betterScore, -480);
  assert.deepEqual(await prepareCard({ engine: fine, card, engineOk: false }), { drop: false, moment: null });
  const broken = { newGame: async () => {}, search: async () => Promise.reject(new Error("stopped")) };
  assert.deepEqual(await prepareCard({ engine: broken, card }), { drop: false, moment: null });
  // a moment that shows the player far behind is never used to judge a try
  assert.equal(await judgeCard({ engine: fine, card, uci: "c3e4", moment: { ...p.moment, betterScore: -700 } }), "unchecked");
  assert.deepEqual(dropCard(addCard(emptyCards(), card), card.key).cards, []);
});

const engine = await createNodeEngine();
after(() => engine.terminate());

test("C1 practice review S1: fixture: an imported warning far behind is dropped by the real engine's fresh search", async () => {
  const card = cardFromWarning(warning(BEHIND), "2026-12-06");
  const p = await prepareCard({ engine, card });
  assert.equal(p.drop, true, `score ${p.moment?.betterScore}`);
  assert.ok(p.moment.betterScore <= -500);
  const fine = await prepareCard({ engine, card: cardFromWarning(warning(), "2026-12-06") });
  assert.equal(fine.drop, false);
});

// ---- S2: saved cards checked one by one; the import kept apart ----

test("C8 practice review S2: one bad card is dropped and the rest kept, with the cleared count", () => {
  const good = cardFromWarning(warning(FEN, "c3a4", "c3b5"), "2026-12-06");
  const store = { version: 1, cards: [{ ...good, gap: 2 }, good, { ...good }, cardFromWarning(warning(), "2026-12-06")], cleared: 7, games: ["ab"] };
  const checked = checkCards(JSON.parse(JSON.stringify(store)));
  assert.equal(checked.dropped, 2, "the bad gap and the duplicate");
  assert.equal(checked.store.cards.length, 2);
  assert.equal(checked.store.cleared, 7);
  assert.equal(checkCards({ ...store, version: 9 }), null);
  assert.equal(checkCards({ ...store, cleared: -1 }), null);
  assert.equal(checkCards({ ...store, cards: "x" }), null);
});

test("C8 practice review S2: loading drops a bad card and saves the rest; a store thrown away is not imported again", () => {
  const good = cardFromWarning(warning(FEN, "c3a4", "c3b5"), "2026-12-06");
  const s = memoryStorage({ [CARDS_KEY]: JSON.stringify({ version: 1, cards: [good, { ...good, key: "<b>" }], cleared: 4, games: [] }) });
  const loaded = loadCards(s);
  assert.equal(loaded.cards.length, 1);
  assert.equal(loaded.cleared, 4);
  assert.equal(JSON.parse(s.getItem(CARDS_KEY)).cards.length, 1, "saved again without the bad card");
  const t = memoryStorage({ [CARDS_KEY]: "{broken", [IMPORT_KEY]: "1" });
  assert.deepEqual(loadCards(t), emptyCards());
  assert.equal(t.getItem(CARDS_KEY), null);
  assert.equal(importDone(t), true, "the import mark is kept, so nothing is imported again");
  const u = memoryStorage();
  assert.equal(importDone(u), false);
  saveCards(u, emptyCards());
  assert.equal(u.getItem(IMPORT_KEY), "1", "saving cards marks the import as done");
});

// ---- N4: dates ----

test("C8 practice review N4: today's puzzle results are always kept, so a replay is not counted again", () => {
  let r = emptyPuzzleRecord();
  for (let i = 1; i <= 30; i++) r = markSolved(r, `2027-01-${String(i).padStart(2, "0")}`, "aaaa1");
  // the clock went back: today is older than every kept day
  r = markSolved(r, "2026-12-10", "bbbb1");
  assert.ok(r.days["2026-12-10"]);
  assert.equal(Object.keys(r.days).length, 30);
  const total = r.total;
  r = markSolved(r, "2026-12-10", "bbbb1");
  assert.equal(r.total, total);
  assert.ok(validPuzzleRecord(r));
  assert.equal(validPuzzleRecord({ version: 1, total: 0, days: { "2026-02-30": { solved: [], shown: [] } } }), null, "not a real date");
});

test("C8 practice review N4 N1: history dates must be real dates; the last recorded game is checked", () => {
  const g = { id: "ab", date: "2026-02-30", level: "beginner", result: "win", onYourOwn: true, coach: true, playerMoves: 3, counts: null };
  assert.equal(validHistory({ version: 1, games: [g] }), null);
  assert.ok(validHistory({ version: 1, games: [{ ...g, date: "2026-02-28" }] }));
  assert.ok(validLast({ version: 1, game: "abc", id: "def" }));
  assert.equal(validLast({ version: 1, game: "<x>", id: "def" }), null);
  assert.equal(validLast({ version: 1, game: "abc", id: "def", extra: 1 }), null);
});

// ---- N5: a lost piece ends checkmate practice ----

test("C4 mates review N5: the king taking any piece ends the practice, not won, even with one rook left", () => {
  const rr = DRILLS.rr[0]; // 8/8/8/4k3/8/8/8/R3K2R
  assert.equal(drillState(new Chess("8/8/8/4k3/8/8/8/4K2R w - - 0 2"), rr), "lost");
  assert.equal(drillState(new Chess("8/8/8/4k3/8/8/8/4K3 w - - 0 2"), DRILLS.kq[0]), "lost");
  assert.equal(drillState(new Chess("8/8/8/4k3/8/8/8/4K3 w - - 0 2"), DRILLS.kr[0]), "lost");
  assert.equal(drillState(new Chess("8/8/8/3k4/8/8/8/R3K2R w - - 0 2"), rr), "playing");
});
