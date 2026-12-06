// Phase 2d criterion 4 in the browser: the "Before you move" checklist's six steps come in the fixed
// order, one at a time; each question shows before its facts; the facts are the plain-code facts;
// nothing names a best move; closing it leaves the game exactly as it was; Show me counts as help and
// opening the checklist does not.
import { test, expect } from "@playwright/test";
import { drag, fen, saved, waitForPlayerTurn } from "./helpers.mjs";
import { LONG_OPENING, openSavedGame, screenIs } from "./look-helpers.mjs";

const list = (page) => page.locator("#checklist");
const STEPS = ["Their move", "Attacked", "Checks", "Captures", "Threats", "Safe?"];
const QUESTIONS = [
  "What did the computer's last move do?",
  "Which of my pieces are attacked?",
  "Which moves give check?",
  "Which captures can I make, and is the piece defended?",
  "Which moves attack one of their pieces?",
  "Pick your move, then picture the board after it: can they check me? Can they take something for free? If both answers are no, play it.",
];

test("C4 checklist: six steps in the fixed order, the question before the facts, Show me on steps 1 to 5 only, and a clear end", async ({ page }) => {
  await openSavedGame(page, { moves: LONG_OPENING });
  await waitForPlayerTurn(page);
  await page.locator("#checklist-open").click();
  await screenIs(page, "checklist");
  await expect(page.locator("#checklist-steps li")).toHaveText(STEPS);
  await expect(page.locator("#tabs")).toBeHidden();
  for (let i = 0; i < 6; i++) {
    await expect(list(page)).toHaveAttribute("data-step", String(i + 1));
    await expect(page.locator("#head-note")).toHaveText(`Step ${i + 1} of 6`);
    await expect(page.locator("#checklist-question")).toHaveText(QUESTIONS[i]);
    await expect(page.locator("#checklist-steps li.current")).toHaveText(STEPS[i]);
    // the question first: no facts, nothing lit
    await expect(list(page)).toHaveAttribute("data-revealed", "false");
    await expect(page.locator("#checklist-facts p")).toHaveCount(0);
    await expect(list(page)).toHaveAttribute("data-lit", "");
    await expect(page.locator("#board .fc-lit, #board .fc-moved")).toHaveCount(0);
    if (i === 0) await expect(page.locator("#checklist-prev")).toBeDisabled();
    else await expect(page.locator("#checklist-prev")).toBeEnabled();
    if (i < 5) {
      await expect(page.locator("#checklist-show-me")).toBeVisible();
      await expect(page.locator("#checklist-next")).toHaveText(`Next: ${STEPS[i + 1]}`);
    } else {
      await expect(page.locator("#checklist-show-me")).toBeHidden();
      await expect(page.locator("#checklist-next")).toHaveText("Back to the game");
    }
    if (i < 5) await page.locator("#checklist-next").click();
  }
  // Previous goes back one step at a time
  await page.locator("#checklist-prev").click();
  await expect(list(page)).toHaveAttribute("data-step", "5");
  await page.locator("#checklist-next").click();
  await page.locator("#checklist-next").click(); // "Back to the game" closes it
  await screenIs(page, "game");
  // reading every question is not help
  expect((await saved(page)).coach.counts.checks ?? 0).toBe(0);
});

