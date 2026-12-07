// After the Phase 2e fresh review: leaving a moment, a step or a card while its work is still on the
// way (a try being checked, the computer choosing its reply) never touches what is shown next; the
// "choosing" line only while a search runs; Try again waits while the checkmate is asked for. The
// engine's node-limited answers are held back and let go by the test (holdEngineUntilReleased, as the
// Phase 2b tests do). Nothing is added to the game.
import { test, expect } from "@playwright/test";
import { addCard, cardFromMoment, emptyCards } from "../../public/js/practice.js";
import { drag } from "./helpers.mjs";
import { holdEngineUntilReleased } from "./coach-helpers.mjs";
import { CARDS_KEY, openWith } from "./practice-helpers.mjs";
import { QUIET, TWO_MATES, TWO_REPLIES, controlSearches, mateMoment, openMoment } from "./mate-line-helpers.mjs";

test.use({ timezoneId: "Europe/London" });

const review = (page) => page.locator("#review");
const piece = (page, square) => page.locator(`#board g[data-piece][data-square=${square}]`);
const arrows = (page) => page.locator("#board [data-arrow]");
const hold = (page) => page.evaluate(() => {
  window.__holdNodes = true;
});
const release = (page) => page.evaluate(() => window.__releaseNodes());
const CHOOSING = "The computer is choosing its reply...";

// The second moment (QUIET) as it first shows, untouched.
async function quietUntouched(page, root = review(page)) {
  await expect(root).toHaveAttribute("data-fen", QUIET.fen);
  await expect(root).toHaveAttribute("data-half", "first");
  await expect(root).toHaveAttribute("data-defence", "");
  await expect(root).toHaveAttribute("data-mate-state", "");
  await expect(root).toHaveAttribute("data-revealed", "false");
  await expect(arrows(page)).toHaveCount(1);
  await expect(page.locator("#board .arrow-danger[data-arrow=h1h2]")).toHaveCount(1);
  await expect(piece(page, "c6")).toHaveAttribute("data-piece", "wk");
  await expect(piece(page, "a8")).toHaveAttribute("data-piece", "bk");
  await expect(piece(page, "h1")).toHaveAttribute("data-piece", "wr");
  await expect(page.locator("#board g[data-piece]")).toHaveCount(3);
}

test("C2 S1 mate line review: a try still being checked when Next is pressed never touches the next moment", async ({ page }) => {
  await holdEngineUntilReleased(page);
  await openMoment(page, [TWO_MATES, QUIET]);
  await hold(page);
  await drag(page, "h3", "h4"); // the played move: refused at once, no engine
  await expect(page.locator("#lesson-show-me")).toBeVisible();
  await drag(page, "c3", "h8"); // judged by the engine: its answer is held back
  await expect(review(page)).toHaveAttribute("data-try", "checking");
  await expect.poll(() => page.evaluate(() => window.__heldAnswers.length)).toBeGreaterThan(0);
  await page.locator("#lesson-next").click();
  await expect(review(page)).toHaveAttribute("data-try", "waiting");
  await release(page);
  await page.waitForTimeout(1500);
  await quietUntouched(page);
  await expect(review(page)).toHaveAttribute("data-try", "waiting");
  await expect(page.locator("#lesson-text")).toHaveText("You moved your rook from h1 to h2. Can you find a better move?");
  await expect(page.locator("#try-feedback")).toHaveText("Your turn. Find a better move on the board.");
  await expect(page.locator("#lesson-show-me")).toBeHidden();
});

for (const action of ["Next", "Back", "Try again", "closing the lesson"]) {
  test(`C2 S4 mate line review: ${action} while the computer is choosing its reply leaves the new step untouched`, async ({ page }) => {
    await holdEngineUntilReleased(page);
    await openMoment(page, [TWO_REPLIES, QUIET]);
    await hold(page);
    await drag(page, "e2", "e6");
    await expect(page.locator("#try-feedback")).toHaveText(CHOOSING, { timeout: 5_000 });
    await expect.poll(() => page.evaluate(() => window.__heldAnswers.length)).toBeGreaterThan(0);
    if (action === "Next") await page.locator("#lesson-next").click();
    if (action === "Back") await page.locator("#lesson-back").click();
    if (action === "Try again") await page.locator("#try-again").click();
    if (action === "closing the lesson") await page.locator("#lesson-exit").click();
    await release(page);
    await page.waitForTimeout(1500);
    await expect(review(page)).toHaveAttribute("data-defence", "");
    await expect(review(page)).toHaveAttribute("data-mate-state", "");
    if (action === "Next") return quietUntouched(page);
    if (action === "Try again") {
      await expect(review(page)).toHaveAttribute("data-half", "first");
      await expect(review(page)).toHaveAttribute("data-try", "waiting");
      await expect(arrows(page)).toHaveCount(1);
      await expect(page.locator("#board .arrow-danger[data-arrow=c4b5]")).toHaveCount(1);
      await expect(piece(page, "e2")).toHaveAttribute("data-piece", "wq");
      await expect(piece(page, "f7")).toHaveAttribute("data-piece", "bk");
      return;
    }
    // Back (the lesson step) and closing (the game screen) both show the game's final position
    await expect(review(page)).toHaveAttribute("data-half", "");
    await expect(page.locator("body")).toHaveAttribute("data-screen", action === "Back" ? "lesson" : "game");
    await expect(arrows(page)).toHaveCount(0);
    await expect(piece(page, "g4")).toHaveAttribute("data-piece", "wq");
    await expect(piece(page, "e2")).toHaveCount(0);
  });
}

