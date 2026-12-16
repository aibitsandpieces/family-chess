// Phase 2j (Version 11) criterion 3 with the coach on (the coach project, with its engines): while a
// game in progress is kept on the start screen, the coach's two engines are shut down, and they start
// again when the game is continued; the coach's counts, budgets and the hint showing are exactly as
// they were, and the turn check runs again (agreed at the clarify gate, Q10 and Q12).
import { test, expect } from "@playwright/test";
import { GAME_KEY, START_FEN, drag, waitForPlayerTurn } from "./helpers.mjs";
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

// After the Phase 2j fresh review: the start screen and Progress take the board's marks away, so on
// Continue the coach draws its marks again as they were: the hint's circle (step 2 on) and arrow
// (step 3), and a named warning's circle.
async function keepVisitProgressContinue(page) {
  await page.locator("#game-back").click();
  await screenIs(page, "setup");
  await page.locator("#open-progress").click();
  await screenIs(page, "progress");
  await page.locator("#progress-back").click();
  await screenIs(page, "setup");
  await page.locator("#kept-continue").click();
  await screenIs(page, "game");
}

test("2j C3 kept game (fresh review): the hint's circle and arrow are drawn again on Continue, after the start screen and Progress", async ({ page }) => {
  test.setTimeout(90_000);
  await openCoached(page, { startFen: START_FEN });
  await waitForPlayerTurn(page);
  await turnCheckDone(page);
  const hint = page.locator("#hint");
  await hint.click();
  await hint.click();
  await expect(coachBox(page)).toHaveAttribute("data-hint-step", "2");
  const circle = page.locator("#board g[data-square=e2] .marker-circle-primary");
  await expect(circle).toHaveCount(1);
  await keepVisitProgressContinue(page);
  await expect(coachBox(page)).toHaveAttribute("data-hint-step", "2");
  await expect(circle).toHaveCount(1);
  await expect(page.locator("#board .arrow-info")).toHaveCount(0);
  // step 3 once the pause is over: the arrow, then away and back again
  await expect(hint).toBeEnabled({ timeout: 5000 });
  await hint.click();
  await expect(coachBox(page)).toHaveAttribute("data-hint-step", "3");
  const arrow = page.locator("#board .arrow-info[data-arrow=e2e4]");
  await expect(arrow).toHaveCount(1);
  await keepVisitProgressContinue(page);
  await expect(coachBox(page)).toHaveAttribute("data-hint-step", "3");
  await expect(arrow).toHaveCount(1);
  await expect(circle).toHaveCount(1);
  await expect(page.locator("#board .marker-circle-primary")).toHaveCount(1);
  await expect(page.locator("#board .arrow-info")).toHaveCount(1);
});

test("2j C3 kept game (fresh review): a warning's circle after Show me is drawn again on Continue, after the start screen and Progress", async ({ page }) => {
  test.setTimeout(90_000);
  // Lichess puzzle 001u3 (CC0), as in z-coach-warning.spec.mjs: Black's Qb6 leaves the rook on c8.
  await openCoached(page, { startFen: "2r3k1/p1q2pp1/Q3p2p/b1Np4/2nP1P2/4P1P1/5K1P/2B1N3 b - - 3 33" });
  await expect(coachBox(page)).toHaveAttribute("data-prepared", "true", { timeout: 20_000 });
  await drag(page, "c7", "b6");
  await expect(coachBox(page)).toHaveAttribute("data-coach", "warning", { timeout: 5000 });
  await page.locator("#show-me").click();
  const circle = page.locator("#board g[data-square=c8] .marker");
  await expect(circle).toHaveCount(1);
  const kept = await savedText(page);
  await keepVisitProgressContinue(page);
  await expect(coachBox(page)).toHaveText("Your rook on c8 can be taken.");
  await expect(circle).toHaveCount(1);
  await expect(page.locator("#board .marker-circle-danger")).toHaveCount(1);
  expect(await savedText(page)).toBe(kept);
});

test("2j C3 kept game (fresh review): the player's move time stops counting while the game is kept", async ({ page }) => {
  test.setTimeout(90_000);
  await openCoached(page, { startFen: START_FEN });
  await waitForPlayerTurn(page);
  const started = Date.now();
  await page.locator("#game-back").click();
  await screenIs(page, "setup");
  const left = Date.now();
  await page.waitForTimeout(4000);
  await page.locator("#kept-continue").click();
  await screenIs(page, "game");
  const back = Date.now();
  await drag(page, "e2", "e4");
  const moved = Date.now();
  await expect.poll(async () => JSON.parse(await savedText(page)).coach.moveTimes[0], { timeout: 10_000 }).not.toBeNull();
  const time = JSON.parse(await savedText(page)).coach.moveTimes[0];
  console.log(`move time saved ${time} ms; on the game screen about ${left - started + (moved - back)} ms; kept ${back - left} ms`);
  // the 4 seconds or more kept on the start screen are not counted
  expect(back - left).toBeGreaterThanOrEqual(4000);
  expect(time).toBeLessThan(moved - started - 2500);
});
