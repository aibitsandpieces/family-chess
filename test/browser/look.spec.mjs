// Phase 2d criteria 1 and 8: every screen has the design's parts (name bars, captured pieces, the one
// card, the button row, the tab bar where it belongs) and fits without scrolling or overlap at
// 320x568, 360x640, 390x844, 412x915 and 1280x800 with a wide font; every icon-only button is labelled.
import { test, expect } from "@playwright/test";
import { addCard, cardFromMoment, emptyCards } from "../../public/js/practice.js";
import { drag } from "./helpers.mjs";
import { CARDS_KEY, HISTORY_KEY, openWith, setDate } from "./practice-helpers.mjs";
import { LONG_OPENING, SIZES, WIDE_FONT, fitsWithoutOverlap, hitAreasAtLeast44, iconButtonsLabelled, openSavedGame, screenIs } from "./look-helpers.mjs";

test.use({ timezoneId: "Europe/London" });

const QUEEN_LOST = ["e2e4", "e7e5", "d1g4", "d7d5", "a2a3"];
const LOST = "2r3k1/p1q2pp1/Q3p2p/b1Np4/2nP1P2/4P1P1/5K1P/2B1N3 b - - 3 33";
function cards() {
  return addCard(emptyCards(), cardFromMoment({
    type: "unprotected", ply: 64, moveNumber: 33, fenBefore: LOST, played: "c7b6", playedPiece: "q", better: "c7c6", betterPiece: "q",
    betterScore: 50, betterOutcome: 0, points: 3, lostSquare: "c8", lostPiece: "r", attacker: "q", attackerSquare: "a6", free: false, forPieces: ["p", "p"],
  }, "2026-12-01"));
}
let n = 0;
const g = (over) => ({ id: (0x3000 + n++).toString(16), date: "2026-12-01", level: "beginner", result: "win", onYourOwn: true, coach: true, playerMoves: 25, counts: { unprotected: 1, capture: 2, mate: 0 }, ...over });
const upHistory = () => ({ version: 1, games: Array.from({ length: 10 }, () => g({})) });
const twentyGames = () => ({ version: 1, games: [...Array.from({ length: 10 }, (_, i) => g({ level: ["beginner", "learner", "improver", "club"][i % 4], result: "loss" })), ...Array.from({ length: 10 }, (_, i) => g({ level: ["beginner", "learner", "improver", "club"][i % 4] }))] });

// Saving fails on the game page only, so the storage note shows while the data written first stays.
function blockSavingOnGamePage(page) {
  return page.addInitScript(() => {
    if (location.pathname.endsWith("licences.html")) return;
    Storage.prototype.setItem = () => {
      throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
    };
  });
}

const visible = (page, ids) => Promise.all(ids.map((id) => expect(page.locator(id)).toBeVisible()));
const hidden = (page, ids) => Promise.all(ids.map((id) => expect(page.locator(id)).toBeHidden()));

