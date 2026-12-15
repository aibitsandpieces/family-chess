// Phase 2g criteria 4, 5 and 7 with the service worker (the "offline app" project): a waiting new
// version says its number ("Version {n} is ready.") on the start screen, which still fits; a version
// that cannot say its number gets the plain "A new version is ready."; after "Use it now" the version
// line shows the new number, the board colour chosen before is kept, and the game still works with
// no internet. Each test runs its own server and switches it between copies of public/.
import { test, expect } from "@playwright/test";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PUBLIC_DIR, buildServiceWorker } from "../../scripts/build-sw.mjs";
import { openGame } from "./helpers.mjs";
import { RELEASE } from "../../public/js/version.js";
import { versionLine } from "../../public/js/version-line.js";
import { ownServer, workerInCharge } from "./offline-helpers.mjs";
import { hitAreasAtLeast44 } from "./look-helpers.mjs";
import { nothingOffScreen } from "./steady-helpers.mjs";

test.use({ timezoneId: "Europe/London" });

// Phase 2h (agreed test edit): the waiting version is the one after this release, whatever this
// release's number is, so the test does not need changing at every release.
const NEXT = RELEASE.number + 1;

// A copy of public/ whose version.js says the number given (or no number at all).
const dirs = {};
function makeVersion(name, versionFile) {
  const dir = mkdtempSync(join(tmpdir(), `family-chess-${name}-`));
  cpSync(PUBLIC_DIR, dir, { recursive: true });
  writeFileSync(join(dir, "js", "version.js"), versionFile);
  writeFileSync(join(dir, "sw.js"), buildServiceWorker(dir).text);
  return dir;
}
test.beforeAll(() => {
  dirs.next = makeVersion("next", readFileSync(join(PUBLIC_DIR, "js", "version.js"), "utf8").replace(/number: \d+/, `number: ${NEXT}`).replace(/date: "[^"]+"/, 'date: "2027-01-03"'));
  // its number is written in a form the worker does not read
  dirs.unsaid = makeVersion("unsaid", `export const RELEASE = { "number": ${NEXT}, date: "2027-01-03" };\n`);
});
test.afterAll(() => {
  for (const dir of Object.values(dirs)) rmSync(dir, { recursive: true, force: true });
});

async function setUp(browser, { width = 412, height = 915 } = {}) {
  let dir = PUBLIC_DIR;
  const site = await ownServer({ dir: () => dir });
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  await page.goto(`${site.url}licences.html`);
  await page.evaluate(() => localStorage.setItem("family-chess:board", JSON.stringify({ version: 1, colour: "green" })));
  await openGame(page, site.url);
  await workerInCharge(page);
  return { site, context, page, switchTo: (name) => (dir = dirs[name]) };
}
const lookForUpdate = (page) => page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
const offer = (page) => page.locator("#update-offer");

for (const size of [{ width: 412, height: 915 }, { width: 360, height: 640 }]) {
  test(`C5 version: a waiting Version ${NEXT} is offered as "Version ${NEXT} is ready." in the version line's place; the start screen fits; after "Use it now" the line says Version ${NEXT} and the board colour is kept, offline too, at ${size.width}x${size.height}`, async ({ browser }) => {
    test.setTimeout(180_000);
    const { site, context, page, switchTo } = await setUp(browser, size);
    try {
      await expect(page.locator("#version-line")).toHaveText(versionLine(RELEASE));
      expect(await page.locator("body").getAttribute("data-board-colour")).toBe("green");
      switchTo("next");
      await lookForUpdate(page);
      await expect(offer(page)).toHaveAttribute("data-state", "ready", { timeout: 30_000 });
      await expect(offer(page)).toBeVisible();
      await expect(page.locator("#update-offer-text")).toHaveText(`Version ${NEXT} is ready.`);
      await expect(offer(page)).toHaveAttribute("data-version", String(NEXT));
      await expect(page.locator("#version-line")).toBeHidden(); // the offer takes its place
      await nothingOffScreen(page);
      await hitAreasAtLeast44(page);
      await Promise.all([page.waitForEvent("load"), page.locator("#update-use").click()]);
      await expect(page.locator("body")).toHaveAttribute("data-engine", "ready", { timeout: 20_000 });
      await expect(page.locator("#version-line")).toHaveText(`Version ${NEXT}, 3 January 2027`);
      expect(await page.locator("body").getAttribute("data-board-colour")).toBe("green");
      // no internet at all: the new version, with the colour, still opens and works
      await site.stop();
      await context.setOffline(true);
      await page.reload();
      await expect(page.locator("body")).toHaveAttribute("data-engine", "ready", { timeout: 20_000 });
      await expect(page.locator("#version-line")).toHaveText(`Version ${NEXT}, 3 January 2027`);
      await page.locator("#start").click();
      await expect(page.locator("#controls")).toBeVisible();
      const fill = await page.evaluate(() => getComputedStyle(document.querySelector("#board rect.square.black")).fill);
      expect(fill).toBe("rgb(95, 143, 134)");
    } finally {
      await context.close();
      await site.stop();
    }
  });
}

test("C5 version: a waiting version that cannot say its number is offered with the plain \"A new version is ready.\"", async ({ browser }) => {
  test.setTimeout(120_000);
  const { site, context, page, switchTo } = await setUp(browser);
  try {
    switchTo("unsaid");
    await lookForUpdate(page);
    await expect(offer(page)).toBeVisible({ timeout: 30_000 });
    await expect(page.locator("#update-offer-text")).toHaveText("A new version is ready.");
    await expect(offer(page)).toHaveAttribute("data-version", "");
  } finally {
    await context.close();
    await site.stop();
  }
});

// Phase 2j (Version 11), agreed at the clarify gate (Q13): a game in progress kept on the start screen
// counts as a game in progress for updates. A waiting version is not offered ("Use it now" stays
// hidden, the version line shows) and the page is never loaded again under the player.
test("2j C3 kept game: with a game in progress kept on the start screen, a waiting version is not offered and the page is not loaded again", async ({ browser }) => {
  test.setTimeout(120_000);
  const { site, context, page, switchTo } = await setUp(browser);
  try {
    let loads = 0;
    page.on("load", () => loads++);
    await page.locator("#start").click();
    await expect(page.locator("body")).toHaveAttribute("data-screen", "game");
    await page.locator("#game-back").click();
    await expect(page.locator("#kept-game")).toBeVisible();
    switchTo("next");
    await lookForUpdate(page);
    await expect(offer(page)).toHaveAttribute("data-state", "ready", { timeout: 30_000 });
    await page.waitForTimeout(3000);
    await expect(offer(page)).toBeHidden();
    await expect(page.locator("#version-line")).toBeVisible();
    await expect(page.locator("#kept-game")).toBeVisible();
    await expect(page.locator("body")).toHaveAttribute("data-screen", "setup");
    expect(loads).toBe(0);
    // once the kept game is given up for a new one and that one ends, the offer can come again: not
    // tested here; continuing keeps the game, with no offer on the game screen either
    await page.locator("#kept-continue").click();
    await expect(page.locator("body")).toHaveAttribute("data-screen", "game");
    await expect(offer(page)).toBeHidden();
    expect(loads).toBe(0);
  } finally {
    await context.close();
    await site.stop();
  }
});
