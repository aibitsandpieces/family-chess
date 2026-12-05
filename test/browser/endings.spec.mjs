import { test, expect } from "@playwright/test";
import { drag, fen, openSaved } from "./helpers.mjs";

const CASES = [
  { name: "checkmate", startFen: "k7/8/1K6/8/8/8/8/7Q w - - 0 1", move: ["h1", "h8"], text: "You win by checkmate.", outcome: "win" },
  { name: "stalemate", startFen: "k7/8/1K6/8/8/8/8/2Q5 w - - 0 1", move: ["c1", "c7"], text: "Draw by stalemate.", outcome: "draw" },
  { name: "insufficient", startFen: "k7/8/8/8/8/8/1n6/K1B5 w - - 0 1", move: ["a1", "b2"], text: "Draw by insufficient material.", outcome: "draw" },
  { name: "fifty", startFen: "k7/8/8/8/8/8/8/K6R w - - 99 80", move: ["h1", "h2"], text: "Draw by the fifty-move rule.", outcome: "draw" },
  {
    name: "threefold", colour: "black", moves: ["g1f3", "g8f6", "f3g1", "f6g8", "g1f3", "g8f6", "f3g1"],
    move: ["f6", "g8"], text: "Draw by threefold repetition.", outcome: "draw",
  },
];

for (const c of CASES) {
  test(`C5 the game stops and shows the result and reason: ${c.name}`, async ({ page }) => {
    const savedGame = { moves: c.moves ?? [], colour: c.colour ?? "white" };
    if (c.startFen) savedGame.startFen = c.startFen;
    await openSaved(page, savedGame);
    await expect(page.locator("#status")).toHaveText(/^Your move/);
    await drag(page, ...c.move);
    await expect(page.locator("#status")).toHaveText(c.text);
    await expect(page.locator("#status")).toHaveAttribute("data-reason", c.name);
    await expect(page.locator("#status")).toHaveAttribute("data-outcome", c.outcome);
    await expect(page.locator("#undo")).toBeDisabled();
    await expect(page.locator("#resign")).toBeDisabled();
    // the game has stopped: no more moves are taken, and the computer does not move
    const final = await fen(page);
    const piece = await page.locator("#board .pieces g[data-piece^=" + (c.colour === "black" ? "b" : "w") + "]").first().getAttribute("data-square");
    const target = piece[1] === "1" ? piece[0] + "2" : piece[0] + "7";
    await drag(page, piece, target);
    await page.waitForTimeout(1200);
    expect(await fen(page)).toBe(final);
  });
}

test("C5 a lost game shows that the computer won and why", async ({ page }) => {
  await openSaved(page, { moves: ["f2f3", "e7e5", "g2g4", "d8h4"] });
  await expect(page.locator("#status")).toHaveText("The computer wins by checkmate.");
  await expect(page.locator("#status")).toHaveAttribute("data-outcome", "loss");
});
