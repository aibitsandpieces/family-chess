// Phase 2g criteria 4, 5, 6, 6b and 6c in the browser: the board colours on every board screen, kept
// after a reload, Warm for anything unknown, never chosen during a game; the version line on the
// start screen and on Progress at every size, fitting the busiest start screen (360x740 included);
// copying the last games (the clipboard, or the text to select when it is refused); and the all-time
// numbers, counted once per game. Saved data is written into the device storage before the game
// opens, as the earlier phases do; the date is set with Playwright's clock.
import { test, expect } from "@playwright/test";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { addCard, cardFromMoment, emptyCards } from "../../public/js/practice.js";
import { RELEASE } from "../../public/js/version.js";
import { drag } from "./helpers.mjs";
import { CARDS_KEY, HISTORY_KEY, openWith, setDate, stored } from "./practice-helpers.mjs";
import { SIZES, WIDE_FONT, hitAreasAtLeast44, iconButtonsLabelled, openSavedGame, screenIs } from "./look-helpers.mjs";
import { nothingOffScreen } from "./steady-helpers.mjs";

test.use({ timezoneId: "Europe/London" });

const BOARD_KEY = "family-chess:board";
const COLOURS = { warm: ["rgb(239, 229, 207)", "rgb(176, 138, 98)"], blue: ["rgb(243, 247, 255)", "rgb(143, 179, 232)"], green: ["rgb(217, 228, 221)", "rgb(95, 143, 134)"] };
const QUEEN_LOST = ["e2e4", "e7e5", "d1g4", "d7d5", "a2a3"];
const LOST = "2r3k1/p1q2pp1/Q3p2p/b1Np4/2nP1P2/4P1P1/5K1P/2B1N3 b - - 3 33";
const cards = () => addCard(emptyCards(), cardFromMoment({
  type: "unprotected", ply: 64, moveNumber: 33, fenBefore: LOST, played: "c7b6", playedPiece: "q", better: "c7c6", betterPiece: "q",
  betterScore: 50, betterOutcome: 0, points: 3, lostSquare: "c8", lostPiece: "r", attacker: "q", attackerSquare: "a6", free: false, forPieces: ["p", "p"],
}, "2026-12-01"));
let n = 0;
const g = (over) => ({ id: (0x7000 + n++).toString(16), date: "2026-12-01", level: "beginner", result: "win", onYourOwn: true, coach: true, playerMoves: 25, counts: { unprotected: 1, capture: 2, mate: 0 }, ...over });

// The colours the board's squares are drawn with.
const squareColours = (page) => page.evaluate(() => [
  getComputedStyle(document.querySelector("#board rect.square.white")).fill,
  getComputedStyle(document.querySelector("#board rect.square.black")).fill,
]);
const VERSION_LINE = "Version 10, 15 December 2026";

test("C4 board colours: chosen from How you are doing, shown at once on every board screen (game, checklist, lesson, practice card, puzzles, checkmate practice), kept after a reload", async ({ page }) => {
  test.setTimeout(120_000);
  let before = "warm";
  for (const colour of ["blue", "green", "warm"]) {
    await openWith(page, { [CARDS_KEY]: cards(), [BOARD_KEY]: { version: 1, colour: before } });
    expect(await page.locator("body").getAttribute("data-board-colour")).toBe(before);
    before = colour;
    await page.locator("#open-progress").click();
    await page.locator("#open-colours").click();
    await screenIs(page, "colours");
    await expect(page.locator("#colours-back")).toHaveAttribute("aria-label", "Back to How you are doing");
    await expect(page.locator("#board-choices label")).toHaveText(["Warm", "Blue", "Green"]);
    await page.locator(`#board-choices label:has(input[value=${colour}])`).click();
    await expect(page.locator("#colours")).toHaveAttribute("data-colour", colour);
    expect(await stored(page, BOARD_KEY)).toEqual({ version: 1, colour });
    await page.locator("#colours-back").click();
    await screenIs(page, "progress");
    // a practice card, puzzles and checkmate practice
    await page.locator("#progress-back").click();
    await page.locator("#practice-start").click();
    await expect(page.locator("#practice")).toHaveAttribute("data-try", "waiting");
    expect(await squareColours(page)).toEqual(COLOURS[colour]);
    await page.locator("#practice-back").click();
    await page.locator("#open-puzzles").click();
    await expect(page.locator("#puzzles")).toHaveAttribute("data-input", "on");
    expect(await squareColours(page)).toEqual(COLOURS[colour]);
    await page.locator("#open-mates").click();
    await page.locator("#mates-choices button[data-drill=kr]").click();
    await expect(page.locator("#mates")).toHaveAttribute("data-input", "on");
    expect(await squareColours(page)).toEqual(COLOURS[colour]);
    // a game and its checklist, after a reload
    await page.goto("licences.html");
    await page.evaluate(([key, game]) => localStorage.setItem(key, JSON.stringify(game)), ["family-chess:game", { version: 1, startFen: new Chess().fen(), moves: ["e2e4", "e7e5"], colour: "white", level: "beginner", undoCount: 0, resigned: false }]);
    await page.goto("./");
    await expect(page.locator("#controls")).toBeVisible();
    expect(await page.locator("body").getAttribute("data-board-colour")).toBe(colour);
    expect(await squareColours(page)).toEqual(COLOURS[colour]);
    await page.locator("#checklist-open").click();
    expect(await squareColours(page)).toEqual(COLOURS[colour]);
    // the lesson
    await page.evaluate(([key, game]) => localStorage.setItem(key, JSON.stringify(game)), ["family-chess:game", { version: 1, startFen: new Chess().fen(), moves: QUEEN_LOST, colour: "white", level: "beginner", undoCount: 0, resigned: true }]);
    await page.reload();
    await expect(page.locator("#review")).toHaveAttribute("data-review", "ready", { timeout: 30_000 });
    await page.locator("#see-lesson").click();
    expect(await squareColours(page)).toEqual(COLOURS[colour]);
  }
});

