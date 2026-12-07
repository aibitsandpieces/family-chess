// Phase 2d, after the fresh review (2026-12-07): roles and focus (S6), the start screen's engine
// messages with a finished game kept (N1), the older saved game's checklist line (N5) and the note
// that a long list of facts scrolls (N6).
import { test, expect } from "@playwright/test";
import { GAME_KEY, START_FEN, waitForPlayerTurn } from "./helpers.mjs";
import { LONG_OPENING, openSavedGame } from "./look-helpers.mjs";

const focused = (page) => page.evaluate(() => document.activeElement?.id ?? "");

test("S6 focus: it moves to the checklist's question, stays there on each step, and returns to the Checklist button; More and Close move it too", async ({ page }) => {
  await openSavedGame(page, { moves: LONG_OPENING });
  await waitForPlayerTurn(page);
  await page.locator("#checklist-open").click();
  await expect.poll(() => focused(page)).toBe("checklist-question");
  await page.locator("#checklist-next").click();
  await expect.poll(() => focused(page)).toBe("checklist-question");
  await page.locator("#checklist-prev").click();
  await expect.poll(() => focused(page)).toBe("checklist-question");
  await page.locator("#checklist-close").click();
  await expect.poll(() => focused(page)).toBe("checklist-open");
  // "Back to the game" on the last step does the same
  await page.locator("#checklist-open").click();
  for (let i = 0; i < 5; i++) await page.locator("#checklist-next").click();
  await page.locator("#checklist-next").click();
  await expect.poll(() => focused(page)).toBe("checklist-open");
  await page.locator("#more").click();
  await expect.poll(() => focused(page)).toBe("resign");
  await page.locator("#more-close").click();
  await expect.poll(() => focused(page)).toBe("more");
});

test("S6 roles: the taken pieces are labelled images, the capture sentence and the facts are read out when they change", async ({ page }) => {
  await openSavedGame(page, { moves: ["e2e4", "d7d5", "e4d5", "d8d5"] });
  for (const id of ["#computer-taken", "#player-taken"]) {
    await expect(page.locator(id)).toHaveAttribute("role", "img");
    await expect(page.locator(id)).toHaveAttribute("aria-label", /^Pieces (the computer has|you have) taken: a pawn\.$/);
  }
  await expect(page.locator("#capture-note")).toHaveAttribute("role", "status");
  await expect(page.locator("#capture-note")).toHaveAttribute("aria-live", "polite");
  await expect(page.locator("#checklist-facts")).toHaveAttribute("aria-live", "polite");
  await expect(page.getByRole("img", { name: "Pieces you have taken: a pawn." })).toHaveCount(1);
});

test("N1 status: the start screen shows the engine's failure message while a finished game is kept", async ({ page }) => {
  await page.goto("licences.html");
  await page.evaluate(([key, value]) => {
    localStorage.clear();
    localStorage.setItem(key, JSON.stringify(value));
  }, [GAME_KEY, { version: 1, startFen: START_FEN, moves: ["e2e4", "e7e5"], colour: "white", level: "beginner", undoCount: 0, resigned: true }]);
  await page.route("**/*.wasm", (route) => route.abort());
  await page.goto("./");
  await expect(page.locator("body")).toHaveAttribute("data-engine", "failed", { timeout: 25_000 });
  await expect(page.locator("#status")).toHaveText("You resigned. The computer wins."); // the finished game's screen
  await page.locator("#game-back").click();
  await expect(page.locator("#last-game")).toBeVisible();
  await expect(page.locator("#status")).toBeVisible();
  await expect(page.locator("#status")).toHaveText("The computer could not start. Please reload the page.");
});

test("N5 checklist: a game saved before the coach data existed says plainly that Show me is not available", async ({ page }) => {
  await openSavedGame(page, { moves: LONG_OPENING, version: 1 });
  await waitForPlayerTurn(page);
  await page.locator("#checklist-open").click();
  await expect(page.locator("#checklist-show-me")).toBeHidden();
  await expect(page.locator("#checklist-think")).toHaveText("Show me is not available for this older saved game.");
  for (let i = 0; i < 5; i++) await page.locator("#checklist-next").click();
  await expect(page.locator("#checklist-think")).toHaveText("Think it through, then go back and play your move.");
});

test("N6 checklist: a list of facts longer than its box says it scrolls, until it is scrolled to the end", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openSavedGame(page, { moves: LONG_OPENING });
  await waitForPlayerTurn(page);
  await page.locator("#checklist-open").click();
  await page.locator("#checklist-show-me").click(); // step 1: short
  await expect(page.locator("#checklist-more")).toBeHidden();
  for (let i = 0; i < 4; i++) await page.locator("#checklist-next").click();
  await page.locator("#checklist-show-me").click(); // step 5: long
  await expect(page.locator("#checklist-more")).toBeVisible();
  await expect(page.locator("#checklist-more")).toHaveText("Scroll down for more.");
  await page.locator("#checklist-facts").evaluate((e) => (e.scrollTop = e.scrollHeight));
  await expect(page.locator("#checklist-more")).toBeHidden();
});

test("N3 checklist: on a 320 px wide phone the step names are at least 11 px and each fits its box", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openSavedGame(page, { moves: LONG_OPENING });
  await waitForPlayerTurn(page);
  await page.locator("#checklist-open").click();
  const steps = await page.locator("#checklist-steps li").evaluateAll((lis) => lis.map((li) => ({
    size: parseFloat(getComputedStyle(li).fontSize), fits: li.scrollWidth <= li.clientWidth + 0.5, text: li.textContent,
    lines: Math.round(li.getBoundingClientRect().height / (parseFloat(getComputedStyle(li).lineHeight) || 13)),
  })));
  expect(steps).toHaveLength(6);
  for (const s of steps) {
    expect(s.size, s.text).toBeGreaterThanOrEqual(11);
    expect(s.fits, s.text).toBe(true);
  }
});

test("R1 Coach switch: a tap anywhere on its 44 px row, even at the far edge, turns it off and on", async ({ page }) => {
  await page.goto("licences.html");
  await page.evaluate(() => localStorage.clear());
  await page.goto("./");
  await expect(page.locator("#setup")).toBeVisible();
  const row = await page.locator("#setup .switch").boundingBox();
  expect(row.height).toBeGreaterThanOrEqual(43.5);
  const before = await page.locator("#coach-switch").isChecked();
  // the far right of the row, well away from the box and its word
  await page.mouse.click(row.x + row.width - 3, row.y + row.height / 2);
  await expect(page.locator("#coach-switch")).toBeChecked({ checked: !before });
  // and the top edge of the row
  await page.mouse.click(row.x + row.width / 2, row.y + 2);
  await expect(page.locator("#coach-switch")).toBeChecked({ checked: before });
  // the box itself still works, once per tap
  await page.locator("#coach-switch").click();
  await expect(page.locator("#coach-switch")).toBeChecked({ checked: !before });
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("family-chess:coach")));
  expect(saved.on.beginner).toBe(!before);
});
