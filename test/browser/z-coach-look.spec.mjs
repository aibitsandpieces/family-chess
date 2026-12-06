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
