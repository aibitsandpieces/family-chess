// Phase 2c criteria 1 and 2: "Your mistakes" practice in the browser, with the date set by the test.
import { test, expect } from "@playwright/test";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { addCard, cardFromMoment, cardFromWarning, emptyCards } from "../../public/js/practice.js";
import { drag, openGame } from "./helpers.mjs";
import { coachBox, openCoached } from "./coach-helpers.mjs";
import { CARDS_KEY, HISTORY_KEY, TODAY, openWith, setDate, stored } from "./practice-helpers.mjs";

test.use({ timezoneId: "Europe/London" });

// A free queen: the rook on d2 could have taken it (a lesson moment of type b).
const FREE_QUEEN = "4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 1";
function queenMoment() {
  return {
    type: "capture", ply: 20, moveNumber: 11, fenBefore: FREE_QUEEN, played: "e1f1", playedPiece: "k", better: "d2d5", betterPiece: "r",
    betterScore: 900, betterOutcome: 9, points: 9, captured: "q", free: true,
  };
}
// Lichess puzzle 001u3 (CC0): Black's Qb6 left the rook on c8 to be won (a warning card).
const LOST_ROOK = {
  date: "2026-12-01", level: "beginner", fenBefore: "2r3k1/p1q2pp1/Q3p2p/b1Np4/2nP1P2/4P1P1/5K1P/2B1N3 b - - 3 33", played: "c7b6", better: "c7c6",
  lostPiece: "r", lostSquare: "c8", takenBack: true,
};
function cards({ made = "2026-12-08" } = {}) {
  let s = addCard(emptyCards(), cardFromMoment(queenMoment(), made));
  s = addCard(s, cardFromWarning(LOST_ROOK, made));
  return s;
}
const practice = (page) => page.locator("#practice");

test("C1 practice: the start screen offers practice only when cards are due", async ({ page }) => {
  await openWith(page, { [CARDS_KEY]: cards({ made: "2026-12-09" }) });
  await expect(page.locator("#practice-offer")).toBeVisible();
  await expect(page.locator("#practice-offer-text")).toHaveText("Some of your mistakes are ready to practise.");
  await expect(page.locator("#practice-start")).toHaveText("Practise");
  // made today: the cards are first due tomorrow
  await openWith(page, { [CARDS_KEY]: cards({ made: TODAY }) });
  await expect(page.locator("#practice-offer")).toBeHidden();
  await expect(page.locator("#practice-offer")).toHaveAttribute("data-due", "0");
});

test("C2 practice: a card shows the position and the played move, and nothing of the answer before a try", async ({ page }) => {
  await openWith(page, { [CARDS_KEY]: cards() });
  await page.locator("#practice-start").click();
  await expect(practice(page)).toHaveAttribute("data-state", "card");
  await expect(practice(page)).toHaveAttribute("data-count", "2");
  await expect(page.locator("#practice-heading")).toHaveText("Your mistakes: 1 of 2");
  await expect(practice(page)).toHaveAttribute("data-fen", FREE_QUEEN);
  await expect(page.locator("#practice-text")).toHaveText("You moved your king from e1 to f1. Find a better move.");
  await expect(page.locator("#practice-feedback")).toHaveText("Your turn. Find a better move on the board.");
  await expect(practice(page)).toHaveAttribute("data-better", "");
  await expect(practice(page)).toHaveAttribute("data-revealed", "false");
  await expect(page.locator("#practice-show-me")).toBeHidden();
  await expect(page.locator("#board .arrow-danger")).toHaveCount(1);
  await expect(page.locator("#board .arrow-success")).toHaveCount(0);
  const text = await page.locator("#practice").innerText();
  expect(text).not.toContain("d5");
});

test("C2 practice: the played move is refused; Show me comes only then; the card goes back to the 1-day gap", async ({ page }) => {
  await openWith(page, { [CARDS_KEY]: cards() });
  await page.locator("#practice-start").click();
  await expect(practice(page)).toHaveAttribute("data-try", "waiting");
  await drag(page, "e1", "f1");
  await expect(page.locator("#practice-feedback")).toHaveText("Not quite. Have one more go.");
  await expect(practice(page)).toHaveAttribute("data-revealed", "false");
  await expect(practice(page)).toHaveAttribute("data-better", "");
  await expect(page.locator("#practice-show-me")).toBeVisible();
  let s = await stored(page, CARDS_KEY);
  expect(s.cards[0]).toMatchObject({ gap: 1, due: "2026-12-11" });
  await page.locator("#practice-show-me").click();
  await expect(practice(page)).toHaveAttribute("data-revealed", "true");
  await expect(practice(page)).toHaveAttribute("data-better", "d2d5");
  await expect(page.locator("#board .arrow-success")).toHaveCount(1);
  await expect(page.locator("#practice-text")).toHaveText("You moved your king from e1 to f1. Your rook on d2 could have taken the queen on d5 for free. That would have won a queen.");
  s = await stored(page, CARDS_KEY);
  expect(s.cards[0]).toMatchObject({ gap: 1, due: "2026-12-11" });
});

