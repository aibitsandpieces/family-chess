// Phase 2e, criterion 7: the lesson and a practice card still fit on the agreed sizes (the Phase 2d
// look tests' sizes) while the computer's reply is shown, after the checkmate and during Show the
// checkmate, with every control at least 44 by 44 px and nothing overlapping.
import { test, expect } from "@playwright/test";
import { addCard, cardFromMoment, emptyCards } from "../../public/js/practice.js";
import { drag } from "./helpers.mjs";
import { SIZES, fitsWithoutOverlap, hitAreasAtLeast44, iconButtonsLabelled } from "./look-helpers.mjs";
import { CARDS_KEY, openWith } from "./practice-helpers.mjs";
import { TWO_MATES, mateMoment, openMoment } from "./mate-line-helpers.mjs";

test.use({ timezoneId: "Europe/London" });

// The words of the buttons this phase shows (and the Show me buttons beside them) are not cut off.
async function noWordsCutOff(page) {
  const cut = await page.evaluate(() => [...document.querySelectorAll("#show-line, #practice-show-line, #lesson-show-me, #practice-show-me")]
    .filter((b) => b.offsetParent !== null && b.textContent.trim() !== "")
    .filter((b) => b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1)
    .map((b) => `${b.id} ${b.scrollWidth}>${b.clientWidth}`));
  expect(cut).toEqual([]);
}

async function fits(page) {
  await fitsWithoutOverlap(page);
  await noWordsCutOff(page);
  await hitAreasAtLeast44(page);
  await iconButtonsLabelled(page);
}

for (const size of SIZES) {
  test(`C7 mate line layout: the lesson's second half and Show the checkmate fit at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await openMoment(page, TWO_MATES);
    await fits(page); // before: asking for the first move
    await drag(page, "a8", "c8");
    await expect(page.locator("#review")).toHaveAttribute("data-mate-state", "waiting", { timeout: 15_000 });
    await fits(page); // during: the reply shown, "Now give checkmate."
    await drag(page, "c3", "d4");
    await expect(page.locator("#lesson-show-me")).toBeVisible();
    await fits(page); // a wrong try, with Show me
    await page.locator("#lesson-show-me").click();
    await expect(page.locator("#show-line")).toBeVisible();
    await fits(page); // after: the checkmate shown, with Try again and Show the checkmate
    for (let step = 1; step <= 3; step++) {
      await page.locator("#show-line").click();
      await expect(page.locator("#review")).toHaveAttribute("data-line-step", String(step));
      await fits(page);
    }
  });

  test(`C7 mate line layout: a mate-in-two practice card's second half and Show the checkmate fit at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await openWith(page, { [CARDS_KEY]: addCard(emptyCards(), cardFromMoment(mateMoment(TWO_MATES), "2026-12-08")) });
    await page.locator("#practice-start").click();
    await expect(page.locator("#practice")).toHaveAttribute("data-try", "waiting");
    await drag(page, "a8", "c8");
    await expect(page.locator("#practice")).toHaveAttribute("data-mate-state", "waiting", { timeout: 15_000 });
    await fits(page);
    await drag(page, "c3", "d4");
    await expect(page.locator("#practice-show-me")).toBeVisible();
    await fits(page);
    await page.locator("#practice-show-me").click();
    await expect(page.locator("#practice-show-line")).toBeVisible();
    await fits(page);
    await page.locator("#practice-show-line").click();
    await expect(page.locator("#practice")).toHaveAttribute("data-line-step", "1");
    await fits(page);
  });
}
