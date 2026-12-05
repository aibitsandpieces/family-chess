import { test, expect } from "@playwright/test";
import { drag, openGame, openSaved, startGame } from "./helpers.mjs";

test("C10 the opening name shows after the player's move", async ({ page }) => {
  await openGame(page);
  await startGame(page);
  await expect(page.locator("#opening")).toHaveText("");
  await drag(page, "e2", "e4");
  await expect(page.locator("#opening")).toHaveText("Opening: King's Pawn Game (B00)");
});

test("C10 the last matched name stays once the game leaves known positions", async ({ page }) => {
  await openSaved(page, { moves: ["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "a8b8", "h1g1", "b8a8"] });
  await expect(page.locator("#opening")).toHaveText("Opening: Italian Game (C50)");
  await drag(page, "g1", "h1");
  await expect(page.locator("#board")).toHaveAttribute("data-fen", / b /);
  await expect(page.locator("#opening")).toHaveText("Opening: Italian Game (C50)");
});
