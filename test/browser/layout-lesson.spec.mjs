import { test, expect } from "@playwright/test";
import { GAME_KEY, START_FEN, openGame, startGame } from "./helpers.mjs";

const SIZES = [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
  { width: 1280, height: 800 },
];
const QUEEN_LOST = ["e2e4", "e7e5", "d1g4", "d7d5", "a2a3"];

// The same check as layout.spec.mjs, also covering the lesson's text.
async function fitsWithoutScrolling(page) {
  const m = await page.evaluate(() => {
    const el = document.documentElement;
    const rect = (sel) => document.querySelector(sel).getBoundingClientRect();
    const visible = [...document.querySelectorAll("#board, .panel button, .panel label, #status, .footer a, #storage-note, #lesson-text, #try-feedback")]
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
  expect(m.board.width).toBeGreaterThan(Math.min(m.w, m.h) * 0.5);
  expect(Math.abs(m.board.width - m.board.height)).toBeLessThan(1);
}

function blockSaving(page) {
  return page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
    };
  });
}

for (const size of SIZES) {
  test(`C15 the game screen fits without scrolling with the storage note showing at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await blockSaving(page);
    await openGame(page);
    await startGame(page);
    await expect(page.locator("#storage-note")).toBeVisible();
    await fitsWithoutScrolling(page);
  });

  for (const note of [false, true]) {
    test(`C15 the lesson screen fits without scrolling${note ? " with the storage note showing" : ""} at ${size.width}x${size.height}`, async ({ page }) => {
      test.setTimeout(60_000);
      await page.setViewportSize(size);
      await openGame(page);
      await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [GAME_KEY, {
        version: 1, startFen: START_FEN, moves: QUEEN_LOST, colour: "white", level: "beginner", undoCount: 0, resigned: true,
      }]);
      if (note) await blockSaving(page);
      await openGame(page);
      await expect(page.locator("#review")).toHaveAttribute("data-review", "ready", { timeout: 30_000 });
      if (note) await expect(page.locator("#storage-note")).toBeVisible();
      await fitsWithoutScrolling(page); // game over, with the "See your lesson" button
      await page.locator("#see-lesson").click();
      await fitsWithoutScrolling(page); // the lesson
      await page.locator("#lesson-next").click();
      await expect(page.locator("#review")).toHaveAttribute("data-step", "moment");
      await fitsWithoutScrolling(page); // a moment, with the longest sentences
      await page.locator("#try-again").click();
      await expect(page.locator("#try-feedback")).not.toBeEmpty();
      await fitsWithoutScrolling(page); // a try, with its feedback line
    });
  }
}
