import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { GAME_KEY, START_FEN, drag, openGame, openSaved, startGame } from "./helpers.mjs";

const REVIEW_KEY = "family-chess:review";
const GAME_40 = JSON.parse(readFileSync(new URL("../fixtures/game-40-moves.json", import.meta.url), "utf8")).moves;
// White brings the queen out early, then leaves it where the c8 bishop can take it.
const QUEEN_LOST = ["e2e4", "e7e5", "d1g4", "d7d5", "a2a3"];
const review = (page) => page.locator("#review");

async function openFinished(page, moves, extra = {}) {
  await openSaved(page, { moves, resigned: true, ...extra });
}
async function waitReady(page, timeout = 30_000) {
  await expect(review(page)).toHaveAttribute("data-review", "ready", { timeout });
}
// Phase 2b: a moment asks for the better move first; the played move again is a wrong try, and
// "Show me" (offered after a wrong try) reveals the better move and the explanation.
async function reveal(page, played) {
  await drag(page, played.slice(0, 2), played.slice(2, 4));
  await page.locator("#lesson-show-me").click({ timeout: 10_000 });
  await expect(review(page)).toHaveAttribute("data-revealed", "true");
}

test("C8 the lesson for a 40-move game is ready within 20 seconds, with progress, and the page never freezes", async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => {
    window.__longTasks = [];
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) window.__longTasks.push(Math.round(e.duration));
    }).observe({ type: "longtask", buffered: true });
  });
  await openGame(page);
  await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [GAME_KEY, {
    version: 1, startFen: START_FEN, moves: GAME_40, colour: "white", level: "beginner", undoCount: 0, resigned: true,
  }]);
  const started = Date.now();
  await page.goto("./");
  await expect(review(page)).toHaveAttribute("data-review", "analysing", { timeout: 10_000 });
  const progress = new Set();
  const gaps = [];
  while ((await review(page).getAttribute("data-review")) === "analysing" && Date.now() - started < 25_000) {
    progress.add(await page.locator("#review-progress-text").textContent());
    // the page answers at once while the engine works
    const t = Date.now();
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => resolve())));
    gaps.push(Date.now() - t);
    await page.waitForTimeout(150);
  }
  await waitReady(page, 1);
  const took = Date.now() - started;
  console.log(`lesson for ${GAME_40.length} half-moves ready in ${took} ms; progress steps seen ${progress.size}; longest frame wait ${Math.max(...gaps)} ms`);
  expect(took).toBeLessThan(20_000);
  expect([...progress].some((t) => /^Looking at your game: move \d+ of 40$/.test(t))).toBe(true);
  expect(progress.size).toBeGreaterThan(3);
  const longTasks = await page.evaluate(() => window.__longTasks);
  console.log(`long tasks over 50 ms during the test: ${JSON.stringify(longTasks)}`);
  expect(longTasks.filter((d) => d > 200)).toEqual([]);
  expect(Math.max(...gaps)).toBeLessThan(500);
  await expect(page.locator("#see-lesson")).toHaveText("See your lesson");
  await expect(page.locator("#status")).toHaveText("You resigned. The computer wins.");
});

