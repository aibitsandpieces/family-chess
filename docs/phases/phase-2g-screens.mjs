// Phase 2g: screenshots for the report (not a test): the game screen in each board colour at 412x915
// and 360x640, the start screen with the version line, Progress (both views) and the Board colours
// screen, and a table of the board's box on every board screen at each agreed size.
// Run from the repo root: node docs/phases/phase-2g-screens.mjs
// It starts the local server on port 4192, writes saved data the same way the tests do, and saves PNG
// files and sizes.txt in docs/phases/phase-2g-screens/.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { addCard, cardFromMoment, emptyCards } from "../../public/js/practice.js";
import { MANY_TAKEN } from "../../test/browser/steady-helpers.mjs";

const PORT = 4192;
const BASE = `http://127.0.0.1:${PORT}/`;
const OUT = new URL("./phase-2g-screens/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const QUEEN_LOST = ["e2e4", "e7e5", "d1g4", "d7d5", "a2a3"];
const LOST = "2r3k1/p1q2pp1/Q3p2p/b1Np4/2nP1P2/4P1P1/5K1P/2B1N3 b - - 3 33";
const cards = addCard(emptyCards(), cardFromMoment({
  type: "unprotected", ply: 64, moveNumber: 33, fenBefore: LOST, played: "c7b6", playedPiece: "q", better: "c7c6", betterPiece: "q",
  betterScore: 50, betterOutcome: 0, points: 3, lostSquare: "c8", lostPiece: "r", attacker: "q", attackerSquare: "a6", free: false, forPieces: ["p", "p"],
}, "2026-12-01"));
let n = 0;
const g = (over) => ({ id: (0x4000 + n++).toString(16), date: "2026-12-01", level: "beginner", result: "win", onYourOwn: true, coach: true, playerMoves: 25, counts: { unprotected: 1, capture: 2, mate: 0 }, ...over });
const history = { version: 1, games: [...Array.from({ length: 10 }, (_, i) => g({ level: ["beginner", "learner"][i % 2], result: i % 3 ? "loss" : "win" })), ...Array.from({ length: 10 }, (_, i) => g({ level: ["beginner", "learner"][i % 2] }))] };
const game = (moves, over = {}) => ({ version: 1, startFen: START, moves, colour: "white", level: "beginner", undoCount: 0, resigned: false, ...over });

const server = spawn(process.execPath, ["scripts/serve.mjs"], { env: { ...process.env, PORT: String(PORT) }, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 800));
const browser = await chromium.launch();

async function pageAt(width, height) {
  const page = await browser.newPage({ viewport: { width, height }, timezoneId: "Europe/London" });
  await page.clock.setFixedTime(new Date("2026-12-14T10:00:00"));
  return page;
}
async function open(page, data) {
  await page.goto(`${BASE}licences.html`);
  await page.evaluate((d) => {
    localStorage.clear();
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, JSON.stringify(v));
  }, data);
  await page.goto(BASE);
  await page.waitForFunction(() => document.body.dataset.engine === "ready", null, { timeout: 30_000 });
}
const box = (page) => page.evaluate(() => {
  const r = document.getElementById("board").getBoundingClientRect();
  return [r.x, r.y, r.width, r.height].map((v) => Math.round(v * 10) / 10).join(",");
});

// The game screen in each colour, at the Pixel's size and a small phone's.
for (const [w, h] of [[412, 915], [360, 640]]) {
  for (const colour of ["warm", "blue", "green"]) {
    const page = await pageAt(w, h);
    await open(page, { "family-chess:game": game(MANY_TAKEN), "family-chess:board": { version: 1, colour } });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}game-${colour}-${w}x${h}.png` });
    await page.close();
  }
}

// The start screen with the version line (busiest: practice offer, suggestion, last game).
for (const [w, h] of [[412, 915], [360, 640]]) {
  const page = await pageAt(w, h);
  await open(page, {
    "family-chess:game": game(QUEEN_LOST, { resigned: true }), "family-chess:cards": cards, "family-chess:history": { version: 1, games: Array.from({ length: 10 }, () => g({})) },
    "family-chess:prefs": { colour: "white", level: "beginner" },
  });
  await page.locator("#game-back").click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}start-${w}x${h}.png` });
  // Progress, both views, and the Board colours screen
  await page.locator("#open-progress").click();
  await page.screenshot({ path: `${OUT}progress-${w}x${h}.png` });
  await page.locator("#view-switch").click();
  await page.screenshot({ path: `${OUT}progress-all-time-${w}x${h}.png` });
  await page.locator("#open-colours").click();
  await page.locator("#board-choices label:has(input[value=blue])").click();
  await page.screenshot({ path: `${OUT}board-colours-${w}x${h}.png` });
  await page.close();
}

// The board's box on every board screen, at each agreed size.
const lines = [];
for (const [w, h] of [[412, 915], [412, 811], [390, 844], [360, 740], [360, 640], [320, 568], [1280, 800], [1440, 900]]) {
  const page = await pageAt(w, h);
  const boxes = {};
  await open(page, { "family-chess:game": game(MANY_TAKEN) });
  boxes.game = await box(page);
  await page.locator("#checklist-open").click();
  boxes.checklist = await box(page);
  await open(page, { "family-chess:game": game(QUEEN_LOST, { resigned: true }) });
  await page.waitForFunction(() => document.getElementById("review").dataset.review === "ready", null, { timeout: 30_000 });
  boxes.finished = await box(page);
  await page.locator("#see-lesson").click();
  await page.locator("#lesson-next").click();
  boxes.lesson = await box(page);
  await open(page, { "family-chess:cards": cards });
  await page.locator("#practice-start").click();
  await page.waitForFunction(() => document.getElementById("practice").dataset.try === "waiting");
  boxes.card = await box(page);
  await page.locator("#practice-back").click();
  await page.locator("#open-puzzles").click();
  await page.waitForFunction(() => document.getElementById("puzzles").dataset.input === "on");
  boxes.puzzle = await box(page);
  await page.locator("#puzzles-back").click();
  await page.locator("#open-mates").click();
  await page.locator("#mates-choices button[data-drill=kr]").click();
  await page.waitForFunction(() => document.getElementById("mates").dataset.input === "on");
  boxes.mates = await box(page);
  const distinct = new Set(Object.values(boxes)).size;
  lines.push(`${w}x${h}: ${distinct === 1 ? `one box on every board screen: ${boxes.game}` : JSON.stringify(boxes)}`);
  await page.close();
}
writeFileSync(`${OUT}sizes.txt`, `${lines.join("\n")}\n`);
console.log(lines.join("\n"));
await browser.close();
server.kill();
