// Phase 2h: a player on Version 8 (the release merged at fce1ded, taken from git) gets Version 9 the
// agreed way: "Version 9 is ready." and "Use it now" on the start screen. Everything saved is kept as
// it was, the home-screen icons and the manifest come from Version 9 (the knight), and Version 9 then
// works with no internet.
import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PUBLIC_DIR } from "../../scripts/build-sw.mjs";
import { RELEASE } from "../../public/js/version.js";
import { versionLine } from "../../public/js/version-line.js";
import { openGame } from "./helpers.mjs";
import { ownServer, storageSnapshot, workerInCharge } from "./offline-helpers.mjs";

test.use({ timezoneId: "Europe/London" });

const VERSION_8 = "fce1ded"; // Phase 2g merged into main: Version 8, 14 December 2026
const ICONS = ["icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-192.png", "icons/icon-maskable-512.png"];
const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const hashes = (dir) => Object.fromEntries(ICONS.map((f) => [f, sha256(readFileSync(join(dir, f)))]));

let root;
let versionEight;
test.beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "family-chess-v8-"));
  const repo = new URL("../../", import.meta.url).pathname;
  const tar = join(root, "v8.tar");
  execFileSync("git", ["archive", "--format=tar", `--output=${tar}`, VERSION_8, "public"], { cwd: repo });
  execFileSync("tar", ["-xf", tar, "-C", root]);
  versionEight = join(root, "public");
});
test.afterAll(() => rmSync(root, { recursive: true, force: true }));

// The SHA-256 of each icon as the page gets it (from the service worker's cache once it is in charge),
// and the icons the manifest lists.
const servedIcons = (page, files) => page.evaluate(async (list) => {
  const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const out = {};
  for (const f of list) out[f] = hex(await crypto.subtle.digest("SHA-256", await (await fetch(f)).arrayBuffer()));
  const manifest = await (await fetch("manifest.webmanifest")).json();
  return { icons: out, listed: manifest.icons.map((i) => i.src).sort() };
}, files);

test("2h update: from Version 8 to Version 9 through \"Use it now\"; everything saved is kept, the icons are the new knight, and Version 9 then works offline", async ({ browser }) => {
  test.setTimeout(180_000);
  expect(RELEASE.number).toBe(9);
  const eight = hashes(versionEight);
  const nine = hashes(PUBLIC_DIR);
  for (const f of ICONS) expect(nine[f], `${f} is a new picture`).not.toBe(eight[f]);

  let dir = versionEight;
  const site = await ownServer({ dir: () => dir });
  const context = await browser.newContext({ viewport: { width: 412, height: 915 } });
  const page = await context.newPage();
  try {
    await page.goto(`${site.url}licences.html`);
    await page.evaluate(() => localStorage.setItem("family-chess:board", JSON.stringify({ version: 1, colour: "green" })));
    await openGame(page, site.url);
    await workerInCharge(page);
    await expect(page.locator("#version-line")).toHaveText("Version 8, 14 December 2026");
    expect((await servedIcons(page, ICONS)).icons).toEqual(eight);

    // Version 9 is put up; Version 8 finds it and offers it on its start screen
    dir = PUBLIC_DIR;
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    await expect(page.locator("#update-offer")).toHaveAttribute("data-state", "ready", { timeout: 30_000 });
    await expect(page.locator("#update-offer-text")).toHaveText("Version 9 is ready.");
    const saved = await storageSnapshot(page);
    await Promise.all([page.waitForEvent("load"), page.locator("#update-use").click()]);

    // the new version, on the start screen, with everything saved kept as it was
    await expect(page.locator("body")).toHaveAttribute("data-engine", "ready", { timeout: 20_000 });
    await expect(page.locator("#version-line")).toHaveText(versionLine(RELEASE));
    await expect(page.locator("#version-line")).toHaveText("Version 9, 15 December 2026");
    await expect(page.locator("body")).toHaveAttribute("data-screen", "setup");
    expect(await page.locator("body").getAttribute("data-board-colour")).toBe("green");
    expect(await storageSnapshot(page)).toEqual(saved);
    const after = await servedIcons(page, ICONS);
    expect(after.icons).toEqual(nine);
    expect(after.listed).toEqual([...ICONS].sort());

    // no internet: Version 9 still opens, with the knight, and a game can be played
    await site.stop();
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator("body")).toHaveAttribute("data-engine", "ready", { timeout: 20_000 });
    await expect(page.locator("#version-line")).toHaveText("Version 9, 15 December 2026");
    expect((await servedIcons(page, ICONS)).icons).toEqual(nine);
    await page.locator("#start").click();
    await expect(page.locator("#controls")).toBeVisible();
  } finally {
    await context.close();
    await site.stop();
  }
});
