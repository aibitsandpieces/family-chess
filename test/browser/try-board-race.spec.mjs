// Phase 2j (Version 11), found by CI on pull request #11: a move made straight after the lesson's
// "Try again" (or straight after a moment opens) was lost. The board's input was switched on at once,
// but the position the try is judged on was only set in the board's model one task later, so a press
// that the browser handled first (input comes before timers in Chrome) found the wrong position on
// the board and nothing happened: the try stayed "waiting". These tests hold the page's timers (with
// Playwright's clock, paused) from just before the button is pressed until the move has been made,
// so the press always comes before any timer, as it did on the runner. The move must still count.
import { test, expect } from "@playwright/test";
import { centre, drag, openSaved } from "./helpers.mjs";

test.use({ timezoneId: "Europe/London" });

const QUEEN_LOST = ["e2e4", "e7e5", "d1g4", "d7d5", "a2a3"];
const TOUCH = { viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2.625 };
const WAYS = [
  { name: "a 412x915 touch screen, tapping the piece, then the square", use: TOUCH, move: tapTap },
  { name: "a computer, dragging the piece", use: {}, move: (page, uci) => drag(page, uci.slice(0, 2), uci.slice(2, 4)) },
];
const review = (page) => page.locator("#review");
// The placement of the pieces the board has drawn, where they really are on the screen (hidden ones
// are not drawn; two on one square, a faded piece or one off the board never match a position).
const drawn = (page) => page.evaluate(() => {
  const squares = [...document.querySelectorAll("#board rect[data-square]")].map((r) => [r.dataset.square, r.getBoundingClientRect()]);
  const grid = Array.from({ length: 8 }, () => Array(8).fill(""));
  let off = "";
  for (const g of document.querySelectorAll("#board .pieces > g[data-piece]")) {
    if (g.getAttribute("visibility") === "hidden") continue;
    const p = g.dataset.piece;
    let letter = p[0] === "w" ? p[1].toUpperCase() : p[1];
    if (g.style.opacity !== "" && Number(g.style.opacity) <= 0) continue;
    if (g.style.opacity !== "" && Number(g.style.opacity) < 1) letter = `~${letter}`;
    const m = g.getScreenCTM();
    const x = m.e + squares[0][1].width / 2;
    const y = m.f + squares[0][1].height / 2;
    const hit = squares.find(([, r]) => x >= r.left && x < r.right && y >= r.top && y < r.bottom);
    if (!hit) {
      off += letter;
      continue;
    }
    grid[8 - Number(hit[0][1])]["abcdefgh".indexOf(hit[0][0])] += letter;
  }
  return grid.map((row) => {
    let out = "";
    let n = 0;
    for (const c of row) {
      if (!c) n++;
      else {
        out += (n || "") + (c.length === 1 ? c : `(${c})`);
        n = 0;
      }
    }
    return out + (n || "");
  }).join("/") + (off ? ` off ${off}` : "");
});
const placement = (fen) => fen.split(" ")[0];

async function tapTap(page, uci) {
  for (const square of [uci.slice(0, 2), uci.slice(2, 4)]) {
    const p = await centre(page, square);
    await page.touchscreen.tap(p.x, p.y);
  }
}

// Presses the button (a real tap or click at its centre, not a script click), then makes the move at
// once, with the page's timers held from before the press until the move is made.
async function pressThenMove(page, way, button, uci) {
  const box = await page.locator(button).boundingBox();
  // pause just ahead of the page's clock (it runs on meanwhile, so try again further ahead if passed)
  for (let ahead = 50; ; ahead *= 2) {
    const now = await page.evaluate(() => Date.now());
    try {
      await page.clock.pauseAt(now + ahead);
      break;
    } catch (error) {
      if (ahead >= 1600 || !/past/.test(String(error))) throw error;
    }
  }
  if (way.use.hasTouch) await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  else await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await way.move(page, uci);
  await page.clock.resume();
}

for (const way of WAYS) {
  test.describe(way.name, () => {
    test.use(way.use);

    test(`2j C1 lesson (CI fix): a try made straight after a moment opens, or straight after Try again, counts (${way.name})`, async ({ page }) => {
      test.setTimeout(60_000);
      await page.clock.install();
      await openSaved(page, { moves: QUEEN_LOST, resigned: true });
      await expect(review(page)).toHaveAttribute("data-review", "ready", { timeout: 30_000 });
      await page.locator("#see-lesson").click();
      await expect(review(page)).toHaveAttribute("data-step", "lesson");
      // the moment opens and the played move is tried again at once: a wrong try, judged as one
      await pressThenMove(page, way, "#lesson-next", "a2a3");
      await expect(review(page)).toHaveAttribute("data-played", "a2a3");
      await expect(review(page)).toHaveAttribute("data-last-try", "a2a3", { timeout: 15_000 });
      await expect(page.locator("#try-feedback")).toHaveText("Not quite. Have one more go.", { timeout: 15_000 });
      const fen = await review(page).getAttribute("data-fen");
      await expect.poll(() => drawn(page)).toBe(placement(fen));
      const better = await review(page).getAttribute("data-better");
      await page.locator("#lesson-show-me").click();
      await expect(review(page)).toHaveAttribute("data-try", "revealed", { timeout: 15_000 });
      // Try again, then the better move at once: "That's it!"
      await pressThenMove(page, way, "#try-again", better);
      await expect(review(page)).toHaveAttribute("data-try", "right", { timeout: 15_000 });
      await expect(review(page)).toHaveAttribute("data-last-try", better);
      await expect(page.locator("#try-feedback")).toHaveText("That's it!");
      // and the board shows the move made, drawn once
      const board = await page.locator("#board").getAttribute("data-board");
      await expect.poll(() => drawn(page)).toBe(board);
      expect(board).not.toBe(placement(fen));
    });
  });
}
