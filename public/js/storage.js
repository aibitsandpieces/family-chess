// Saves the game on the device (localStorage). Only one game is kept.
import { Game } from "./game.js";
import { LEVELS } from "./levels.js";

export const GAME_KEY = "family-chess:game";
export const PREFS_KEY = "family-chess:prefs";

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
