// Phase 2f criterion 4: a new version reaches the phone, and is used only at the agreed moment: from
// "Use it now" on the start screen, or when the app starts again with no game in progress; never in
// the middle of a game or the lesson. Saved data is never touched.
// The test serves version A (public/) and then, at the same address, version B: a temporary copy of
// public/ with one marker added to index.html and its service worker list made again by the real
// generator. Nothing is added to the game.
import { test, expect } from "@playwright/test";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PUBLIC_DIR, buildServiceWorker } from "../../scripts/build-sw.mjs";
import { addCard, cardFromMoment, emptyCards } from "../../public/js/practice.js";
import { drag, openGame, startGame, waitForPlayerTurn } from "./helpers.mjs";
import { CARDS_KEY } from "./practice-helpers.mjs";
import { SIZES, fitsWithoutOverlap, hitAreasAtLeast44 } from "./look-helpers.mjs";
import { cacheNames, ownServer, storageSnapshot, workerInCharge } from "./offline-helpers.mjs";

test.use({ timezoneId: "Europe/London" });

const FREE_QUEEN = "4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 1";
const queenCard = () => addCard(emptyCards(), cardFromMoment({
  type: "capture", ply: 20, moveNumber: 11, fenBefore: FREE_QUEEN, played: "e1f1", playedPiece: "k", better: "d2d5", betterPiece: "r",
  betterScore: 900, betterOutcome: 9, points: 9, captured: "q", free: true,
}, "2026-01-05"));

// Versions B and C: copies of public/ with a marker (after the Phase 2f fresh review, C too).
const versions = {};
function makeVersion(name) {
  const dir = mkdtempSync(join(tmpdir(), `family-chess-${name.toLowerCase()}-`));
  cpSync(PUBLIC_DIR, dir, { recursive: true });
  const index = join(dir, "index.html");
  writeFileSync(index, readFileSync(index, "utf8").replace("<head>", `<head>\n  <meta name="test-version" content="${name}">`));
  writeFileSync(join(dir, "sw.js"), buildServiceWorker(dir).text);
  return dir;
}
let versionB;
test.beforeAll(() => {
  versionB = versions.B = makeVersion("B");
  versions.C = makeVersion("C");
});
test.afterAll(() => {
  for (const dir of Object.values(versions)) rmSync(dir, { recursive: true, force: true });
});

// The version the page is running: B and C have their marker.
const versionOf = async (page) => (await page.locator('meta[name="test-version"]').getAttribute("content", { timeout: 1000 }).catch(() => null)) ?? "A";
// A mark that only survives while the page is not loaded again.
const markPage = (page) => page.evaluate(() => (window.__sameLoad = true));
const sameLoad = (page) => page.evaluate(() => window.__sameLoad === true);
// Asks the browser to look for a new version now (as it does on its own when the app is opened).
const lookForUpdate = (page) => page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
const waitingVersion = (page) => page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting));
const offer = (page) => page.locator("#update-offer");

async function setUp(browser) {
  let dir = PUBLIC_DIR;
  const site = await ownServer({ dir: () => dir });
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`${site.url}licences.html`);
  await page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [CARDS_KEY, queenCard()]);
  await openGame(page, site.url);
  await workerInCharge(page);
  expect(await versionOf(page)).toBe("A");
  return { site, context, page, switchToB: () => (dir = versionB), switchTo: (name) => (dir = versions[name]) };
}

async function playOneMove(page) {
  await startGame(page, { colour: "white", level: "beginner" });
  await drag(page, "e2", "e4");
  await waitForPlayerTurn(page);
}

