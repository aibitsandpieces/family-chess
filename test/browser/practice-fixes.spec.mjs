// Phase 2c, after the fresh review: the browser side of S1, S2, S3, N1, N3, N6 and N7.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { addCard, cardFromMoment, cardFromWarning, emptyCards } from "../../public/js/practice.js";
import { puzzleStart, todaysPuzzles } from "../../public/js/puzzles.js";
import { fingerprint } from "../../public/js/review.js";
import { uciOf } from "../../public/js/patterns.js";
import { START_FEN, choose, drag, openGame } from "./helpers.mjs";
import { slowEngine } from "./coach-helpers.mjs";
import { CARDS_KEY, HISTORY_KEY, PUZZLES_KEY, TODAY, openWith, raw, setDate, stored } from "./practice-helpers.mjs";

test.use({ timezoneId: "Europe/London" });

const FREE_QUEEN = "4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 1";
const queenMoment = () => ({
  type: "capture", ply: 20, moveNumber: 11, fenBefore: FREE_QUEEN, played: "e1f1", playedPiece: "k", better: "d2d5", betterPiece: "r",
  betterScore: 900, betterOutcome: 9, points: 9, captured: "q", free: true,
});
const LOST_ROOK = {
  date: "2026-12-01", level: "beginner", fenBefore: "2r3k1/p1q2pp1/Q3p2p/b1Np4/2nP1P2/4P1P1/5K1P/2B1N3 b - - 3 33", played: "c7b6", better: "c7c6",
  lostPiece: "r", lostSquare: "c8", takenBack: true,
};
// Black has a queen more: after Nb5 White is still far behind (an imported warning has no score).
const BEHIND = { date: "2026-12-01", level: "beginner", fenBefore: "3qk3/8/4p3/8/8/2N5/8/4K3 w - - 0 1", played: "c3d5", better: "c3b5", lostPiece: "n", lostSquare: "d5", takenBack: false };
const practice = (page) => page.locator("#practice");
const puzzles = (page) => page.locator("#puzzles");

// ---- S1 ----

test("C1 practice review S1: a warning card whose fresh search shows the player far behind is dropped quietly, never shown", async ({ page }) => {
  await page.addInitScript(() => {
    window.__texts = [];
    new MutationObserver(() => {
      const t = document.getElementById("practice-text")?.textContent;
      if (t) window.__texts.push(t);
    }).observe(document, { subtree: true, childList: true, characterData: true });
  });
  await openWith(page, { [CARDS_KEY]: addCard(emptyCards(), cardFromWarning(BEHIND, "2026-12-08")) });
  await expect(page.locator("#practice-offer")).toBeVisible();
  await page.locator("#practice-start").click();
  await expect(practice(page)).toHaveAttribute("data-state", "done", { timeout: 15_000 });
  await expect(page.locator("#practice-text")).toHaveText("No mistakes to practise today.");
  expect((await stored(page, CARDS_KEY)).cards).toEqual([]);
  const texts = await page.evaluate(() => window.__texts);
  expect(texts.some((t) => t.includes("You moved"))).toBe(false);
});

test("C1 practice recheck R3: while a warning card's search runs, the text box says the card is being got ready", async ({ page }) => {
  await slowEngine(page, 20); // the fresh search of the better move now takes several seconds
  await openWith(page, { [CARDS_KEY]: addCard(emptyCards(), cardFromWarning(LOST_ROOK, "2026-12-08")) });
  await page.locator("#practice-start").click();
  await expect(page.locator("#practice-text")).toHaveText("Getting the card ready...");
  await expect(practice(page)).toHaveAttribute("data-try", "idle");
  await expect(page.locator("#practice-text")).toHaveText("You moved your queen from c7 to b6. Find a better move.", { timeout: 30_000 });
});

// ---- S2 ----

test("C8 practice review S2: a damaged card store is thrown away and never imported again", async ({ page }) => {
  await openWith(page, { [CARDS_KEY]: "{broken", "family-chess:cards-import": "1", "family-chess:mistakes": { version: 1, items: [LOST_ROOK] } });
  expect(await raw(page, CARDS_KEY)).toBeNull();
  await openGame(page);
  expect(await raw(page, CARDS_KEY)).toBeNull();
  await expect(page.locator("#practice-offer")).toBeHidden();
});

