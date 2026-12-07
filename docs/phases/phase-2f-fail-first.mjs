// Phase 2f fail-first evidence.
//
// For every new test of Phase 2f, this script shows that it FAILS against a deliberately broken copy
// of the code. Each mutation is applied to a fresh throwaway copy of the committed code (git archive
// HEAD into scratch/, which is never committed), never to the repo itself, and nothing broken is ever
// committed. The same runner as docs/phases/phase-2e-fail-first.mjs, plus two things: an edit may copy
// a file over another ({ file, copyFrom }), and `regen: true` writes the copy's service worker list
// again after the edits (as a builder would with npm run sw), so a browser test meets the broken code
// itself rather than a worker that refuses to install. (S05, S12, D03, D04, B03, B06 and B07 were
// brought up to date with the code after the fresh review, so the script still runs at the head.)
//
// Usage (from the repo root):
//   node docs/phases/phase-2f-fail-first.mjs            run every mutation
//   node docs/phases/phase-2f-fail-first.mjs S01 B04    run chosen mutations
//   node docs/phases/phase-2f-fail-first.mjs --check    check every mutation still applies
// Output: raw test output for each mutation, then a summary that checks every listed test failed.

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
const TX = "public/js/review-text.js";
const T = {
  m1: "C1 manifest: name, short name, start address, standalone display, portrait, the look's colours",
  m2: "C1 manifest: icons of 192 and 512 px for any use and for masking, each a PNG that exists at that size",
  m3: "C1 manifest: the page links it (with cookies, for a preview behind a sign-in), the bar colour matches, and the tab icon is ours",
  m4: "C6 manifest words: they are the templates file's APP words, which match the game's title, in the house style",
  m5: "C6 icons: drawn from the committed SVGs (made-from.json matches them), plain shapes of our own, no picture or text from elsewhere",
  m6: "C6 icons: cream pawn on the green; the maskable icon is full-bleed and keeps the pawn inside the central safe zone",
  upToDate: "C3 service worker: the committed sw.js is up to date with public/ (run npm run sw after changing any file)",
  list: "C3 service worker: the list is every file under public/ except sw.js itself, each with its SHA-256",
  crawl: "C3 service worker: every file the pages refer to (HTML, the manifest's icons, JS imports, the engine's Worker, fetched data, CSS) is in the list",
  version: "C3 service worker: the version changes whenever any kept file changes, and when the worker's own code changes; not otherwise",
  install: "C3 worker rules: install keeps every file after checking its hash; vendored files may come from the browser's own copy, the rest are asked of the server; no skipWaiting",
  mismatch: "C3 worker rules: a file that does not match is asked for once more straight from the server; if it still does not match the install fails",
  activate: "C3 worker rules: activate removes only this game's caches of other versions, then looks after the open pages",
  message: "C3 worker rules: a new version takes over only on the game's \"use-now\" message",
  fetch: "C3 worker rules: listed same-site files come from the cache (the page for the start address too); anything else is left to the network",
  missing: "C3 worker rules: a listed file missing from the cache is fetched from the network",
  h1: "C5 headers: vercel.json serves /sw.js with no caching and keeps the vendored files immutable",
  h2: "C5 headers: the local server's rules (read from vercel.json) give the same answer for every kind of file",
  h3: "C5 headers: real responses from the local server",
  h4: "C5 serve: startServer({ dir }) serves another folder, switchable per request, and still nothing outside it",
  register: "C4 updates: registers the worker at the root with the HTTP cache bypassed; a refused registration is silent",
  reported: "C4 updates: a new version is reported once it has installed, only when an old one is in charge (not on the first install)",
  useNow: "C4 updates: \"Use it now\" tells the waiting version to take over, marks the next start for the start screen, and reloads only when the new version is in charge",
  otherTab: "C4 updates: a change of version this page did not ask for (another tab) never reloads it",
  atStart: "C4 updates: at the start of the app a waiting version is used at once only if the game allows it (and then the game opens as after any reload)",
  engineFirst: "C4 updates: nothing is registered or switched until the game's engine has loaded (Chrome holds a new version back while the old one still serves the engine's files)",
  hourly: "C4 updates: coming back into view checks for a new version at most once an hour",
  persist: "C4 updates: the browser is asked to keep the files and saved data only in the installed app",
  words: "C6 updates: the new code holds no words of its own; the offer's words come from the templates file and are set with textContent",
  offline: "C2 offline: after one visit the game, its engine, a finished game's lesson, practice, puzzles, checkmate practice, progress and Licences all work with no network",
  csp: "C5 offline: with the service worker in charge the Content Security Policy still holds, the page asks no other site for anything, and the cached page keeps its headers",
  mid: "C4 update: a new version found mid-game waits, unseen, through the game and the lesson; on the start screen \"Use it now\" brings it in and every saved thing is kept",
  start: "C4 update: when the app starts again with a new version waiting, it is used at once if no game is in progress",
  inGame: "C4 update: with a game in progress a new version is not used when the page loads again; once the app is closed and opened, the saved game goes on in the new version",
  fits: "C4 update: the start screen with the offer, the practice offer and the last game row fits every screen size, and every control is at least 44 by 44 px",
  installable: "C1 install: Chrome finds the game installable: the manifest has no errors and there are no installability errors",
  postDeploy: "C14 the post-deploy check loads a URL, starts a game and plays one legal move",
};

