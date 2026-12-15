// Phase 2e: seeing the whole checkmate in the lesson. A finished game and its saved lesson (with a
// mate-in-two moment) are written into the device storage before the game opens, as the earlier
// phases do. Nothing is added to the game.
import { test, expect } from "@playwright/test";
import { drag } from "./helpers.mjs";
import { QUICKER, QUIET, TWO_MATES, TWO_REPLIES, controlSearches, openMoment } from "./mate-line-helpers.mjs";

const review = (page) => page.locator("#review");
const feedback = (page) => page.locator("#try-feedback");
const piece = (page, square) => page.locator(`#board g[data-piece][data-square=${square}]`);
const arrow = (page, kind, uci) => page.locator(`#board .arrow-${kind}[data-arrow=${uci}]`);

test("C2 mate line: after a right first move the board plays the computer's reply and asks for the checkmate; any checkmate is accepted", async ({ page }) => {
  await openMoment(page, TWO_MATES);
  await expect(review(page)).toHaveAttribute("data-half", "first");
  await expect(page.locator("#lesson-text")).toHaveText("You moved your pawn from h3 to h4. Can you find a better move?");
  await drag(page, "a8", "c8");
  await expect(review(page)).toHaveAttribute("data-try", "right");
  await expect(page.locator("#lesson-text")).toContainText("After your rook takes the bishop on c8, whatever the computer replies, you can give checkmate on your next move.");
  await expect(review(page)).toHaveAttribute("data-mate-state", "waiting", { timeout: 15_000 });
  await expect(review(page)).toHaveAttribute("data-half", "second");
  await expect(review(page)).toHaveAttribute("data-defence", "g8h7");
  await expect(review(page)).toHaveAttribute("data-defence-by", "engine");
  await expect(feedback(page)).toHaveText("The computer moves its king from g8 to h7. Now give checkmate.");
  await expect(piece(page, "h7")).toHaveAttribute("data-piece", "bk");
  await expect(piece(page, "c8")).toHaveAttribute("data-piece", "wr");
  await expect(arrow(page, "success", "a8c8")).toHaveCount(1);
  await expect(arrow(page, "info", "g8h7")).toHaveCount(1);
  await expect(arrow(page, "danger", "h3h4")).toHaveCount(0);
  await expect(review(page)).toHaveAttribute("data-mate", "");
  await expect(page.locator("#show-line")).toBeHidden();
  await expect(page.locator("#lesson-show-me")).toBeHidden(); // not before a wrong try
  // the second checkmate in sorted order is accepted as well as the first
  await drag(page, "c8", "h8");
  await expect(review(page)).toHaveAttribute("data-mate-state", "right");
  await expect(review(page)).toHaveAttribute("data-half", "done");
  await expect(review(page)).toHaveAttribute("data-mate", "c8h8");
  await expect(feedback(page)).toHaveText("Checkmate! Well found. Your rook moves from c8 to h8. That is checkmate.");
  await expect(arrow(page, "success", "c8h8")).toHaveCount(1);
  await expect(page.locator("#show-line")).toBeVisible();
  await expect(page.locator("#show-line")).toHaveText("Show the checkmate");
});

test("C2 mate line: a move that is not checkmate is refused; Show me only after a wrong try; two wrong tries show a checkmate", async ({ page }) => {
  await openMoment(page, TWO_MATES);
  await drag(page, "a8", "c8");
  await expect(review(page)).toHaveAttribute("data-mate-state", "waiting", { timeout: 15_000 });
  await drag(page, "c3", "d4"); // not checkmate
  await expect(feedback(page)).toHaveText("That is not checkmate. Have one more go.");
  await expect(review(page)).toHaveAttribute("data-mate-try", "c3d4");
  await expect(review(page)).toHaveAttribute("data-mate-state", "waiting");
  await expect(review(page)).toHaveAttribute("data-mate", "");
  await expect(piece(page, "c3")).toHaveAttribute("data-piece", "wq"); // back to the position after the reply
  await expect(page.locator("#lesson-show-me")).toBeVisible();
  await drag(page, "f3", "g4"); // not checkmate either
  await expect(review(page)).toHaveAttribute("data-mate-state", "answer");
  await expect(review(page)).toHaveAttribute("data-mate", "c3h8");
  await expect(feedback(page)).toHaveText("Not quite. Here is a checkmate. Your queen moves from c3 to h8. That is checkmate.");
  await expect(piece(page, "h8")).toHaveAttribute("data-piece", "wq");
  await expect(arrow(page, "success", "c3h8")).toHaveCount(1);
  await expect(page.locator("#lesson-show-me")).toBeHidden();
  await expect(page.locator("#show-line")).toBeVisible();
});

