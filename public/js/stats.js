// Phase 2g: all-time numbers, never trimmed (the history keeps only the last 60 games).
// `family-chess:stats` (version 1): per level, the games won, drawn and lost (a resignation is a loss)
// and the games played on your own. Played, the totals and the win percentage are worked out from
// them. A finished game with at least one player move is counted once, at the same moment as its
// history entry (the history's last-recorded mark keeps a reload from counting it twice).
// The first time, and whenever the store is missing or corrupt, it is filled from the history, so
// earlier games are not lost; games older than the history's 60 cannot be recovered.
// No time played, no streaks, no days in a row. Plain code, no words.
import { LEVEL_IDS } from "./levels.js";

export const STATS_KEY = "family-chess:stats";
export const STATS_VERSION = 1;
const LEVEL_KEYS = ["won", "drawn", "lost", "own"];
const RESULT_KEY = { win: "won", draw: "drawn", loss: "lost" };
const MAX = 1e7;

const exactKeys = (o, keys) => o && typeof o === "object" && !Array.isArray(o)
  && Object.keys(o).length === keys.length && keys.every((k) => Object.hasOwn(o, k));
const count = (x) => Number.isInteger(x) && x >= 0 && x <= MAX;
const zero = () => ({ won: 0, drawn: 0, lost: 0, own: 0 });

export const emptyStats = () => ({ version: STATS_VERSION, levels: Object.fromEntries(LEVEL_IDS.map((l) => [l, zero()])) });

// After the Phase 2g fresh review: adding a level must never wipe the all-time numbers. A store may
// hold any of the known levels: the ones it lacks start at zero (so a level added later simply
// appears). An entry for a level this version does not know is dropped on its own, the rest kept.
// A known level whose numbers are wrong makes the whole store corrupt (it is rebuilt from the
// history). Returns { stats, changed } or null.
export function checkStats(data) {
  if (!exactKeys(data, ["version", "levels"]) || data.version !== STATS_VERSION) return null;
  const levels = data.levels;
  if (!levels || typeof levels !== "object" || Array.isArray(levels)) return null;
  const out = {};
  let changed = false;
  for (const l of Object.keys(levels)) {
    if (!LEVEL_IDS.includes(l)) {
      changed = true; // a level this version does not know: only that entry goes
      continue;
    }
    const s = levels[l];
    if (!exactKeys(s, LEVEL_KEYS) || !LEVEL_KEYS.every((k) => count(s[k]))) return null;
    if (s.own > s.won + s.drawn + s.lost) return null;
    out[l] = { won: s.won, drawn: s.drawn, lost: s.lost, own: s.own };
  }
  for (const l of LEVEL_IDS) {
    if (!out[l]) {
      out[l] = zero();
      changed = true;
    }
  }
  return { stats: { version: STATS_VERSION, levels: Object.fromEntries(LEVEL_IDS.map((l) => [l, out[l]])) }, changed };
}

export function validStats(data) {
  const checked = checkStats(data);
  return checked && !checked.changed ? data : checked?.stats ?? null;
}

// Counts one finished game (a history entry: level, result, onYourOwn).
export function addStatsGame(stats, { level, result, onYourOwn }) {
  if (!Object.hasOwn(stats.levels, level) || !Object.hasOwn(RESULT_KEY, result)) return stats;
  const s = stats.levels[level];
  const next = { ...s, [RESULT_KEY[result]]: s[RESULT_KEY[result]] + 1, own: s.own + (onYourOwn ? 1 : 0) };
  return { ...stats, levels: { ...stats.levels, [level]: next } };
}

// The numbers the history holds (used the first time, and to rebuild a corrupt store).
export function statsFromHistory(history) {
  return history.games.reduce((stats, g) => addStatsGame(stats, g), emptyStats());
}

// The saved numbers; if there are none or they are corrupt, the history's (saved, when there is
// anything to save).
export function loadStats(storage, history) {
  const text = storage.getItem(STATS_KEY);
  if (text !== null) {
    let checked = null;
    try {
      checked = checkStats(JSON.parse(text));
    } catch {
      checked = null;
    }
    if (checked) {
      if (checked.changed) storage.setItem(STATS_KEY, JSON.stringify(checked.stats));
      return checked.stats;
    }
    storage.removeItem(STATS_KEY);
  }
  const rebuilt = statsFromHistory(history);
  if (history.games.length > 0) storage.setItem(STATS_KEY, JSON.stringify(rebuilt));
  return rebuilt;
}

export function saveStats(storage, stats) {
  storage.setItem(STATS_KEY, JSON.stringify(stats));
}

// For the screen: each level played, then all levels together. pct: the win percentage, rounded.
export function statsRows(stats) {
  const row = (id, s) => {
    const played = s.won + s.drawn + s.lost;
    return { id, played, won: s.won, drawn: s.drawn, lost: s.lost, own: s.own, pct: played > 0 ? Math.round((100 * s.won) / played) : 0 };
  };
  const total = LEVEL_IDS.reduce((t, l) => {
    const s = stats.levels[l];
    return { won: t.won + s.won, drawn: t.drawn + s.drawn, lost: t.lost + s.lost, own: t.own + s.own };
  }, zero());
  const levels = LEVEL_IDS.map((l) => row(l, stats.levels[l])).filter((r) => r.played > 0);
  return { levels, total: row("total", total) };
}
