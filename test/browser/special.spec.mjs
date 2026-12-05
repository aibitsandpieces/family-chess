import { test, expect } from "@playwright/test";
import { drag, openSaved, saved, tap } from "./helpers.mjs";

test("C4 castling: dragging the king two squares also moves the rook", async ({ page }) => {
  await openSaved(page, { startFen: "r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1" });
  await drag(page, "e1", "g1");
  await expect(page.locator("#board")).toHaveAttribute("data-board", /\/R4RK1$/);
  expect((await saved(page)).moves[0]).toBe("e1g1");
});

test("C4 castling queen's side by tapping", async ({ page }) => {
  await openSaved(page, { startFen: "r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1" });
  await tap(page, "e1", "c1");
  await expect(page.locator("#board")).toHaveAttribute("data-board", /\/2KR3R$/);
});

test("C4 en passant removes the captured pawn", async ({ page }) => {
  await openSaved(page, { startFen: "rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3" });
  await drag(page, "e5", "d6");
  await expect(page.locator("#board")).toHaveAttribute("data-board", /^rnbqkbnr\/ppp1pppp\/3P4\/8\//);
  expect((await saved(page)).moves[0]).toBe("e5d6");
});

test("C4 promotion lets the player choose the piece", async ({ page }) => {
  await openSaved(page, { startFen: "8/P7/8/8/8/8/k7/4K3 w - - 0 1" });
  await drag(page, "a7", "a8");
  const knight = page.locator("#board .promotion-dialog-button-group[data-piece=wn]");
  await expect(knight).toBeVisible();
  await expect(page.locator("#board .promotion-dialog-button-group")).toHaveCount(4);
  await knight.locator("rect").click();
  await expect(page.locator("#board")).toHaveAttribute("data-board", /^N7\//);
  expect((await saved(page)).moves[0]).toBe("a7a8n");
});
