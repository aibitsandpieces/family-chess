// Phase 2c criterion 3: today's puzzles in the browser, from the committed file, with the date set
// by the test.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { puzzleStart, todaysPuzzles } from "../../public/js/puzzles.js";
import { uciOf } from "../../public/js/patterns.js";
import { drag } from "./helpers.mjs";
import { PUZZLES_KEY, TODAY, openWith, stored } from "./practice-helpers.mjs";

test.use({ timezoneId: "Europe/London" });

const data = JSON.parse(readFileSync(new URL("../../public/data/puzzles.json", import.meta.url), "utf8"));
const list = todaysPuzzles(data, TODAY);
const box = (page) => page.locator("#puzzles");

async function openPuzzles(page, entries = {}, date = TODAY) {
  await openWith(page, entries, { date });
  await page.locator("#open-puzzles").click();
  await expect(box(page)).toHaveAttribute("data-state", "puzzle");
  await expect(box(page)).toHaveAttribute("data-result", "waiting");
  await expect(box(page)).toHaveAttribute("data-input", "on");
  await expect(page.locator("#puzzles-feedback")).toHaveText(/Your move|That is all/);
}

const notMate = (fen, uci) => {
  const c = new Chess(fen);
  c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return !c.isCheckmate();
};

test("C3 puzzles: the day's first puzzle comes from the file, after the opponent's move", async ({ page }) => {
  await openPuzzles(page);
  const p = list[0];
  await expect(page.locator("#puzzles-heading")).toHaveText("Today's puzzles: 1 of 10");
  await expect(box(page)).toHaveAttribute("data-puzzle", p.id);
  await expect(box(page)).toHaveAttribute("data-theme", "mate1");
  // worked out here with chess.js alone, not with the game's code
  const first = p.moves.split(" ")[0];
  const afterFirst = new Chess(p.fen);
  afterFirst.move({ from: first.slice(0, 2), to: first.slice(2, 4), promotion: first[4] });
  await expect(box(page)).toHaveAttribute("data-fen", afterFirst.fen());
  await expect(page.locator("#board")).toHaveAttribute("data-board", afterFirst.fen().split(" ")[0]);
  const colour = afterFirst.turn() === "w" ? "White" : "Black";
  await expect(page.locator("#puzzles-text")).toHaveText(`Find checkmate in one move. You play ${colour}.`);
  await expect(page.locator("#puzzles-show-me")).toBeHidden();
});

test("C3 puzzles: the correct solution is accepted and counted", async ({ page }) => {
  await openPuzzles(page);
  const p = list[0];
  const move = p.moves.split(" ")[1];
  await drag(page, move.slice(0, 2), move.slice(2, 4));
  await expect(box(page)).toHaveAttribute("data-result", "solved");
  await expect(page.locator("#puzzles-feedback")).toHaveText("Solved! Well done.");
  const r = await stored(page, PUZZLES_KEY);
  expect(r.days[TODAY].solved).toEqual([p.id]);
  expect(r.total).toBe(1);
  await expect(box(page)).toHaveAttribute("data-solved-today", "1");
});

test("C3 puzzles: a wrong move is refused, the position stays, and Show me plays the answer (not counted as solved)", async ({ page }) => {
  await openPuzzles(page);
  const p = list[0];
  const start = puzzleStart(p);
  const solution = p.moves.split(" ")[1];
  const wrong = new Chess(start.fen).moves({ verbose: true }).map(uciOf).find((m) => m !== solution && notMate(start.fen, m) && m.length === 4);
  await drag(page, wrong.slice(0, 2), wrong.slice(2, 4));
  await expect(page.locator("#puzzles-feedback")).toHaveText("Not that one. Have another go.");
  await expect(box(page)).toHaveAttribute("data-result", "wrong");
  await expect(page.locator("#board")).toHaveAttribute("data-board", start.fen.split(" ")[0]);
  await expect(page.locator("#puzzles-show-me")).toBeVisible();
  await page.locator("#puzzles-show-me").click();
  await expect(box(page)).toHaveAttribute("data-result", "shown");
  await expect(page.locator("#puzzles-feedback")).toHaveText("That is the answer. Have a look at how it works.");
  const r = await stored(page, PUZZLES_KEY);
  expect(r.days[TODAY]).toEqual({ solved: [], shown: [p.id] });
  expect(r.total).toBe(0);
});

test("C3 puzzles: a puzzle of several moves is solved step by step, the computer playing the puzzle's replies", async ({ page }) => {
  test.setTimeout(60_000);
  // the first four done today, so the screen opens on the first hanging-piece puzzle
  const done = { version: 1, total: 4, days: { [TODAY]: { solved: list.slice(0, 4).map((p) => p.id), shown: [] } } };
  await openPuzzles(page, { [PUZZLES_KEY]: done });
  const longest = list.slice(4, 8).reduce((a, b) => (b.moves.split(" ").length > a.moves.split(" ").length ? b : a));
  const at = list.indexOf(longest);
  for (let i = 4; i < at; i++) {
    await page.locator("#puzzles-next").click();
    await expect(box(page)).toHaveAttribute("data-index", String(i + 1));
    await expect(box(page)).toHaveAttribute("data-input", "on");
  }
  await expect(box(page)).toHaveAttribute("data-puzzle", longest.id);
  await expect(box(page)).toHaveAttribute("data-theme", "hanging");
  const moves = longest.moves.split(" ");
  for (let i = 1; i < moves.length; i += 2) {
    await expect(box(page)).toHaveAttribute("data-step", String(i));
    await expect(box(page)).toHaveAttribute("data-input", "on");
    await expect(page.locator("#puzzles-feedback")).toHaveText(/Your move|Good move/);
    await drag(page, moves[i].slice(0, 2), moves[i].slice(2, 4));
    if (i + 1 < moves.length) {
      await expect(box(page)).toHaveAttribute("data-step", String(i + 2), { timeout: 5000 });
      // the puzzle's own reply is on the board
      await expect(page.locator("#board")).toHaveAttribute("data-board", (() => {
        const c = new Chess(longest.fen);
        for (const m of moves.slice(0, i + 2)) c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
        return c.fen().split(" ")[0];
      })());
    }
  }
  await expect(box(page)).toHaveAttribute("data-result", "solved");
  expect((await stored(page, PUZZLES_KEY)).days[TODAY].solved).toContain(longest.id);
});

test("C3 puzzles: the day's set changes by date", async ({ page }) => {
  await openPuzzles(page, {}, "2026-12-11");
  const next = todaysPuzzles(data, "2026-12-11");
  await expect(box(page)).toHaveAttribute("data-puzzle", next[0].id);
  expect(next[0].id).not.toBe(list[0].id);
  await expect(box(page)).toHaveAttribute("data-date", "2026-12-11");
});

test("C3 puzzles: a puzzle file that cannot be read shows a plain message", async ({ page }) => {
  await page.route("**/data/puzzles.json", (route) => route.fulfill({ status: 200, contentType: "application/json", body: "{\"source\":\"x\"}" }));
  await openWith(page);
  await page.locator("#open-puzzles").click();
  await expect(box(page)).toHaveAttribute("data-state", "failed");
  await expect(page.locator("#puzzles-text")).toHaveText("The puzzles could not be loaded.");
});