test("C4 board colours: a corrupt or unknown saved choice gives Warm", async ({ page }) => {
  for (const bad of ["{", '{"version":1,"colour":"purple"}', '{"version":2,"colour":"blue"}', '"blue"']) {
    await openWith(page, { [BOARD_KEY]: bad });
    expect(await page.locator("body").getAttribute("data-board-colour")).toBe("warm");
    await page.locator("#open-progress").click();
    await page.locator("#open-colours").click();
    await expect(page.locator("#board-choices input[value=warm]")).toBeChecked();
  }
});

test("C4 board colours: never during a game (no tabs, and the screen does not open)", async ({ page }) => {
  await openSavedGame(page, { moves: ["e2e4", "e7e5"] });
  await screenIs(page, "game");
  await expect(page.locator("#tabs")).toBeHidden();
  await expect(page.locator("#open-colours")).toBeHidden();
  await page.locator("#open-colours").evaluate((b) => b.click()); // even a press that reaches it does nothing
  await screenIs(page, "game");
});

test("C4 board colours: the coordinates are dark on their light halo on every board colour (so 4.5:1 on every square and mark)", async ({ page }) => {
  for (const colour of ["warm", "blue", "green"]) {
    await openSavedGame(page, { moves: ["e2e4", "e7e5"], extra: { [BOARD_KEY]: { version: 1, colour } } });
    const c = await page.evaluate(() => {
      const t = document.querySelector("#board .coordinates .coordinate");
      const s = getComputedStyle(t);
      return [s.fill, s.stroke, s.paintOrder.split(" ")[0]];
    });
    expect(c).toEqual(["rgb(43, 42, 38)", "rgb(246, 239, 224)", "stroke"]); // the halo is drawn under the ink
  }
});

// ---- The version line ----

async function busiestStart(page, { wide = true } = {}) {
  await page.addInitScript(() => {
    if (location.pathname.endsWith("licences.html")) return;
    Storage.prototype.setItem = () => {
      throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
    };
  });
  await setDate(page);
  await openSavedGame(page, { moves: QUEEN_LOST, resigned: true, extra: { [CARDS_KEY]: cards(), [HISTORY_KEY]: { version: 1, games: Array.from({ length: 10 }, () => g({})) }, "family-chess:prefs": { colour: "white", level: "beginner" } } });
  if (wide) await page.addStyleTag({ content: WIDE_FONT });
  await page.locator("#game-back").click();
  await screenIs(page, "setup");
}

