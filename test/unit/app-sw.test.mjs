// Phase 2f criterion 3: the service worker keeps exactly the files the game needs, and its version
// changes whenever any of them (or the worker itself) changes. Also its rules, run in Node against
// stand-ins for the browser's caches and network: every file is checked against its hash, a new
// version waits for "use-now", only this game's old caches are removed, and only listed same-site
// files come from the cache.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, posix } from "node:path";
import vm from "node:vm";
import { BEGIN, END, PUBLIC_DIR, buildServiceWorker, listFiles, splitWorker } from "../../scripts/build-sw.mjs";

const SW = readFileSync(join(PUBLIC_DIR, "sw.js"), "utf8");
const sha256 = (data) => createHash("sha256").update(data).digest("hex");

test("C3 service worker: the committed sw.js is up to date with public/ (run npm run sw after changing any file)", () => {
  assert.equal(SW, buildServiceWorker().text);
  assert.equal(SW.split(BEGIN).length, 2);
  assert.equal(SW.split(END).length, 2);
});

test("C3 service worker: the list is every file under public/ except sw.js itself, each with its SHA-256", () => {
  const { files, version } = buildServiceWorker();
  assert.deepEqual(files.map(([p]) => p), listFiles());
  assert.ok(!files.some(([p]) => p === "sw.js"));
  for (const [path, hash] of files) assert.equal(hash, sha256(readFileSync(join(PUBLIC_DIR, path))), path);
  for (const needed of ["index.html", "licences.html", "manifest.webmanifest", "js/app.js", "js/updates.js", "data/puzzles.json", "data/openings.json",
    "vendor/stockfish@19.0.1/stockfish-19-lite-single.js", "vendor/stockfish@19.0.1/stockfish-19-lite-single.wasm", "icons/icon-512.png"]) {
    assert.ok(files.some(([p]) => p === needed), needed);
  }
  assert.match(SW, new RegExp(`const VERSION = "${version}";`));
  assert.match(version, /^[0-9a-f]{16}$/);
});

