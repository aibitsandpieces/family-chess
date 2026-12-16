// Phase 2j (Version 11) criterion 3, the owner's addition: "why is it that if I go back to the main
// screen, the game is lost? That's the only way to change the board colour". The back arrow in a game
// in progress keeps the game: the start screen shows it as saved, with "Continue your game"; the tabs
// and Board colours can be used meanwhile without touching the saved game; a new game while one is
// kept asks first; a reload opens the kept game. (The coach's engines: z-coach-kept.spec.mjs; no
// "Use it now" while a game is kept: z-offline-version.spec.mjs.)
import { test, expect } from "@playwright/test";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { addCard, cardFromMoment, emptyCards } from "../../public/js/practice.js";
import { puzzleStart, todaysPuzzles } from "../../public/js/puzzles.js";
import { readFileSync } from "node:fs";
import { GAME_KEY, START_FEN, drag, waitForPlayerTurn } from "./helpers.mjs";
import { CARDS_KEY, TODAY, openWith } from "./practice-helpers.mjs";
import { FEATURES, coachData } from "./coach-helpers.mjs";
import { LONG_OPENING, hitAreasAtLeast44, screenIs } from "./look-helpers.mjs";
import { nothingOffScreen } from "./steady-helpers.mjs";

test.use({ timezoneId: "Europe/London" });

const LOST = "2r3k1/p1q2pp1/Q3p2p/b1Np4/2nP1P2/4P1P1/5K1P/2B1N3 b - - 3 33";
const cards = () => addCard(emptyCards(), cardFromMoment({
  type: "unprotected", ply: 64, moveNumber: 33, fenBefore: LOST, played: "c7b6", playedPiece: "q", better: "c7c6", betterPiece: "q",
  betterScore: 50, betterOutcome: 0, points: 3, lostSquare: "c8", lostPiece: "r", attacker: "q", attackerSquare: "a6", free: false, forPieces: ["p", "p"],
}, "2026-12-01"));
// a game in progress, the player White to move, two undos used, the coach off (its engines are
// checked in the coach project)
const inProgress = (moves = LONG_OPENING) => ({
  version: 2, startFen: START_FEN, moves, colour: "white", level: "beginner", undoCount: 2, resigned: false, coach: coachData(moves, { features: FEATURES.off }),
});
const savedText = (page) => page.evaluate((k) => localStorage.getItem(k), GAME_KEY);
const tabs = (page) => page.locator("#tabs");
const placement = (fen) => fen.split(" ")[0];
const firstLegal = (fen) => {
  const m = new Chess(fen).moves({ verbose: true }).find((x) => !x.promotion);
  return m.from + m.to;
};

async function openKept(page, extra = {}) {
  await openWith(page, { [GAME_KEY]: inProgress(), [CARDS_KEY]: cards(), ...extra });
  await waitForPlayerTurn(page);
  await screenIs(page, "game");
}

test("2j C3 kept game: the back arrow keeps a game in progress with no question; Continue opens it exactly as it was, and it plays on", async ({ page }) => {
  await openKept(page);
  // a move, and the back arrow while the computer may still be thinking about its reply
  await drag(page, "b1", "c3");
  await page.locator("#game-back").click();
  await expect(page.locator("#confirm-text")).toBeHidden();
  await screenIs(page, "setup");
  await expect(tabs(page)).toBeVisible();
  await expect(page.locator("#kept-game")).toBeVisible();
  // which game is kept, by its level and colour (agreed edit after the Phase 2j fresh review)
  await expect(page.locator("#kept-game-text")).toHaveText("Your Beginner game as White is saved.");
  await expect(page.locator("#kept-continue")).toHaveText("Continue your game");
  await expect(page.locator("#start")).toHaveText("New game");
  await expect(page.locator("#status")).toHaveText("Press Continue your game, or choose your colour and level for a new game.");
  await expect(page.locator("#last-game")).toBeHidden();
  await expect(page.locator("#update-offer")).toBeHidden();
  const kept = await savedText(page);
  const keptGame = JSON.parse(kept);
  expect(keptGame.moves.slice(0, LONG_OPENING.length + 1)).toEqual([...LONG_OPENING, "b1c3"]);
  expect(keptGame.undoCount).toBe(2);
  expect(keptGame.resigned).toBe(false);
  // nothing changes while it is kept
  await page.waitForTimeout(1500);
  expect(await savedText(page)).toBe(kept);
  // Continue: the game screen, the same game, the same counts
  await page.locator("#kept-continue").click();
  await screenIs(page, "game");
  await expect(tabs(page)).toBeHidden();
  await expect(page.locator("#undo-count")).toHaveText("2");
  await waitForPlayerTurn(page);
  const now = JSON.parse(await savedText(page));
  expect(now.moves.slice(0, keptGame.moves.length)).toEqual(keptGame.moves);
  expect(now.moves.length).toBe(LONG_OPENING.length + 2); // the computer's reply, made once
  expect(now.undoCount).toBe(2);
  // the same coach data (the computer's reply adds its own empty move time)
  expect({ ...now.coach, moveTimes: now.coach.moveTimes.slice(0, keptGame.coach.moveTimes.length) }).toEqual(keptGame.coach);
  const c = new Chess();
  for (const m of now.moves) c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
  await expect(page.locator("#board")).toHaveAttribute("data-fen", c.fen());
  // and it plays on
  const fen = await page.locator("#board").getAttribute("data-fen");
  const move = firstLegal(fen);
  await drag(page, move.slice(0, 2), move.slice(2, 4));
  await expect.poll(async () => JSON.parse(await savedText(page)).moves.length).toBeGreaterThan(now.moves.length);
});

