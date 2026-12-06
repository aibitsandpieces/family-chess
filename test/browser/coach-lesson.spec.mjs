// Phase 2b criteria 1 (the lesson asks for the better move first) and 9 (the fast-move note).
import { test, expect } from "@playwright/test";
import { drag, openSaved } from "./helpers.mjs";
import { openCoached } from "./coach-helpers.mjs";

// White brings the queen out early, then leaves it where the c8 bishop can take it (a2a3).
const QUEEN_LOST = ["e2e4", "e7e5", "d1g4", "d7d5", "a2a3"];
const review = (page) => page.locator("#review");
const better = (page) => page.locator("#board .arrow-success");
const markers = (page) => page.locator("#board .markers use, #board .marker");

async function firstMoment(page) {
  await expect(review(page)).toHaveAttribute("data-review", "ready", { timeout: 30_000 });
  await page.locator("#see-lesson").click();
  await page.locator("#lesson-next").click();
  await expect(review(page)).toHaveAttribute("data-played", "a2a3");
}

// Nothing about the answer is on the screen: no green arrow, no marked square, no explanation.
async function answerHidden(page) {
  await expect(better(page)).toHaveCount(0);
  await expect(markers(page)).toHaveCount(0);
  await expect(review(page)).toHaveAttribute("data-revealed", "false");
  await expect(page.locator("#lesson-text")).not.toContainText("better move was");
  await expect(page.locator("#lesson-text")).not.toContainText("unprotected");
}

test("C1 coach lesson: a moment asks for the better move first; a wrong first try reveals nothing; the second shows the answer", async ({ page }) => {
  test.setTimeout(60_000);
  await openSaved(page, { moves: QUEEN_LOST, resigned: true });
  await firstMoment(page);
  await expect(review(page)).toHaveAttribute("data-try", "waiting");
  await expect(page.locator("#lesson-text")).toHaveText("You moved your pawn from a2 to a3. Can you find a better move?");
  await expect(page.locator("#board .arrow-danger[data-arrow=a2a3]")).toHaveCount(1);
  await expect(page.locator("#lesson-show-me")).toBeHidden();
  await expect(page.locator("#try-again")).toBeHidden();
  await answerHidden(page);
  // a wrong first try: still nothing about the answer, and now "Show me" is offered
  await drag(page, "a2", "a3");
  await expect(page.locator("#try-feedback")).toHaveText("Not quite. Have one more go.", { timeout: 10_000 });
  await expect(review(page)).toHaveAttribute("data-try", "waiting");
  await answerHidden(page);
  await expect(page.locator("#lesson-show-me")).toBeVisible();
  // the second wrong try shows the better move and the explanation
  await drag(page, "h2", "h3");
  await expect(review(page)).toHaveAttribute("data-try", "answer", { timeout: 10_000 });
  const move = await review(page).getAttribute("data-better");
  await expect(page.locator(`#board .arrow-success[data-arrow=${move.slice(0, 4)}]`)).toHaveCount(1);
  await expect(page.locator("#lesson-text")).toContainText("That left your queen on g4 unprotected.");
  await expect(page.locator("#lesson-text")).toContainText("A better move was");
  await expect(page.locator("#try-again")).toBeVisible();
  await expect(page.locator("#lesson-show-me")).toBeHidden();
});

test("C1 coach lesson: finding the better move shows the arrow at once; \"Show me\" after a wrong try shows it too", async ({ page }) => {
  test.setTimeout(60_000);
  await openSaved(page, { moves: QUEEN_LOST, resigned: true });
  await firstMoment(page);
  const move = await review(page).getAttribute("data-better");
  await drag(page, move.slice(0, 2), move.slice(2, 4));
  await expect(review(page)).toHaveAttribute("data-try", "right", { timeout: 10_000 });
  await expect(page.locator("#try-feedback")).toHaveText("That's it!");
  await expect(page.locator(`#board .arrow-success[data-arrow=${move.slice(0, 4)}]`)).toHaveCount(1);
  await expect(page.locator("#lesson-text")).toContainText("A better move was");
  // back and forward again: the moment asks afresh
  await page.locator("#lesson-back").click();
  await page.locator("#lesson-next").click();
  await answerHidden(page);
  await drag(page, "a2", "a3");
  await expect(page.locator("#lesson-show-me")).toBeVisible({ timeout: 10_000 });
  await answerHidden(page);
  await page.locator("#lesson-show-me").click();
  await expect(review(page)).toHaveAttribute("data-try", "revealed");
  await expect(page.locator(`#board .arrow-success[data-arrow=${move.slice(0, 4)}]`)).toHaveCount(1);
  await expect(page.locator("#lesson-text")).toContainText("A better move was");
});

for (const [label, ms, note] of [["after a move under 3 seconds", 1000, true], ["not after a slower move", 5000, false]]) {
  test(`C9 coach lesson: the fast-move note appears ${label}`, async ({ page }) => {
    test.setTimeout(60_000);
    await openCoached(page, { moves: QUEEN_LOST, colour: "white", resigned: true, coach: { moveTimes: [6000, null, 6000, null, ms] } });
    await firstMoment(page);
    await expect(page.locator("#lesson-text")).not.toContainText("quickly");
    await drag(page, "a2", "a3");
    await page.locator("#lesson-show-me").click({ timeout: 10_000 });
    await expect(review(page)).toHaveAttribute("data-fast-note", String(note));
    const text = page.locator("#lesson-text");
    if (note) await expect(text).toContainText("You moved quickly here. Taking a moment to check might have saved your queen.");
    else await expect(text).not.toContainText("quickly");
    // the note never changes the finding
    await expect(text).toContainText("That left your queen on g4 unprotected.");
  });
}
