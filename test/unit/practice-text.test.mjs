// Phase 2c criteria 8 and 9: every new word comes from the templates file (review-text.js), in the
// house style, with no Chess.com names; the new screens set text with textContent only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LEVEL_HINT, MATES, PRACTICE, PROGRESS, PUZZLES, START } from "../../public/js/review-text.js";
// The same banned names as test/unit/names.test.mjs, and the two added for this phase (names-2c).
const BANNED = [/chess\s*\.?\s*com/i, /chesscom/i, /puzzle\s+rush/i, /puzzle\s+battle/i, /game\s+review/i, /daily\s+puzzle/i, /\binsights?\b/i];
const pub = (p) => readFileSync(new URL(`../../public/${p}`, import.meta.url), "utf8");

function allStrings(value, out = []) {
  if (typeof value === "string") out.push(value);
  else if (value && typeof value === "object") for (const v of Object.values(value)) allStrings(v, out);
  return out;
}
const strings = allStrings({ START, PRACTICE, PUZZLES, MATES, PROGRESS, LEVEL_HINT });
const NEW_CODE = ["js/practice.js", "js/practice-screen.js", "js/puzzles.js", "js/puzzles-screen.js", "js/mates.js", "js/mates-screen.js", "js/history.js", "js/progress-screen.js"];

test("C9 practice templates: house style: no em dashes, UK spelling, short plain sentences, no banned names, no streaks or timers", () => {
  assert.ok(strings.length >= 60);
  for (const s of strings) {
    assert.ok(!s.includes("—") && !s.includes("–"), `dash in: ${s}`);
    assert.ok(!/\bcolor|\bcenter|\bfavorite|\banalyz|\brealiz|\bdefense\b|\bpracticing\b|\bpractice (it|them)\b/i.test(s), `US spelling in: ${s}`);
    for (const pattern of BANNED) assert.ok(!pattern.test(s), `banned name in: ${s}`);
    for (const sentence of s.split(/(?<=[.!?])\s+/)) assert.ok(sentence.split(/\s+/).length <= 25, `long sentence: ${sentence}`);
    assert.ok(!/\bstreak|\bin a row\b|\btimer\b|\bseconds?\b|\bhurry\b/i.test(s), `streak or timer in: ${s}`);
    assert.ok(!/\bdrills?\b/i.test(s), `the mate practice is never called drills: ${s}`);
  }
  // the progress view has no verdict words
  for (const s of allStrings(PROGRESS)) assert.ok(!/better|worse|improv|great|well done|good/i.test(s), `verdict in: ${s}`);
  // the suggestion only suggests
  assert.match(LEVEL_HINT.up, /\?$/);
  assert.ok(!/must|should/i.test(LEVEL_HINT.up + LEVEL_HINT.down));
});

test("C9 practice templates: the new code and page sections hold no words of their own", () => {
  for (const file of NEW_CODE) {
    const code = pub(file).replace(/^\s*(import|\/\/|\*).*$/gm, "");
    const literals = code.match(/(["'`])(?:\\.|(?!\1)[^\\\n])*\1/g) ?? [];
    const wordy = literals.filter((l) => /[A-Za-z]{2,}\s+[A-Za-z]{2,}/.test(l));
    assert.deepEqual(wordy, [], `${file} has text that belongs in review-text.js`);
  }
  const html = pub("index.html");
  const ids = [
    "level-hint-text", "level-hint-choose", "practice-offer-text", "practice-start", "open-puzzles", "open-mates", "open-progress",
    "practice-heading", "practice-text", "practice-feedback", "practice-show-me", "practice-next", "practice-back",
    "puzzles-heading", "puzzles-text", "puzzles-feedback", "puzzles-show-me", "puzzles-next", "puzzles-back",
    "mates-heading", "mates-choices", "mates-text", "mates-feedback", "mates-another", "mates-anyway", "mates-how", "mates-take-back", "mates-again", "mates-back",
    "progress-heading", "progress-body", "progress-back",
  ];
  for (const id of ids) {
    const m = html.match(new RegExp(`<[a-z0-9]+ [^>]*id="${id}"[^>]*>([^<]*)<`));
    assert.ok(m, id);
    assert.equal(m[1].trim(), "", `#${id} starts empty and is filled from the templates`);
  }
  const app = pub("js/app.js");
  for (const s of strings.filter((t) => t.length > 12)) assert.ok(!app.includes(s), `app.js repeats a template: ${s}`);
});

test("C8 practice screens: text is set with textContent, never as HTML", () => {
  for (const file of [...NEW_CODE, "js/app.js"]) {
    const code = pub(file);
    assert.ok(!/\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML|document\.write|createContextualFragment/.test(code), `${file} writes HTML`);
  }
});
