// Phase 2j (Version 11) criterion 3 with the coach on (the coach project, with its engines): while a
// game in progress is kept on the start screen, the coach's two engines are shut down, and they start
// again when the game is continued; the coach's counts, budgets and the hint showing are exactly as
// they were, and the turn check runs again (agreed at the clarify gate, Q10 and Q12).
import { test, expect } from "@playwright/test";
import { GAME_KEY } from "./helpers.mjs";
import { coachBox, openCoached, turnCheckDone } from "./coach-helpers.mjs";
import { screenIs } from "./look-helpers.mjs";

// Counts the engine workers alive in the page (each engine is a Worker of the Stockfish file).
function countEngines(page) {
  return page.addInitScript(() => {
    const Real = window.Worker;
    window.__engines = { made: 0, ended: 0 };
    window.Worker = class extends Real {
      constructor(url, ...rest) {
        super(url, ...rest);
        this.__engine = String(url).includes("stockfish");
        if (this.__engine) window.__engines.made++;
      }
      terminate() {
        if (this.__engine) window.__engines.ended++;
        return super.terminate();
      }
    };
  });
}
const alive = (page) => page.evaluate(() => window.__engines.made - window.__engines.ended);
const savedText = (page) => page.evaluate((k) => localStorage.getItem(k), GAME_KEY);

test("2j C3 kept game: the coach's engines stop while the game is kept and start again on Continue; the coach's counts and the hint showing are unchanged", async ({ page }) => {
  test.setTimeout(90_000);
  await countEngines(page);
  await openCoached(page, { moves: ["e2e4", "e7e5"] });
  await screenIs(page, "game");
  await turnCheckDone(page);
  await expect.poll(() => alive(page), { timeout: 20_000 }).toBe(3); // the game's engine and the coach's two
  await page.locator("#hint").click();
  await expect(coachBox(page)).toHaveAttribute("data-hint-step", "1");
  const hintsLeft = await coachBox(page).getAttribute("data-hints-left");
  const message = await coachBox(page).getAttribute("data-coach");
  const kept = await savedText(page);
  expect(JSON.parse(kept).coach.counts.hints + JSON.parse(kept).coach.counts.nothingFound).toBe(1);
  // back: the coach's engines are shut down; nothing saved changes
  await page.locator("#game-back").click();
  await screenIs(page, "setup");
  await expect.poll(() => alive(page), { timeout: 10_000 }).toBe(1);
  await page.waitForTimeout(1000);
  expect(await savedText(page)).toBe(kept);
  // Continue: the engines start again, the turn check runs again, the hint is as it was
  await page.locator("#kept-continue").click();
  await screenIs(page, "game");
  await expect.poll(() => alive(page), { timeout: 20_000 }).toBe(3);
  await turnCheckDone(page);
  await expect(coachBox(page)).toHaveAttribute("data-hint-step", "1");
  await expect(coachBox(page)).toHaveAttribute("data-hints-left", hintsLeft);
  await expect(coachBox(page)).toHaveAttribute("data-coach", message);
  expect(await savedText(page)).toBe(kept);
  // the hint goes on to its next step, with no second hint paid for
  await page.locator("#hint").click();
  await expect(coachBox(page)).toHaveAttribute("data-hint-step", "2");
  expect(JSON.parse(await savedText(page)).coach.counts).toEqual(JSON.parse(kept).coach.counts);
});
