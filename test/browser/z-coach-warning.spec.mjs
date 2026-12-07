// Phase 2b criteria 4 (the warning), 5 (its budget) and 6 (the reminder).
import { test, expect } from "@playwright/test";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { drag, fen, openGame, startGame, waitForPlayerTurn } from "./helpers.mjs";
import { coachBox, holdEngineUntilReleased, openCoached, savedGame } from "./coach-helpers.mjs";

// Lichess puzzle 001u3 (CC0), from test/fixtures/patterns.json: Black's Qb6 leaves the rook on c8
// to be won by the queen on a6.
const LOST = { startFen: "2r3k1/p1q2pp1/Q3p2p/b1Np4/2nP1P2/4P1P1/5K1P/2B1N3 b - - 3 33", played: ["c7", "b6"] };
// A Phase 2a look-alike: after Rd8 the rook on c3 can take the knight on c6, but Rxc6 loses the
// queen to Rxd2, so nothing is lost.
const LOOK_ALIKE = { startFen: "r3k1n1/p4p2/2n5/4B2p/6P1/2R5/PP1QPP1P/4KBNR b Kq - 2 21", played: ["a8", "d8"] };
const WARNING = "Look again. Is everything safe?";
const mistakes = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("family-chess:mistakes")));

// Plays the move once the coach's searches made while the player thinks are done (a quicker
// move leaves more to search after it; see the speed tests).
async function blunder(page, position = LOST) {
  await openCoached(page, { startFen: position.startFen });
  await expect(coachBox(page)).toHaveAttribute("data-prepared", "true", { timeout: 20_000 });
  await drag(page, ...position.played);
}

test("C4 coach warning: shown after a move that leaves a piece to be won; names it only after Show me; the computer waits", async ({ page }) => {
  test.setTimeout(60_000);
  await blunder(page);
  await expect(coachBox(page)).toHaveAttribute("data-coach", "warning", { timeout: 5000 });
  await expect(coachBox(page)).toHaveText(WARNING);
  await expect(page.locator("#take-back")).toHaveText("Take it back");
  await expect(page.locator("#play-on")).toHaveText("Play on");
  await expect(page.locator("#show-me")).toHaveText("Show me");
  await expect(page.locator("#status")).toHaveText("The computer is waiting for you.");
  await expect(page.locator("#game-buttons")).toBeHidden();
  await expect(page.locator("#board g[data-square=c8] .marker")).toHaveCount(0);
  // the computer does not move while the warning shows
  const waiting = await fen(page);
  expect(waiting.split(" ")[1]).toBe("w");
  await page.waitForTimeout(3000);
  expect(await fen(page)).toBe(waiting);
  await expect(page.locator("#board")).toHaveAttribute("data-thinking", "false");
  // "Show me" names the piece and its square
  await page.locator("#show-me").click();
  await expect(coachBox(page)).toHaveText("Your rook on c8 can be taken.");
  await expect(page.locator("#board g[data-square=c8] .marker")).toHaveCount(1);
  await expect(page.locator("#show-me")).toBeHidden();
  // "Take it back" restores the position and records the mistake
  await page.locator("#take-back").click();
  await expect(page.locator("#board")).toHaveAttribute("data-fen", LOST.startFen);
  await waitForPlayerTurn(page);
  const saved = await savedGame(page);
  expect(saved.moves).toEqual([]);
  expect(saved.coach.counts).toMatchObject({ warnings: 1, takeBacks: 1 });
  expect(saved.undoCount).toBe(0);
  const m = await mistakes(page);
  expect(m.items).toHaveLength(1);
  expect(m.items[0]).toMatchObject({ fenBefore: LOST.startFen, played: "c7b6", lostPiece: "r", lostSquare: "c8", takenBack: true, level: "beginner" });
  // just after a warning the reminder comes
  await expect(coachBox(page)).toHaveAttribute("data-coach", "reminder");
  await expect(coachBox(page)).toHaveText("Before you move, look for checks, captures and threats.");
});

test("C4 coach warning: \"Play on\" lets the computer reply, and the mistake is still recorded", async ({ page }) => {
  test.setTimeout(60_000);
  await blunder(page);
  await expect(coachBox(page)).toHaveAttribute("data-coach", "warning", { timeout: 5000 });
  const started = Date.now();
  await page.locator("#play-on").click();
  await expect(page.locator("#board")).toHaveAttribute("data-fen", / b /, { timeout: 5000 });
  expect(Date.now() - started).toBeLessThan(2000);
  const saved = await savedGame(page);
  expect(saved.moves[0]).toBe("c7b6");
  expect(saved.moves).toHaveLength(2);
  expect(saved.coach.counts).toMatchObject({ warnings: 1, takeBacks: 0 });
  expect((await mistakes(page)).items[0]).toMatchObject({ played: "c7b6", takenBack: false });
});

