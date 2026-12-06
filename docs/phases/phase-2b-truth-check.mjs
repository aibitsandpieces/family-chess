// Phase 2b truth check: everything the coach would say during play, on games of human-like
// play, re-checked with long time-limited searches (2 s by default; scripts/coach-deep.mjs).
//
//   node docs/phases/phase-2b-truth-check.mjs gen [games] [first seed]   makes the games (written to
//       phase-2b-truth-games.json; with a first seed, added to the games already there)
//       phase-2b-truth-games.json): the player's side plays with the Beginner settings, human-style
//       slips included (overlooking a threat, missing a capture, leaving a piece to be won),
//       against the Beginner computer; colours alternate; at most 80 half-moves a game.
//   node docs/phases/phase-2b-truth-check.mjs check [ms] [seed ...]   checks every claim in those
//       games (or only the games with the seeds given).
//
// At every player turn the coach (every feature on, no budgets) is asked for its hint; after the
// computer's move, whether it would nudge; and after the player's actual move, whether it would
// warn. Each claim is re-checked by kind and FLAGGED when the long search does not bear it out:
//  danger: if the player passed, the long search wins the named piece (3 or more), and the shown
//    move is within 200 cp of the long search's best and does not lose the piece anyway;
//  capture and nudge: the capture's long line keeps the player 3 or more points up, or rates him
//    at least 300 cp up, and the capture is within 200 cp of the long search's best;
//  mate: plain code proves the mate;
//  opening: the move matches the reminder and is within 100 cp of the long search's best;
//  warning ("Your ... on ... can be taken."): the named piece stands on the named square, the
//    named taker can capture it and the exchange there wins 3 or more (plain code); a long take
//    line leaving the player less than 3 points down overall is reported as a note.
// "Nothing found" makes no claim; it is counted but not checked.
import { readFileSync, writeFileSync } from "node:fs";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { createNodeEngine } from "../../test/engine/node-engine.mjs";
import { chooseMove } from "../../public/js/choose-move.js";
import { Game, START_FEN } from "../../public/js/game.js";
import { LEVELS } from "../../public/js/levels.js";
import { seededRandom } from "../../public/js/random.js";
import { moveOf } from "../../public/js/patterns.js";
import { cachedEngine, isNewCapture, prepareWarning, turnCheck, warningCheck } from "../../public/js/coach.js";
import { deepChecker } from "../../scripts/coach-deep.mjs";

const GAMES_FILE = new URL("./phase-2b-truth-games.json", import.meta.url);
const mode = process.argv[2] ?? "check";
const engine = await createNodeEngine();

if (mode === "gen") {
  const count = Number(process.argv[3] ?? 12);
  // with a first seed given, the new games are added to the games already in the file
  const first = process.argv[4] ? Number(process.argv[4]) : 6200;
  const level = LEVELS.beginner;
  const games = process.argv[4] ? JSON.parse(readFileSync(GAMES_FILE, "utf8")).games : [];
  for (let i = 0; i < count; i++) {
    const seed = first + i;
    const random = seededRandom(seed);
    const playerColour = (seed - 6200) % 2 === 0 ? "white" : "black";
    const game = new Game({ colour: playerColour, level: "beginner" });
    await engine.newGame();
    while (!game.isOver() && game.moves.length < 80) {
      const { lines, bestMove } = await engine.search(game.fen(), level);
      const { move } = chooseMove({ lines, legalMoves: game.legalMoves(), bestMove, level, random, chess: game.chess });
      if (game.isComputerTurn()) game.computerMove(move);
      else game.playerMove(move.slice(0, 2), move.slice(2, 4), move[4]);
    }
    games.push({ seed, playerColour, plies: game.moves.length, result: game.result(), moves: game.moves });
    console.log(`game ${seed}: ${playerColour}, ${game.moves.length} half-moves`);
  }
  writeFileSync(GAMES_FILE, `${JSON.stringify({
    source: "Phase 2b truth check games: both sides use the Beginner settings (the player's side with the same human-style slips as the computer). The Beginner computer's moves are time-limited, so the move lists, not the seeds, are what is reproducible.",
    games,
  }, null, 1)}\n`);
  process.exit(0);
}

