// Phase 2j (Version 11) criterion 1: a wrong try is taken back on the screen, not only in the board's
// model. The owner, on his Pixel (412x915, upright, tapping the piece, then the square): "If I do and
// get it wrong, it doesn't move it back when giving me another attempt or when showing me the right
// move." These tests read the pieces the board has actually drawn (its SVG), never only the data
// attributes: at the moment the words for the next try appear, the drawing must already be the
// position before the move; before the answer is played, the drawing must go back to it; and at the
// end the drawing must be the answer's position. In the lesson, on a practice card and in a mate
// line's second half; on a 412x915 touch screen with taps and on a computer with a drag.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { addCard, cardFromMoment, emptyCards } from "../../public/js/practice.js";
import { centre, drag, openSaved } from "./helpers.mjs";
import { CARDS_KEY, openWith } from "./practice-helpers.mjs";
import { QUIET, controlSearches, openMoment } from "./mate-line-helpers.mjs";

test.use({ timezoneId: "Europe/London" });

const QUEEN_LOST = ["e2e4", "e7e5", "d1g4", "d7d5", "a2a3"];
const FREE_QUEEN = "4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 1";
const placement = (fen) => fen.split(" ")[0];
const after = (fen, uci) => {
  const c = new Chess(fen);
  c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return c.fen();
};

const TOUCH = { viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2.625 };
const WAYS = [
  { name: "a 412x915 touch screen, tapping the piece, then the square", use: TOUCH, move: tapTap },
  { name: "a computer, dragging the piece", use: {}, move: (page, uci) => drag(page, uci.slice(0, 2), uci.slice(2, 4)) },
];

async function tapTap(page, uci) {
  for (const square of [uci.slice(0, 2), uci.slice(2, 4)]) {
    const p = await centre(page, square);
    await page.touchscreen.tap(p.x, p.y);
  }
}

