// Phase 2b: the coach's own engines run only while a game with the coach on is in progress, so a
// finished game's lesson (and a game with the coach off) has the computer to itself.
import { test, expect } from "@playwright/test";
import { drag, openSaved } from "./helpers.mjs";
import { coachBox, openCoached } from "./coach-helpers.mjs";

const engines = (page) => page.workers().filter((w) => w.url().includes("stockfish-19-lite-single.js")).length;
const QUEEN_LOST = ["e2e4", "e7e5", "d1g4", "d7d5", "a2a3"];
const MATE_IN_ONE = { startFen: "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1" }; // Rd8 mates

test("C11 coach engines: three engines during a coached game, back to one once it ends; one only for a finished game's lesson", async ({ page }) => {
  test.setTimeout(60_000);
  await openCoached(page, MATE_IN_ONE);
  await expect.poll(() => engines(page), { timeout: 20_000 }).toBe(3);
  // the player mates: the game is over, the coach's engines are shut down, the lesson starts
  await drag(page, "d1", "d8");
  await expect(page.locator("#status")).toHaveAttribute("data-outcome", "win");
  await expect.poll(() => engines(page), { timeout: 10_000 }).toBe(1);
  await expect(page.locator("#review")).toHaveAttribute("data-review", /analysing|ready/);
  // a finished game opened afresh never starts them
  await openSaved(page, { moves: QUEEN_LOST, resigned: true });
  await expect(page.locator("#review")).toHaveAttribute("data-review", "ready", { timeout: 30_000 });
  expect(engines(page)).toBe(1);
});

test("C11 coach engines: a game with the coach off never starts them", async ({ page }) => {
  test.setTimeout(60_000);
  await openCoached(page, { coach: { features: { hints: false, warning: false, reminder: false, nudge: false } } });
  await expect(page.locator("#status")).toHaveText(/^Your move/);
  await page.waitForTimeout(2000);
  expect(engines(page)).toBe(1);
  await expect(coachBox(page)).toBeHidden();
});
