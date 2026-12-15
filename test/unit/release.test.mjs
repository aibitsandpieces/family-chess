// Phase 2g criteria 5 and 7 and the two Phase 2f follow-ups: the version number lives in one place
// (public/js/version.js), is a whole number, and the version line is built from it with the
// templates' words; a waiting new version says its number (read from its own cache) so the offer can
// say "Version {n} is ready.", with a 2 second fallback; the worker still serves a checked file when it
// cannot keep it; and the page keeps registering after a start switch that Chrome holds back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { PUBLIC_DIR, splitWorker } from "../../scripts/build-sw.mjs";
import { RELEASE } from "../../public/js/version.js";
import { versionLine } from "../../public/js/version-line.js";
import { UPDATE, VERSION } from "../../public/js/review-text.js";
import { askRelease, watchForUpdates } from "../../public/js/updates.js";

const pub = (f) => readFileSync(join(PUBLIC_DIR, f), "utf8");
const SW = pub("sw.js");
const sha256 = (data) => createHash("sha256").update(data).digest("hex");

test("C5 version: the release number is a whole number of 1 or more and the date is a real date; this is Version 10", () => {
  assert.ok(Number.isInteger(RELEASE.number) && RELEASE.number >= 1, `${RELEASE.number}`);
  assert.equal(RELEASE.number, 10);
  assert.match(RELEASE.date, /^\d{4}-\d{2}-\d{2}$/);
  const d = new Date(`${RELEASE.date}T12:00:00Z`);
  assert.equal(d.toISOString().slice(0, 10), RELEASE.date);
  assert.deepEqual(Object.keys(RELEASE).sort(), ["date", "number"]);
});

test("C5 version: the line reads \"Version 8, 14 December 2026\" from the templates' words, for any date", () => {
  assert.equal(versionLine({ number: 8, date: "2026-12-14" }), "Version 8, 14 December 2026");
  assert.equal(versionLine({ number: 12, date: "2027-01-03" }), "Version 12, 3 January 2027");
  assert.equal(VERSION.months.length, 12);
  assert.equal(versionLine(RELEASE), `Version ${RELEASE.number}, ${Number(RELEASE.date.slice(8))} ${VERSION.months[Number(RELEASE.date.slice(5, 7)) - 1]} ${RELEASE.date.slice(0, 4)}`);
});

test("C5 version: one source; the number is written nowhere else in the shipped code", () => {
  const app = pub("js/app.js");
  const progress = pub("js/progress-screen.js");
  for (const code of [app, progress]) {
    assert.match(code, /import \{ RELEASE \} from "\.\/version\.js";/);
    assert.match(code, /versionLine\(RELEASE\)/);
  }
  assert.ok(!/Version \d/.test(pub("index.html")), "the page has no version of its own");
  assert.ok(!/number:\s*\d/.test(SW), "the worker reads the number from version.js, it does not repeat it");
});

// ---- The worker, with stand-ins for the browser (as in app-sw.test.mjs) ----

const SCOPE = "https://family.example/";

function loadWorker({ files, putFails = false } = {}) {
  const hashed = files.map(([p, body]) => [p, sha256(body)]);
  const { before, after } = splitWorker(SW);
  const code = `${before}const VERSION = "v1";\nconst FILES = ${JSON.stringify(hashed)};\n${after}`;
  const handlers = {};
  const stores = new Map();
  let failing = false;
  const caches = {
    open: async (name) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name);
      return {
        match: async (key) => store.get(String(key))?.clone(),
        put: async (key, response) => {
          if (failing) throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
          store.set(String(key), response);
        },
      };
    },
    has: async (name) => stores.has(name),
    keys: async () => [...stores.keys()],
    delete: async (name) => stores.delete(name),
  };
  const bodies = Object.fromEntries(files);
  const self = { registration: { scope: SCOPE }, clients: { claim: async () => {} }, skipWaiting: async () => {}, addEventListener: (type, f) => (handlers[type] = f) };
  let online = true;
  const fetched = [];
  const fetch = async (input) => {
    fetched.push(input);
    if (!online) throw new TypeError("Failed to fetch");
    const url = String(typeof input === "object" && !(input instanceof URL) ? input.url : input);
    const body = bodies[url.slice(SCOPE.length)];
    return body === undefined ? new Response("", { status: 404 }) : new Response(body, { status: 200 });
  };
  vm.runInNewContext(code, { self, caches, fetch, crypto, URL, Response, Request, Promise, Uint8Array, Map, Error, console, DOMException });
  const run = async (type, event) => {
    const waits = [];
    let responded = null;
    handlers[type]({ ...event, waitUntil: (p) => waits.push(p), respondWith: (p) => (responded = p) });
    await Promise.all(waits);
    return responded;
  };
  return { run, stores, fetched, failPuts: () => (failing = true), offline: () => (online = false) };
}

