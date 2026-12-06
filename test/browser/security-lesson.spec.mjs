import { test, expect } from "@playwright/test";
import { GAME_KEY, START_FEN, drag, openGame } from "./helpers.mjs";

const REVIEW_KEY = "family-chess:review";
const QUEEN_LOST = ["e2e4", "e7e5", "d1g4", "d7d5", "a2a3"];
const saveFinished = (page) => page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [GAME_KEY, {
  version: 1, startFen: START_FEN, moves: QUEEN_LOST, colour: "white", level: "beginner", undoCount: 0, resigned: true,
}]);

test("security: the lesson asks no other site for anything and breaks no Content Security Policy rule", async ({ page, baseURL }) => {
  test.setTimeout(60_000);
  const origins = new Set();
  const problems = [];
  page.on("request", (r) => origins.add(new URL(r.url()).origin));
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  page.on("pageerror", (e) => problems.push(e.message));
  await page.addInitScript(() => document.addEventListener("securitypolicyviolation", (e) => console.error(`CSP: ${e.violatedDirective}`)));
  await openGame(page);
  await saveFinished(page);
  await openGame(page);
  await expect(page.locator("#review")).toHaveAttribute("data-review", "ready", { timeout: 30_000 });
  await page.locator("#see-lesson").click();
  await page.locator("#lesson-next").click();
  await expect(page.locator("#board .arrow")).toHaveCount(2);
  await page.locator("#try-again").click();
  await drag(page, "a2", "a3");
  await expect(page.locator("#review")).toHaveAttribute("data-try", /waiting|answer/, { timeout: 10_000 });
  expect([...origins]).toEqual([new URL(baseURL).origin]);
  expect(problems).toEqual([]);
});

test("security: tampered saved lesson data is thrown away, never shown as page content", async ({ page }) => {
  test.setTimeout(60_000);
  let outside = false;
  page.on("request", (r) => r.url().includes("example.invalid") && (outside = true));
  await openGame(page);
  await saveFinished(page);
  const evil = "<img src=https://example.invalid/x onerror=alert(1)>";
  await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [REVIEW_KEY, {
    version: 1, game: `${START_FEN}|${QUEEN_LOST.join(" ")}`, noMoves: false, lost: true, lesson: "unprotected",
    counts: { unprotected: 1, capture: 0, mate: 0, opening: 0 }, positive: null,
    moments: [{
      type: "unprotected", ply: 4, moveNumber: 3, fenBefore: "rnbqkbnr/ppp2ppp/8/3pp3/4P1Q1/8/PPPP1PPP/RNB1KBNR w KQkq - 0 3",
      played: "a2a3", playedPiece: "p", better: "g4g3", betterPiece: "q", betterScore: 100, betterOutcome: 0, points: 9,
      lostSquare: evil, lostPiece: "q", attacker: "b", attackerSquare: "c8", free: true,
    }],
  }]);
  await openGame(page);
  await expect(page.locator("#review")).toHaveAttribute("data-review", "ready", { timeout: 30_000 });
  await page.locator("#see-lesson").click();
  await page.locator("#lesson-next").click();
  await expect(page.locator("#lesson-text")).not.toContainText("example.invalid");
  await expect(page.locator("img")).toHaveCount(0);
  expect(outside).toBe(false);
  expect(await page.evaluate((k) => localStorage.getItem(k), REVIEW_KEY)).not.toContain("example.invalid");
});