test("2j C3 kept game: a board colour chosen while the game is kept shows when it is continued", async ({ page }) => {
  await openKept(page);
  const kept = await savedText(page);
  await page.locator("#game-back").click();
  await page.locator("#open-progress").click();
  await page.locator("#open-colours").click();
  await screenIs(page, "colours");
  await page.locator("#board-choices label:has(input[value=blue])").click();
  await page.locator("#colours-back").click();
  await screenIs(page, "progress");
  await page.locator("#tab-play").click();
  await screenIs(page, "setup");
  expect(await savedText(page)).toBe(kept);
  await page.locator("#kept-continue").click();
  await screenIs(page, "game");
  await expect(page.locator("body")).toHaveAttribute("data-board-colour", "blue");
  expect(await savedText(page)).toBe(kept);
});

test("2j C3 kept game: practice cards, puzzles and checkmate practice while the game is kept never change the saved game, and Continue draws the game again", async ({ page }) => {
  test.setTimeout(90_000);
  await openKept(page);
  const kept = await savedText(page);
  const fen = await page.locator("#board").getAttribute("data-fen");
  await page.locator("#game-back").click();
  // a practice card: a wrong try (the played move again), then Show me
  await page.locator("#practice-start").click();
  await screenIs(page, "practice");
  await expect(page.locator("#practice")).toHaveAttribute("data-try", "waiting");
  await drag(page, "c7", "b6");
  await expect(page.locator("#practice-feedback")).toHaveText("Not quite. Have one more go.", { timeout: 15_000 });
  await page.locator("#practice-show-me").click();
  await expect(page.locator("#practice")).toHaveAttribute("data-revealed", "true");
  expect(await savedText(page)).toBe(kept);
  await page.locator("#practice-back").click();
  await screenIs(page, "setup");
  // a puzzle: a move on the board
  await page.locator("#open-puzzles").click();
  await expect(page.locator("#puzzles")).toHaveAttribute("data-input", "on", { timeout: 15_000 });
  const data = JSON.parse(readFileSync(new URL("../../public/data/puzzles.json", import.meta.url), "utf8"));
  const p = todaysPuzzles(data, TODAY)[0];
  const pm = firstLegal(puzzleStart(p).fen);
  await drag(page, pm.slice(0, 2), pm.slice(2, 4));
  await expect(page.locator("#puzzles")).not.toHaveAttribute("data-result", "waiting", { timeout: 15_000 });
  expect(await savedText(page)).toBe(kept);
  // checkmate practice: a move on the board
  await page.locator("#open-mates").click();
  await page.locator("#mates-choices button[data-drill=kq]").click();
  await expect(page.locator("#mates")).toHaveAttribute("data-input", "on", { timeout: 15_000 });
  await expect(page.locator("#mates-feedback")).toHaveText("Your move.");
  // as a player would, once the board has turned back from the puzzle and shows the start position
  await expect.poll(() => page.evaluate(() => {
    const a1 = document.querySelector("#board rect[data-square=a1]").getBoundingClientRect();
    const a8 = document.querySelector("#board rect[data-square=a8]").getBoundingClientRect();
    const drawn = [...document.querySelectorAll("#board .pieces > g[data-square]")].map((g) => g.dataset.square + g.dataset.piece).sort().join(",");
    return a1.top > a8.top && drawn === "d1wq,e1wk,e5bk";
  })).toBe(true);
  await drag(page, "d1", "d3");
  await expect(page.locator("#mates")).toHaveAttribute("data-last-reply", /^[a-h][1-8][a-h][1-8]$/, { timeout: 15_000 });
  expect(await savedText(page)).toBe(kept);
  await page.locator("#mates-back").click();
  await page.locator("#tab-play").click();
  await screenIs(page, "setup");
  await expect(page.locator("#kept-game")).toBeVisible();
  // Continue: the game's own position on the board, and the game unchanged
  await page.locator("#kept-continue").click();
  await screenIs(page, "game");
  await expect(page.locator("#board")).toHaveAttribute("data-fen", fen);
  await expect(page.locator("#board")).toHaveAttribute("data-board", placement(fen));
  expect(await savedText(page)).toBe(kept);
});