for (const size of [...SIZES, { width: 360, height: 740 }]) {
  test(`C5 version: the line shows "${VERSION_LINE}" on the busiest start screen, which fits with 44 px controls, at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await busiestStart(page);
    await expect(page.locator("#practice-offer")).toBeVisible();
    await expect(page.locator("#level-hint")).toBeVisible();
    await expect(page.locator("#last-game")).toBeVisible();
    await expect(page.locator("#storage-note")).toBeVisible();
    await expect(page.locator("#version-line")).toBeVisible();
    await expect(page.locator("#version-line")).toHaveText(VERSION_LINE);
    const number = await page.locator("#version-line").getAttribute("data-number");
    expect(Number.isInteger(Number(number)) && Number(number) >= 1).toBe(true);
    expect(Number(number)).toBe(RELEASE.number);
    await nothingOffScreen(page);
    await hitAreasAtLeast44(page);
  });

  test(`C5 version: the line shows on Progress by the Licences link, which fits with every row, at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    const twenty = { version: 1, games: [...Array.from({ length: 10 }, (_, i) => g({ level: ["beginner", "learner", "improver", "club"][i % 4], result: "loss" })), ...Array.from({ length: 10 }, (_, i) => g({ level: ["beginner", "learner", "improver", "club"][i % 4] }))] };
    await openWith(page, { [HISTORY_KEY]: twenty });
    await page.addStyleTag({ content: WIDE_FONT });
    await page.locator("#open-progress").click();
    await expect(page.locator("#progress-version")).toHaveText(VERSION_LINE);
    await expect(page.locator("#progress-version")).toHaveAttribute("data-number", String(RELEASE.number));
    await expect(page.locator(".footer #licences-link")).toBeVisible();
    await nothingOffScreen(page);
    await hitAreasAtLeast44(page);
    await iconButtonsLabelled(page);
    await page.locator("#view-switch").click();
    await expect(page.locator("#progress")).toHaveAttribute("data-view", "all-time");
    await nothingOffScreen(page);
    await hitAreasAtLeast44(page);
    await page.locator("#open-colours").click();
    await nothingOffScreen(page);
    await hitAreasAtLeast44(page);
    await iconButtonsLabelled(page);
  });
}

// ---- Copying the last games, and the all-time numbers ----

// Finishes saved games one after another (each opened, so the game records it, then a new one).
async function finishGames(page, list) {
  await openWith(page);
  for (const moves of list) {
    await page.goto("licences.html");
    await page.evaluate(([key, game]) => localStorage.setItem(key, JSON.stringify(game)), ["family-chess:game", { version: 1, startFen: new Chess().fen(), moves, colour: "white", level: "beginner", undoCount: 0, resigned: true }]);
    await page.evaluate(() => localStorage.removeItem("family-chess:history-last"));
    await page.goto("./");
    await expect(page.locator("#status")).toHaveText("You resigned. The computer wins.");
  }
}

const SIX = [["e2e4"], ["d2d4"], ["c2c4"], ["g1f3"], ["e2e4", "e7e5", "g1f3"], ["d2d4", "d7d5", "c2c4", "e7e6"]];

test("C6b copy: the newest five finished games go to the clipboard as PGN that loads back to the same positions, newest first; \"Copied.\" says so", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await finishGames(page, SIX);
  expect((await stored(page, "family-chess:games")).games.length).toBe(6);
  await page.locator("#game-back").click();
  await page.locator("#open-progress").click();
  await expect(page.locator("#copy-games")).toBeHidden(); // only in the all-time view
  await page.locator("#view-switch").click();
  await expect(page.locator("#copy-games")).toHaveText("Copy my last games");
  await expect(page.locator("#copy-games")).toHaveAttribute("data-count", "5");
  await page.locator("#copy-games").click();
  await expect(page.locator("#copy-note")).toHaveText("Copied.");
  await expect(page.locator("#copy-games")).toHaveAttribute("data-state", "copied");
  const text = await page.evaluate(() => navigator.clipboard.readText());
  const parts = text.split(/\n(?=\[Event )/);
  expect(parts.length).toBe(5);
  const newestFirst = SIX.slice(1).reverse();
  for (let i = 0; i < 5; i++) {
    const c = new Chess();
    c.loadPgn(parts[i]);
    const expected = new Chess();
    for (const u of newestFirst[i]) expected.move({ from: u.slice(0, 2), to: u.slice(2, 4) });
    expect(c.fen()).toBe(expected.fen());
    expect(c.getHeaders()).toMatchObject({ White: "You", Black: "Computer", Result: "0-1", Level: "Beginner" });
  }
  await expect(page.locator("#copy-text")).toBeHidden();
});

test("C6b copy: when the clipboard is refused, the text shows in a box, already selected, to copy by hand", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new DOMException("Not allowed", "NotAllowedError")) } });
  });
  await finishGames(page, SIX.slice(0, 2));
  await page.locator("#game-back").click();
  await page.locator("#open-progress").click();
  await page.locator("#view-switch").click();
  await expect(page.locator("#copy-games")).toHaveAttribute("data-count", "2");
  await page.locator("#copy-games").click();
  await expect(page.locator("#copy-games")).toHaveAttribute("data-state", "fallback");
  await expect(page.locator("#copy-note")).toHaveText("Select the text and copy it.");
  await expect(page.locator("#copy-text")).toBeVisible();
  const value = await page.locator("#copy-text").inputValue();
  expect(value.split(/\n(?=\[Event )/).length).toBe(2);
  const selected = await page.locator("#copy-text").evaluate((t) => t.value.slice(t.selectionStart, t.selectionEnd));
  expect(selected).toBe(value);
  await nothingOffScreen(page);
  await hitAreasAtLeast44(page);
});

