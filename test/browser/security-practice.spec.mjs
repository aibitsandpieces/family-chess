// Phase 2c criterion 8 and the security answer: saved practice, puzzle, checkmate and history data
// is checked field by field, corrupt or hostile data is thrown away, nothing in it becomes part of
// the page, and the new screens ask no other site for anything.
import { test, expect } from "@playwright/test";
import { CARDS_KEY, DRILLS_KEY, HISTORY_KEY, PUZZLES_KEY, openWith, raw } from "./practice-helpers.mjs";

test.use({ timezoneId: "Europe/London" });

const EVIL = '<img src=x onerror="window.__hacked=1">';
const HOSTILE = {
  [CARDS_KEY]: { version: 1, cleared: 2, games: [], cards: [{ key: EVIL, source: "warning", made: "2026-12-01", due: "2026-12-02", gap: 1, cleared: false, m: { date: "2026-12-01", level: "beginner", fenBefore: EVIL, played: "e2e4", better: "d2d4", lostPiece: "n", lostSquare: "e4", takenBack: false } }] },
  [HISTORY_KEY]: { version: 1, games: Array.from({ length: 12 }, (_, i) => ({ id: `${i}`, date: "2026-12-01", level: EVIL, result: "win", onYourOwn: true, coach: true, playerMoves: 10, counts: null })) },
  [PUZZLES_KEY]: { version: 1, total: 5, days: { "2026-12-10": { solved: [EVIL], shown: [] } } },
  [DRILLS_KEY]: { version: 1, won: { kq: EVIL, kr: 0, rr: 0 }, next: { kq: 0, kr: 0, rr: 0 } },
};

function watch(page) {
  const seen = { otherSites: [], dialogs: 0, errors: [] };
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (!["127.0.0.1", "localhost"].includes(u.hostname) && u.protocol !== "data:" && u.protocol !== "blob:") seen.otherSites.push(r.url());
  });
  page.on("dialog", (d) => {
    seen.dialogs++;
    d.dismiss();
  });
  page.on("pageerror", (e) => seen.errors.push(String(e)));
  return seen;
}

test("C8 security: hostile saved data in every new key is thrown away and never becomes part of the page", async ({ page }) => {
  const seen = watch(page);
  await page.addInitScript(() => {
    window.__violations = [];
    document.addEventListener("securitypolicyviolation", (e) => window.__violations.push(e.violatedDirective));
  });
  await openWith(page, HOSTILE);
  // each key was refused: thrown away, or replaced by a fresh empty record
  // the bad card is dropped and the rest of the store kept (changed after the Phase 2c fresh review)
  expect(JSON.parse(await raw(page, CARDS_KEY))).toEqual({ version: 1, cards: [], cleared: 2, games: [] });
  await expect(page.locator("#practice-offer")).toBeHidden();
  for (const id of ["open-progress", "open-puzzles", "open-mates"]) {
    await page.locator(`#${id}`).click();
    const back = id === "open-progress" ? "#progress-back" : id === "open-puzzles" ? "#puzzles-back" : "#mates-back";
    if (id === "open-progress") {
      await expect(page.locator("#progress")).toHaveAttribute("data-enough", "false");
      await expect(page.locator("#progress-body [data-row=puzzles]")).toHaveText("Puzzles solved: 0 (this week: 0)");
    }
    if (id === "open-mates") await expect(page.locator("#mates .done-mark:visible")).toHaveCount(0);
    if (id === "open-puzzles") await expect(page.locator("#puzzles")).toHaveAttribute("data-state", "puzzle");
    await page.locator(back).click();
  }
  expect(await raw(page, HISTORY_KEY)).toBeNull();
  expect(await raw(page, PUZZLES_KEY)).toBeNull();
  expect(await raw(page, DRILLS_KEY)).toBeNull();
  expect(await page.evaluate(() => window.__hacked)).toBeUndefined();
  expect(await page.locator("img").count()).toBe(0);
  expect(await page.locator("body").innerHTML()).not.toContain("onerror");
  expect(seen.dialogs).toBe(0);
  expect(seen.errors).toEqual([]);
  expect(seen.otherSites).toEqual([]);
  expect(await page.evaluate(() => window.__violations)).toEqual([]);
});

test("C8 security: data that is not even JSON is thrown away", async ({ page }) => {
  const seen = watch(page);
  await openWith(page, { [CARDS_KEY]: "{not json", [HISTORY_KEY]: "[]]", [PUZZLES_KEY]: "null", [DRILLS_KEY]: "42" });
  await page.locator("#open-progress").click();
  await expect(page.locator("#progress")).toHaveAttribute("data-enough", "false");
  expect(await raw(page, CARDS_KEY)).toBeNull();
  expect(await raw(page, HISTORY_KEY)).toBeNull();
  expect(seen.errors).toEqual([]);
});

test("C8 security: the new screens ask no other site for anything and break no policy", async ({ page }) => {
  const seen = watch(page);
  await page.addInitScript(() => {
    window.__violations = [];
    document.addEventListener("securitypolicyviolation", (e) => window.__violations.push(e.violatedDirective));
  });
  await openWith(page);
  await page.locator("#open-puzzles").click();
  await expect(page.locator("#puzzles")).toHaveAttribute("data-input", "on");
  await page.locator("#puzzles-back").click();
  await page.locator("#open-mates").click();
  await page.locator("#mates-choices button[data-drill=rr]").click();
  await expect(page.locator("#mates")).toHaveAttribute("data-input", "on");
  await page.locator("#mates-back").click();
  await page.locator("#mates-back").click();
  await page.locator("#open-progress").click();
  await page.locator("#progress-back").click();
  const violations = await page.evaluate(() => window.__violations);
  await page.goto("licences.html");
  await expect(page.locator("#licence-puzzles")).toContainText("CC0");
  await expect(page.locator("#licence-puzzles a[href='https://database.lichess.org/#puzzles']")).toHaveCount(1);
  expect(seen.otherSites).toEqual([]);
  expect(seen.errors).toEqual([]);
  expect(violations).toEqual([]);
});
