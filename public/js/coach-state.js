// What the coach keeps with one game (saved inside the game, version 2): the Coach settings the
// game started with, how much help was used, and the time each move took. No engine and no
// drawing here, so game.js can use it without importing the coach itself.
import { COACH_LEVELS, LEVELS } from "./levels.js";

export const FEATURES = ["hints", "warning", "reminder", "nudge"];
export const BUDGET_KEYS = ["hints", "warnings", "nudges"];
// hints: hints that used the budget; nothingFound: hints that found nothing (help, but free).
export const COUNT_KEYS = ["hints", "nothingFound", "warnings", "takeBacks", "nudges", "reminders"];
// Phase 2d: checks is the number of times the checklist's Show me was pressed (help). A game saved
// before Phase 2d has no checks count and still loads (it counts as 0).
export const CHECKS_KEY = "checks";
const KEYS = ["on", "features", "budgets", "counts", "moveTimes", "lastReminder", "remindNext", "hintPly", "nudgedPly"];
const MAX_MS = 24 * 60 * 60 * 1000;

const isInt = (x) => Number.isInteger(x);
const exactKeys = (o, keys) => o && typeof o === "object" && !Array.isArray(o)
  && Object.keys(o).length === keys.length && keys.every((k) => Object.hasOwn(o, k));

// The coach data for a new game. on: the Coach switch; warningBudget: this game's warning budget
// (already shrunk by the player's record, see coach.js).
export function newCoachData(level, on, warningBudget) {
  const defaults = COACH_LEVELS[level];
  const features = Object.fromEntries(FEATURES.map((f) => [f, Boolean(on) && defaults.features.includes(f)]));
  return {
    on: Boolean(on),
    features,
    budgets: {
      hints: features.hints ? defaults.hints : 0,
      warnings: features.warning ? warningBudget : 0,
      nudges: features.nudge ? defaults.nudges : 0,
    },
    counts: Object.fromEntries([...COUNT_KEYS, CHECKS_KEY].map((k) => [k, 0])),
    moveTimes: [],
    lastReminder: -1,
    remindNext: false,
    hintPly: -1, // the half-move whose turn already had its hint paid for (-1: none)
    nudgedPly: -1, // the half-move whose turn already had its nudge (-1: none)
  };
}

// True when data is well-formed coach data for a game with `plies` half-moves at `level`.
export function validCoachData(data, plies, level) {
  if (!exactKeys(data, KEYS) || !Object.hasOwn(LEVELS, level)) return false;
  if (typeof data.on !== "boolean" || typeof data.remindNext !== "boolean") return false;
  if (!exactKeys(data.features, FEATURES) || !FEATURES.every((f) => typeof data.features[f] === "boolean")) return false;
  if (!data.on && FEATURES.some((f) => data.features[f])) return false;
  if (FEATURES.some((f) => data.features[f] && !COACH_LEVELS[level].features.includes(f))) return false;
  if (!exactKeys(data.budgets, BUDGET_KEYS) || !BUDGET_KEYS.every((k) => isInt(data.budgets[k]) && data.budgets[k] >= 0 && data.budgets[k] <= 20)) return false;
  const countKeys = data.counts && Object.hasOwn(data.counts, CHECKS_KEY) ? [...COUNT_KEYS, CHECKS_KEY] : COUNT_KEYS;
  if (!exactKeys(data.counts, countKeys) || !countKeys.every((k) => isInt(data.counts[k]) && data.counts[k] >= 0 && data.counts[k] <= 100000)) return false;
  if (!Array.isArray(data.moveTimes) || data.moveTimes.length !== plies) return false;
  if (!data.moveTimes.every((t) => t === null || (isInt(t) && t >= 0 && t <= MAX_MS))) return false;
  if (!isInt(data.lastReminder) || data.lastReminder < -1 || data.lastReminder > 10000) return false;
  if (!isInt(data.hintPly) || data.hintPly < -1 || data.hintPly > plies) return false;
  if (!isInt(data.nudgedPly) || data.nudgedPly < -1 || data.nudgedPly > plies) return false;
  return true;
}

export function cloneCoachData(data) {
  return JSON.parse(JSON.stringify(data));
}

// "On your own": no hints (including ones that found nothing), no warnings, no nudges, no
// take-backs, no checklist Show me (Phase 2d) and no undos. Reminders do not count. A game saved before Phase 2b (no coach data)
// is judged by its undos alone.
export function onYourOwn(game) {
  if (game.undoCount > 0) return false;
  if (!game.coach) return true;
  const c = game.coach.counts;
  return c.hints === 0 && c.nothingFound === 0 && c.warnings === 0 && c.nudges === 0 && c.takeBacks === 0 && (c.checks ?? 0) === 0;
}

// Phase 2d: the checklist's Show me was pressed (help). Only a game with coach data can count it.
export function countCheck(game) {
  if (!game?.coach) return false;
  game.coach.counts.checks = (game.coach.counts.checks ?? 0) + 1;
  return true;
}
