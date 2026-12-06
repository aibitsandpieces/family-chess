import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as T from "../../public/js/review-text.js";
// The same banned names as test/unit/names.test.mjs (not imported, so that test runs once).
const BANNED = [/chess\s*\.?\s*com/i, /chesscom/i, /puzzle\s+rush/i, /puzzle\s+battle/i, /game\s+review/i];

const pub = (p) => readFileSync(new URL(`../../public/${p}`, import.meta.url), "utf8");

function allStrings(value, out = []) {
  if (typeof value === "string") out.push(value);
  else if (value && typeof value === "object") for (const v of Object.values(value)) allStrings(v, out);
  return out;
}
const templates = allStrings({ TEXT: T.TEXT, LESSONS: T.LESSONS, NO_MISTAKES: T.NO_MISTAKES, NO_MISTAKES_LOST: T.NO_MISTAKES_LOST, POSITIVE: T.POSITIVE, MOMENT: T.MOMENT, PIECE_NAME: T.PIECE_NAME });

test("C11 templates: house style: no em dashes, UK spelling, short plain sentences, no banned names", () => {
  assert.ok(templates.length > 40);
  for (const s of templates) {
    assert.ok(!s.includes("—"), `em dash in: ${s}`);
    assert.ok(!s.includes("–"), `en dash in: ${s}`);
    assert.ok(!/\bcolor|\bcenter|\bfavorite|\banalyz|\brealiz|\bdefense\b|\bpracticing\b/i.test(s), `US spelling in: ${s}`);
    for (const pattern of BANNED) assert.ok(!pattern.test(s), `banned name in: ${s}`);
    for (const sentence of s.split(/(?<=[.!?])\s+/)) assert.ok(sentence.split(/\s+/).length <= 26, `long sentence: ${sentence}`);
  }
  for (const lesson of Object.values(T.LESSONS)) {
    const n = lesson.text.split(/(?<=[.!?])\s+/).length;
    assert.ok(n >= 2 && n <= 3, `a lesson has two or three sentences: ${lesson.text}`);
  }
  assert.equal(T.TEXT.stillLoading, "Still loading the computer...");
  assert.equal(T.TEXT.right, "That's it!");
  assert.ok(T.TEXT.notQuite.startsWith("Not quite"));
  assert.equal(T.TEXT.tryAgain, "Try again");
});

test("C11 templates: fill puts in the real values and refuses to leave a gap", () => {
  assert.equal(T.fill("Your {p} on {s}.", { p: "knight", s: "f3" }), "Your knight on f3.");
  assert.throws(() => T.fill("Your {p} on {s}.", { p: "knight" }), /no value for s/);
});

test("C11 templates: the lesson screen code and page hold no words of their own", () => {
  for (const file of ["js/review.js", "js/review-screen.js"]) {
    const code = pub(file).replace(/^\s*(import|\/\/).*$/gm, "");
    const literals = code.match(/(["'`])(?:\\.|(?!\1)[^\\\n])*\1/g) ?? [];
    const wordy = literals.filter((l) => /[A-Za-z]{2,}\s+[A-Za-z]{2,}/.test(l));
    assert.deepEqual(wordy, [], `${file} has text that belongs in review-text.js`);
  }
  const html = pub("index.html");
  const section = html.slice(html.indexOf('<section id="review"'), html.indexOf("</section>", html.indexOf('<section id="review"')));
  assert.ok(section.length > 100);
  assert.equal(section.replace(/<[^>]*>/g, "").trim(), "", "the lesson elements start empty and are filled from the templates");
  const app = pub("js/app.js");
  for (const s of templates.filter((t) => t.length > 12)) assert.ok(!app.includes(s), `app.js repeats a template: ${s}`);
  assert.ok(app.includes("TEXT.stillLoading"));
});
