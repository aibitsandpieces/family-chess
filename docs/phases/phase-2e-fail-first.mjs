// Phase 2e fail-first evidence.
//
// For every new test of Phase 2e, this script shows that it FAILS against a deliberately broken copy
// of the code. Each mutation is applied to a fresh throwaway copy of the committed code (git archive
// HEAD into scratch/, which is never committed), never to the repo itself, and nothing broken is ever
// committed. The same runner as docs/phases/phase-2d-fail-first.mjs.
//
// Usage (from the repo root):
//   node docs/phases/phase-2e-fail-first.mjs            run every mutation
//   node docs/phases/phase-2e-fail-first.mjs U01 B04    run chosen mutations
//   node docs/phases/phase-2e-fail-first.mjs --check    check every mutation still applies
// Output: raw test output for each mutation, then a summary that checks every listed test failed.

import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const repo = process.cwd();
const NODE = process.execPath;
const unit = (file) => [NODE, "--test", `test/unit/${file}`];
const browser = (files, grep) => ["npx", "playwright", "test", ...files.split(" ").map((f) => `test/browser/${f}`), "--reporter=list", "--no-deps", ...(grep ? ["-g", grep] : [])];
const css = (rule) => ({ file: "public/css/app.css", append: `\n${rule}\n` });

const ML = "public/js/mate-line.js";
const MS = "public/js/mate-line-screen.js";
const RS = "public/js/review-screen.js";
const PS = "public/js/practice-screen.js";
const RV = "public/js/review.js";
const PR = "public/js/practice.js";
const TX = "public/js/review-text.js";
const SIZES = ["320x568", "360x640", "390x844", "412x915", "1280x800"];
const T = {
  words: "C1 mate line: every mate-in-two moment's words are literally true, with a checking and a quiet first move among them",
  mate1: "C1 mate line: the mate-in-one words stay, and are exact (the better move is checkmate)",
  fallback: "C3 mate line: the fallback reply is the first legal reply in sorted UCI order after which a checkmate exists",
  search: "C3 mate line: the reply is one node-limited search from a clean memory; a failed, stuck or wrong answer gives the fallback",
  noMate: "C3 mate line: an engine reply after which plain code finds no checkmate is never used",
  answer: "C2 mate line: the checkmate shown is the first in sorted order that the board can enter; an underpromotion-only mate is shown at once",
  firstMove: "C2 mate line: the second half starts from the player's own right try only when plain code proves it, otherwise from the better move",
  steps: "C4 mate line: one plain sentence for each step of the line, and the sentences for replies and mates",
  savedLesson: "C3 mate line: a saved lesson whose mate the plain code does not prove is thrown away; a proved one is kept",
  card: "C5 mate line: a mate card whose mate the plain code does not prove is dropped when it would be shown",
  style: "C7 mate line: the new words are in the templates file, in the house style, with no banned names",
  code: "C7 mate line: the new code holds no words of its own and sets text with textContent only",
  engine: "C3 mate line engine: the reply is the engine's, identical on three runs, legal, and a checkmate always follows",
  any: "C2 mate line: after a right first move the board plays the computer's reply and asks for the checkmate; any checkmate is accepted",
  refused: "C2 mate line: a move that is not checkmate is refused; Show me only after a wrong try; two wrong tries show a checkmate",
  showMe: "C2 mate line: after Show me in the first half the board goes on to the reply; Show me after one wrong checkmate try shows it",
  replay: "C4 mate line: Show the checkmate steps through the whole line with an arrow and one sentence per step, as often as wanted",
  quiet: "C1 C2 mate line: a quiet first move gets the same second half, and the replay says nothing about check",
  own: "C2 mate line: another first move that plain code proves carries on from the player's own move",
  atOnce: "C2 mate line: a first try that is checkmate at once needs no second half, and Show the checkmate plays the moment's own line",
  failed: "C3 mate line: when the engine stops answering, the fixed fallback reply is shown, a checkmate follows, and nothing false is said",
  clean: "C2 mate line: Back, Next and Try again leave a second half cleanly; the same game shows the same reply again",
  cardRight: "C5 mate line cards: a right first try moves the card on; two wrong checkmate tries then the answer leave it as it was",
  cardWrong: "C5 mate line cards: a wrong first try sends the card back to 1 day; finding the checkmate after Show me does not change that",
  lessonFits: (s) => `C7 mate line layout: the lesson's second half and Show the checkmate fit at ${s}`,
  cardFits: (s) => `C7 mate line layout: a mate-in-two practice card's second half and Show the checkmate fit at ${s}`,
};