test("C4 coach warning: if Resign is pressed while the move is checked, only the resign confirm shows until it is answered", async ({ page }) => {
  test.setTimeout(60_000);
  // Changed 2026-12-07 (agreed by the overseer): the engine was slowed 2.5x to leave time to press
  // Resign during the check, which on a busy machine let the check run out of time. Now the check's
  // answers are held back until Resign is pressed and its confirm shows, then let go, so the warning
  // arrives exactly while the confirm shows, on any machine. The assertions are unchanged.
  await holdEngineUntilReleased(page);
  await openCoached(page, { startFen: LOST.startFen });
  await expect(coachBox(page)).toHaveAttribute("data-prepared", "true", { timeout: 20_000 });
  await page.evaluate(() => (window.__holdNodes = true));
  // the More row is opened before the move (2026-12-07, after the re-check), so only the Resign press
  // has to come inside the check's time budget
  await page.locator("#more").click(); // Phase 2d: Resign and New game are under More (agreed at the clarify gate, O1)
  await drag(page, ...LOST.played);
  await page.locator("#resign").click();
  await expect(page.locator("#confirm")).toBeVisible();
  await page.evaluate(() => window.__releaseNodes());
  await expect(coachBox(page)).toHaveAttribute("data-coach", "warning", { timeout: 5000 });
  await expect(page.locator("#warning-buttons")).toBeHidden();
  await expect(page.locator("#confirm")).toBeVisible();
  await page.locator("#confirm-no").click();
  await expect(page.locator("#confirm")).toBeHidden();
  await expect(page.locator("#warning-buttons")).toBeVisible();
});

test("C4 coach warning: never shown for a Phase 2a look-alike; the computer simply replies", async ({ page }) => {
  test.setTimeout(60_000);
  await blunder(page, LOOK_ALIKE);
  await expect(coachBox(page)).toHaveAttribute("data-check", "done", { timeout: 5000 });
  await expect(page.locator("#board")).toHaveAttribute("data-fen", / b /, { timeout: 5000 });
  await expect(coachBox(page)).not.toHaveAttribute("data-coach", "warning");
  expect(await mistakes(page)).toBeNull();
});

test("C5 coach warning: when the game's warning budget is used up, no warning is shown and nothing is checked", async ({ page }) => {
  test.setTimeout(60_000);
  await openCoached(page, { startFen: LOST.startFen, coach: { budgets: { warnings: 2 }, counts: { warnings: 2 } } });
  await expect(coachBox(page)).toHaveAttribute("data-warnings-left", "0");
  await drag(page, ...LOST.played);
  await expect(page.locator("#board")).toHaveAttribute("data-fen", / b /, { timeout: 5000 });
  await expect(coachBox(page)).toHaveAttribute("data-check", "skipped");
  await expect(coachBox(page)).not.toHaveAttribute("data-coach", "warning");
});

test("C5 coach warning: the budget shrinks with each clean recent game at the level, and grows back", async ({ page }) => {
  test.setTimeout(60_000);
  const game = (n, over = {}) => ({
    id: n.toString(16).padStart(8, "0"), level: "beginner", date: "2026-12-06", playerMoves: 25, onYourOwn: true, warningsOn: true, warnings: 0, lesson: "clean", ...over,
  });
  for (const [games, left] of [[[], "3"], [[game(1), game(2)], "1"], [[game(1), game(2), game(3), game(4)], "0"],
    [[game(1), game(2), game(3), game(4), game(5, { lesson: "lost" }), game(6, { warnings: 1 }), game(7, { playerMoves: 4 })], "1"]]) {
    await openGame(page);
    await page.evaluate((record) => {
      localStorage.clear();
      localStorage.setItem("family-chess:record", JSON.stringify(record));
    }, { version: 1, games });
    await openGame(page);
    await startGame(page, { colour: "white", level: "beginner" });
    await expect(coachBox(page)).toHaveAttribute("data-warnings-left", left);
    expect((await savedGame(page)).coach.budgets.warnings).toBe(Number(left));
  }
});

// The player's next move: the first of these that is legal and safe now.
function nextMove(fenText, wanted) {
  const legal = new Chess(fenText).moves({ verbose: true }).filter((m) => !m.promotion);
  const move = wanted.map((w) => legal.find((m) => m.from + m.to === w)).find(Boolean) ?? legal[0];
  return [move.from, move.to];
}

test("C6 coach reminder: shown after a very fast move, never on the next turn too, and never from a timer", async ({ page }) => {
  test.setTimeout(60_000);
  const moves = ["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "g8f6", "d2d3", "f8c5"];
  await openCoached(page, {
    moves, colour: "white",
    coach: { features: { hints: true, warning: true, reminder: true, nudge: false }, moveTimes: [9000, null, 9000, null, 9000, null, 9000, null] },
  });
  // slow moves so far: no reminder
  await expect(coachBox(page)).toHaveAttribute("data-turn-check", /running|done/);
  await expect(coachBox(page)).not.toHaveAttribute("data-coach", "reminder");
  // a fast 5th move
  await drag(page, ...nextMove(await fen(page), ["c2c3", "h2h3", "a2a3"]));
  await expect(page.locator("#board")).toHaveAttribute("data-fen", / w /, { timeout: 5000 });
  await waitForPlayerTurn(page);
  await expect(coachBox(page)).toHaveAttribute("data-coach", "reminder");
  await expect(coachBox(page)).toHaveText("Before you move, look for checks, captures and threats.");
  // another fast move: no reminder on the very next turn
  await drag(page, ...nextMove(await fen(page), ["h2h3", "a2a3", "a2a4", "b2b3"]));
  await expect(page.locator("#board")).toHaveAttribute("data-fen", / w /, { timeout: 5000 });
  await waitForPlayerTurn(page);
  // nothing comes from a timer either, however long he waits
  await page.waitForTimeout(3500);
  await expect(coachBox(page)).not.toHaveAttribute("data-coach", "reminder");
  const saved = await savedGame(page);
  expect(saved.coach.counts.reminders).toBe(1);
  expect(saved.coach.moveTimes[8]).toBeLessThan(3000);
});
