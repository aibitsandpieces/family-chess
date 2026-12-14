// Phase 2g criterion 6b in the browser: the owner's three wording fixes appear exactly in the lesson
// and on a practice card for the fixture positions (a capture, a promotion, both, en passant; mate in
// one and in two). The positions and their words are in test/unit/mate-words.test.mjs, where plain
// code proves each claim. A finished game and its saved lesson, or the cards, are written into the
// device storage before the game opens, as the earlier phases do.
import { test, expect } from "@playwright/test";
import { addCard, cardFromMoment, emptyCards } from "../../public/js/practice.js";
import { fingerprint } from "../../public/js/review.js";
import { GAME_KEY, START_FEN, drag, openGame } from "./helpers.mjs";
import { CARDS_KEY, openWith } from "./practice-helpers.mjs";
import { WORD_FIXTURES, moment } from "../fixtures/mate-words.mjs";

test.use({ timezoneId: "Europe/London" });

const QUEEN_LOST = ["e2e4", "e7e5", "d1g4", "d7d5", "a2a3"];
const fixtures = WORD_FIXTURES.filter((f) => f.words && !f.id.endsWith("plain"));

for (const f of fixtures) {
  test(`C6b words in the lesson: ${f.id}`, async ({ page }) => {
    await openGame(page);
    const m = moment(f);
    const review = {
      version: 1, game: fingerprint(START_FEN, QUEEN_LOST), noMoves: false, lost: true, lesson: "mate",
      counts: { unprotected: 0, capture: 0, mate: 1, opening: 0 }, positive: null, moments: [m],
    };
    await page.evaluate(([gk, game, r]) => {
      localStorage.clear();
      localStorage.setItem(gk, JSON.stringify(game));
      localStorage.setItem("family-chess:review", JSON.stringify(r));
    }, [GAME_KEY, { version: 1, startFen: START_FEN, moves: QUEEN_LOST, colour: "white", level: "beginner", undoCount: 0, resigned: true }, review]);
    await openGame(page);
    await expect(page.locator("#review")).toHaveAttribute("data-review", "ready", { timeout: 10_000 });
    await page.locator("#see-lesson").click();
    await page.locator("#lesson-next").click();
    await expect(page.locator("#review")).toHaveAttribute("data-moment-type", "mate");
    // a wrong try (the played move is always refused), then Show me: the explanation shows
    await expect(page.locator("#review")).toHaveAttribute("data-try", "waiting");
    await drag(page, m.played.slice(0, 2), m.played.slice(2, 4));
    await page.locator("#lesson-show-me").click();
    await expect(page.locator("#lesson-text")).toContainText(f.words);
  });

  test(`C6b words on a practice card: ${f.id}`, async ({ page }) => {
    const card = cardFromMoment(moment(f), "2026-12-01");
    await openWith(page, { [CARDS_KEY]: addCard(emptyCards(), card) });
    await page.locator("#practice-start").click();
    await expect(page.locator("#practice")).toHaveAttribute("data-try", "waiting");
    const played = moment(f).played;
    await drag(page, played.slice(0, 2), played.slice(2, 4));
    await page.locator("#practice-show-me").click();
    await expect(page.locator("#practice-text")).toContainText(f.words);
  });
}
