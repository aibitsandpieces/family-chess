// After the Phase 2g fresh review: a confirm question is wholly in view on a short phone after a
// capture (fix 1); "Scroll down for more." comes only for the question, the coach, the status and the
// capture sentence, not for the game info and the opening name (fix 3); the update offer's words are
// written only when they change (fix 8); nothing on the screen can be pulled or chained by an
// overscroll (fix 11). Saved games are written into the device storage before the game opens.
import { test, expect } from "@playwright/test";
import { openSavedGame } from "./look-helpers.mjs";
import { openWith } from "./practice-helpers.mjs";
import { MANY_TAKEN, nothingOffScreen } from "./steady-helpers.mjs";

test.use({ timezoneId: "Europe/London" });

for (const size of [{ width: 360, height: 640 }, { width: 393, height: 700 }]) {
  test(`F1 card: the resign question is wholly in view after a capture at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await openSavedGame(page, { moves: MANY_TAKEN });
    await expect(page.locator("#capture-note")).toBeVisible();
    await page.locator("#more").click();
    await page.locator("#resign").click();
    await expect(page.locator("#confirm-text")).toHaveText("Resign this game?");
    await nothingOffScreen(page); // the question must be wholly in view, not only inside the scroll box
  });
}

test("F3 card: at 360x640 the game info and the opening name can be scrolled to, but the note does not come for them alone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await openSavedGame(page, { moves: ["d2d4", "d7d5", "c1f4", "c7c5", "e2e4", "d5e4", "d4c5", "e7e5", "f4e5", "g8f6"] });
  await expect(page.locator("#opening")).toContainText("Morris Countergambit Accepted");
  const m = await page.evaluate(() => {
    const box = document.getElementById("card-scroll");
    const b = box.getBoundingClientRect();
    const last = ["confirm-text", "coach", "status", "capture-note"].map((id) => document.getElementById(id)).filter((e) => !e.hidden && e.offsetParent).map((e) => e.getBoundingClientRect().bottom);
    return { overflows: box.scrollHeight > box.clientHeight + 2, scrolls: getComputedStyle(box).overflowY, mainLinesFit: Math.max(...last) <= b.bottom + 2 };
  });
  expect(m).toEqual({ overflows: true, scrolls: "auto", mainLinesFit: true });
  await expect(page.locator("#card-more")).toBeHidden();
  // the opening name is still there to read by scrolling
  await page.locator("#card-scroll").evaluate((b) => b.scrollTo(0, b.scrollHeight));
  const visible = await page.evaluate(() => {
    const b = document.getElementById("card-scroll").getBoundingClientRect();
    const o = document.getElementById("opening").getBoundingClientRect();
    return o.top >= b.top - 0.5 && o.bottom <= b.bottom + 0.5;
  });
  expect(visible).toBe(true);
});

test("F8 update offer: its words are written only when they change, not at every drawing of the screen", async ({ page }) => {
  await openWith(page);
  await page.evaluate(() => {
    window.__offerWrites = 0;
    new MutationObserver((list) => (window.__offerWrites += list.length)).observe(document.getElementById("update-offer-text"), { childList: true, characterData: true, subtree: true });
  });
  for (let i = 0; i < 3; i++) {
    await page.locator("#open-progress").click();
    await page.locator("#tab-play").click();
  }
  expect(await page.evaluate(() => window.__offerWrites)).toBe(0);
});

test("F11 overscroll: the page and every box that scrolls have overscroll-behavior none (no pull-to-refresh or scroll chaining)", async ({ page }) => {
  await openSavedGame(page, { moves: MANY_TAKEN });
  const values = await page.evaluate(() => {
    const out = {};
    for (const sel of ["html", "body", ".card-scroll", ".lesson-text", ".facts", ".extra-text", ".progress-body", ".copy-text"]) {
      const e = document.querySelector(sel);
      out[sel] = e ? getComputedStyle(e).overscrollBehaviorY : "missing";
    }
    return out;
  });
  expect(values).toEqual({ html: "none", body: "none", ".card-scroll": "none", ".lesson-text": "none", ".facts": "none", ".extra-text": "none", ".progress-body": "none", ".copy-text": "none" });
  // and every element whose words scroll on any screen shown here is one of those
  const scrollers = await page.evaluate(() => [...document.querySelectorAll("body *")].filter((e) => ["auto", "scroll"].includes(getComputedStyle(e).overflowY) && getComputedStyle(e).overscrollBehaviorY !== "none").map((e) => e.id || e.className));
  expect(scrollers).toEqual([]);
});