const VERSION_FILE = (n) => `export const RELEASE = { number: ${n}, date: "2027-01-03" };\n`;

test("C4 update: a waiting version answers with the release number its own files say", async () => {
  const w = loadWorker({ files: [["index.html", "<p>B</p>"], ["js/version.js", VERSION_FILE(9)]] });
  await w.run("install", {});
  const got = [];
  await w.run("message", { data: { type: "release" }, ports: [{ postMessage: (m) => got.push(m) }] });
  assert.deepEqual(JSON.parse(JSON.stringify(got)), [{ release: 9 }]);
  // the real version.js reads the same way
  const real = loadWorker({ files: [["js/version.js", pub("js/version.js")]] });
  await real.run("install", {});
  const mine = [];
  await real.run("message", { data: { type: "release" }, ports: [{ postMessage: (m) => mine.push(m) }] });
  assert.deepEqual(JSON.parse(JSON.stringify(mine)), [{ release: RELEASE.number }]);
  // without its file it says it does not know, and a message with no port is ignored
  const none = loadWorker({ files: [["index.html", "<p>B</p>"]] });
  await none.run("install", {});
  const unknown = [];
  await none.run("message", { data: { type: "release" }, ports: [{ postMessage: (m) => unknown.push(m) }] });
  assert.deepEqual(JSON.parse(JSON.stringify(unknown)), [{ release: null }]);
  await none.run("message", { data: { type: "release" } });
});

test("F2 worker (Phase 2f fresh review follow-up): a checked file that cannot be kept (no room) is still served, without asking the network for it again", async () => {
  const w = loadWorker({ files: [["index.html", "<p>A</p>"], ["js/app.js", "app"]] });
  w.failPuts();
  const answer = await w.run("fetch", { request: { url: `${SCOPE}js/app.js`, method: "GET", mode: "cors" } });
  assert.equal(await (await answer).text(), "app", "the checked answer is used even though it could not be kept");
  assert.equal(w.fetched.length, 1, "asked of the network once (a second ask fails if the connection has gone meanwhile)");
  assert.ok(!w.stores.get("family-chess-v1").has(`${SCOPE}js/app.js`));
});

// ---- The page's side ----

class Target {
  constructor() {
    this.listeners = {};
  }
  addEventListener(type, f) {
    (this.listeners[type] ??= []).push(f);
  }
  fire(type) {
    for (const f of this.listeners[type] ?? []) f();
  }
}
function worker(state = "installed") {
  const w = new Target();
  w.state = state;
  w.messages = [];
  w.postMessage = (m) => w.messages.push(m);
  return w;
}
function browser({ waiting = null, existing = undefined } = {}) {
  const registration = new Target();
  registration.waiting = waiting;
  registration.installing = null;
  registration.update = async () => {};
  const sw = new Target();
  sw.controller = {};
  sw.registered = [];
  sw.getRegistration = async () => (existing === undefined ? registration : existing);
  sw.register = async (url, options) => {
    sw.registered.push([url, options]);
    return registration;
  };
  const doc = new Target();
  doc.visibilityState = "visible";
  const store = new Map();
  return {
    registration, sw, doc,
    nav: { serviceWorker: sw, storage: { persist: async () => {} } },
    win: { location: { reload: () => {} }, matchMedia: () => ({ matches: false }) },
    session: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) },
  };
}
const settle = () => new Promise((r) => setTimeout(r, 0));

