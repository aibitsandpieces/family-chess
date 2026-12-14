// Phase 2e, criterion 5: a practice card made from a mate-in-two moment behaves as the lesson does.
// The first try of the first half decides the card's schedule (the Phase 2c rules); the second half
// and Show the checkmate are practice only and never move the card.
import { test, expect } from "@playwright/test";
import { addCard, cardFromMoment, emptyCards } from "../../public/js/practice.js";
import { drag } from "./helpers.mjs";
import { CARDS_KEY, openWith, stored } from "./practice-helpers.mjs";
import { QUIET, TWO_MATES, mateMoment } from "./mate-line-helpers.mjs";

test.use({ timezoneId: "Europe/London" });

const practice = (page) => page.locator("#practice");
const feedback = (page) => page.locator("#practice-feedback");
const piece = (page, square) => page.locator(`#board g[data-piece][data-square=${square}]`);
const cardsOf = (...positions) => positions.reduce((s, p) => addCard(s, cardFromMoment(mateMoment(p), "2026-12-08")), emptyCards());

test("C5 mate line cards: a right first try moves the card on; two wrong checkmate tries then the answer leave it as it was", async ({ page }) => {
  await openWith(page, { [CARDS_KEY]: cardsOf(TWO_MATES) });
  await page.locator("#practice-start").click();
  await expect(practice(page)).toHaveAttribute("data-try", "waiting");
  await expect(practice(page)).toHaveAttribute("data-half", "first");
  await drag(page, "a8", "c8");
  await expect(feedback(page)).toHaveText("That's it!");
  await expect(page.locator("#practice-text")).toContainText("After your rook takes the bishop on c8, whatever the computer replies, you can give checkmate on your next move.");
  const afterFirst = await stored(page, CARDS_KEY);
  expect(afterFirst.cards[0]).toMatchObject({ gap: 3, due: "2026-12-13", cleared: false });
  await expect(practice(page)).toHaveAttribute("data-mate-state", "waiting", { timeout: 15_000 });
  await expect(practice(page)).toHaveAttribute("data-defence", "g8h7");
  await expect(feedback(page)).toHaveText("The computer moves its king from g8 to h7. Now give checkmate.");
  await expect(page.locator("#practice-next")).toBeVisible(); // the second half can be skipped
  await drag(page, "c3", "d4");
  await expect(feedback(page)).toHaveText("That is not checkmate. Have one more go.");
  await expect(page.locator("#practice-show-me")).toBeVisible();
  await drag(page, "f3", "g4");
  await expect(practice(page)).toHaveAttribute("data-mate-state", "answer");
  await expect(feedback(page)).toHaveText("Not quite. Here is a checkmate. Your queen moves from c3 to h8. That is checkmate.");
  await expect(piece(page, "h8")).toHaveAttribute("data-piece", "wq");
  // Show the checkmate, through every step
  const button = page.locator("#practice-show-line");
  await button.click();
  await expect(feedback(page)).toHaveText("Your rook takes the bishop on c8. That is check.");
  await button.click();
  await expect(feedback(page)).toHaveText("The computer moves its king from g8 to h7.");
  await button.click();
  await expect(feedback(page)).toHaveText("Your queen moves from c3 to h8. That is checkmate.");
  await expect(button).toHaveText("Watch again");
  expect(await stored(page, CARDS_KEY)).toEqual(afterFirst);
});

test("C5 mate line cards: a wrong first try sends the card back to 1 day; finding the checkmate after Show me does not change that", async ({ page }) => {
  await openWith(page, { [CARDS_KEY]: cardsOf(QUIET) });
  await page.locator("#practice-start").click();
  await expect(practice(page)).toHaveAttribute("data-try", "waiting");
  await drag(page, "h1", "h2"); // the played move: always refused
  await expect(feedback(page)).toHaveText("Not quite. Have one more go.");
  const afterFirst = await stored(page, CARDS_KEY);
  expect(afterFirst.cards[0]).toMatchObject({ gap: 1, due: "2026-12-11" });
  await page.locator("#practice-show-me").click();
  await expect(practice(page)).toHaveAttribute("data-revealed", "true");
  await expect(practice(page)).toHaveAttribute("data-mate-state", "waiting", { timeout: 15_000 });
  await expect(page.locator("#practice-show-me")).toBeHidden();
  await expect(feedback(page)).toHaveText("The computer moves its king from a8 to b8. Now give checkmate.");
  await drag(page, "h1", "h8");
  await expect(practice(page)).toHaveAttribute("data-mate-state", "right");
  await expect(feedback(page)).toHaveText("Checkmate! Well found. Your rook moves from h1 to h8. That is checkmate.");
  await expect(page.locator("#practice-show-line")).toBeVisible();
  expect(await stored(page, CARDS_KEY)).toEqual(afterFirst);
  // the next press ends the session; the card is still as the first try left it
  await page.locator("#practice-next").click();
  await expect(practice(page)).toHaveAttribute("data-state", "done");
  await expect(practice(page)).toHaveAttribute("data-half", "");
  expect(await stored(page, CARDS_KEY)).toEqual(afterFirst);
});
