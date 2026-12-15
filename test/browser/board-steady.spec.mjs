// Phase 2g criteria 1, 2 and 3: the board keeps one size and place on every screen with a board,
// whatever happens around it, at 412x915, 412x811 (about a Pixel 7's Chrome tab), 390x844, 360x740,
// 360x640 and 1280x800. Its box (x, y, width, height) is recorded at every step and must be the same
// as at the first; nothing goes off the screen; every control stays at least 44 by 44 px. It changes
// only when the screen changes size (a phone turned, a window resized), and is then steady again.
// The coach's steps (warning, hint, nudge) are in z-coach-board-steady.spec.mjs.
// Saved games are written into the device storage before the game opens, as the earlier phases do.
import { test, expect } from "@playwright/test";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { addCard, cardFromMoment, emptyCards } from "../../public/js/practice.js";
import { uciOf } from "../../public/js/patterns.js";
import { drag } from "./helpers.mjs";
import { CARDS_KEY, openWith } from "./practice-helpers.mjs";
import { openSavedGame } from "./look-helpers.mjs";
import { TWO_MATES, openMoment } from "./mate-line-helpers.mjs";
import { MANY_TAKEN, STEADY_SIZES, boardBox, steady } from "./steady-helpers.mjs";

test.use({ timezoneId: "Europe/London" });

const IN_CHECK = ["e2e4", "e7e5", "f2f3", "d8h4"]; // the player (white) is in check
const QUEEN_LOST = ["e2e4", "e7e5", "d1g4", "d7d5", "a2a3"];
const LOST = "2r3k1/p1q2pp1/Q3p2p/b1Np4/2nP1P2/4P1P1/5K1P/2B1N3 b - - 3 33";
const cards = () => addCard(emptyCards(), cardFromMoment({
  type: "unprotected", ply: 64, moveNumber: 33, fenBefore: LOST, played: "c7b6", playedPiece: "q", better: "c7c6", betterPiece: "q",
  betterScore: 50, betterOutcome: 0, points: 3, lostSquare: "c8", lostPiece: "r", attacker: "q", attackerSquare: "a6", free: false, forPieces: ["p", "p"],
}, "2026-12-01"));

const status = (page) => page.locator("#status");
const review = (page) => page.locator("#review");

// A legal move in the position the screen shows that is none of the moves given (for a wrong try).
async function otherMove(page, avoid, from = "#board") {
  const fen = await page.locator(from).getAttribute("data-fen");
  const chess = new Chess(fen);
  return chess.moves({ verbose: true }).map(uciOf).find((u) => !avoid.includes(u) && u.length === 4);
}

