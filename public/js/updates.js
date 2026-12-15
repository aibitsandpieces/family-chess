// Phase 2f: the page's side of the service worker (public/sw.js), in plain code with no words.
// - Registers the worker, so after one visit the game works with no internet.
// - Notices a new version waiting. The game offers it only on the start screen ("Use it now"), never
//   during a game or a lesson try.
// - At the start of the app, if a new version is already waiting and the game allows it (no game in
//   progress, nothing else open), switches to it at once, as soon as the engine has loaded.
// - Asks the browser to check for a new version when the app comes back into view, at most once an
//   hour (an installed app brought back from the background does not load the page again).
// - In the installed app only, asks once, silently, that the browser keep this game's files and saved
//   data when the phone runs low on space (Chrome decides without asking the player).
// Saved data in localStorage is never read or written here.
// Phase 2g: given this page's release number, asks a waiting version for its own (it reads it from its
// cache) and offers it as "Version {n} is ready." once it answers, or after 2 seconds without its
// number. After a start switch that is held back, the page still registers and keeps watching.

export const AFTER_UPDATE_KEY = "family-chess:after-update"; // sessionStorage, one start only
export const CHECK_EVERY_MS = 60 * 60 * 1000;
export const RELEASE_WAIT_MS = 2000;

// Asks a waiting worker for its release number: the number, or null after ms without a whole number.
export function askRelease(worker, ms = RELEASE_WAIT_MS) {
  return new Promise((resolve) => {
    let channel;
    try {
      channel = new MessageChannel();
    } catch {
      resolve(null);
      return;
    }
    // both ends are closed when done (the far end, once handed over, is not this page's any more)
    const done = (n) => {
      clearTimeout(timer);
      channel.port1.close();
      channel.port2.close();
      resolve(n);
    };
    const timer = setTimeout(() => done(null), ms);
    channel.port1.onmessage = (event) => {
      const n = event.data?.release;
      done(Number.isInteger(n) ? n : null);
    };
    try {
      worker.postMessage({ type: "release" }, [channel.port2]);
    } catch {
      done(null);
    }
  });
}

// True once, on the first start after "Use it now", so the game opens on the start screen.
export function takeAfterUpdate(session = globalThis.sessionStorage) {
  try {
    if (!session) return false;
    const there = session.getItem(AFTER_UPDATE_KEY) !== null;
    session.removeItem(AFTER_UPDATE_KEY);
    return there;
  } catch {
    return false;
  }
}

// onChange() is called whenever ready() may have changed. canSwitchAtStart() says whether the game
// may switch to a waiting version at once (checked only at the start of the app). canReload() says
// whether the game may load again now: it is asked again when the new version has really taken over,
// which Chrome can hold back for a while, so a game started meanwhile is never interrupted.
export function watchForUpdates({
  onChange = () => {},
  canSwitchAtStart = () => false,
  canReload = () => false,
  nav = globalThis.navigator,
  doc = globalThis.document,
  win = globalThis.window,
  session = globalThis.sessionStorage,
  now = () => Date.now(),
  startAfter = Promise.resolve(),
  release = null, // this page's release number (Phase 2g); without it no number is asked for
  ask = askRelease,
} = {}) {
  const sw = nav?.serviceWorker;
  let registration = null;
  let waiting = null;
  let asked = null; // the waiting version this page asked to take over
  let toStart = false;
  let lastCheck = now();

  let told = null; // { worker, number } once the waiting version's number is known (or not given)
  const settled = () => release === null || told?.worker === waiting;
  const ready = () => Boolean(waiting) && !asked && settled();
  const waitingNumber = () => (ready() && told?.worker === waiting ? told.number : null);
  const setWaiting = (worker) => {
    // a new version only counts when an old one is in charge (not on the very first install)
    const next = worker && sw.controller ? worker : null;
    if (next === waiting) return;
    waiting = next;
    told = null;
    if (next && release !== null) {
      ask(next).then((n) => {
        if (waiting !== next) return;
        told = { worker: next, number: Number.isInteger(n) && n > release ? n : null };
        onChange();
      }, () => {
        if (waiting !== next) return;
        told = { worker: next, number: null };
        onChange();
      });
    }
    onChange();
  };
  const follow = (worker) => {
    if (!worker) return;
    const check = () => {
      if (worker.state === "installed") setWaiting(worker);
      else if (worker.state === "redundant") {
        if (asked === worker) asked = null; // replaced by a newer version before it took over
        if (waiting === worker) setWaiting(null);
      }
    };
    worker.addEventListener("statechange", check);
    check();
  };

  // From "Use it now" the game then opens on the start screen; at the start of the app it opens as
  // after any reload.
  function useNow({ start = true } = {}) {
    const worker = registration?.waiting;
    if (!worker || asked) return false;
    asked = worker;
    toStart = start;
    worker.postMessage("use-now");
    onChange();
    return true;
  }

  if (!sw) return { ready, useNow, waitingNumber };

  sw.addEventListener("controllerchange", () => {
    if (asked && canReload()) {
      try {
        // the start-screen mark is set only now that the switch is really happening
        if (toStart) session?.setItem(AFTER_UPDATE_KEY, "1");
      } catch {
        // without sessionStorage the game opens as after any reload
      }
      win?.location.reload();
      return;
    }
    // Another tab switched versions, or the player started something before the new version took
    // over: this page keeps the code it has and is never loaded again under the player.
    asked = null;
    setWaiting(null);
    onChange();
  });

  (async () => {
    try {
      // Only once the game's engine has loaded (or failed): Chrome holds a new version back while
      // the old one is still answering the engine's own file requests, sometimes for good.
      await startAfter;
      // At the start: a version already waiting is used at once if the game allows it.
      const existing = await sw.getRegistration();
      if (existing?.waiting && sw.controller) {
        registration = existing;
        // (Phase 2g, after the Phase 2f fresh review) if Chrome holds the switch back, the page still
        // registers below and keeps watching for versions, as after any start
        if (canSwitchAtStart()) useNow({ start: false });
      }
      registration = await sw.register("sw.js", { updateViaCache: "none" });
      follow(registration.waiting);
      follow(registration.installing);
      registration.addEventListener("updatefound", () => follow(registration.installing));
      if (win?.matchMedia?.("(display-mode: standalone)").matches) await nav.storage?.persist?.();
    } catch {
      // no service worker here (an old browser, a private window, or blocked): the game works as before
    }
  })();

  doc?.addEventListener("visibilitychange", () => {
    if (doc.visibilityState !== "visible" || !registration || now() - lastCheck < CHECK_EVERY_MS) return;
    lastCheck = now();
    registration.update().catch(() => {});
  });

  return { ready, useNow, waitingNumber };
}
