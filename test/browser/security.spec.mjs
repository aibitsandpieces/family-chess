import { test, expect } from "@playwright/test";
import { GAME_KEY, drag, openGame, startGame, waitForPlayerTurn } from "./helpers.mjs";

test("security: the game asks no other site for anything", async ({ page, baseURL }) => {
  const origins = new Set();
  page.on("request", (r) => origins.add(new URL(r.url()).origin));
  await openGame(page);
  await startGame(page);
  await drag(page, "e2", "e4");
  await waitForPlayerTurn(page);
  await page.goto("licences.html");
  expect([...origins]).toEqual([new URL(baseURL).origin]);
});

test("security: the page is served with a Content Security Policy and nothing breaks it", async ({ page }) => {
  const problems = [];
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  page.on("pageerror", (e) => problems.push(e.message));
  await page.addInitScript(() => document.addEventListener("securitypolicyviolation", (e) => console.error(`CSP: ${e.violatedDirective}`)));
  const response = await page.goto("./");
  const csp = response.headers()["content-security-policy"];
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(response.headers()["x-content-type-options"]).toBe("nosniff");
  await openGame(page, "./");
  await startGame(page);
  await drag(page, "e2", "e4");
  await waitForPlayerTurn(page);
  expect(problems).toEqual([]);
});

test("security: tampered saved data is thrown away, not shown", async ({ page }) => {
  let outside = false;
  page.on("request", (r) => r.url().includes("example.invalid") && (outside = true));
  await openGame(page);
  await page.evaluate((key) => localStorage.setItem(key, JSON.stringify({
    version: 1, startFen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    moves: ["<img src=https://example.invalid/x onerror=alert(1)>"], colour: "white", level: "beginner", undoCount: 0,
  })), GAME_KEY);
  await openGame(page);
  await expect(page.locator("#setup")).toBeVisible();
  await expect(page.locator("img")).toHaveCount(0);
  expect(outside).toBe(false);
});

test("licences: the page lists every third-party part with its licence and the Stockfish source", async ({ page, request }) => {
  await openGame(page);
  await page.locator("#open-progress").click(); // Phase 2d: the Licences link is on Progress (agreed at the clarify gate, O3)
  await page.locator(".footer a", { hasText: "Licences" }).click();
  await expect(page.locator("h1")).toHaveText("Licences");
  await expect(page.locator("#licence-stockfish")).toContainText("GNU General Public Licence version 3");
  await expect(page.locator("#licence-stockfish a[href='https://github.com/nmrugg/stockfish.js/tree/v19.0.1']")).toHaveCount(1);
  await expect(page.locator("#licence-chessjs")).toContainText("BSD 2-Clause");
  await expect(page.locator("#licence-cm-chessboard")).toContainText("MIT");
  await expect(page.locator("#licence-openings")).toContainText("CC0");
  for (const href of await page.locator("main a:not([href^=http])").evaluateAll((as) => as.map((a) => a.href))) {
    expect((await request.get(href)).status(), href).toBe(200);
  }
});