test("C5 C6 the lesson shows one named lesson and at most three moments in priority order, each with the position, both moves and a filled sentence", async ({ page }) => {
  test.setTimeout(60_000);
  await openFinished(page, QUEEN_LOST);
  await waitReady(page);
  await page.locator("#see-lesson").click();
  await expect(review(page)).toHaveAttribute("data-step", "lesson");
  await expect(page.locator("#lesson-heading")).toHaveText("Your lesson");
  await expect(page.locator("#lesson-name")).toHaveText("Keep your pieces safe");
  await expect(page.locator("#lesson-name")).toHaveCount(1);
  const count = Number(await review(page).getAttribute("data-moments"));
  expect(count).toBeGreaterThanOrEqual(1);
  expect(count).toBeLessThanOrEqual(3);
  const order = ["unprotected", "capture", "mate", "opening"];
  const seen = [];
  for (let n = 1; n <= count; n++) {
    await page.locator("#lesson-next").click();
    await expect(review(page)).toHaveAttribute("data-step", "moment");
    await expect(page.locator("#lesson-heading")).toHaveText(`Moment ${n} of ${count}`);
    const type = await review(page).getAttribute("data-moment-type");
    const fen = await review(page).getAttribute("data-fen");
    const played = await review(page).getAttribute("data-played");
    const better = await review(page).getAttribute("data-better");
    seen.push(type);
    // the board shows the position before the move, with the played and the better move drawn
    await expect(page.locator("#board")).toHaveAttribute("data-board", fen.split(" ")[0]);
    await expect(page.locator(`#board .arrow-danger[data-arrow=${played.slice(0, 4)}]`)).toHaveCount(1);
    await reveal(page, played);
    await expect(page.locator(`#board .arrow-success[data-arrow=${better.slice(0, 4)}]`)).toHaveCount(1);
    const chess = new Chess(fen);
    const name = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
    const text = await page.locator("#lesson-text").textContent();
    expect(text).toContain(`You moved your ${name[chess.get(played.slice(0, 2)).type]} from ${played.slice(0, 2)} to ${played.slice(2, 4)}.`);
    expect(text).toContain(`your ${name[chess.get(better.slice(0, 2)).type]} from ${better.slice(0, 2)} to ${better.slice(2, 4)}`);
    expect(text).not.toMatch(/[{}]/);
  }
  expect(seen[0]).toBe("unprotected");
  expect(await page.locator("#lesson-text").textContent()).toBeTruthy();
  const ranks = seen.map((t) => order.indexOf(t));
  expect([...ranks].sort((a, b) => a - b)).toEqual(ranks);
  await expect(page.locator("#lesson-next")).toBeDisabled();
  // the first moment is the queen left for the c8 bishop
  for (let n = count; n > 1; n--) await page.locator("#lesson-back").click();
  await expect(review(page)).toHaveAttribute("data-played", "a2a3");
  await reveal(page, "a2a3");
  await expect(page.locator("#lesson-text")).toContainText("That left your queen on g4 unprotected. The bishop on c8 could take it for free, so you could lose a queen.");
  // back to the game shows the final position again
  await page.locator("#lesson-exit").click();
  await expect(page.locator("#lesson")).toBeHidden();
  const final = new Chess();
  for (const m of QUEEN_LOST) final.move({ from: m.slice(0, 2), to: m.slice(2, 4) });
  await expect(page.locator("#board")).toHaveAttribute("data-board", final.fen().split(" ")[0]);
  await expect(page.locator("#see-lesson")).toBeVisible();
});

test("C7 Try again: a wrong move gets one more try, then the answer; the better move gets \"That's it!\"", async ({ page }) => {
  test.setTimeout(60_000);
  await openFinished(page, QUEEN_LOST);
  await waitReady(page);
  await page.locator("#see-lesson").click();
  await page.locator("#lesson-next").click();
  await expect(review(page)).toHaveAttribute("data-played", "a2a3");
  const fen = await review(page).getAttribute("data-fen");
  const better = await review(page).getAttribute("data-better");
  await expect(review(page)).toHaveAttribute("data-try", "waiting");
  await expect(page.locator(".arrow-success")).toHaveCount(0);
  await expect(page.locator("#try-feedback")).toHaveText("Your turn. Find a better move on the board.");
  // first wrong try: the same mistake again
  await drag(page, "a2", "a3");
  await expect(page.locator("#try-feedback")).toHaveText("Not quite. Have one more go.", { timeout: 10_000 });
  await expect(review(page)).toHaveAttribute("data-try", "waiting");
  await expect(page.locator("#board")).toHaveAttribute("data-board", fen.split(" ")[0]);
  // second wrong try: a move that also leaves the queen to be taken
  await drag(page, "h2", "h3");
  await expect(review(page)).toHaveAttribute("data-try", "answer", { timeout: 10_000 });
  await expect(page.locator("#try-feedback")).toHaveText("Not quite. Here is a better move.");
  await expect(page.locator(`#board .arrow-success[data-arrow=${better.slice(0, 4)}]`)).toHaveCount(1);
  // try again with the better move
  await page.locator("#try-again").click();
  await drag(page, better.slice(0, 2), better.slice(2, 4));
  await expect(review(page)).toHaveAttribute("data-try", "right", { timeout: 10_000 });
  await expect(page.locator("#try-feedback")).toHaveText("That's it!");
  // and a different safe queen retreat, which the engine rates as not losing material
  await page.locator("#try-again").click();
  const alternative = better === "g4e2" ? "g4f3" : "g4e2";
  await drag(page, alternative.slice(0, 2), alternative.slice(2, 4));
  await expect(review(page)).toHaveAttribute("data-try", "right", { timeout: 10_000 });
  await expect(page.locator("#try-feedback")).toHaveText("That's it!");
});

