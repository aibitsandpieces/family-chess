// Helpers for the Phase 2b coach tests: saved games with coach data (version 2), written into the
// device storage before loading, as the earlier phases do (no test switches in the game).
import { expect } from "@playwright/test";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { GAME_KEY, START_FEN, openGame } from "./helpers.mjs";

export const FEATURES = {
  beginner: { hints: true, warning: true, reminder: true, nudge: true },
  improver: { hints: true, warning: true, reminder: false, nudge: false },
  off: { hints: false, warning: false, reminder: false, nudge: false },
};

// Coach data for a saved game. over: fields to change (counts, budgets, moveTimes...).
export function coachData(moves, over = {}) {
  const features = over.features ?? FEATURES.beginner;
  const on = Object.values(features).some(Boolean);
  return {
    on,
    features,
    budgets: { hints: features.hints ? 5 : 0, warnings: features.warning ? 3 : 0, nudges: features.nudge ? 2 : 0, ...over.budgets },
    counts: { hints: 0, nothingFound: 0, warnings: 0, takeBacks: 0, nudges: 0, reminders: 0, ...over.counts },
    moveTimes: over.moveTimes ?? moves.map(() => null),
    lastReminder: over.lastReminder ?? -1,
    remindNext: over.remindNext ?? false,
    hintPly: over.hintPly ?? -1,
  };
}

export const sideOf = (fen) => (new Chess(fen).turn() === "w" ? "white" : "black");

// Opens the game screen on a saved coached game. game: { startFen, moves, colour, level, ... }.
export async function openCoached(page, { startFen = START_FEN, moves = [], colour, level = "beginner", resigned = false, undoCount = 0, coach = {} } = {}) {
  await openGame(page);
  const saved = {
    version: 2, startFen, moves, colour: colour ?? sideOf(startFen), level, undoCount, resigned, coach: coachData(moves, coach),
  };
  await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [GAME_KEY, saved]);
  await openGame(page);
}

export const coachBox = (page) => page.locator("#coach");

// Waits until the background turn check has finished (its answer is ready for a hint).
export async function turnCheckDone(page) {
  await expect(coachBox(page)).toHaveAttribute("data-turn-check", "done", { timeout: 20_000 });
}

export async function savedGame(page) {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key)), GAME_KEY);
}