const MUTATIONS = [
  // ---- unit: test/unit/app-manifest.test.mjs ----
  { id: "M01", what: "The manifest asks for a browser tab, not a standalone app", edits: [{ file: MAN, find: '"display": "standalone"', replace: '"display": "browser"' }],
    run: unit("app-manifest.test.mjs"), fails: [T.m1] },
  { id: "M02", what: "The 512 px maskable icon is missing from the manifest", edits: [{ file: MAN, find: ',\n    { "src": "icons/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }', replace: "" }],
    run: unit("app-manifest.test.mjs"), fails: [T.m2] },
  { id: "M03", what: "The manifest link sends no cookies", edits: [{ file: "public/index.html", find: ' crossorigin="use-credentials"', replace: "" }],
    run: unit("app-manifest.test.mjs"), fails: [T.m3] },
  { id: "M04", what: "The manifest's name is not the templates file's", edits: [{ file: MAN, find: '"name": "Family chess"', replace: '"name": "Family Chess"' }],
    run: unit("app-manifest.test.mjs"), fails: [T.m1, T.m4] },
  { id: "M05", what: "The templates file's description changes but the manifest does not", edits: [{ file: TX, find: 'description: "A chess game that helps a beginner improve.",', replace: 'description: "A chess game for the family.",' }],
    run: unit("app-manifest.test.mjs"), fails: [T.m4] },
  { id: "M06", what: "An icon SVG changed without making the PNGs again", edits: [{ file: "assets/icons/icon.svg", find: '<rect width="512" height="512" rx="112" fill="#2f6b4f"/>', replace: '<rect width="512" height="512" rx="96" fill="#2f6b4f"/>' }],
    run: unit("app-manifest.test.mjs"), fails: [T.m5] },
  { id: "M07", what: "The maskable icon is the rounded one (clear corners, pawn too big for the safe zone)", edits: [{ file: "public/icons/icon-maskable-512.png", copyFrom: "public/icons/icon-512.png" }],
    run: unit("app-manifest.test.mjs"), fails: [T.m6] },
  { id: "M08", what: "The 192 px icon is really 512 px", edits: [{ file: "public/icons/icon-192.png", copyFrom: "public/icons/icon-512.png" }],
    run: unit("app-manifest.test.mjs"), fails: [T.m2] },

  // ---- unit: test/unit/app-sw.test.mjs ----
  { id: "S01", what: "A file changed without writing the worker's list again", edits: [{ file: "public/css/licences.css", append: "\n/* changed */\n" }],
    run: unit("app-sw.test.mjs"), fails: [T.upToDate] },
  { id: "S02", what: "The generator leaves out the data folder", edits: [{ file: GEN, find: "return out.filter((p) => p !== SW_FILE).sort(byPath);", replace: 'return out.filter((p) => p !== SW_FILE && !p.startsWith("data/")).sort(byPath);' }],
    run: unit("app-sw.test.mjs"), fails: [T.upToDate, T.crawl] },
  { id: "S03", what: "The version is worked out from the file names only", edits: [{ file: GEN, find: "const version = sha256(`${JSON.stringify(files)}\\n${before}${after}`).slice(0, 16);", replace: "const version = sha256(`${JSON.stringify(files.map(([p]) => p))}\\n${before}${after}`).slice(0, 16);" }],
    run: unit("app-sw.test.mjs"), fails: [T.upToDate, T.version] },
  { id: "S04", what: "The version ignores the worker's own code", edits: [{ file: GEN, find: "const version = sha256(`${JSON.stringify(files)}\\n${before}${after}`).slice(0, 16);", replace: "const version = sha256(`${JSON.stringify(files)}`).slice(0, 16);" }],
    run: unit("app-sw.test.mjs"), fails: [T.upToDate, T.version] },
  { id: "S05", what: "Install keeps files without checking their hashes", edits: [{ file: SW, find: "    if (response.ok && !response.redirected && (await sha256(await response.clone().arrayBuffer())) === hash) return response;", replace: "    if (response.ok) return response;" }],
    run: unit("app-sw.test.mjs"), fails: [T.mismatch] },
  { id: "S06", what: "A new version takes over as soon as it installs", edits: [{ file: SW, find: "    const cache = await caches.open(CACHE);\n    // a file kept", replace: "    self.skipWaiting();\n    const cache = await caches.open(CACHE);\n    // a file kept" }],
    run: unit("app-sw.test.mjs"), fails: [T.install] },
  { id: "S07", what: "Vendored files are always asked of the server", edits: [{ file: SW, find: '[path.startsWith("vendor/") ? "default" : "no-cache", "reload"]', replace: '["no-cache", "reload"]' }],
    run: unit("app-sw.test.mjs"), fails: [T.install] },
  { id: "S08", what: "Activate removes every cache, not only this game's old ones", edits: [{ file: SW, find: "if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);", replace: "if (name !== CACHE) await caches.delete(name);" }],
    run: unit("app-sw.test.mjs"), fails: [T.activate] },
  { id: "S09", what: "Any message makes a new version take over", edits: [{ file: SW, find: 'if (event.data === "use-now") event.waitUntil(self.skipWaiting());', replace: "event.waitUntil(self.skipWaiting());" }],
    run: unit("app-sw.test.mjs"), fails: [T.message] },
  { id: "S10", what: "Requests to other sites are answered from the cache", edits: [{ file: SW, find: "  if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) return;\n", replace: "" }],
    run: unit("app-sw.test.mjs"), fails: [T.fetch] },
  { id: "S11", what: "The start address is not answered with index.html", edits: [{ file: SW, find: '  if (path === "") path = "index.html";\n', replace: "" }],
    run: unit("app-sw.test.mjs"), fails: [T.fetch] },
  { id: "S12", what: "A file missing from the cache is not fetched", edits: [
    { file: SW, find: "      const checked = await fetchChecked(path, LISTED.get(path));", replace: "      throw new Error(path);\n      const checked = await fetchChecked(path, LISTED.get(path));" },
    { file: SW, find: "      return fetch(request); // not this version's file, or no network: as without the worker", replace: "      return new Response(\"\", { status: 504 });" },
  ],
    run: unit("app-sw.test.mjs"), fails: [T.missing] },

  // ---- unit: test/unit/app-headers.test.mjs ----
  { id: "H01", what: "No rule for /sw.js in vercel.json", edits: [{ file: "vercel.json", find: ',\n    {\n      "source": "/sw.js",\n      "headers": [{ "key": "Cache-Control", "value": "no-cache, no-store, must-revalidate" }]\n    }', replace: "" }],
    run: unit("app-headers.test.mjs"), fails: [T.h1, T.h2, T.h3, T.h4] },
  { id: "H02", what: "The service worker file is cached for an hour", edits: [{ file: "vercel.json", find: '"value": "no-cache, no-store, must-revalidate"', replace: '"value": "public, max-age=3600"' }],
    run: unit("app-headers.test.mjs"), fails: [T.h1, T.h2, T.h3, T.h4] },
  { id: "H03", what: "The local server does not know the manifest's type", edits: [{ file: "scripts/serve.mjs", find: '  ".webmanifest": "application/manifest+json", // Phase 2f: the home-screen app\'s manifest\n', replace: "" }],
    run: unit("app-headers.test.mjs"), fails: [T.h3] },
  { id: "H04", what: "startServer ignores the folder it is given", edits: [{ file: "scripts/serve.mjs", find: 'const base = typeof dir === "function" ? dir() : dir;', replace: "const base = PUBLIC_DIR;" }],
    run: unit("app-headers.test.mjs"), fails: [T.h4] },
  { id: "H05", what: "The deployed service worker file is cached (the post-deploy check must notice)", edits: [{ file: "vercel.json", find: '"value": "no-cache, no-store, must-revalidate"', replace: '"value": "public, max-age=3600"' }],
    run: browser("post-deploy.spec.mjs"), fails: [T.postDeploy] },

  // ---- unit: test/unit/app-updates.test.mjs ----
  { id: "D01", what: "Registered without bypassing the HTTP cache", edits: [{ file: UP, find: 'sw.register("sw.js", { updateViaCache: "none" })', replace: 'sw.register("sw.js")' }],
    run: unit("app-updates.test.mjs"), fails: [T.register] },
  { id: "D02", what: "The very first install is reported as a new version", edits: [{ file: UP, find: "const next = worker && sw.controller ? worker : null;", replace: "const next = worker ?? null;" }],
    run: unit("app-updates.test.mjs"), fails: [T.reported] },
  { id: "D03", what: "\"Use it now\" does not mark the start screen", edits: [{ file: UP, find: "function useNow({ start = true } = {}) {", replace: "function useNow({ start = false } = {}) {" }],
    run: unit("app-updates.test.mjs"), fails: [T.useNow] },
  { id: "D04", what: "Any change of version reloads the page", edits: [{ file: UP, find: "    if (asked && canReload()) {", replace: "    if (true) {" }],
    run: unit("app-updates.test.mjs"), fails: [T.otherTab] },
  { id: "D05", what: "The start of the app switches without asking the game", edits: [{ file: UP, find: "        if (canSwitchAtStart()) {", replace: "        if (true) {" }],
    run: unit("app-updates.test.mjs"), fails: [T.atStart] },
  { id: "D06", what: "Every return to view checks for a new version", edits: [{ file: UP, find: ' || now() - lastCheck < CHECK_EVERY_MS) return;', replace: ") return;" }],
    run: unit("app-updates.test.mjs"), fails: [T.hourly] },
  { id: "D07", what: "Persistent storage is asked for in a browser tab too", edits: [{ file: UP, find: 'if (win?.matchMedia?.("(display-mode: standalone)").matches) await nav.storage?.persist?.();', replace: "await nav.storage?.persist?.();" }],
    run: unit("app-updates.test.mjs"), fails: [T.persist] },
  { id: "D10", what: "The start of the app does not wait for the engine to load", edits: [{ file: UP, find: "      await startAfter;\n", replace: "" }],
    run: unit("app-updates.test.mjs"), fails: [T.engineFirst] },
  { id: "D08", what: "Words written in the new code", edits: [{ file: APPJS, find: "ui.updateOfferText.textContent = UPDATE.ready;", replace: 'ui.updateOfferText.textContent = "A new version is ready.";' }],
    run: unit("app-updates.test.mjs"), fails: [T.words] },
  { id: "D09", what: "Words written in the worker", edits: [{ file: SW, find: "  throw new Error(path);", replace: '  throw new Error(`${path} does not match this version`);' }],
    run: unit("app-updates.test.mjs"), fails: [T.words] },

  // ---- browser: test/browser/z-offline-*.spec.mjs (the copy's worker list is written again) ----
  { id: "B01", what: "The game never registers its service worker", regen: true, edits: [{ file: APPJS, find: "updates = watchForUpdates({", replace: "void ({" }],
    run: browser("z-offline-play.spec.mjs"), fails: [T.offline, T.csp] },
  { id: "B02", what: "The puzzles file is left out of the worker's list", regen: true, edits: [{ file: GEN, find: "return out.filter((p) => p !== SW_FILE).sort(byPath);", replace: 'return out.filter((p) => p !== SW_FILE && p !== "data/puzzles.json").sort(byPath);' }],
    run: browser("z-offline-play.spec.mjs", "C2 offline"), fails: [T.offline] },
  { id: "B03", what: "Cached files lose their headers (no Content Security Policy offline)", regen: true, edits: [{ file: SW, find: "    if (response.ok && !response.redirected && (await sha256(await response.clone().arrayBuffer())) === hash) return response;", replace: "    if (response.ok && (await sha256(await response.clone().arrayBuffer())) === hash) return new Response(await response.arrayBuffer());" }],
    run: browser("z-offline-play.spec.mjs", "C5 offline"), fails: [T.csp] },
  // (The offer sits inside the start screen's own section, which is hidden in a game, so the
  // mutation also moves it into the one card, as a bug that shows it during a game would.)
  { id: "B04", what: "The offer shows on every screen, in the middle of a game too", regen: true, edits: [
    { file: APPJS, find: "  ui.updateOffer.hidden = !home || Boolean(extra) || !updates.ready();", replace: "  ui.updateOffer.hidden = !updates.ready();" },
    { file: "public/index.html", find: '        <div id="update-offer" class="update-offer" data-state="" role="status" hidden><span id="update-offer-text"></span> <button type="button" id="update-use"></button></div>\n', replace: "" },
    { file: "public/index.html", find: '<p id="status" class="status" role="status" aria-live="polite">Loading the game.</p>\n', replace: '<p id="status" class="status" role="status" aria-live="polite">Loading the game.</p>\n<div id="update-offer" class="update-offer" data-state="" role="status" hidden><span id="update-offer-text"></span> <button type="button" id="update-use"></button></div>\n' },
  ],
    run: browser("z-offline-update.spec.mjs", "mid-game"), fails: [T.mid] },
  { id: "B05", what: "A new version takes over as soon as it installs", regen: true, edits: [{ file: SW, find: "    const cache = await caches.open(CACHE);\n    // a file kept", replace: "    self.skipWaiting();\n    const cache = await caches.open(CACHE);\n    // a file kept" }],
    run: browser("z-offline-update.spec.mjs", "mid-game|game in progress"), fails: [T.mid, T.inGame] },
  { id: "B06", what: "The start of the app switches even with a game in progress", regen: true, edits: [{ file: APPJS, find: "  canSwitchAtStart: quietMoment,", replace: "  canSwitchAtStart: () => true," }],
    run: browser("z-offline-update.spec.mjs", "game in progress"), fails: [T.inGame] },
  { id: "B07", what: "After \"Use it now\" the game opens on the finished game, not the start screen", regen: true, edits: [{ file: UP, find: "function useNow({ start = true } = {}) {", replace: "function useNow({ start = false } = {}) {" }],
    run: browser("z-offline-update.spec.mjs", "mid-game"), fails: [T.mid] },
  { id: "B08", what: "Using the new version touches saved data", regen: true, edits: [{ file: UP, find: "    worker.postMessage(\"use-now\");", replace: "    globalThis.localStorage?.removeItem(\"family-chess:cards\");\n    worker.postMessage(\"use-now\");" }],
    run: browser("z-offline-update.spec.mjs", "mid-game"), fails: [T.mid] },
  { id: "B09", what: "No switch at the start of the app", regen: true, edits: [{ file: UP, find: "        if (canSwitchAtStart()) {", replace: "        if (false) {" }],
    run: browser("z-offline-update.spec.mjs", "starts again"), fails: [T.start] },
  { id: "B10", what: "The offer's button is too small on a phone", regen: true, edits: [{ file: "public/css/app.css", append: "\n.update-offer button { min-height: 30px !important; padding: 0 4px !important; }\n" }],
    run: browser("z-offline-update.spec.mjs", "fits every screen"), fails: [T.fits] },
  { id: "B11", what: "The manifest asks for a browser tab (Chrome's installability check fails)", regen: true, edits: [{ file: MAN, find: '"display": "standalone"', replace: '"display": "browser"' }],
    run: browser("z-offline-install.spec.mjs", "finds the game installable"), fails: [T.installable] },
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
