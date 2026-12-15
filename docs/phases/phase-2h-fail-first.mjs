// Phase 2h fail-first evidence.
//
// For every new or changed test of Phase 2h, this script shows that it FAILS against a deliberately
// broken copy of the code. Each mutation is applied to a fresh throwaway copy of the committed code
// (git archive HEAD into scratch/, which is never committed), never to the repo itself, and nothing
// broken is ever committed. The same runner as docs/phases/phase-2g-fail-first.mjs, plus: `render`
// draws the copy's icons again (npm run icons), `rehash` writes made-from.json again without drawing
// (so a changed SVG is judged on its content, not on a stale hash), and `fromCommit` takes a file as
// it was at another commit (fce1ded is Version 8, with the pawn icons).
//
// Usage (from the repo root):
//   node docs/phases/phase-2h-fail-first.mjs            run every mutation
//   node docs/phases/phase-2h-fail-first.mjs I01 P02    run chosen mutations
//   node docs/phases/phase-2h-fail-first.mjs --check    check every mutation still applies
// Output: raw test output for each mutation, then a summary that checks every listed test failed.

import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync as copy, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const repo = process.cwd();
const NODE = process.execPath;
const unit = (file) => [NODE, "--test", "--test-timeout=60000", `test/unit/${file}`];
const browser = (files, grep, project = "game") => ["npx", "playwright", "test", ...files.split(" ").map((f) => `test/browser/${f}`), "--reporter=list", "--no-deps", `--project=${project}`, ...(grep ? ["-g", grep] : [])];

const ANY = "assets/icons/icon.svg";
const MASK = "assets/icons/icon-maskable.svg";
const SW = "public/sw.js";
const VERSION = "public/js/version.js";
const V8 = "fce1ded";
const SIZES = ["320x568", "360x640", "390x844", "412x915", "1280x800", "360x740"];
const T = {
  source: "C6 icons: drawn from the committed SVGs (made-from.json matches them), shapes of our own, referring only to their own gradient and filter",
  pixels: "C6 icons: cream knight on the felt green; the maskable icon is full-bleed and keeps the knight inside the central safe zone",
  vNumber: "C5 version: the release number is a whole number of 1 or more and the date is a real date; this is Version 9",
  vStart: (s) => `C5 version: the line shows "Version 9, 15 December 2026" on the busiest start screen, which fits with 44 px controls, at ${s}`,
  vProgress: (s) => `C5 version: the line shows on Progress by the Licences link, which fits with every row, at ${s}`,
  next: (s) => `C5 version: a waiting Version 10 is offered as "Version 10 is ready." in the version line's place; the start screen fits; after "Use it now" the line says Version 10 and the board colour is kept, offline too, at ${s}`,
  v8: '2h update: from Version 8 to Version 9 through "Use it now"; everything saved is kept, the icons are the new knight, and Version 9 then works offline',
};

// The pawn icons of Version 8, sources and pictures.
const PAWN = ["assets/icons/icon.svg", "assets/icons/icon-maskable.svg", "assets/icons/made-from.json", "public/icons/icon-192.png", "public/icons/icon-512.png", "public/icons/icon-maskable-192.png", "public/icons/icon-maskable-512.png"].map((file) => ({ file, fromCommit: V8 }));
const PAWN_PICTURES = PAWN.filter((e) => e.file.startsWith("public/"));

function rehash(dir) {
  const made = {};
  for (const svg of ["icon.svg", "icon-maskable.svg"]) made[svg] = createHash("sha256").update(readFileSync(join(dir, "assets/icons", svg))).digest("hex");
  writeFileSync(join(dir, "assets/icons/made-from.json"), `${JSON.stringify(made, null, 2)}\n`);
}

