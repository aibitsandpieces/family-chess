// Version 11 (replacing the test of 9 to 10, the same steps): a player on Version 10 (the release
// merged at 95b8461, taken from git) gets Version 11 the agreed way: "Version 11 is ready." and
// "Use it now" on the start screen. Everything saved is kept as it was (the board colour, the practice
// cards); the practice offer now has no number ("A mistake is ready to practise." for one card); the
// app keeps its name, id, start address and knight icons; and Version 11 then works with no internet,
// where the back arrow keeps a game in progress for "Continue your game".
import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PUBLIC_DIR } from "../../scripts/build-sw.mjs";
import { RELEASE } from "../../public/js/version.js";
import { versionLine } from "../../public/js/version-line.js";
import { addCard, cardFromMoment, emptyCards } from "../../public/js/practice.js";
import { GAME_KEY, openGame } from "./helpers.mjs";
import { ownServer, storageSnapshot, workerInCharge } from "./offline-helpers.mjs";

test.use({ timezoneId: "Europe/London" });

const VERSION_10 = "95b8461"; // Phase 2i merged into main: Version 10, 15 December 2026
const ICONS = ["icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-192.png", "icons/icon-maskable-512.png"];
const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const hashes = (dir) => Object.fromEntries(ICONS.map((f) => [f, sha256(readFileSync(join(dir, f)))]));
const FREE_QUEEN = "4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 1";
// one practice card, due long ago (so it is due whatever today is)
const cards = () => addCard(emptyCards(), cardFromMoment({
  type: "capture", ply: 20, moveNumber: 11, fenBefore: FREE_QUEEN, played: "e1f1", playedPiece: "k", better: "d2d5", betterPiece: "r",
  betterScore: 900, betterOutcome: 9, points: 9, captured: "q", free: true,
}, "2026-12-01"));

let root;
let versionTen;
test.beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "family-chess-v10-"));
  const repo = new URL("../../", import.meta.url).pathname;
  const tar = join(root, "v10.tar");
  execFileSync("git", ["archive", "--format=tar", `--output=${tar}`, VERSION_10, "public"], { cwd: repo });
  execFileSync("tar", ["-xf", tar, "-C", root]);
  versionTen = join(root, "public");
});
test.afterAll(() => rmSync(root, { recursive: true, force: true }));

// The SHA-256 of each icon as the page gets it (from the service worker's cache once it is in charge),
// and the manifest's names, id and start address.
const served = (page, files) => page.evaluate(async (list) => {
  const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const out = {};
  for (const f of list) out[f] = hex(await crypto.subtle.digest("SHA-256", await (await fetch(f)).arrayBuffer()));
  const manifest = await (await fetch("manifest.webmanifest")).json();
  return { icons: out, name: manifest.name, shortName: manifest.short_name, id: manifest.id, start: manifest.start_url };
}, files);

test("2j update: from Version 10 to Version 11 through \"Use it now\"; everything saved is kept, the practice offer has no number, and Version 11 then works offline, keeping a game in progress behind the back arrow", async ({ browser }) => {
  test.setTimeout(180_000);
  expect(RELEASE.number).toBe(11);
  const ten = hashes(versionTen);
  expect(hashes(PUBLIC_DIR), "the knight icons are unchanged").toEqual(ten);

  let dir = versionTen;
  const site = await ownServer({ dir: () => dir });
  const context = await browser.newContext({ viewport: { width: 412, height: 915 } });
  const page = await context.newPage();
  try {
    await page.goto(`${site.url}licences.html`);
    await page.evaluate((c) => {
      localStorage.setItem("family-chess:board", JSON.stringify({ version: 1, colour: "green" }));
      localStorage.setItem("family-chess:cards", JSON.stringify(c));
    }, cards());
    await openGame(page, site.url);
    await workerInCharge(page);
    await expect(page.locator("#version-line")).toHaveText("Version 10, 15 December 2026");
    await expect(page.locator("#practice-offer-text")).toHaveText("You have 1 mistake to practise.");
    const before = await served(page, ICONS);

    // Version 11 is put up; Version 10 finds it and offers it on its start screen
    dir = PUBLIC_DIR;
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    await expect(page.locator("#update-offer")).toHaveAttribute("data-state", "ready", { timeout: 30_000 });
    await expect(page.locator("#update-offer-text")).toHaveText("Version 11 is ready.");
    const saved = await storageSnapshot(page);
    await Promise.all([page.waitForEvent("load"), page.locator("#update-use").click()]);

    // the new version, on the start screen, with everything saved kept as it was
    await expect(page.locator("body")).toHaveAttribute("data-engine", "ready", { timeout: 20_000 });
    await expect(page.locator("#version-line")).toHaveText(versionLine(RELEASE));
    await expect(page.locator("#version-line")).toHaveText("Version 11, 16 December 2026");
    await expect(page.locator("body")).toHaveAttribute("data-screen", "setup");
    expect(await page.locator("body").getAttribute("data-board-colour")).toBe("green");
    expect(await storageSnapshot(page)).toEqual(saved);
    // one card due reads as one (agreed edit after the Phase 2j fresh review)
    await expect(page.locator("#practice-offer-text")).toHaveText("A mistake is ready to practise.");
    const after = await served(page, ICONS);
    expect(after.icons).toEqual(ten);
    expect(after.name).toBe("Chess");
    expect(after.shortName).toBe("Chess");
    expect(after.id).toBe(before.id);
    expect(after.start).toBe(before.start);

    // no internet: Version 11 still opens; a game can be played, kept behind the back arrow and continued
    await site.stop();
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator("body")).toHaveAttribute("data-engine", "ready", { timeout: 20_000 });
    await expect(page.locator("#version-line")).toHaveText("Version 11, 16 December 2026");
    await page.locator("#start").click();
    await expect(page.locator("#controls")).toBeVisible();
    await expect(page.locator("body")).toHaveAttribute("data-screen", "game");
    const game = await page.evaluate((k) => localStorage.getItem(k), GAME_KEY);
    await page.locator("#game-back").click();
    await expect(page.locator("body")).toHaveAttribute("data-screen", "setup");
    await expect(page.locator("#kept-continue")).toHaveText("Continue your game");
    await page.locator("#kept-continue").click();
    await expect(page.locator("body")).toHaveAttribute("data-screen", "game");
    expect(JSON.parse(await page.evaluate((k) => localStorage.getItem(k), GAME_KEY)).moves.slice(0, JSON.parse(game).moves.length)).toEqual(JSON.parse(game).moves);
  } finally {
    await context.close();
    await site.stop();
  }
});