test("C9 the lesson is kept after a reload without looking at the game again; corrupt saved lesson data is thrown away", async ({ page }) => {
  test.setTimeout(60_000);
  await openFinished(page, QUEEN_LOST);
  await waitReady(page);
  const saved = await page.evaluate((k) => localStorage.getItem(k), REVIEW_KEY);
  expect(JSON.parse(saved).version).toBe(1);
  await page.reload();
  await waitReady(page, 5_000);
  expect(await review(page).getAttribute("data-progress")).toBeNull();
  await page.locator("#see-lesson").click();
  await expect(page.locator("#lesson-name")).toHaveText("Keep your pieces safe");
  // corrupt data: thrown away, and the game is looked at again
  await page.evaluate((k) => localStorage.setItem(k, '{"version":1,"game":"x","moments":[{"type":"<b>"}]}'), REVIEW_KEY);
  await page.reload();
  await expect(review(page)).toHaveAttribute("data-progress", /\d+\/\d+/, { timeout: 10_000 });
  await waitReady(page);
  expect(JSON.parse(await page.evaluate((k) => localStorage.getItem(k), REVIEW_KEY)).game).toContain("d1g4");
  // a new game removes the lesson
  await page.locator("#new-game").click();
  await expect(page.locator("#setup")).toBeVisible();
  await expect(review(page)).toBeHidden();
  // Phase 2d (agreed at the clarify gate, O4): the finished game and its lesson stay until the next
  // game starts (for the start screen's "last game" row), so this check comes after Start
  await page.locator("#start").click();
  expect(await page.evaluate((k) => localStorage.getItem(k), REVIEW_KEY)).toBeNull();
});

test("C10 a game with no mistakes found shows the encouraging message and one good point", async ({ page }) => {
  test.setTimeout(60_000);
  // the player finds the mate in one
  await openSaved(page, { startFen: "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1", moves: ["d1d8"] });
  await expect(page.locator("#status")).toHaveText("You win by checkmate.");
  await waitReady(page);
  await page.locator("#see-lesson").click();
  await expect(review(page)).toHaveAttribute("data-lesson", "none");
  await expect(review(page)).toHaveAttribute("data-moments", "0");
  await expect(page.locator("#lesson-name")).toHaveText("Well played");
  await expect(page.locator("#lesson-text")).toHaveText("The computer found no big mistakes in your moves. Well done! You kept all your pieces safe.");
  await expect(page.locator("#lesson-next")).toBeDisabled();
});

test("C10 a lost game with no mistakes found gets the softer message", async ({ page }) => {
  test.setTimeout(60_000);
  await openFinished(page, ["e2e4", "e7e5", "g1f3"]);
  await waitReady(page);
  await page.locator("#see-lesson").click();
  await expect(page.locator("#lesson-name")).toHaveText("Keep practising");
  await expect(page.locator("#lesson-text")).toContainText("The checks found no big mistakes this time, but the computer still won.");
});

test("C8 the lesson starts after a resignation in a game played on the board", async ({ page }) => {
  test.setTimeout(60_000);
  await openGame(page);
  await startGame(page);
  await drag(page, "e2", "e4");
  await expect(page.locator("#board")).toHaveAttribute("data-thinking", "false", { timeout: 10_000 });
  await page.locator("#more").click(); // Phase 2d: Resign and New game are under More (agreed at the clarify gate, O1)
  await page.locator("#resign").click();
  await page.locator("#confirm-yes").click();
  await waitReady(page);
  await expect(page.locator("#see-lesson")).toBeVisible();
});

test("C8 if the engine cannot load, the lesson says the computer could not look at the game", async ({ page }) => {
  test.setTimeout(60_000);
  await openFinished(page, QUEEN_LOST);
  await waitReady(page);
  await page.evaluate((k) => localStorage.removeItem(k), REVIEW_KEY);
  await page.route("**/*.wasm", (route) => route.abort());
  await page.reload();
  await expect(review(page)).toHaveAttribute("data-review", "failed", { timeout: 30_000 });
  await expect(page.locator("#review-failed")).toHaveText("The computer could not look at this game.");
});
