import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { GAME_KEY, START_FEN, openGame } from "./helpers.mjs";

const MESSY = JSON.parse(readFileSync(new URL("../fixtures/messy-games.json", import.meta.url), "utf8")).games.find((g) => g.seed === 3000);

test("C8 the lesson for a messy 40-move beginner-style game is ready within 20 seconds", async ({ page }) => {
  test.setTimeout(90_000);
  await openGame(page);
  await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [GAME_KEY, {
    version: 1, startFen: START_FEN, moves: MESSY.moves, colour: MESSY.playerColour, level: "beginner", undoCount: 0, resigned: true,
  }]);
  const started = Date.now();
  await page.goto("./");
  await expect(page.locator("#review")).toHaveAttribute("data-review", "ready", { timeout: 25_000 });
  const took = Date.now() - started;
  const moments = await page.locator("#review").getAttribute("data-moments");
  console.log(`lesson for the messy game (${MESSY.moves.length} half-moves, player ${MESSY.playerColour}) ready in ${took} ms with ${moments} moments`);
  expect(took).toBeLessThan(20_000);
});
