// Phase 2d with the coach: the board's marks follow the coach's "Take it back" (criterion 3), and a
// warning's buttons wait while the More row is open (agreed at the clarify gate, item 16).
import { test, expect } from "@playwright/test";
import { drag, waitForPlayerTurn } from "./helpers.mjs";
import { coachBox, openCoached, savedGame } from "./coach-helpers.mjs";

// Lichess puzzle 001u3 (CC0): Black's Qb6 leaves the rook on c8 to be won.
const LOST = "2r3k1/p1q2pp1/Q3p2p/b1Np4/2nP1P2/4P1P1/5K1P/2B1N3 b - - 3 33";

test("C3 marks: the coach's take-back takes the last-move marks back with the move", async ({ page }) => {
  test.setTimeout(60_000);
  await openCoached(page, { startFen: LOST });
  await expect(coachBox(page)).toHaveAttribute("data-prepared", "true", { timeout: 20_000 });
  await expect(page.locator("#board")).toHaveAttribute("data-last-move", "");
  await drag(page, "c7", "b6");
  await expect(coachBox(page)).toHaveAttribute("data-coach", "warning", { timeout: 5000 });
  await expect(page.locator("#board")).toHaveAttribute("data-last-move", "c7b6");
  await expect(page.locator("#board .fc-last")).toHaveCount(2);
  await expect(page.locator("#board")).toHaveAttribute("data-last-capture", "");
  await page.locator("#take-back").click();
  await waitForPlayerTurn(page);
  await expect(page.locator("#board")).toHaveAttribute("data-last-move", "");
  await expect(page.locator("#board .fc-last")).toHaveCount(0);
  await expect(page.locator("#capture-note")).toBeHidden();
  expect((await savedGame(page)).moves).toEqual([]);
});

test("C1 More row: while it is open, a warning's buttons wait until it is closed", async ({ page }) => {
  test.setTimeout(60_000);
  await openCoached(page, { startFen: LOST });
  await expect(coachBox(page)).toHaveAttribute("data-prepared", "true", { timeout: 20_000 });
  // the More row is open when the move is played (the board still takes moves), so the warning
  // arrives while it shows, whatever the speed of the machine
  await page.locator("#more").click();
  await drag(page, "c7", "b6");
  await expect(coachBox(page)).toHaveAttribute("data-coach", "warning", { timeout: 5000 });
  await expect(page.locator("#more-buttons")).toBeVisible();
  await expect(page.locator("#warning-buttons")).toBeHidden();
  await page.locator("#more-close").click();
  await expect(page.locator("#more-buttons")).toBeHidden();
  await expect(page.locator("#warning-buttons")).toBeVisible();
  await expect(page.locator("#game-buttons")).toBeHidden();
});

// After the Phase 2d fresh review (2026-12-07): S3 and N7.
import { readFileSync } from "node:fs";
import { turnCheckDone } from "./coach-helpers.mjs";
const FREE = JSON.parse(readFileSync(new URL("../fixtures/patterns.json", import.meta.url), "utf8")).positives.find((p) => p.id === "00008").fen;

test("S3 N7 checklist: a hint's circle and arrow are hidden while it shows; closing brings back the hint, its marks and the coach's message exactly", async ({ page }) => {
  test.setTimeout(60_000);
  await openCoached(page, { startFen: FREE });
  await waitForPlayerTurn(page);
  await turnCheckDone(page);
  await page.locator("#hint").click();
  await page.locator("#hint").click(); // step 2: the piece is circled
  const circle = page.locator("#board g[data-square=e6] .marker-circle-primary");
  await expect(circle).toBeVisible();
  await page.locator("#checklist-open").click();
  await expect(circle).toBeHidden();
  await expect(page.locator("#coach")).toBeHidden();
  await page.locator("#checklist-close").click();
  await expect(circle).toBeVisible();
  await expect(page.locator("#coach")).toBeVisible();
  await expect(page.locator("#coach")).toHaveText("Look at your rook on e6.");
  await expect(page.locator("#coach")).toHaveAttribute("data-hint-step", "2");
  await expect(page.locator("#hint")).toHaveText("Show the move");
  // step 3 after the pause: the arrow, hidden by the checklist and back after it
  await expect(page.locator("#hint")).toBeEnabled({ timeout: 5000 });
  await page.locator("#hint").click();
  // (an arrow between neighbouring squares can be too short to have a size, so its group's display is read)
  const arrow = page.locator("#board .arrow-info");
  const arrowShown = () => page.evaluate(() => {
    const a = document.querySelector("#board .arrow-info");
    return Boolean(a) && getComputedStyle(a.parentElement).display !== "none";
  });
  await expect(arrow).toHaveCount(1);
  expect(await arrowShown()).toBe(true);
  await page.locator("#checklist-open").click();
  await expect.poll(arrowShown).toBe(false);
  await page.locator("#checklist-close").click();
  await expect(arrow).toHaveCount(1);
  await expect.poll(arrowShown).toBe(true);
  await expect(page.locator("#coach")).toHaveText("Try your rook from e6 to e7.");
  await expect(page.locator("#coach")).toHaveAttribute("data-hint-step", "3");
  expect((await savedGame(page)).coach.counts.hints).toBe(1);
});
