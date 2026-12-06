// Phase 2c criterion 9 (agreed at the clarify gate): besides the names in names.test.mjs, no shipped
// file may use two more Chess.com feature names that this phase could reach for: "Daily Puzzle"
// and "Insights".
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

export const BANNED_2C = [/daily\s+puzzle/i, /\binsights?\b/i];

const publicDir = new URL("../../public/", import.meta.url).pathname;
const files = (dir) => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? files(join(dir, n)) : [join(dir, n)]));

test("C9 names: no shipped file says \"daily puzzle\" or \"insights\"", () => {
  // the vendored third-party files are left out: their text is theirs and never shown in the game
  const checked = files(publicDir).filter((f) => !f.endsWith(".wasm") && !f.includes("/vendor/"));
  assert.ok(checked.length > 10);
  for (const file of checked) {
    const text = readFileSync(file, "utf8");
    for (const pattern of BANNED_2C) assert.ok(!pattern.test(text), `${file} matches ${pattern}`);
  }
});
