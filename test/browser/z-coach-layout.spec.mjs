// Phase 2b criterion 14: the game screen fits without scrolling with a hint or a warning showing,
// at the Phase 1 sizes and 320x568, with the storage note, and with a wide font.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { GAME_KEY, drag, openGame } from "./helpers.mjs";
import { coachBox, coachData, sideOf, turnCheckDone } from "./coach-helpers.mjs";

const coach = JSON.parse(readFileSync(new URL("../fixtures/coach.json", import.meta.url), "utf8"));
const SIZES = [
  { width: 320, height: 568 },
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
  { width: 1280, height: 800 },
];
// The same wide font as layout-fonts.spec.mjs.
const WIDE_FONT = '* { font-family: "DejaVu Sans", Verdana, sans-serif !important; letter-spacing: 0.03em !important; }';
const LOST = "2r3k1/p1q2pp1/Q3p2p/b1Np4/2nP1P2/4P1P1/5K1P/2B1N3 b - - 3 33";

// The same check as layout-lesson.spec.mjs, also covering the coach's message.
async function fitsWithoutScrolling(page) {
  const m = await page.evaluate(() => {
    const el = document.documentElement;
    const rect = (sel) => document.querySelector(sel).getBoundingClientRect();
    const visible = [...document.querySelectorAll("#board, .panel button, .panel label, #status, #coach, .footer a, #storage-note")]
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

// Opens a coached saved game, then blocks saving (so the storage note shows) and reloads.
async function open(page, startFen, wide) {
  await openGame(page);
  await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [GAME_KEY, {
    version: 2, startFen, moves: [], colour: sideOf(startFen), level: "beginner", undoCount: 0, resigned: false, coach: coachData([]),
  }]);
  await blockSaving(page);
  await openGame(page);
  if (wide) await page.addStyleTag({ content: WIDE_FONT });
}

// The note shows once the game first tries to save (after a hint or a move).
const noteShows = (page) => expect(page.locator("#storage-note")).toBeVisible();

for (const size of SIZES) {
  for (const wide of [false, true]) {
    const font = wide ? " with a wide font" : "";

    test(`C14 coach layout: fits with a hint's third step showing${font} at ${size.width}x${size.height}`, async ({ page }) => {
      test.setTimeout(60_000);
      await page.setViewportSize(size);
      await open(page, coach.danger[0].fen, wide);
      await turnCheckDone(page);
      await page.locator("#hint").click();
      await noteShows(page);
      await fitsWithoutScrolling(page);
      await page.locator("#hint").click();
      await expect(page.locator("#hint")).toBeEnabled({ timeout: 5000 });
      await page.locator("#hint").click();
      await expect(coachBox(page)).toHaveAttribute("data-hint-step", "3");
      await fitsWithoutScrolling(page);
    });

    test(`C14 coach layout: fits with the longest coach message (nothing found)${font} at ${size.width}x${size.height}`, async ({ page }) => {
      test.setTimeout(60_000);
      await page.setViewportSize(size);
      await open(page, coach.nothing[0].fen, wide);
      await turnCheckDone(page);
      await page.locator("#hint").click();
      await expect(coachBox(page)).toHaveAttribute("data-coach", "nothing");
      await noteShows(page);
      await fitsWithoutScrolling(page);
    });

    test(`C14 coach layout: fits with the warning showing, before and after Show me${font} at ${size.width}x${size.height}`, async ({ page }) => {
      test.setTimeout(60_000);
      await page.setViewportSize(size);
      await open(page, LOST, wide);
      await expect(coachBox(page)).toHaveAttribute("data-prepared", "true", { timeout: 20_000 });
      await drag(page, "c7", "b6");
      await expect(coachBox(page)).toHaveAttribute("data-coach", "warning", { timeout: 5000 });
      await noteShows(page);
      await fitsWithoutScrolling(page);
      await page.locator("#show-me").click();
      await expect(coachBox(page)).toHaveAttribute("data-coach", "warning-named");
      await fitsWithoutScrolling(page);
    });
  }
}
