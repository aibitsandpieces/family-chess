// Phase 2b criteria 8 ("with help" or "on your own", counts saved, corrupt data thrown away) and
// 10 (the Coach switch defaults per level and is remembered after a reload).
import { test, expect } from "@playwright/test";
import { GAME_KEY, START_FEN, choose, drag, openGame, startGame, waitForPlayerTurn } from "./helpers.mjs";
import { coachBox, coachData, openCoached, savedGame } from "./coach-helpers.mjs";

const QUEEN_LOST = ["e2e4", "e7e5", "d1g4", "d7d5", "a2a3"];

test("C10 coach settings: the Coach switch shows each level's default, and the game gets that level's coach", async ({ page }) => {
  await openGame(page);
  const sw = page.locator("#coach-switch");
  await expect(page.locator("#coach-switch-label")).toHaveText("Coach");
  for (const [level, on] of [["beginner", true], ["improver", true], ["club", false]]) {
    await choose(page, "level", level);
    if (on) await expect(sw).toBeChecked();
    else await expect(sw).not.toBeChecked();
  }
  await choose(page, "level", "improver");
  await startGame(page, { colour: "white", level: "improver" });
  const saved = await savedGame(page);
  expect(saved.version).toBe(2);
  expect(saved.coach.features).toEqual({ hints: true, warning: true, reminder: false, nudge: false });
  expect(saved.coach.budgets).toEqual({ hints: 3, warnings: 2, nudges: 0 });
  await expect(page.locator("#hint")).toHaveText("Hint (3 left)");
});

test("C10 coach settings: a changed switch is remembered for its level after a reload; with the coach off nothing coaches", async ({ page }) => {
  test.setTimeout(60_000);
  await openGame(page);
  await choose(page, "level", "beginner");
  await page.locator("#coach-switch").uncheck();
  await choose(page, "level", "club");
  await page.locator("#coach-switch").check();
  await page.reload();
  await expect(page.locator("body")).toHaveAttribute("data-engine", "ready", { timeout: 20_000 });
  await choose(page, "level", "beginner");
  await expect(page.locator("#coach-switch")).not.toBeChecked();
  await choose(page, "level", "club");
  await expect(page.locator("#coach-switch")).toBeChecked();
  await choose(page, "level", "improver");
  await expect(page.locator("#coach-switch")).toBeChecked();
  // a Beginner game with the coach switched off: no hint button, no checks, still timed
  await choose(page, "level", "beginner");
  await startGame(page, { colour: "white", level: "beginner" });
  const saved = await savedGame(page);
  expect(saved.coach.on).toBe(false);
  expect(saved.coach.features).toEqual({ hints: false, warning: false, reminder: false, nudge: false });
  await expect(page.locator("#hint")).toBeHidden();
  await drag(page, "e2", "e4");
  await expect(page.locator("#board")).toHaveAttribute("data-fen", / w /, { timeout: 5000 });
  await waitForPlayerTurn(page);
  await expect(coachBox(page)).toBeHidden();
  expect((await savedGame(page)).coach.moveTimes[0]).toBeGreaterThanOrEqual(0);
});

test("C8 coach record: a finished game says \"on your own\" or \"with help\", with its counts saved", async ({ page }) => {
  test.setTimeout(60_000);
  await openCoached(page, { moves: QUEEN_LOST, colour: "white", resigned: true });
  await expect(page.locator("#game-info")).toHaveText("You played this game on your own.");
  await expect(page.locator("#game-info")).toHaveAttribute("data-help", "own");
  const record = await page.evaluate(() => JSON.parse(localStorage.getItem("family-chess:record")));
  expect(record.games).toHaveLength(1);
  expect(record.games[0]).toMatchObject({ level: "beginner", playerMoves: 3, onYourOwn: true, warnings: 0 });
  for (const counts of [{ hints: 1 }, { nothingFound: 1 }, { warnings: 1 }, { takeBacks: 1 }, { nudges: 1 }]) {
    await openCoached(page, { moves: QUEEN_LOST, colour: "white", resigned: true, coach: { counts } });
    await expect(page.locator("#game-info")).toHaveText("You played this game with help.");
    expect((await savedGame(page)).coach.counts).toMatchObject(counts);
  }
  await openCoached(page, { moves: QUEEN_LOST, colour: "white", resigned: true, undoCount: 1 });
  await expect(page.locator("#game-info")).toHaveText("You played this game with help.");
  // once the lesson is ready, the record notes that it found a lost piece
  await expect(page.locator("#review")).toHaveAttribute("data-review", "ready", { timeout: 30_000 });
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem("family-chess:record")));
  expect(after.games.at(-1).lesson).toBe("lost");
});

test("C8 coach record: corrupt saved coach data is thrown away and a fresh start is shown", async ({ page }) => {
  await openGame(page);
  const bad = { version: 2, startFen: START_FEN, moves: ["e2e4"], colour: "white", level: "beginner", undoCount: 0, resigned: false, coach: { ...coachData(["e2e4"]), counts: { hints: "lots" } } };
  await page.evaluate(([key, value]) => {
    localStorage.setItem(key, JSON.stringify(value));
    localStorage.setItem("family-chess:record", "{not json");
    localStorage.setItem("family-chess:mistakes", JSON.stringify({ version: 1, items: [{ played: "<img src=x onerror=alert(1)>" }] }));
  }, [GAME_KEY, bad]);
  await openGame(page);
  await expect(page.locator("#setup")).toBeVisible();
  const left = await page.evaluate((key) => [localStorage.getItem(key), localStorage.getItem("family-chess:record"), localStorage.getItem("family-chess:mistakes")], GAME_KEY);
  expect(left[0]).toBeNull();
  await startGame(page);
  // the record and mistakes are read when a game starts or a warning shows: anything corrupt goes
  const after = await page.evaluate(() => [localStorage.getItem("family-chess:record"), localStorage.getItem("family-chess:mistakes")]);
  expect(after[0]).toBeNull();
  expect(await page.locator("img").count()).toBe(0);
});