test("C4 update: a new version found mid-game waits, unseen, through the game and the lesson; on the start screen \"Use it now\" brings it in and every saved thing is kept", async ({ browser }) => {
  test.setTimeout(180_000);
  const { site, context, page, switchToB } = await setUp(browser);
  try {
    const before = (await cacheNames(page)).filter((n) => n.startsWith("family-chess-"));
    await playOneMove(page);
    const fenMidGame = await page.locator("#board").getAttribute("data-fen");
    await markPage(page);

    switchToB();
    await lookForUpdate(page);
    // B is installed and waiting; the game knows, but says nothing during the game
    await expect(offer(page)).toHaveAttribute("data-state", "ready", { timeout: 30_000 });
    expect(await waitingVersion(page)).toBe(true);
    await expect(offer(page)).toBeHidden();
    await drag(page, "d2", "d4");
    await waitForPlayerTurn(page);
    expect(await sameLoad(page)).toBe(true);
    expect(await versionOf(page)).toBe("A");
    expect(await page.locator("#board").getAttribute("data-fen")).not.toBe(fenMidGame); // the game went on

    // the game ends; the finished game's screen and its lesson say nothing either
    await page.locator("#more").click();
    await page.locator("#resign").click();
    await page.locator("#confirm-yes").click();
    await expect(page.locator("#review")).toHaveAttribute("data-review", "ready", { timeout: 60_000 });
    await expect(offer(page)).toBeHidden();
    await page.locator("#see-lesson").click();
    await expect(page.locator("body")).toHaveAttribute("data-screen", "lesson");
    await expect(offer(page)).toBeHidden();
    await page.locator("#lesson-exit").click();
    expect(await sameLoad(page)).toBe(true);

    // the start screen offers it
    await page.locator("#new-game").click();
    await expect(page.locator("body")).toHaveAttribute("data-screen", "setup");
    await expect(offer(page)).toBeVisible();
    await expect(page.locator("#update-offer-text")).toHaveText("A new version is ready.");
    await expect(page.locator("#update-use")).toHaveText("Use it now");
    // ...but not on the practice screens
    await page.locator("#open-puzzles").click();
    await expect(offer(page)).toBeHidden();
    await page.locator("#tab-play").click();
    await expect(offer(page)).toBeVisible();

    const saved = await storageSnapshot(page);
    for (const key of ["family-chess:game", "family-chess:review", "family-chess:cards", "family-chess:history", "family-chess:prefs"]) expect(Object.keys(saved)).toContain(key);
    await Promise.all([page.waitForEvent("load"), page.locator("#update-use").click()]);
    await expect(page.locator("body")).toHaveAttribute("data-engine", "ready", { timeout: 20_000 });
    expect(await versionOf(page)).toBe("B");
    // back on the start screen with the finished game kept
    await expect(page.locator("body")).toHaveAttribute("data-screen", "setup");
    await expect(page.locator("#last-game")).toBeVisible();
    await expect(offer(page)).toBeHidden();
    await expect(offer(page)).toHaveAttribute("data-state", "");
    expect(await storageSnapshot(page)).toEqual(saved);
    expect(await page.evaluate(() => sessionStorage.getItem("family-chess:after-update"))).toBeNull();
    // only the new version's cache is left
    const after = (await cacheNames(page)).filter((n) => n.startsWith("family-chess-"));
    expect(after).toHaveLength(1);
    expect(after[0]).not.toBe(before[0]);
  } finally {
    await context.close();
    await site.stop();
  }
});

test("C4 update: when the app starts again with a new version waiting, it is used at once if no game is in progress", async ({ browser }) => {
  test.setTimeout(120_000);
  const { site, context, page, switchToB } = await setUp(browser);
  try {
    switchToB();
    await lookForUpdate(page);
    await expect(offer(page)).toHaveAttribute("data-state", "ready", { timeout: 30_000 });
    const saved = await storageSnapshot(page);
    // the page loads again while still open (a reload): the game switches while it loads
    await page.reload();
    await expect.poll(() => versionOf(page), { timeout: 20_000 }).toBe("B");
    await expect(page.locator("body")).toHaveAttribute("data-engine", "ready", { timeout: 20_000 });
    await expect(page.locator("body")).toHaveAttribute("data-screen", "setup");
    expect(await storageSnapshot(page)).toEqual(saved);
  } finally {
    await context.close();
    await site.stop();
  }
});

