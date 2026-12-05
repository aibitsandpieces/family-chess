import { expect } from "@playwright/test";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";

export const GAME_KEY = "family-chess:game";
export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export async function openGame(page, url = "./") {
  await page.goto(url);
  await expect(page.locator("#board rect[data-square]")).toHaveCount(64);
  await expect(page.locator("body")).toHaveAttribute("data-engine", "ready", { timeout: 20_000 });
}

export async function choose(page, name, value) {
  await page.locator(`label:has(input[name=${name}][value=${value}])`).click();
}

export async function startGame(page, { colour = "white", level = "beginner" } = {}) {
  await choose(page, "colour", colour);
  await choose(page, "level", level);
  await page.locator("#start").click();
  await expect(page.locator("#controls")).toBeVisible();
}

// Writes a saved game into the device storage and reloads, so the game opens on it.
export async function openSaved(page, saved) {
  await openGame(page);
  await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [GAME_KEY, {
    version: 1, startFen: START_FEN, moves: [], colour: "white", level: "beginner", undoCount: 0, resigned: false, ...saved,
  }]);
  await openGame(page);
}

// The board redraws its squares when it turns or resizes, so wait until the square is drawn.
export async function centre(page, square) {
  const rect = page.locator(`#board rect[data-square=${square}]`);
  let box = null;
  await expect(async () => {
    box = await rect.boundingBox({ timeout: 1000 });
    expect(box).not.toBeNull();
  }).toPass({ timeout: 5000 });
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

export async function drag(page, from, to) {
  const a = await centre(page, from);
  const b = await centre(page, to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 8 });
  await page.mouse.up();
}

export async function tap(page, from, to) {
  const a = await centre(page, from);
  await page.mouse.click(a.x, a.y);
  const b = await centre(page, to);
  await page.mouse.click(b.x, b.y);
}

export const fen = (page) => page.locator("#board").getAttribute("data-fen");
export const boardPlacement = (page) => page.locator("#board").getAttribute("data-board");

export async function waitForPlayerTurn(page) {
  await expect(page.locator("#status")).toHaveText(/^Your move/, { timeout: 10_000 });
}

export async function saved(page) {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key)), GAME_KEY);
}

// True when exactly one legal move leads from one FEN to the other (checked with chess.js).
export function isLegalStep(before, after) {
  const chess = new Chess(before);
  return chess.moves({ verbose: true }).some((m) => {
    chess.move(m);
    const same = chess.fen() === after;
    chess.undo();
    return same;
  });
}

export function placement(fenText) {
  return fenText.split(" ")[0];
}