test("C5 S4 mate line review: Next card while the computer is choosing its reply leaves the next card untouched", async ({ page }) => {
  await holdEngineUntilReleased(page);
  const cards = [TWO_REPLIES, QUIET].reduce((s, p) => addCard(s, cardFromMoment(mateMoment(p), "2026-12-08")), emptyCards());
  await openWith(page, { [CARDS_KEY]: cards });
  await page.locator("#practice-start").click();
  const practice = page.locator("#practice");
  await expect(practice).toHaveAttribute("data-try", "waiting");
  await expect(practice).toHaveAttribute("data-fen", TWO_REPLIES.fen);
  await hold(page);
  await drag(page, "e2", "e6");
  await expect(page.locator("#practice-feedback")).toHaveText(CHOOSING, { timeout: 5_000 });
  await expect.poll(() => page.evaluate(() => window.__heldAnswers.length)).toBeGreaterThan(0);
  await page.locator("#practice-next").click();
  await expect(practice).toHaveAttribute("data-try", "waiting");
  await release(page);
  await page.waitForTimeout(1500);
  await quietUntouched(page, practice);
  await expect(page.locator("#practice-feedback")).toHaveText("Your turn. Find a better move on the board.");
});

test("C3 N3 mate line review: with the fallback reply the \"choosing\" line never shows, and the pause stays", async ({ page }) => {
  test.setTimeout(60_000);
  await controlSearches(page, true);
  await page.addInitScript(() => {
    window.__feedback = [];
    new MutationObserver(() => {
      const t = document.getElementById("try-feedback")?.textContent;
      if (t && window.__feedback.at(-1) !== t) window.__feedback.push(t);
    }).observe(document, { subtree: true, childList: true, characterData: true });
  });
  await openMoment(page, TWO_REPLIES);
  await drag(page, "e2", "e6"); // the engine's answers are dropped: this one search times out
  await expect(review(page)).toHaveAttribute("data-mate-state", "waiting", { timeout: 20_000 });
  await expect(review(page)).toHaveAttribute("data-defence-by", "fallback");
  // the engine has failed now: the moment opened again uses the fallback straight away
  await page.locator("#lesson-back").click();
  await page.evaluate(() => {
    window.__feedback = [];
  });
  const opened = Date.now();
  await page.locator("#lesson-next").click();
  await expect(review(page)).toHaveAttribute("data-mate-state", "waiting", { timeout: 10_000 });
  expect(Date.now() - opened).toBeGreaterThanOrEqual(600); // the pause before the reply is kept
  const seen = await page.evaluate(() => window.__feedback);
  expect(seen).not.toContain(CHOOSING);
  await expect(page.locator("#try-feedback")).toHaveText("The computer moves its king from f7 to e8. Now give checkmate.");
});

test("C2 N5 mate line review: Try again waits while the checkmate is asked for, and comes back when the second half ends", async ({ page }) => {
  await openMoment(page, TWO_MATES);
  await drag(page, "a8", "c8");
  await expect(review(page)).toHaveAttribute("data-mate-state", "waiting", { timeout: 15_000 });
  await expect(page.locator("#try-again")).toBeVisible();
  await expect(page.locator("#try-again")).toBeDisabled();
  await drag(page, "c3", "d4");
  await expect(page.locator("#lesson-show-me")).toBeVisible();
  await expect(page.locator("#try-again")).toBeDisabled();
  await page.locator("#lesson-show-me").click();
  await expect(review(page)).toHaveAttribute("data-mate-state", "revealed");
  await expect(page.locator("#try-again")).toBeEnabled();
});
