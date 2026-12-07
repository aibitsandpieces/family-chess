// Phase 2c criteria 5 and 7: the progress view and the move up or down suggestion in the browser,
// from game records written into the device storage before loading.
import { test, expect } from "@playwright/test";
import { CARDS_KEY, HISTORY_KEY, PUZZLES_KEY, TODAY, openWith, stored } from "./practice-helpers.mjs";

test.use({ timezoneId: "Europe/London" });

let n = 0;
function g(over = {}) {
  n++;
  return {
    id: (0x1000 + n).toString(16), date: "2026-12-01", level: "beginner", result: "win", onYourOwn: true, coach: true, playerMoves: 25,
    counts: { unprotected: 0, capture: 0, mate: 0 }, ...over,
  };
}
const history = (games) => ({ version: 1, games });

// The 10 before: 6 games with lessons (2 pieces given away each, 1 free piece missed each, one
// mate missed), 4 without; 3 on your own; 6 losses and 4 draws at Beginner.
// The last 10: 1 piece given away in 3 games, 1 free piece missed in 7, 2 mates missed in 3
// games at Learner; 7 on your own; Beginner 5 wins and 2 losses, Learner 3 draws.
function twenty() {
  return [
    ...Array.from({ length: 6 }, (_, i) => g({ counts: { unprotected: 2, capture: 1, mate: i === 0 ? 1 : 0 }, result: "loss", onYourOwn: i < 3 })),
    ...Array.from({ length: 4 }, () => g({ counts: null, result: "draw", onYourOwn: false })),
    ...Array.from({ length: 7 }, (_, i) => g({ counts: { unprotected: i < 3 ? 1 : 0, capture: 1, mate: 0 }, result: i < 5 ? "win" : "loss", onYourOwn: i < 4 })),
    ...Array.from({ length: 3 }, () => g({ counts: { unprotected: 0, capture: 0, mate: 2 }, level: "learner", result: "draw" })),
  ];
}
const row = (page, id) => page.locator(`#progress-body [data-row=${id}]`);

test("C5 progress: the last 10 games against the 10 before show the right counts", async ({ page }) => {
  const cards = { version: 1, cards: [], cleared: 4, games: [] };
  const puzzles = { version: 1, total: 23, days: { [TODAY]: { solved: ["aaaaa", "bbbbb"], shown: [] }, "2026-12-08": { solved: ["ccccc"], shown: [] }, "2026-11-20": { solved: ["ddddd"], shown: [] } } };
  await openWith(page, { [HISTORY_KEY]: history(twenty()), [CARDS_KEY]: cards, [PUZZLES_KEY]: puzzles });
  await page.locator("#open-progress").click();
  await expect(page.locator("#progress")).toHaveAttribute("data-enough", "true");
  await expect(page.locator("#progress-heading")).toHaveText("How you are doing");
  await expect(page.locator("#board")).toBeHidden();
  await expect(row(page, "lessons")).toHaveAttribute("data-last", "10");
  await expect(row(page, "lessons")).toHaveAttribute("data-before", "6");
  await expect(row(page, "given")).toHaveAttribute("data-last", "3");
  await expect(row(page, "given")).toHaveAttribute("data-before", "12");
  await expect(row(page, "missed")).toHaveAttribute("data-last", "7");
  await expect(row(page, "missed")).toHaveAttribute("data-before", "6");
  await expect(row(page, "mates")).toHaveAttribute("data-last", "6");
  await expect(row(page, "mates")).toHaveAttribute("data-before", "1");
  await expect(row(page, "own")).toHaveAttribute("data-last", "7");
  await expect(row(page, "own")).toHaveAttribute("data-before", "3");
  await expect(row(page, "own")).toContainText("Games on your own");
  await expect(row(page, "own")).toContainText("7 of 10");
  await expect(row(page, "results-beginner")).toHaveAttribute("data-last", "5/0/2");
  await expect(row(page, "results-beginner")).toHaveAttribute("data-before", "0/4/6");
  await expect(row(page, "results-beginner")).toContainText("won 5, drew 0, lost 2");
  await expect(row(page, "results-learner")).toHaveAttribute("data-last", "0/3/0");
  await expect(row(page, "results-learner")).toHaveAttribute("data-before", "");
  await expect(row(page, "results-improver")).toHaveCount(0);
  await expect(row(page, "given")).toContainText("Pieces given away");
  await expect(row(page, "missed")).toContainText("Free pieces missed");
  await expect(row(page, "mates")).toContainText("Checkmates missed");
  await expect(page.locator("#progress-body [data-row=cleared]")).toHaveText("Mistakes cleared: 4");
  await expect(page.locator("#progress-body [data-row=puzzles]")).toHaveText("Puzzles solved: 23 (this week: 3)");
  // simple bars, as wide as the numbers allow
  const widths = await row(page, "given").locator(".bar").evaluateAll((bars) => bars.map((b) => b.style.width));
  expect(widths).toEqual(["15%", "100%"]); // per game: 3 in 10 against 12 in 6 (changed after the Phase 2c fresh review)
  // plain numbers, no verdict words
  const words = (await page.locator("#progress").innerText()).toLowerCase();
  for (const w of ["better", "worse", "improv", "great", "well done"]) expect(words).not.toContain(w);
});

