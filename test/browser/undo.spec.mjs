import { test, expect } from "@playwright/test";
import { START_FEN, drag, fen, openGame, saved, startGame, waitForPlayerTurn } from "./helpers.mjs";

test("C9 undo takes back the player's move and the computer's reply, and the count is saved", async ({ page }) => {
  await openGame(page);
  await startGame(page);
  await expect(page.locator("#undo")).toBeDisabled();
  await drag(page, "e2", "e4");
  await waitForPlayerTurn(page);
  await page.locator("#undo").click();
  expect(await fen(page)).toBe(START_FEN);
  await expect(page.locator("#board")).toHaveAttribute("data-board", START_FEN.split(" ")[0]);
  await expect(page.locator("#undo-count")).toHaveText("1");
  const s = await saved(page);
  expect(s.undoCount).toBe(1);
  expect(s.moves).toEqual([]);
  await drag(page, "d2", "d4");
  await waitForPlayerTurn(page);
  await page.locator("#undo").click();
  await expect(page.locator("#undo-count")).toHaveText("2");
  expect((await saved(page)).undoCount).toBe(2);
});

test("C9 undo while the computer is thinking takes back the player's move and the reply never arrives", async ({ page }) => {
  await openGame(page);
  await startGame(page, { level: "club" });
  await drag(page, "e2", "e4");
  await expect(page.locator("#board")).toHaveAttribute("data-thinking", "true");
  const state = await page.evaluate(() => ({ thinking: board.dataset.thinking, undoOffered: !document.getElementById("undo").disabled }));
  expect(state).toEqual({ thinking: "true", undoOffered: true }); // undo is offered while the computer thinks
  await page.locator("#undo").click({ timeout: 1000 });
  expect(await page.locator("#board").getAttribute("data-fen")).toBe(START_FEN);
  await page.waitForTimeout(1500);
  expect(await fen(page)).toBe(START_FEN);
  await expect(page.locator("#status")).toHaveText("Your move.");
  await expect(page.locator("#undo-count")).toHaveText("1");
  await drag(page, "d2", "d4");
  await waitForPlayerTurn(page);
});

test("C9 undo is not offered after the game ends", async ({ page }) => {
  await openGame(page);
  await startGame(page);
  await drag(page, "e2", "e4");
  await waitForPlayerTurn(page);
  await expect(page.locator("#undo")).toBeEnabled();
  await page.locator("#more").click(); // Phase 2d: Resign and New game are under More (agreed at the clarify gate, O1)
  await page.locator("#resign").click();
  await page.locator("#confirm-yes").click();
  await expect(page.locator("#undo")).toBeDisabled();
});