test("C4 update: with a game in progress a new version is not used when the page loads again; once the app is closed and opened, the saved game goes on in the new version", async ({ browser }) => {
  test.setTimeout(120_000);
  const { site, context, page, switchToB } = await setUp(browser);
  try {
    await playOneMove(page);
    const fenSaved = await page.locator("#board").getAttribute("data-fen");
    switchToB();
    await lookForUpdate(page);
    await expect(offer(page)).toHaveAttribute("data-state", "ready", { timeout: 30_000 });
    const saved = await storageSnapshot(page);

    // a reload in the middle of the game: still version A, the same game, nothing offered
    await page.reload();
    await expect(page.locator("body")).toHaveAttribute("data-screen", "game");
    await expect(offer(page)).toHaveAttribute("data-state", "ready", { timeout: 20_000 });
    expect(await versionOf(page)).toBe("A");
    await expect(page.locator("#board")).toHaveAttribute("data-fen", fenSaved);
    await expect(offer(page)).toBeHidden();

    // the app is closed (no page of it left open) and opened again: the browser brings in B, and
    // the game saved by A goes on unchanged
    await page.close();
    await expect.poll(async () => {
      const probe = await context.newPage();
      await probe.goto(`${site.url}licences.html`);
      const active = await probe.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.waiting === null);
      await probe.close();
      return active;
    }, { timeout: 20_000 }).toBe(true);
    const again = await context.newPage();
    await openGame(again, site.url);
    expect(await versionOf(again)).toBe("B");
    await expect(again.locator("body")).toHaveAttribute("data-screen", "game");
    await expect(again.locator("#board")).toHaveAttribute("data-fen", fenSaved);
    expect(await storageSnapshot(again)).toEqual(saved);
  } finally {
    await context.close();
    await site.stop();
  }
});

test("C4 update: the start screen with the offer, the practice offer and the last game row fits every screen size, and every control is at least 44 by 44 px", async ({ browser }) => {
  test.setTimeout(120_000);
  const { site, context, page, switchToB } = await setUp(browser);
  try {
    await playOneMove(page);
    await page.locator("#more").click();
    await page.locator("#resign").click();
    await page.locator("#confirm-yes").click();
    await page.locator("#new-game").click();
    switchToB();
    await lookForUpdate(page);
    await expect(offer(page)).toBeVisible({ timeout: 30_000 });
    await expect(page.locator("#practice-offer")).toBeVisible();
    await expect(page.locator("#last-game")).toBeVisible();
    for (const size of SIZES) {
      await page.setViewportSize(size);
      await fitsWithoutOverlap(page);
      await hitAreasAtLeast44(page);
    }
  } finally {
    await context.close();
    await site.stop();
  }
});

// Holds Chrome back from letting a new version in: the version in charge is kept busy answering one
// request (a file taken out of its cache, which it then fetches, held by the test) until released.
async function holdOldVersion(context, page) {
  let release;
  const held = new Promise((r) => (release = r));
  let seen;
  const asked = new Promise((r) => (seen = r));
  await context.route("**/data/openings-LICENCE.txt", async (route) => {
    seen();
    await held;
    await route.continue();
  });
  await page.evaluate(async () => {
    const name = (await caches.keys()).find((n) => n.startsWith("family-chess-"));
    await (await caches.open(name)).delete(new URL("data/openings-LICENCE.txt", location.href).href);
    window.__held = fetch("data/openings-LICENCE.txt");
  });
  await asked;
  return release;
}

