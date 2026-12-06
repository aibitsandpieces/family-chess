// Phase 2b criterion 11: the coaching check after a move stays within its budget (1.3 s at
// Beginner); when it cannot, nothing is shown and the computer still replies within the 2 seconds
// Phase 1 allows.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { drag, waitForPlayerTurn } from "./helpers.mjs";
import { coachBox, openCoached } from "./coach-helpers.mjs";

const LOST = "2r3k1/p1q2pp1/Q3p2p/b1Np4/2nP1P2/4P1P1/5K1P/2B1N3 b - - 3 33"; // Qb6 leaves the rook on c8
const BUDGET_MS = 1300; // warningBudgetMs("beginner") in public/js/coach.js
const TARGET_MS = BUDGET_MS * 0.7; // the aim: at least 30 per cent of the budget to spare
const patterns = JSON.parse(readFileSync(new URL("../fixtures/patterns.json", import.meta.url), "utf8"));

// Makes the engine's node-limited searches (the coach's and the lesson's) take `factor` times as
// long, as on a slower phone, by holding back each answer; a "stop" lets a held answer go at once,
// as a real engine answers a stop at once. The computer's own moves (a time limit) are not
// touched. Nothing is added to the game: the test wraps the browser's Worker.
function slowEngine(page, factor) {
  return page.addInitScript((f) => {
    const send = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message, ...rest) {
      if (typeof message === "string" && message.startsWith("go ")) {
        this.__nodes = message.startsWith("go nodes");
        this.__goAt = performance.now();
        this.__stopped = false;
      }
      if (message === "stop") {
        this.__stopped = true;
        this.__release?.();
      }
      return send.call(this, message, ...rest);
    };
    const desc = Object.getOwnPropertyDescriptor(Worker.prototype, "onmessage");
    Object.defineProperty(Worker.prototype, "onmessage", {
      set(handler) {
        const worker = this;
        desc.set.call(this, (event) => {
          if (worker.__nodes && !worker.__stopped && typeof event.data === "string" && event.data.startsWith("bestmove")) {
            const took = performance.now() - worker.__goAt;
            const timer = setTimeout(() => worker.__release(), took * (f - 1));
            worker.__release = () => {
              clearTimeout(timer);
              worker.__release = null;
              handler(event);
            };
            return;
          }
          handler(event);
        });
      },
      get() {
        return desc.get.call(this);
      },
    });
  }, factor);
}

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

test("C11 coach speed: with Chromium's CPU slowed 4x, the check still finishes within the budget, 30 per cent to spare, and the warning shows", async ({ page }) => {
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
  expect(ms).toBeLessThanOrEqual(TARGET_MS);
  await expect(coachBox(page)).toHaveAttribute("data-coach", "warning");
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
});

test("C11 coach speed: with an engine five times slower the check runs out of time: nothing shows, the computer replies within 2 s", async ({ page }) => {
  test.setTimeout(60_000);
  await slowEngine(page, 5);
  await openCoached(page, { startFen: LOST });
  await expect(coachBox(page)).toHaveAttribute("data-prepared", "true", { timeout: 30_000 });
  const moved = await moveAndTime(page);
  await expect(coachBox(page)).toHaveAttribute("data-check", "timeout");
  await expect(page.locator("#board")).toHaveAttribute("data-fen", / b /, { timeout: 5000 });
  const elapsed = Date.now() - moved;
  console.log(`C11 slow engine: computer replied ${elapsed} ms after the move`);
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

test("C11 coach speed: with Chromium's CPU slowed 4x, every Phase 2a lost-piece fixture's check finishes with 30 per cent to spare", async ({ page }) => {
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
    expect(t.ms, t.id).toBeLessThanOrEqual(TARGET_MS);
  }
});