// In the page: the placement of the pieces drawn (hidden ones are not drawn), every new drawing in
// order, and the drawing at each moment the feedback's words change. Changed after the Phase 2j fresh
// review: a piece is placed where it really is on the screen (its group's screen position, against
// the squares' rectangles), never by its data-square, which the board changes only when a move's
// animation ends; a piece fading in or out, or off every square, never matches a position.
const DRAWN = () => {
    window.__drawn = () => {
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
        const size = squares[0][1];
        const x = m.e + size.width / 2;
        const y = m.f + size.height / 2;
        const hit = squares.find(([, r]) => x >= r.left && x < r.right && y >= r.top && y < r.bottom);
        if (!hit) {
          off += letter;
          continue;
        }
        const sq = hit[0];
        grid[8 - Number(sq[1])]["abcdefgh".indexOf(sq[0])] += letter;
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
    };
};
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
  await page.addInitScript(DRAWN);
});
async function watch(page, feedbackSelector) {
  await page.evaluate((sel) => {
    window.__seq = [window.__drawn()];
    window.__words = [];
    const record = () => {
      const d = window.__drawn();
      if (window.__seq.at(-1) !== d) window.__seq.push(d);
    };
    new MutationObserver(record).observe(document.querySelector("#board .pieces"), { childList: true, subtree: true, attributes: true, attributeFilter: ["visibility", "transform", "style"] });
    // a piece moved by the board's animation changes only its transform, which the observer may not
    // be told of, so the drawing is also read every frame
    const frame = () => {
      record();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    const el = document.querySelector(sel);
    new MutationObserver(() => window.__words.push([el.textContent, window.__drawn()])).observe(el, { childList: true, characterData: true, subtree: true });
  }, feedbackSelector);
}
const drawn = (page) => page.evaluate(() => window.__drawn());
const seq = (page) => page.evaluate(() => window.__seq);
// the drawing at the moment the words first became `text`
async function drawnWhenSaid(page, text) {
  await expect.poll(() => page.evaluate((t) => window.__words.some(([w]) => w === t), text)).toBe(true);
  return page.evaluate((t) => window.__words.find(([w]) => w === t)[1], text);
}
// a, then b, then c, in that order, among the drawings
function inOrder(list, ...wanted) {
  let at = -1;
  for (const w of wanted) {
    at = list.indexOf(w, at + 1);
    if (at < 0) return false;
  }
  return true;
}

for (const way of WAYS) {
  test.describe(way.name, () => {
    test.use(way.use);

    test(`2j C1 lesson: after a wrong try the board has gone back when the second try is asked for, and goes back again before the answer is played (${way.name})`, async ({ page }) => {
      await openSaved(page, { moves: QUEEN_LOST, resigned: true });
      await expect(page.locator("#review")).toHaveAttribute("data-review", "ready", { timeout: 30_000 });
      await page.locator("#see-lesson").click();
      await page.locator("#lesson-next").click();
      await expect(page.locator("#review")).toHaveAttribute("data-try", "waiting");
      const fen = await page.locator("#review").getAttribute("data-fen");
      const better = await page.locator("#review").getAttribute("data-better");
      await expect.poll(() => drawn(page)).toBe(placement(fen));
      await watch(page, "#try-feedback");
      // first wrong try: the same mistake again
      await way.move(page, "a2a3");
      expect(await drawnWhenSaid(page, "Not quite. Have one more go.")).toBe(placement(fen));
      await expect(page.locator("#review")).toHaveAttribute("data-try", "waiting");
      expect(await drawn(page)).toBe(placement(fen));
      await expect(page.locator("#board")).toHaveAttribute("data-board", placement(fen));
      // second wrong try: the board goes back first, then the better move is played
      await way.move(page, "h2h3");
      await expect(page.locator("#review")).toHaveAttribute("data-try", "answer", { timeout: 15_000 });
      await expect.poll(() => drawn(page)).toBe(placement(after(fen, better)));
      expect(inOrder(await seq(page), placement(after(fen, "a2a3")), placement(fen), placement(after(fen, "h2h3")), placement(fen), placement(after(fen, better)))).toBe(true);
      await expect(page.locator("#board")).toHaveAttribute("data-board", placement(after(fen, better)));
    });

    test(`2j C1 lesson: Show me after a wrong try plays the answer from the position before the move (${way.name})`, async ({ page }) => {
      await openSaved(page, { moves: QUEEN_LOST, resigned: true });
      await expect(page.locator("#review")).toHaveAttribute("data-review", "ready", { timeout: 30_000 });
      await page.locator("#see-lesson").click();
      await page.locator("#lesson-next").click();
      await expect(page.locator("#review")).toHaveAttribute("data-try", "waiting");
      const fen = await page.locator("#review").getAttribute("data-fen");
      const better = await page.locator("#review").getAttribute("data-better");
      await watch(page, "#try-feedback");
      await way.move(page, "e4d5"); // a wrong try that takes a piece
      expect(await drawnWhenSaid(page, "Not quite. Have one more go.")).toBe(placement(fen));
      await page.locator("#lesson-show-me").click();
      await expect(page.locator("#review")).toHaveAttribute("data-try", "revealed");
      await expect.poll(() => drawn(page)).toBe(placement(after(fen, better)));
      expect(inOrder(await seq(page), placement(after(fen, "e4d5")), placement(fen), placement(after(fen, better)))).toBe(true);
    });

    test(`2j C1 practice card: after a wrong try the board has gone back when the second try is asked for, and before the answer (${way.name})`, async ({ page }) => {
      const moment = {
        type: "capture", ply: 20, moveNumber: 11, fenBefore: FREE_QUEEN, played: "e1f1", playedPiece: "k", better: "d2d5", betterPiece: "r",
        betterScore: 900, betterOutcome: 9, points: 9, captured: "q", free: true,
      };
      await openWith(page, { [CARDS_KEY]: addCard(emptyCards(), cardFromMoment(moment, "2026-12-08")) });
      await page.locator("#practice-start").click();
      await expect(page.locator("#practice")).toHaveAttribute("data-try", "waiting");
      await expect.poll(() => drawn(page)).toBe(placement(FREE_QUEEN));
      await watch(page, "#practice-feedback");
      await way.move(page, "e1f1");
      expect(await drawnWhenSaid(page, "Not quite. Have one more go.")).toBe(placement(FREE_QUEEN));
      await expect(page.locator("#board")).toHaveAttribute("data-board", placement(FREE_QUEEN));
      await way.move(page, "d2d1");
      await expect(page.locator("#practice")).toHaveAttribute("data-try", "answer", { timeout: 15_000 });
      await expect.poll(() => drawn(page)).toBe(placement(after(FREE_QUEEN, "d2d5")));
      expect(inOrder(await seq(page), placement(after(FREE_QUEEN, "e1f1")), placement(FREE_QUEEN), placement(after(FREE_QUEEN, "d2d1")), placement(FREE_QUEEN), placement(after(FREE_QUEEN, "d2d5")))).toBe(true);
    });

    test(`2j C1 mate line: after a wrong try at the checkmate the board has gone back when the next try is asked for, and before the checkmate is shown (${way.name})`, async ({ page }) => {
      await openMoment(page, QUIET);
      await way.move(page, QUIET.better);
      await expect(page.locator("#review")).toHaveAttribute("data-mate-state", "waiting", { timeout: 15_000 });
      const reply = await page.locator("#review").getAttribute("data-defence");
      const afterReply = after(after(QUIET.fen, QUIET.better), reply);
      await expect.poll(() => drawn(page)).toBe(placement(afterReply));
      await watch(page, "#try-feedback");
      await way.move(page, "h1h2");
      expect(await drawnWhenSaid(page, "That is not checkmate. Have one more go.")).toBe(placement(afterReply));
      await way.move(page, "h1h3");
      await expect(page.locator("#review")).toHaveAttribute("data-mate-state", "answer");
      const mate = await page.locator("#review").getAttribute("data-mate");
      await expect.poll(() => drawn(page)).toBe(placement(after(afterReply, mate)));
      expect(inOrder(await seq(page), placement(after(afterReply, "h1h2")), placement(afterReply), placement(after(afterReply, "h1h3")), placement(afterReply), placement(after(afterReply, mate)))).toBe(true);
    });
  });
}

test("2j C1 lesson: when a try cannot be checked (the engine stops answering), the try is taken back before the answer's arrows are drawn", async ({ page }) => {
  test.setTimeout(60_000);
  await controlSearches(page, false);
  await openSaved(page, { moves: QUEEN_LOST, resigned: true });
  await expect(page.locator("#review")).toHaveAttribute("data-review", "ready", { timeout: 30_000 });
  await page.locator("#see-lesson").click();
  await page.locator("#lesson-next").click();
  await expect(page.locator("#review")).toHaveAttribute("data-try", "waiting");
  const fen = await page.locator("#review").getAttribute("data-fen");
  await watch(page, "#try-feedback");
  await page.evaluate(() => (window.__holdGo = true));
  await drag(page, "h2", "h3");
  await expect(page.locator("#review")).toHaveAttribute("data-try", "failed", { timeout: 30_000 });
  await expect(page.locator(".arrow-success")).toHaveCount(1);
  expect(await drawn(page)).toBe(placement(fen));
  await expect(page.locator("#board")).toHaveAttribute("data-board", placement(fen));
});

// After the Phase 2j fresh review: the reviewer's forced case. The board moves a piece by its
// transform and changes its data-square only when the animation ends; here the animation of the
// tapped wrong try never ends (the vendored animation file is served with one line added, for this
// test only: once the page sets window.__stick, the next animation that takes time stops before its
// end and the board's queue never draws again). The pawn is then drawn on a3 while it still says a2,
// so a guard that read data-square saw nothing wrong. The board must be back where it was when the
// words for the next try appear, and stay there.
test("2j C1 lesson (fresh review): a tapped wrong try whose animation never ends is still taken back on the screen when the next try is asked for", async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 412, height: 915 });
  const file = new URL("../../public/vendor/cm-chessboard@8.15.8/src/view/PositionAnimationsQueue.js", import.meta.url);
  const needle = "            cancelAnimationFrame(this.frameHandle)\n";
  const source = readFileSync(file, "utf8");
  expect(source.split(needle).length).toBe(2);
  const body = source.replace(needle, `${needle}            if (window.__stick && this.duration > 0) { window.__stick = false; window.__stuck = true; return }\n`);
  await page.route("**/cm-chessboard@8.15.8/src/view/PositionAnimationsQueue.js", (route) => route.fulfill({ body, contentType: "text/javascript" }));
  await openSaved(page, { moves: QUEEN_LOST, resigned: true });
  await expect(page.locator("#review")).toHaveAttribute("data-review", "ready", { timeout: 30_000 });
  await page.locator("#see-lesson").click();
  await page.locator("#lesson-next").click();
  await expect(page.locator("#review")).toHaveAttribute("data-try", "waiting");
  const fen = await page.locator("#review").getAttribute("data-fen");
  await expect.poll(() => drawn(page)).toBe(placement(fen));
  await watch(page, "#try-feedback");
  await page.evaluate(() => (window.__stick = true));
  // tapping the piece, then the square: the board animates this move itself
  for (const square of ["a2", "a3"]) {
    const p = await centre(page, square);
    await page.mouse.click(p.x, p.y);
  }
  expect(await drawnWhenSaid(page, "Not quite. Have one more go.")).toBe(placement(fen));
  expect(await page.evaluate(() => window.__stuck)).toBe(true);
  await page.waitForTimeout(2500);
  expect(await drawn(page)).toBe(placement(fen));
  await expect(page.locator("#board")).toHaveAttribute("data-board", placement(fen));
});

