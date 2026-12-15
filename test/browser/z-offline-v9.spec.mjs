// Version 10 (replacing the Phase 2h test of 8 to 9, the same steps): a player on Version 9 (the
// release merged at 31b75c0, taken from git) gets Version 10 the agreed way: "Version 10 is ready." and
// "Use it now" on the start screen. Everything saved is kept as it was, the manifest now names the app
// "Chess" (the owner's request, 15 December 2026) with the same id, start address and knight icons, and
// Version 10 then works with no internet.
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

const VERSION_9 = "31b75c0"; // Phase 2h merged into main: Version 9, 15 December 2026
const ICONS = ["icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-192.png", "icons/icon-maskable-512.png"];
const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const hashes = (dir) => Object.fromEntries(ICONS.map((f) => [f, sha256(readFileSync(join(dir, f)))]));

let root;
let versionNine;
test.beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "family-chess-v9-"));
  const repo = new URL("../../", import.meta.url).pathname;
  const tar = join(root, "v9.tar");
  execFileSync("git", ["archive", "--format=tar", `--output=${tar}`, VERSION_9, "public"], { cwd: repo });
  execFileSync("tar", ["-xf", tar, "-C", root]);
  versionNine = join(root, "public");
});
test.afterAll(() => rmSync(root, { recursive: true, force: true }));

// The SHA-256 of each icon as the page gets it (from the service worker's cache once it is in charge),
// and the icons the manifest lists.
const servedIcons = (page, files) => page.evaluate(async (list) => {
  const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const out = {};
  for (const f of list) out[f] = hex(await crypto.subtle.digest("SHA-256", await (await fetch(f)).arrayBuffer()));
  const manifest = await (await fetch("manifest.webmanifest")).json();
  return { icons: out, listed: manifest.icons.map((i) => i.src).sort(), name: manifest.name, shortName: manifest.short_name, id: manifest.id, start: manifest.start_url };
}, files);

test("C1 update: from Version 9 to Version 10 through \"Use it now\"; everything saved is kept, the app is now called Chess with the same id and knight icons, and Version 10 then works offline", async ({ browser }) => {
  test.setTimeout(180_000);
  expect(RELEASE.number).toBe(10);
  const nine = hashes(versionNine);
  const ten = hashes(PUBLIC_DIR);
  expect(ten, "the knight icons are unchanged").toEqual(nine);

  let dir = versionNine;
  const site = await ownServer({ dir: () => dir });
  const context = await browser.newContext({ viewport: { width: 412, height: 915 } });
  const page = await context.newPage();
  try {
    await page.goto(`${site.url}licences.html`);
    await page.evaluate(() => localStorage.setItem("family-chess:board", JSON.stringify({ version: 1, colour: "green" })));
    await openGame(page, site.url);
    await workerInCharge(page);
    await expect(page.locator("#version-line")).toHaveText("Version 9, 15 December 2026");
    const before = await servedIcons(page, ICONS);
    expect(before.name).toBe("Family chess");
    expect(before.shortName).toBe("Family chess");

    // Version 10 is put up; Version 9 finds it and offers it on its start screen
    dir = PUBLIC_DIR;
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    await expect(page.locator("#update-offer")).toHaveAttribute("data-state", "ready", { timeout: 30_000 });
    await expect(page.locator("#update-offer-text")).toHaveText("Version 10 is ready.");
    const saved = await storageSnapshot(page);
    await Promise.all([page.waitForEvent("load"), page.locator("#update-use").click()]);

    // the new version, on the start screen, with everything saved kept as it was
    await expect(page.locator("body")).toHaveAttribute("data-engine", "ready", { timeout: 20_000 });
    await expect(page.locator("#version-line")).toHaveText(versionLine(RELEASE));
    await expect(page.locator("#version-line")).toHaveText("Version 10, 15 December 2026");
    await expect(page.locator("body")).toHaveAttribute("data-screen", "setup");
    expect(await page.locator("body").getAttribute("data-board-colour")).toBe("green");
    expect(await storageSnapshot(page)).toEqual(saved);
    const after = await servedIcons(page, ICONS);
    expect(after.icons).toEqual(ten);
    expect(after.listed).toEqual([...ICONS].sort());
    expect(after.name).toBe("Chess");
    expect(after.shortName).toBe("Chess");
    expect(after.id).toBe(before.id);
    expect(after.start).toBe(before.start);
    await expect(page).toHaveTitle("Chess");

    // no internet: Version 10 still opens, and a game can be played
    await site.stop();
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator("body")).toHaveAttribute("data-engine", "ready", { timeout: 20_000 });
    await expect(page.locator("#version-line")).toHaveText("Version 10, 15 December 2026");
    expect((await servedIcons(page, ICONS)).name).toBe("Chess");
    await page.locator("#start").click();
    await expect(page.locator("#controls")).toBeVisible();
  } finally {
    await context.close();
    await site.stop();
  }
});
