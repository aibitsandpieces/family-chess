// Phase 2g: the moves of the last finished games, kept so the player can copy them as plain text
// (standard PGN) and paste them into a chat. Nothing leaves the device unless they paste it.
// `family-chess:games` (version 1): the last 20 finished games with at least one player move, oldest
// first, checked field by field (every move is replayed). A game is added once, at the same moment and
// with the same id as its history entry. Plain code, no words of its own.
import { Chess, validateFen } from "../vendor/chess.js@1.4.0/dist/esm/chess.js";
import { LEVELS } from "./levels.js";
import { RESULTS } from "./history.js";
import { validDate } from "./practice.js";
import { BOARD_BARS, COPY_GAMES } from "./review-text.js";

export const GAMES_KEY = "family-chess:games";
export const GAMES_VERSION = 1;
export const GAMES_SETTINGS = {
  keep: 20, // finished games kept
  copy: 5, // the newest games copied
};

const ID = /^[0-9a-f]{1,16}$/;
const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const ENTRY_KEYS = ["id", "date", "level", "colour", "result", "resigned", "startFen", "moves"];
const exactKeys = (o, keys) => o && typeof o === "object" && !Array.isArray(o)
  && Object.keys(o).length === keys.length && keys.every((k) => Object.hasOwn(o, k));

export const emptyGames = () => ({ version: GAMES_VERSION, games: [] });

// The chess.js game after the entry's moves, or null if a move is not legal.
function replay(entry) {
  const chess = new Chess(entry.startFen);
  for (const uci of entry.moves) {
    try {
      chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    } catch {
      return null;
    }
  }
  return chess;
}

// The result the final position says, where it can be decided: checkmate (the side that moved last
// won), or a draw by stalemate, too little material, threefold repetition or the fifty-move rule.
// null when the game is not over on the board (only a resignation ends it then).
function resultOnBoard(chess, colour) {
  if (chess.isCheckmate()) return chess.turn() === colour[0] ? "loss" : "win";
  if (chess.isDraw()) return "draw";
  return null;
}

export function validEntry(g) {
  if (!exactKeys(g, ENTRY_KEYS) || typeof g.id !== "string" || !ID.test(g.id)) return false;
  if (!validDate(g.date) || typeof g.level !== "string" || !Object.hasOwn(LEVELS, g.level)) return false;
  if (!["white", "black"].includes(g.colour) || !RESULTS.includes(g.result) || typeof g.resigned !== "boolean") return false;
  if (typeof g.startFen !== "string" || !validateFen(g.startFen).ok) return false;
  if (!Array.isArray(g.moves) || g.moves.length === 0 || g.moves.length > 2000 || !g.moves.every((m) => typeof m === "string" && UCI.test(m))) return false;
  if (g.resigned && g.result !== "loss") return false;
  const chess = replay(g);
  if (chess === null) return false;
  // after the Phase 2g fresh review: the saved result must fit the final position; a resignation is
  // accepted as saved
  return g.resigned || resultOnBoard(chess, g.colour) === g.result;
}

// After the Phase 2g fresh review: a bad entry (an unknown level, a move that is not legal, a result
// that does not fit) is dropped on its own and the rest kept, as practice cards are; a store of the
// wrong shape is thrown away. Returns { store, dropped } or null.
export function checkGames(data) {
  if (!exactKeys(data, ["version", "games"]) || data.version !== GAMES_VERSION || !Array.isArray(data.games)) return null;
  const seen = new Set();
  const games = [];
  for (const g of data.games) {
    if (!validEntry(g) || seen.has(g.id)) continue;
    seen.add(g.id);
    games.push(g);
  }
  const kept = games.slice(-GAMES_SETTINGS.keep);
  return { store: { version: GAMES_VERSION, games: kept }, dropped: data.games.length - kept.length };
}

export function validGames(data) {
  const checked = checkGames(data);
  return checked && checked.dropped === 0 ? data : null;
}

// Adds a finished game once (the newest 20 are kept).
export function addFinishedGame(store, entry) {
  if (store.games.some((g) => g.id === entry.id)) return store;
  return { ...store, games: [...store.games, entry].slice(-GAMES_SETTINGS.keep) };
}

// The entry for a finished game (a Game from game.js), with its history entry's id and date.
export function entryFor(game, id, date, result) {
  return { id, date, level: game.level, colour: game.colour, result, resigned: game.resigned, startFen: game.startFen, moves: [...game.moves] };
}

const RESULT_TAG = (entry) => {
  if (entry.result === "draw") return "1/2-1/2";
  const whiteWon = (entry.result === "win") === (entry.colour === "white");
  return whiteWon ? "1-0" : "0-1";
};

// One game as standard PGN: the seven required tags, the level, the start position when it is not
// the usual one, the moves, a comment for a resignation, and the result.
export function gamePgn(entry) {
  const chess = replay(entry);
  const result = RESULT_TAG(entry);
  const you = BOARD_BARS.you;
  const computer = BOARD_BARS.computer;
  const tags = [
    ["Event", COPY_GAMES.event],
    ["Site", "?"],
    ["Date", entry.date.replaceAll("-", ".")],
    ["Round", "-"],
    ["White", entry.colour === "white" ? you : computer],
    ["Black", entry.colour === "white" ? computer : you],
    ["Result", result],
    ["Level", LEVELS[entry.level].label],
  ];
  const standard = new Chess().fen();
  if (entry.startFen !== standard) tags.push(["SetUp", "1"], ["FEN", entry.startFen]);
  const tokens = [];
  const fields = entry.startFen.split(" ");
  let number = Number(fields[5]);
  let white = fields[1] === "w";
  chess.history().forEach((san, i) => {
    if (white) tokens.push(`${number}.`);
    else if (i === 0) tokens.push(`${number}...`);
    tokens.push(san);
    if (!white) number++;
    white = !white;
  });
  if (entry.resigned) tokens.push(`{${COPY_GAMES.resigned}}`);
  tokens.push(result);
  // the moves on lines of at most 80 characters
  const lines = [];
  let line = "";
  for (const t of tokens) {
    if (line && line.length + 1 + t.length > 80) {
      lines.push(line);
      line = t;
    } else line = line ? `${line} ${t}` : t;
  }
  if (line) lines.push(line);
  return `${tags.map(([k, v]) => `[${k} "${v}"]`).join("\n")}\n\n${lines.join("\n")}\n`;
}

// The newest games (5 by default), newest first, one blank line between them.
export function copyText(store, n = GAMES_SETTINGS.copy) {
  return store.games.slice(-n).reverse().map(gamePgn).join("\n");
}
