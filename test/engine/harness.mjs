// Plays complete games between the weakened engine and a scripted bot.
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { chooseMove } from "../../public/js/choose-move.js";
import { Game } from "../../public/js/game.js";
import { LEVELS } from "../../public/js/levels.js";
import { seededRandom } from "../../public/js/random.js";

// Returns { outcome: "engine" | "bot" | "draw", reason, plies, illegal, moves }.
// Every engine move is checked twice: by Game.computerMove (which throws on an illegal
// move) and by a separate chess.js board that records any move it rejects.
export async function playGame({ engine, levelId, engineColour, bot, seed, maxPlies }) {
  const level = LEVELS[levelId];
  const random = seededRandom(seed);
  const botColour = engineColour === "white" ? "black" : "white";
  const game = new Game({ colour: botColour, level: levelId });
  const check = new Chess();
  const illegal = [];
  await engine.newGame();
  while (!game.isOver() && game.moves.length < maxPlies) {
    let uci;
    if (game.isComputerTurn()) {
      const fen = game.fen();
      const { lines, bestMove } = await engine.search(fen, level);
      uci = chooseMove({ lines, legalMoves: game.legalMoves(), bestMove, level, random, chess: game.chess }).move;
      try {
        check.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      } catch {
        illegal.push({ fen, uci });
        break;
      }
      game.computerMove(uci);
    } else {
      uci = bot(game.chess, random);
      check.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      if (!game.playerMove(uci.slice(0, 2), uci.slice(2, 4), uci[4])) throw new Error(`bot move refused: ${uci}`);
    }
  }
  const result = game.result();
  let outcome = "draw";
  let reason = result ? result.reason : "move cap";
  if (result?.winner === engineColour) outcome = "engine";
  else if (result?.winner === botColour) outcome = "bot";
  return { outcome, reason, plies: game.moves.length, illegal, moves: game.moves };
}

export function scoreOf(results) {
  const wins = results.filter((r) => r.outcome === "engine").length;
  const draws = results.filter((r) => r.outcome === "draw").length;
  const losses = results.length - wins - draws;
  return { games: results.length, wins, draws, losses, score: (wins + draws / 2) / results.length };
}
