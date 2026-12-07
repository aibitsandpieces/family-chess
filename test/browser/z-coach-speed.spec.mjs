// Phase 2b criterion 11: the coaching check after a move stays within its budget (1.3 s at
// Beginner); when it cannot, nothing is shown and the computer still replies within the 2 seconds
// Phase 1 allows.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { drag, waitForPlayerTurn } from "./helpers.mjs";
import { coachBox, holdEngineAfterFlag, openCoached } from "./coach-helpers.mjs";

const LOST = "2r3k1/p1q2pp1/Q3p2p/b1Np4/2nP1P2/4P1P1/5K1P/2B1N3 b - - 3 33"; // Qb6 leaves the rook on c8
const BUDGET_MS = 1300; // warningBudgetMs("beginner") in public/js/coach.js
const TARGET_MS = BUDGET_MS * 0.7; // the aim: at least 30 per cent of the budget to spare
const patterns = JSON.parse(readFileSync(new URL("../fixtures/patterns.json", import.meta.url), "utf8"));

async function moveAndTime(page) {
  await drag(page, "c7", "b6");
  const moved = Date.now();
  await expect(coachBox(page)).toHaveAttribute("data-check", /done|timeout/, { timeout: 10_000 });
  return moved;
}

test("C11 coach speed: here the check after a move finishes within the budget, 30 per cent to spare, and the warning shows", async ({ page }) => {
  test.setTimeout(60_000);
  await openCoached(page, { startFen: LOST });
  await expect(coachBox(page)).toHaveAttribute("data-prepared", "true", { timeout: 20_000 });
  await moveAndTime(page);
  await expect(coachBox(page)).toHaveAttribute("data-check", "done");
  const ms = Number(await coachBox(page).getAttribute("data-check-ms"));
  console.log(`C11 warning check after the move: ${ms} ms of ${BUDGET_MS} ms`);
  expect(ms).toBeLessThanOrEqual(TARGET_MS);
  await expect(coachBox(page)).toHaveAttribute("data-coach", "warning");
});

test("C11 coach speed: with Chromium's CPU slowed 4x, the check still finishes within the budget and the warning shows", async ({ page }) => {
  test.setTimeout(90_000);
  // (Chromium's CPU throttling slows the page, not the engine's worker: see the next test for a
  // slower engine.)
  await openCoached(page, { startFen: LOST });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await expect(coachBox(page)).toHaveAttribute("data-prepared", "true", { timeout: 30_000 });
  await moveAndTime(page);
  await expect(coachBox(page)).toHaveAttribute("data-check", "done");
  const ms = Number(await coachBox(page).getAttribute("data-check-ms"));
  console.log(`C11 CPU slowed 4x: warning check after the move: ${ms} ms of ${BUDGET_MS} ms`);
  // one sample on a shared machine varies a lot under throttling (the 12-fixture test below
  // checks the 30 per cent headroom on the median)
  expect(ms).toBeLessThanOrEqual(BUDGET_MS);
  await expect(coachBox(page)).toHaveAttribute("data-coach", "warning");
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
});

// Changed in Phase 2d (agreed at the clarify gate): this test slowed the engine five times, which on
// a fast machine still finished within the budget (918 ms on GitHub's runners). Now every node-limited
// answer that starts after the move is held back until a stop, so the check runs out of time on any
// machine; what is checked is unchanged.
test("C11 coach speed: with the engine's answers held back after the move the check runs out of time: nothing shows, the computer replies within 2 s", async ({ page }) => {
  test.setTimeout(60_000);
  await holdEngineAfterFlag(page);
  await openCoached(page, { startFen: LOST });
  await expect(coachBox(page)).toHaveAttribute("data-prepared", "true", { timeout: 30_000 });
  await page.evaluate(() => (window.__holdNodes = true));
  const moved = await moveAndTime(page);
  await expect(coachBox(page)).toHaveAttribute("data-check", "timeout");
  await expect(page.locator("#board")).toHaveAttribute("data-fen", / b /, { timeout: 5000 });
  const elapsed = Date.now() - moved;
  console.log(`C11 held engine: computer replied ${elapsed} ms after the move`);
  expect(elapsed).toBeLessThan(2000);
  await expect(coachBox(page)).not.toHaveAttribute("data-coach", "warning");
});

test("C11 coach speed: a move made before the coach's early searches finish never delays the reply past 2 s", async ({ page }) => {
  test.setTimeout(60_000);
  await openCoached(page, { startFen: LOST });
  await expect(coachBox(page)).toHaveAttribute("data-turn-check", "running");
  const moved = await moveAndTime(page);
  const state = await coachBox(page).getAttribute("data-check");
  const shown = (await coachBox(page).getAttribute("data-coach")) === "warning";
  if (!shown) {
    await expect(page.locator("#board")).toHaveAttribute("data-fen", / b /, { timeout: 5000 });
    expect(Date.now() - moved).toBeLessThan(2000);
  }
  console.log(`C11 quick move: check ${state} in ${await coachBox(page).getAttribute("data-check-ms")} ms, warning shown: ${shown}`);
  expect(Number(await coachBox(page).getAttribute("data-check-ms"))).toBeLessThanOrEqual(BUDGET_MS + 100);
});

test("C11 coach speed: with Chromium's CPU slowed 4x, every Phase 2a lost-piece fixture's check finishes within the budget, the median with 30 per cent to spare", async ({ page }) => {
  test.setTimeout(240_000);
  const fixtures = patterns.positives.filter((f) => f.type === "unprotected").slice(0, 12);
  const times = [];
  for (const fx of fixtures) {
    await openCoached(page, { startFen: fx.fen });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await expect(coachBox(page)).toHaveAttribute("data-prepared", "true", { timeout: 30_000 });
    await waitForPlayerTurn(page);
    await drag(page, fx.played.slice(0, 2), fx.played.slice(2, 4));
    await expect(coachBox(page)).toHaveAttribute("data-check", /done|timeout/, { timeout: 10_000 });
    times.push({ id: fx.id, state: await coachBox(page).getAttribute("data-check"), ms: Number(await coachBox(page).getAttribute("data-check-ms")), warned: (await coachBox(page).getAttribute("data-coach")) === "warning" });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  }
  const ms = times.map((t) => t.ms).sort((a, b) => a - b);
  console.log(`C11 CPU slowed 4x, ${times.length} fixtures: median ${ms[ms.length >> 1]} ms, max ${ms.at(-1)} ms of ${BUDGET_MS} ms; ${times.map((t) => `${t.id} ${t.ms}${t.warned ? "" : " (no warning)"}`).join(", ")}`);
  for (const t of times) {
    expect(t.state, t.id).toBe("done");
    expect(t.warned, t.id).toBe(true);
    expect(t.ms, t.id).toBeLessThanOrEqual(BUDGET_MS);
  }
  expect(ms[ms.length >> 1]).toBeLessThanOrEqual(TARGET_MS);
});