const ms = Number(process.argv[3] ?? 2000);
const only = process.argv.slice(4).map(Number); // optional: check only these seeds
const deep = deepChecker(engine, ms);
const { games: allGames } = JSON.parse(readFileSync(GAMES_FILE, "utf8"));
const games = only.length ? allGames.filter((g) => only.includes(g.seed)) : allGames;
const kinds = ["danger", "capture", "mate", "opening", "nudge", "warning", "none"];
const tally = Object.fromEntries(kinds.map((k) => [k, { claims: 0, flagged: 0 }]));
const flaggedLines = [];

for (const g of games) {
  const c = g.playerColour[0];
  const chess = new Chess(START_FEN);
  for (let ply = 0; ply < g.moves.length; ply++) {
    if (chess.turn() !== c || chess.isGameOver()) {
      chess.move(moveOf(g.moves[ply]));
      continue;
    }
    const moves = g.moves.slice(0, ply);
    const eng = cachedEngine(engine);
    const facts = await turnCheck({ engine: eng, startFen: START_FEN, moves, colour: g.playerColour });
    const where = `${g.seed} ply ${ply}`;
    const report = async (kind, text, check) => {
      tally[kind].claims++;
      const r = check ? await check() : { flags: [], notes: [] };
      if (r.flags.length) {
        tally[kind].flagged++;
        flaggedLines.push(`${where} [${kind}] ${text}: ${r.flags.join("; ")}`);
      }
      console.log(`${where} [${kind}] ${r.flags.length ? `FLAG ${r.flags.join("; ")}` : "ok"}${r.notes.length ? ` (note: ${r.notes.join("; ")})` : ""} | ${text}`);
    };
    if (facts) {
      const h = facts.hint;
      if (h.kind === "danger") await report("danger", `${h.piece} on ${h.square} in danger, move ${h.move}`, () => deep.danger(facts.fen, h));
      else if (h.kind === "capture") await report("capture", `free piece: ${h.move}`, () => deep.capture(facts.fen, h.move));
      else if (h.kind === "mate") await report("mate", `mate in ${h.mateIn}: ${h.move}`, () => deep.mate(facts.fen, h));
      else if (h.kind === "opening") await report("opening", `${h.reminder}: ${h.move}`, () => deep.opening(facts.fen, h));
      else await report("none", "nothing to point out", null);
      // the nudge: the computer's last move left this free capture
      if (ply > 0 && h.kind === "capture" && facts.capture) {
        const before = new Chess(START_FEN);
        for (const m of moves.slice(0, -1)) before.move(moveOf(m));
        if (isNewCapture(before.fen(), facts.capture)) await report("nudge", `the computer left ${facts.capture.move}`, () => deep.capture(facts.fen, facts.capture.move));
      }
    }
    // the warning for the move the player actually made
    await prepareWarning({ engine: eng, fen: chess.fen() });
    const finding = await warningCheck({ engine: eng, startFen: START_FEN, moves: g.moves.slice(0, ply + 1), colour: g.playerColour });
    if (finding) await report("warning", `after ${finding.played}: ${finding.lostPiece} on ${finding.lostSquare} can be taken (by ${finding.attacker} on ${finding.attackerSquare})`, () => deep.warning(finding));
    chess.move(moveOf(g.moves[ply]));
  }
}

console.log("\nClaims checked, by kind (flagged by the long search):");
for (const k of kinds) console.log(`  ${k.padEnd(8)} ${String(tally[k].claims).padStart(4)} checked, ${tally[k].flagged} flagged${k === "none" ? " (no claim made)" : ""}`);
console.log(flaggedLines.length ? `\nFlagged:\n${flaggedLines.join("\n")}` : "\nNothing flagged.");
engine.terminate?.();
process.exit(0);
