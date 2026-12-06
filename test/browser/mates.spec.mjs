// Phase 2c criterion 4: checkmate practice in the browser. White's moves come from the engine in
// the test (Node, the same engine file), so the drill is won by correct play; the game's own
// engine defends.
import { test, expect } from "@playwright/test";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { DRILLS, wouldStalemate } from "../../public/js/mates.js";
import { uciOf } from "../../public/js/patterns.js";
import { searchLevel } from "../../public/js/review.js";
import { createNodeEngine } from "../engine/node-engine.mjs";
import { drag } from "./helpers.mjs";
import { DRILLS_KEY, openWith, stored } from "./practice-helpers.mjs";

const box = (page) => page.locator("#mates");

async function bestWhite(engine, fen) {
  await engine.newGame();
  const r = await engine.search(fen, searchLevel(1, 150));
  return (r.lines.find((l) => l.multipv === 1) ?? r.lines[0]).move;
}

// A move that boxes the king in: the fewest king moves after it, never stalemate, never mate,
// never a piece the king can take. Used first, to reach a position where a stalemate move exists.
function boxMove(fen) {
  let best = null;
  for (const m of new Chess(fen).moves({ verbose: true })) {
    const uci = uciOf(m);
    const after = new Chess(fen);
    after.move(m);
    if (after.isGameOver()) continue;
    const replies = after.moves({ verbose: true });
    if (replies.some((r) => r.captured)) continue;
    if (!best || replies.length < best.n) best = { uci, n: replies.length };
  }
  return best.uci;
}

async function waitForMyMove(page) {
  await expect(box(page)).toHaveAttribute("data-state", /playing|won|stalemate|nomate|draw/, { timeout: 10_000 });
  await expect(box(page)).not.toHaveAttribute("data-state", "thinking");
}

test("C4 mates: the three kinds are offered by name, never called drills, each with its method", async ({ page }) => {
  await openWith(page);
  await page.locator("#open-mates").click();
  await expect(box(page)).toHaveAttribute("data-state", "choose");
  await expect(page.locator("#mates-heading")).toHaveText("Checkmate practice");
  await expect(page.locator("#mates-choices button > span:first-child")).toHaveText(["Queen and king", "Rook and king", "Two rooks"]);
  await expect(page.locator("#mates-choices .done-mark")).toHaveCount(3);
  for (const mark of await page.locator("#mates-choices .done-mark").all()) await expect(mark).toBeHidden();
  expect((await page.locator("body").innerText()).toLowerCase()).not.toContain("drill");
  await page.locator("#mates-choices button[data-drill=kr]").click();
  await expect(box(page)).toHaveAttribute("data-state", "playing");
  await expect(box(page)).toHaveAttribute("data-start", DRILLS.kr[0]);
  await expect(page.locator("#mates-text")).toContainText("Use your rook to cut the king off");
  await expect(page.locator("#mates-feedback")).toHaveText("Your move.");
  // the next time, the next start position
  await page.locator("#mates-back").click();
  await page.locator("#mates-choices button[data-drill=kr]").click();
  await expect(box(page)).toHaveAttribute("data-start", DRILLS.kr[1]);
  expect((await stored(page, DRILLS_KEY)).next.kr).toBe(2);
});

test("C4 mates: the engine defends with a legal king move after each of the player's moves", async ({ page }) => {
  await openWith(page);
  await page.locator("#open-mates").click();
  await page.locator("#mates-choices button[data-drill=kq]").click();
  await expect(box(page)).toHaveAttribute("data-input", "on");
  await drag(page, "d1", "d3");
  await expect(box(page)).toHaveAttribute("data-state", "thinking");
  await expect(page.locator("#mates-feedback")).toHaveText("The king is thinking.");
  await waitForMyMove(page);
  const fenNow = await box(page).getAttribute("data-fen");
  const before = new Chess(DRILLS.kq[0]);
  before.move("Qd3");
  const reply = await box(page).getAttribute("data-last-reply");
  expect(before.moves({ verbose: true }).map(uciOf)).toContain(reply);
  before.move({ from: reply.slice(0, 2), to: reply.slice(2, 4) });
  expect(fenNow).toBe(before.fen());
  // take back: the king's reply and the player's move
  await page.locator("#mates-take-back").click();
  await expect(box(page)).toHaveAttribute("data-fen", new Chess(DRILLS.kq[0]).fen());
});

