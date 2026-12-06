// The history of finished games (Phase 2c), for the progress view and the move up or down
// suggestion. No engine and no drawing here. Rules agreed at the Phase 2c clarify gate.
import { LEVELS, LEVEL_IDS } from "./levels.js";
import { validDate } from "./practice.js";

export const HISTORY_KEY = "family-chess:history";
// The game the history last recorded: { version, game, id }. game: the finished game's fixed id
// (start position and moves); id: its history entry. Removed when a new game starts, so the same
// moves played again are a new entry, while a reload of a finished game adds nothing (after the
// Phase 2c fresh review).
export const LAST_KEY = "family-chess:history-last";
export const HISTORY_VERSION = 1;
export const HISTORY_SETTINGS = {
  keep: 60, // finished games kept
  window: 10, // the progress view compares the last 10 games with the 10 before
  minLessons: 5, // a lesson row shows only when at least this many games in a group have a lesson
  suggestGames: 10, // the suggestion looks at the last 10 games at a level played on your own
  upAt: 0.7, // this score or more: suggest the next level up
  downBelow: 0.3, // below this score: suggest the next level down
};
export const RESULTS = ["win", "draw", "loss"];

const ID = /^[0-9a-f]{1,16}$/;
const exactKeys = (o, keys) => o && typeof o === "object" && !Array.isArray(o)
  && Object.keys(o).length === keys.length && keys.every((k) => Object.hasOwn(o, k));
const count = (x, max = 10000) => Number.isInteger(x) && x >= 0 && x <= max;

const ENTRY_KEYS = ["id", "date", "level", "result", "onYourOwn", "coach", "playerMoves", "counts"];
const COUNT_KEYS = ["unprotected", "capture", "mate"];

function validEntry(g) {
  if (!exactKeys(g, ENTRY_KEYS) || typeof g.id !== "string" || !ID.test(g.id)) return false;
  if (!validDate(g.date) || typeof g.level !== "string" || !Object.hasOwn(LEVELS, g.level)) return false;
  if (!RESULTS.includes(g.result) || typeof g.onYourOwn !== "boolean" || typeof g.coach !== "boolean" || !count(g.playerMoves) || g.playerMoves < 1) return false;
  return g.counts === null || (exactKeys(g.counts, COUNT_KEYS) && COUNT_KEYS.every((k) => count(g.counts[k], 1000)));
}

export const emptyHistory = () => ({ version: HISTORY_VERSION, games: [] });

export function validHistory(data) {
  if (!exactKeys(data, ["version", "games"]) || data.version !== HISTORY_VERSION) return null;
  if (!Array.isArray(data.games) || data.games.length > HISTORY_SETTINGS.keep || !data.games.every(validEntry)) return null;
  if (new Set(data.games.map((g) => g.id)).size !== data.games.length) return null;
  return data;
}

export function validLast(data) {
  if (!exactKeys(data, ["version", "game", "id"]) || data.version !== HISTORY_VERSION) return null;
  return typeof data.game === "string" && ID.test(data.game) && typeof data.id === "string" && ID.test(data.id) ? data : null;
}

// Adds a finished game (once; the newest games are kept).
export function addHistoryGame(history, entry) {
  if (history.games.some((g) => g.id === entry.id)) return history;
  return { ...history, games: [...history.games, entry].slice(-HISTORY_SETTINGS.keep) };
}

// Notes what the game's lesson found: its counts of (a), (b) and (c).
export function addLessonCounts(history, id, counts) {
  const c = { unprotected: counts.unprotected, capture: counts.capture, mate: counts.mate };
  return { ...history, games: history.games.map((g) => (g.id === id && g.counts === null ? { ...g, counts: c } : g)) };
}

// The player's result in a finished game: "win", "draw" or "loss".
export function resultFor(result, colour) {
  if (!result?.winner) return "draw";
  return result.winner === colour ? "win" : "loss";
}

// ---- The progress view ----

function summary(games) {
  const lessons = games.filter((g) => g.counts !== null);
  const sum = (k) => lessons.reduce((t, g) => t + g.counts[k], 0);
  const byLevel = {};
  for (const g of games) {
    byLevel[g.level] ??= { win: 0, draw: 0, loss: 0 };
    byLevel[g.level][g.result] += 1;
  }
  return {
    games: games.length,
    lessonGames: lessons.length,
    lessons: lessons.length >= HISTORY_SETTINGS.minLessons ? { unprotected: sum("unprotected"), capture: sum("capture"), mate: sum("mate") } : null,
    onYourOwn: games.filter((g) => g.onYourOwn).length,
    byLevel,
  };
}

// { enough: false, need } with fewer than 10 games; otherwise { enough: true, last, before }
// (before is null with fewer than 20 games).
export function progress(history) {
  const games = history.games;
  const w = HISTORY_SETTINGS.window;
  if (games.length < w) return { enough: false, need: w - games.length };
  const last = summary(games.slice(-w));
  const before = games.length >= 2 * w ? summary(games.slice(-2 * w, -w)) : null;
  return { enough: true, last, before };
}

// ---- Moving up or down a level ----

// For the level: { direction: "up" | "down", to, wins, draws, losses } or null. The score counts a
// draw as half, over the last 10 games at that level played on your own. Never changes anything.
export function suggestion(history, level) {
  const n = HISTORY_SETTINGS.suggestGames;
  const games = history.games.filter((g) => g.level === level && g.onYourOwn).slice(-n);
  if (games.length < n) return null;
  const wins = games.filter((g) => g.result === "win").length;
  const draws = games.filter((g) => g.result === "draw").length;
  const losses = n - wins - draws;
  const score = (wins + draws / 2) / n;
  const at = LEVEL_IDS.indexOf(level);
  if (score >= HISTORY_SETTINGS.upAt && at < LEVEL_IDS.length - 1) return { direction: "up", to: LEVEL_IDS[at + 1], wins, draws, losses };
  if (score < HISTORY_SETTINGS.downBelow && at > 0) return { direction: "down", to: LEVEL_IDS[at - 1], wins, draws, losses };
  return null;
}