const MUTATIONS = [
  // ---- unit: test/unit/mate-line.test.mjs ----
  { id: "U01", what: "The old, vaguer mate-in-two words", edits: [{ file: TX, find: "  mate2: \"After your {betterPiece} goes from {betterFrom} to {betterTo}, whatever the computer replies, you can give checkmate on your next move.\",", replace: "  mate2: \"Moving your {betterPiece} from {betterFrom} to {betterTo} would have led to checkmate on your next move.\"," }],
    run: unit("mate-line.test.mjs"), fails: [T.words] },
  { id: "U02", what: "The mate-in-one words changed", edits: [{ file: TX, find: "and given checkmate at once.", replace: "and won." }],
    run: unit("mate-line.test.mjs"), fails: [T.mate1] },
  { id: "U03", what: "The fallback reply is the last legal reply, not the first", edits: [{ file: ML, find: "  const legal = legalUcis(fen);\n  return legal.find", replace: "  const legal = legalUcis(fen).reverse();\n  return legal.find" }],
    run: unit("mate-line.test.mjs"), fails: [T.fallback, T.search] },
  { id: "U04", what: "No clean engine memory before the reply's search", edits: [{ file: ML, find: "      await engine.newGame?.();\n", replace: "" }],
    run: unit("mate-line.test.mjs"), fails: [T.search] },
  { id: "U05", what: "An engine reply is used even when plain code finds no checkmate after it", edits: [{ file: ML, find: " && mateAfter(fen, move)) return", replace: ") return" }],
    run: unit("mate-line.test.mjs"), fails: [T.noMate] },
  { id: "U06", what: "An underpromotion-only checkmate is offered as a try", edits: [{ file: ML, find: "{ move: mates[0], skip: true }", replace: "{ move: mates[0], skip: false }" }],
    run: unit("mate-line.test.mjs"), fails: [T.answer] },
  { id: "U07", what: "Any right try is used as the first move, proved or not", edits: [{ file: ML, find: "  if (forcesMateInTwo(fenBefore, tried)) return { first: tried, switched: false };", replace: "  if (true) return { first: tried, switched: false };" }],
    run: unit("mate-line.test.mjs"), fails: [T.firstMove] },
  { id: "U08", what: "The replay's first step never says check", edits: [{ file: ML, find: "  return f.check ? `${text} ${MATE_LINE.check}` : text;", replace: "  return text;" }],
    run: unit("mate-line.test.mjs"), fails: [T.steps] },
  { id: "U09", what: "A saved lesson's mate is not checked by plain code", edits: [{ file: RV, find: "  if (!data.moments.every((m) => m.type !== \"mate\" || provedMate(m))) return null;\n", replace: "" }],
    run: unit("mate-line.test.mjs"), fails: [T.savedLesson] },
  { id: "U10", what: "A mate card's mate is not checked when it is shown", edits: [{ file: PR, find: "  if (card.source === \"lesson\" && card.m.type === \"mate\" && !provedMate(card.m)) return { drop: true, moment: null };\n", replace: "" }],
    run: unit("mate-line.test.mjs"), fails: [T.card] },
  { id: "U11", what: "The reply is called the best", edits: [{ file: TX, find: "  reply: \"The computer moves its {piece} from {from} to {to}.\",", replace: "  reply: \"The computer's best reply moves its {piece} from {from} to {to}.\"," }],
    run: unit("mate-line.test.mjs"), fails: [T.style] },
  { id: "U12", what: "The screen code holds words of its own", edits: [{ file: MS, find: "    feedback.textContent = MATE_LINE.choosing;", replace: "    feedback.textContent = \"The computer is thinking\";" }],
    run: unit("mate-line.test.mjs"), fails: [T.code] },
  // ---- unit with the real engine: test/unit/mate-line-engine.test.mjs ----
  { id: "E01", what: "The engine is never asked for the reply", edits: [{ file: ML, find: "  if (engine) {\n    try {", replace: "  if (false) {\n    try {" }],
    run: unit("mate-line-engine.test.mjs"), fails: [T.engine] },
  // ---- browser: test/browser/mate-line.spec.mjs ----
  { id: "B01", what: "Only the checkmate the game would show is accepted", edits: [{ file: MS, find: "    if (isMateMove(afterReply, uci)) {", replace: "    if (uci === answer.move) {" }],
    run: browser("mate-line.spec.mjs", "any checkmate is accepted"), fails: [T.any] },
  { id: "B02", what: "Three tries at the checkmate instead of two", edits: [{ file: MS, find: "    if (tries < 2) {\n      waitForMate();", replace: "    if (tries < 3) {\n      waitForMate();" }],
    run: browser("mate-line.spec.mjs", "two wrong tries show a checkmate"), fails: [T.refused] },
  { id: "B03", what: "Show me for the checkmate only after two wrong tries", edits: [{ file: MS, find: "&& ready && tries > 0;", replace: "&& ready && tries > 1;" }],
    run: browser("mate-line.spec.mjs", "Show me after one wrong checkmate try"), fails: [T.showMe] },
  { id: "B04", what: "The replay stops at the checkmate and cannot be watched again", edits: [{ file: MS, find: "    const step = lineStep === 0 || lineStep === 3 ? 1 : lineStep + 1;", replace: "    const step = lineStep === 0 ? 1 : Math.min(lineStep + 1, 3);" }],
    run: browser("mate-line.spec.mjs", "as often as wanted"), fails: [T.replay] },
  { id: "B05", what: "The replay's first step always says check", edits: [{ file: ML, find: "  return f.check ? `${text} ${MATE_LINE.check}` : text;", replace: "  return `${text} ${MATE_LINE.check}`;" }],
    run: browser("mate-line.spec.mjs", "a quiet first move"), fails: [T.quiet] },
  { id: "B06", what: "Another proved first move is replaced by the moment's better move", edits: [{ file: ML, find: "  if (forcesMateInTwo(fenBefore, tried)) return { first: tried, switched: false };\n", replace: "" }],
    run: browser("mate-line.spec.mjs", "carries on from the player's own move"), fails: [T.own] },
  { id: "B07", what: "A first try that mates at once still asks for a checkmate", edits: [{ file: MS, find: "    if (tried && isMateMove(m.fenBefore, tried)) {", replace: "    if (false) {" }],
    run: browser("mate-line.spec.mjs", "checkmate at once"), fails: [T.atOnce] },
  { id: "B08", what: "With the engine failed, the second half is not played", edits: [{ file: RS, find: "    if (mateLine.isMateInTwo()) mateLine.afterFirst(m, how === \"right\" ? tried : null);", replace: "    if (mateLine.isMateInTwo() && how !== \"failed\") mateLine.afterFirst(m, how === \"right\" ? tried : null);" }],
    run: browser("mate-line.spec.mjs", "engine stops answering"), fails: [T.failed] },
  { id: "B09", what: "Try again leaves the second half behind", edits: [{ file: RS, find: "    mateLine.begin(m);\n    clearArrows();\n    board.setPosition(m.fenBefore, false);", replace: "    clearArrows();\n    board.setPosition(m.fenBefore, false);" }],
    run: browser("mate-line.spec.mjs", "leave a second half cleanly"), fails: [T.clean] },
  // ---- browser: test/browser/mate-line-practice.spec.mjs ----
  { id: "P01", what: "The second half moves the card", edits: [
    { file: PS, find: "import { loadCards, saveCards } from \"./storage.js\";", replace: "import { loadCards, saveCards } from \"./storage.js\";\nlet moved = false;" },
    { file: PS, find: "    onChange: () => draw(),\n  });", replace: "    onChange: () => {\n      const s = el.root.dataset.mateState;\n      if (!moved && [\"right\", \"answer\", \"revealed\"].includes(s)) {\n        moved = true;\n        saveCards(storage, answerCard(loadCards(storage), card().key, s === \"right\", today()));\n      }\n      draw();\n    },\n  });" }],
    run: browser("mate-line-practice.spec.mjs"), fails: [T.cardRight, T.cardWrong] },
  { id: "P02", what: "A card never goes on to the second half", edits: [{ file: PS, find: "    if (mateLine.isMateInTwo()) mateLine.afterFirst(c.m, how === \"right\" ? tried : null);", replace: "" }],
    run: browser("mate-line-practice.spec.mjs"), fails: [T.cardRight, T.cardWrong] },
  // ---- browser: test/browser/mate-line-layout.spec.mjs ----
  { id: "L01", what: "Show the checkmate does not wrap, so its words are cut off on a narrow phone", edits: [{ file: "public/css/app.css", find: ".lesson #show-line { white-space: normal; }", replace: "" }],
    run: browser("mate-line-layout.spec.mjs", "320x568"), fails: [T.lessonFits("320x568")] },
  { id: "L02", what: "The replay buttons are too small to press", edits: [css("#show-line, #practice-show-line { height: 30px !important; min-height: 0 !important; padding: 0 !important; }")],
    run: browser("mate-line-layout.spec.mjs"), fails: [...SIZES.map(T.lessonFits), ...SIZES.map(T.cardFits)] },
];