test("C4 update (fresh review 1): when Chrome lets the new version in only after the player has started a game, the game is never loaded again under the player", async ({ browser }) => {
  test.setTimeout(120_000);
  const { site, context, page, switchToB } = await setUp(browser);
  try {
    switchToB();
    await lookForUpdate(page);
    await expect(offer(page)).toBeVisible({ timeout: 30_000 });
    await markPage(page);
    const release = await holdOldVersion(context, page);
    await page.locator("#update-use").click();
    await page.waitForTimeout(1500);
    expect(await sameLoad(page)).toBe(true); // held back: nothing has switched yet
    expect(await waitingVersion(page)).toBe(true);
    // the player starts a game meanwhile
    await playOneMove(page);
    const fenMidGame = await page.locator("#board").getAttribute("data-fen");
    release();
    // the new version takes over now...
    await expect.poll(() => waitingVersion(page), { timeout: 20_000 }).toBe(false);
    await page.waitForTimeout(1500);
    // ...but the game is not loaded again: same page, same game, still the old code
    expect(await sameLoad(page)).toBe(true);
    expect(await versionOf(page)).toBe("A");
    await expect(page.locator("body")).toHaveAttribute("data-screen", "game");
    await expect(page.locator("#board")).toHaveAttribute("data-fen", fenMidGame);
    expect(await page.evaluate(() => sessionStorage.getItem("family-chess:after-update"))).toBeNull();
    // the next start opens the new version with the game going on
    await page.reload();
    await expect(page.locator("body")).toHaveAttribute("data-engine", "ready", { timeout: 20_000 });
    expect(await versionOf(page)).toBe("B");
    await expect(page.locator("#board")).toHaveAttribute("data-fen", fenMidGame);
  } finally {
    await context.close();
    await site.stop();
  }
});

test("2j C3 kept game (fresh review): when Chrome lets the new version in only after a game has been started and kept on the start screen, the page is never loaded again", async ({ browser }) => {
  test.setTimeout(120_000);
  const { site, context, page, switchToB } = await setUp(browser);
  try {
    switchToB();
    await lookForUpdate(page);
    await expect(offer(page)).toBeVisible({ timeout: 30_000 });
    await markPage(page);
    const release = await holdOldVersion(context, page);
    await page.locator("#update-use").click();
    await page.waitForTimeout(1500);
    expect(await sameLoad(page)).toBe(true); // held back: nothing has switched yet
    expect(await waitingVersion(page)).toBe(true);
    // the player starts a game meanwhile, makes a move and goes back: the game is kept
    await playOneMove(page);
    await page.locator("#game-back").click();
    await expect(page.locator("#kept-game")).toBeVisible();
    const saved = await page.evaluate(() => localStorage.getItem("family-chess:game"));
    release();
    // the new version takes over now, but the page is not loaded again under the kept game
    await expect.poll(() => waitingVersion(page), { timeout: 20_000 }).toBe(false);
    await page.waitForTimeout(1500);
    expect(await sameLoad(page)).toBe(true);
    expect(await versionOf(page)).toBe("A");
    await expect(page.locator("#kept-game")).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("family-chess:game"))).toBe(saved);
    expect(await page.evaluate(() => sessionStorage.getItem("family-chess:after-update"))).toBeNull();
  } finally {
    await context.close();
    await site.stop();
  }
});

test("C4 update (fresh review 9): with B waiting, a third version C arrives and replaces it; \"Use it now\" brings in C, its cache is whole and it works offline", async ({ browser }) => {
  test.setTimeout(120_000);
  const { site, context, page, switchTo } = await setUp(browser);
  try {
    switchTo("B");
    await lookForUpdate(page);
    await expect(offer(page)).toBeVisible({ timeout: 30_000 });
    switchTo("C");
    await lookForUpdate(page);
    // C is the one waiting now (its install finished), and the offer still shows
    await expect.poll(async () => page.evaluate(async () => {
      const r = await navigator.serviceWorker.getRegistration();
      return Boolean(r.waiting) && !r.installing;
    }), { timeout: 30_000 }).toBe(true);
    await expect(offer(page)).toBeVisible();
    await Promise.all([page.waitForEvent("load"), page.locator("#update-use").click()]);
    await expect(page.locator("body")).toHaveAttribute("data-engine", "ready", { timeout: 20_000 });
    expect(await versionOf(page)).toBe("C");
    const names = (await cacheNames(page)).filter((n) => n.startsWith("family-chess-"));
    expect(names).toHaveLength(1);
    const kept = await page.evaluate(async (n) => (await (await caches.open(n)).keys()).length, names[0]);
    expect(kept).toBe(buildServiceWorker(versions.C).files.length);
    await site.stop();
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator("body")).toHaveAttribute("data-engine", "ready", { timeout: 20_000 });
    expect(await versionOf(page)).toBe("C");
  } finally {
    await context.close();
    await site.stop();
  }
});
