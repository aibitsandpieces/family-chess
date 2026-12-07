// Phase 2d criteria 2, 3 and C3b in the browser: the name bars' taken pieces and "+N" (en passant,
// castling, promotion, undo, reload), the board's marks (last move, legal moves of a piece picked up,
// check) and what the last move took (the card's sentence and the marked piece).
import { test, expect } from "@playwright/test";
import { centre, drag, openGame, saved, waitForPlayerTurn } from "./helpers.mjs";
import { openSavedGame } from "./look-helpers.mjs";

// White takes en passant, black castles, white promotes, black's rook takes the new queen.
const START = "4k2r/1P6/8/3pP3/8/8/8/R3K3 w Qk d6 0 1";
const MOVES = ["e5d6", "e8g8", "b7b8q", "f8b8"];
const board = (page) => page.locator("#board");
const note = (page) => page.locator("#capture-note");

test("C2 C3b bars: en passant, castling and a promotion taken back; the bars and the last capture follow undo and a reload", async ({ page }) => {
  await openSavedGame(page, { startFen: START, moves: MOVES });
  await waitForPlayerTurn(page);
  await expect(page.locator("#player-bar")).toHaveAttribute("data-taken", "p");
  await expect(page.locator("#player-bar")).toHaveAttribute("data-ahead", "1"); // rook and pawn against a rook
  await expect(page.locator("#computer-bar")).toHaveAttribute("data-taken", "q");
  await expect(page.locator("#computer-bar")).toHaveAttribute("data-ahead", "");
  await expect(page.locator("#player-taken .ahead")).toHaveText("+1");
  await expect(page.locator("#computer-taken .ahead")).toHaveCount(0);
  // C3b: the computer's rook took the queen the pawn became
  await expect(note(page)).toBeVisible();
  await expect(note(page)).toHaveText("The computer took your queen on b8.");
  await expect(note(page)).toHaveAttribute("data-by", "computer");
  await expect(board(page)).toHaveAttribute("data-last-capture", "q");
  await expect(page.locator("#computer-bar")).toHaveAttribute("data-latest", "q");
  await expect(page.locator("#computer-taken .taken-piece.latest")).toHaveCount(1);
  await expect(page.locator("#player-taken .taken-piece.latest")).toHaveCount(0);
  await expect(page.locator("#status")).toHaveText("Your move."); // the usual status as well
  await expect(board(page)).toHaveAttribute("data-last-move", "f8b8");

  await page.reload();
  await expect(page.locator("body")).toHaveAttribute("data-engine", "ready", { timeout: 20_000 });
  await expect(page.locator("#player-bar")).toHaveAttribute("data-taken", "p");
  await expect(page.locator("#player-bar")).toHaveAttribute("data-ahead", "1");
  await expect(note(page)).toHaveText("The computer took your queen on b8.");
  await expect(board(page)).toHaveAttribute("data-last-capture", "q");

  // undo takes back the promotion and the rook's capture: the last move is now black's castling
  await page.locator("#undo").click();
  await expect(board(page)).toHaveAttribute("data-last-move", "e8g8");
  await expect(page.locator("#computer-bar")).toHaveAttribute("data-taken", "");
  await expect(page.locator("#player-bar")).toHaveAttribute("data-ahead", "2");
  await expect(note(page)).toBeHidden();
  await expect(board(page)).toHaveAttribute("data-last-capture", "");
  await expect(page.locator("#computer-bar")).toHaveAttribute("data-latest", "");
  await expect(page.locator("#player-bar")).toHaveAttribute("data-latest", "");
});