const MUTATIONS = [
  // the icon test's sources (agreed widening: gradients and filters, own ids only)
  { id: "I01", what: "The pawn icons of Version 8 are kept (no felt gradient)", edits: PAWN, run: unit("app-manifest.test.mjs"), fails: [T.source] },
  { id: "I02", what: "The felt refers to a file on another site", rehash: true, edits: [{ file: ANY, find: '<rect width="512" height="512" rx="112" fill="url(#felt)"/>', replace: '<rect width="512" height="512" rx="112" fill="url(https://example.org/felt.svg#felt)"/>' }], run: unit("app-manifest.test.mjs"), fails: [T.source] },
  { id: "I03", what: "The shadow refers to an id the file does not have", rehash: true, edits: [{ file: MASK, find: '<g filter="url(#shadow)">', replace: '<g filter="url(#glow)">' }], run: unit("app-manifest.test.mjs"), fails: [T.source] },
  { id: "I04", what: "A picture from elsewhere is drawn in", rehash: true, edits: [{ file: ANY, find: "</svg>", replace: '<image href="knight.png" width="10" height="10"/>\n</svg>' }], run: unit("app-manifest.test.mjs"), fails: [T.source] },
  { id: "I05", what: "Text is written in the icon", rehash: true, edits: [{ file: MASK, find: "</svg>", replace: '<text x="10" y="20">N</text>\n</svg>' }], run: unit("app-manifest.test.mjs"), fails: [T.source] },
  { id: "I06", what: "Some other element (foreignObject) is used", rehash: true, edits: [{ file: ANY, find: "</svg>", replace: "<foreignObject width=\"1\" height=\"1\"></foreignObject>\n</svg>" }], run: unit("app-manifest.test.mjs"), fails: [T.source] },
  { id: "I07", what: "An SVG changed without npm run icons (stale made-from.json)", edits: [{ file: ANY, find: 'fill="#23472c"', replace: 'fill="#23472d"' }], run: unit("app-manifest.test.mjs"), fails: [T.source] },
  // the icon test's pixels
  { id: "P01", what: "The maskable knight is not scaled into the safe zone", render: true, edits: [{ file: MASK, find: '<g transform="translate(256 256) scale(0.78) translate(-256 -256)">', replace: "<g>" }], run: unit("app-manifest.test.mjs"), fails: [T.pixels] },
  { id: "P02", what: "The knight is white, not cream", render: true, edits: [ANY, MASK].map((file) => ({ file, find: /fill="#f4efe6"/g, replace: 'fill="#ffffff"' })), run: unit("app-manifest.test.mjs"), fails: [T.pixels] },
  { id: "P03", what: "The any icon has square corners", render: true, edits: [{ file: ANY, find: '<rect width="512" height="512" rx="112" fill="url(#felt)"/>', replace: '<rect width="512" height="512" fill="url(#felt)"/>' }], run: unit("app-manifest.test.mjs"), fails: [T.pixels] },
  { id: "P04", what: "The maskable felt fades to grey at the corners", render: true, edits: [{ file: MASK, find: '<stop offset="1" stop-color="#163f1e"/>', replace: '<stop offset="1" stop-color="#d8d8d8"/>' }], run: unit("app-manifest.test.mjs"), fails: [T.pixels] },
  { id: "P05", what: "The PNGs are the old pawn while the sources are the knight (npm run icons not run)", edits: PAWN_PICTURES, run: unit("app-manifest.test.mjs"), fails: [T.pixels] },
  // the version, raised to 9
  { id: "V01", what: "Still Version 8 (version.js of Version 8)", regen: true, edits: [{ file: VERSION, fromCommit: V8 }], run: unit("release.test.mjs"), fails: [T.vNumber] },
  { id: "V02", what: "Still Version 8: the version line on the start screen and on Progress", regen: true, edits: [{ file: VERSION, fromCommit: V8 }], run: browser("look-2g.spec.mjs", "busiest start screen|on Progress"), fails: SIZES.flatMap((s) => [T.vStart(s), T.vProgress(s)]) },
  { id: "O01", what: "The worker cannot read a waiting version's number (the changed offline version test)", regen: true, edits: [{ file: SW, find: "const RELEASE_PATTERN = /number:\\s*(\\d+)/;", replace: "const RELEASE_PATTERN = /numero:\\s*(\\d+)/;" }], run: browser("z-offline-version.spec.mjs", "412x915", "offline app"), fails: [T.next("412x915")] },
  // the update from Version 8
  { id: "U01", what: "This copy still says Version 8, so Version 8 offers nothing new by number", regen: true, edits: [{ file: VERSION, fromCommit: V8 }], run: browser("z-offline-v8.spec.mjs", "", "offline app"), fails: [T.v8] },
  { id: "U02", what: "Version 9 ships the pawn pictures (icons not rebuilt)", regen: true, edits: PAWN_PICTURES, run: browser("z-offline-v8.spec.mjs", "", "offline app"), fails: [T.v8] },
  { id: "U03", what: "Version 9's worker forgets the saved board colour (clears localStorage when it takes over)", regen: true, edits: [{ file: "public/js/updates.js", find: 'export const AFTER_UPDATE_KEY = "family-chess:after-update"; // sessionStorage, one start only', replace: 'export const AFTER_UPDATE_KEY = "family-chess:after-update"; // sessionStorage, one start only\nif (typeof localStorage !== "undefined" && sessionStorage.getItem(AFTER_UPDATE_KEY)) localStorage.clear();' }], run: browser("z-offline-v8.spec.mjs", "", "offline app"), fails: [T.v8] },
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
  if (edit.fromCommit) return writeFileSync(path, execFileSync("git", ["-C", repo, "show", `${edit.fromCommit}:${edit.file}`]));
  if (edit.create !== undefined) {
    mkdirSync(join(path, ".."), { recursive: true });
    return writeFileSync(path, edit.create);
  }
  const text = readFileSync(path, "utf8");
  if (edit.find instanceof RegExp) {
    if (!edit.find.test(text)) throw new Error(`${edit.file}: the pattern is not there: ${edit.find}`);
    return writeFileSync(path, text.replace(edit.find, edit.replace));
  }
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
    if (m.render) execFileSync(NODE, ["scripts/build-icons.mjs"], { cwd: dir });
    if (m.rehash) rehash(dir);
    if (m.regen) execFileSync(NODE, ["scripts/build-sw.mjs"], { cwd: dir });
    // GIT_DIR: the Version 8 update test takes Version 8's files from the repo's own history.
    const r = spawnSync(m.run[0], m.run.slice(1), { cwd: dir, env: { ...process.env, CI: "", GIT_DIR: join(repo, ".git") }, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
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
  const first = [m.render && "icons drawn again", m.rehash && "made-from.json written again", m.regen && "worker list written again"].filter(Boolean);
  console.log(`command: ${m.run.map((a) => (a === NODE ? "node" : a)).join(" ")}${first.length ? `  (first: ${first.join(", ")})` : ""}`);
  console.log(`exit code: ${status}`);
  console.log(lines.join("\n"));
  console.log(`expected to fail: ${m.fails.length} test(s); ${verdict}${missing.length ? `; did not fail: ${missing.join(" | ")}` : ""}`);
}

console.log("\n===== SUMMARY");
for (const r of results) console.log(`${r.id}: ${r.verdict}`);
const bad = results.filter((r) => r.verdict !== "FAILED AS EXPECTED");
console.log(bad.length ? `${bad.length} mutation(s) did not fail as expected` : `all ${results.length} mutations failed as expected`);
process.exit(bad.length ? 1 : 0);
