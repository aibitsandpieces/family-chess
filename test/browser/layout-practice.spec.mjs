// Phase 2c criterion 10: every new screen fits without scrolling at the Phase 1 sizes and 320x568,
// with a wide font (the same test-only stylesheet as the earlier layout tests).
import { test, expect } from "@playwright/test";
import { addCard, cardFromMoment, emptyCards } from "../../public/js/practice.js";
import { drag } from "./helpers.mjs";
import { CARDS_KEY, HISTORY_KEY, fitsScreen, openWith } from "./practice-helpers.mjs";

test.use({ timezoneId: "Europe/London" });

const WIDE_FONT = '* { font-family: "DejaVu Sans", Verdana, sans-serif !important; letter-spacing: 0.03em !important; }';
const SIZES = [
  { width: 320, height: 568 },
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
  { width: 1280, height: 800 },
];

// A lesson card with the longest explanation (a piece lost for two pieces back).
const LOST = "2r3k1/p1q2pp1/Q3p2p/b1Np4/2nP1P2/4P1P1/5K1P/2B1N3 b - - 3 33";
function cards() {
  let s = emptyCards();
  s = addCard(s, cardFromMoment({
    type: "unprotected", ply: 64, moveNumber: 33, fenBefore: LOST, played: "c7b6", playedPiece: "q", better: "c7c6", betterPiece: "q",
    betterScore: 50, betterOutcome: 0, points: 3, lostSquare: "c8", lostPiece: "r", attacker: "q", attackerSquare: "a6", free: false, forPieces: ["p", "p"],
  }, "2026-12-01"));
  return s;
}
let n = 0;
const g = (over) => ({ id: (0x2000 + n++).toString(16), date: "2026-12-01", level: "beginner", result: "win", onYourOwn: true, coach: true, playerMoves: 25, counts: { unprotected: 1, capture: 2, mate: 0 }, ...over });
function twentyGames() {
  return { version: 1, games: [...Array.from({ length: 10 }, (_, i) => g({ level: ["beginner", "learner", "improver", "club"][i % 4], result: "loss" })), ...Array.from({ length: 10 }, (_, i) => g({ level: ["beginner", "learner", "improver", "club"][i % 4] }))] };
}
// Ten unaided wins at Beginner, so the move-up suggestion shows on the start screen.
const upHistory = () => ({ version: 1, games: Array.from({ length: 10 }, () => g({})) });

// Blocks saving only on the game page, so the storage note shows while the data written first stays.
function blockSavingOnGamePage(page) {
  return page.addInitScript(() => {
    if (location.pathname.endsWith("licences.html")) return;
    Storage.prototype.setItem = () => {
      throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
    };
  });
}

for (const size of SIZES) {
  test(`C10 with a wide font, the start screen with the practice offer, the suggestion and the storage note fits at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await blockSavingOnGamePage(page);
    await openWith(page, { [CARDS_KEY]: cards(), [HISTORY_KEY]: upHistory(), "family-chess:prefs": { colour: "white", level: "beginner" } });
    await page.addStyleTag({ content: WIDE_FONT });
    // the Coach switch tries to save, so the note shows
    await page.locator("#coach-switch").click();
    await page.locator("#coach-switch").click();
    await expect(page.locator("#practice-offer")).toBeVisible();
    await expect(page.locator("#level-hint")).toBeVisible();
    await expect(page.locator("#storage-note")).toBeVisible();
    await fitsScreen(page, ", #practice-offer, #level-hint, #storage-note, #open-progress");
  });

  test(`C10 with a wide font, a practice card with its explanation fits at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await openWith(page, { [CARDS_KEY]: cards() });
    await page.addStyleTag({ content: WIDE_FONT });
    await page.locator("#practice-start").click();
    await expect(page.locator("#practice")).toHaveAttribute("data-try", "waiting");
    await fitsScreen(page);
    await drag(page, "c7", "b6");
    await expect(page.locator("#practice-show-me")).toBeVisible();
    await fitsScreen(page);
    await page.locator("#practice-show-me").click();
    await expect(page.locator("#practice")).toHaveAttribute("data-revealed", "true");
    await fitsScreen(page);
  });

  test(`C10 with a wide font, a puzzle fits at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await openWith(page);
    await page.addStyleTag({ content: WIDE_FONT });
    await page.locator("#open-puzzles").click();
    await expect(page.locator("#puzzles")).toHaveAttribute("data-input", "on");
    await fitsScreen(page);
  });

  test(`C10 with a wide font, checkmate practice fits, choosing and playing, at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await openWith(page);
    await page.addStyleTag({ content: WIDE_FONT });
    await page.locator("#open-mates").click();
    await expect(page.locator("#mates")).toHaveAttribute("data-state", "choose");
    await fitsScreen(page);
    await page.locator("#mates-choices button[data-drill=kq]").click();
    await expect(page.locator("#mates")).toHaveAttribute("data-state", "playing");
    await fitsScreen(page);
  });

  test(`C10 with a wide font, the progress view with every row fits at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await openWith(page, { [HISTORY_KEY]: twentyGames() });
    await page.addStyleTag({ content: WIDE_FONT });
    await page.locator("#open-progress").click();
    await expect(page.locator("#progress")).toHaveAttribute("data-enough", "true");
    await fitsScreen(page, ", #progress-body .row");
  });
}