test("C4 update: with its number known, a waiting version is offered as \"Version {n} is ready.\"; until it answers it is not offered", async () => {
  const b = browser({ waiting: worker() });
  let answer;
  const asked = [];
  const u = watchForUpdates({ nav: b.nav, doc: b.doc, win: b.win, session: b.session, release: 8, ask: (w) => {
    asked.push(w);
    return new Promise((r) => (answer = r));
  } });
  await settle();
  assert.equal(asked.length, 1);
  assert.equal(u.ready(), false, "not offered while the number is on its way");
  answer(9);
  await settle();
  assert.equal(u.ready(), true);
  assert.equal(u.waitingNumber(), 9);
  assert.equal(UPDATE.readyNumber.replace("{n}", "9"), "Version 9 is ready.");
});

test("C4 update: no answer, a number that is not whole, or one not above this version's: the plain \"A new version is ready.\"", async () => {
  for (const said of [null, 8, 7, 9.5, "9", undefined]) {
    const b = browser({ waiting: worker() });
    const u = watchForUpdates({ nav: b.nav, doc: b.doc, win: b.win, session: b.session, release: 8, ask: async () => said });
    await settle();
    await settle();
    assert.equal(u.ready(), true, String(said));
    assert.equal(u.waitingNumber(), null, String(said));
  }
  // a refused question is the same
  const b = browser({ waiting: worker() });
  const u = watchForUpdates({ nav: b.nav, doc: b.doc, win: b.win, session: b.session, release: 8, ask: async () => {
    throw new Error("x");
  } });
  await settle();
  await settle();
  assert.equal(u.ready(), true);
  assert.equal(u.waitingNumber(), null);
  assert.equal(UPDATE.ready, "A new version is ready.");
});

test("C4 update: the question to the worker gives up after 2 seconds, so the offer comes anyway", async () => {
  const silent = { postMessage: () => {} };
  const start = Date.now();
  assert.equal(await askRelease(silent, 50), null);
  assert.ok(Date.now() - start >= 45);
  const answering = { postMessage: (m, [port]) => port.postMessage({ release: 9 }) };
  assert.equal(await askRelease(answering, 2000), 9);
  const odd = { postMessage: (m, [port]) => port.postMessage({ release: "nine" }) };
  assert.equal(await askRelease(odd, 2000), null);
  const broken = { postMessage: () => {
    throw new Error("gone");
  } };
  assert.equal(await askRelease(broken, 2000), null);
});

test("F1 updates (Phase 2f fresh review follow-up): after a start switch, the page still registers and keeps watching, so a switch Chrome holds back is not the end", async () => {
  const b = browser({ waiting: worker() });
  watchForUpdates({ nav: b.nav, doc: b.doc, win: b.win, session: b.session, canSwitchAtStart: () => true, canReload: () => false });
  await settle();
  await settle();
  assert.deepEqual(b.registration.waiting.messages, ["use-now"]);
  assert.equal(b.sw.registered.length, 1, "registered as after any start");
  assert.ok((b.registration.listeners.updatefound ?? []).length === 1, "watches for the next version");
});

test("F7 worker (after the Phase 2g fresh review): asked for its number before its cache exists, it says it does not know and makes no empty cache", async () => {
  const w = loadWorker({ files: [["js/version.js", "export const RELEASE = { number: 9, date: \"2027-01-03\" };\n"]] });
  const got = [];
  await w.run("message", { data: { type: "release" }, ports: [{ postMessage: (m) => got.push(m) }] });
  assert.deepEqual(JSON.parse(JSON.stringify(got)), [{ release: null }]);
  assert.equal(w.stores.size, 0, "no cache was made");
});
