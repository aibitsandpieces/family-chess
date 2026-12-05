import { test, expect } from "@playwright/test";
import { START_FEN, boardPlacement, centre, drag, fen, openGame, placement, startGame, tap } from "./helpers.mjs";

const AFTER_E4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR";

test("C3 a legal move by dragging", async ({ page }) => {
  await openGame(page);
  await startGame(page);
  await drag(page, "e2", "e4");
  await expect(page.locator("#board")).toHaveAttribute("data-fen", /^rnbqkbnr\/pppppppp\/8\/8\/4P3\/8\/PPPP1PPP\/RNBQKBNR b/);
});

test("C3 a legal move by tapping the piece then the square", async ({ page }) => {
  await openGame(page);
  await startGame(page);
  await tap(page, "g1", "f3");
  await expect(page.locator("#board")).toHaveAttribute("data-fen", /^rnbqkbnr\/pppppppp\/8\/8\/8\/5N2\/PPPPPPPP\/RNBQKB1R b/);
});

test("C3 an illegal drag puts the piece back on its square", async ({ page }) => {
  await openGame(page);
  await startGame(page);
  await drag(page, "e2", "e5");
  await page.waitForTimeout(400);
  expect(await fen(page)).toBe(START_FEN);
  expect(await boardPlacement(page)).toBe(placement(START_FEN));
  await expect(page.locator("#board .pieces g[data-piece=wp][data-square=e2]")).toHaveCount(1);
  await expect(page.locator("#board .pieces g[data-square=e5]")).toHaveCount(0);
  await drag(page, "e2", "e4"); // still the player's turn
  await expect(page.locator("#board")).toHaveAttribute("data-board", AFTER_E4);
});

test("C3 an illegal tap move is refused", async ({ page }) => {
  await openGame(page);
  await startGame(page);
  await tap(page, "f1", "c4"); // bishop is blocked
  await page.waitForTimeout(400);
  expect(await fen(page)).toBe(START_FEN);
  await expect(page.locator("#board .pieces g[data-piece=wb][data-square=f1]")).toHaveCount(1);
});

test("C3 the player cannot move the computer's pieces, even while it is thinking", async ({ page }) => {
  await openGame(page);
  await startGame(page, { level: "club" });
  await drag(page, "e7", "e5"); // before any move
  await page.waitForTimeout(300);
  expect(await fen(page)).toBe(START_FEN);
  await drag(page, "e2", "e4");
  await expect(page.locator("#board")).toHaveAttribute("data-thinking", "true");
  await drag(page, "h7", "h5"); // the computer's turn: black pieces belong to the computer
  const state = await page.evaluate(() => ({ fen: board.dataset.fen, thinking: board.dataset.thinking }));
  expect(state.thinking).toBe("true"); // still the computer's turn, so this checked the right moment
  expect(state.fen).toBe("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1");
});

test.describe("on a touch screen", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test("C3 tapping the piece then the square works by touch", async ({ page }) => {
    await openGame(page);
    await startGame(page);
    const a = await centre(page, "d2");
    await page.touchscreen.tap(a.x, a.y);
    const b = await centre(page, "d4");
    await page.touchscreen.tap(b.x, b.y);
    await expect(page.locator("#board")).toHaveAttribute("data-fen", /^rnbqkbnr\/pppppppp\/8\/8\/3P4\/8\/PPP1PPPP\/RNBQKBNR b/);
  });

  test("C3 dragging works by touch", async ({ page }) => {
    await openGame(page);
    await startGame(page);
    const a = await centre(page, "e2");
    const b = await centre(page, "e4");
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, p) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p.x, y: p.y }] : [] });
    await touch("touchStart", a);
    for (let i = 1; i <= 8; i++) await touch("touchMove", { x: a.x + ((b.x - a.x) * i) / 8, y: a.y + ((b.y - a.y) * i) / 8 });
    await touch("touchEnd");
    await expect(page.locator("#board")).toHaveAttribute("data-fen", /^rnbqkbnr\/pppppppp\/8\/8\/4P3\/8\/PPPP1PPP\/RNBQKBNR b/);
  });
});