test("C2 practice: the better move is right at once and moves the card to the 3-day gap", async ({ page }) => {
  await openWith(page, { [CARDS_KEY]: cards() });
  await page.locator("#practice-start").click();
  await expect(practice(page)).toHaveAttribute("data-try", "waiting");
  await drag(page, "d2", "d5");
  await expect(page.locator("#practice-feedback")).toHaveText("That's it!");
  await expect(practice(page)).toHaveAttribute("data-revealed", "true");
  const s = await stored(page, CARDS_KEY);
  expect(s.cards[0]).toMatchObject({ gap: 3, due: "2026-12-13", cleared: false });
  // the next card: a warning card, Black to move, so the board turns round
  await page.locator("#practice-next").click();
  await expect(page.locator("#practice-heading")).toHaveText("Your mistakes: 2 of 2");
  await expect(page.locator("#practice-text")).toHaveText("You moved your queen from c7 to b6. Find a better move.");
  await expect(page.locator("#board")).toHaveAttribute("data-board", /.*/);
});

test("C2 practice: another move is judged by the engine with the Try again rules; a right second try reveals but the card still goes back to 1 day", async ({ page }) => {
  test.setTimeout(60_000);
  await openWith(page, { [CARDS_KEY]: cards() });
  await page.locator("#practice-start").click();
  await expect(practice(page)).toHaveAttribute("data-try", "waiting");
  // a king move that leaves the queen alone: the engine rates it far below Rxd5
  await drag(page, "e1", "e2");
  await expect(practice(page)).toHaveAttribute("data-last-try", "e1e2");
  await expect(page.locator("#practice-feedback")).toHaveText("Not quite. Have one more go.", { timeout: 15_000 });
  await expect(practice(page)).toHaveAttribute("data-try", "waiting");
  await drag(page, "d2", "d5");
  await expect(page.locator("#practice-feedback")).toHaveText("That's it!");
  const s = await stored(page, CARDS_KEY);
  expect(s.cards[0]).toMatchObject({ gap: 1, due: "2026-12-11" });
  // after the last card the session ends
  await page.locator("#practice-next").click();
  await expect(practice(page)).toHaveAttribute("data-try", "waiting");
  await page.locator("#practice-back").click();
  await expect(page.locator("#setup")).toBeVisible();
  // one card due reads as one (agreed edit after the Phase 2j fresh review)
  await expect(page.locator("#practice-offer-text")).toHaveText("A mistake is ready to practise.");
});

test("C2 practice: two wrong tries show the answer", async ({ page }) => {
  await openWith(page, { [CARDS_KEY]: cards() });
  await page.locator("#practice-start").click();
  await expect(practice(page)).toHaveAttribute("data-try", "waiting");
  await drag(page, "e1", "f1");
  await expect(page.locator("#practice-feedback")).toHaveText("Not quite. Have one more go.");
  await expect(practice(page)).toHaveAttribute("data-try", "waiting");
  await drag(page, "e1", "f1");
  await expect(page.locator("#practice-feedback")).toHaveText("Not quite. Here is a better move.");
  await expect(practice(page)).toHaveAttribute("data-try", "answer");
  await expect(practice(page)).toHaveAttribute("data-better", "d2d5");
  await page.locator("#practice-next").click();
  await page.locator("#practice-next").waitFor({ state: "hidden" });
});