test("C8 practice review S2: one bad card is dropped and the other cards and the cleared count are kept", async ({ page }) => {
  const store = addCard(emptyCards(), cardFromMoment(queenMoment(), "2026-12-08"));
  store.cleared = 5;
  store.cards.push({ ...store.cards[0], key: "x", gap: 4 });
  await openWith(page, { [CARDS_KEY]: store, "family-chess:mistakes": { version: 1, items: [LOST_ROOK] } });
  // one card due reads as one (agreed edit after the Phase 2j fresh review)
  await expect(page.locator("#practice-offer-text")).toHaveText("A mistake is ready to practise.");
  const s = await stored(page, CARDS_KEY);
  expect(s.cards).toHaveLength(1);
  expect(s.cleared).toBe(5);
});

// ---- S3 ----

test("C5 progress review S3: lesson counts say how many games they come from, and the bars are per game", async ({ page }) => {
  let n = 0;
  const g = (over) => ({ id: (0x3000 + n++).toString(16), date: "2026-12-01", level: "beginner", result: "win", onYourOwn: true, coach: true, playerMoves: 20, counts: { unprotected: 0, capture: 0, mate: 0 }, ...over });
  const games = [
    ...Array.from({ length: 6 }, () => g({ counts: { unprotected: 2, capture: 0, mate: 0 } })),
    ...Array.from({ length: 4 }, () => g({ counts: null })),
    ...Array.from({ length: 10 }, (_, i) => g({ counts: { unprotected: i < 3 ? 1 : 0, capture: 0, mate: 0 } })),
  ];
  await openWith(page, { [HISTORY_KEY]: { version: 1, games } });
  await page.locator("#open-progress").click();
  const row = page.locator("#progress-body [data-row=given]");
  await expect(row).toHaveAttribute("data-last-games", "10");
  await expect(row).toHaveAttribute("data-before-games", "6");
  await expect(row.locator(".value")).toHaveText(["3 in 10 games", "12 in 6 games"]);
  // 0.3 a game against 2 a game: the bars say so
  expect(await row.locator(".bar").evaluateAll((bars) => bars.map((b) => b.style.width))).toEqual(["15%", "100%"]);
});

// ---- N1 ----

test("C5 progress review N1: the same moves played in two games, in one page load, are two entries in the history", async ({ page }) => {
  test.setTimeout(90_000);
  // the computer never answers (the test holds back every search), so each game is the same:
  // e2e4, then the player resigns (changed after the re-check: no reload between the games)
  await page.addInitScript(() => {
    const send = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message, ...rest) {
      if (typeof message === "string" && message.startsWith("go ")) return undefined;
      return send.call(this, message, ...rest);
    };
  });
  await openWith(page);
  for (let n = 1; n <= 2; n++) {
    await choose(page, "colour", "white");
    await choose(page, "level", "club");
    await page.locator("#start").click();
    await expect(page.locator("#controls")).toBeVisible();
    await drag(page, "e2", "e4");
    await expect(page.locator("#board")).toHaveAttribute("data-thinking", "true");
    await page.locator("#more").click(); // Phase 2d: Resign and New game are under More (agreed at the clarify gate, O1)
    await page.locator("#resign").click();
    await page.locator("#confirm-yes").click();
    await expect(page.locator("#status")).toHaveAttribute("data-outcome", "loss");
    await expect.poll(async () => (await stored(page, HISTORY_KEY))?.games.length ?? 0).toBe(n);
    if (n === 1) await page.locator("#new-game").click();
  }
  const [a, b] = (await stored(page, HISTORY_KEY)).games;
  expect(a.id).not.toBe(b.id);
  // a reload of the finished game adds nothing
  await openGame(page);
  expect((await stored(page, HISTORY_KEY)).games).toHaveLength(2);
});

// ---- N3 ----