test("C2 mate line: after Show me in the first half the board goes on to the reply; Show me after one wrong checkmate try shows it", async ({ page }) => {
  await openMoment(page, TWO_REPLIES);
  await drag(page, "c4", "b5"); // the played move is always refused
  await page.locator("#lesson-show-me").click({ timeout: 10_000 });
  await expect(review(page)).toHaveAttribute("data-revealed", "true");
  await expect(review(page)).toHaveAttribute("data-try", "revealed");
  await expect(review(page)).toHaveAttribute("data-mate-state", "waiting", { timeout: 15_000 });
  const reply = await review(page).getAttribute("data-defence");
  expect(["f7e8", "f7f8"]).toContain(reply);
  await expect(feedback(page)).toHaveText(`The computer moves its king from f7 to ${reply.slice(2)}. Now give checkmate.`);
  await expect(page.locator("#lesson-show-me")).toBeHidden();
  await drag(page, "e6", "d7"); // takes the knight, but it is not checkmate
  await expect(feedback(page)).toHaveText("That is not checkmate. Have one more go.");
  await expect(page.locator("#lesson-show-me")).toBeVisible();
  await page.locator("#lesson-show-me").click();
  await expect(review(page)).toHaveAttribute("data-mate-state", "revealed");
  await expect(review(page)).toHaveAttribute("data-mate", "e6f7");
  await expect(feedback(page)).toHaveText("Here is a checkmate. Your queen moves from e6 to f7. That is checkmate.");
  await expect(piece(page, "f7")).toHaveAttribute("data-piece", "wq");
});

test("C4 mate line: Show the checkmate steps through the whole line with an arrow and one sentence per step, as often as wanted", async ({ page }) => {
  await openMoment(page, TWO_MATES);
  await drag(page, "a8", "c8");
  await expect(review(page)).toHaveAttribute("data-mate-state", "waiting", { timeout: 15_000 });
  await drag(page, "c3", "h8");
  await expect(review(page)).toHaveAttribute("data-mate-state", "right");
  const button = page.locator("#show-line");
  const steps = [
    { text: "Your rook takes the bishop on c8. That is check.", kind: "success", uci: "a8c8", square: "c8", piece: "wr", label: "Next step" },
    { text: "The computer moves its king from g8 to h7.", kind: "info", uci: "g8h7", square: "h7", piece: "bk", label: "Next step" },
    { text: "Your queen moves from c3 to h8. That is checkmate.", kind: "success", uci: "c3h8", square: "h8", piece: "wq", label: "Watch again" },
  ];
  for (let round = 0; round < 2; round++) {
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      await button.click();
      await expect(review(page)).toHaveAttribute("data-line-step", String(i + 1));
      await expect(feedback(page)).toHaveText(s.text);
      await expect(page.locator("#board [data-arrow]")).toHaveCount(1); // one arrow: this step's
      await expect(arrow(page, s.kind, s.uci)).toHaveCount(1);
      await expect(piece(page, s.square)).toHaveAttribute("data-piece", s.piece);
      await expect(button).toHaveText(s.label);
    }
  }
  // the board takes no moves while the line is shown (after the Phase 2e fresh review: a real drag)
  await button.click();
  await expect(review(page)).toHaveAttribute("data-line-step", "1");
  await drag(page, "c3", "h8");
  await drag(page, "c8", "c1");
  await page.waitForTimeout(800);
  await expect(review(page)).toHaveAttribute("data-mate-try", "c3h8");
  await expect(review(page)).toHaveAttribute("data-line-step", "1");
  await expect(review(page)).toHaveAttribute("data-mate-state", "right");
  await expect(piece(page, "c3")).toHaveAttribute("data-piece", "wq");
  await expect(piece(page, "c8")).toHaveAttribute("data-piece", "wr");
  await expect(page.locator("#board g[data-piece][data-square=h8]")).toHaveCount(0);
  await expect(page.locator("#board g[data-piece][data-square=c1]")).toHaveCount(0);
});

test("C1 C2 mate line: a quiet first move gets the same second half, and the replay says nothing about check", async ({ page }) => {
  await openMoment(page, QUIET);
  await drag(page, "c6", "b6");
  await expect(review(page)).toHaveAttribute("data-mate-state", "waiting", { timeout: 15_000 });
  await expect(page.locator("#lesson-text")).toContainText("After your king goes from c6 to b6, whatever the computer replies, you can give checkmate on your next move.");
  await expect(feedback(page)).toHaveText("The computer moves its king from a8 to b8. Now give checkmate.");
  await drag(page, "h1", "h8");
  await expect(review(page)).toHaveAttribute("data-mate-state", "right");
  await page.locator("#show-line").click();
  await expect(feedback(page)).toHaveText("You move your king from c6 to b6.");
});

