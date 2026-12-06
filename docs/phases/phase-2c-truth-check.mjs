// Phase 2c truth check (criterion 11): every practice card's better move, every puzzle judgement
// and every checkmate practice judgement, re-checked against long time-limited searches (2 s by
// default), as in the Phase 2b truth check. Not shipped.
//
//   node docs/phases/phase-2c-truth-check.mjs [cards|puzzles|mates|all] [ms]
//
// 1. Cards. The lessons of the nine messy games (test/fixtures/messy-games.json) and of the Phase 2b
//    truth games (docs/phases/phase-2b-truth-games.json) are made exactly as the game makes them
//    (analyseGame and buildReview, node-limited searches). Each moment of type a, b or c becomes a
//    lesson card, and each (a) moment also a warning card (the same facts a warning saves). For each
//    card: FLAG when the long search does not rate the better move at least 100 cp above the played
//    move (a mate card: when plain code does not prove the mate). Then the game's own judge
//    (judgeCard, node-limited) is asked about the better move, the played move, the long search's
//    best move and up to five other legal moves (a fixed pick): FLAG a move judged right that the
//    long search rates more than 200 cp below the better move (on a mate card: one that is not a
//    mate within the moment's count by plain code or the long search), and the played move judged
//    right. A move judged wrong that the long search rates at least as high as the better move is a
//    NOTE (the agreed Try again rule refused it; nothing false is said about the board).
// 2. Puzzles. Every one of the 300 puzzles: at each step the solution move must be the long search's
//    best or within 50 cp of it (a mate: proved by plain code), else FLAG. Every other legal move is
//    put to the game's judge (judgePuzzleMove): an accepted one must give mate (plain code), or in a
//    mate in two force mate (plain code), or be rated by the long search within 50 cp of the solution
//    move, else FLAG. A refused move the long search rates within 50 cp of the solution is a NOTE.
// 3. Checkmate practice. Each of the nine start positions is played out: White plays the long
//    search's best move, Black the game's own defence. At every White turn every legal move is
//    checked: the game's stalemate warning must agree with a count of the king's legal replies and
//    check (FLAG otherwise), and the game's ending (drillState) must say won exactly when it is
//    checkmate. Each start position must end in checkmate within 80 half-moves (FLAG otherwise). The
//    defence is compared with the long search's best defence: a reply that shortens the long
//    search's mate count by more than two moves is a NOTE.
import { readFileSync } from "node:fs";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { createNodeEngine } from "../../test/engine/node-engine.mjs";
import { analyseGame, buildReview, isMateMove, lineScore } from "../../public/js/review.js";
import { forcesMateInTwo, lineOutcome, moveOf, uciOf } from "../../public/js/patterns.js";
import { cardFromMoment, cardFromWarning, judgeCard } from "../../public/js/practice.js";
import { judgePuzzleMove, puzzleStart } from "../../public/js/puzzles.js";
import { DRILLS, DRILL_IDS, defendingMove, drillState, wouldStalemate } from "../../public/js/mates.js";
import { seededRandom } from "../../public/js/random.js";

const part = process.argv[2] ?? "all";
const MS = Number(process.argv[3] ?? 2000);
const engine = await createNodeEngine();
const counts = { cards: 0, cardTries: 0, puzzles: 0, puzzleMoves: 0, positions: 0, stalemateChecks: 0, flags: 0, notes: 0 };
const flag = (text) => {
  counts.flags++;
  console.log(`FLAG ${text}`);
};
const note = (text) => {
  counts.notes++;
  console.log(`NOTE ${text}`);
};

// The long search: best line from a position (side to move's view).
async function deep(fen) {
  await engine.newGame();
  const r = await engine.search(fen, { skillLevel: 20, multiPv: 1, movetimeMs: MS, withPv: true });
  return r.lines.find((l) => l.multipv === 1) ?? r.lines[0];
}
const after = (fen, uci) => {
  const c = new Chess(fen);
  c.move(moveOf(uci));
  return c;
};
// A move's long score from the mover's side.
async function deepMove(fen, uci) {
  const c = after(fen, uci);
  if (c.isCheckmate()) return { score: 9999, mate: 1, pv: [uci] };
  if (c.isGameOver()) return { score: 0, mate: null, pv: [uci] };
  const l = await deep(c.fen());
  return { score: -lineScore(l), mate: l.mate !== undefined && l.mate !== null && l.mate < 0 ? 1 - l.mate : null, pv: [uci, ...(l.pv ?? [l.move])] };
}

// ---- 1. Cards ----

