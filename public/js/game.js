// The rules side of one game against the computer. No drawing, no engine:
// chess.js checks every move, and this class tracks colour, level, undos and the result.
import { Chess, validateFen } from "../vendor/chess.js@1.4.0/dist/esm/chess.js";
import { LEVELS } from "./levels.js";
import { cloneCoachData, validCoachData } from "./coach-state.js";

export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
export const SAVE_VERSION = 1; // a game without coach data (as saved before Phase 2b)
export const SAVE_VERSION_COACH = 2; // a game with coach data: settings, help used, move times
export const COLOURS = ["white", "black"];
const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

export const REASON_TEXT = {
  checkmate: "checkmate",
  stalemate: "stalemate",
  threefold: "threefold repetition",
  fifty: "the fifty-move rule",
  insufficient: "insufficient material",
  resignation: "resignation",
};

export function toUci(move) {
  return move.from + move.to + (move.promotion ?? "");
}

function sideOf(turn) {
  return turn === "w" ? "white" : "black";
}

export class Game {
  // coach: the coach data (coach-state.js) for a game started with Phase 2b, or none for a game
  // saved before it (then nothing about help or move times is kept).
  constructor({ startFen = START_FEN, moves = [], colour, level, undoCount = 0, resigned = false, coach = null } = {}) {
    if (!COLOURS.includes(colour)) throw new Error(`bad colour: ${colour}`);
    if (typeof level !== "string" || !Object.hasOwn(LEVELS, level)) throw new Error(`bad level: ${level}`);
    if (!validateFen(startFen).ok) throw new Error("bad start position");
    if (!Number.isInteger(undoCount) || undoCount < 0) throw new Error("bad undo count");
    this.startFen = startFen;
    this.colour = colour;
    this.level = level;
    this.undoCount = undoCount;
    this.chess = new Chess(startFen);
    this.moves = [];
    this.fens = []; // FEN after each move, used for the opening name
    this.resigned = false;
    this.coach = null;
    for (const uci of moves) {
      if (typeof uci !== "string" || !UCI.test(uci)) throw new Error(`bad move: ${uci}`);
      this.apply(uci);
    }
    this.resigned = Boolean(resigned);
    if (coach !== null) {
      if (!validCoachData(coach, this.moves.length, level)) throw new Error("bad coach data");
      const copy = cloneCoachData(coach);
      // the computer's moves never have a time
      if (copy.moveTimes.some((t, ply) => t !== null && !this.isPlayerPly(ply))) throw new Error("bad move times");
      this.coach = copy;
    }
  }

  // True when half-move number ply (from 0) was, or will be, the player's.
  isPlayerPly(ply) {
    const first = new Chess(this.startFen).turn() === this.colour[0];
    return (ply % 2 === 0) === first;
  }

  get computerColour() {
    return this.colour === "white" ? "black" : "white";
  }

  fen() {
    return this.chess.fen();
  }

  turn() {
    return sideOf(this.chess.turn());
  }

  isPlayerTurn() {
    return !this.isOver() && this.turn() === this.colour;
  }

  isComputerTurn() {
    return !this.isOver() && this.turn() === this.computerColour;
  }

  legalMoves() {
    return this.chess.moves({ verbose: true }).map(toUci);
  }

  // True when moving from -> to is a legal pawn promotion (a piece must be chosen).
  isPromotion(from, to) {
    return this.chess.moves({ square: from, verbose: true }).some((m) => m.to === to && m.promotion);
  }

  // Applies a UCI move after checking it with chess.js. Throws if it is illegal.
  apply(uci) {
    if (this.isOver()) throw new Error("game is over");
    const move = this.chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    this.moves.push(toUci(move));
    this.fens.push(this.chess.fen());
    this.coach?.moveTimes.push(null);
    return move;
  }

  // The player's move. Returns the move, or null if it is not allowed
  // (not the player's turn, game over, or illegal).
  // ms: how long the move took (visible time), kept when the game has coach data.
  playerMove(from, to, promotion, ms = null) {
    if (!this.isPlayerTurn()) return null;
    const uci = from + to + (promotion ?? "");
    if (!this.legalMoves().includes(uci)) return null;
    const move = this.apply(uci);
    if (this.coach && Number.isFinite(ms) && ms >= 0) {
      this.coach.moveTimes[this.moves.length - 1] = Math.min(Math.round(ms / 100) * 100, 24 * 60 * 60 * 1000);
    }
    return move;
  }

