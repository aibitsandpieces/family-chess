// Helpers for the Phase 2g browser tests: the board's box (x, y, width and height, to the pixel),
// recorded at every step and compared with the first; and a check that nothing on the screen goes off
// it (an element inside a box that scrolls counts as the part of it that box shows, except the coach's
// message and a confirm question, which must be wholly in view: after the fresh review). Nothing is
// added to the game.
import { expect } from "@playwright/test";
import { hitAreasAtLeast44 } from "./look-helpers.mjs";

export const STEADY_SIZES = [
  { width: 412, height: 915 },
  { width: 412, height: 811 }, // about a Pixel 7's Chrome tab, its bars showing
  { width: 390, height: 844 },
  { width: 360, height: 740 },
  { width: 360, height: 640 },
  { width: 1280, height: 800 },
];

// The longest opening name in the table, then a long run of captures by both sides (13 pieces taken
// by the player, 9 by the computer), the computer's last move taking a pawn.
export const MANY_TAKEN = ["d2d4", "d7d5", "c1f4", "c7c5", "e2e4", "d5e4", "d4c5", "e7e5", "f4e5", "g8f6", "e5b8", "f8c5", "b8a7", "d8d1", "e1d1",
  "a8a7", "d1e1", "a7a2", "a1a2", "c5f2", "e1f2", "e8d8", "a2a8", "f6g4", "f2e2", "g4h2", "h1h2", "h8e8", "h2h7", "e8e5", "a8c8", "d8c8", "h7g7", "e5h5",
  "g7f7", "h5h3", "f7b7", "c8b7"];
// The board's box, rounded to a tenth of a pixel.
export const boardBox = (page) => page.evaluate(() => {
  const r = document.getElementById("board").getBoundingClientRect();
  return [r.x, r.y, r.width, r.height].map((v) => Math.round(v * 10) / 10).join(",");
});

// Every visible control and piece of text is on the screen: its part that shows (clipped by any box
// that scrolls around it) is inside the window. The page itself never scrolls.
export async function nothingOffScreen(page) {
  const m = await page.evaluate(() => {
    const el = document.documentElement;
    const shown = (e) => e.offsetParent !== null && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().height > 0;
    const scrolls = (e) => ["auto", "scroll", "hidden"].includes(getComputedStyle(e).overflowY);
    const out = [];
    for (const e of document.querySelectorAll("button, a[href], label, p, h1, h2, h3, li, textarea, .name-bar, .taken-piece, #board")) {
      if (!shown(e)) continue;
      let r = e.getBoundingClientRect();
      let top = r.top;
      let bottom = r.bottom;
      for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) {
        if (scrolls(a) && a !== document.querySelector(".layout") && a !== document.querySelector(".main-panel")) {
          const b = a.getBoundingClientRect();
          top = Math.max(top, b.top);
          bottom = Math.min(bottom, b.bottom);
        }
      }
      if (bottom <= top) continue; // scrolled out of view inside its own box
      if (top < -0.5 || bottom > innerHeight + 0.5 || r.left < -0.5 || r.right > innerWidth + 0.5) out.push(`${e.id || e.className || e.tagName} ${Math.round(top)}-${Math.round(bottom)}`);
    }
    // and nothing is cut off by the panel itself (it never scrolls): its children end inside it
    const panel = document.querySelector(".main-panel");
    const pb = panel.getBoundingClientRect();
    for (const c of panel.children) {
      if (!shown(c)) continue;
      const r = c.getBoundingClientRect();
      if (r.bottom > pb.bottom + 0.5) out.push(`${c.id || c.className} below the panel`);
    }
    // after the fresh review: the coach's message and a confirm question are wholly in view, never
    // half hidden in the card's scroll box
    for (const id of ["coach", "confirm-text"]) {
      const e = document.getElementById(id);
      if (!shown(e)) continue;
      const r = e.getBoundingClientRect();
      const boxes = [{ top: 0, bottom: innerHeight }];
      for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) if (scrolls(a)) boxes.push(a.getBoundingClientRect());
      if (boxes.some((b) => r.top < b.top - 0.5 || r.bottom > b.bottom + 0.5)) out.push(`#${id} not wholly in view ${Math.round(r.top)}-${Math.round(r.bottom)}`);
    }
    return { scrollH: el.scrollHeight, h: innerHeight, out };
  });
  expect(m.scrollH).toBeLessThanOrEqual(m.h);
  expect(m.out).toEqual([]);
}

// Records the board's box after each step and checks it is the same as at the first step, that
// nothing is off the screen and that every control is at least 44 by 44 px.
export function steady(page) {
  const seen = [];
  let reference = null;
  const step = async (label) => {
    const box = await boardBox(page);
    seen.push(`${label}: ${box}`);
    reference ??= box;
    expect(box, `${label} (the steps so far: ${seen.join(" | ")})`).toBe(reference);
    await nothingOffScreen(page);
    await hitAreasAtLeast44(page);
  };
  step.seen = seen;
  step.reference = () => reference;
  return step;
}