test("C2 practice review N3: the end of a session says more are waiting when cards are still due", async ({ page }) => {
  test.setTimeout(90_000);
  let store = emptyCards();
  for (const wk of ["a1", "b1", "c1", "d1", "e1", "f1", "g1"]) {
    const c = new Chess();
    c.clear();
    c.put({ type: "k", color: "w" }, wk);
    c.put({ type: "k", color: "b" }, "h8");
    c.put({ type: "r", color: "w" }, "a5");
    const ms = c.moves({ verbose: true }).filter((m) => m.piece === "r" && !m.san.includes("+")).map(uciOf);
    const card = cardFromWarning({ ...LOST_ROOK, fenBefore: c.fen(), played: ms[0], better: ms[1], lostPiece: "r", lostSquare: ms[0].slice(2, 4) }, "2026-12-08");
    if (card) store = addCard(store, card);
  }
  expect(store.cards.length).toBeGreaterThanOrEqual(6);
  await openWith(page, { [CARDS_KEY]: store });
  await page.locator("#practice-start").click();
  for (let i = 0; i < 5; i++) {
    await expect(practice(page)).toHaveAttribute("data-try", "waiting", { timeout: 15_000 });
    const played = await practice(page).getAttribute("data-played");
    await drag(page, played.slice(0, 2), played.slice(2, 4));
    await expect(page.locator("#practice-show-me")).toBeVisible();
    await page.locator("#practice-show-me").click();
    await expect(practice(page)).toHaveAttribute("data-revealed", "true");
    await page.locator("#practice-next").click();
  }
  await expect(practice(page)).toHaveAttribute("data-state", "done");
  await expect(page.locator("#practice-heading")).toHaveText("Well done");
  // "Well done" only once, in the heading (changed after the re-check; the Version 11 words said it
  // twice until the Phase 2j fresh review, agreed edit)
  await expect(page.locator("#practice-text")).toHaveText("There are more when you want them: press Back, then Practise.");
});

const data = JSON.parse(readFileSync(new URL("../../public/data/puzzles.json", import.meta.url), "utf8"));

test("C3 puzzles review N3: after the first move of a longer puzzle the prompt changes to a true line", async ({ page }) => {
  const list = todaysPuzzles(data, TODAY);
  const longest = list.slice(4, 8).reduce((a, b) => (b.moves.split(" ").length > a.moves.split(" ").length ? b : a));
  expect(longest.moves.split(" ").length).toBeGreaterThan(2);
  const done = list.filter((p) => p.id !== longest.id).map((p) => p.id);
  await openWith(page, { [PUZZLES_KEY]: { version: 1, total: 9, days: { [TODAY]: { solved: done, shown: [] } } } });
  await page.locator("#open-puzzles").click();
  await expect(puzzles(page)).toHaveAttribute("data-puzzle", longest.id);
  await expect(puzzles(page)).toHaveAttribute("data-input", "on");
  await expect(page.locator("#puzzles-text")).toContainText("Find the move that wins a piece.");
  const first = longest.moves.split(" ")[1];
  await drag(page, first.slice(0, 2), first.slice(2, 4));
  await expect(puzzles(page)).toHaveAttribute("data-step", "3");
  const colour = puzzleStart(longest).fen.split(" ")[1] === "w" ? "White" : "Black";
  await expect(page.locator("#puzzles-text")).toHaveText(`Keep going. Find the next move. You play ${colour}.`);
});

test("C3 puzzles review N3: the tenth puzzle of the day says at once that all ten are done", async ({ page }) => {
  const list = todaysPuzzles(data, TODAY);
  const last = list[0];
  await openWith(page, { [PUZZLES_KEY]: { version: 1, total: 9, days: { [TODAY]: { solved: list.slice(1).map((p) => p.id), shown: [] } } } });
  await page.locator("#open-puzzles").click();
  await expect(puzzles(page)).toHaveAttribute("data-puzzle", last.id);
  await expect(puzzles(page)).toHaveAttribute("data-input", "on");
  const move = last.moves.split(" ")[1];
  await drag(page, move.slice(0, 2), move.slice(2, 4));
  await expect(page.locator("#puzzles-feedback")).toHaveText("Solved! Well done. That is all ten for today. New puzzles come tomorrow.");
});

