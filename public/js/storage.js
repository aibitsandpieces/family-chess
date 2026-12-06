// Saves the game on the device (localStorage). Only one game is kept.
import { Game } from "./game.js";
import { LEVELS } from "./levels.js";
import { fingerprint, validReview } from "./review.js";
import {
  COACH_DATA_VERSION, COACH_KEY, MISTAKES_KEY, RECORD_KEY, emptyMistakes, emptyRecord, validCoachSettings, validMistakes, validRecord,
} from "./coach.js";

export const GAME_KEY = "family-chess:game";
export const PREFS_KEY = "family-chess:prefs";
export const REVIEW_KEY = "family-chess:review";

// Wraps the device storage so a full or blocked storage never stops the game.
// getStorage is a function because even reading window.localStorage can throw.
// onFail is called once, the first time storage cannot be used.
export function safeStorage(getStorage, onFail = () => {}) {
  let failed = false;
  const fail = () => {
    if (!failed) {
      failed = true;
      onFail();
    }
  };
  const attempt = (action, fallback) => {
    try {
      return action(getStorage());
    } catch {
      fail();
      return fallback;
    }
  };
  return {
    getItem: (key) => attempt((s) => s.getItem(key), null),
    setItem: (key, value) => attempt((s) => s.setItem(key, value), undefined),
    removeItem: (key) => attempt((s) => s.removeItem(key), undefined),
    get failed() {
      return failed;
    },
  };
}

export function saveGame(storage, game) {
  storage.setItem(GAME_KEY, JSON.stringify(game.toJSON()));
}

// Returns the saved Game, or null. Corrupt or unknown data is thrown away.
export function loadGame(storage) {
  const text = storage.getItem(GAME_KEY);
  if (text === null) return null;
  try {
    return Game.fromJSON(JSON.parse(text));
  } catch {
    storage.removeItem(GAME_KEY);
    return null;
  }
}

export function clearGame(storage) {
  storage.removeItem(GAME_KEY);
}

const DEFAULT_PREFS = { colour: "white", level: "beginner" };

export function loadPrefs(storage) {
  try {
    const p = JSON.parse(storage.getItem(PREFS_KEY));
    if (["white", "black", "random"].includes(p?.colour) && typeof p?.level === "string" && Object.hasOwn(LEVELS, p.level)) return { colour: p.colour, level: p.level };
  } catch {
    // fall through to the defaults
  }
  return { ...DEFAULT_PREFS };
}

export function savePrefs(storage, prefs) {
  storage.setItem(PREFS_KEY, JSON.stringify({ colour: prefs.colour, level: prefs.level }));
}

// The lesson for the last finished game. It is kept only together with that game.
export function saveReview(storage, review) {
  storage.setItem(REVIEW_KEY, JSON.stringify(review));
}

// Returns the saved lesson for this game, or null. Anything corrupt, unknown, or made for
// another game is thrown away.
export function loadReview(storage, game) {
  const text = storage.getItem(REVIEW_KEY);
  if (text === null) return null;
  let review = null;
  try {
    review = validReview(JSON.parse(text), fingerprint(game.startFen, game.moves));
  } catch {
    review = null;
  }
  if (!review) storage.removeItem(REVIEW_KEY);
  return review;
}

export function clearReview(storage) {
  storage.removeItem(REVIEW_KEY);
}

// ---- The coach (Phase 2b): the Coach switch per level, the record of recent games, and the
// mistakes kept for later practice. Each is versioned JSON, checked field by field; anything
// corrupt or unknown is thrown away.

function loadChecked(storage, key, check, empty) {
  const text = storage.getItem(key);
  if (text === null) return empty();
  let data = null;
  try {
    data = check(JSON.parse(text));
  } catch {
    data = null;
  }
  if (!data) {
    storage.removeItem(key);
    return empty();
  }
  return data;
}

export function loadCoachSettings(storage) {
  return loadChecked(storage, COACH_KEY, validCoachSettings, () => null);
}

export function saveCoachSetting(storage, level, on) {
  const current = loadCoachSettings(storage) ?? { version: COACH_DATA_VERSION, on: {} };
  storage.setItem(COACH_KEY, JSON.stringify({ version: COACH_DATA_VERSION, on: { ...current.on, [level]: Boolean(on) } }));
}

export function loadRecord(storage) {
  return loadChecked(storage, RECORD_KEY, validRecord, emptyRecord);
}

export function saveRecord(storage, record) {
  storage.setItem(RECORD_KEY, JSON.stringify(record));
}

export function loadMistakes(storage) {
  return loadChecked(storage, MISTAKES_KEY, validMistakes, emptyMistakes);
}

export function saveMistakes(storage, mistakes) {
  storage.setItem(MISTAKES_KEY, JSON.stringify(mistakes));
}
