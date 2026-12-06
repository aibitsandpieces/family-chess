// Phase 2d criterion 6 and the security questions: the fonts are this site's own files; across every
// new screen the game asks no other site for anything, breaks no Content Security Policy rule and
// shows nothing from saved data as page content.
import { test, expect } from "@playwright/test";
import { GAME_KEY, waitForPlayerTurn } from "./helpers.mjs";
import { LONG_OPENING, openSavedGame } from "./look-helpers.mjs";
import { coachData } from "./coach-helpers.mjs";

test("C6 security: the fonts come from this site, and every new screen asks no other site for anything and breaks no policy", async ({ page, baseURL }) => {
  const origins = new Set();
  const fonts = [];
  const problems = [];
  page.on("request", (r) => {
    origins.add(new URL(r.url()).origin);
    if (r.resourceType() === "font") fonts.push(new URL(r.url()).pathname);
  });
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  page.on("pageerror", (e) => problems.push(e.message));
  await page.addInitScript(() => document.addEventListener("securitypolicyviolation", (e) => console.error(`CSP: ${e.violatedDirective}`)));
  await openSavedGame(page, { moves: LONG_OPENING });
  await waitForPlayerTurn(page);
  await page.locator("#checklist-open").click();
  for (let i = 0; i < 5; i++) {
    await page.locator("#checklist-show-me").click();
    await page.locator("#checklist-next").click();
  }
  await page.locator("#checklist-next").click();
  await page.locator("#more").click();
  await page.locator("#resign").click();
  await page.locator("#confirm-yes").click();
  await page.locator("#game-back").click();
  for (const id of ["#open-mates", "#open-puzzles", "#open-progress", "#tab-play"]) await page.locator(id).click();
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    const loadedFace = (family) => [...document.fonts].some((f) => f.family.replace(/["']/g, "") === family && f.status === "loaded");
    return { inter: loadedFace("Inter"), fraunces: loadedFace("Fraunces"), heading: getComputedStyle(document.getElementById("head-title")).fontFamily };
  });
  expect(loaded.inter).toBe(true);
  expect(loaded.fraunces).toBe(true);
  expect(loaded.heading).toMatch(/^Fraunces/);
  expect(fonts.length).toBeGreaterThan(0);
  expect(fonts.some((f) => f.includes("/fraunces@5.3.1/"))).toBe(true);
  expect(fonts.some((f) => f.includes("/inter@5.3.1/"))).toBe(true);
  for (const f of fonts) expect(f).toMatch(/^\/vendor\/(inter|fraunces)@5\.3\.1\/[a-z]+-latin-\d00-normal\.woff2$/);
  expect([...origins]).toEqual([new URL(baseURL).origin]);
  expect(problems).toEqual([]);
});

test("J25 security: tampered checks counts in a saved game are thrown away, never shown", async ({ page }) => {
  await openSavedGame(page);
  for (const bad of [-1, 1.5, "<img src=x onerror=alert(1)>", { a: 1 }]) {
    const moves = ["e2e4"];
    await page.goto("licences.html");
    await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [GAME_KEY, {
      version: 2, startFen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", moves, colour: "black", level: "beginner", undoCount: 0, resigned: false,
      coach: { ...coachData(moves), counts: { ...coachData(moves).counts, checks: bad } },
    }]);
    await page.goto("./");
    await expect(page.locator("#setup")).toBeVisible();
    expect(await page.evaluate((k) => localStorage.getItem(k), GAME_KEY)).toBeNull();
    await expect(page.locator("img")).toHaveCount(0);
  }
});
