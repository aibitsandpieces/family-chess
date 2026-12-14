// Phase 2g criterion 1, the coach's part: the board keeps the same box (as a game screen without the
// coach) through a nudge, a hint shown through all three steps and a warning with Show me and Take it
// back, at 412x915, 412x811, 390x844, 360x740, 360x640 and 1280x800; nothing goes off the screen and
// every control stays at least 44 by 44 px. Runs in the coach project (z-coach-*), so no other
// engine competes with the coach's.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { drag } from "./helpers.mjs";
import { coachBox, openCoached, turnCheckDone } from "./coach-helpers.mjs";
import { openSavedGame } from "./look-helpers.mjs";
import { STEADY_SIZES, steady } from "./steady-helpers.mjs";

const coach = JSON.parse(readFileSync(new URL("../fixtures/coach.json", import.meta.url), "utf8"));
const LOST = "2r3k1/p1q2pp1/Q3p2p/b1Np4/2nP1P2/4P1P1/5K1P/2B1N3 b - - 3 33";

for (const size of STEADY_SIZES) {
  test(`C1 steady board: the coach at ${size.width}x${size.height}: a nudge, a hint through its three steps, a warning with Show me and Take it back`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize(size);
    const step = steady(page);
    await openSavedGame(page, { moves: ["e2e4", "e7e5"] });
    await step("a game in progress (the reference)");
    // a nudge
    await openCoached(page, { moves: ["e2e4", "e7e5", "g1f3", "d8g5"], colour: "white" });
    await expect(coachBox(page)).toHaveAttribute("data-coach", "nudge", { timeout: 20_000 });
    await step("a nudge");
    // a hint, its three steps
    await openCoached(page, { startFen: coach.danger[0].fen });
    await turnCheckDone(page);
    await step("the turn check done");
    await page.locator("#hint").click();
    await expect(coachBox(page)).toHaveAttribute("data-hint-step", "1");
    await step("hint step 1");
    await page.locator("#hint").click();
    await expect(coachBox(page)).toHaveAttribute("data-hint-step", "2");
    await step("hint step 2");
    await expect(page.locator("#hint")).toBeEnabled({ timeout: 5000 });
    await page.locator("#hint").click();
    await expect(coachBox(page)).toHaveAttribute("data-hint-step", "3");
    await step("hint step 3");
    // a warning
    await openCoached(page, { startFen: LOST });
    await expect(coachBox(page)).toHaveAttribute("data-prepared", "true", { timeout: 20_000 });
    await drag(page, "c7", "b6");
    await expect(coachBox(page)).toHaveAttribute("data-coach", "warning", { timeout: 5000 });
    await step("the warning");
    await page.locator("#show-me").click();
    await expect(coachBox(page)).toHaveAttribute("data-coach", "warning-named");
    await step("the warning, Show me");
    await page.locator("#take-back").click();
    await expect(coachBox(page)).not.toHaveAttribute("data-coach", /warning/);
    await step("taken back");
  });
}
