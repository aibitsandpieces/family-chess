// Phase 2j (Version 11): while a game in progress is kept on the start screen, the player's move time
// (the reminder and the fast-move note use it) and the hint's 3-second pause stop counting, and they go
// on from where they were when the game is continued (agreed at the clarify gate, Q11).
import { test } from "node:test";
import assert from "node:assert/strict";
import { visibleStopwatch, visibleTimer } from "../../public/js/timers.js";

// A pretend page and clock: time moves only when the test says so (as in timers.test.mjs).
function fakeEnv() {
  const doc = new EventTarget();
  doc.visibilityState = "visible";
  let clock = 0;
  let timers = [];
  let nextId = 1;
  const env = {
    doc,
    now: () => clock,
    setTimer: (f, ms) => {
      const id = nextId++;
      timers.push({ id, at: clock + ms, f });
      return id;
    },
    clearTimer: (id) => {
      timers = timers.filter((t) => t.id !== id);
    },
  };
  const advance = (ms) => {
    const end = clock + ms;
    for (;;) {
      const due = timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      clock = due.at;
      timers = timers.filter((t) => t !== due);
      due.f();
    }
    clock = end;
  };
  const setVisibility = (v) => {
    doc.visibilityState = v;
    doc.dispatchEvent(new Event("visibilitychange"));
  };
  return { env, advance, setVisibility };
}

test("2j C3 timers: the move time stops counting while held and goes on after release, also across the page being hidden", () => {
  const { env, advance, setVisibility } = fakeEnv();
  const watch = visibleStopwatch(env);
  advance(1000);
  watch.hold();
  advance(60_000);
  assert.equal(watch.elapsed(), 1000);
  // the page hidden and shown again while held: still not counting
  setVisibility("hidden");
  advance(5000);
  setVisibility("visible");
  advance(5000);
  assert.equal(watch.elapsed(), 1000);
  watch.release();
  advance(500);
  assert.equal(watch.elapsed(), 1500);
  // released while hidden: counts only once visible
  watch.hold();
  setVisibility("hidden");
  watch.release();
  advance(4000);
  assert.equal(watch.elapsed(), 1500);
  setVisibility("visible");
  advance(250);
  assert.equal(watch.elapsed(), 1750);
  assert.equal(watch.stop(), 1750);
  watch.release(); // after stop, nothing counts again
  advance(1000);
  assert.equal(watch.elapsed(), 1750);
});

test("2j C3 timers: the hint's pause does not run out while held, and runs out after the time left once released", () => {
  const { env, advance } = fakeEnv();
  let fired = 0;
  const t = visibleTimer(3000, () => fired++, env);
  advance(1000);
  t.hold();
  advance(60_000);
  assert.equal(fired, 0);
  t.release();
  advance(1999);
  assert.equal(fired, 0);
  advance(1);
  assert.equal(fired, 1);
});
