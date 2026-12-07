// Phase 2f criteria 4 and 6: the page's side of the service worker (public/js/updates.js), with
// stand-ins for the browser: a new version is reported only when an old one is in charge, it is used
// only on the game's word, the page reloads only when it asked, the start of the app switches only
// when allowed, checks come back at most once an hour, and saved data is never touched. Also: the new
// code holds no words of its own.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AFTER_UPDATE_KEY, CHECK_EVERY_MS, takeAfterUpdate, watchForUpdates } from "../../public/js/updates.js";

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

function worker(state = "installing") {
  const w = new Target();
  w.state = state;
  w.messages = [];
  w.postMessage = (m) => w.messages.push(m);
  w.become = (s) => {
    w.state = s;
    w.fire("statechange");
  };
  return w;
}

function browser({ controller = true, waiting = null, installing = null, existing = undefined, standalone = false, failRegister = false } = {}) {
  const registration = new Target();
  registration.waiting = waiting;
  registration.installing = installing;
  registration.updates = 0;
  registration.update = async () => void registration.updates++;
  const sw = new Target();
  sw.controller = controller ? {} : null;
  sw.registered = [];
  sw.getRegistration = async () => (existing === undefined ? registration : existing);
  sw.register = async (url, options) => {
    if (failRegister) throw new Error("blocked");
    sw.registered.push([url, options]);
    return registration;
  };
  const doc = new Target();
  doc.visibilityState = "visible";
  const reloads = [];
  const win = { location: { reload: () => reloads.push(1) }, matchMedia: () => ({ matches: standalone }) };
  const persisted = [];
  const nav = { serviceWorker: sw, storage: { persist: async () => void persisted.push(1) } };
  const store = new Map();
  const session = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  return { registration, sw, doc, win, nav, session, store, reloads, persisted };
}

const settle = () => new Promise((r) => setTimeout(r, 0));
const watch = (b, more = {}) => {
  let changes = 0;
  const u = watchForUpdates({ nav: b.nav, doc: b.doc, win: b.win, session: b.session, onChange: () => changes++, ...more });
  return { u, changes: () => changes };
};

test("C4 updates: registers the worker at the root with the HTTP cache bypassed; a refused registration is silent", async () => {
  const b = browser();
  watch(b);
  await settle();
  assert.deepEqual(b.sw.registered, [["sw.js", { updateViaCache: "none" }]]);
  const blocked = browser({ failRegister: true });
  const { u } = watch(blocked);
  await settle();
  assert.equal(u.ready(), false);
  // and with no service worker at all, nothing happens
  const none = watchForUpdates({ nav: {}, doc: new Target(), win: {}, session: null });
  assert.equal(none.ready(), false);
  assert.equal(none.useNow(), false);
});

test("C4 updates: a new version is reported once it has installed, only when an old one is in charge (not on the first install)", async () => {
  const first = browser({ controller: false });
  const a = watch(first);
  await settle();
  const w1 = worker();
  first.registration.installing = w1;
  first.registration.fire("updatefound");
  w1.become("installed");
  assert.equal(a.u.ready(), false, "the very first install is not a new version");

  const b = browser();
  const { u, changes } = watch(b);
  await settle();
  const w = worker();
  b.registration.installing = w;
  b.registration.fire("updatefound");
  assert.equal(u.ready(), false, "still installing");
  b.registration.waiting = w;
  w.become("installed");
  assert.equal(u.ready(), true);
  assert.ok(changes() >= 1);
  assert.deepEqual(w.messages, [], "nothing is used without the game's word");
  w.become("redundant");
  assert.equal(u.ready(), false, "a version that failed is forgotten");
});

test("C4 updates: \"Use it now\" tells the waiting version to take over, marks the next start for the start screen, and reloads only when the new version is in charge", async () => {
  const w = worker("installed");
  const b = browser({ waiting: w });
  const { u } = watch(b, { canReload: () => true });
  await settle();
  assert.equal(u.ready(), true);
  assert.equal(b.reloads.length, 0);
  assert.equal(u.useNow(), true);
  assert.deepEqual(w.messages, ["use-now"]);
  // (after the Phase 2f fresh review) the mark is set only once the switch is really happening
  assert.equal(b.session.getItem(AFTER_UPDATE_KEY), null);
  assert.equal(u.ready(), false);
  assert.equal(u.useNow(), false, "asked once only");
  assert.equal(b.reloads.length, 0);
  b.sw.fire("controllerchange");
  assert.equal(b.reloads.length, 1);
  assert.equal(b.session.getItem(AFTER_UPDATE_KEY), "1");
});

test("C4 updates (fresh review 1, 7): when the new version takes over late, after the player started a game or opened something, the page is not loaded again and no mark is left", async () => {
  const w = worker("installed");
  const b = browser({ waiting: w });
  let quiet = true;
  const { u } = watch(b, { canReload: () => quiet });
  await settle();
  assert.equal(u.useNow(), true);
  quiet = false; // the player pressed Start before Chrome let the new version in
  b.sw.fire("controllerchange");
  assert.equal(b.reloads.length, 0);
  assert.equal(b.session.getItem(AFTER_UPDATE_KEY), null);
  assert.equal(u.ready(), false);
  // the ask is forgotten: a later change of version never reloads either, even once quiet again
  quiet = true;
  b.sw.fire("controllerchange");
  assert.equal(b.reloads.length, 0);
});

