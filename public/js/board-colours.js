// Phase 2g: the board's colours. Only the squares change; the rest of the game keeps its look.
// The choice is kept on the device in `family-chess:board` (version 1), checked field by field;
// anything missing, corrupt or unknown means Warm. No words here (they are in review-text.js).

export const BOARD_KEY = "family-chess:board";
export const BOARD_VERSION = 1;
// light and dark squares (the stylesheet uses the same values; a unit test checks they match)
export const BOARD_COLOURS = {
  warm: { light: "#efe5cf", dark: "#b08a62" },
  blue: { light: "#f3f7ff", dark: "#8fb3e8" },
  green: { light: "#d9e4dd", dark: "#5f8f86" },
};
export const COLOUR_IDS = Object.keys(BOARD_COLOURS);
export const DEFAULT_COLOUR = "warm";

export function validBoardChoice(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const keys = Object.keys(data);
  if (keys.length !== 2 || !keys.includes("version") || !keys.includes("colour")) return null;
  if (data.version !== BOARD_VERSION || typeof data.colour !== "string" || !Object.hasOwn(BOARD_COLOURS, data.colour)) return null;
  return data;
}

// The saved colour, or Warm. A corrupt or unknown value is removed (and so means Warm from then on).
export function loadBoardColour(storage) {
  const text = storage.getItem(BOARD_KEY);
  if (text === null) return DEFAULT_COLOUR;
  let data = null;
  try {
    data = validBoardChoice(JSON.parse(text));
  } catch {
    data = null;
  }
  if (!data) {
    storage.removeItem(BOARD_KEY);
    return DEFAULT_COLOUR;
  }
  return data.colour;
}

export function saveBoardColour(storage, colour) {
  if (!Object.hasOwn(BOARD_COLOURS, colour)) return;
  storage.setItem(BOARD_KEY, JSON.stringify({ version: BOARD_VERSION, colour }));
}
