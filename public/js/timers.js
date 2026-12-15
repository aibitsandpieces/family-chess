// Timers that count only while the page is visible. A phone suspends a hidden tab (and its
// engine worker), so time spent hidden must not count towards a "could not start" timeout.
//
// env: { doc, setTimer, clearTimer, now } so tests can drive it; the defaults are the browser's.
function browserEnv() {
  return {
    doc: globalThis.document,
    setTimer: (f, ms) => setTimeout(f, ms),
    clearTimer: (t) => clearTimeout(t),
    now: () => performance.now(),
  };
}

// Calls onTimeout after ms milliseconds of visible time. Returns { cancel, hold, release }: hold()
// stops it counting as if the page were hidden until release() (Version 11: a kept game).
export function visibleTimer(ms, onTimeout, env = browserEnv()) {
  const { doc, setTimer, clearTimer, now } = env;
  let remaining = ms;
  let started = null;
  let timer = null;
  let done = false;
  let held = false;
  const hidden = () => held || doc?.visibilityState === "hidden";
  const run = () => {
    if (done || timer !== null) return;
    started = now();
    timer = setTimer(() => {
      timer = null;
      done = true;
      doc?.removeEventListener("visibilitychange", onChange);
      onTimeout();
    }, Math.max(0, remaining));
  };
  const pause = () => {
    if (timer === null) return;
    clearTimer(timer);
    timer = null;
    remaining -= now() - started;
  };
  function onChange() {
    if (hidden()) pause();
    else run();
  }
  doc?.addEventListener("visibilitychange", onChange);
  if (!hidden()) run();
  return {
    cancel() {
      done = true;
      pause();
      doc?.removeEventListener("visibilitychange", onChange);
    },
    hold() {
      held = true;
      pause();
    },
    release() {
      held = false;
      if (!hidden()) run();
    },
  };
}

// Races a promise against ms milliseconds of visible time; rejects with "timed out".
export function withVisibleTimeout(promise, ms, env) {
  let timer;
  const timeout = new Promise((resolve, reject) => {
    timer = visibleTimer(ms, () => reject(new Error("timed out")), env);
  });
  return Promise.race([promise, timeout]).finally(() => timer.cancel());
}

// Counts visible time from now: elapsed() is the visible milliseconds so far. Used for the time
// each move takes, so a phone put away mid-move does not count as thinking time.
export function visibleStopwatch(env = browserEnv()) {
  const { doc, now } = env;
  let total = 0;
  let held = false; // Version 11: not counting while a kept game waits on the start screen
  let stopped = false;
  const counting = () => !held && !stopped && doc?.visibilityState !== "hidden";
  let since = counting() ? now() : null;
  function update() {
    if (!counting()) {
      if (since !== null) total += now() - since;
      since = null;
    } else if (since === null) since = now();
  }
  doc?.addEventListener("visibilitychange", update);
  return {
    elapsed: () => total + (since === null ? 0 : now() - since),
    stop() {
      doc?.removeEventListener("visibilitychange", update);
      stopped = true;
      update();
      return total;
    },
    hold() {
      held = true;
      update();
    },
    release() {
      held = false;
      update();
    },
  };
}