test("C4 checklist: Show me gives the facts and lights their squares, counts as help, and names no best move", async ({ page }) => {
  // the black knight on e7 is pinned; white's knight on d5 is attacked only by the pawn on c6
  await openSavedGame(page, { startFen: "4k3/4n3/2p5/3N4/8/8/8/4RK2 w - - 0 1" });
  await page.locator("#checklist-open").click();
  await page.locator("#checklist-show-me").click(); // step 1: no computer move yet
  await expect(page.locator("#checklist-facts p")).toHaveText(["The computer has not made a move yet."]);
  expect((await saved(page)).coach.counts.checks).toBe(1);
  await page.locator("#checklist-next").click();
  await page.locator("#checklist-show-me").click();
  await expect(page.locator("#checklist-facts p")).toHaveText(["Your knight on d5 is attacked by 1 piece and defended by no pieces."]);
  await expect(list(page)).toHaveAttribute("data-lit", "d5");
  await expect(page.locator("#board .fc-lit")).toHaveCount(1);
  await page.locator("#checklist-next").click();
  await page.locator("#checklist-show-me").click();
  await expect(page.locator("#checklist-facts p")).toHaveText([
    "Your rook from e1 to e7 gives check.", "Your knight from d5 to f6 gives check.", "Your knight from d5 to c7 gives check.",
  ]);
  await page.locator("#checklist-next").click();
  await page.locator("#checklist-show-me").click();
  await expect(page.locator("#checklist-facts p")).toHaveText([
    "Your rook on e1 can take the knight on e7. The knight is defended by no pieces.",
    "Your knight on d5 can take the knight on e7. The knight is defended by no pieces.",
  ]);
  await page.locator("#checklist-next").click();
  await page.locator("#checklist-show-me").click();
  await expect(page.locator("#checklist-facts p").first()).toHaveText("Moves where the piece you move attacks a piece it did not attack before:");
  await expect(list(page)).toHaveAttribute("data-count", "3");
  expect((await saved(page)).coach.counts.checks).toBe(5);
  // a step already shown stays shown when it comes round again, and is not counted again
  await page.locator("#checklist-prev").click();
  await expect(list(page)).toHaveAttribute("data-revealed", "true");
  expect((await saved(page)).coach.counts.checks).toBe(5);
  const text = (await page.locator("#checklist").innerText()).toLowerCase();
  for (const word of ["best", "better", "should", "mate", "safe move", "danger"]) expect(text).not.toContain(word);
  // the game is no longer on your own: resign and see
  await page.locator("#checklist-close").click();
  await page.locator("#more").click();
  await page.locator("#resign").click();
  await page.locator("#confirm-yes").click();
  await expect(page.locator("#game-info")).toHaveText("You played this game with help.");
  await expect(page.locator("#game-info")).toHaveAttribute("data-help", "help");
});

test("C4 checklist: opening and closing it leaves the game exactly as it was, and the game goes on", async ({ page }) => {
  await openSavedGame(page, { moves: LONG_OPENING, undoCount: 2 });
  await waitForPlayerTurn(page);
  const before = { fen: await fen(page), saved: await saved(page), last: await page.locator("#board").getAttribute("data-last-move") };
  await page.locator("#checklist-open").click();
  await page.locator("#checklist-next").click();
  await page.locator("#checklist-next").click();
  await page.locator("#checklist-close").click();
  await screenIs(page, "game");
  expect(await fen(page)).toBe(before.fen);
  expect(await saved(page)).toEqual(before.saved); // moves, undo count, coach data: nothing changed
  await expect(page.locator("#board")).toHaveAttribute("data-last-move", before.last);
  await expect(page.locator("#board .fc-last")).toHaveCount(2);
  await expect(page.locator("#undo-count")).toHaveText("2");
  await expect(page.locator("#computer-bar")).toBeVisible();
  await expect(page.locator("#game-buttons")).toBeVisible();
  // the board takes moves again
  await drag(page, "b1", "c3");
  await expect(page.locator("#board")).toHaveAttribute("data-fen", / b /);
});

test("C4 checklist: only on the player's turn; a game saved before Phase 2b (no coach data) offers the questions without Show me", async ({ page }) => {
  await openSavedGame(page, { moves: LONG_OPENING });
  await waitForPlayerTurn(page);
  await drag(page, "b1", "c3");
  await expect(page.locator("#checklist-open")).toBeDisabled(); // the computer's turn
  await openSavedGame(page, { moves: LONG_OPENING, version: 1 });
  await waitForPlayerTurn(page);
  await page.locator("#checklist-open").click();
  await expect(page.locator("#checklist-question")).toHaveText(QUESTIONS[0]);
  await expect(page.locator("#checklist-show-me")).toBeHidden();
});
