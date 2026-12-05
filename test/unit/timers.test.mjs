import { test } from "node:test";
import assert from "node:assert/strict";
import { visibleTimer, withVisibleTimeout } from "../../public/js/timers.js";

// A pretend page and clock: time moves only when the test says so.
function fakeEnv(visibility = "visible") {
  const doc = new EventTarget();
  doc.visibilityState = visibility;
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

test("C14 timers: a visible-time timer fires after its time while the page stays visible", () => {
  const { env, advance } = fakeEnv();
  let fired = 0;
  visibleTimer(1000, () => fired++, env);
  advance(999);
  assert.equal(fired, 0);
  advance(1);
  assert.equal(fired, 1);
  advance(5000);
  assert.equal(fired, 1);
});

test("C14 timers: time while the page is hidden does not count", () => {
  const { env, advance, setVisibility } = fakeEnv();
  let fired = 0;
  visibleTimer(1000, () => fired++, env);
  advance(600);
  setVisibility("hidden");
  advance(60_000);
  assert.equal(fired, 0, "fired while hidden");
  setVisibility("visible");
  advance(399);
  assert.equal(fired, 0);
  advance(1);
  assert.equal(fired, 1);
});

test("C14 timers: a timer started while hidden waits for the page to be shown", () => {
  const { env, advance, setVisibility } = fakeEnv("hidden");
  let fired = 0;
  visibleTimer(500, () => fired++, env);
  advance(10_000);
  assert.equal(fired, 0);
  setVisibility("visible");
  advance(500);
  assert.equal(fired, 1);
});

test("C14 timers: a cancelled timer never fires, and withVisibleTimeout passes results through or times out", async () => {
  const { env, advance } = fakeEnv();
  let fired = 0;
  const t = visibleTimer(100, () => fired++, env);
  t.cancel();
  advance(1000);
  assert.equal(fired, 0);
  assert.equal(await withVisibleTimeout(Promise.resolve(7), 100, env), 7);
  const slow = withVisibleTimeout(new Promise(() => {}), 100, env);
  advance(100);
  await assert.rejects(slow, /timed out/);
});