// Throwaway copies live in the repo's scratch/ folder (never committed: listed in .git/info/exclude).
function freshCopy(id) {
  mkdirSync(join(repo, "scratch"), { recursive: true });
  const dir = mkdtempSync(join(repo, "scratch", `fail-first-${id}-`));
  execFileSync("bash", ["-c", `git -C "${repo}" archive HEAD | tar -x -C "${dir}"`]);
  symlinkSync(join(repo, "node_modules"), join(dir, "node_modules"));
  return dir;
}

function applyEdit(dir, edit) {
  const path = join(dir, edit.file);
  if (edit.remove) return unlinkSync(path);
  if (edit.create !== undefined) {
    mkdirSync(join(path, ".."), { recursive: true });
    return writeFileSync(path, edit.create);
  }
  const text = readFileSync(path, "utf8");
  if (edit.append) return writeFileSync(path, text + edit.append);
  const count = text.split(edit.find).length - 1;
  if (count !== 1) throw new Error(`${edit.file}: expected the text once, found it ${count} times: ${edit.find}`);
  writeFileSync(path, text.replace(edit.find, edit.replace));
}

function failedTests(output) {
  const names = new Set();
  for (const line of output.split("\n")) {
    const tap = line.match(/^\s*not ok \d+ - (.*)$/);
    if (tap) names.add(tap[1].trim());
    const pw = line.match(/✘\s+\d+\s+.*?›\s+(?:.*?›\s+)?(.*?)\s+\(\d+(?:\.\d+)?(?:ms|s|m)\)\s*$/);
    if (pw) names.add(pw[1].trim());
  }
  return names;
}

