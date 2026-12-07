// Phase 2e fail-first evidence after the fresh review (S1 to S4, N3 to N5).
//
// Same runner as docs/phases/phase-2e-fail-first.mjs: each mutation is applied to a fresh throwaway
// copy of the committed code (git archive HEAD into scratch/, never committed).
//
// Usage (from the repo root):
//   node docs/phases/phase-2e-fix-1-fail-first.mjs            run every mutation
//   node docs/phases/phase-2e-fix-1-fail-first.mjs F01 F02    run chosen mutations
//   node docs/phases/phase-2e-fix-1-fail-first.mjs --check    check every mutation still applies

import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const repo = process.cwd();
const NODE = process.execPath;
const unit = (file) => [NODE, "--test", `test/unit/${file}`];
const browser = (files, grep) => ["npx", "playwright", "test", ...files.split(" ").map((f) => `test/browser/${f}`), "--reporter=list", "--no-deps", ...(grep ? ["-g", grep] : [])];

const ML = "public/js/mate-line.js";
const MS = "public/js/mate-line-screen.js";
const RS = "public/js/review-screen.js";
const RV = "public/js/review.js";
const TX = "public/js/review-text.js";
const UT = "test/unit/mate-line.test.mjs";
const leave = (a) => `C2 S4 mate line review: ${a} while the computer is choosing its reply leaves the new step untouched`;
const T = {
  s1: "C2 S1 mate line review: a try still being checked when Next is pressed never touches the next moment",
  card: "C5 S4 mate line review: Next card while the computer is choosing its reply leaves the next card untouched",
  legal: "C2 mate line review: every position the word and answer tests use is legal",
  s2: "C4 S2 mate line review: en passant is named plainly and exactly in a reply, a checkmate, a first move and the switch line",
  s3: "C4 S3 mate line review: the player's castling, captures and promotions have their own words, and so does a castling checkmate",
  s3promo: "C1 S3 mate line review: a mate-in-two moment whose first move promotes names the new piece",
  n4: "C7 N4 mate line review: one verb for a promotion everywhere: becomes",
  replay: "C4 mate line: Show the checkmate steps through the whole line with an arrow and one sentence per step, as often as wanted",
  n3: "C3 N3 mate line review: with the fallback reply the \"choosing\" line never shows, and the pause stays",
  n5: "C2 N5 mate line review: Try again waits while the checkmate is asked for, and comes back when the second half ends",
};

const MUTATIONS = [
  { id: "F01", what: "S1: Back and Next keep the token, and reveal takes any moment", edits: [
    { file: RS, find: "    token++; // a try or answer still on its way for the last step is dropped (after the Phase 2e fresh review)\n", replace: "" },
    { file: RS, find: "    if (!open || m !== moments()[step - 1]) return; // only the moment on show\n", replace: "" }],
    run: browser("mate-line-review.spec.mjs", "S1"), fails: [T.s1] },
  { id: "F02", what: "S4: the second half's waits never check whether their step has gone", edits: [{ file: MS, find: "  const gone = (my) => my !== token;", replace: "  const gone = () => false;" }],
    run: browser("mate-line-review.spec.mjs", "S4"), fails: [leave("Next"), leave("Back"), leave("Try again"), leave("closing the lesson"), T.card] },
  { id: "F03", what: "The legality check is given the old illegal position", edits: [{ file: UT, find: "  for (const fen of [\"k7/2P5/1K6/8/8/8/8/8 w - - 0 1\",", replace: "  for (const fen of [\"3k4/2PR4/3K4/8/8/8/8/8 w - - 0 1\", \"k7/2P5/1K6/8/8/8/8/8 w - - 0 1\"," }],
    run: unit("mate-line.test.mjs"), fails: [T.legal] },
  { id: "F04", what: "S2: en passant said as a plain move", edits: [{ file: ML, find: "    : enPassant ? \"enPassant\"", replace: "    : enPassant ? \"plain\"" }],
    run: unit("mate-line.test.mjs"), fails: [T.s2] },
  { id: "F05", what: "S3: the player's castling said as a king move", edits: [{ file: ML, find: "castle: \"firstCastle\"", replace: "castle: \"first\"" }, { file: ML, find: "castle: \"mateCastle\"", replace: "castle: \"mate\"" }],
    run: unit("mate-line.test.mjs"), fails: [T.s3] },
  { id: "F06", what: "S3: a promoting first move in the mate-in-two words does not name the new piece", edits: [{ file: RV, find: "promotes ? MOMENT.mate2Promote : MOMENT.mate2", replace: "MOMENT.mate2" }],
    run: unit("mate-line.test.mjs"), fails: [T.s3promo] },
  { id: "F07", what: "N4: the reply's promotion says makes", edits: [{ file: TX, find: "  replyPromote: \"The computer's pawn moves from {from} to {to} and becomes a {promo}.\",", replace: "  replyPromote: \"The computer's pawn moves from {from} to {to} and makes a {promo}.\"," }],
    run: unit("mate-line.test.mjs"), fails: [T.n4] },
  { id: "F08", what: "S4: the board takes moves while the line is shown", edits: [{ file: MS, find: "    button.disabled = true;\n    const my = token;\n    setInput(false);", replace: "    button.disabled = true;\n    const my = token;\n    setInput(true, (e) => e.type === \"moveInputStarted\" || e.type === \"validateMoveInput\", \"w\");" }],
    run: browser("mate-line.spec.mjs", "as often as wanted"), fails: [T.replay] },
  { id: "F09", what: "N3: the choosing line shows with the fallback too", edits: [{ file: MS, find: "    if (searching) feedback.textContent = MATE_LINE.choosing;", replace: "    feedback.textContent = MATE_LINE.choosing;" }],
    run: browser("mate-line-review.spec.mjs", "N3"), fails: [T.n3] },
  { id: "F10", what: "N5: Try again stays enabled while the checkmate is asked for", edits: [{ file: RS, find: " || engineFailed() || mateLine.asking();", replace: " || engineFailed();" }],
    run: browser("mate-line-review.spec.mjs", "N5"), fails: [T.n5] },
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