test("C5 progress: with 10 to 19 games only the last 10 are shown", async ({ page }) => {
  await openWith(page, { [HISTORY_KEY]: history(twenty().slice(5)) });
  await page.locator("#open-progress").click();
  await expect(page.locator("#progress")).toHaveAttribute("data-enough", "true");
  await expect(row(page, "own")).toHaveAttribute("data-before", "");
  await expect(row(page, "own")).toHaveAttribute("data-last", "7");
  await expect(row(page, "own")).toContainText("7 of 10");
  await expect(page.locator("#progress-body .row-head")).not.toContainText("The 10 before");
});

test("C5 progress: nothing is shown when there is too little data", async ({ page }) => {
  await openWith(page, { [HISTORY_KEY]: history(twenty().slice(0, 4)) });
  await page.locator("#open-progress").click();
  await expect(page.locator("#progress")).toHaveAttribute("data-enough", "false");
  await expect(page.locator("#progress")).toHaveAttribute("data-need", "6");
  await expect(page.locator("#progress-body")).toContainText("Play 6 more games to see how you are doing.");
  await expect(page.locator("#progress-body .row")).toHaveCount(0);
  await page.locator("#progress-back").click();
  await expect(page.locator("#setup")).toBeVisible();
  await expect(page.locator("#board")).toBeHidden(); // Phase 2d: no board on the start screen (agreed, O2)
});

// ---- The suggestion (criterion 7) ----

const tenAt = (level, wins, draws, extra = {}) => Array.from({ length: 10 }, (_, i) => g({ level, result: i < wins ? "win" : i < wins + draws ? "draw" : "loss", ...extra }));
const hint = (page) => page.locator("#level-hint");
const checkedLevel = (page) => page.locator("#setup input[name=level]:checked").getAttribute("value");

test("C7 levels: 7 out of 10 unaided games at a level suggests moving up; the choice is the player's", async ({ page }) => {
  await openWith(page, { [HISTORY_KEY]: history(tenAt("beginner", 6, 2)), "family-chess:prefs": { colour: "white", level: "beginner" } });
  await expect(hint(page)).toBeVisible();
  await expect(hint(page)).toHaveAttribute("data-suggest", "up:learner");
  await expect(page.locator("#level-hint-text")).toHaveText("In your last 10 games at Beginner on your own you won 6, drew 2 and lost 2. Ready to try Learner?");
  await expect(page.locator("#level-hint-choose")).toHaveText("Choose Learner");
  // it never changes the level by itself
  expect(await checkedLevel(page)).toBe("beginner");
  await page.reload();
  await expect(page.locator("body")).toHaveAttribute("data-engine", "ready", { timeout: 20_000 });
  expect(await checkedLevel(page)).toBe("beginner");
  expect((await stored(page, "family-chess:prefs")).level).toBe("beginner");
  // the button only picks the level; no game starts
  await page.locator("#level-hint-choose").click();
  expect(await checkedLevel(page)).toBe("learner");
  await expect(page.locator("#setup")).toBeVisible();
  await expect(page.locator("#controls")).toBeHidden();
  expect(await stored(page, "family-chess:game")).toBeNull();
  await expect(hint(page)).toBeHidden(); // no record at Learner yet
});

test("C7 levels: below 3 out of 10 suggests moving down; exactly the thresholds' other side shows nothing", async ({ page }) => {
  await openWith(page, { [HISTORY_KEY]: history(tenAt("improver", 2, 1)), "family-chess:prefs": { colour: "white", level: "improver" } });
  await expect(hint(page)).toHaveAttribute("data-suggest", "down:learner");
  await expect(page.locator("#level-hint-text")).toHaveText("In your last 10 games at Improver on your own you won 2, drew 1 and lost 7. Learner might be more fun for now.");
  // another level picked: its own record (none) gives nothing
  await page.locator("label:has(input[name=level][value=club])").click();
  await expect(hint(page)).toBeHidden();
  await openWith(page, { [HISTORY_KEY]: history(tenAt("improver", 3, 0)), "family-chess:prefs": { colour: "white", level: "improver" } });
  await expect(hint(page)).toBeHidden();
  await openWith(page, { [HISTORY_KEY]: history(tenAt("beginner", 6, 1)), "family-chess:prefs": { colour: "white", level: "beginner" } });
  await expect(hint(page)).toBeHidden();
  await openWith(page, { [HISTORY_KEY]: history(tenAt("beginner", 9, 0, { onYourOwn: false })), "family-chess:prefs": { colour: "white", level: "beginner" } });
  await expect(hint(page)).toBeHidden();
});