const args = process.argv.slice(2);

// --check: confirm every mutation still applies to the current code, without running tests.
if (args.includes("--check")) {
  let bad = 0;
  for (const m of MUTATIONS) {
    const dir = freshCopy(m.id);
    try {
      for (const edit of m.edits) applyEdit(dir, edit);
      console.log(`${m.id}: applies`);
    } catch (error) {
      bad++;
      console.log(`${m.id}: DOES NOT APPLY: ${error.message}`);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  console.log(bad ? `${bad} mutation(s) no longer apply` : `all ${MUTATIONS.length} mutations apply`);
  process.exit(bad ? 1 : 0);
}
const chosen = args.includes("--slow")
  ? MUTATIONS.filter((m) => m.slow)
  : args.length ? MUTATIONS.filter((m) => args.includes(m.id)) : MUTATIONS.filter((m) => !m.slow);

const logDir = join(repo, "docs", "phases");
mkdirSync(logDir, { recursive: true });
const results = [];
for (const m of chosen) {
  const dir = freshCopy(m.id);
  let output;
  let status;
  try {
    for (const edit of m.edits) applyEdit(dir, edit);
    const r = spawnSync(m.run[0], m.run.slice(1), { cwd: dir, env: { ...process.env, ...(m.env ?? {}), CI: "" }, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    output = `${r.stdout}\n${r.stderr}`;
    status = r.status;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const failed = failedTests(output);
  const missing = m.fails.filter((name) => !failed.has(name));
  const verdict = status !== 0 && missing.length === 0 ? "FAILED AS EXPECTED" : "DID NOT FAIL AS EXPECTED";
  results.push({ id: m.id, verdict, failed: [...failed], missing });
  const lines = output.split("\n").filter((l) => /^\s*(not ok|ok) \d+ - |✘|✓|^# (tests|pass|fail)|failed|passed/.test(l) || /strength |legality /.test(l));
  console.log(`\n===== ${m.id}: ${m.what}`);
  console.log(`command: ${m.run.map((a) => (a === NODE ? "node" : a)).join(" ")}${m.env ? `  env ${JSON.stringify(m.env)}` : ""}`);
  console.log(`exit code: ${status}`);
  console.log(lines.join("\n"));
  console.log(`expected to fail: ${m.fails.length} test(s); ${verdict}${missing.length ? `; did not fail: ${missing.join(" | ")}` : ""}`);
}

console.log("\n===== SUMMARY");
for (const r of results) console.log(`${r.id}: ${r.verdict}`);
const bad = results.filter((r) => r.verdict !== "FAILED AS EXPECTED");
console.log(bad.length ? `${bad.length} mutation(s) did not fail as expected` : `all ${results.length} mutations failed as expected`);
process.exit(bad.length ? 1 : 0);