// Every file the pages refer to, followed from the two pages through HTML, the manifest, JS and CSS.
function crawl() {
  const found = new Set();
  const queue = ["index.html", "licences.html"];
  const add = (from, ref) => {
    if (/^(https?:|data:|blob:|#|mailto:)/.test(ref) || ref === "") return;
    const path = posix.normalize(posix.join(posix.dirname(from), ref.split(/[?#]/)[0]));
    const target = path === "." ? "index.html" : path.replace(/\/$/, "/index.html").replace(/^\.\//, "");
    if (!found.has(target)) queue.push(target);
  };
  while (queue.length) {
    const file = queue.shift();
    if (found.has(file)) continue;
    found.add(file);
    let text;
    try {
      text = readFileSync(join(PUBLIC_DIR, file), file.endsWith(".png") || file.endsWith(".wasm") || file.endsWith(".woff2") ? null : "utf8");
    } catch {
      continue; // reported as missing below
    }
    if (typeof text !== "string") continue;
    if (file.endsWith(".html")) for (const m of text.matchAll(/\s(?:href|src)="([^"]+)"/g)) add(file, m[1]);
    if (file.endsWith(".webmanifest")) for (const i of JSON.parse(text).icons) add(file, i.src);
    if (file.endsWith(".js")) {
      for (const m of text.matchAll(/^\s*(?:import|export)\s[^;"'`]*?\bfrom\s*["']([^"'\n]+)["']/gm)) add(file, m[1]);
      for (const m of text.matchAll(/^\s*import\s*["']([^"'\n]+)["']/gm)) add(file, m[1]);
      for (const m of text.matchAll(/\bimport\(\s*["']([^"'\n]+)["']\s*\)/g)) add(file, m[1]);
      for (const m of text.matchAll(/new URL\(\s*["']([^"']+)["']\s*,\s*import\.meta\.url\s*\)/g)) add(file, m[1]);
      // fetch() asks relative to the page, not the module
      if (file.startsWith("js/")) for (const m of text.matchAll(/\bfetch\(\s*["']([^"']+)["']/g)) add("index.html", m[1]);
    }
    if (file.endsWith(".css")) for (const m of text.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) add(file, m[1]);
  }
  return found;
}

test("C3 service worker: every file the pages refer to (HTML, the manifest's icons, JS imports, the engine's Worker, fetched data, CSS) is in the list", () => {
  const listed = new Set(listFiles());
  const reached = crawl();
  for (const file of reached) assert.ok(listed.has(file), `${file} is needed but not kept`);
  for (const needed of ["js/review-text.js", "js/updates.js", "vendor/stockfish@19.0.1/stockfish-19-lite-single.js", "data/puzzles.json", "data/openings.json",
    "vendor/cm-chessboard@8.15.8/src/Chessboard.js", "vendor/inter@5.3.1/inter-latin-400-normal.woff2", "icons/icon-maskable-512.png", "vendor/stockfish@19.0.1/Copying.txt"]) {
    assert.ok(reached.has(needed), `the crawl reaches ${needed}`);
  }
  assert.ok(reached.size > 50);
  // the engine script loads its wasm beside itself, by its own name
  const engine = readFileSync(join(PUBLIC_DIR, "vendor/stockfish@19.0.1/stockfish-19-lite-single.js"), "utf8");
  assert.match(engine, /\.wasm/);
  assert.ok(listed.has("vendor/stockfish@19.0.1/stockfish-19-lite-single.wasm"));
});

test("C3 service worker: the version changes whenever any kept file changes, and when the worker's own code changes; not otherwise", () => {
  const copy = mkdtempSync(join(tmpdir(), "family-chess-sw-"));
  try {
    cpSync(PUBLIC_DIR, copy, { recursive: true });
    const base = buildServiceWorker(copy).version;
    assert.equal(buildServiceWorker(copy).version, base, "the same files give the same version");
    const seen = new Set([base]);
    for (const path of listFiles(copy)) {
      const full = join(copy, path);
      const original = readFileSync(full);
      writeFileSync(full, Buffer.concat([original, Buffer.from(" ")]));
      const changed = buildServiceWorker(copy).version;
      assert.ok(!seen.has(changed), `changing ${path} gives a new version`);
      seen.add(changed);
      writeFileSync(full, original);
    }
    assert.equal(buildServiceWorker(copy).version, base);
    // the worker's own code
    const sw = join(copy, "sw.js");
    writeFileSync(sw, readFileSync(sw, "utf8").replace('const PREFIX = "family-chess-";', 'const PREFIX = "family-chess-"; // changed'));
    assert.notEqual(buildServiceWorker(copy).version, base);
    // a new file
    writeFileSync(sw, SW);
    writeFileSync(join(copy, "js", "new.js"), "export {};\n");
    assert.notEqual(buildServiceWorker(copy).version, base);
    assert.ok(buildServiceWorker(copy).files.some(([p]) => p === "js/new.js"));
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
});

// ---- The worker's rules, with stand-ins for the browser ----

const SCOPE = "https://family.example/";

// Like the browser's: a cache object opened before its cache was deleted still takes puts, which then
// land nowhere. afterPut(key, stores) lets a test act between puts.
function fakeCaches(afterPut = () => {}) {
  const stores = new Map();
  const open = async (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name);
    return {
      match: async (key) => store.get(String(key))?.clone(),
      put: async (key, response) => {
        store.set(String(key), response);
        afterPut(String(key), stores);
      },
    };
  };
  return { stores, api: { open, has: async (name) => stores.has(name), keys: async () => [...stores.keys()], delete: async (name) => stores.delete(name) } };
}

// Loads sw.js with the given list in a fresh context. bodies maps a path to what the server sends.
function loadWorker({ files = [["index.html", "<p>A</p>"], ["js/app.js", "app"], ["vendor/x@1/x.js", "x"]], served = {}, afterPut, redirected = [] } = {}) {
  const hashed = files.map(([p, body]) => [p, sha256(body)]);
  const { before, after } = splitWorker(SW);
  const code = `${before}const VERSION = "v1";\nconst FILES = ${JSON.stringify(hashed)};\n${after}`;
  const handlers = {};
  const calls = { fetch: [], skipWaiting: 0, claim: 0 };
  const caches = fakeCaches(afterPut);
  const bodies = Object.fromEntries(files);
  const self = {
    registration: { scope: SCOPE },
    clients: { claim: async () => void calls.claim++ },
    skipWaiting: async () => void calls.skipWaiting++,
    addEventListener: (type, f) => (handlers[type] = f),
  };
  const fetch = async (input, init = {}) => {
    const url = String(typeof input === "object" && !(input instanceof URL) ? input.url : input);
    calls.fetch.push({ url, cache: init.cache });
    const path = url.slice(SCOPE.length);
    const list = served[path];
    const body = Array.isArray(list) ? list.shift() : list ?? bodies[path];
    if (body === undefined) return new Response("", { status: 404 });
    const response = new Response(body, { status: 200 });
    if (redirected.includes(path)) Object.defineProperty(response, "redirected", { value: true });
    return response;
  };
  vm.runInNewContext(code, { self, caches: caches.api, fetch, crypto, URL, Response, Request, Promise, Uint8Array, Map, Error, console });
  const run = async (type, event) => {
    const waits = [];
    let responded = null;
    handlers[type]({ ...event, waitUntil: (p) => waits.push(p), respondWith: (p) => (responded = p) });
    await Promise.all(waits);
    return responded;
  };
  return { run, calls, caches, handlers };
}

const request = (url, { method = "GET", mode = "cors" } = {}) => ({ url, method, mode });

test("C3 worker rules: install keeps every file after checking its hash; vendored files may come from the browser's own copy, the rest are asked of the server; no skipWaiting", async () => {
  const w = loadWorker();
  await w.run("install", {});
  const store = w.caches.stores.get("family-chess-v1");
  assert.deepEqual([...store.keys()].sort(), [`${SCOPE}index.html`, `${SCOPE}js/app.js`, `${SCOPE}vendor/x@1/x.js`]);
  assert.deepEqual(Object.fromEntries(w.calls.fetch.map((f) => [f.url.slice(SCOPE.length), f.cache])), { "index.html": "no-cache", "js/app.js": "no-cache", "vendor/x@1/x.js": "default" });
  assert.equal(w.calls.skipWaiting, 0);
});

test("C3 worker rules: a file that does not match is asked for once more straight from the server; if it still does not match the install fails", async () => {
  const fixed = loadWorker({ served: { "js/app.js": ["old app", "app"] } });
  await fixed.run("install", {});
  assert.deepEqual(fixed.calls.fetch.filter((f) => f.url.endsWith("js/app.js")).map((f) => f.cache), ["no-cache", "reload"]);
  assert.equal(await (await fixed.caches.stores.get("family-chess-v1").get(`${SCOPE}js/app.js`)).text(), "app");

  const broken = loadWorker({ served: { "js/app.js": ["old app", "old app"] } });
  await assert.rejects(broken.run("install", {}));
  assert.ok(!broken.caches.stores.get("family-chess-v1").has(`${SCOPE}js/app.js`));
  const missing = loadWorker({ served: { "index.html": [undefined, undefined] } });
  await assert.rejects(missing.run("install", {}));
});

test("C3 worker rules: activate removes only this game's caches of other versions, then looks after the open pages", async () => {
  const w = loadWorker();
  for (const name of ["family-chess-old", "family-chess-v1", "someone-else"]) await w.caches.api.open(name);
  await w.run("activate", {});
  assert.deepEqual([...w.caches.stores.keys()].sort(), ["family-chess-v1", "someone-else"]);
  assert.equal(w.calls.claim, 1);
});

test("C3 worker rules: a new version takes over only on the game's \"use-now\" message", async () => {
  const w = loadWorker();
  await w.run("message", { data: "something else" });
  assert.equal(w.calls.skipWaiting, 0);
  await w.run("message", { data: "use-now" });
  assert.equal(w.calls.skipWaiting, 1);
});

test("C3 worker rules: listed same-site files come from the cache (the page for the start address too); anything else is left to the network", async () => {
  const w = loadWorker();
  await w.run("install", {});
  w.calls.fetch.length = 0;
  const page = await w.run("fetch", { request: request(SCOPE, { mode: "navigate" }) });
  assert.equal(await (await page).text(), "<p>A</p>");
  const withQuery = await w.run("fetch", { request: request(`${SCOPE}?source=home`, { mode: "navigate" }) });
  assert.equal(await (await withQuery).text(), "<p>A</p>");
  assert.equal(await (await w.run("fetch", { request: request(`${SCOPE}js/app.js`) })).text(), "app");
  assert.equal(w.calls.fetch.length, 0, "nothing asked of the network");
  for (const r of [
    request("https://elsewhere.example/js/app.js"),
    request(`${SCOPE}js/app.js`, { method: "POST" }),
    request(`${SCOPE}js/app.js?x=1`),
    request(`${SCOPE}not-listed.txt`),
  ]) assert.equal(await w.run("fetch", { request: r }), null, `${r.method} ${r.url} is left alone`);
});

test("C3 worker rules: a listed file missing from the cache is fetched from the network", async () => {
  const w = loadWorker();
  const answer = await w.run("fetch", { request: request(`${SCOPE}js/app.js`) });
  assert.equal(await (await answer).text(), "app");
});

test("C3 service worker: the generated block holds only the version and the list", () => {
  const { block } = splitWorker(SW);
  const lines = block.trim().split("\n");
  assert.match(lines[0], /^const VERSION = "[0-9a-f]{16}";$/);
  assert.equal(lines[1], "const FILES = [");
  assert.equal(lines.at(-1), "];");
  assert.equal(lines.length, listFiles().length + 3);
  assert.equal(dirname(join(PUBLIC_DIR, "sw.js")), PUBLIC_DIR, "at the root, so it looks after the whole site");
});

test("C3 worker rules (fresh review 2): an install whose cache was deleted while it was being filled (an older version taking over) fails, so it is tried again", async () => {
  let deleted = false;
  const w = loadWorker({
    afterPut: (key, stores) => {
      if (!deleted) {
        deleted = true;
        stores.delete("family-chess-v1"); // B's activate deletes C's half-filled cache
      }
    },
  });
  await assert.rejects(w.run("install", {}));
  // and if the cache is there again but misses a file, the install fails too
  const partial = loadWorker({ afterPut: (key, stores) => key.endsWith("js/app.js") && stores.get("family-chess-v1").delete(key) });
  await assert.rejects(partial.run("install", {}));
  // a whole install still succeeds
  await loadWorker().run("install", {});
});

test("C3 worker rules (fresh review 2, nit 4): a listed file missing from the cache is fetched, checked and kept again; one that does not match is used but not kept", async () => {
  const w = loadWorker();
  const answer = await w.run("fetch", { request: request(`${SCOPE}js/app.js`) });
  assert.equal(await (await answer).text(), "app");
  assert.equal(w.calls.fetch[0].cache, "no-cache");
  assert.equal(await (await w.caches.stores.get("family-chess-v1").get(`${SCOPE}js/app.js`)).text(), "app");
  const wrong = loadWorker({ served: { "js/app.js": ["new app", "new app", "new app"] } });
  const used = await wrong.run("fetch", { request: request(`${SCOPE}js/app.js`) });
  assert.equal(await (await used).text(), "new app");
  assert.ok(!wrong.caches.stores.get("family-chess-v1").has(`${SCOPE}js/app.js`));
});

test("C3 worker rules (fresh review 3): a redirected answer is never kept, even with the right content", async () => {
  const w = loadWorker({ redirected: ["index.html"] });
  await assert.rejects(w.run("install", {}));
  assert.ok(!w.caches.stores.get("family-chess-v1").has(`${SCOPE}index.html`));
});

test("C3 service worker (fresh review nit 5): hidden files are never listed, and public/ holds none", () => {
  const hidden = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith(".")) hidden.push(join(dir, e.name));
      else if (e.isDirectory()) walk(join(dir, e.name));
    }
  };
  walk(PUBLIC_DIR);
  assert.deepEqual(hidden, []);
  const copy = mkdtempSync(join(tmpdir(), "family-chess-dot-"));
  try {
    writeFileSync(join(copy, "index.html"), "x");
    writeFileSync(join(copy, ".DS_Store"), "x");
    mkdirSync(join(copy, ".git"));
    writeFileSync(join(copy, ".git", "HEAD"), "x");
    assert.deepEqual(listFiles(copy), ["index.html"]);
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
});
