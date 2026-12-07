// Phase 2f criterion 1: Chrome's own installability checks pass. They can only be read in the full
// Chromium with a normal (not incognito) profile, so this test starts one with a fresh profile
// folder; the headless shell answers nothing even for a broken manifest. Nothing is added to the game.
import { test, expect, chromium } from "@playwright/test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ownServer, workerInCharge } from "./offline-helpers.mjs";

test("C1 install: Chrome finds the game installable: the manifest has no errors and there are no installability errors", async () => {
  test.setTimeout(90_000);
  const site = await ownServer();
  const profile = mkdtempSync(join(tmpdir(), "family-chess-profile-"));
  const context = await chromium.launchPersistentContext(profile, { channel: "chromium", serviceWorkers: "allow" });
  try {
    const page = context.pages()[0] ?? (await context.newPage());
    await page.goto(site.url);
    await expect(page.locator("body")).toHaveAttribute("data-engine", "ready", { timeout: 20_000 });
    await workerInCharge(page);
    const cdp = await context.newCDPSession(page);
    const manifest = await cdp.send("Page.getAppManifest");
    expect(manifest.url).toBe(`${site.url}manifest.webmanifest`);
    expect(manifest.errors).toEqual([]);
    expect(JSON.parse(manifest.data)).toMatchObject({ name: "Family chess", display: "standalone" });
    const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors");
    expect(installabilityErrors).toEqual([]);
  } finally {
    await context.close();
    rmSync(profile, { recursive: true, force: true });
    await site.stop();
  }
});

test("C1 install: the check can fail: with the manifest taken away Chrome reports the game is not installable", async () => {
  test.setTimeout(90_000);
  // the same page with no manifest: proves the check above reads something real
  const site = await ownServer();
  const profile = mkdtempSync(join(tmpdir(), "family-chess-profile-"));
  const context = await chromium.launchPersistentContext(profile, { channel: "chromium", serviceWorkers: "allow" });
  try {
    await context.route("**/manifest.webmanifest", (route) => route.fulfill({ status: 404, body: "" }));
    const page = context.pages()[0] ?? (await context.newPage());
    await page.goto(site.url);
    await expect(page.locator("body")).toHaveAttribute("data-engine", "ready", { timeout: 20_000 });
    const cdp = await context.newCDPSession(page);
    const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors");
    expect(installabilityErrors.length).toBeGreaterThan(0);
  } finally {
    await context.close();
    rmSync(profile, { recursive: true, force: true });
    await site.stop();
  }
});