test("C3b capture: the player's capture with promotion names the piece taken; a move without a capture says nothing", async ({ page }) => {
  await openSavedGame(page, { startFen: "r3k3/1P6/8/8/8/8/8/4K3 w - - 0 1" });
  await expect(note(page)).toBeHidden();
  await drag(page, "b7", "a8");
  const queen = page.locator("#board .promotion-dialog-button-group[data-piece=wq]");
  await expect(queen).toBeVisible();
  await queen.locator("rect").click();
  await expect(note(page)).toBeVisible();
  await expect(note(page)).toHaveText("You took the computer's rook on a8.");
  await expect(note(page)).toHaveAttribute("data-by", "player");
  await expect(board(page)).toHaveAttribute("data-last-capture", "r");
  await expect(page.locator("#player-bar")).toHaveAttribute("data-latest", "r");
  expect((await saved(page)).moves[0]).toBe("b7a8q");
  // the computer's reply (its king, alone and in check, cannot reach the queen) takes nothing, so the
  // sentence goes: it describes the last move only
  await waitForPlayerTurn(page);
  await expect(board(page)).toHaveAttribute("data-last-capture", "");
  await expect(note(page)).toBeHidden();
  await expect(page.locator("#player-bar")).toHaveAttribute("data-latest", "");
  await expect(page.locator("#player-bar")).toHaveAttribute("data-taken", "r");
});

test("C3b capture: en passant by the computer names the pawn and the square it stood on", async ({ page }) => {
  // the player (black) played d7d5 and the computer (white) took en passant
  await openSavedGame(page, { startFen: "4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1", colour: "black", moves: ["d7d5", "e5d6"] });
  await expect(note(page)).toBeVisible();
  await expect(note(page)).toHaveText("The computer took your pawn on d5.");
  await expect(board(page)).toHaveAttribute("data-last-capture", "p");
});

test("C3 marks: the last move, the legal moves of a piece picked up, and check, following undo", async ({ page }) => {
  await openSavedGame(page, { startFen: "4k3/7p/8/8/8/8/3q4/4K3 w - - 0 1" }); // white is in check
  await expect(board(page)).toHaveAttribute("data-in-check", "e1");
  await expect(page.locator("#board .fc-check")).toHaveCount(1);
  await expect(board(page)).toHaveAttribute("data-last-move", "");
  await expect(page.locator("#board .fc-last")).toHaveCount(0);
  // pick up the king: its legal moves are marked, with a ring for the capture
  const e1 = await centre(page, "e1");
  await page.mouse.click(e1.x, e1.y);
  await expect(board(page)).toHaveAttribute("data-legal", /d2/);
  const legal = (await board(page).getAttribute("data-legal")).split(",");
  await expect(page.locator("#board .fc-ring")).toHaveCount(1);
  await expect(page.locator("#board .fc-ring[data-mark=d2]")).toHaveCount(1);
  await expect(page.locator("#board .fc-dot")).toHaveCount(legal.length - 1);
  // the king takes the queen: the check mark goes, the last move is marked
  const d2 = await centre(page, "d2");
  await page.mouse.click(d2.x, d2.y);
  await expect(board(page)).toHaveAttribute("data-in-check", "");
  await expect(board(page)).toHaveAttribute("data-legal", "");
  await waitForPlayerTurn(page);
  const reply = (await saved(page)).moves[1];
  await expect(board(page)).toHaveAttribute("data-last-move", reply.slice(0, 4));
  await expect(page.locator("#board .fc-last")).toHaveCount(2);
  await expect(page.locator(`#board .fc-last[data-mark=${reply.slice(2, 4)}]`)).toHaveCount(1);
  // undo: back to the start, in check, with no last move
  await page.locator("#undo").click();
  await expect(board(page)).toHaveAttribute("data-last-move", "");
  await expect(board(page)).toHaveAttribute("data-in-check", "e1");
  await expect(page.locator("#board .fc-last")).toHaveCount(0);
});

test("C3 marks: in a new game the computer's first move is marked; the marks never use the coach's marker classes", async ({ page }) => {
  await openGame(page);
  await page.locator("label:has(input[name=colour][value=black])").click();
  await page.locator("#start").click();
  await waitForPlayerTurn(page);
  const first = (await saved(page)).moves[0];
  await expect(board(page)).toHaveAttribute("data-last-move", first);
  await expect(page.locator("#board .marker")).toHaveCount(0);
  await expect(page.locator("#board .fc-highlights .fc-last")).toHaveCount(2);
});