async function checkCards() {
  const games = [
    ...JSON.parse(readFileSync(new URL("../../test/fixtures/messy-games.json", import.meta.url), "utf8")).games.map((g) => ({ ...g, from: "messy" })),
    ...JSON.parse(readFileSync(new URL("./phase-2b-truth-games.json", import.meta.url), "utf8")).games.map((g) => ({ ...g, colour: g.playerColour, from: "2b" })),
  ];
  for (const g of games) {
    const game = { startFen: g.startFen ?? new Chess().fen(), moves: g.moves, colour: g.colour ?? g.playerColour };
    const findings = await analyseGame({ engine, game });
    const review = buildReview({ ...game }, findings, null);
    const cards = [];
    for (const m of review.moments) {
      const card = cardFromMoment(m, "2026-12-06");
      if (card) cards.push(card);
      if (m.type === "unprotected") {
        // as a warning shown during play: with its score for the better move (the behind rule)
        const w = cardFromWarning({ date: "2026-12-06", level: "beginner", fenBefore: m.fenBefore, played: m.played, better: m.better, lostPiece: m.lostPiece, lostSquare: m.lostSquare, takenBack: false }, "2026-12-06", m.betterScore);
        if (w) cards.push(w);
      }
    }
    const behind = review.moments.filter((m) => m.type !== "opening" && m.betterScore <= -500).map((m) => `${m.played}->${m.better} (${m.betterScore})`);
    console.log(`game ${g.from} ${g.seed}: ${review.moments.length} moments, ${cards.length} cards${behind.length ? `; no card, too far behind: ${behind.join(", ")}` : ""}`);
    for (const card of cards) await checkCard(card, `${g.from} ${g.seed} ply ${card.m.ply ?? "?"} ${card.source} ${card.m.type ?? "unprotected"} ${card.m.played}->${card.m.better}`);
  }
}

async function checkCard(card, label) {
  counts.cards++;
  const fen = card.m.fenBefore;
  const type = card.source === "warning" ? "unprotected" : card.m.type;
  const better = await deepMove(fen, card.m.better);
  const played = await deepMove(fen, card.m.played);
  if (type === "mate") {
    const proved = card.m.mateIn === 1 ? isMateMove(fen, card.m.better) : forcesMateInTwo(fen, card.m.better);
    if (!proved) flag(`${label}: the better move's mate is not proved by plain code`);
  } else if (better.score < played.score + 100) {
    flag(`${label}: the long search rates the better move ${better.score} against the played move ${played.score}`);
  }
  const best = (await deep(fen)).move;
  const legal = new Chess(fen).moves({ verbose: true }).map(uciOf);
  const random = seededRandom(legal.length * 7 + fen.length);
  const others = legal.filter((m) => ![card.m.better, card.m.played, best].includes(m));
  const pick = [];
  while (others.length && pick.length < 5) pick.push(others.splice(Math.floor(random() * others.length), 1)[0]);
  for (const uci of [...new Set([card.m.better, card.m.played, best, ...pick])]) {
    counts.cardTries++;
    const verdict = await judgeCard({ engine, card, uci });
    if (verdict === "unchecked") {
      flag(`${label}: the judge could not check ${uci}`);
      continue;
    }
    if (uci === card.m.better) {
      if (verdict !== "right") flag(`${label}: the better move itself was refused`);
      continue;
    }
    if (uci === card.m.played) {
      if (verdict === "right") flag(`${label}: the played move was accepted`);
      continue;
    }
    const e = await deepMove(fen, uci);
    if (verdict === "right") {
      if (type === "mate") {
        const ok = (card.m.mateIn === 1 && isMateMove(fen, uci)) || (card.m.mateIn === 2 && (isMateMove(fen, uci) || forcesMateInTwo(fen, uci))) || (e.mate !== null && e.mate <= card.m.mateIn);
        if (!ok) flag(`${label}: ${uci} accepted for a mate but is not a mate within ${card.m.mateIn}`);
      } else if (e.score < better.score - 200) {
        flag(`${label}: ${uci} accepted, long search ${e.score} against the better move ${better.score}`);
      }
    } else if (e.score >= better.score && type !== "mate") {
      note(`${label}: ${uci} refused, long search ${e.score} against the better move ${better.score}`);
    }
  }
}

// ---- 2. Puzzles ----

