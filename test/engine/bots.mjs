// Scripted opponents for the engine tests. Each takes a chess.js instance and a
// random function, and returns a move in UCI form.
import { pick } from "../../public/js/random.js";
import { toUci } from "../../public/js/game.js";

export const PIECE_VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9 };

// Any legal move, chosen uniformly.
export function randomMove(chess, random) {
  return toUci(pick(chess.moves({ verbose: true }), random));
}

// A capture is "undefended" when, after making it, no legal reply captures on that square.
export function isUndefendedCapture(chess, move) {
  chess.move(move);
  const recapture = chess.moves({ verbose: true }).some((reply) => reply.to === move.to);
  chess.undo();
  return !recapture;
}

// Takes the most valuable undefended piece (ties at random); otherwise a random legal move.
// It does not look for mates and does not avoid blunders.
export function greedyMove(chess, random) {
  const moves = chess.moves({ verbose: true });
  let bestValue = 0;
  let best = [];
  for (const move of moves) {
    if (!move.captured || !isUndefendedCapture(chess, move)) continue;
    const value = PIECE_VALUE[move.captured];
    if (value > bestValue) {
      bestValue = value;
      best = [move];
    } else if (value === bestValue) {
      best.push(move);
    }
  }
  return toUci(pick(best.length ? best : moves, random));
}
