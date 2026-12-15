// Phase 2g fix round 1 (after the fresh review): fail-first evidence for every new or strengthened
// test. The same runner as docs/phases/phase-2g-fail-first.mjs: each mutation is applied to a fresh
// throwaway copy of the committed code (git archive HEAD into scratch/, never committed).
//
// Usage (from the repo root):
//   node docs/phases/phase-2g-fix-1-fail-first.mjs            run every mutation
//   node docs/phases/phase-2g-fix-1-fail-first.mjs --check    check every mutation still applies

import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync as copy, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const repo = process.cwd();
const NODE = process.execPath;
const unit = (file) => [NODE, "--test", "--test-timeout=60000", `test/unit/${file}`];
const browser = (files, grep, project = "game") => ["npx", "playwright", "test", ...files.split(" ").map((f) => `test/browser/${f}`), "--reporter=list", "--no-deps", `--project=${project}`, ...(grep ? ["-g", grep] : [])];

const CSS = "public/css/app.css";
const APPJS = "public/js/app.js";
const HTML = "public/index.html";
const SW = "public/sw.js";
const REV = "public/js/review.js";
const GAMES = "public/js/games.js";
const STATS = "public/js/stats.js";
const T = {
  coachCard: (s) => `F1 card: after the player's capture, the coach's warning is wholly in the card, with the capture sentence below it, at ${s}`,
  resignCard: (s) => `F1 card: the resign question is wholly in view after a capture at ${s}`,
  note: "F3 card: at 360x640 the game info and the opening name can be scrolled to, but the note does not come for them alone",
  offer: "F8 update offer: its words are written only when they change, not at every drawing of the screen",
  overscroll: "F11 overscroll: the page and every box that scrolls have overscroll-behavior none (no pull-to-refresh or scroll chaining)",
  statsLevels: "F2 all time: a store from a version with fewer levels keeps its numbers, the missing levels start at zero; an unknown level drops only its own entry",
  gamesDrop: "F2 copy: a bad saved game (an unknown level, an illegal move, a result that does not fit) is dropped on its own; the others are kept",
  resultFits: "F6 copy: the saved result must fit the final position where it can be decided (checkmate, stalemate, the draw rules); a resignation is accepted as saved",
  swCache: "F7 worker (after the Phase 2g fresh review): asked for its number before its cache exists, it says it does not know and makes no empty cache",
  lessonWords: "C6b words: the lesson names a capture, a promotion, both, and en passant, in mate in one and mate in two",
  cardWords: "C6b words: a practice card made from the moment says exactly the same",
  wLesson: (id) => `C6b words in the lesson: ${id}`,
  wCard: (id) => `C6b words on a practice card: ${id}`,
  steadyLesson: (s) => `C1 steady board: the lesson at ${s}: the finished game, every step, tries, Show me, the mate's second half and Show the checkmate`,
};

const COACH_FIRST = '            <p id="confirm-text" class="confirm-text" hidden></p>\n            <p id="coach" class="coach" role="status" aria-live="polite" data-coach="" hidden></p>\n            <p id="status" class="status" role="status" aria-live="polite">Loading the game.</p>\n            <p id="capture-note" class="capture-note" data-by="" role="status" aria-live="polite" hidden></p>';

