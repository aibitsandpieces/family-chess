// Phase 2d criterion 5: the tab bar shows only where it belongs (the start screen, Practise, Puzzles,
// Progress), never during a game, the lesson, the checklist, a practice card or checkmate practice,
// and never lets a practice screen open over an unfinished game. Also the game's back arrow and the
// start screen's "last game" row (agreed at the clarify gate, items 7 and 8).
import { test, expect } from "@playwright/test";
import { addCard, cardFromMoment, emptyCards } from "../../public/js/practice.js";
import { GAME_KEY, drag, openGame, waitForPlayerTurn } from "./helpers.mjs";
import { CARDS_KEY, openWith } from "./practice-helpers.mjs";
import { LONG_OPENING, openSavedGame, screenIs } from "./look-helpers.mjs";

test.use({ timezoneId: "Europe/London" });

const tabs = (page) => page.locator("#tabs");
const QUEEN_LOST = ["e2e4", "e7e5", "d1g4", "d7d5", "a2a3"];
const LOST = "2r3k1/p1q2pp1/Q3p2p/b1Np4/2nP1P2/4P1P1/5K1P/2B1N3 b - - 3 33";
const cards = () => addCard(emptyCards(), cardFromMoment({
  type: "unprotected", ply: 64, moveNumber: 33, fenBefore: LOST, played: "c7b6", playedPiece: "q", better: "c7c6", betterPiece: "q",
  betterScore: 50, betterOutcome: 0, points: 3, lostSquare: "c8", lostPiece: "r", attacker: "q", attackerSquare: "a6", free: false, forPieces: ["p", "p"],
}, "2026-12-01"));

test("C5 tabs: on the start screen, Practise, Puzzles and Progress, each marked when chosen; not on a practice card or checkmate practice", async ({ page }) => {
  await openWith(page, { [CARDS_KEY]: cards() });
  await expect(tabs(page)).toBeVisible();
  await expect(page.locator("#tabs .tab")).toHaveText(["Play", "Practise", "Puzzles", "Progress"]);
  await expect(page.locator("#tab-play")).toHaveAttribute("aria-current", "page");
  for (const [id, screen] of [["#open-puzzles", "puzzles"], ["#open-progress", "progress"], ["#open-mates", "mates"]]) {
    await page.locator(id).click(); // straight from one tab to the next
    await screenIs(page, screen);
    await expect(tabs(page)).toBeVisible();
    await expect(page.locator(id)).toHaveAttribute("aria-current", "page");
    await expect(page.locator("#tabs [aria-current=page]")).toHaveCount(1);
  }
  // checkmate practice while playing: no tabs; back goes to the Practise screen
  await page.locator("#mates-choices button[data-drill=kq]").click();
  await expect(tabs(page)).toBeHidden();
  await expect(page.locator("#mates-back")).toHaveAttribute("aria-label", "Back to Practise");
  await page.locator("#mates-back").click();
  await expect(page.locator("#mates")).toHaveAttribute("data-state", "choose");
  await expect(tabs(page)).toBeVisible();
  // a practice card from the Practise screen: no tabs; back returns to the Practise screen
  await page.locator("#hub-practise").click();
  await screenIs(page, "practice");
  await expect(tabs(page)).toBeHidden();
  await expect(page.locator("#practice-back")).toHaveAttribute("aria-label", "Back to Practise");
  await page.locator("#practice-back").click();
  await screenIs(page, "mates");
  await page.locator("#tab-play").click();
  await screenIs(page, "setup");
  await expect(page.locator("#setup")).toBeVisible();
});