test("2j C3 kept game: New game while a game is kept asks first; No keeps it; Yes abandons it and starts the game chosen", async ({ page }) => {
  await openKept(page);
  const kept = await savedText(page);
  await page.locator("#game-back").click();
  await page.locator("#setup label:has(input[value=black])").click();
  await page.locator("#setup label:has(input[value=improver])").click();
  expect(await savedText(page)).toBe(kept); // choosing alone changes nothing
  await page.locator("#start").click();
  await expect(page.locator("#kept-confirm")).toBeVisible();
  await expect(page.locator("#kept-confirm-text")).toHaveText("Start a new game? The game you left will be lost.");
  await expect(page.locator("#kept-yes")).toHaveText("Yes, new game");
  await expect(page.locator("#kept-no")).toHaveText("No, keep it");
  await expect(page.locator("#start")).toBeHidden();
  await screenIs(page, "setup");
  expect(await savedText(page)).toBe(kept);
  await page.locator("#kept-no").click();
  await expect(page.locator("#kept-confirm")).toBeHidden();
  await expect(page.locator("#start")).toBeVisible();
  await expect(page.locator("#kept-game")).toBeVisible();
  expect(await savedText(page)).toBe(kept);
  // Yes: the kept game goes, and the game chosen starts
  await page.locator("#start").click();
  // "Yes, new game" ignores presses for 400 ms after the question appears (agreed edit after the
  // Phase 2j re-check)
  await page.waitForTimeout(500);
  await page.locator("#kept-yes").click();
  await screenIs(page, "game");
  const now = JSON.parse(await savedText(page));
  expect(now.colour).toBe("black");
  expect(now.level).toBe("improver");
  expect(now.undoCount).toBe(0);
  expect(now.moves.length).toBeLessThanOrEqual(1); // the computer, White, may have moved
});

test("2j C3 kept game: a reload with a game kept opens the game screen, as with any game in progress", async ({ page }) => {
  await openKept(page);
  const kept = await savedText(page);
  await page.locator("#game-back").click();
  await screenIs(page, "setup");
  await page.reload();
  await expect(page.locator("body")).toHaveAttribute("data-engine", "ready", { timeout: 20_000 });
  await screenIs(page, "game");
  await expect(page.locator("#kept-game")).toBeHidden();
  expect(await savedText(page)).toBe(kept);
});