test("C6c all time: filled from the history the first time, shown per level and in total with a bar, and a finished game is counted once, a reload adding nothing", async ({ page }) => {
  const history = { version: 1, games: [g({}), g({ result: "loss" }), g({ result: "draw", onYourOwn: false }), g({ level: "club", result: "loss" })] };
  await openWith(page, { [HISTORY_KEY]: history, "family-chess:drills": { version: 1, won: { kq: 2, kr: 1, rr: 0 }, next: { kq: 0, kr: 0, rr: 0 } } });
  expect(await stored(page, "family-chess:stats")).toBeNull(); // filled when first needed
  await page.locator("#open-progress").click();
  await page.locator("#view-switch").click();
  expect(await stored(page, "family-chess:stats")).toEqual({ version: 1, levels: { beginner: { won: 1, drawn: 1, lost: 1, own: 2 }, learner: { won: 0, drawn: 0, lost: 0, own: 0 }, improver: { won: 0, drawn: 0, lost: 0, own: 0 }, club: { won: 0, drawn: 0, lost: 1, own: 1 } } });
  const row = (id) => page.locator(`#all-time [data-row=all-${id}]`);
  await expect(row("beginner")).toContainText("3 games: won 1, drew 1, lost 1");
  await expect(row("beginner")).toContainText("Won 33%");
  await expect(row("beginner")).toHaveAttribute("data-own", "2");
  await expect(row("club")).toContainText("1 game: won 0, drew 0, lost 1");
  await expect(row("total")).toContainText("4 games: won 1, drew 1, lost 2");
  await expect(row("total")).toHaveAttribute("data-pct", "25");
  await expect(row("learner")).toHaveCount(0);
  await expect(page.locator("#all-time [data-row=mates-won]")).toHaveText("Checkmate practice wins: 3");
  await expect(page.locator("#all-time [data-row=puzzles]")).toBeVisible();
  await expect(page.locator("#all-time [data-row=cleared]")).toBeVisible();
  // a resigned game is a loss, counted once even after reloads
  await page.goto("licences.html");
  await page.evaluate(([key, game]) => localStorage.setItem(key, JSON.stringify(game)), ["family-chess:game", { version: 1, startFen: new Chess().fen(), moves: ["e2e4"], colour: "white", level: "beginner", undoCount: 0, resigned: true }]);
  await page.goto("./");
  await expect(page.locator("#status")).toHaveText("You resigned. The computer wins.");
  await page.reload();
  await expect(page.locator("#status")).toHaveText("You resigned. The computer wins.");
  await page.reload();
  expect((await stored(page, "family-chess:stats")).levels.beginner).toEqual({ won: 1, drawn: 1, lost: 2, own: 3 });
  // a corrupt store is rebuilt from the history (which now holds five games)
  await page.evaluate(() => localStorage.setItem("family-chess:stats", "{oops"));
  await page.reload();
  await page.locator("#game-back").click();
  await page.locator("#open-progress").click();
  await page.locator("#view-switch").click();
  await expect(row("total")).toContainText("5 games: won 1, drew 1, lost 3");
  expect((await stored(page, "family-chess:stats")).levels.beginner).toEqual({ won: 1, drawn: 1, lost: 2, own: 3 });
});

test("C6c all time: a played game (a real move and a resignation) is counted, and its moves are kept for copying", async ({ page }) => {
  await openWith(page);
  await page.locator("#start").click();
  await expect(page.locator("#status")).toHaveText(/^Your move/);
  await drag(page, "e2", "e4");
  await expect(page.locator("#status")).toHaveText(/^Your move/, { timeout: 10_000 });
  await page.locator("#more").click();
  await page.locator("#resign").click();
  await page.locator("#confirm-yes").click();
  await expect(page.locator("#status")).toHaveText("You resigned. The computer wins.");
  const stats = await stored(page, "family-chess:stats");
  expect(stats.levels[await page.locator("#board").getAttribute("data-level")]).toMatchObject({ lost: 1 });
  const games = (await stored(page, "family-chess:games")).games;
  expect(games.length).toBe(1);
  expect(games[0]).toMatchObject({ resigned: true, result: "loss" });
  expect(games[0].moves[0]).toBe("e2e4");
});
