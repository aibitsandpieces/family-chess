// Phase 2d: screenshots of every screen at 390x844, for the report (not a test).
// Run from the repo root: node docs/phases/phase-2d-screens.mjs
// It starts the local server on port 4190, writes saved data the same way the tests do, and saves
// PNG files in docs/phases/phase-2d-screens/.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";
import { addCard, cardFromMoment, emptyCards } from "../../public/js/practice.js";

const PORT = 4190;
const BASE = `http://127.0.0.1:${PORT}/`;
const OUT = new URL("./phase-2d-screens/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const LONG_OPENING = ["d2d4", "d7d5", "c1f4", "c7c5", "e2e4", "d5e4", "d4c5", "e7e5", "f4e5", "g8f6"];
const QUEEN_LOST = ["e2e4", "e7e5", "d1g4", "d7d5", "a2a3"];
const LOST = "2r3k1/p1q2pp1/Q3p2p/b1Np4/2nP1P2/4P1P1/5K1P/2B1N3 b - - 3 33";
const cards = addCard(emptyCards(), cardFromMoment({
  type: "unprotected", ply: 64, moveNumber: 33, fenBefore: LOST, played: "c7b6", playedPiece: "q", better: "c7c6", betterPiece: "q",
  betterScore: 50, betterOutcome: 0, points: 3, lostSquare: "c8", lostPiece: "r", attacker: "q", attackerSquare: "a6", free: false, forPieces: ["p", "p"],
}, "2026-12-01"));
let n = 0;
const g = (over) => ({ id: (0x4000 + n++).toString(16), date: "2026-12-01", level: "beginner", result: "win", onYourOwn: true, coach: true, playerMoves: 25, counts: { unprotected: 1, capture: 2, mate: 0 }, ...over });
const history = { version: 1, games: [...Array.from({ length: 10 }, (_, i) => g({ level: ["beginner", "learner"][i % 2], result: i % 3 ? "loss" : "win" })), ...Array.from({ length: 10 }, (_, i) => g({ level: ["beginner", "learner"][i % 2], counts: { unprotected: i % 2, capture: 1, mate: 0 } }))] };
const coach = (moves) => ({
  on: true, features: { hints: true, warning: true, reminder: true, nudge: true }, budgets: { hints: 5, warnings: 3, nudges: 2 },
  counts: { hints: 0, nothingFound: 0, warnings: 0, takeBacks: 0, nudges: 0, reminders: 0, checks: 0 }, moveTimes: moves.map(() => null),
  lastReminder: -1, remindNext: false, hintPly: -1, nudgedPly: -1,
});
const game = (moves, over = {}) => ({ version: 2, startFen: START, moves, colour: "white", level: "beginner", undoCount: 0, resigned: false, coach: coach(moves), ...over });

const server = spawn(process.execPath, ["scripts/serve.mjs"], { env: { ...process.env, PORT: String(PORT) }, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 800));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, timezoneId: "Europe/London" });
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
const shot = async (name) => {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}${name}.png` });
  console.log(`saved ${name}.png`);
};
const square = async (sq) => {
  const b = await page.locator(`#board rect[data-square=${sq}]`).boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};

try {
  await open({ "family-chess:cards": cards, "family-chess:history": history, "family-chess:game": game(QUEEN_LOST, { resigned: true }) });
  await page.locator("#game-back").click();
  await shot("01-start-screen");
  await open({ "family-chess:game": game(LONG_OPENING) });
  await shot("02-game");
  const e = await square("e5");
  await page.mouse.click(e.x, e.y);
  await shot("03-game-piece-picked-up");
  await page.mouse.click(e.x, e.y);
  await page.locator("#more").click();
  await shot("04-game-more-row");
  await page.locator("#more-close").click();
  await page.locator("#checklist-open").click();
  await shot("05-checklist-question");
  await page.locator("#checklist-next").click();
  await page.locator("#checklist-show-me").click();
  await shot("06-checklist-facts");
  for (let i = 0; i < 3; i++) await page.locator("#checklist-next").click();
  await page.locator("#checklist-show-me").click();
  await shot("07-checklist-threats");
  await page.locator("#checklist-next").click();
  await shot("08-checklist-last-step");
  await open({ "family-chess:game": { ...game(["e2e4", "d7d5", "e4d5", "d8d5"]) } });
  await shot("09-game-after-a-capture");
  await open({ "family-chess:game": game(QUEEN_LOST, { resigned: true }) });
  await page.waitForSelector("#see-lesson:not([hidden])", { timeout: 30_000 });
  await shot("10-finished-game");
  await page.locator("#see-lesson").click();
  await shot("11-lesson");
  await page.locator("#lesson-next").click();
  await shot("12-lesson-moment");
  await open({ "family-chess:cards": cards });
  await page.locator("#practice-start").click();
  await page.waitForSelector("#practice[data-try=waiting]");
  await shot("13-practice-card");
  await page.locator("#practice-back").click();
  await page.locator("#open-mates").click();
  await shot("14-practise-screen");
  await page.locator("#mates-choices button[data-drill=kr]").click();
  await shot("15-checkmate-practice");
  await page.locator("#mates-back").click();
  await page.locator("#open-puzzles").click();
  await page.waitForSelector("#puzzles[data-input=on]");
  await shot("16-puzzles");
  await open({ "family-chess:history": history });
  await page.locator("#open-progress").click();
  await shot("17-progress");
} finally {
  await browser.close();
  server.kill();
}