const SCREENS = {
  // the start screen with everything it can show: the practice offer, the level suggestion, the
  // "last game" row and the storage note
  "the start screen": async (page) => {
    await blockSavingOnGamePage(page);
    await setDate(page);
    await openSavedGame(page, { moves: QUEEN_LOST, resigned: true, extra: { [CARDS_KEY]: cards(), [HISTORY_KEY]: upHistory(), "family-chess:prefs": { colour: "white", level: "beginner" } } });
    await page.locator("#game-back").click();
    await screenIs(page, "setup");
    await visible(page, ["#setup", "#practice-offer", "#level-hint", "#last-game", "#storage-note", "#tabs", "#home-greeting"]);
    await hidden(page, ["#board", "#computer-bar", "#controls"]);
  },
  "the game screen": async (page) => {
    await blockSavingOnGamePage(page);
    await openSavedGame(page, { moves: LONG_OPENING });
    await screenIs(page, "game");
    await expect(page.locator("#opening")).toContainText("Morris Countergambit Accepted");
    await visible(page, ["#game-back", "#computer-bar", "#board", "#player-bar", "#game-card", "#game-buttons", "#undo", "#checklist-open", "#hint", "#more"]);
    await expect(page.locator("#player-bar")).toHaveAttribute("data-ahead", "1");
    await expect(page.locator("#player-taken .taken-piece")).toHaveCount(2);
    await expect(page.locator("#computer-taken .taken-piece")).toHaveCount(1);
    await hidden(page, ["#tabs", "#setup"]);
  },
  "the game screen with the More row": async (page) => {
    await openSavedGame(page, { moves: LONG_OPENING });
    await page.locator("#more").click();
    await visible(page, ["#more-buttons", "#resign", "#new-game", "#more-close"]);
    await hidden(page, ["#game-buttons", "#tabs"]);
  },
  "a finished game": async (page) => {
    await openSavedGame(page, { moves: QUEEN_LOST, resigned: true });
    await expect(page.locator("#review")).toHaveAttribute("data-review", "ready", { timeout: 30_000 });
    await visible(page, ["#status", "#see-lesson", "#new-game", "#game-info", "#computer-bar", "#player-bar"]);
    await hidden(page, ["#game-buttons", "#resign", "#tabs"]);
  },
  "the checklist with the most facts": async (page) => {
    await openSavedGame(page, { moves: LONG_OPENING });
    await page.locator("#checklist-open").click();
    for (let i = 0; i < 4; i++) await page.locator("#checklist-next").click();
    await page.locator("#checklist-show-me").click();
    await expect(page.locator("#checklist")).toHaveAttribute("data-step", "5");
    expect(Number(await page.locator("#checklist").getAttribute("data-count"))).toBeGreaterThan(5);
    await visible(page, ["#checklist-close", "#checklist-steps", "#checklist-facts", "#checklist-prev", "#checklist-next", "#board"]);
    await hidden(page, ["#tabs", "#computer-bar", "#player-bar", "#controls"]);
  },
  "a lesson moment": async (page) => {
    await openSavedGame(page, { moves: QUEEN_LOST, resigned: true });
    await expect(page.locator("#review")).toHaveAttribute("data-review", "ready", { timeout: 30_000 });
    await page.locator("#see-lesson").click();
    await page.locator("#lesson-next").click();
    await expect(page.locator("#review")).toHaveAttribute("data-step", "moment");
    await visible(page, ["#lesson-exit", "#lesson-heading", "#lesson-text", "#board"]);
    await hidden(page, ["#tabs", "#computer-bar"]);
  },
  "a practice card with its explanation": async (page) => {
    await openWith(page, { [CARDS_KEY]: cards() });
    await page.locator("#practice-start").click();
    await expect(page.locator("#practice")).toHaveAttribute("data-try", "waiting");
    await drag(page, "c7", "b6");
    await page.locator("#practice-show-me").click();
    await expect(page.locator("#practice")).toHaveAttribute("data-revealed", "true");
    await visible(page, ["#practice-back", "#practice-heading", "#board", "#practice-text"]);
    await hidden(page, ["#tabs"]);
  },
  "a puzzle": async (page) => {
    await openWith(page);
    await page.locator("#open-puzzles").click();
    await expect(page.locator("#puzzles")).toHaveAttribute("data-input", "on");
    await visible(page, ["#puzzles-back", "#puzzles-heading", "#puzzle-dots", "#board", "#tabs"]);
    await expect(page.locator("#open-puzzles")).toHaveAttribute("aria-current", "page");
  },
  "the Practise screen": async (page) => {
    await openWith(page, { [CARDS_KEY]: cards() });
    await page.locator("#open-mates").click();
    await expect(page.locator("#mates")).toHaveAttribute("data-state", "choose");
    await visible(page, ["#mates-back", "#hub-mistakes", "#hub-practise", "#mates-heading", "#mates-choices", "#tabs"]);
    await hidden(page, ["#board"]);
    await expect(page.locator("#open-mates")).toHaveAttribute("aria-current", "page");
  },
  "checkmate practice": async (page) => {
    await openWith(page);
    await page.locator("#open-mates").click();
    await page.locator("#mates-choices button[data-drill=kr]").click();
    await expect(page.locator("#mates")).toHaveAttribute("data-state", "playing");
    await visible(page, ["#mates-back", "#mates-title", "#board", "#mates-text", "#mates-take-back"]);
    await hidden(page, ["#tabs", "#hub-mistakes"]);
  },
  "the progress view": async (page) => {
    await openWith(page, { [HISTORY_KEY]: twentyGames() });
    await page.locator("#open-progress").click();
    await expect(page.locator("#progress")).toHaveAttribute("data-enough", "true");
    await visible(page, ["#progress-back", "#progress-heading", "#progress-body", "#licences-link", "#tabs"]);
    await expect(page.locator("#open-progress")).toHaveAttribute("aria-current", "page");
  },
};

for (const size of SIZES) {
  for (const [name, reach] of Object.entries(SCREENS)) {
    test(`C1 C8 look: ${name} has its parts, fits without scrolling or overlap with a wide font, and labels its icon buttons, with 44 px controls, at ${size.width}x${size.height}`, async ({ page }) => {
      test.setTimeout(60_000);
      await page.setViewportSize(size);
      await reach(page);
      await iconButtonsLabelled(page);
      await page.addStyleTag({ content: WIDE_FONT });
      await page.waitForTimeout(100);
      await fitsWithoutOverlap(page);
      await hitAreasAtLeast44(page); // after the Phase 2d fresh review (S4)
    });
  }
}
