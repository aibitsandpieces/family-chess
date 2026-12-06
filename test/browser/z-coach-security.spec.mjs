// Phase 2b security: the coach asks no other site for anything and breaks no Content Security
// Policy rule; tampered coach data can never put markup on the page.
import { test, expect } from "@playwright/test";
import { GAME_KEY, START_FEN, drag, openGame } from "./helpers.mjs";
import { coachBox, coachData, openCoached, turnCheckDone } from "./coach-helpers.mjs";

const LOST = "2r3k1/p1q2pp1/Q3p2p/b1Np4/2nP1P2/4P1P1/5K1P/2B1N3 b - - 3 33";

test("security: coaching (hint, warning, take-back) asks no other site for anything and breaks no Content Security Policy rule", async ({ page, baseURL }) => {
  test.setTimeout(60_000);
  const origins = new Set();
  const problems = [];
  page.on("request", (r) => origins.add(new URL(r.url()).origin));
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  page.on("pageerror", (e) => problems.push(e.message));
  await page.addInitScript(() => document.addEventListener("securitypolicyviolation", (e) => console.error(`CSP: ${e.violatedDirective}`)));
  await openCoached(page, { startFen: LOST });
  await turnCheckDone(page);
  await page.locator("#hint").click();
  await expect(coachBox(page)).toHaveAttribute("data-hint-step", "1");
  await drag(page, "c7", "b6");
  await expect(coachBox(page)).toHaveAttribute("data-coach", "warning", { timeout: 5000 });
  await page.locator("#show-me").click();
  await page.locator("#take-back").click();
  await expect(coachBox(page)).toHaveAttribute("data-coach", "reminder");
  expect([...origins]).toEqual([new URL(baseURL).origin]);
  expect(problems).toEqual([]);
});

test("security: markup hidden in saved coach data, the record or the mistakes is never shown as page content", async ({ page }) => {
  test.setTimeout(60_000);
  let outside = false;
  page.on("request", (r) => r.url().includes("example.invalid") && (outside = true));
  page.on("dialog", () => {
    outside = true;
  });
  const evil = "<img src=https://example.invalid/x onerror=alert(1)>";
  await openGame(page);
  await page.evaluate(([key, game, evilText]) => {
    localStorage.setItem(key, JSON.stringify(game));
    localStorage.setItem("family-chess:coach", JSON.stringify({ version: 1, on: { beginner: evilText } }));
    localStorage.setItem("family-chess:record", JSON.stringify({ version: 1, games: [{ id: evilText, level: "beginner", date: "2026-12-06", playerMoves: 20, onYourOwn: true, warningsOn: true, warnings: 0, lesson: "clean" }] }));
    localStorage.setItem("family-chess:mistakes", JSON.stringify({ version: 1, items: [{ date: "2026-12-06", level: "beginner", fenBefore: evilText, played: "c7b6", better: "c8b8", lostPiece: "r", lostSquare: "c8", takenBack: false }] }));
  }, [GAME_KEY, { version: 2, startFen: START_FEN, moves: [], colour: "white", level: "beginner", undoCount: 0, resigned: false, coach: { ...coachData([]), counts: { ...coachData([]).counts, hints: evil } } }, evil]);
  await openGame(page);
  // the game was thrown away: a fresh start, the switch at its default
  await expect(page.locator("#setup")).toBeVisible();
  await expect(page.locator("#coach-switch")).toBeChecked();
  await page.locator("#start").click();
  await expect(coachBox(page)).toHaveAttribute("data-warnings-left", "3"); // the tampered record did not count
  await page.waitForTimeout(500);
  expect(await page.locator("img").count()).toBe(0);
  expect(await page.content()).not.toContain("example.invalid");
  expect(outside).toBe(false);
});