test("C4 mates: queen and king is won by correct play; a stalemate move is warned before it is played, and stalemate is never a win", async ({ page }) => {
  test.setTimeout(180_000);
  const engine = await createNodeEngine();
  try {
    await openWith(page);
    await page.locator("#open-mates").click();
    await page.locator("#mates-choices button[data-drill=kq]").click();
    let warned = false;
    let playedStalemate = false;
    for (let i = 0; i < 60; i++) {
      await waitForMyMove(page);
      const state = await box(page).getAttribute("data-state");
      if (state === "won") break;
      if (state === "stalemate") {
        // stalemate is not a win: take it back and play on
        await expect(page.locator("#mates-feedback")).toHaveText("Stalemate. The king cannot move but is not in check, so it is a draw. Try again.");
        expect((await stored(page, DRILLS_KEY)).won.kq).toBe(0);
        await page.locator("#mates-take-back").click();
        continue;
      }
      expect(state).toBe("playing");
      await expect(box(page)).toHaveAttribute("data-input", "on");
      const fenNow = await box(page).getAttribute("data-fen");
      const stalemateMove = new Chess(fenNow).moves({ verbose: true }).map(uciOf).find((m) => wouldStalemate(fenNow, m));
      if (stalemateMove && !warned) {
        warned = true;
        await drag(page, stalemateMove.slice(0, 2), stalemateMove.slice(2, 4));
        await expect(box(page)).toHaveAttribute("data-state", "warning");
        await expect(page.locator("#mates-feedback")).toHaveText("Careful! After that move the king could not move, but it would not be in check. That is stalemate, and stalemate is a draw.");
        await expect(box(page)).toHaveAttribute("data-fen", fenNow); // not played
        await expect(page.locator("#mates-another")).toHaveText("Choose another move");
        await page.locator("#mates-another").click();
        await expect(box(page)).toHaveAttribute("data-state", "playing");
        await expect(box(page)).toHaveAttribute("data-fen", fenNow);
        continue;
      }
      if (stalemateMove && warned && !playedStalemate) {
        playedStalemate = true;
        await drag(page, stalemateMove.slice(0, 2), stalemateMove.slice(2, 4));
        await expect(box(page)).toHaveAttribute("data-state", "warning");
        await page.locator("#mates-anyway").click();
        await expect(box(page)).toHaveAttribute("data-state", "stalemate");
        continue;
      }
      const move = playedStalemate ? await bestWhite(engine, fenNow) : boxMove(fenNow);
      expect(wouldStalemate(fenNow, move)).toBe(false);
      await drag(page, move.slice(0, 2), move.slice(2, 4));
      await expect(box(page)).not.toHaveAttribute("data-fen", fenNow);
    }
    await expect(box(page)).toHaveAttribute("data-state", "won");
    await expect(page.locator("#mates-feedback")).toHaveText("Checkmate! You did it.");
    expect(new Chess(await box(page).getAttribute("data-fen")).isCheckmate()).toBe(true);
    expect(warned).toBe(true);
    expect(playedStalemate).toBe(true);
    expect((await stored(page, DRILLS_KEY)).won.kq).toBe(1);
    await page.locator("#mates-back").click();
    await expect(page.locator("#mates-choices button[data-drill=kq] .done-mark")).toBeVisible();
    await expect(page.locator("#mates-choices button[data-drill=kq] .done-mark")).toHaveText(" (Done)");
    await expect(page.locator("#mates-choices button[data-drill=kr] .done-mark")).toBeHidden();
  } finally {
    engine.terminate();
  }
});