const MUTATIONS = [
  { id: "F01", what: "The card's old order (the capture sentence before the coach's message) and no scrolling to it", regen: true,
    edits: [{ file: HTML, find: COACH_FIRST, replace: '            <p id="confirm-text" class="confirm-text" hidden></p>\n            <p id="status" class="status" role="status" aria-live="polite">Loading the game.</p>\n            <p id="capture-note" class="capture-note" data-by="" role="status" aria-live="polite" hidden></p>\n            <p id="coach" class="coach" role="status" aria-live="polite" data-coach="" hidden></p>' },
      { file: APPJS, find: "    showInCard(el);\n", replace: "" }],
    run: browser("z-coach-card.spec.mjs", "", "coach"), fails: [T.coachCard("360x640"), T.coachCard("393x700"), T.coachCard("360x640 with a wide font"), T.coachCard("393x700 with a wide font")] },
  { id: "F14", what: "The code before the fresh review: the old order, the old scroll note and no scrolling to the coach's message (the reviewer's case: the warning's question below the fold)", regen: true,
    edits: [{ file: HTML, find: COACH_FIRST, replace: '            <p id="confirm-text" class="confirm-text" hidden></p>\n            <p id="status" class="status" role="status" aria-live="polite">Loading the game.</p>\n            <p id="capture-note" class="capture-note" data-by="" role="status" aria-live="polite" hidden></p>\n            <p id="coach" class="coach" role="status" aria-live="polite" data-coach="" hidden></p>' },
      { file: APPJS, find: "    showInCard(el);\n", replace: "" },
      { file: APPJS, find: "    shown = [ui.confirmText, ui.coach, ui.status, ui.captureNote].some((el) => !el.hidden && el.offsetParent !== null && el.getBoundingClientRect().bottom > bottom + 2);", replace: "    shown = box.scrollHeight - box.clientHeight - box.scrollTop > 2 || bottom < 0;" }],
    run: browser("z-coach-card.spec.mjs", "360x640$", "coach"), fails: [T.coachCard("360x640")] },
  { id: "F02", what: "The confirm question comes last in the card (the strengthened screen check must see it is not wholly in view)", regen: true,
    edits: [{ file: HTML, find: COACH_FIRST, replace: '            <p id="coach" class="coach" role="status" aria-live="polite" data-coach="" hidden></p>\n            <p id="status" class="status" role="status" aria-live="polite">Loading the game.</p>\n            <p id="capture-note" class="capture-note" data-by="" role="status" aria-live="polite" hidden></p>' },
      { file: HTML, find: '            <p id="opening" class="opening"></p>\n', replace: '            <p id="opening" class="opening"></p>\n            <p id="confirm-text" class="confirm-text" hidden></p>\n' },
      { file: APPJS, find: "    showInCard(el);\n", replace: "" }],
    run: browser("look-2g-fixes.spec.mjs", "resign question"), fails: [T.resignCard("360x640"), T.resignCard("393x700")] },
  { id: "F03", what: "The scroll note counts every line (as before the fresh review)", regen: true,
    edits: [{ file: APPJS, find: "    shown = [ui.confirmText, ui.coach, ui.status, ui.captureNote].some((el) => !el.hidden && el.offsetParent !== null && el.getBoundingClientRect().bottom > bottom + 2);", replace: "    shown = box.scrollHeight - box.clientHeight - box.scrollTop > 2 || bottom < 0;" }],
    run: browser("look-2g-fixes.spec.mjs", "F3"), fails: [T.note] },
  { id: "F04", what: "The update offer's words are written at every drawing", regen: true,
    edits: [{ file: APPJS, find: "  if (ui.updateOfferText.textContent !== offerText) ui.updateOfferText.textContent = offerText;", replace: "  ui.updateOfferText.textContent = offerText;" }],
    run: browser("look-2g-fixes.spec.mjs", "F8"), fails: [T.offer] },
  { id: "F05", what: "The card's words can pull the page (no overscroll-behavior on them)", regen: true,
    edits: [{ file: CSS, find: ".card-scroll, .lesson-text, .facts, .extra-text, .progress-body, .copy-text { overscroll-behavior: none; }", replace: ".lesson-text, .facts, .extra-text, .progress-body, .copy-text { overscroll-behavior: none; }" }],
    run: browser("look-2g-fixes.spec.mjs", "F11"), fails: [T.overscroll] },
  { id: "F06", what: "A store without every level is corrupt (as before: a new level would wipe the numbers)",
    edits: [{ file: STATS, find: "    if (!out[l]) {\n      out[l] = zero();\n      changed = true;\n    }", replace: "    if (!out[l]) return null;" }],
    run: unit("games-stats.test.mjs"), fails: [T.statsLevels] },
  { id: "F07", what: "An unknown level makes the whole store corrupt",
    edits: [{ file: STATS, find: "    if (!LEVEL_IDS.includes(l)) {\n      changed = true; // a level this version does not know: only that entry goes\n      continue;\n    }", replace: "    if (!LEVEL_IDS.includes(l)) return null;" }],
    run: unit("games-stats.test.mjs"), fails: [T.statsLevels] },
  { id: "F08", what: "One bad saved game throws all of them away",
    edits: [{ file: GAMES, find: "    if (!validEntry(g) || seen.has(g.id)) continue;", replace: "    if (!validEntry(g) || seen.has(g.id)) return null;" }],
    run: unit("games-stats.test.mjs"), fails: [T.gamesDrop] },
  { id: "F09", what: "Any saved result is believed",
    edits: [{ file: GAMES, find: "  return g.resigned || resultOnBoard(chess, g.colour) === g.result;", replace: "  return true;" }],
    run: unit("games-stats.test.mjs"), fails: [T.resultFits, T.gamesDrop] },
  { id: "F10", what: "The worker opens (and so makes) its cache to look for its number",
    edits: [{ file: SW, find: "  if (!(await caches.has(CACHE))) return null; // never makes an empty cache just to look\n", replace: "" }],
    run: unit("release.test.mjs"), fails: [T.swCache] },
  { id: "F11", what: "Castling mates get the plain words", edits: [{ file: REV, find: 'const kind = f.castle ? "Castle" : f.enPassant', replace: 'const kind = f.enPassant' }],
    run: unit("mate-words.test.mjs"), fails: [T.lessonWords, T.cardWords] },
  { id: "F12", what: "Castling mates get the plain words (in the browser)", regen: true, edits: [{ file: REV, find: 'const kind = f.castle ? "Castle" : f.enPassant', replace: 'const kind = f.enPassant' }],
    run: browser("mate-words.spec.mjs", "castle"), fails: [T.wLesson("m1-castle"), T.wCard("m1-castle"), T.wLesson("m2-castle"), T.wCard("m2-castle")] },
  { id: "F13", what: "Show me never comes after a wrong try in the lesson (the step no longer passes by skipping it)", regen: true,
    edits: [{ file: "public/js/review-screen.js", find: "ui.lessonShowMe.hidden = !((!revealed && tries > 0) || mateLine.showMeOffered());", replace: "ui.lessonShowMe.hidden = !mateLine.showMeOffered();" }],
    run: browser("board-steady.spec.mjs", "lesson at 412x915"), fails: [T.steadyLesson("412x915")] },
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
  if (edit.copyFrom) return copy(join(dir, edit.copyFrom), path);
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
    if (tap) names.add(tap[1].trim().replace(/\\"/g, '"').replace(/\\#/g, "#"));
    const pw = line.match(/✘\s+\d+\s+.*?›\s+(?:.*?›\s+)?(.*?)\s+\(\d+(?:\.\d+)?(?:ms|s|m)\)\s*$/);
    if (pw) names.add(pw[1].trim());
  }
  return names;
}

const args = process.argv.slice(2);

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
const chosen = args.length ? MUTATIONS.filter((m) => args.includes(m.id)) : MUTATIONS;

const results = [];
for (const m of chosen) {
  const dir = freshCopy(m.id);
  let output;
  let status;
  try {
    for (const edit of m.edits) applyEdit(dir, edit);
    if (m.regen) execFileSync(NODE, ["scripts/build-sw.mjs"], { cwd: dir });
    const r = spawnSync(m.run[0], m.run.slice(1), { cwd: dir, env: { ...process.env, CI: "" }, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    output = `${r.stdout}\n${r.stderr}`;
    status = r.status;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const failed = failedTests(output);
  const missing = m.fails.filter((name) => !failed.has(name));
  const verdict = status !== 0 && missing.length === 0 ? "FAILED AS EXPECTED" : "DID NOT FAIL AS EXPECTED";
  results.push({ id: m.id, verdict, failed: [...failed], missing });
  const lines = output.split("\n").filter((l) => /^\s*(not ok|ok) \d+ - |✘|✓|^# (tests|pass|fail)|failed|passed/.test(l));
  console.log(`\n===== ${m.id}: ${m.what}`);
  console.log(`command: ${m.run.map((a) => (a === NODE ? "node" : a)).join(" ")}${m.regen ? "  (worker list written again first)" : ""}`);
  console.log(`exit code: ${status}`);
  console.log(lines.join("\n"));
  console.log(`expected to fail: ${m.fails.length} test(s); ${verdict}${missing.length ? `; did not fail: ${missing.join(" | ")}` : ""}`);
}

console.log("\n===== SUMMARY");
for (const r of results) console.log(`${r.id}: ${r.verdict}`);
const bad = results.filter((r) => r.verdict !== "FAILED AS EXPECTED");
console.log(bad.length ? `${bad.length} mutation(s) did not fail as expected` : `all ${results.length} mutations failed as expected`);
process.exit(bad.length ? 1 : 0);