// After the Phase 2j fresh review: an answer still on its way for a moment that has gone is never set
// over the next moment. Show me starts the answer (the board back, then the better move played);
// Next, pressed in the same moment, opens the next moment; the answer's later steps must set nothing.
test("2j C1 lesson (fresh review): Show me, then Next at once: the next moment's position stays on the board", async ({ page }) => {
  test.setTimeout(60_000);
  await openSaved(page, { moves: QUEEN_LOST, resigned: true });
  await expect(page.locator("#review")).toHaveAttribute("data-review", "ready", { timeout: 30_000 });
  await page.locator("#see-lesson").click();
  await page.locator("#lesson-next").click();
  await expect(page.locator("#review")).toHaveAttribute("data-try", "waiting");
  await drag(page, "a2", "a3");
  await expect(page.locator("#lesson-show-me")).toBeVisible({ timeout: 15_000 });
  await expect(page.locator("#review")).toHaveAttribute("data-try", "waiting");
  expect(Number(await page.locator("#review").getAttribute("data-moments"))).toBeGreaterThanOrEqual(2);
  await page.evaluate(() => {
    document.querySelector("#lesson-show-me").click();
    document.querySelector("#lesson-next").click();
  });
  await expect(page.locator("#lesson-heading")).toHaveText(/^Moment 2 of /);
  const next = await page.locator("#review").getAttribute("data-fen");
  await page.waitForTimeout(2500);
  await expect(page.locator("#review")).toHaveAttribute("data-fen", next);
  expect(await drawn(page)).toBe(placement(next));
  await expect(page.locator("#board")).toHaveAttribute("data-board", placement(next));
  await expect(page.locator("#review")).toHaveAttribute("data-try", "waiting");
});

