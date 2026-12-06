// Phase 2b criteria 2 (hints in three steps, the pause, the budget, nothing found) and 7 (the
// nudge). Positions from test/fixtures/patterns.json and test/fixtures/coach.json.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { START_FEN, waitForPlayerTurn } from "./helpers.mjs";
import { coachBox, openCoached, savedGame, turnCheckDone } from "./coach-helpers.mjs";

const coach = JSON.parse(readFileSync(new URL("../fixtures/coach.json", import.meta.url), "utf8"));
const patterns = JSON.parse(readFileSync(new URL("../fixtures/patterns.json", import.meta.url), "utf8"));
const byId = (id) => patterns.positives.find((p) => p.id === id);

const KINDS = [
  { label: "mate", startFen: byId("0000H").fen, idea: "You can give checkmate.", piece: "Look at your queen on d5.", focus: "d5", move: "d5g2", last: "Try your queen from d5 to g2." },
  { label: "free capture", startFen: byId("00008").fen, idea: "There is a free piece you can take.", piece: "Look at your rook on e6.", focus: "e6", move: "e6e7", last: "Try your rook from e6 to e7." },
  { label: "danger", startFen: coach.danger[0].fen, idea: "One of your pieces is in danger.", piece: "Look at your rook on c8.", focus: "c8", move: coach.danger[0].move, last: "Try your knight from c4 to d6." },
  { label: "opening reminder", startFen: START_FEN, idea: "Remember: push a centre pawn.", piece: "Look at your pawn on e2.", focus: "e2", move: "e2e4", last: "Try your pawn from e2 to e4." },
];

for (const k of KINDS) {
  test(`C2 coach hint (${k.label}): the idea, then the piece, then after the pause the move`, async ({ page }) => {
    test.setTimeout(60_000);
    await openCoached(page, { startFen: k.startFen });
    await waitForPlayerTurn(page);
    await turnCheckDone(page);
    const hint = page.locator("#hint");
    await expect(hint).toHaveText("Hint (5 left)");
    // step 1: the idea only, nothing on the board
    await hint.click();
    await expect(coachBox(page)).toHaveText(k.idea);
    await expect(coachBox(page)).toHaveAttribute("data-hint-step", "1");
    await expect(page.locator("#board .marker-circle-primary")).toHaveCount(0);
    await expect(page.locator("#board .arrow-info")).toHaveCount(0);
    await expect(coachBox(page)).toHaveAttribute("data-hints-left", "4");
    // step 2: the piece is marked
    await expect(hint).toHaveText("Show the piece");
    await hint.click();
    const shown = Date.now();
    await expect(coachBox(page)).toHaveText(k.piece);
    await expect(page.locator(`#board g[data-square=${k.focus}] .marker-circle-primary`)).toHaveCount(1);
    await expect(page.locator("#board .arrow-info")).toHaveCount(0);
    // step 3 waits the 3 second pause
    await expect(hint).toHaveText("Show the move");
    await expect(hint).toBeDisabled();
    await page.waitForTimeout(2000);
    await expect(hint).toBeDisabled();
    await expect(hint).toBeEnabled({ timeout: 3000 });
    expect(Date.now() - shown).toBeGreaterThanOrEqual(2900);
    await hint.click();
    await expect(coachBox(page)).toHaveText(k.last);
    await expect(page.locator(`#board .arrow-info[data-arrow=${k.move.slice(0, 4)}]`)).toHaveCount(1);
    await expect(hint).toBeDisabled();
    // the hint moved nothing
    await expect(page.locator("#board")).toHaveAttribute("data-fen", k.startFen);
    expect((await savedGame(page)).coach.counts.hints).toBe(1);
  });
}

test("C2 coach hint: with nothing confirmed, the hint says so plainly, shows nothing more and uses no budget", async ({ page }) => {
  test.setTimeout(60_000);
  await openCoached(page, { startFen: coach.nothing[0].fen });
  await waitForPlayerTurn(page);
  await turnCheckDone(page);
  await page.locator("#hint").click();
  await expect(coachBox(page)).toHaveText("The coach has nothing to point out here. Look for checks, captures and threats yourself.");
  await expect(coachBox(page)).toHaveAttribute("data-coach", "nothing");
  await expect(page.locator("#hint")).toBeDisabled();
  await expect(page.locator("#board .marker-circle-primary, #board .arrow-info")).toHaveCount(0);
  await expect(coachBox(page)).toHaveAttribute("data-hints-left", "5");
  const saved = await savedGame(page);
  expect(saved.coach.counts).toMatchObject({ hints: 0, nothingFound: 1 });
});

