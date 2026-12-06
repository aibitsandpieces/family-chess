// Helpers for the Phase 2c browser tests: saved data is written into the device storage before
// the game opens (as the earlier phases do), and the date is set with Playwright's clock. Nothing
// is added to the game.
import { expect } from "@playwright/test";
import { openGame } from "./helpers.mjs";

export const TODAY = "2026-12-10";
export const CARDS_KEY = "family-chess:cards";
export const HISTORY_KEY = "family-chess:history";
export const PUZZLES_KEY = "family-chess:puzzles";
export const DRILLS_KEY = "family-chess:drills";

// Fixes the date the game sees (local time in London; timers still run).
export async function setDate(page, date = TODAY) {
  await page.clock.setFixedTime(new Date(`${date}T10:00:00`));
}

// Writes each key from a page of the same site that runs no game, then opens the game.
export async function openWith(page, entries = {}, { date = TODAY } = {}) {
  await setDate(page, date);
  await page.goto("licences.html");
  await page.evaluate((data) => {
    localStorage.clear();
    for (const [k, v] of Object.entries(data)) localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
  }, entries);
  await openGame(page);
}

export const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
export const raw = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);

// True when the whole page fits on the screen without scrolling, with nothing outside it.
export async function fitsScreen(page, extra = "") {
  const m = await page.evaluate((sel) => {
    const el = document.documentElement;
    const visible = [...document.querySelectorAll(`#board, .panel button, .panel label, .panel h2, .panel p, .footer a${sel}`)]
      .filter((e) => e.offsetParent !== null)
      .map((e) => e.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0);
    return {
      scrollH: el.scrollHeight, scrollW: el.scrollWidth, h: innerHeight, w: innerWidth,
      outside: visible.filter((r) => r.top < -0.5 || r.left < -0.5 || r.bottom > innerHeight + 0.5 || r.right > innerWidth + 0.5).length,
    };
  }, extra);
  expect(m.scrollH).toBeLessThanOrEqual(m.h);
  expect(m.scrollW).toBeLessThanOrEqual(m.w);
  expect(m.outside).toBe(0);
}