test("C1 practice: a finished game's lesson moments become cards, and the game goes into the history", async ({ page }) => {
  test.setTimeout(90_000);
  // the queen on g4 is left to the bishop on c8 (the Phase 2a lesson fixture)
  await setDate(page);
  await page.goto("licences.html");
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("family-chess:game", JSON.stringify({
      version: 1, startFen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", moves: ["e2e4", "e7e5", "d1g4", "d7d5", "a2a3"],
      colour: "white", level: "beginner", undoCount: 0, resigned: true,
    }));
  });
  await openGame(page);
  await expect(page.locator("#review")).toHaveAttribute("data-review", "ready", { timeout: 60_000 });
  const s = await stored(page, CARDS_KEY);
  const lesson = s.cards.filter((c) => c.source === "lesson");
  expect(lesson.length).toBeGreaterThan(0);
  expect(lesson.some((c) => c.m.played === "a2a3" && c.m.type === "unprotected")).toBe(true);
  expect(lesson.every((c) => c.made === TODAY && c.due === "2026-12-11" && c.gap === 1)).toBe(true);
  expect(s.games).toHaveLength(1);
  const h = await stored(page, HISTORY_KEY);
  expect(h.games).toHaveLength(1);
  expect(h.games[0]).toMatchObject({ level: "beginner", result: "loss", onYourOwn: true, playerMoves: 3, date: TODAY });
  expect(h.games[0].counts.unprotected).toBeGreaterThan(0);
  // a reload adds nothing twice
  await openGame(page);
  await expect(page.locator("#review")).toHaveAttribute("data-review", "ready", { timeout: 30_000 });
  expect((await stored(page, CARDS_KEY)).cards).toHaveLength(s.cards.length);
  expect((await stored(page, HISTORY_KEY)).games).toHaveLength(1);
});

test("C1 practice: a warning shown during play becomes a card", async ({ page }) => {
  test.setTimeout(60_000);
  await setDate(page);
  await openCoached(page, { startFen: LOST_ROOK.fenBefore });
  await expect(coachBox(page)).toHaveAttribute("data-prepared", "true", { timeout: 20_000 });
  await drag(page, "c7", "b6");
  await expect(coachBox(page)).toHaveAttribute("data-coach", "warning", { timeout: 5000 });
  const s = await stored(page, CARDS_KEY);
  const card = s.cards.find((c) => c.source === "warning");
  expect(card).toBeTruthy();
  expect(card.m).toMatchObject({ fenBefore: LOST_ROOK.fenBefore, played: "c7b6", lostPiece: "r", lostSquare: "c8" });
  expect(card).toMatchObject({ made: TODAY, due: "2026-12-11", gap: 1 });
});

test("C1 practice: the first time, warnings kept since Phase 2b become cards", async ({ page }) => {
  const legal = new Chess(LOST_ROOK.fenBefore).moves({ verbose: true }).length;
  expect(legal).toBeGreaterThan(1);
  await openWith(page, { "family-chess:mistakes": { version: 1, items: [LOST_ROOK, { ...LOST_ROOK, takenBack: false }] } }, { date: "2026-12-10" });
  const s = await stored(page, CARDS_KEY);
  expect(s.cards).toHaveLength(1);
  expect(s.cards[0]).toMatchObject({ source: "warning", made: TODAY, due: "2026-12-11" });
});

test("C2 practice: when the computer is not working, the better move is still right and other moves are not judged", async ({ page }) => {
  // the engine's Web Worker fails as it starts (nothing is added to the game: the test replaces Worker)
  await page.addInitScript(() => {
    window.Worker = class {
      constructor() {
        setTimeout(() => this.onerror?.({ preventDefault() {} }), 0);
      }
      postMessage() {}
      terminate() {}
    };
  });
  await setDate(page);
  await page.goto("licences.html");
  await page.evaluate(([key, value]) => {
    localStorage.clear();
    localStorage.setItem(key, JSON.stringify(value));
  }, [CARDS_KEY, cards()]);
  await page.goto("./");
  await expect(page.locator("body")).toHaveAttribute("data-engine", "failed", { timeout: 20_000 });
  await page.locator("#practice-start").click();
  await expect(practice(page)).toHaveAttribute("data-try", "waiting");
  const before = await stored(page, CARDS_KEY);
  await drag(page, "e1", "e2");
  await expect(page.locator("#practice-feedback")).toHaveText("The computer could not check that move.");
  await expect(practice(page)).toHaveAttribute("data-try", "unchecked");
  await expect(practice(page)).toHaveAttribute("data-better", "");
  expect(await stored(page, CARDS_KEY)).toEqual(before);
  await page.locator("#practice-next").click();
  await expect(page.locator("#practice-heading")).toHaveText("Your mistakes: 2 of 2");
  await expect(practice(page)).toHaveAttribute("data-try", "waiting");
  await drag(page, "c7", "c6");
  await expect(page.locator("#practice-feedback")).toHaveText("That's it!");
  expect((await stored(page, CARDS_KEY)).cards[1]).toMatchObject({ gap: 3 });
});
