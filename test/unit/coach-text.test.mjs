// Phase 2b acceptance criterion 13: every word the coach shows comes from the templates file
// (review-text.js), in the house style, with no banned names.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COACH, TEXT } from "../../public/js/review-text.js";
import { hintWords, nudgeWords, warningNamed } from "../../public/js/coach.js";
// The same banned names as test/unit/names.test.mjs (not imported, so that test runs once).
const BANNED = [/chess\s*\.?\s*com/i, /chesscom/i, /puzzle\s+rush/i, /puzzle\s+battle/i, /game\s+review/i];
const pub = (p) => readFileSync(new URL(`../../public/${p}`, import.meta.url), "utf8");

function allStrings(value, out = []) {
  if (typeof value === "string") out.push(value);
  else if (value && typeof value === "object") for (const v of Object.values(value)) allStrings(v, out);
  return out;
}
const coachStrings = allStrings({ COACH, findBetter: TEXT.findBetter, showMe: TEXT.showMe, hereIs: TEXT.hereIs });

test("C13 coach templates: house style: no em dashes, UK spelling, short plain sentences, no banned names", () => {
  assert.ok(coachStrings.length >= 30);
  for (const s of coachStrings) {
    assert.ok(!s.includes("—") && !s.includes("–"), `dash in: ${s}`);
    assert.ok(!/\bcolor|\bcenter|\bfavorite|\banalyz|\brealiz|\bdefense\b|\bpracticing\b/i.test(s), `US spelling in: ${s}`);
    for (const pattern of BANNED) assert.ok(!pattern.test(s), `banned name in: ${s}`);
    for (const sentence of s.split(/(?<=[.!?])\s+/)) assert.ok(sentence.split(/\s+/).length <= 20, `long sentence: ${sentence}`);
    // "safe" only in the warning's question and the castling reminder, never as a verdict on a move
    assert.ok(!/\bsafe\b/i.test(s) || s === COACH.warning || s === COACH.idea.castle, `the word safe in: ${s}`);
  }
  // the agreed sentences
  assert.equal(COACH.warning, "Look again. Is everything safe?");
  assert.equal(COACH.takeBack, "Take it back");
  assert.equal(COACH.playOn, "Play on");
  assert.equal(COACH.showMe, "Show me");
  assert.equal(COACH.nudge, "The computer just left something unprotected. Can you find it?");
  assert.equal(COACH.idea.danger, "One of your pieces is in danger.");
  assert.equal(COACH.idea.capture, "There is a free piece you can take.");
  assert.equal(COACH.idea.mate1, "You can give checkmate.");
});

test("C13 coach templates: silence is never presented as safety; the nudge never names a square", () => {
  assert.ok(!/safe|fine|nothing wrong|all clear/i.test(COACH.nothing));
  assert.ok(!/\{/.test(COACH.nudge) && !/[a-h][1-8]/.test(COACH.nudge));
  assert.equal(hintWords({ kind: "none" }, 1), COACH.nothing);
  const danger = { kind: "danger", focus: "c8", focusPiece: "r", movePiece: "r", from: "c8", to: "b8" };
  assert.equal(hintWords(danger, 1), "One of your pieces is in danger.");
  assert.equal(hintWords(danger, 2), "Look at your rook on c8.");
  assert.equal(hintWords(danger, 3), "Try your rook from c8 to b8.");
  assert.equal(hintWords({ kind: "mate", mateIn: 2 }, 1), "You can force checkmate in two moves.");
  assert.equal(hintWords({ kind: "opening", reminder: "castle" }, 1), "Remember: castle to keep your king safe.");
  assert.equal(warningNamed({ lostPiece: "n", lostSquare: "f5" }), "Your knight on f5 can be taken.");
  // "free" and "unprotected" only for a piece nothing can take back
  assert.equal(hintWords({ kind: "capture", free: true }, 1), "There is a free piece you can take.");
  assert.equal(hintWords({ kind: "capture", free: false }, 1), "There is something you can win.");
  assert.equal(nudgeWords({ free: true }), "The computer just left something unprotected. Can you find it?");
  assert.equal(nudgeWords({ free: false }), "The computer's last move lets you win something. Can you find it?");
  for (const s of [COACH.idea.win, COACH.nudgeWin, COACH.fast.captureWin]) assert.ok(!/free|unprotected/i.test(s), s);
  assert.ok(!/[a-h][1-8]/.test(COACH.nudgeWin));
});

test("C13 coach templates: the coach code and page hold no words of their own", () => {
  for (const file of ["js/coach.js", "js/coach-screen.js", "js/coach-state.js"]) {
    const code = pub(file).replace(/^\s*(import|\/\/).*$/gm, "");
    const literals = code.match(/(["'`])(?:\\.|(?!\1)[^\\\n])*\1/g) ?? [];
    const wordy = literals.filter((l) => /[A-Za-z]{2,}\s+[A-Za-z]{2,}/.test(l));
    assert.deepEqual(wordy, [], `${file} has text that belongs in review-text.js`);
  }
  const html = pub("index.html");
  for (const id of ["coach", "hint", "take-back", "play-on", "show-me", "coach-switch-label", "lesson-show-me"]) {
    const m = html.match(new RegExp(`<[a-z]+ [^>]*id="${id}"[^>]*>([^<]*)<`));
    assert.ok(m, id);
    assert.equal(m[1].trim(), "", `#${id} starts empty and is filled from the templates`);
  }
  const app = pub("js/app.js");
  for (const s of coachStrings.filter((t) => t.length > 12)) assert.ok(!app.includes(s), `app.js repeats a template: ${s}`);
});