for (const size of STEADY_SIZES) {
  test(`C1 steady board: the game screen at ${size.width}x${size.height}: captures by both sides, check, many taken pieces, a long opening name, More, a confirm, the checklist, a move and the computer's reply, undo`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize(size);
    const step = steady(page);
    await openSavedGame(page, { moves: MANY_TAKEN });
    await expect(page.locator("#opening")).toContainText("Morris Countergambit Accepted");
    await expect(page.locator("#capture-note")).toHaveAttribute("data-by", "computer");
    expect((await page.locator("#player-bar").getAttribute("data-taken")).split(",").length).toBe(13);
    expect((await page.locator("#computer-bar").getAttribute("data-taken")).split(",").length).toBe(9);
    // the taken pieces stay on one row inside a bar of fixed height
    for (const bar of ["#computer-bar", "#player-bar"]) {
      const tops = await page.locator(`${bar} .taken-piece`).evaluateAll((els) => [...new Set(els.map((e) => Math.round(e.getBoundingClientRect().top)))]);
      expect(tops.length).toBe(1);
    }
    await step("many pieces taken, the computer took last");
    await page.locator("#more").click();
    await step("More open");
    await page.locator("#resign").click();
    await expect(page.locator("#confirm-text")).toBeVisible();
    await step("resign confirm");
    await page.locator("#confirm-no").click();
    await step("confirm answered");
    await page.locator("#more").click();
    await page.locator("#more-close").click();
    await step("More closed");
    await page.locator("#checklist-open").click();
    await step("checklist open");
    for (let i = 0; i < 5; i++) {
      await page.locator("#checklist-show-me").click();
      await step(`checklist step ${i + 1} shown`);
      await page.locator("#checklist-next").click();
    }
    await step("checklist last step");
    await page.locator("#checklist-close").click();
    await step("checklist closed");
    // in check
    await openSavedGame(page, { moves: IN_CHECK });
    await expect(page.locator("#board")).toHaveAttribute("data-in-check", "e1");
    await step("in check");
    // the player takes, then the computer replies
    await openSavedGame(page, { moves: ["e2e4", "d7d5"] });
    await drag(page, "e4", "d5");
    await expect(page.locator("#capture-note")).toHaveAttribute("data-by", "player");
    await step("the player took");
    await expect(status(page)).toHaveText(/^Your move/, { timeout: 10_000 });
    await step("the computer replied");
    await page.locator("#undo").click();
    await expect(status(page)).toHaveText(/^Your move/);
    await step("undo");
  });

  test(`C1 steady board: the lesson at ${size.width}x${size.height}: the finished game, every step, tries, Show me, the mate's second half and Show the checkmate`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize(size);
    const step = steady(page);
    await openSavedGame(page, { moves: ["e2e4", "e7e5"] });
    await step("a game in progress (the reference)");
    await openSavedGame(page, { moves: QUEEN_LOST, resigned: true });
    await expect(review(page)).toHaveAttribute("data-review", "ready", { timeout: 30_000 });
    await step("the finished game");
    await page.locator("#see-lesson").click();
    await step("the lesson's first step");
    await page.locator("#lesson-next").click();
    await expect(review(page)).toHaveAttribute("data-step", "moment");
    await step("a moment");
    // the played move is always refused, so Show me comes (after the fresh review: no guessing here)
    const played = await review(page).getAttribute("data-played");
    await drag(page, played.slice(0, 2), played.slice(2, 4));
    await expect(review(page)).toHaveAttribute("data-last-try", played);
    await step("a wrong try");
    await page.locator("#lesson-show-me").click({ timeout: 15_000 });
    await expect(review(page)).toHaveAttribute("data-revealed", "true");
    await step("after Show me");
    for (let i = 0; i < 4; i++) {
      if (!(await page.locator("#lesson-next").isEnabled())) break;
      await page.locator("#lesson-next").click();
      await step(`the next step ${i + 1}`);
    }
    // the mate in two's second half and Show the checkmate
    await openMoment(page, TWO_MATES);
    await step("a mate moment");
    const wrong = await otherMove(page, [TWO_MATES.better, TWO_MATES.played, "c3h8", "c3c8"], "#review");
    await drag(page, wrong.slice(0, 2), wrong.slice(2, 4));
    await expect(page.locator("#try-feedback")).toHaveText("Not quite. Have one more go.");
    await step("a wrong first try");
    await drag(page, "a8", "c8");
    await expect(review(page)).toHaveAttribute("data-mate-state", "waiting", { timeout: 15_000 });
    await step("the second half asks for the checkmate");
    await drag(page, "c3", "d4"); // not checkmate
    await expect(page.locator("#try-feedback")).toHaveText("That is not checkmate. Have one more go."); // ready for the next try
    await step("a wrong checkmate try");
    await drag(page, "c8", "h8");
    await expect(review(page)).toHaveAttribute("data-mate-state", "right");
    await step("the checkmate found");
    await expect(page.locator("#show-line")).toBeVisible();
    for (let i = 0; i < 4; i++) {
      await page.locator("#show-line").click();
      await expect(review(page)).toHaveAttribute("data-line-step", String((i % 3) + 1));
      await step(`Show the checkmate, step ${(i % 3) + 1}`);
    }
  });

  test(`C1 steady board: a practice card, a puzzle and checkmate practice at ${size.width}x${size.height}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize(size);
    const step = steady(page);
    await openSavedGame(page, { moves: ["e2e4", "e7e5"] });
    await step("a game in progress (the reference)");
    await openWith(page, { [CARDS_KEY]: cards() });
    await page.locator("#practice-start").click();
    await expect(page.locator("#practice")).toHaveAttribute("data-try", "waiting");
    await step("a practice card");
    await drag(page, "c7", "b6");
    await step("a wrong try");
    await page.locator("#practice-show-me").click();
    await expect(page.locator("#practice")).toHaveAttribute("data-revealed", "true");
    await step("the answer");
    await page.locator("#practice-back").click();
    await page.locator("#open-puzzles").click();
    await expect(page.locator("#puzzles")).toHaveAttribute("data-input", "on");
    await step("a puzzle");
    const wrong = await otherMove(page, [], "#puzzles");
    await drag(page, wrong.slice(0, 2), wrong.slice(2, 4));
    await step("a puzzle try");
    if (await page.locator("#puzzles-show-me").isVisible()) {
      await page.locator("#puzzles-show-me").click();
      await step("the puzzle's answer");
    }
    await page.locator("#puzzles-back").click();
    await page.locator("#open-mates").click();
    await page.locator("#mates-choices button[data-drill=kr]").click();
    await expect(page.locator("#mates")).toHaveAttribute("data-input", "on");
    await step("checkmate practice");
    await page.locator("#mates-how").click();
    await step("the method");
    const move = await otherMove(page, [], "#mates");
    await drag(page, move.slice(0, 2), move.slice(2, 4));
    await expect(page.locator("#mates")).toHaveAttribute("data-input", "on", { timeout: 15_000 });
    await step("after a move and the king's reply");
  });
}

test("C2 steady board: the box changes when the phone turns or the window is resized, and is then steady again", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 412, height: 915 });
  await openSavedGame(page, { moves: MANY_TAKEN });
  const upright = await boardBox(page);
  const shapes = [{ width: 915, height: 412 }, { width: 412, height: 915 }, { width: 1280, height: 800 }, { width: 1000, height: 700 }];
  const boxes = [upright];
  for (const shape of shapes) {
    await page.setViewportSize(shape);
    await expect.poll(() => boardBox(page)).not.toBe(boxes.at(-1));
    // the resize has finished: the box reads the same twice, 200 ms apart
    await expect.poll(async () => {
      const a = await boardBox(page);
      await page.waitForTimeout(200);
      return a === (await boardBox(page));
    }).toBe(true);
    const step = steady(page);
    await step(`${shape.width}x${shape.height}`);
    await page.locator("#more").click();
    await step("More open");
    await page.locator("#more-close").click();
    await page.locator("#checklist-open").click();
    await page.locator("#checklist-show-me").click();
    await step("checklist");
    await page.locator("#checklist-close").click();
    await step("back");
    boxes.push(await boardBox(page));
  }
  expect(boxes[2]).toBe(upright); // turned back: the same box as before
});

test("C3 steady board: what a dynamic viewport height (Chrome's address bar) would change does not move the board", async ({ page }) => {
  // Headless Chromium cannot slide an address bar (100svh, 100dvh and 100lvh are always equal there),
  // so the boxes that would follow it are changed instead: the page's own height and the panel's.
  await page.setViewportSize({ width: 412, height: 915 });
  await openSavedGame(page, { moves: MANY_TAKEN });
  const before = await boardBox(page);
  for (const css of ["html, body { height: 60% !important; }", "html, body { height: 140% !important; }", ".main-panel { min-height: 600px !important; }"]) {
    const tag = await page.addStyleTag({ content: css });
    expect(await boardBox(page), css).toBe(before);
    await tag.evaluate((t) => t.remove());
  }
});
