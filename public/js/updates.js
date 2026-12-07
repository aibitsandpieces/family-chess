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

export const AFTER_UPDATE_KEY = "family-chess:after-update"; // sessionStorage, one start only
export const CHECK_EVERY_MS = 60 * 60 * 1000;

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
// may switch to a waiting version at once (checked only at the start of the app).
export function watchForUpdates({
  onChange = () => {},
  canSwitchAtStart = () => false,
  nav = globalThis.navigator,
  doc = globalThis.document,
  win = globalThis.window,
  session = globalThis.sessionStorage,
  now = () => Date.now(),
  startAfter = Promise.resolve(),
} = {}) {
  const sw = nav?.serviceWorker;
  let registration = null;
  let waiting = null;
  let asked = false;
  let lastCheck = now();

  const ready = () => Boolean(waiting) && !asked;
  const setWaiting = (worker) => {
    // a new version only counts when an old one is in charge (not on the very first install)
    const next = worker && sw.controller ? worker : null;
    if (next === waiting) return;
    waiting = next;
    onChange();
  };
  const follow = (worker) => {
    if (!worker) return;
    const check = () => {
      if (worker.state === "installed") setWaiting(worker);
      else if (worker.state === "redundant" && waiting === worker) setWaiting(null);
    };
    worker.addEventListener("statechange", check);
    check();
  };

  // From "Use it now" the game then opens on the start screen; at the start of the app it opens as
  // after any reload.
  function useNow({ toStart = true } = {}) {
    const worker = registration?.waiting;
    if (!worker || asked) return false;
    asked = true;
    try {
      if (toStart) session?.setItem(AFTER_UPDATE_KEY, "1");
    } catch {
      // without sessionStorage the game opens as after any reload
    }
    worker.postMessage("use-now");
    onChange();
    return true;
  }

  if (!sw) return { ready, useNow };

  sw.addEventListener("controllerchange", () => {
    if (asked) win?.location.reload();
    else setWaiting(null); // another tab switched versions; this page keeps the code it has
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
        if (canSwitchAtStart()) {
          useNow({ toStart: false });
          return;
        }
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

  return { ready, useNow };
}