test("C5 tabs: never on an unfinished game's screen; its back arrow keeps the game (Version 11) and the tabs show on the start screen; only a confirmed New game abandons it", async ({ page }) => {
  await openSavedGame(page, { moves: LONG_OPENING, extra: { [CARDS_KEY]: cards() } });
  await waitForPlayerTurn(page);
  await screenIs(page, "game");
  await expect(tabs(page)).toBeHidden();
  await expect(page.locator("#setup")).toBeHidden();
  await expect(page.locator("#practice-start")).toBeHidden();
  // the checklist: no tabs either
  await page.locator("#checklist-open").click();
  await expect(tabs(page)).toBeHidden();
  await page.locator("#checklist-close").click();
  // Version 11 (agreed test edit, Phase 2j Q15): the back arrow keeps the game, with no question; the
  // tabs show on the start screen with the game kept, and only the start screen's confirmed New game
  // abandons it (it used to ask "Go back to the start screen? This game will be lost.")
  await expect(page.locator("#game-back")).toHaveAttribute("aria-label", "Back to the start screen");
  const before = await page.evaluate((k) => localStorage.getItem(k), GAME_KEY);
  await page.locator("#game-back").click();
  await expect(page.locator("#confirm-text")).toBeHidden();
  await screenIs(page, "setup");
  await expect(tabs(page)).toBeVisible();
  await expect(page.locator("#kept-game")).toBeVisible();
  expect(await page.evaluate((k) => localStorage.getItem(k), GAME_KEY)).toBe(before);
  // a reload still opens the game, never the start screen
  await page.reload();
  await expect(page.locator("body")).toHaveAttribute("data-engine", "ready", { timeout: 20_000 });
  await screenIs(page, "game");
  await expect(tabs(page)).toBeHidden();
  await page.locator("#game-back").click();
  await page.locator("#start").click();
  await expect(page.locator("#kept-confirm-text")).toHaveText("Start a new game? The game you left will be lost.");
  // "Yes, new game" ignores presses for 400 ms after the question appears (agreed edit after the
  // Phase 2j re-check)
  await page.waitForTimeout(500);
  await page.locator("#kept-yes").click();
  await screenIs(page, "game");
  await expect(tabs(page)).toBeHidden();
  expect(JSON.parse(await page.evaluate((k) => localStorage.getItem(k), GAME_KEY)).moves).not.toEqual(JSON.parse(before).moves);
  await expect(page.locator("#last-game")).toBeHidden(); // an abandoned game is not a "last game"
});

test("C5 tabs: after a game ends, the start screen keeps it for the \"last game\" row, practice can open, and Start deletes it", async ({ page }) => {
  await openSavedGame(page, { moves: QUEEN_LOST, resigned: true });
  await expect(page.locator("#review")).toHaveAttribute("data-review", "ready", { timeout: 30_000 });
  await expect(tabs(page)).toBeHidden(); // the finished game's screen is not a tab screen
  await page.locator("#game-back").click(); // after the end, no question
  await screenIs(page, "setup");
  await expect(tabs(page)).toBeVisible();
  await expect(page.locator("#last-game")).toBeVisible();
  await expect(page.locator("#last-game-result")).toHaveText("Last game: you lost.");
  await expect(page.locator("#last-game-see")).toHaveText("See your lesson");
  await expect(page.locator("#status")).toHaveText("Choose your colour and level, then press Start.");
  // a practice screen opens while the finished game is kept, and back
  await page.locator("#open-puzzles").click();
  await screenIs(page, "puzzles");
  await page.locator("#tab-play").click();
  await expect(page.locator("#last-game")).toBeVisible();
  // the row opens the finished game's screen with its lesson
  await page.locator("#last-game").click();
  await screenIs(page, "game");
  await expect(page.locator("#see-lesson")).toBeVisible({ timeout: 30_000 });
  await page.locator("#see-lesson").click();
  await screenIs(page, "lesson");
  await expect(tabs(page)).toBeHidden();
  await page.locator("#lesson-exit").click();
  await page.locator("#new-game").click();
  await screenIs(page, "setup");
  expect(await page.evaluate((k) => localStorage.getItem(k), GAME_KEY)).not.toBeNull();
  await page.locator("#start").click();
  await expect(page.locator("#last-game")).toBeHidden();
  const saved = JSON.parse(await page.evaluate((k) => localStorage.getItem(k), GAME_KEY));
  expect(saved.moves.length).toBeLessThan(2);
  expect(await page.evaluate(() => localStorage.getItem("family-chess:review"))).toBeNull();
});

test("C5 tabs: during a game started from the start screen there are none, and a played move keeps them away", async ({ page }) => {
  await openGame(page);
  await expect(tabs(page)).toBeVisible();
  await page.locator("#start").click();
  await expect(tabs(page)).toBeHidden();
  await drag(page, "e2", "e4");
  await waitForPlayerTurn(page);
  await expect(tabs(page)).toBeHidden();
  await expect(page.locator("#open-puzzles")).toBeHidden();
});
