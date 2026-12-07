import { test, expect } from "@playwright/test";
import { START_FEN, openGame, placement, startGame } from "./helpers.mjs";

const SIZES = [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
  { width: 1280, height: 800 },
];

// Phase 2d (agreed at the clarify gate, O2): the start screen shows no board, so its check leaves out
// only the board-size assertions; everything else is checked as before.
async function fitsWithoutScrolling(page, { boardShown = true } = {}) {
  const m = await page.evaluate(() => {
    const el = document.documentElement;
    const rect = (sel) => document.querySelector(sel).getBoundingClientRect();
    const visible = [...document.querySelectorAll("#board, .panel button, .panel label, #status, .footer a")]
      .filter((e) => e.offsetParent !== null || e.id === "board")
      .map((e) => e.getBoundingClientRect());
    return {
      scrollH: el.scrollHeight, scrollW: el.scrollWidth, h: innerHeight, w: innerWidth,
      board: rect("#board").toJSON(),
      outside: visible.filter((r) => r.top < 0 || r.left < 0 || r.bottom > innerHeight + 0.5 || r.right > innerWidth + 0.5).length,
    };
  });
  expect(m.scrollH).toBeLessThanOrEqual(m.h);
  expect(m.scrollW).toBeLessThanOrEqual(m.w);
  expect(m.outside).toBe(0);
  if (boardShown) {
    expect(m.board.width).toBeGreaterThan(Math.min(m.w, m.h) * 0.5);
    expect(Math.abs(m.board.width - m.board.height)).toBeLessThan(1);
  }
}

for (const size of SIZES) {
  test(`C1 an 8 by 8 board in the starting position fits without scrolling at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await openGame(page);
    await expect(page.locator("#board rect[data-square]")).toHaveCount(64);
    await expect(page.locator("#board .pieces g[data-piece]")).toHaveCount(32);
    expect(await page.locator("#board").getAttribute("data-board")).toBe(placement(START_FEN));
    await expect(page.locator("#setup")).toBeVisible();
    await fitsWithoutScrolling(page, { boardShown: false });
    await startGame(page);
    await fitsWithoutScrolling(page);
  });
}