async function checkPuzzles() {
  const data = JSON.parse(readFileSync(new URL("../../public/data/puzzles.json", import.meta.url), "utf8"));
  for (const theme of ["mate1", "hanging", "mate2"]) {
    for (const p of data[theme]) {
      counts.puzzles++;
      const puzzle = { theme, ...p };
      const moves = p.moves.split(" ");
      let state = puzzleStart(puzzle);
      for (let i = 1; i < moves.length; i += 2) {
        const fen = state.fen;
        const solution = moves[i];
        const solMate = isMateMove(fen, solution);
        let sol = null;
        if (!solMate && !(theme === "mate2" && i === 1 && forcesMateInTwo(fen, solution))) {
          sol = await deepMove(fen, solution);
          const bestLine = await deep(fen);
          // the solution move must be the long search's best, or within 50 cp of it (the move's own
          // search, after the move, against the best line from the position)
          if (bestLine.move !== solution && sol.score < lineScore(bestLine) - 50) flag(`puzzle ${p.id} step ${i}: ${solution} rated ${sol.score}, the long search's best ${bestLine.move} ${lineScore(bestLine)}`);
        }
        for (const uci of new Chess(fen).moves({ verbose: true }).map(uciOf)) {
          if (uci === solution) continue;
          counts.puzzleMoves++;
          const r = await judgePuzzleMove({ engine, puzzle, state, uci });
          if (r.verdict === "unchecked") flag(`puzzle ${p.id} step ${i}: ${uci} could not be checked`);
          if (r.verdict === "alt") {
            const mates = isMateMove(fen, uci) || (theme === "mate2" && i === 1 && forcesMateInTwo(fen, uci));
            if (!mates) {
              const e = await deepMove(fen, uci);
              const s = sol ?? (await deepMove(fen, solution));
              if (e.score < s.score - 50) flag(`puzzle ${p.id} step ${i}: ${uci} accepted, long search ${e.score} against the solution ${s.score}`);
            }
          } else if (r.verdict === "wrong" && theme === "hanging" && sol) {
            // only worth a long search when plain code says it wins as much (else it is plainly less)
            const quick = await judgePuzzleMove({ engine: { newGame: async () => {}, search: async () => { throw new Error("x"); } }, puzzle, state, uci });
            if (quick.verdict === "unchecked") {
              const e = await deepMove(fen, uci);
              if (e.score >= sol.score - 50) note(`puzzle ${p.id} step ${i}: ${uci} refused, long search ${e.score} against the solution ${sol.score}`);
            }
          }
        }
        const step = await judgePuzzleMove({ engine, puzzle, state, uci: solution });
        if (step.verdict !== "right") flag(`puzzle ${p.id} step ${i}: the solution move was not accepted`);
        if (i + 2 < moves.length && step.solved) flag(`puzzle ${p.id} step ${i}: ended early`);
        if (i + 2 >= moves.length && !step.solved) flag(`puzzle ${p.id}: the last move did not finish it`);
        state = step.state;
      }
    }
    console.log(`puzzles ${theme}: done (${counts.puzzles} so far, ${counts.flags} flags, ${counts.notes} notes)`);
  }
}

// ---- 3. Checkmate practice ----

function trulyStalemate(fen, uci) {
  const c = after(fen, uci);
  return c.moves().length === 0 && !c.inCheck();
}

async function checkMates() {
  for (const id of DRILL_IDS) {
    for (const start of DRILLS[id]) {
      const chess = new Chess(start);
      let plies = 0;
      while (drillState(chess, start) === "playing" && plies < 80) {
        counts.positions++;
        const fen = chess.fen();
        if (chess.turn() === "w") {
          for (const uci of chess.moves({ verbose: true }).map(uciOf)) {
            counts.stalemateChecks++;
            if (wouldStalemate(fen, uci) !== trulyStalemate(fen, uci)) flag(`${id} ${fen}: stalemate warning wrong for ${uci}`);
            const st = drillState(after(fen, uci), start);
            if ((st === "won") !== after(fen, uci).isCheckmate()) flag(`${id} ${fen}: ${uci} judged ${st}`);
          }
          const best = (await deep(fen)).move;
          if (wouldStalemate(fen, best)) flag(`${id} ${fen}: the long search's move would be stalemate`);
          chess.move(moveOf(best));
        } else {
          const reply = await defendingMove(engine, fen);
          const bestLine = await deep(fen);
          const bestMate = bestLine.mate !== undefined && bestLine.mate !== null ? -bestLine.mate : null;
          const attackerAfter = await deep(after(fen, reply).fen());
          if (bestMate !== null && attackerAfter.mate > 0 && bestMate - attackerAfter.mate > 2) note(`${id} ${fen}: defence ${reply} allows mate in ${attackerAfter.mate}, the best defence mate in ${bestMate}`);
          chess.move(moveOf(reply));
        }
        plies++;
      }
      const st = drillState(chess, start);
      if (st !== "won" || !chess.isCheckmate()) flag(`${id} ${start}: ended ${st} after ${plies} half-moves`);
      else console.log(`mates ${id} ${start}: checkmate in ${plies} half-moves`);
    }
  }
}

if (part === "cards" || part === "all") await checkCards();
if (part === "puzzles" || part === "all") await checkPuzzles();
if (part === "mates" || part === "all") await checkMates();
engine.terminate();
console.log(`\nSUMMARY ${JSON.stringify(counts)}`);
