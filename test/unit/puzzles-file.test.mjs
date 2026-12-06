// Phase 2c criterion 3: the starter puzzles come from the committed file, with sources recorded,
// and every puzzle keeps the agreed rules.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { LIMITS, WANT, plainChecks, themeOf } from "../../scripts/pick-puzzles.mjs";
import { PUZZLE_SETTINGS, THEMES, puzzleStart, todaysPuzzles, validPuzzleData } from "../../public/js/puzzles.js";

const root = new URL("../../", import.meta.url).pathname;
const file = readFileSync(`${root}public/data/puzzles.json`);
const data = JSON.parse(file);
const sources = readFileSync(`${root}data/puzzles/sources.tsv`, "utf8").trim().split("\n").slice(1).map((l) => l.split("\t"));

test("C3 puzzles file: the committed file is the one the picker made (SHA-256)", () => {
  assert.equal(createHash("sha256").update(file).digest("hex"), "3d98c3ff9557a525fd2d02a44dd8c4411f6d8b1f09724b95f51b8899df1c6be3");
  assert.equal(createHash("sha256").update(readFileSync(`${root}data/puzzles/sources.tsv`)).digest("hex"), "ef3b3c757eb23e8a94a9f5811cc7355dfc752b2f1761e4afb9d9770144764ec5");
});

test("C3 puzzles file: 120 mate in one, 120 hanging piece and 60 mate in two, enough for 30 days", () => {
  assert.ok(validPuzzleData(data));
  assert.deepEqual(THEMES, ["mate1", "hanging", "mate2"]);
  for (const t of THEMES) assert.equal(data[t].length, WANT[t]);
  for (const t of THEMES) assert.equal(data[t].length, PUZZLE_SETTINGS.perDay[t] * PUZZLE_SETTINGS.cycleDays);
});

test("C3 puzzles file: every puzzle has its source recorded: Lichess ID, theme, rating within the limits, game URL", () => {
  const byId = new Map(sources.map(([id, theme, rating, url, themes]) => [id, { theme, rating: Number(rating), url, themes }]));
  assert.equal(byId.size, 300);
  for (const t of THEMES) {
    for (const p of data[t]) {
      const s = byId.get(p.id);
      assert.ok(s, `${p.id} has a source`);
      assert.equal(s.theme, t);
      assert.equal(s.rating, p.rating);
      assert.ok(p.rating <= LIMITS.maxRating);
      assert.match(s.url, /^https:\/\/lichess\.org\/[A-Za-z0-9]+/);
      assert.equal(themeOf(s.themes), t, `${p.id} has the theme it was picked for`);
    }
  }
});

test("C3 puzzles file: every puzzle keeps the plain-code rules (mates proved, no under-promotion)", () => {
  for (const t of THEMES) for (const p of data[t]) assert.ok(plainChecks(t, p.fen, p.moves.split(" ")), `${t} ${p.id}`);
});

test("C3 puzzles file: each day's ten come from the file and the set changes by date", () => {
  const a = todaysPuzzles(data, "2026-12-06");
  const b = todaysPuzzles(data, "2026-12-07");
  assert.equal(a.length, 10);
  assert.notDeepEqual(a.map((p) => p.id), b.map((p) => p.id));
  for (const p of a) assert.ok(data[p.theme].some((q) => q.id === p.id && q.fen === p.fen && q.moves === p.moves));
  for (const p of a) puzzleStart(p); // the first move is legal
});
