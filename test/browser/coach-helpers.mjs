// Helpers for the Phase 2b coach tests: saved games with coach data (version 2), written into the
// device storage before loading, as the earlier phases do (no test switches in the game).
import { expect } from "@playwright/test";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { GAME_KEY, START_FEN, openGame } from "./helpers.mjs";

export const FEATURES = {
  beginner: { hints: true, warning: true, reminder: true, nudge: true },
  improver: { hints: true, warning: true, reminder: false, nudge: false },
  off: { hints: false, warning: false, reminder: false, nudge: false },
};

// Coach data for a saved game. over: fields to change (counts, budgets, moveTimes...).
export function coachData(moves, over = {}) {
  const features = over.features ?? FEATURES.beginner;
  const on = Object.values(features).some(Boolean);
  return {
    on,
    features,
    budgets: { hints: features.hints ? 5 : 0, warnings: features.warning ? 3 : 0, nudges: features.nudge ? 2 : 0, ...over.budgets },
    counts: { hints: 0, nothingFound: 0, warnings: 0, takeBacks: 0, nudges: 0, reminders: 0, ...over.counts },
    moveTimes: over.moveTimes ?? moves.map(() => null),
    lastReminder: over.lastReminder ?? -1,
    remindNext: over.remindNext ?? false,
    hintPly: over.hintPly ?? -1,
    nudgedPly: over.nudgedPly ?? -1,
  };
}

export const sideOf = (fen) => (new Chess(fen).turn() === "w" ? "white" : "black");

// Opens the game screen on a saved coached game. game: { startFen, moves, colour, level, ... }.
export async function openCoached(page, { startFen = START_FEN, moves = [], colour, level = "beginner", resigned = false, undoCount = 0, coach = {} } = {}) {
  // Write the saved game from a page of the same site that runs no game, so that nothing (such as
  // a late save from a game page opened before) can write over it before the game opens.
  await page.goto("licences.html");
  const saved = {
    version: 2, startFen, moves, colour: colour ?? sideOf(startFen), level, undoCount, resigned, coach: coachData(moves, coach),
  };
  await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [GAME_KEY, saved]);
  await openGame(page);
}

export const coachBox = (page) => page.locator("#coach");

// Waits until the background turn check has finished (its answer is ready for a hint).
export async function turnCheckDone(page) {
  await expect(coachBox(page)).toHaveAttribute("data-turn-check", "done", { timeout: 20_000 });
}

export async function savedGame(page) {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key)), GAME_KEY);
}

// Makes the engine's node-limited searches (the coach's and the lesson's) take `factor` times as
// long, as on a slower phone, by holding back each answer; a "stop" lets a held answer go at once,
// as a real engine answers a stop at once. The computer's own moves (a time limit) are not
// touched. Nothing is added to the game: the test wraps the browser's Worker.
export function slowEngine(page, factor) {
  return page.addInitScript((f) => {
    const send = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message, ...rest) {
      if (typeof message === "string" && message.startsWith("go ")) {
        this.__nodes = message.startsWith("go nodes");
        this.__goAt = performance.now();
        this.__stopped = false;
      }
      if (message === "stop") {
        this.__stopped = true;
        this.__release?.();
      }
      return send.call(this, message, ...rest);
    };
    const desc = Object.getOwnPropertyDescriptor(Worker.prototype, "onmessage");
    Object.defineProperty(Worker.prototype, "onmessage", {
      set(handler) {
        const worker = this;
        desc.set.call(this, (event) => {
          if (worker.__nodes && !worker.__stopped && typeof event.data === "string" && event.data.startsWith("bestmove")) {
            const took = performance.now() - worker.__goAt;
            const timer = setTimeout(() => worker.__release(), took * (f - 1));
            worker.__release = () => {
              clearTimeout(timer);
              worker.__release = null;
              handler(event);
            };
            return;
          }
          handler(event);
        });
      },
      get() {
        return desc.get.call(this);
      },
    });
  }, factor);
}


// Phase 2d (agreed at the clarify gate): holds back the answer of every node-limited search (the
// coach's and the lesson's) that starts once the test sets window.__holdNodes, until a "stop" lets it
// go at once (as a real engine answers a stop at once). So a check after the move can never finish
// within its budget, on a fast machine as on a slow one. The computer's own moves (a time limit) are
// not touched. Nothing is added to the game: the test wraps the browser's Worker.
export function holdEngineAfterFlag(page) {
  return page.addInitScript(() => {
    const send = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message, ...rest) {
      if (typeof message === "string" && message.startsWith("go ")) {
        this.__held = message.startsWith("go nodes") && window.__holdNodes === true;
        this.__stopped = false;
      }
      if (message === "stop") {
        this.__stopped = true;
        this.__release?.();
      }
      return send.call(this, message, ...rest);
    };
    const desc = Object.getOwnPropertyDescriptor(Worker.prototype, "onmessage");
    Object.defineProperty(Worker.prototype, "onmessage", {
      set(handler) {
        const worker = this;
        desc.set.call(this, (event) => {
          if (worker.__held && !worker.__stopped && typeof event.data === "string" && event.data.startsWith("bestmove")) {
            worker.__release = () => {
              worker.__release = null;
              worker.__held = false;
              handler(event);
            };
            return;
          }
          handler(event);
        });
      },
      get() {
        return desc.get.call(this);
      },
    });
  });
}

// Changed for the Phase 2b Resign test on 2026-12-07 (agreed by the overseer): holds back the answer
// of every node-limited search that starts once the test sets window.__holdNodes, until the test
// calls window.__releaseNodes() (or a "stop" lets that worker's answer go, as a real engine answers a
// stop at once). The test decides exactly when the coach's check can finish, on any machine. The
// computer's own moves (a time limit) are not touched. Nothing is added to the game.
export function holdEngineUntilReleased(page) {
  return page.addInitScript(() => {
    window.__heldAnswers = [];
    window.__releaseNodes = () => {
      window.__holdNodes = false;
      for (const release of window.__heldAnswers.splice(0)) release();
    };
    const send = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message, ...rest) {
      if (typeof message === "string" && message.startsWith("go ")) {
        this.__held = message.startsWith("go nodes") && window.__holdNodes === true;
        this.__stopped = false;
      }
      if (message === "stop") {
        this.__stopped = true;
        this.__release?.();
      }
      return send.call(this, message, ...rest);
    };
    const desc = Object.getOwnPropertyDescriptor(Worker.prototype, "onmessage");
    Object.defineProperty(Worker.prototype, "onmessage", {
      set(handler) {
        const worker = this;
        desc.set.call(this, (event) => {
          if (worker.__held && !worker.__stopped && window.__holdNodes === true && typeof event.data === "string" && event.data.startsWith("bestmove")) {
            const release = () => {
              if (worker.__release !== release) return;
              worker.__release = null;
              worker.__held = false;
              handler(event);
            };
            worker.__release = release;
            window.__heldAnswers.push(release);
            return;
          }
          handler(event);
        });
      },
      get() {
        return desc.get.call(this);
      },
    });
  });
}
