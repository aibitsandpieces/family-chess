// Phase 2f fail-first evidence for the changes after the fresh review (items 1 to 9).
//
// The same runner as docs/phases/phase-2f-fail-first.mjs: each mutation is applied to a fresh
// throwaway copy of the committed code (git archive HEAD into scratch/, never committed), and
// `regen: true` writes the copy's service worker list again first.
//
// Usage (from the repo root):
//   node docs/phases/phase-2f-fix-1-fail-first.mjs            run every mutation
//   node docs/phases/phase-2f-fix-1-fail-first.mjs R01 R05    run chosen mutations
//   node docs/phases/phase-2f-fix-1-fail-first.mjs --check    check every mutation still applies

import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync as copy, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const repo = process.cwd();
const NODE = process.execPath;
const unit = (file) => [NODE, "--test", `test/unit/${file}`];
const browser = (files, grep) => ["npx", "playwright", "test", ...files.split(" ").map((f) => `test/browser/${f}`), "--reporter=list", "--no-deps", ...(grep ? ["-g", grep] : [])];

const SW = "public/sw.js";
const GEN = "scripts/build-sw.mjs";
const UP = "public/js/updates.js";
const APPJS = "public/js/app.js";
const MAN = "public/manifest.webmanifest";
const PD = "scripts/post-deploy-check.mjs";
const TX = "public/js/review-text.js";
const T = {
  useNow: "C4 updates: \"Use it now\" tells the waiting version to take over, marks the next start for the start screen, and reloads only when the new version is in charge",
  late: "C4 updates (fresh review 1, 7): when the new version takes over late, after the player started a game or opened something, the page is not loaded again and no mark is left",
  replaced: "C4 updates (fresh review 9): a version asked to take over but replaced by a newer one before it did is forgotten, and the newer one is offered",
  install: "C3 worker rules (fresh review 2): an install whose cache was deleted while it was being filled (an older version taking over) fails, so it is tried again",
  heal: "C3 worker rules (fresh review 2, nit 4): a listed file missing from the cache is fetched, checked and kept again; one that does not match is used but not kept",
  redirect: "C3 worker rules (fresh review 3): a redirected answer is never kept, even with the right content",
  hidden: "C3 service worker (fresh review nit 5): hidden files are never listed, and public/ holds none",
  licences: "C1 manifest (fresh review nit 6): the Licences page has the same tab icon",
  lateBrowser: "C4 update (fresh review 1): when Chrome lets the new version in only after the player has started a game, the game is never loaded again under the player",
  third: "C4 update (fresh review 9): with B waiting, a third version C arrives and replaces it; \"Use it now\" brings in C, its cache is whole and it works offline",
  deployOk: "C14 C2 post-deploy check (fresh review 3): the worker installs every listed file and the game loads again offline from it",
  deployBad: "C14 C2 post-deploy check (fresh review 3): a site whose worker cannot install (a file that does not match its list) fails the check",
};

const MUTATIONS = [
  { id: "R01", what: "The page reloads on the switch whatever the game is doing", edits: [{ file: UP, find: "    if (asked && canReload()) {", replace: "    if (asked) {" }],
    run: unit("app-updates.test.mjs"), fails: [T.late] },
  { id: "R02", what: "The start-screen mark is set when asking, not when switching", edits: [{ file: UP, find: "    asked = worker;\n    toStart = start;\n", replace: "    asked = worker;\n    toStart = start;\n    if (start) session?.setItem(AFTER_UPDATE_KEY, \"1\");\n" }],
    run: unit("app-updates.test.mjs"), fails: [T.useNow, T.late] },
  { id: "R03", what: "A version asked for but replaced is never forgotten", edits: [{ file: UP, find: "        if (asked === worker) asked = null; // replaced by a newer version before it took over\n", replace: "" }],
    run: unit("app-updates.test.mjs"), fails: [T.replaced] },
  { id: "R04", what: "The game lets a late switch reload it at any time", regen: true, edits: [{ file: APPJS, find: "  canReload: quietMoment,", replace: "  canReload: () => true," }],
    run: browser("z-offline-update.spec.mjs", "fresh review 1"), fails: [T.lateBrowser] },
  { id: "R05", what: "Install does not check its cache at the end", edits: [{ file: SW, find: "    if (!(await caches.has(CACHE))) throw new Error(CACHE);\n    const kept = await caches.open(CACHE);\n    for (const [path] of FILES) if (!(await kept.match(new URL(path, scope())))) throw new Error(path);\n", replace: "" }],
    run: unit("app-sw.test.mjs"), fails: [T.install] },
  { id: "R06", what: "A cache miss is only fetched, never checked or kept", edits: [{ file: SW, find: "    if (kept) return kept;\n", replace: "    if (kept) return kept;\n    if (kept === undefined) return fetch(request);\n" }],
    run: unit("app-sw.test.mjs"), fails: [T.heal] },
  { id: "R07", what: "A cache miss keeps whatever the network sends", edits: [{ file: SW, find: "      return fetch(request); // not this version's file, or no network: as without the worker", replace: "      const answer = await fetch(request);\n      await cache.put(key, answer.clone());\n      return answer;" }],
    run: unit("app-sw.test.mjs"), fails: [T.heal] },
  { id: "R08", what: "Redirected answers are kept", edits: [{ file: SW, find: "if (response.ok && !response.redirected && ", replace: "if (response.ok && " }],
    run: unit("app-sw.test.mjs"), fails: [T.redirect] },
  { id: "R09", what: "Hidden files are listed", edits: [{ file: GEN, find: "      if (entry.name.startsWith(\".\")) continue; // hidden files (.DS_Store and the like) are not the game's\n", replace: "" }],
    run: unit("app-sw.test.mjs"), fails: [T.hidden] },
  { id: "R10", what: "The Licences page has no tab icon", edits: [{ file: "public/licences.html", find: '  <link rel="icon" href="icons/icon-192.png" type="image/png">\n', replace: "" }],
    run: unit("app-manifest.test.mjs"), fails: [T.licences] },
  { id: "R11", what: "A newer version arriving while one waits is not followed", regen: true, edits: [{ file: UP, find: '      registration.addEventListener("updatefound", () => follow(registration.installing));\n', replace: "" }],
    run: browser("z-offline-update.spec.mjs", "fresh review 9"), fails: [T.third] },
  { id: "R12", what: "The post-deploy check does not wait for the worker", edits: [{ file: PD, find: "  out.installed = await page.evaluate(() => Promise.race([", replace: "  out.installed = true || await page.evaluate(() => Promise.race([" }],
    run: browser("z-offline-deploy.spec.mjs"), fails: [T.deployBad] },
  { id: "R13", what: "The post-deploy check passes without the offline load", edits: [{ file: PD, find: "ok: Boolean(reply) && swNoCache && manifestOk && offline.offlineOk,", replace: "ok: Boolean(reply) && swNoCache && manifestOk," }],
    run: browser("z-offline-deploy.spec.mjs"), fails: [T.deployBad] },
  { id: "R14", what: "The worker does not answer a load of the start address (the post-deploy check must notice offline)", regen: true, edits: [{ file: SW, find: '  if (path === "") path = "index.html";\n', replace: "" }],
    run: browser("z-offline-deploy.spec.mjs", "installs every listed file"), fails: [T.deployOk] },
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
