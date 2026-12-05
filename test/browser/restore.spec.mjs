import { test, expect } from "@playwright/test";
import { centre, GAME_KEY, START_FEN, drag, fen, openGame, startGame, waitForPlayerTurn } from "./helpers.mjs";

test("C11 reloading mid-game restores the position, colour, level and undo count", async ({ page }) => {
  await openGame(page);
  await startGame(page, { colour: "black", level: "improver" });
  await waitForPlayerTurn(page);
  await drag(page, "e7", "e5");
  await waitForPlayerTurn(page);
  await page.locator("#undo").click();
  await drag(page, "d7", "d5");
  await waitForPlayerTurn(page);
  const before = await fen(page);
  await openGame(page);
  await expect(page.locator("#controls")).toBeVisible();
  await expect(page.locator("#setup")).toBeHidden();
  expect(await fen(page)).toBe(before);
  await expect(page.locator("#board")).toHaveAttribute("data-board", before.split(" ")[0]);
  await expect(page.locator("#board")).toHaveAttribute("data-colour", "black");
  await expect(page.locator("#board")).toHaveAttribute("data-level", "improver");
  await expect(page.locator("#undo-count")).toHaveText("1");
  await expect(page.locator("#game-info")).toHaveText("You play black. Level: Improver.");
  const a1 = await centre(page, "a1");
  const a8 = await centre(page, "a8");
  expect(a1.y).toBeLessThan(a8.y);
  await waitForPlayerTurn(page);
});

test("C11 reloading while the computer is thinking: the computer still replies", async ({ page }) => {
  await openGame(page);
  await startGame(page, { level: "club" });
  await drag(page, "e2", "e4");
  await expect(page.locator("#board")).toHaveAttribute("data-fen", / b /);
  await openGame(page);
  await waitForPlayerTurn(page);
  expect((await fen(page)).split(" ")[1]).toBe("w");
  expect(await fen(page)).not.toBe(START_FEN);
});

test("C11 broken saved data is thrown away and a fresh start is shown", async ({ page }) => {
  await openGame(page);
  await page.evaluate((key) => localStorage.setItem(key, "{not json"), GAME_KEY);
  await openGame(page);
  await expect(page.locator("#setup")).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), GAME_KEY)).toBeNull();
});