// After the Phase 2j re-check: the same forced case with a drag. The board draws a piece being dragged
// as its own picture on the page (outside its pieces) and takes it away only once the move has been
// drawn; with its drawing stuck, the picture of the second wrong try stayed where the player let go.
// When the guard draws the board again because it did not finish in time, that picture goes too.
test("2j C1 lesson (re-check): a dragged wrong try leaves no picture of the piece behind when the board's drawing is stuck", async ({ page }) => {
  test.setTimeout(60_000);
  const file = new URL("../../public/vendor/cm-chessboard@8.15.8/src/view/PositionAnimationsQueue.js", import.meta.url);
  const needle = "            cancelAnimationFrame(this.frameHandle)\n";
  const source = readFileSync(file, "utf8");
  expect(source.split(needle).length).toBe(2);
  const body = source.replace(needle, `${needle}            if (window.__stick && this.duration > 0) { window.__stick = false; window.__stuck = true; return }\n`);
  await page.route("**/cm-chessboard@8.15.8/src/view/PositionAnimationsQueue.js", (route) => route.fulfill({ body, contentType: "text/javascript" }));
  await openSaved(page, { moves: QUEEN_LOST, resigned: true });
  await expect(page.locator("#review")).toHaveAttribute("data-review", "ready", { timeout: 30_000 });
  await page.locator("#see-lesson").click();
  await page.locator("#lesson-next").click();
  await expect(page.locator("#review")).toHaveAttribute("data-try", "waiting");
  const fen = await page.locator("#review").getAttribute("data-fen");
  const better = await page.locator("#review").getAttribute("data-better");
  await expect.poll(() => drawn(page)).toBe(placement(fen));
  const ghosts = page.locator(".cm-chessboard-draggable-piece");
  // the first wrong try: its glide back is the animation that never ends
  await page.evaluate(() => (window.__stick = true));
  await drag(page, "a2", "a3");
  await expect(page.locator("#try-feedback")).toHaveText("Not quite. Have one more go.", { timeout: 15_000 });
  expect(await page.evaluate(() => window.__stuck)).toBe(true);
  expect(await drawn(page)).toBe(placement(fen));
  // the second: the board never draws its move, so its dragged picture is left where it was let go
  await drag(page, "h2", "h3");
  await expect(page.locator("#review")).toHaveAttribute("data-try", "answer", { timeout: 15_000 });
  await expect.poll(() => drawn(page), { timeout: 10_000 }).toBe(placement(after(fen, better)));
  await expect(ghosts).toHaveCount(0);
  await page.waitForTimeout(1500);
  await expect(ghosts).toHaveCount(0);
  expect(await drawn(page)).toBe(placement(after(fen, better)));
});
