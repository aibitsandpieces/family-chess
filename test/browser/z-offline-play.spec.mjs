// Phase 2f criteria 2 and 5: after one visit with the network, the whole game works with none at all.
// The test runs its own server and, after the first visit, both stops it and sets the browser
// offline, so nothing can quietly come from the network. Nothing is added to the game.
import { test, expect } from "@playwright/test";
import { addCard, cardFromMoment, emptyCards } from "../../public/js/practice.js";
import { drag, openGame, startGame, waitForPlayerTurn } from "./helpers.mjs";
import { coachBox, turnCheckDone } from "./coach-helpers.mjs";
import { CARDS_KEY } from "./practice-helpers.mjs";
import { cacheNames, ownServer, reportViolations, watchContext, workerInCharge } from "./offline-helpers.mjs";

test.use({ timezoneId: "Europe/London" });

// A practice card (as in practice.spec.mjs): the rook on d2 could have taken a free queen.
const FREE_QUEEN = "4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 1";
const queenCard = () => addCard(emptyCards(), cardFromMoment({
  type: "capture", ply: 20, moveNumber: 11, fenBefore: FREE_QUEEN, played: "e1f1", playedPiece: "k", better: "d2d5", betterPiece: "r",
  betterScore: 900, betterOutcome: 9, points: 9, captured: "q", free: true,
}, "2026-01-05"));

test("C2 offline: after one visit the game, its engine, a finished game's lesson, practice, puzzles, checkmate practice, progress and Licences all work with no network", async ({ browser }) => {
  test.setTimeout(240_000);
  const site = await ownServer();
  const context = await browser.newContext();
  const seen = watchContext(context, site.url);
  await reportViolations(context);
  try {
    const page = await context.newPage();
    // the one visit with the network (a practice card is saved first, as the earlier tests do)
    await page.goto(`${site.url}licences.html`);
    await page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [CARDS_KEY, queenCard()]);
    await openGame(page, site.url);
    await workerInCharge(page);
    expect((await cacheNames(page)).filter((n) => n.startsWith("family-chess-"))).toHaveLength(1);

    // no network from here on
    await site.stop();
    await context.setOffline(true);
    const hitsOnline = site.hits.length;

    // the game opens again and the engine starts from the phone's copy
    await openGame(page, site.url);
    await expect(page.locator("#setup")).toBeVisible();

    // a game with the coach on (Beginner): the computer replies, the coach's engines answer a hint
    await startGame(page, { colour: "white", level: "beginner" });
    await expect(page.locator("body")).toHaveAttribute("data-coach-on", "true");
    await drag(page, "e2", "e4");
    await waitForPlayerTurn(page);
    await expect(page.locator("#board")).toHaveAttribute("data-fen", / w .* 2$/);
    await turnCheckDone(page);
    await page.locator("#hint").click();
    await expect(coachBox(page)).not.toHaveAttribute("data-coach", "");
    // the game is finished (resigned) and its lesson runs to the end
    await page.locator("#more").click();
    await page.locator("#resign").click();
    await page.locator("#confirm-yes").click();
    await expect(page.locator("#status")).toHaveText("You resigned. The computer wins.");
    await expect(page.locator("#review")).toHaveAttribute("data-review", "ready", { timeout: 60_000 });
    await page.locator("#see-lesson").click();
    await expect(page.locator("body")).toHaveAttribute("data-screen", "lesson");
    await expect(page.locator("#lesson")).toBeVisible();
    await page.locator("#lesson-exit").click();
    await page.locator("#new-game").click();
    await expect(page.locator("body")).toHaveAttribute("data-screen", "setup");

    // a practice card: a move other than the answer is judged by the engine
    await page.locator("#practice-start").click();
    await expect(page.locator("#practice")).toHaveAttribute("data-try", "waiting");
    await drag(page, "e1", "e2");
    await expect(page.locator("#practice-feedback")).toHaveText("Not quite. Have one more go.", { timeout: 20_000 });
    await page.locator("#practice-back").click();

    // today's puzzles (their file comes from the phone's copy)
    await page.locator("#open-puzzles").click();
    await expect(page.locator("#puzzles")).toHaveAttribute("data-state", "puzzle");
    await expect(page.locator("#puzzles")).not.toHaveAttribute("data-puzzle", "");

    // checkmate practice: the engine defends
    await page.locator("#open-mates").click();
    await page.locator("#mates-choices button[data-drill=kq]").click();
    await expect(page.locator("#mates")).toHaveAttribute("data-input", "on");
    await drag(page, "d1", "d3");
    await expect(page.locator("#mates")).not.toHaveAttribute("data-last-reply", "", { timeout: 20_000 });
    await page.locator("#mates-back").click();

    // progress, and from it the Licences page and a licence text
    await page.locator("#open-progress").click();
    await expect(page.locator("body")).toHaveAttribute("data-screen", "progress");
    await page.locator("#licences-link").click();
    await expect(page.locator("h1")).toHaveText("Licences");
    await page.locator('a[href="vendor/stockfish@19.0.1/Copying.txt"]').click();
    await expect(page.locator("body")).toContainText("GNU GENERAL PUBLIC LICENSE");

    // nothing reached the (stopped) server and nothing went to another site
    expect(site.hits.length).toBe(hitsOnline);
    expect(seen.outside).toEqual([]);
    expect(seen.violations).toEqual([]);
  } finally {
    await context.close();
    await site.stop();
  }
});

test("C5 offline: with the service worker in charge the Content Security Policy still holds, the page asks no other site for anything, and the cached page keeps its headers", async ({ browser }) => {
  test.setTimeout(90_000);
  const site = await ownServer();
  const context = await browser.newContext();
  const seen = watchContext(context, site.url);
  await reportViolations(context);
  try {
    const page = await context.newPage();
    await openGame(page, site.url);
    await workerInCharge(page);
    await site.stop();
    await context.setOffline(true);
    const response = await page.goto(site.url);
    expect(response.fromServiceWorker()).toBe(true);
    expect(response.headers()["content-security-policy"]).toMatch(/default-src 'self'; script-src 'self' 'wasm-unsafe-eval'/);
    await expect(page.locator("body")).toHaveAttribute("data-engine", "ready", { timeout: 20_000 });
    await startGame(page, { colour: "white", level: "improver" });
    await drag(page, "d2", "d4");
    await waitForPlayerTurn(page);
    // an outside address the page might be tricked into asking for is still refused by the policy
    await page.evaluate(() => fetch("https://example.invalid/x").catch(() => null));
    await expect.poll(() => seen.violations.some((v) => v.startsWith("CSP: connect-src"))).toBe(true);
    seen.violations.length = 0;
    await page.reload();
    await expect(page.locator("body")).toHaveAttribute("data-engine", "ready", { timeout: 20_000 });
    expect(seen.violations).toEqual([]);
    expect(seen.outside.filter((u) => !u.startsWith("https://example.invalid/"))).toEqual([]);
  } finally {
    await context.close();
    await site.stop();
  }
});
