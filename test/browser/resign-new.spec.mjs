import { test, expect } from "@playwright/test";
import { GAME_KEY, drag, fen, openGame, startGame, waitForPlayerTurn } from "./helpers.mjs";

test("C12 resign asks to confirm, then ends the game", async ({ page }) => {
  await openGame(page);
  await startGame(page);
  await drag(page, "e2", "e4");
  await waitForPlayerTurn(page);
  await page.locator("#more").click(); // Phase 2d: Resign and New game are under More (agreed at the clarify gate, O1)
  await page.locator("#resign").click();
  await expect(page.locator("#confirm-text")).toHaveText("Resign this game?");
  await page.locator("#confirm-no").click();
  await expect(page.locator("#status")).toHaveText("Your move.");
  await page.locator("#more").click(); // Phase 2d: Resign and New game are under More (agreed at the clarify gate, O1)
  await page.locator("#resign").click();
  await page.locator("#confirm-yes").click();
  await expect(page.locator("#status")).toHaveText("You resigned. The computer wins.");
  await expect(page.locator("#status")).toHaveAttribute("data-reason", "resignation");
  const final = await fen(page);
  await drag(page, "d2", "d4");
  await page.waitForTimeout(500);
  expect(await fen(page)).toBe(final);
});

test("C12 resigning while the computer is thinking stops the game at once", async ({ page }) => {
  await openGame(page);
  await startGame(page, { colour: "black", level: "club" });
  await page.locator("#more").click(); // Phase 2d: Resign and New game are under More (agreed at the clarify gate, O1)
  await page.locator("#resign").click();
  await page.locator("#confirm-yes").click();
  await expect(page.locator("#status")).toHaveText("You resigned. The computer wins.");
  const final = await fen(page);
  await page.waitForTimeout(1500);
  expect(await fen(page)).toBe(final);
});

test("C12 a new game can be started at any time", async ({ page }) => {
  await openGame(page);
  await startGame(page);
  await drag(page, "e2", "e4");
  await page.locator("#more").click(); // Phase 2d: Resign and New game are under More (agreed at the clarify gate, O1)
  await page.locator("#new-game").click(); // even while the computer is thinking
  await expect(page.locator("#confirm-text")).toHaveText("Start a new game? This one will be lost.");
  await page.locator("#confirm-yes").click();
  await expect(page.locator("#setup")).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), GAME_KEY)).toBeNull();
  await page.waitForTimeout(1200); // a late computer reply must not reappear
  await expect(page.locator("#setup")).toBeVisible();
  await startGame(page, { colour: "black" });
  await waitForPlayerTurn(page);
  // after a game ends, New game goes straight to the setup
  await page.locator("#more").click(); // Phase 2d: Resign and New game are under More (agreed at the clarify gate, O1)
  await page.locator("#resign").click();
  await page.locator("#confirm-yes").click();
  await page.locator("#new-game").click();
  await expect(page.locator("#setup")).toBeVisible();
});
