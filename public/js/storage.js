// Saves the game on the device (localStorage). Only one game is kept.
import { Game } from "./game.js";
import { LEVELS } from "./levels.js";
import { fingerprint, validReview } from "./review.js";
import {
  COACH_DATA_VERSION, COACH_KEY, MISTAKES_KEY, RECORD_KEY, emptyMistakes, emptyRecord, gameId, validCoachSettings, validMistakes, validRecord,
} from "./coach.js";
import { CARDS_KEY, IMPORT_KEY, checkCards, emptyCards } from "./practice.js";
import { HISTORY_KEY, LAST_KEY, emptyHistory, validHistory, validLast } from "./history.js";
import { PUZZLES_KEY, emptyPuzzleRecord, validPuzzleRecord } from "./puzzles.js";
import { DRILLS_KEY, emptyDrillRecord, validDrillRecord } from "./mates.js";
import { GAMES_KEY, checkGames, emptyGames } from "./games.js";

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

// ---- Practice spread over days (Phase 2c): practice cards, puzzle results, checkmate practice
// and the history of finished games. Each is versioned JSON, checked field by field; anything
// corrupt or unknown is thrown away.

// True once the first-run import has been done: its own key, or a card store saved before that key
// existed. A card store thrown away later does not make the import run again.
export function importDone(storage) {
  return storage.getItem(IMPORT_KEY) !== null || storage.getItem(CARDS_KEY) !== null;
}

// The saved cards, checked card by card: a bad card is dropped and the rest kept (the store is
// saved again without it); a store that is not right as a whole is thrown away.
export function loadCards(storage) {
  const text = storage.getItem(CARDS_KEY);
  if (text === null) return emptyCards();
  let checked = null;
  try {
    checked = checkCards(JSON.parse(text));
  } catch {
    checked = null;
  }
  if (!checked) {
    storage.removeItem(CARDS_KEY);
    return emptyCards();
  }
  if (checked.dropped > 0) storage.setItem(CARDS_KEY, JSON.stringify(checked.store));
  return checked.store;
}

export function saveCards(storage, cards) {
  storage.setItem(CARDS_KEY, JSON.stringify(cards));
  if (storage.getItem(IMPORT_KEY) === null) storage.setItem(IMPORT_KEY, "1");
}

export function loadHistory(storage) {
  return loadChecked(storage, HISTORY_KEY, validHistory, emptyHistory);
}

export function saveHistory(storage, history) {
  storage.setItem(HISTORY_KEY, JSON.stringify(history));
}

export function loadLast(storage) {
  return loadChecked(storage, LAST_KEY, validLast, () => null);
}

export function saveLast(storage, last) {
  storage.setItem(LAST_KEY, JSON.stringify(last));
}

export function clearLast(storage) {
  storage.removeItem(LAST_KEY);
}

export function loadPuzzleRecord(storage) {
  return loadChecked(storage, PUZZLES_KEY, validPuzzleRecord, emptyPuzzleRecord);
}

export function savePuzzleRecord(storage, record) {
  storage.setItem(PUZZLES_KEY, JSON.stringify(record));
}

export function loadDrillRecord(storage) {
  return loadChecked(storage, DRILLS_KEY, validDrillRecord, emptyDrillRecord);
}

export function saveDrillRecord(storage, record) {
  storage.setItem(DRILLS_KEY, JSON.stringify(record));
}

// The saved lesson's moments without knowing its game (for the first import of practice cards):
// { id, moments } or null.
export function savedLessonMoments(storage) {
  try {
    const data = JSON.parse(storage.getItem(REVIEW_KEY));
    const review = data && typeof data.game === "string" ? validReview(data, data.game) : null;
    if (!review) return null;
    const cut = review.game.indexOf("|");
    const id = gameId(review.game.slice(0, cut), review.game.slice(cut + 1).split(" ").filter(Boolean));
    return { id, moments: review.moments };
  } catch {
    return null;
  }
}

// ---- Phase 2g: the last finished games' moves (for copying them as text) ----

export function loadGames(storage) {
  const text = storage.getItem(GAMES_KEY);
  if (text === null) return emptyGames();
  let checked = null;
  try {
    checked = checkGames(JSON.parse(text));
  } catch {
    checked = null;
  }
  if (!checked) {
    storage.removeItem(GAMES_KEY);
    return emptyGames();
  }
  // a bad game is dropped on its own; the rest are kept (after the Phase 2g fresh review)
  if (checked.dropped > 0) storage.setItem(GAMES_KEY, JSON.stringify(checked.store));
  return checked.store;
}

export function saveGames(storage, games) {
  storage.setItem(GAMES_KEY, JSON.stringify(games));
}

export const gamesKept = (storage) => storage.getItem(GAMES_KEY) !== null;
