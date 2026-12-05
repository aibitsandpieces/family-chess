import { test, expect } from "@playwright/test";
import { centre, drag, openGame, openSaved, startGame, waitForPlayerTurn } from "./helpers.mjs";

test("C4 C12 the promotion chooser closes when a new game starts, and tapping where it was is safe", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await openSaved(page, { startFen: "8/P7/8/8/8/8/k7/4K3 w - - 0 1" });
  await drag(page, "a7", "a8");
  await expect(page.locator("#board .promotion-dialog-button-group")).toHaveCount(4);
  const knight = await page.locator("#board .promotion-dialog-button-group[data-piece=wn] rect").boundingBox();
  await page.locator("#new-game").click();
  await page.locator("#confirm-yes").click();
  await expect(page.locator("#setup")).toBeVisible();
  await expect(page.locator("#board .promotion-dialog-button-group")).toHaveCount(0);
  await page.mouse.click(knight.x + knight.width / 2, knight.y + knight.height / 2);
  await page.waitForTimeout(300);
  await startGame(page);
  await drag(page, "e2", "e4");
  await waitForPlayerTurn(page);
  expect(errors).toEqual([]);
});
