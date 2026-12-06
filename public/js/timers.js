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

// Calls onTimeout after ms milliseconds of visible time. Returns { cancel }.
export function visibleTimer(ms, onTimeout, env = browserEnv()) {
  const { doc, setTimer, clearTimer, now } = env;
  let remaining = ms;
  let started = null;
  let timer = null;
  let done = false;
  const hidden = () => doc?.visibilityState === "hidden";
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