test("C4 updates (fresh review 9): a version asked to take over but replaced by a newer one before it did is forgotten, and the newer one is offered", async () => {
  const w = worker("installed");
  const b = browser({ waiting: w });
  const { u } = watch(b, { canReload: () => true });
  await settle();
  u.useNow();
  assert.equal(u.ready(), false);
  const newer = worker();
  b.registration.installing = newer;
  b.registration.fire("updatefound");
  b.registration.waiting = newer;
  w.become("redundant");
  newer.become("installed");
  assert.equal(u.ready(), true);
  assert.equal(u.useNow(), true);
  assert.deepEqual(newer.messages, ["use-now"]);
});

test("C4 updates: a change of version this page did not ask for (another tab) never reloads it", async () => {
  const w = worker("installed");
  const b = browser({ waiting: w });
  const { u } = watch(b);
  await settle();
  b.sw.fire("controllerchange");
  assert.equal(b.reloads.length, 0);
  assert.equal(u.ready(), false);
});

test("C4 updates: at the start of the app a waiting version is used at once only if the game allows it (and then the game opens as after any reload)", async () => {
  const allowed = browser({ waiting: worker("installed") });
  watch(allowed, { canSwitchAtStart: () => true, canReload: () => true });
  await settle();
  assert.deepEqual(allowed.registration.waiting.messages, ["use-now"]);
  assert.equal(allowed.session.getItem(AFTER_UPDATE_KEY), null);
  allowed.sw.fire("controllerchange");
  assert.equal(allowed.reloads.length, 1);

  const inGame = browser({ waiting: worker("installed") });
  const { u } = watch(inGame, { canSwitchAtStart: () => false });
  await settle();
  assert.deepEqual(inGame.registration.waiting.messages, []);
  assert.equal(u.ready(), true, "offered later, on the start screen");
  // with nothing waiting, the start does not ask the game at all
  let asked = 0;
  watch(browser(), { canSwitchAtStart: () => asked++ > -1 });
  await settle();
  assert.equal(asked, 0);
});

test("C4 updates: nothing is registered or switched until the game's engine has loaded (Chrome holds a new version back while the old one still serves the engine's files)", async () => {
  let loaded;
  const engineLoaded = new Promise((r) => (loaded = r));
  const b = browser({ waiting: worker("installed") });
  watch(b, { canSwitchAtStart: () => true, startAfter: engineLoaded });
  await settle();
  assert.deepEqual(b.sw.registered, []);
  assert.deepEqual(b.registration.waiting.messages, []);
  loaded();
  await settle();
  await settle();
  assert.deepEqual(b.registration.waiting.messages, ["use-now"]);
});

test("C4 updates: coming back into view checks for a new version at most once an hour", async () => {
  let clock = 1_000_000;
  const b = browser();
  watch(b, { now: () => clock });
  await settle();
  b.doc.fire("visibilitychange");
  assert.equal(b.registration.updates, 0, "just checked when the app opened");
  clock += CHECK_EVERY_MS + 1;
  b.doc.visibilityState = "hidden";
  b.doc.fire("visibilitychange");
  assert.equal(b.registration.updates, 0, "not while hidden");
  b.doc.visibilityState = "visible";
  b.doc.fire("visibilitychange");
  assert.equal(b.registration.updates, 1);
  b.doc.fire("visibilitychange");
  assert.equal(b.registration.updates, 1);
});

test("C4 updates: the browser is asked to keep the files and saved data only in the installed app", async () => {
  const tab = browser();
  watch(tab);
  await settle();
  assert.equal(tab.persisted.length, 0);
  const app = browser({ standalone: true });
  watch(app);
  await settle();
  assert.equal(app.persisted.length, 1);
});

test("C4 updates: the start-screen mark is read once and removed", () => {
  const b = browser();
  assert.equal(takeAfterUpdate(b.session), false);
  b.session.setItem(AFTER_UPDATE_KEY, "1");
  assert.equal(takeAfterUpdate(b.session), true);
  assert.equal(takeAfterUpdate(b.session), false);
  assert.equal(takeAfterUpdate(null), false);
  assert.equal(takeAfterUpdate({ getItem: () => { throw new Error("no"); } }), false);
});

test("C4 updates: the page side and the worker never touch localStorage", () => {
  for (const file of ["js/updates.js", "sw.js"]) {
    const code = readFileSync(new URL(`../../public/${file}`, import.meta.url), "utf8").replace(/^\s*\/\/.*$/gm, "");
    assert.ok(!/localStorage/.test(code), file);
  }
  assert.match(readFileSync(new URL("../../public/js/updates.js", import.meta.url), "utf8"), /sessionStorage/);
});

test("C6 updates: the new code holds no words of its own; the offer's words come from the templates file and are set with textContent", () => {
  for (const file of ["js/updates.js", "sw.js"]) {
    const code = readFileSync(new URL(`../../public/${file}`, import.meta.url), "utf8").replace(/^\s*(import|\/\/|\*).*$/gm, "").replace(/\/\/.*$/gm, "");
    const literals = code.match(/(["'`])(?:\\.|(?!\1)[^\\\n])*\1/g) ?? [];
    const wordy = literals.filter((l) => /[A-Za-z]{2,}\s+[A-Za-z]{2,}/.test(l));
    assert.deepEqual(wordy, [], file);
  }
  const index = readFileSync(new URL("../../public/index.html", import.meta.url), "utf8");
  assert.match(index, /<div id="update-offer" class="update-offer" data-state="" role="status" hidden><span id="update-offer-text"><\/span> <button type="button" id="update-use"><\/button><\/div>/);
  const app = readFileSync(new URL("../../public/js/app.js", import.meta.url), "utf8");
  assert.match(app, /ui\.updateOfferText\.textContent = UPDATE\.ready;/);
  assert.match(app, /ui\.updateUse\.textContent = UPDATE\.use;/);
});
