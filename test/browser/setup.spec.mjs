import { test, expect } from "@playwright/test";
import { centre, choose, fen, openGame, startGame, waitForPlayerTurn } from "./helpers.mjs";

test("C2 the player chooses white, black or random, and Beginner, Learner, Improver or Club", async ({ page }) => {
  await openGame(page);
  const values = (name) => page.locator(`#setup input[name=${name}]`).evaluateAll((els) => els.map((e) => e.value));
  expect(await values("colour")).toEqual(["white", "black", "random"]);
  expect(await values("level")).toEqual(["beginner", "learner", "improver", "club"]);
  await expect(page.locator("#setup label")).toHaveText([" White", " Black", " Random", " Beginner", " Learner", " Improver", " Club"]);
});

test("C2 playing black turns the board round and the computer moves first", async ({ page }) => {
  await openGame(page);
  await startGame(page, { colour: "black", level: "improver" });
  await expect(page.locator("#board")).toHaveAttribute("data-colour", "black");
  await expect(page.locator("#board")).toHaveAttribute("data-level", "improver");
  const a1 = await centre(page, "a1");
  const a8 = await centre(page, "a8");
  expect(a1.y).toBeLessThan(a8.y); // black at the bottom
  await waitForPlayerTurn(page);
  expect((await fen(page)).split(" ")[1]).toBe("b");
  await expect(page.locator("#game-info")).toHaveText("You play black. Level: Improver.");
});

test("C2 random gives the player white or black, and the choice is remembered", async ({ page }) => {
  await openGame(page);
  await startGame(page, { colour: "random", level: "club" });
  const colour = await page.locator("#board").getAttribute("data-colour");
  expect(["white", "black"]).toContain(colour);
  await page.locator("#more").click(); // Phase 2d: Resign and New game are under More (agreed at the clarify gate, O1)
  await page.locator("#new-game").click();
  await page.locator("#confirm-yes").click();
  await expect(page.locator("#setup")).toBeVisible();
  await expect(page.locator("#setup input[value=random]")).toBeChecked();
  await expect(page.locator("#setup input[value=club]")).toBeChecked();
  await page.reload();
  await expect(page.locator("#setup input[value=random]")).toBeChecked();
  await expect(page.locator("#setup input[value=club]")).toBeChecked();
});

test("C2 the board takes no moves until a game is started", async ({ page }) => {
  // Phase 2d (agreed at the clarify gate, O2): the start screen shows no board at all, so it cannot be
  // moved on; the board keeps the starting position until a game starts.
  await openGame(page);
  await choose(page, "level", "beginner");
  await expect(page.locator("#board")).toBeHidden();
  await page.waitForTimeout(600); // longer than a move animation
  const pieces = await page.evaluate(() => ({
    e2: document.querySelectorAll("#board .pieces g[data-square=e2]").length,
    e4: document.querySelectorAll("#board .pieces g[data-square=e4]").length,
  }));
  expect(pieces).toEqual({ e2: 1, e4: 0 });
  await expect(page.locator("#setup")).toBeVisible();
});
