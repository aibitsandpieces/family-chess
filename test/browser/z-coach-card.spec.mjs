// After the Phase 2g fresh review (fix 1): on a short phone the card's scroll box is small, so the
// coach's message must come before the capture sentence and be scrolled into view. After a real
// capture by the player that the coach warns about, the warning's question is wholly inside the card
// at 360x640 and 393x700, with the usual font and with a wide one (two-line sentences). Runs in the
// coach project (z-coach-*).
import { test, expect } from "@playwright/test";
import { drag } from "./helpers.mjs";
import { coachBox, openCoached } from "./coach-helpers.mjs";
import { nothingOffScreen } from "./steady-helpers.mjs";
import { WIDE_FONT } from "./look-helpers.mjs";

const LOST = "2r3k1/p1q2pp1/Q3p2p/b1Np4/2nP1P2/4P1P1/5K1P/2B1N3 b - - 3 33";

// The part of the element the card's scroll box shows, and whether all of it shows.
const inCard = (page, id) => page.evaluate((i) => {
  const box = document.getElementById("card-scroll").getBoundingClientRect();
  const r = document.getElementById(i).getBoundingClientRect();
  return { whole: r.top >= box.top - 0.5 && r.bottom <= box.bottom + 0.5 && r.bottom <= innerHeight, top: Math.round(r.top), bottom: Math.round(r.bottom), boxTop: Math.round(box.top), boxBottom: Math.round(box.bottom) };
}, id);

for (const size of [{ width: 360, height: 640 }, { width: 393, height: 700 }]) for (const wide of [false, true]) {
  test(`F1 card: after the player's capture, the coach's warning is wholly in the card, with the capture sentence below it, at ${size.width}x${size.height}${wide ? " with a wide font" : ""}`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize(size);
    await openCoached(page, { startFen: LOST });
    if (wide) await page.addStyleTag({ content: WIDE_FONT }); // the capture sentence takes two lines
    await expect(coachBox(page)).toHaveAttribute("data-prepared", "true", { timeout: 20_000 });
    await drag(page, "c7", "c5"); // the queen takes the knight, and the pawn on d4 can take her
    await expect(page.locator("#capture-note")).toHaveText("You took the computer's knight on c5.");
    await expect(coachBox(page)).toHaveAttribute("data-coach", "warning", { timeout: 5000 });
    await expect(coachBox(page)).toHaveText("Look again. Is everything safe?");
    expect(await inCard(page, "coach")).toMatchObject({ whole: true });
    // the coach's message comes before the capture sentence (and the status)
    const order = await page.evaluate(() => ["coach", "status", "capture-note"].map((id) => document.getElementById(id).getBoundingClientRect().top));
    expect(order[0]).toBeLessThan(order[1]);
    expect(order[1]).toBeLessThan(order[2]);
    await nothingOffScreen(page);
    await page.locator("#show-me").click();
    await expect(coachBox(page)).toHaveAttribute("data-coach", "warning-named");
    expect(await inCard(page, "coach")).toMatchObject({ whole: true });
    await nothingOffScreen(page);
  });
}
