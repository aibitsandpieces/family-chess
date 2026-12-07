// Helpers for the Phase 2d browser tests: saved data written before the game opens (as the earlier
// phases do), each screen reached as the player would, and the checks that a screen fits, that its
// parts do not overlap and that icon-only buttons are labelled. Nothing is added to the game.
import { expect } from "@playwright/test";
import { GAME_KEY, START_FEN, openGame } from "./helpers.mjs";
import { coachData } from "./coach-helpers.mjs";

export const WIDE_FONT = '* { font-family: "DejaVu Sans", Verdana, sans-serif !important; letter-spacing: 0.03em !important; }';
export const SIZES = [
  { width: 320, height: 568 },
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
  { width: 1280, height: 800 },
];

// The longest opening name in the table, then captures by both sides: white is a pawn ahead.
export const LONG_OPENING = ["d2d4", "d7d5", "c1f4", "c7c5", "e2e4", "d5e4", "d4c5", "e7e5", "f4e5", "g8f6"];

// Writes a saved game (version 2, coach data) from a page that runs no game, then opens the game.
export async function openSavedGame(page, { startFen = START_FEN, moves = [], colour = "white", level = "beginner", resigned = false, undoCount = 0, coach = {}, version = 2, extra = {} } = {}) {
  await page.goto("licences.html");
  const saved = version === 1
    ? { version: 1, startFen, moves, colour, level, undoCount, resigned }
    : { version: 2, startFen, moves, colour, level, undoCount, resigned, coach: coachData(moves, coach) };
  await page.evaluate(([key, value, more]) => {
    localStorage.clear();
    localStorage.setItem(key, JSON.stringify(value));
    for (const [k, v] of Object.entries(more)) localStorage.setItem(k, JSON.stringify(v));
  }, [GAME_KEY, saved, extra]);
  await openGame(page);
}

// True when the page fits the screen, nothing visible leaves it, and the main parts of the screen do
// not overlap. Text inside a box that scrolls is checked as the box (which must then scroll).
export async function fitsWithoutOverlap(page) {
  const m = await page.evaluate(() => {
    const el = document.documentElement;
    const shown = (e) => e && e.offsetParent !== null && e.getBoundingClientRect().width > 0;
    const scrollBoxes = ".lesson-text, .facts, .extra-text, .progress-body";
    const items = [...document.querySelectorAll("button, label, p, h1, h2, a, .taken-piece, .name-bar, #board, .dot, .step-bar li, " + scrollBoxes)]
      .filter((e) => shown(e) && (e.matches(scrollBoxes) || !e.parentElement.closest(scrollBoxes)));
    const rects = items.map((e) => e.getBoundingClientRect());
    const outside = items.filter((e, i) => {
      const r = rects[i];
      return r.top < -0.5 || r.left < -0.5 || r.bottom > innerHeight + 0.5 || r.right > innerWidth + 0.5;
    }).map((e) => e.id || e.className || e.tagName);
    const unreachable = [...document.querySelectorAll(scrollBoxes)].filter((e) => shown(e) && e.scrollHeight > e.clientHeight + 1 && !["auto", "scroll"].includes(getComputedStyle(e).overflowY)).map((e) => e.id || e.className);
    // the parts of the screen, and each part of the panel
    const parts = [document.getElementById("head"), document.getElementById("above"), document.getElementById("board"), document.getElementById("below"),
      ...document.querySelector(".main-panel").children, document.getElementById("tabs")].filter(shown);
    const boxes = parts.map((e) => ({ id: e.id || e.className, r: e.getBoundingClientRect() }));
    const overlaps = [];
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i].r;
        const b = boxes[j].r;
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (w > 0.5 && h > 0.5) overlaps.push(`${boxes[i].id} / ${boxes[j].id}`);
      }
    }
    return { scrollH: el.scrollHeight, scrollW: el.scrollWidth, h: innerHeight, w: innerWidth, outside, unreachable, overlaps, count: items.length };
  });
  expect(m.scrollH).toBeLessThanOrEqual(m.h);
  expect(m.scrollW).toBeLessThanOrEqual(m.w);
  expect(m.outside).toEqual([]);
  expect(m.unreachable).toEqual([]);
  expect(m.overlaps).toEqual([]);
  expect(m.count).toBeGreaterThan(3);
}

// Every visible button with no words of its own has a label for screen readers.
export async function iconButtonsLabelled(page) {
  const unlabelled = await page.evaluate(() => [...document.querySelectorAll("button")]
    .filter((b) => b.offsetParent !== null && b.textContent.trim() === "" && !(b.getAttribute("aria-label") ?? "").trim())
    .map((b) => b.id || b.className));
  expect(unlabelled).toEqual([]);
}

export const screenIs = (page, name) => expect(page.locator("body")).toHaveAttribute("data-screen", name);

// After the Phase 2d fresh review (S4): every control the player can press (buttons, links, the
// choices, the Coach switch's row, the tabs and back arrows) is at least 44 by 44 px.
export async function hitAreasAtLeast44(page) {
  const small = await page.evaluate(() => [...document.querySelectorAll("button, a[href], label:has(input), .switch")]
    .filter((e) => e.offsetParent !== null)
    .map((e) => ({ id: e.id || e.className || e.textContent.trim().slice(0, 20), r: e.getBoundingClientRect() }))
    .filter(({ r }) => r.width > 0 && (r.width < 43.5 || r.height < 43.5))
    .map(({ id, r }) => `${id} ${Math.round(r.width)}x${Math.round(r.height)}`));
  expect(small).toEqual([]);
}
