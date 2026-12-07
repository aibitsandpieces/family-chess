// Phase 2e: screenshots of a mate-in-two lesson moment at 390x844, before, during and after, for the
// report (not a test). Run from the repo root: node docs/phases/phase-2e-screens.mjs
// It starts the local server on port 4191, writes a finished game and its saved lesson the same way
// the tests do, and saves PNG files in docs/phases/phase-2e-screens/.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { fingerprint } from "../../public/js/review.js";
import { addCard, cardFromMoment, emptyCards } from "../../public/js/practice.js";

const PORT = Number(process.env.PORT ?? 4191);
const BASE = `http://127.0.0.1:${PORT}/`;
// SIZE (for example 320x568) and OUT may be set to look at another size; the report uses the defaults.
const [WIDTH, HEIGHT] = (process.env.SIZE ?? "390x844").split("x").map(Number);
const OUT = process.env.OUT ?? new URL("./phase-2e-screens/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const QUEEN_LOST = ["e2e4", "e7e5", "d1g4", "d7d5", "a2a3"];
// Rxc8+ Kh7, then Qh8 or Rh8 mates (Lichess puzzle 01QTc, CC0).
const FEN = "R1b3k1/4pp2/3p2p1/2pP3p/2P1PP2/2Q2B1P/5qPK/1r6 w - - 0 28";
const chess = new Chess(FEN);
const moment = {
  type: "mate", ply: 54, moveNumber: 28, fenBefore: FEN, played: "h3h4", playedPiece: "p", better: "a8c8", betterPiece: "r",
  betterScore: 9998, betterOutcome: 0, points: 100, mateIn: 2,
};
if (chess.get("a8").type !== "r") throw new Error("fixture");
const review = {
  version: 1, game: fingerprint(START, QUEEN_LOST), noMoves: false, lost: true, lesson: "mate",
  counts: { unprotected: 0, capture: 0, mate: 1, opening: 0 }, positive: null, moments: [moment],
};
const game = { version: 1, startFen: START, moves: QUEEN_LOST, colour: "white", level: "beginner", undoCount: 0, resigned: true };

const server = spawn(process.execPath, ["scripts/serve.mjs"], { env: { ...process.env, PORT: String(PORT) }, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 800));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, timezoneId: "Europe/London" });
await page.clock.setFixedTime(new Date("2026-12-10T10:00:00"));

async function open(data) {
  await page.goto(`${BASE}licences.html`);
  await page.evaluate((d) => {
    localStorage.clear();
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, JSON.stringify(v));
  }, data);
  await page.goto(BASE);
  await page.waitForSelector("body[data-engine=ready]", { timeout: 20_000 });
  await page.waitForTimeout(400);
}
async function drag(from, to) {
  const centre = async (sq) => {
    const b = await page.locator(`#board rect[data-square=${sq}]`).boundingBox();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const a = await centre(from);
  const b = await centre(to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 8 });
  await page.mouse.up();
}
const shot = async (name) => {
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}${name}.png` });
  console.log(`saved ${name}.png`);
};

try {
  await open({ "family-chess:game": game, "family-chess:review": review });
  await page.waitForSelector("#review[data-review=ready]");
  await page.click("#see-lesson");
  await page.click("#lesson-next");
  await page.waitForSelector("#review[data-try=waiting]");
  await shot("01-before-asking-for-the-first-move");
  await drag("a8", "c8");
  await page.waitForSelector("#review[data-mate-state=waiting]", { timeout: 15_000 });
  await shot("02-during-the-reply-and-now-give-checkmate");
  await drag("c3", "d4");
  await page.waitForSelector("#lesson-show-me:not([hidden])");
  await shot("03-during-a-wrong-try");
  await drag("c8", "h8");
  await page.waitForSelector("#review[data-mate-state=right]");
  await shot("04-after-the-checkmate-found");
  for (let step = 1; step <= 3; step++) {
    await page.click("#show-line");
    await page.waitForSelector(`#review[data-line-step="${step}"]`);
    await shot(`0${4 + step}-show-the-checkmate-step-${step}`);
  }
  // the same moment as a practice card
  await open({ "family-chess:cards": addCard(emptyCards(), cardFromMoment(moment, "2026-12-08")) });
  await page.click("#practice-start");
  await page.waitForSelector("#practice[data-try=waiting]");
  await page.waitForTimeout(500);
  await drag("h3", "h4");
  await page.waitForSelector("#practice-show-me:not([hidden])");
  await page.click("#practice-show-me");
  await page.waitForSelector("#practice[data-mate-state=waiting]", { timeout: 15_000 });
  await shot("08-card-now-give-checkmate");
} finally {
  await browser.close();
  server.kill();
}
