import { test, expect } from "@playwright/test";
import { centre, drag, openGame, openSaved, startGame, waitForPlayerTurn } from "./helpers.mjs";

const ENGINE_FAILED_TEXT = "The computer could not start. Please reload the page.";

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

test("C11 C12 when the device cannot save, the game still plays and says it will not be saved", async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
    };
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await openGame(page);
  await expect(page.locator("#storage-note")).toBeHidden();
  await startGame(page);
  await expect(page.locator("#storage-note")).toHaveText("This game will not be saved on this device.");
  await expect(page.locator("#storage-note")).toBeVisible();
  await drag(page, "e2", "e4");
  await waitForPlayerTurn(page);
  await page.locator("#undo").click();
  await expect(page.locator("#undo-count")).toHaveText("1");
  expect(errors).toEqual([]);
});
