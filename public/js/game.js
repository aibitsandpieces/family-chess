// The rules side of one game against the computer. No drawing, no engine:
// chess.js checks every move, and this class tracks colour, level, undos and the result.
import { Chess, validateFen } from "../vendor/chess.js@1.4.0/dist/esm/chess.js";
import { LEVELS } from "./levels.js";

export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
export const SAVE_VERSION = 1;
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
  constructor({ startFen = START_FEN, moves = [], colour, level, undoCount = 0, resigned = false } = {}) {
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
    for (const uci of moves) {
      if (typeof uci !== "string" || !UCI.test(uci)) throw new Error(`bad move: ${uci}`);
      this.apply(uci);
    }
    this.resigned = Boolean(resigned);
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
    return move;
  }

  // The player's move. Returns the move, or null if it is not allowed
  // (not the player's turn, game over, or illegal).
  playerMove(from, to, promotion) {
    if (!this.isPlayerTurn()) return null;
    const uci = from + to + (promotion ?? "");
    if (!this.legalMoves().includes(uci)) return null;
    return this.apply(uci);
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
    for (let i = 0; i < plies; i++) {
      this.chess.undo();
      this.moves.pop();
      this.fens.pop();
    }
    this.undoCount += 1;
    return plies;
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
    if (data.version !== SAVE_VERSION) throw new Error("unknown version");
    if (!Array.isArray(data.moves)) throw new Error("moves missing");
    return new Game({
      startFen: data.startFen,
      moves: data.moves,
      colour: data.colour,
      level: data.level,
      undoCount: data.undoCount,
      resigned: data.resigned === true,
    });
  }
}