  // The computer's move. Throws if it is not the computer's turn or the move is illegal.
  computerMove(uci) {
    if (!this.isComputerTurn()) throw new Error("not the computer's turn");
    if (!this.legalMoves().includes(uci)) throw new Error(`illegal computer move: ${uci}`);
    return this.apply(uci);
  }

  // How many half-moves an undo would take back now (0 = undo not possible).
  // The player's last move, plus the computer's reply if it has been played.
  undoPlies() {
    if (this.isOver() || this.moves.length === 0) return 0;
    if (this.turn() === this.computerColour) return 1; // the computer has not replied yet
    return this.moves.length >= 2 ? 2 : 0;
  }

  canUndo() {
    return this.undoPlies() > 0;
  }

  undo() {
    const plies = this.undoPlies();
    if (plies === 0) return 0;
    for (let i = 0; i < plies; i++) this.popPly();
    this.undoCount += 1;
    return plies;
  }

  popPly() {
    this.chess.undo();
    this.moves.pop();
    this.fens.pop();
    if (this.coach) {
      this.coach.moveTimes.pop();
      // a hint or nudge for a turn that has been taken back no longer counts for that half-move
      // (the same half-move number may be reached again by other moves)
      if (this.coach.hintPly > this.moves.length) this.coach.hintPly = -1;
      if (this.coach.nudgedPly > this.moves.length) this.coach.nudgedPly = -1;
    }
  }

  // The coach's "Take it back" after a warning: takes back only the player's move, before the
  // computer has replied. Counted as a take-back, not as an undo. Returns true if it was done.
  takeBack() {
    if (this.isOver() || this.moves.length === 0 || this.turn() !== this.computerColour) return false;
    this.popPly();
    if (this.coach) this.coach.counts.takeBacks += 1;
    return true;
  }

  resign() {
    if (this.isOver()) return false;
    this.resigned = true;
    return true;
  }

  isOver() {
    return this.result() !== null;
  }

  // null while the game is in progress, otherwise { winner: "white" | "black" | null, reason }.
  result() {
    const c = this.chess;
    if (this.resigned) return { winner: this.computerColour, reason: "resignation" };
    if (c.isCheckmate()) return { winner: c.turn() === "w" ? "black" : "white", reason: "checkmate" };
    if (c.isStalemate()) return { winner: null, reason: "stalemate" };
    if (c.isInsufficientMaterial()) return { winner: null, reason: "insufficient" };
    if (c.isThreefoldRepetition()) return { winner: null, reason: "threefold" };
    if (c.isDrawByFiftyMoves()) return { winner: null, reason: "fifty" };
    return null;
  }

  toJSON() {
    if (this.coach) {
      return {
        version: SAVE_VERSION_COACH,
        startFen: this.startFen,
        moves: [...this.moves],
        colour: this.colour,
        level: this.level,
        undoCount: this.undoCount,
        resigned: this.resigned,
        coach: cloneCoachData(this.coach),
      };
    }
    return {
      version: SAVE_VERSION,
      startFen: this.startFen,
      moves: [...this.moves],
      colour: this.colour,
      level: this.level,
      undoCount: this.undoCount,
      resigned: this.resigned,
    };
  }

  // Rebuilds a saved game. Throws on anything unexpected, so bad data is never used.
  static fromJSON(data) {
    if (!data || typeof data !== "object") throw new Error("not an object");
    if (data.version !== SAVE_VERSION && data.version !== SAVE_VERSION_COACH) throw new Error("unknown version");
    if (!Array.isArray(data.moves)) throw new Error("moves missing");
    const keys = ["version", "startFen", "moves", "colour", "level", "undoCount", "resigned"];
    if (data.version === SAVE_VERSION_COACH) {
      // version 2: exactly these fields, with the coach data checked field by field
      if (Object.keys(data).length !== keys.length + 1 || !keys.every((k) => Object.hasOwn(data, k)) || !data.coach) {
        throw new Error("bad version 2 data");
      }
      if (typeof data.resigned !== "boolean") throw new Error("bad resigned");
    }
    return new Game({
      coach: data.version === SAVE_VERSION_COACH ? data.coach : null,
      startFen: data.startFen,
      moves: data.moves,
      colour: data.colour,
      level: data.level,
      undoCount: data.undoCount,
      resigned: data.resigned === true,
    });
  }
}
