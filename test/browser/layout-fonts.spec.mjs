import { test, expect } from "@playwright/test";
import { GAME_KEY, START_FEN, openGame, startGame } from "./helpers.mjs";

// Phones do not all have the same fonts. This stylesheet, added by the test only, swaps every
// font for a wide one (DejaVu Sans, wider than most phone system fonts) and spaces the letters
// out a little more, so the layout must fit with room to spare. Nothing is added to the game.
const WIDE_FONT = '* { font-family: "DejaVu Sans", Verdana, sans-serif !important; letter-spacing: 0.03em !important; }';
// Far wider than any real phone font: the words may no longer all fit, but nothing may leave the
// screen; the lesson text scrolls inside its own box instead.
const VERY_WIDE_FONT = '* { font-family: "DejaVu Sans", Verdana, sans-serif !important; letter-spacing: 0.12em !important; }';

const SIZES = [
  { width: 320, height: 568 }, // a small older phone, beyond the four Phase 1 sizes
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
  { width: 1280, height: 800 },
];
const QUEEN_LOST = ["e2e4", "e7e5", "d1g4", "d7d5", "a2a3"];

async function fitsWithoutScrolling(page) {
  const m = await page.evaluate(() => {
    const el = document.documentElement;
    const rect = (sel) => document.querySelector(sel).getBoundingClientRect();
    const visible = [...document.querySelectorAll("#board, .panel button, .panel label, #status, .footer a, #storage-note, #lesson-text, #try-feedback")]
      .filter((e) => e.offsetParent !== null || e.id === "board")
      .map((e) => e.getBoundingClientRect());
    const text = document.getElementById("lesson-text");
    const lineHeight = parseFloat(getComputedStyle(text).lineHeight) || 18;
    return {
      scrollH: el.scrollHeight, scrollW: el.scrollWidth, h: innerHeight, w: innerWidth,
      board: rect("#board").toJSON(),
      outside: visible.filter((r) => r.top < 0 || r.left < 0 || r.bottom > innerHeight + 0.5 || r.right > innerWidth + 0.5).length,
      textLines: text.offsetParent ? text.clientHeight / lineHeight : null,
      // if the lesson text is longer than its box, the box must scroll so every word can be read
      textReachable: text.scrollHeight <= text.clientHeight + 1 || ["auto", "scroll"].includes(getComputedStyle(text).overflowY),
    };
  });
  expect(m.scrollH).toBeLessThanOrEqual(m.h);
  expect(m.scrollW).toBeLessThanOrEqual(m.w);
  expect(m.outside).toBe(0);
  expect(m.board.width).toBeGreaterThan(Math.min(m.w, m.h) * 0.5);
  if (m.textLines !== null) expect(m.textLines).toBeGreaterThanOrEqual(2.9); // at least three lines of the lesson show
  expect(m.textReachable).toBe(true);
}

function blockSaving(page) {
  return page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
    };
  });
}

for (const size of SIZES) {
  test(`C15 with a wide font, the game screen fits with the storage note showing at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await blockSaving(page);
    await openGame(page);
    await page.addStyleTag({ content: WIDE_FONT });
    await startGame(page);
    await expect(page.locator("#storage-note")).toBeVisible();
    await fitsWithoutScrolling(page);
  });

  for (const [label, font] of [["a wide font", WIDE_FONT], ["a very wide font", VERY_WIDE_FONT]]) {
  test(`C15 with ${label}, the lesson screen fits with the storage note showing at ${size.width}x${size.height}`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize(size);
    await openGame(page);
    await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [GAME_KEY, {
      version: 1, startFen: START_FEN, moves: QUEEN_LOST, colour: "white", level: "beginner", undoCount: 0, resigned: true,
    }]);
    await blockSaving(page);
    await openGame(page);
    await page.addStyleTag({ content: font });
    await expect(page.locator("#review")).toHaveAttribute("data-review", "ready", { timeout: 30_000 });
    await expect(page.locator("#storage-note")).toBeVisible();
    await fitsWithoutScrolling(page);
    await page.locator("#see-lesson").click();
    await fitsWithoutScrolling(page);
    await page.locator("#lesson-next").click();
    await expect(page.locator("#review")).toHaveAttribute("data-step", "moment");
    await fitsWithoutScrolling(page);
    await page.locator("#try-again").click();
    await expect(page.locator("#try-feedback")).not.toBeEmpty();
    await fitsWithoutScrolling(page);
  });
  }
}