// ---- N6 ----

test("C2 practice review N6: leaving practice in the middle of a search sends no more practice searches, and the computer's first reply stays under 2 s", async ({ page }) => {
  test.setTimeout(90_000);
  await slowEngine(page, 12); // the practice judge's node-limited searches now take about 4 s each
  // note when each node-limited search is sent to the game's engine (the first Worker that talks)
  await page.addInitScript(() => {
    window.__goNodes = [];
    const send = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message, ...rest) {
      if (window.__mainWorker === undefined) window.__mainWorker = this;
      if (this === window.__mainWorker && typeof message === "string" && message.startsWith("go nodes")) window.__goNodes.push(performance.now());
      return send.call(this, message, ...rest);
    };
  });
  await openWith(page, { [CARDS_KEY]: addCard(emptyCards(), cardFromMoment(queenMoment(), "2026-12-08")) });
  await page.locator("#practice-start").click();
  await expect(practice(page)).toHaveAttribute("data-try", "waiting");
  await drag(page, "e1", "e2"); // judged by the engine: two searches, one after the other
  await expect(practice(page)).toHaveAttribute("data-try", "checking");
  await expect.poll(() => page.evaluate(() => window.__goNodes.length)).toBeGreaterThan(0);
  await page.locator("#practice-back").click();
  const left = await page.evaluate(() => performance.now());
  await choose(page, "colour", "black");
  await choose(page, "level", "club"); // the coach is off at Club, so no coach engines start
  const started = Date.now();
  await page.locator("#start").click();
  await expect(page.locator("#board")).not.toHaveAttribute("data-fen", START_FEN, { timeout: 10_000 });
  expect(Date.now() - started).toBeLessThan(2000);
  await page.waitForTimeout(5000);
  const after = await page.evaluate((t) => window.__goNodes.filter((x) => x > t).length, left);
  expect(after).toBe(0);
});

// ---- N7 ----

test("C1 practice review N7: the first time, the saved lesson's moments become cards", async ({ page }) => {
  const moves = ["e2e4", "e7e5"];
  const review = {
    version: 1, game: fingerprint(START_FEN, moves), noMoves: false, lost: false, lesson: "capture",
    counts: { unprotected: 0, capture: 1, mate: 0, opening: 0 }, positive: null, moments: [queenMoment()],
  };
  await openWith(page, { "family-chess:review": review });
  const s = await stored(page, CARDS_KEY);
  expect(s.cards).toHaveLength(1);
  expect(s.cards[0]).toMatchObject({ source: "lesson", made: TODAY, due: "2026-12-11" });
  expect(s.cards[0].m.played).toBe("e1f1");
  expect(s.games).toHaveLength(1);
});

test("C3 puzzles review N7: another checkmate in a mate-in-one puzzle gets \"That works too!\"", async ({ page }) => {
  // Lichess puzzle 00EWi: the solution is f6f5, and h6h5 is checkmate too (rule i). No puzzle in the
  // file has an accepted other move by rule iii (the hanging-piece check with the engine).
  const date = "2026-01-03";
  const list = todaysPuzzles(data, date);
  const at = list.findIndex((p) => p.id === "00EWi");
  expect(at).toBeGreaterThanOrEqual(0);
  const done = list.filter((p, i) => i < at).map((p) => p.id);
  await setDate(page, date);
  await openWith(page, { [PUZZLES_KEY]: { version: 1, total: done.length, days: { [date]: { solved: done, shown: [] } } } }, { date });
  await page.locator("#open-puzzles").click();
  await expect(puzzles(page)).toHaveAttribute("data-puzzle", "00EWi");
  await expect(puzzles(page)).toHaveAttribute("data-input", "on");
  await drag(page, "h6", "h5");
  await expect(page.locator("#puzzles-feedback")).toHaveText("That works too! Solved! Well done.");
  await expect(puzzles(page)).toHaveAttribute("data-result", "solved");
});
