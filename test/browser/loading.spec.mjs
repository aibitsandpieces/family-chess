import { test, expect } from "@playwright/test";
import { openGame, startGame } from "./helpers.mjs";

const ENGINE_FAILED_TEXT = "The computer could not start. Please reload the page.";
const STILL_LOADING = "Still loading the computer...";

// Lets a test say whether the page is visible, as a phone does when the tab goes to the background.
function controlVisibility(page, start = "visible") {
  return page.addInitScript((initial) => {
    let state = initial;
    Object.defineProperty(Document.prototype, "visibilityState", { get: () => state, configurable: true });
    Object.defineProperty(Document.prototype, "hidden", { get: () => state === "hidden", configurable: true });
    window.__setVisibility = (s) => {
      state = s;
      document.dispatchEvent(new Event("visibilitychange"));
    };
  }, start);
}

// Holds back the engine's "go" commands while window.__holdGo is true, as if a suspended
// tab had frozen the engine in the middle of a search.
function controlSearches(page) {
  return page.addInitScript(() => {
    const send = Worker.prototype.postMessage;
    window.__held = [];
    Worker.prototype.postMessage = function (message, ...rest) {
      if (window.__holdGo && typeof message === "string" && message.startsWith("go ")) {
        window.__held.push([this, message]);
        return undefined;
      }
      return send.call(this, message, ...rest);
    };
    window.__release = () => {
      window.__holdGo = false;
      for (const [worker, message] of window.__held) send.call(worker, message);
      window.__held = [];
    };
  });
}

function watchStatus(page) {
  return page.addInitScript(() => {
    window.__statuses = [];
    new MutationObserver(() => window.__statuses.push(document.getElementById("status").textContent))
      .observe(document.documentElement, { subtree: true, childList: true, characterData: true });
  });
}

test("C14 a slow engine download shows \"Still loading the computer...\" and then the game plays, with no false failure", async ({ page }) => {
  test.setTimeout(60_000);
  await watchStatus(page);
  await page.route("**/*.wasm", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 9_000));
    await route.continue();
  });
  await page.goto("./");
  await expect(page.locator("#status")).toHaveText(STILL_LOADING, { timeout: 8_000 });
  await expect(page.locator("body")).toHaveAttribute("data-engine", "ready", { timeout: 20_000 });
  await expect(page.locator("#status")).toHaveText("Choose your colour and level, then press Start.");
  const statuses = await page.evaluate(() => window.__statuses);
  expect(statuses).not.toContain(ENGINE_FAILED_TEXT);
});

test("C14 while the page is hidden, a stalled engine download does not count towards the load timeout", async ({ page }) => {
  test.setTimeout(90_000);
  await controlVisibility(page, "hidden");
  await watchStatus(page);
  let release;
  const released = new Promise((resolve) => (release = resolve));
  await page.route("**/*.wasm", async (route) => {
    await released;
    await route.continue();
  });
  await page.goto("./");
  await page.waitForTimeout(25_000); // longer than the 20 s load timeout, all of it hidden
  await expect(page.locator("body")).toHaveAttribute("data-engine", "loading");
  release();
  await page.evaluate(() => window.__setVisibility("visible"));
  await expect(page.locator("body")).toHaveAttribute("data-engine", "ready", { timeout: 20_000 });
  expect(await page.evaluate(() => window.__statuses)).not.toContain(ENGINE_FAILED_TEXT);
});

test("C14 while the page is hidden, a search that stops answering does not show \"could not start\"", async ({ page }) => {
  test.setTimeout(60_000);
  await controlVisibility(page);
  await controlSearches(page);
  await watchStatus(page);
  await openGame(page);
  await page.evaluate(() => {
    window.__holdGo = true;
    window.__setVisibility("hidden");
  });
  await startGame(page, { colour: "black" }); // the computer moves first
  await expect(page.locator("#board")).toHaveAttribute("data-thinking", "true");
  await page.waitForTimeout(8_000); // longer than the search time plus its 5 s allowance
  await page.evaluate(() => {
    window.__setVisibility("visible");
    window.__release();
  });
  await expect(page.locator("#status")).toHaveText(/^Your move/, { timeout: 10_000 });
  expect(await page.evaluate(() => window.__statuses)).not.toContain(ENGINE_FAILED_TEXT);
});

test("C14 a search that stops answering while the page is visible still ends with the failure message", async ({ page }) => {
  test.setTimeout(60_000);
  await controlSearches(page);
  await openGame(page);
  await page.evaluate(() => {
    window.__holdGo = true;
  });
  await startGame(page, { colour: "black" });
  await expect(page.locator("#status")).toHaveText(ENGINE_FAILED_TEXT, { timeout: 10_000 });
});