test("C2 coach hint: the per-game budget is enforced, and a hint already paid for on this turn is not charged again", async ({ page }) => {
  test.setTimeout(60_000);
  await openCoached(page, { coach: { counts: { hints: 5 } } });
  await waitForPlayerTurn(page);
  await expect(page.locator("#hint")).toHaveText("No hints left");
  await expect(page.locator("#hint")).toBeDisabled();
  // one hint left: using it leaves none, and after a reload the same turn's hint is free
  await openCoached(page, { coach: { counts: { hints: 4 } } });
  await waitForPlayerTurn(page);
  await turnCheckDone(page);
  await page.locator("#hint").click();
  await expect(coachBox(page)).toHaveAttribute("data-hints-left", "0");
  await page.reload();
  await waitForPlayerTurn(page);
  await expect(page.locator("#hint")).toHaveText("Hint (0 left)");
  await turnCheckDone(page);
  await page.locator("#hint").click();
  await expect(coachBox(page)).toHaveText("Remember: push a centre pawn.");
  expect((await savedGame(page)).coach.counts.hints).toBe(5);
});

test("C8 coach hint: after a hint, an Undo and a reload the game is kept (the hint's turn is forgotten)", async ({ page }) => {
  test.setTimeout(60_000);
  await openCoached(page, { moves: ["e2e4", "e7e5", "g1f3", "b8c6"], colour: "white", coach: { moveTimes: [5000, null, 5000, null] } });
  await waitForPlayerTurn(page);
  await turnCheckDone(page);
  await page.locator("#hint").click();
  await expect(coachBox(page)).toHaveAttribute("data-hint-step", "1");
  expect((await savedGame(page)).coach.hintPly).toBe(4);
  await page.locator("#undo").click();
  await expect(page.locator("#board")).toHaveAttribute("data-fen", /^r1bqkbnr\/pppp1ppp\/2n5|^rnbqkbnr\/pppp1ppp\/8\/4p3\/4P3\/8/);
  const afterUndo = await savedGame(page);
  expect(afterUndo.moves).toHaveLength(2);
  expect(afterUndo.coach.hintPly).toBe(-1);
  await page.reload();
  await expect(page.locator("body")).toHaveAttribute("data-engine", "ready", { timeout: 20_000 });
  await expect(page.locator("#controls")).toBeVisible();
  await expect(page.locator("#setup")).toBeHidden();
  expect((await savedGame(page)).moves).toEqual(["e2e4", "e7e5"]);
});

const NUDGE = "The computer just left something unprotected. Can you find it?";

test("C7 coach nudge: shown when the computer's move left a confirmed free piece, without naming the square", async ({ page }) => {
  test.setTimeout(60_000);
  // the computer's queen has just gone to g5, where the knight on f3 takes it for free
  await openCoached(page, { moves: ["e2e4", "e7e5", "g1f3", "d8g5"], colour: "white" });
  await expect(coachBox(page)).toHaveAttribute("data-coach", "nudge", { timeout: 20_000 });
  await expect(coachBox(page)).toHaveText(NUDGE);
  await expect(page.locator("#board .marker-circle-primary, #board .arrow-info")).toHaveCount(0);
  expect((await savedGame(page)).coach.counts.nudges).toBe(1);
  // only a hint shows where
  await page.locator("#hint").click();
  await expect(coachBox(page)).toHaveText("There is a free piece you can take.");
  await page.locator("#hint").click();
  await expect(coachBox(page)).toHaveText("Look at your knight on f3.");
});

test("C7 coach nudge: a reload on the same turn does not spend a second nudge", async ({ page }) => {
  test.setTimeout(60_000);
  await openCoached(page, { moves: ["e2e4", "e7e5", "g1f3", "d8g5"], colour: "white" });
  await expect(coachBox(page)).toHaveAttribute("data-coach", "nudge", { timeout: 20_000 });
  expect((await savedGame(page)).coach.nudgedPly).toBe(4);
  await page.reload();
  await expect(page.locator("body")).toHaveAttribute("data-engine", "ready", { timeout: 20_000 });
  await turnCheckDone(page);
  await page.waitForTimeout(300);
  await expect(coachBox(page)).not.toHaveAttribute("data-coach", "nudge");
  expect((await savedGame(page)).coach.counts.nudges).toBe(1);
});

test("C7 coach nudge: not when its budget is used, not when a mate is there, not for a piece that was already free", async ({ page }) => {
  test.setTimeout(60_000);
  for (const [moves, coachOver] of [
    [["e2e4", "e7e5", "g1f3", "d8g5"], { counts: { nudges: 2 } }],
    [["e2e4", "e7e5", "d1h5", "b8c6", "f1c4", "g8f6"], {}],
    [["e2e4", "g8f6", "b1c3", "f6g4", "a2a3", "a7a6"], {}],
  ]) {
    await openCoached(page, { moves, colour: "white", coach: coachOver });
    await turnCheckDone(page);
    await page.waitForTimeout(300);
    await expect(coachBox(page)).not.toHaveAttribute("data-coach", "nudge");
  }
});