// 360x740 added after the Phase 2j fresh review
for (const size of [{ width: 320, height: 568 }, { width: 360, height: 640 }, { width: 360, height: 740 }, { width: 412, height: 915 }, { width: 1280, height: 800 }]) {
  test(`2j C3 kept game: the start screen with a game kept, the practice offer and the question before a new game fits, with 44 px controls, at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await openKept(page);
    await page.locator("#game-back").click();
    await screenIs(page, "setup");
    await expect(page.locator("#practice-offer")).toBeVisible();
    await expect(page.locator("#kept-game")).toBeVisible();
    await nothingOffScreen(page);
    await hitAreasAtLeast44(page);
    await page.locator("#start").click();
    await expect(page.locator("#kept-confirm")).toBeVisible();
    await nothingOffScreen(page);
    await hitAreasAtLeast44(page);
  });
}

// After the Phase 2j fresh review: with a game kept, its row comes first, above the form, saying which
// game it is, with "Continue your game" as the large main button; the form's "New game" is the second
// button and still asks first. While the question shows, its answers stand in for Continue.
test("2j C3 kept game (fresh review): the kept game's row is above the form, names the game, and Continue is the main button", async ({ page }) => {
  const moves = ["e2e4", "e7e5", "g1f3"];
  await openWith(page, { [GAME_KEY]: { ...inProgress(moves), colour: "black", level: "learner" } });
  await screenIs(page, "game");
  await page.locator("#game-back").click();
  await screenIs(page, "setup");
  await expect(page.locator("#kept-game-text")).toHaveText("Your Learner game as Black is saved.");
  const row = await page.locator("#kept-game").boundingBox();
  const form = await page.locator("#setup").boundingBox();
  expect(row.y + row.height).toBeLessThanOrEqual(form.y);
  const cont = page.locator("#kept-continue");
  await expect(cont).toHaveText("Continue your game");
  await expect(cont).toHaveClass(/\bprimary\b/);
  await expect(cont).toHaveClass(/\bbig\b/);
  await expect(page.locator("#start")).toHaveText("New game");
  await expect(page.locator("#start")).not.toHaveClass(/\bprimary\b/);
  expect((await cont.boundingBox()).height).toBeGreaterThan((await page.locator("#start").boundingBox()).height - 1);
  // the question: its answers stand in for Continue; No brings Continue back
  await page.locator("#start").click();
  await expect(page.locator("#kept-confirm")).toBeVisible();
  await expect(cont).toBeHidden();
  await expect(page.locator("#kept-game-text")).toBeVisible();
  await page.locator("#kept-no").click();
  await expect(cont).toBeVisible();
  await expect(page.locator("#start")).toBeVisible();
  // with no game kept the row is gone and Start is the main button again
  await cont.click();
  await screenIs(page, "game");
  await expect(page.locator("#kept-game")).toBeHidden();
});

// After the Phase 2j re-check: a quick second tap on New game must never abandon the kept game. When
// the question opens, Continue hides and the form moves up, so the reviewer's second tap at 412x915
// (119, 518) landed on "Yes, new game". Now "No, keep it" comes first, under where New game was, and
// is focused; "Yes, new game" ignores presses for 400 ms after the question appears; and the form
// itself (a tap on New game, Enter on a choice) never abandons a kept game.
for (const size of [{ width: 412, height: 915 }, { width: 360, height: 640 }]) {
  test.describe(`a ${size.width}x${size.height} touch screen`, () => {
    test.use({ viewport: size, hasTouch: true, isMobile: true });
    for (const where of ["the centre of New game", "the reviewer's point (119, 518)"]) {
      test(`2j C3 kept game (re-check): two quick taps at ${where} never lose the kept game (${size.width}x${size.height})`, async ({ page }) => {
        await openKept(page);
        await page.locator("#game-back").click();
        await screenIs(page, "setup");
        const kept = await savedText(page);
        let x = 119;
        let y = 518;
        if (where.startsWith("the centre")) {
          const box = await page.locator("#start").boundingBox();
          x = box.x + box.width / 2;
          y = box.y + box.height / 2;
        }
        await page.touchscreen.tap(x, y);
        await page.touchscreen.tap(x, y);
        await page.waitForTimeout(1000);
        await screenIs(page, "setup");
        await expect(page.locator("#kept-game")).toBeVisible();
        expect(await savedText(page)).toBe(kept);
        // the question shows (or was answered "No"), and "Yes, new game" never holds the focus, so
        // Enter cannot confirm the loss
        if (!(await page.locator("#kept-confirm").isVisible())) await expect(page.locator("#start")).toBeVisible();
        await expect(page.locator("#kept-yes")).not.toBeFocused();
        await page.keyboard.press("Enter");
        await page.waitForTimeout(600);
        await screenIs(page, "setup");
        expect(await savedText(page)).toBe(kept);
      });
    }
  });
}

test("2j C3 kept game (re-check): Enter on New game, then Enter again at once, keeps the game; the question's safe answer comes first and is focused", async ({ page }) => {
  await openKept(page);
  await page.locator("#game-back").click();
  await screenIs(page, "setup");
  const kept = await savedText(page);
  await page.locator("#start").focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(800);
  await screenIs(page, "setup");
  expect(await savedText(page)).toBe(kept);
  await expect(page.locator("#kept-game")).toBeVisible();
  // the second Enter answered "No, keep it"; ask again and look at the question
  await page.locator("#start").click();
  await expect(page.locator("#kept-confirm")).toBeVisible();
  await expect(page.locator("#kept-no")).toBeFocused();
  const no = await page.locator("#kept-no").boundingBox();
  const yes = await page.locator("#kept-yes").boundingBox();
  expect(no.x).toBeLessThan(yes.x);
  // Enter on a choice in the form while the question shows never starts a new game
  await page.locator("#setup input[value=black]").focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(600);
  await screenIs(page, "setup");
  expect(await savedText(page)).toBe(kept);
  // a press on Yes as soon as the question appears is ignored; a later one starts the new game
  await page.locator("#kept-no").click();
  await page.locator("#start").click();
  await page.locator("#kept-yes").click();
  await page.waitForTimeout(600);
  expect(await savedText(page)).toBe(kept);
  await screenIs(page, "setup");
  await page.locator("#kept-yes").click();
  await screenIs(page, "game");
  expect(await savedText(page)).not.toBe(kept);
});