test("C2 mate line: another first move that plain code proves carries on from the player's own move", async ({ page }) => {
  await openMoment(page, QUIET);
  await drag(page, "c6", "c7"); // Kc7 forces mate too: judged by the engine, proved by plain code
  await expect(review(page)).toHaveAttribute("data-try", "right", { timeout: 15_000 });
  await expect(review(page)).toHaveAttribute("data-mate-state", "waiting", { timeout: 15_000 });
  await expect(review(page)).toHaveAttribute("data-defence", "a8a7");
  await expect(piece(page, "c7")).toHaveAttribute("data-piece", "wk");
  await expect(arrow(page, "success", "c6c7")).toHaveCount(1);
  await drag(page, "h1", "a1");
  await expect(review(page)).toHaveAttribute("data-mate-state", "right");
  await page.locator("#show-line").click();
  await expect(feedback(page)).toHaveText("You move your king from c6 to c7.");
});

test("C2 mate line: a first try that is checkmate at once needs no second half, and Show the checkmate plays the moment's own line", async ({ page }) => {
  await openMoment(page, QUICKER);
  await drag(page, "b2", "b7");
  await expect(review(page)).toHaveAttribute("data-try", "right");
  await expect(feedback(page)).toHaveText("That is checkmate straight away.");
  await expect(review(page)).toHaveAttribute("data-half", "done");
  await expect(review(page)).toHaveAttribute("data-mate-state", "");
  await expect(page.locator("#show-line")).toBeVisible({ timeout: 15_000 });
  await page.locator("#show-line").click();
  await expect(feedback(page)).toHaveText("You move your king from c6 to b6.");
  await page.locator("#show-line").click();
  await expect(feedback(page)).toHaveText("The computer moves its king from a8 to b8.");
  await page.locator("#show-line").click();
  await expect(review(page)).toHaveAttribute("data-line-step", "3");
  await expect(feedback(page)).toHaveText(/That is checkmate\.$/);
});

test("C3 mate line: when the engine stops answering, the fixed fallback reply is shown, a checkmate follows, and nothing false is said", async ({ page }) => {
  test.setTimeout(60_000);
  await controlSearches(page, true);
  await openMoment(page, TWO_REPLIES);
  await drag(page, "e2", "e6"); // the better move itself: no engine needed to judge it
  await expect(review(page)).toHaveAttribute("data-try", "right");
  await expect(feedback(page)).toHaveText("The computer is choosing its reply...", { timeout: 5_000 });
  await expect(review(page)).toHaveAttribute("data-mate-state", "waiting", { timeout: 20_000 });
  await expect(review(page)).toHaveAttribute("data-defence-by", "fallback");
  await expect(review(page)).toHaveAttribute("data-defence", "f7e8"); // the first in sorted UCI order
  await expect(feedback(page)).toHaveText("The computer moves its king from f7 to e8. Now give checkmate.");
  await drag(page, "e6", "f7");
  await expect(review(page)).toHaveAttribute("data-mate-state", "right");
  // the engine has now failed: opening the moment again shows the first move at once and still
  // plays the second half, with the fallback and plain-code judging
  await page.locator("#lesson-back").click();
  await page.locator("#lesson-next").click();
  await expect(review(page)).toHaveAttribute("data-try", "failed");
  await expect(review(page)).toHaveAttribute("data-mate-state", "waiting", { timeout: 15_000 });
  await expect(review(page)).toHaveAttribute("data-defence-by", "fallback");
  await drag(page, "e6", "e7"); // not checkmate
  await expect(feedback(page)).toHaveText("That is not checkmate. Have one more go.");
  await drag(page, "e6", "f7");
  await expect(review(page)).toHaveAttribute("data-mate-state", "right");
  await expect(page.locator("#try-again")).toBeDisabled();
});

test("C2 mate line: Back, Next and Try again leave a second half cleanly; the same game shows the same reply again", async ({ page }) => {
  await openMoment(page, TWO_REPLIES);
  await drag(page, "e2", "e6");
  await expect(review(page)).toHaveAttribute("data-mate-state", "waiting", { timeout: 15_000 });
  const first = await review(page).getAttribute("data-defence");
  await page.locator("#lesson-back").click();
  await expect(review(page)).toHaveAttribute("data-half", "");
  await expect(review(page)).toHaveAttribute("data-defence", "");
  await page.locator("#lesson-next").click();
  await expect(review(page)).toHaveAttribute("data-half", "first");
  await drag(page, "e2", "e6");
  await expect(review(page)).toHaveAttribute("data-mate-state", "waiting", { timeout: 15_000 });
  await expect(review(page)).toHaveAttribute("data-defence", first);
  // Try again waits while the checkmate is asked for (N5, after the Phase 2e fresh review), so the
  // second half is finished first
  await drag(page, "e6", "f7");
  await expect(review(page)).toHaveAttribute("data-mate-state", "right");
  await page.locator("#try-again").click();
  await expect(review(page)).toHaveAttribute("data-half", "first");
  await expect(review(page)).toHaveAttribute("data-try", "waiting");
  await expect(page.locator("#show-line")).toBeHidden();
});
