// Phase 2g criterion 6: every new word lives in review-text.js; the new code and page parts hold no
// words of their own and set text with textContent only; the icon-only back arrow is labelled from
// the templates; the names rules hold for the new words.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ALL_TIME, BOARD_COLOURS, COPY_GAMES, UPDATE, VERSION } from "../../public/js/review-text.js";
import { BANNED } from "./names.test.mjs";
import { BANNED_2C } from "./names-2c.test.mjs";

const pub = (f) => readFileSync(new URL(`../../public/${f}`, import.meta.url), "utf8");
const NEW_CODE = ["js/version.js", "js/version-line.js", "js/board-colours.js", "js/colours-screen.js", "js/games.js", "js/stats.js", "js/progress-screen.js", "js/updates.js"];

test("C6 words: the new code holds no words of its own", () => {
  for (const file of NEW_CODE) {
    const code = pub(file).replace(/^\s*(import|\/\/|\*).*$/gm, "").replace(/\/\/.*$/gm, "");
    const literals = code.match(/(["'`])(?:\\.|(?!\1)[^\\\n])*\1/g) ?? [];
    const wordy = literals.filter((l) => /[A-Za-z]{2,}\s+[A-Za-z]{2,}/.test(l));
    assert.deepEqual(wordy, [], `${file} has text that belongs in review-text.js`);
  }
});

test("C6 words: the new page parts start empty and are filled from the templates", () => {
  const html = pub("index.html");
  for (const id of ["version-line", "colours-heading", "colours-intro", "board-choices", "view-switch", "open-colours", "copy-games", "copy-note", "copy-text", "progress-version", "card-more", "confirm-text", "lesson-top", "colours-back"]) {
    const m = html.match(new RegExp(`<[a-z0-9]+ [^>]*id="${id}"[^>]*>([^<]*)<`));
    assert.ok(m, id);
    assert.equal(m[1].trim(), "", `#${id} starts empty`);
  }
});

test("C6 words: text is set with textContent, never as HTML", () => {
  for (const file of [...NEW_CODE, "js/app.js"]) {
    assert.ok(!/\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML|document\.write|createContextualFragment/.test(pub(file)), file);
  }
});

test("C6 words: the colours screen's back arrow is labelled from the templates", () => {
  assert.match(pub("js/colours-screen.js"), /el\.back\.setAttribute\("aria-label", BOARD_COLOURS\.back\)/);
  assert.ok(BOARD_COLOURS.back.length > 3);
});

test("C6 words: the new words keep the house style and the names rules", () => {
  const words = JSON.stringify({ ALL_TIME, BOARD_COLOURS, COPY_GAMES, UPDATE, VERSION });
  assert.ok(!/—|–/.test(words), "no dashes");
  for (const p of [...BANNED, ...BANNED_2C]) assert.ok(!p.test(words), String(p));
  assert.ok(!/\b(theme|themes|streak|insight)/i.test(words));
});
