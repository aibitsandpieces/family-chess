import { test, expect } from "@playwright/test";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { START_FEN, drag, fen, isLegalStep, openGame, startGame, waitForPlayerTurn } from "./helpers.mjs";

// The player's next move: the first of these that is legal now, otherwise any legal non-promotion move.
function nextMove(fenText) {
  const legal = new Chess(fenText).moves({ verbose: true }).filter((m) => !m.promotion);
  const wanted = ["e2e4", "d2d3", "g1f3", "b1c3", "c2c3", "h2h3"];
  const move = wanted.map((w) => legal.find((m) => m.from + m.to === w)).find(Boolean) ?? legal[0];
  return [move.from, move.to];
}

for (const level of ["beginner", "improver", "club"]) {
  test(`C6 C7 the engine in a Web Worker replies with a legal move within 2 seconds: ${level}`, async ({ page }) => {
    await openGame(page);
    expect(page.workers().some((w) => w.url().includes("stockfish-19-lite-single.js"))).toBe(true);
    await startGame(page, { colour: "white", level });
    for (let turn = 0; turn < 3; turn++) {
      const before = await fen(page);
      const [from, to] = nextMove(before);
      const started = Date.now();
      await drag(page, from, to);
      await expect(page.locator("#board")).toHaveAttribute("data-fen", / b /);
      const afterPlayer = await fen(page);
      await expect(page.locator("#board")).toHaveAttribute("data-fen", / w /, { timeout: 5000 });
      const elapsed = Date.now() - started;
      const afterComputer = await fen(page);
      expect(isLegalStep(before, afterPlayer)).toBe(true);
      expect(isLegalStep(afterPlayer, afterComputer)).toBe(true);
      expect(elapsed).toBeLessThan(2000);
      expect(elapsed).toBeGreaterThanOrEqual(400); // the minimum reply time
      await waitForPlayerTurn(page);
    }
  });
}

test("C6 the board stays responsive while the computer thinks", async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => {
    window.__frames = [];
    const loop = (t) => {
      window.__frames.push(t);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
  await page.evaluate(() => (window.__start = performance.now()));
  await startGame(page, { colour: "black", level: "club" }); // the computer moves first
  await expect(page.locator("#board")).toHaveAttribute("data-thinking", "true");
  // while it thinks, the page still answers a tap at once
  await page.locator("#more").click(); // Phase 2d: Resign and New game are under More (agreed at the clarify gate, O1)
  const tapped = Date.now();
  await page.locator("#resign").click();
  await expect(page.locator("#confirm")).toBeVisible();
  expect(Date.now() - tapped).toBeLessThan(500);
  expect(await page.locator("#board").getAttribute("data-thinking")).toBe("true");
  await page.locator("#confirm-no").click();
  await waitForPlayerTurn(page);
  // no frame was held up for long at any point from pressing Start to the computer's reply
  const maxGap = await page.evaluate(() => {
    const f = window.__frames.filter((t) => t >= window.__start);
    return Math.max(...f.slice(1).map((t, i) => t - f[i]));
  });
  expect(maxGap).toBeLessThan(150);
  expect(await fen(page)).not.toBe(START_FEN);
});
