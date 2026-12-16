// Phase 2j (Version 11) criterion 2: the practice offer has no number. The owner found "You have 14
// mistakes to practise." overwhelming, so the start screen's offer, the Practise screen's card and
// the end of a session invite with no count, and the gold count badge is gone (agreed at the clarify
// gate, Q3 and Q4). The hooks data-due and data-count stay (they are not words on the screen).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PRACTICE, START } from "../../public/js/review-text.js";

const pub = (f) => readFileSync(new URL(`../../public/${f}`, import.meta.url), "utf8");

test("2j C2 practice offer: the words, with no number and nothing to fill in", () => {
  assert.equal(START.offer, "Some of your mistakes are ready to practise.");
  assert.equal(START.practise, "Practise");
  // after the Phase 2j fresh review: one card due reads as one, and "Well done" is said once, in the
  // heading over the end of a session
  assert.equal(START.oneReady, "A mistake is ready to practise.");
  assert.equal(PRACTICE.moreWaiting, "There are more when you want them: press Back, then Practise.");
  assert.equal(PRACTICE.doneHeading, "Well done");
  assert.ok(!/well done/i.test(PRACTICE.moreWaiting) && !/well done/i.test(PRACTICE.done));
  for (const words of [START.offer, START.oneReady, PRACTICE.moreWaiting]) assert.ok(!/\d|\{/.test(words), words);
  assert.ok(!("offerOne" in START) && !("offerMany" in START), "the counted sentences are gone");
});

test("2j C2 practice offer: no count badge on the page, and no count written into the offer or the Practise card", () => {
  const html = pub("index.html");
  assert.ok(!html.includes("practice-offer-count"), "the badge element is gone");
  const offer = html.match(/<div id="practice-offer"[^>]*>([\s\S]*?)<\/div>/)[1];
  assert.ok(!/class="badge"/.test(offer), "no badge in the offer");
  const app = pub("js/app.js");
  assert.ok(!/practiceOfferCount/.test(app));
  assert.match(app, /ui\.practiceOfferText\.textContent = offerWords\(due\);/);
  assert.match(app, /ui\.hubText\.textContent = due === 0 \? HOME\.noneDue : offerWords\(due\);/);
  assert.match(app, /function offerWords\(due\) \{\n  return due === 1 \? START\.oneReady : START\.offer;\n\}/);
  assert.match(app, /ui\.practiceOffer\.dataset\.due = String\(due\);/, "the hook stays");
});
