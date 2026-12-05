import { test, expect } from "@playwright/test";
import { GAME_KEY, START_FEN, drag, openGame } from "./helpers.mjs";

const QUEEN_LOST = ["e2e4", "e7e5", "d1g4", "d7d5", "a2a3"];
const FAILED = "The computer could not look at this game.";

// Holds back the engine's "go" commands while window.__holdGo is true, as if the engine had
// stopped answering. The test sets it; nothing is added to the game.
function controlSearches(page, holdFromStart) {
  return page.addInitScript((hold) => {
    const send = Worker.prototype.postMessage;
    window.__holdGo = hold;
    Worker.prototype.postMessage = function (message, ...rest) {
      if (window.__holdGo && typeof message === "string" && message.startsWith("go ")) return undefined;
      return send.call(this, message, ...rest);
    };
  }, holdFromStart);
}

async function saveFinished(page) {
  await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [GAME_KEY, {
    version: 1, startFen: START_FEN, moves: QUEEN_LOST, colour: "white", level: "beginner", undoCount: 0, resigned: true,
  }]);
}

test("C8 if the engine stops answering while it looks at the game, the lesson says it could not look at the game", async ({ page }) => {
  test.setTimeout(60_000);
  await openGame(page);
  await saveFinished(page);
  await controlSearches(page, true);
  await page.goto("./");
  await expect(page.locator("#review")).toHaveAttribute("data-review", "analysing", { timeout: 10_000 });
  await expect(page.locator("#review")).toHaveAttribute("data-review", "failed", { timeout: 15_000 });
  await expect(page.locator("#review-failed")).toHaveText(FAILED);
  await expect(page.locator("#review-progress")).toBeHidden();
});

test("C7 if the engine stops answering during a try, the lesson says so and offers no more tries", async ({ page }) => {
  test.setTimeout(60_000);
  await controlSearches(page, false);
  await openGame(page);
  await saveFinished(page);
  await openGame(page);
  await expect(page.locator("#review")).toHaveAttribute("data-review", "ready", { timeout: 30_000 });
  await page.locator("#see-lesson").click();
  await page.locator("#lesson-next").click();
  await page.locator("#try-again").click();
  await expect(page.locator("#review")).toHaveAttribute("data-try", "waiting");
  await page.evaluate(() => {
    window.__holdGo = true;
  });
  await drag(page, "g1", "f3"); // a move that needs the engine to judge it
  await expect(page.locator("#try-feedback")).toHaveText("Checking your move...");
  await expect(page.locator("#try-feedback")).toHaveText(FAILED, { timeout: 15_000 });
  await expect(page.locator("#review")).toHaveAttribute("data-try", "failed");
  await expect(page.locator("#try-again")).toBeDisabled();
});
