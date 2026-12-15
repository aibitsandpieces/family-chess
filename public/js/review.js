// The lesson after a game: runs the engine over the player's moves, keeps only the patterns
// (patterns.js) that the engine confirms, picks the moments and the lesson, and judges the
// player's tries. All words come from review-text.js.
import { Chess } from "../vendor/chess.js@1.4.0/dist/esm/chess.js";
import {
  RULES, VALUE, captureGain, forcesMateInTwo, pieceTakenInLine, freeCaptures, isCastle, keepsRule, lineOutcome, loosePieces,
  materialBalance, mateInOne, minorsAtHome, moveOf, openingCandidates, ruleContext, ruleKeepingMoves, uciOf,
} from "./patterns.js";
import { START_FEN } from "./game.js";
import { COUNT_WORD, LESSONS, MOMENT, NO_MISTAKES, NO_MISTAKES_LOST, PIECE_NAME, PIECE_PLURAL, POSITIVE, fill } from "./review-text.js";

// ---- Analysis settings (not level settings, so they live here and not in levels.js) ----
export const ANALYSIS = {
  skillLevel: 20, // full strength
  multiPv: 3, // candidate moves looked at in each position before a player's move
  movetimeMs: 60, // a short look at a position with nothing to confirm (a quick mate only)
  confirmMs: 250, // a position where plain code sees a pattern: one longer search to confirm it
  tryMovetimeMs: 300, // one search for each of the player's tries
  minPoints: 3, // (a) and (b): material at stake must be at least a minor piece
  confirmCp: 200, // (a): the engine must rate a move that keeps the piece this much higher
  takeMs: 250, // (a): the search that asks about the opponent taking the loose piece
  altMs: 400, // (a): the better move's own search
  farAheadCp: 1000, // (a): no lost-piece lesson while the played move still leaves the player this far ahead
  takeCp: 150, // (a): taking the loose piece is a good move for the opponent if it costs it at most this, or leaves it at least this far ahead
  captureCp: 100, // (b): the free capture must be within this of the engine's best, and this much above the played move
  closeCp: 100, // a candidate rated within this of the best cannot be a finding (saves a search)
  openingCp: 30, // (d): the best rule-keeping move must be rated this much higher
  mateCp: 10000, // a mate counts as this many centipawns, less the moves to mate
  nodesPerMs: 600, // node count per millisecond of the settings above (go nodes, agreed by the owner on 2026-12-05)
  tryPointsSlack: 2, // Try again, (a) and (b): at most this many points below the better move
  tryCp: 150, // Try again, (a) and (b): within this many centipawns of the better move
  tryOpeningCp: 100, // Try again, (d): within this many centipawns of the better move
  defenceMs: 300, // Phase 2e: the computer's reply shown in a mate in two (one search, as a node count)
};

export const REVIEW_VERSION = 1;
export const TYPES = ["unprotected", "capture", "mate", "opening"]; // teaching priority
// Each analysis search is limited by a node count (about movetimeMs of searching on a computer),
// so the same position gives the same answer every run. movetimeMs is kept as the time budget the
// app's timeout is based on. (The computer's own moves always use a time limit: see levels.js.)
export const searchLevel = (multiPv, movetimeMs) => ({
  skillLevel: ANALYSIS.skillLevel, multiPv, movetimeMs, nodes: Math.round(movetimeMs * ANALYSIS.nodesPerMs), withPv: true,
});

// A line's score in centipawns from the side to move's point of view.
export function lineScore(line) {
  if (line.mate !== undefined && line.mate !== null) {
    return line.mate > 0 ? ANALYSIS.mateCp - line.mate : -ANALYSIS.mateCp - line.mate;
  }
  return line.cp ?? 0;
}

export function fingerprint(startFen, moves) {
  return `${startFen}|${moves.join(" ")}`;
}

const nextTick = () => new Promise((resolve) => setTimeout(resolve, 0));

// Evaluates one move from fenBefore: { score, pv (starting with the move), mateIn }.
// mateIn is the number of the player's moves to mate (counting this one), or null.
export async function evaluateMove(engine, fenBefore, uci, lines, movetimeMs) {
  const found = lines.find((l) => l.move === uci);
  if (found) {
    return { score: lineScore(found), pv: found.pv?.length ? found.pv : [uci], mateIn: found.mate > 0 ? found.mate : null };
  }
  const chess = new Chess(fenBefore);
  chess.move(moveOf(uci));
  if (chess.isCheckmate()) return { score: ANALYSIS.mateCp - 1, pv: [uci], mateIn: 1 };
  if (chess.isGameOver()) return { score: 0, pv: [uci], mateIn: null };
  await engine.newGame?.(); // a clean engine memory before every analysis search
  const result = await engine.search(chess.fen(), searchLevel(1, movetimeMs));
  const line = result.lines.find((l) => l.multipv === 1) ?? result.lines[0];
  if (!line) return { score: 0, pv: [uci], mateIn: null };
  return { score: -lineScore(line), pv: [uci, ...(line.pv ?? [line.move])], mateIn: line.mate < 0 ? 1 - line.mate : null };
}

// The pieces colour c captures in the counted part of a line (as lineOutcome counts it), most
// valuable first.
function capturedBy(fen, line, c, plies = 6, maxPlies = 10) {
  const chess = new Chess(fen);
  const got = [];
  for (let i = 0; i < Math.min(line.length, maxPlies); i++) {
    if (i >= plies && !chess.history({ verbose: true }).at(-1)?.captured) break;
    let m;
    try {
      m = chess.move(moveOf(line[i]));
    } catch {
      break;
    }
    if (m.color === c && m.captured) got.push(m.captured);
  }
  return got.sort((x, y) => VALUE[y] - VALUE[x]);
}

// What the player gets back for a lost piece, named only when it adds up: the piece's value less
// what is named must equal the net loss of the line. First everything the player captures in the
// counted part of the line; failing that, the played move's own capture and a recapture on the
// lost square straight after the take; failing that, nothing is named.
export function wonBack(fen, line, c, piece, square, net) {
  const sum = (list) => list.reduce((t, p) => t + VALUE[p], 0);
  const all = capturedBy(fen, line, c);
  if (all.length && VALUE[piece] - sum(all) === net) return all;
  const own = [];
  const chess = new Chess(fen);
  try {
    const first = chess.move(moveOf(line[0]));
    if (first.captured) own.push(first.captured);
    chess.move(moveOf(line[1]));
    if (line[2]) {
      const back = chess.move(moveOf(line[2]));
      if (back.to === square && back.captured) own.push(back.captured);
    }
  } catch {
    // a broken line names nothing more
  }
  const ownSorted = own.sort((x, y) => VALUE[y] - VALUE[x]);
  if (ownSorted.length && VALUE[piece] - sum(ownSorted) === net) return ownSorted;
  return [];
}

// True when a candidate line keeps the piece that stood on `square`: the line does not win it,
// and straight after the candidate's first move it is not left where it can be won either.
export function savesPiece(fen, line, square, c) {
  const taken = pieceTakenInLine(fen, line.pv?.length ? line.pv : [line.move], square);
  if (taken && taken.net >= ANALYSIS.minPoints) return false;
  const chess = new Chess(fen);
  chess.move(moveOf(line.move));
  if (chess.isGameOver()) return true;
  const to = line.move.slice(0, 2) === square ? line.move.slice(2, 4) : square;
  return !loosePieces(chess.fen(), c, ANALYSIS.minPoints).some((l) => l.square === to);
}

function pieceOn(fen, square) {
  return new Chess(fen).get(square)?.type;
}

// Looks at every move the player made and returns the confirmed findings, one per move at most.
// game: { startFen, moves, colour ("white" or "black") }.
// onProgress(done, total); cancelled() stops early (returns null).
export async function analyseGame({ engine, game, onProgress = () => {}, cancelled = () => false }) {
  const c = game.colour[0];
  const chess = new Chess(game.startFen);
  const playerPlies = [];
  {
    const replay = new Chess(game.startFen);
    for (let ply = 0; ply < game.moves.length; ply++) {
      if (replay.turn() === c) playerPlies.push(ply);
      replay.move(moveOf(game.moves[ply]));
    }
  }
  const openings = openingCandidates(game.startFen, game.moves, c);
  await engine.newGame?.(); // a clean engine memory, so one game's lesson does not depend on the last
  const confirmedRules = new Set();
  const findings = [];
  let moveNumber = 0;
  let done = 0;
  onProgress(0, playerPlies.length);
  for (let ply = 0; ply < game.moves.length; ply++) {
    const played = game.moves[ply];
    if (chess.turn() !== c) {
      chess.move(moveOf(played));
      continue;
    }
    moveNumber++;
    if (cancelled()) return null;
    const fenBefore = chess.fen();
    const legal = chess.moves({ verbose: true });
    if (legal.length > 1) {
      const finding = await findAt({ engine, game, c, ply, moveNumber, fenBefore, played, legal, openings, confirmedRules });
      if (cancelled()) return null;
      if (finding) findings.push(finding);
    }
    chess.move(moveOf(played));
    done++;
    onProgress(done, playerPlies.length);
    await nextTick();
  }
  return findings;
}

// The checks for one player move, in priority order; the first confirmed one is returned.
// With only "unprotected" (the coach's warning during play), only (a) is checked, by exactly the
// same steps and searches, and null is returned when (a) is not confirmed.
export async function findAt({ engine, game, c, ply, moveNumber, fenBefore, played, legal, openings, confirmedRules, only = null }) {
  const legalSet = new Set(legal.map(uciOf));
  const after = new Chess(fenBefore);
  after.move(moveOf(played));
  const base = {
    ply, moveNumber, fenBefore, played, playedPiece: pieceOn(fenBefore, played.slice(0, 2)),
  };
  const withBetter = (better, score, outcome) => ({
    ...base, better, betterPiece: pieceOn(fenBefore, better.slice(0, 2)), betterScore: score, betterOutcome: outcome,
  });
  const loose = after.isGameOver() ? [] : loosePieces(after.fen(), c, ANALYSIS.minPoints);
  if (only === "unprotected" && loose.length === 0) return null;
  // A free capture the player did not make. Not when the played move took on the same square, or
  // itself won nearly as much (within 2 points) once the exchange plays out.
  const playedMove = new Chess(fenBefore).moves({ verbose: true }).find((m) => uciOf(m) === played);
  const playedGain = playedMove?.captured ? captureGain(new Chess(fenBefore), playedMove) : 0;
  // (the coach's warning checks only (a), and with a loose piece the move is looked at anyway)
  const free = only === "unprotected" ? [] : freeCaptures(fenBefore, ANALYSIS.minPoints, ANALYSIS.minPoints)
    .filter((f) => f.move !== played && f.square !== played.slice(2, 4) && playedGain < f.gain - 2);

  // One look at the position with the engine: the candidate lines, and the played move's own line.
  const look = async (movetimeMs, suspect) => {
    await engine.newGame?.(); // a clean engine memory before every analysis search
    const result = await engine.search(fenBefore, searchLevel(ANALYSIS.multiPv, movetimeMs));
    const lines = result.lines.filter((l) => legalSet.has(l.move)).sort((x, y) => x.multipv - y.multipv);
    if (lines.length === 0) return null;
    const best = lines[0];
    // With nothing for plain code to see and no quick mate on the board, no finding is possible.
    if (!suspect && !(best.mate > 0 && best.mate <= 2)) return null;
    // The played move gets its own search (a candidate line's score for a weaker move is rough),
    // unless it was the engine's best move, or (to save time) it is one of the candidates rated
    // within closeCp of the best, with no quick mate on the board and no opening rule to check:
    // then no finding is possible.
    const playedLine = lines.find((l) => l.move === played);
    const quick = playedLine && !suspect && !(best.mate > 0 && best.mate <= 2)
      && lineScore(best) - lineScore(playedLine) < ANALYSIS.closeCp;
    const mine = await evaluateMove(engine, fenBefore, played, played === best.move || quick ? lines : [], movetimeMs);
    return {
      lines, best, bestScore: lineScore(best), mine,
      bestOutcome: lineOutcome(fenBefore, best.pv?.length ? best.pv : [best.move], c),
      playedOutcome: lineOutcome(fenBefore, mine.pv, c),
    };
  };

  // Asks the engine about the opponent taking the loose piece straight after the played move:
  // if that still leaves the opponent well placed, the piece is lost. Returns what
  // The line in which the opponent takes the loose piece on its first reply, or null.
  // First the engine is asked about the cheapest attacker taking it: the take must be within
  // takeCp of the opponent's best reply (so a take that would be a blunder does not count).
  // Failing that, the engine's own line after the played move must take it on the first reply.
  const takeLine = async (l, v) => {
    const afterPlayed = new Chess(fenBefore);
    afterPlayed.move(moveOf(played));
    const take = afterPlayed.moves({ verbose: true }).find((m) => m.from === l.attackerSquare && m.to === l.square);
    if (take) {
      afterPlayed.move(take);
      if (!afterPlayed.isGameOver()) {
        await engine.newGame?.();
        const result = await engine.search(afterPlayed.fen(), searchLevel(1, ANALYSIS.takeMs));
        const line = result.lines.find((x) => x.multipv === 1) ?? result.lines[0];
        // the player's view after the take, against the player's view of the played move
        if (line && lineScore(line) <= v.mine.score + ANALYSIS.takeCp) return [played, uciOf(take), ...(line.pv ?? [line.move])];
      }
    }
    const reply = v.mine.pv[1];
    if (reply && reply.slice(2, 4) === l.square) {
      const check = new Chess(fenBefore);
      check.move(moveOf(played));
      const m = check.moves({ verbose: true }).find((x) => uciOf(x) === reply);
      if (m && m.captured === l.piece) return v.mine.pv;
    }
    return null;
  };


  // (a) Left a piece unprotected, then (b) missed a free capture (not when a mate in one or two
  // is there). Returns { finding } or {}.
  const material = async (v, movetimeMs) => {
    const mateThere = v.best.mate > 0 && v.best.mate <= 2;
    // If the played move lets the opponent force mate, "you left a piece unprotected" would not be
    // the real point (and allowing a mate is not one of the four patterns), so (a) is not checked.
    const mateAgainst = v.mine.score <= -ANALYSIS.mateCp + 100;
    // Nor while the played move still leaves the player far ahead: the count of what is lost is
    // unreliable there, and it is not the lesson that matters.
    const farAhead = v.mine.score >= ANALYSIS.farAheadCp;
    if (loose.length && v.best.move !== played && !mateAgainst && !farAhead) {
      // The named piece must really be lost: the opponent takes it on its first reply (see
      // takeLine), and over that line the player is at least minPoints down overall, counting
      // whatever the player wins back (the played move's capture, captures straight after, and so
      // on). A better move, with its own search, must be rated at least confirmCp higher and keep
      // the piece.
      for (const l of loose) {
        const startSquare = played.slice(2, 4) === l.square ? played.slice(0, 2) : l.square; // where it stood before the move
        const line = await takeLine(l, v);
        if (!line) continue;
        const net = -lineOutcome(fenBefore, line, c);
        if (net < ANALYSIS.minPoints) continue;
        const taker = new Chess(fenBefore);
        taker.move(moveOf(played));
        const takeMove = taker.move(moveOf(line[1]));
        let alt = null;
        for (const cand of v.lines) {
          if (cand.move === played || lineScore(cand) - v.mine.score < ANALYSIS.confirmCp) continue;
          await engine.newGame?.();
          const own = await evaluateMove(engine, fenBefore, cand.move, [], ANALYSIS.altMs);
          if (own.score - v.mine.score < ANALYSIS.confirmCp) continue;
          if (!savesPiece(fenBefore, { move: cand.move, pv: own.pv }, startSquare, c)) continue;
          alt = { move: cand.move, score: own.score, outcome: lineOutcome(fenBefore, own.pv, c) };
          break;
        }
        if (!alt) continue;
        const forPieces = wonBack(fenBefore, line, c, l.piece, l.square, net);
        // "for free" only when nothing at all comes back and the piece had no guard
        const guarded = taker.moves({ verbose: true }).some((m) => m.to === l.square && m.captured);
        return {
          finding: {
            type: "unprotected", ...withBetter(alt.move, alt.score, alt.outcome), points: net,
            lostSquare: l.square, lostPiece: l.piece, attacker: takeMove.piece, attackerSquare: takeMove.from,
            free: !guarded && forPieces.length === 0 && net >= VALUE[l.piece], forPieces,
          },
        };
      }
    }
    if (free.length && !mateThere && only !== "unprotected") {
      // The capture itself wins at least minPoints once the exchange on its square plays out
      // (plain code, the same every time), and the engine must rate it as one of its best moves
      // (within captureCp of the best) and at least captureCp above the played move: so a
      // capture that only loses less than the played move is never called a win.
      const cap = free[0];
      const capEval = await evaluateMove(engine, fenBefore, cap.move, v.lines, movetimeMs);
      const nearBest = capEval.score >= v.bestScore - ANALYSIS.captureCp;
      const cp = capEval.score - v.mine.score;
      const capOutcome = lineOutcome(fenBefore, capEval.pv, c);
      // and over the engine's line for the capture, the player really stays at least minPoints up
      if (cap.gain >= ANALYSIS.minPoints && nearBest && cp >= ANALYSIS.captureCp && capOutcome >= ANALYSIS.minPoints) {
        return {
          finding: {
            type: "capture", ...withBetter(cap.move, capEval.score, capOutcome), points: cap.gain,
            captured: cap.captured, free: cap.gain >= VALUE[cap.captured],
          },
        };
      }
    }
    return {};
  };

  // A move where plain code sees something (a loose piece, a free capture, an opening rule) gets
  // one longer search with a clean engine memory, and only that search decides; so the same game
  // gives the same lesson each time. Other moves get a short look, for a quick mate only.
  const openingHere = openings.some((o) => o.ply === ply && !confirmedRules.has(o.rule));
  const suspect = loose.length > 0 || free.length > 0 || openingHere;
  const movetimeMs = suspect ? ANALYSIS.confirmMs : ANALYSIS.movetimeMs;
  if (suspect) await engine.newGame?.();
  const first = await look(movetimeMs, suspect);
  if (!first) return null;
  const found = suspect ? await material(first, movetimeMs) : {};
  // Only (a) can come before (c); a (b) finding waits until the mate check below.
  if (found.finding?.type === "unprotected") return found.finding;
  if (only === "unprotected") return null;
  const materialFinding = found.finding ?? null;

  const { lines, best, bestScore, bestOutcome, mine } = first;

  // (c) Missed a mate in one or two
  const mateAvailable = best.mate > 0 && best.mate <= 2;
  if (mateAvailable) {
    let mateMove = null;
    if (best.mate === 1) {
      mateMove = isMateMove(fenBefore, best.move) ? best.move : mateInOne(new Chess(fenBefore));
    } else if (forcesMateInTwo(fenBefore, best.move)) {
      mateMove = best.move;
    }
    const kept = mine.mateIn !== null && mine.mateIn <= best.mate;
    if (mateMove && !kept) {
      return { type: "mate", ...withBetter(mateMove, bestScore, bestOutcome), points: 100, mateIn: best.mate };
    }
  }

  // (b) Missed a free capture (found above; never when the better move is a mate in one or two)
  if (materialFinding) return materialFinding;

  // (d) Broke an opening principle (the first confirmed break of each rule)
  for (const cand of openings.filter((o) => o.ply === ply && !confirmedRules.has(o.rule))) {
    const ctx = ruleContext(game.startFen, game.moves, c, ply);
    let alt = null;
    for (const l of lines) {
      if (keepsRule(cand.rule, fenBefore, l.move, ctx)) {
        alt = { move: l.move, score: lineScore(l), pv: l.pv };
        break;
      }
    }
    if (!alt) {
      for (const m of ruleKeepingMoves(cand.rule, fenBefore)) {
        const e = await evaluateMove(engine, fenBefore, m, [], ANALYSIS.movetimeMs);
        if (!alt || e.score > alt.score) alt = { move: m, score: e.score, pv: e.pv };
      }
    }
    if (alt && alt.score - mine.score >= ANALYSIS.openingCp) {
      confirmedRules.add(cand.rule);
      return { type: "opening", ...withBetter(alt.move, alt.score, lineOutcome(fenBefore, alt.pv ?? [alt.move], c)), points: 0, rule: cand.rule };
    }
  }
  return null;
}

// True when a mate moment's better move is proved by plain code: a mate in one for mateIn 1, and
// for mateIn 2 a move after which every reply allows a mate in one (Phase 2e: the words say so).
export function provedMate(m) {
  if (m.mateIn === 1) return isMateMove(m.fenBefore, m.better);
  return m.mateIn === 2 && forcesMateInTwo(m.fenBefore, m.better);
}

export function isMateMove(fen, uci) {
  const chess = new Chess(fen);
  try {
    chess.move(moveOf(uci));
  } catch {
    return false;
  }
  return chess.isCheckmate();
}

// ---- Choosing what to show ----

const typeRank = (t) => TYPES.indexOf(t);

// At most three moments: teaching priority, then material at stake, then the earliest move.
export function chooseMoments(findings) {
  return [...findings]
    .sort((x, y) => typeRank(x.type) - typeRank(y.type) || y.points - x.points || x.ply - y.ply)
    .slice(0, 3);
}

// The mistake type found most often in the whole game (priority breaks ties), or null.
export function chooseLesson(findings) {
  let bestType = null;
  let bestCount = 0;
  for (const type of TYPES) {
    const count = findings.filter((f) => f.type === type).length;
    if (count > bestCount) {
      bestType = type;
      bestCount = count;
    }
  }
  return bestType;
}

// One positive point for a game with no mistakes found: the first that is true.
export function positivePoint(game) {
  const c = game.colour[0];
  const chess = new Chess(game.startFen);
  const startBalance = materialBalance(chess, c);
  let n = 0;
  let castled = false;
  let developedBy10 = false;
  for (const uci of game.moves) {
    const mine = chess.turn() === c;
    const move = chess.move(moveOf(uci));
    if (mine) {
      n++;
      if (n <= 10 && isCastle(move)) castled = true;
      if (n <= 10 && game.startFen === START_FEN && minorsAtHome(chess, c) === 0) developedBy10 = true;
    }
  }
  if (castled) return "castled";
  if (developedBy10) return "developed";
  if (materialBalance(chess, c) > startBalance) return "wonMaterial";
  return "safe";
}

// Builds the saved review for a finished game. result: the game's result ({ winner, reason }).
export function buildReview(game, findings, result) {
  const playerMoves = countPlayerMoves(game);
  const moments = chooseMoments(findings);
  return {
    version: REVIEW_VERSION,
    game: fingerprint(game.startFen, game.moves),
    noMoves: playerMoves === 0,
    lost: Boolean(result && result.winner && result.winner !== game.colour),
    lesson: chooseLesson(findings),
    counts: Object.fromEntries(TYPES.map((t) => [t, findings.filter((f) => f.type === t).length])),
    positive: findings.length === 0 ? positivePoint(game) : null,
    moments: moments.map(slimMoment),
  };
}

function countPlayerMoves(game) {
  const chess = new Chess(game.startFen);
  let n = 0;
  for (const uci of game.moves) {
    if (chess.turn() === game.colour[0]) n++;
    chess.move(moveOf(uci));
  }
  return n;
}

const MOMENT_FIELDS = {
  common: ["type", "ply", "moveNumber", "fenBefore", "played", "playedPiece", "better", "betterPiece", "betterScore", "betterOutcome", "points"],
  unprotected: ["lostSquare", "lostPiece", "attacker", "attackerSquare", "free", "forPieces"],
  capture: ["captured", "free"],
  mate: ["mateIn"],
  opening: ["rule"],
};

function slimMoment(f) {
  const out = {};
  for (const key of [...MOMENT_FIELDS.common, ...MOMENT_FIELDS[f.type]]) out[key] = f[key];
  return out;
}

// ---- Words (all from review-text.js) ----

const name = (letter) => PIECE_NAME[letter];

// "a rook and two pawns": each kind of piece once, with how many, from the templates.
function piecesInWords(letters) {
  const kinds = [...new Set(letters)];
  return kinds.map((p) => {
    const n = letters.filter((x) => x === p).length;
    return n === 1 ? fill(MOMENT.forOne, { piece: name(p) }) : fill(MOMENT.forSeveral, { count: COUNT_WORD[n] ?? n, pieces: PIECE_PLURAL[p] });
  }).join(MOMENT.forJoin);
}

// { name, text, positive } for the lesson step.
export function lessonWords(review) {
  if (review.lesson) return { name: LESSONS[review.lesson].name, text: LESSONS[review.lesson].text, positive: null };
  const base = review.lost ? NO_MISTAKES_LOST : NO_MISTAKES;
  return { name: base.name, text: base.text, positive: POSITIVE[review.positive] };
}

// What a mating move takes and becomes, worked out by playing it on the position.
function mateMoveFacts(fen, uci) {
  const chess = new Chess(fen);
  const mv = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  const enPassant = mv.flags.includes("e");
  const castle = mv.flags.includes("k") || mv.flags.includes("q");
  return { captured: mv.captured ?? null, promo: mv.promotion ?? null, enPassant, castle, square: enPassant ? `${mv.to[0]}${mv.from[1]}` : null };
}

// The sentences for one moment, filled with its real pieces and squares.
export function momentSentences(m) {
  const values = {
    playedPiece: name(m.playedPiece), playedFrom: m.played.slice(0, 2), playedTo: m.played.slice(2, 4),
    betterPiece: name(m.betterPiece), betterFrom: m.better.slice(0, 2), betterTo: m.better.slice(2, 4),
    moveNumber: m.moveNumber,
  };
  const out = [fill(MOMENT.played, values)];
  if (m.type === "unprotected") {
    const v = { ...values, lostPiece: name(m.lostPiece), lostSquare: m.lostSquare, attacker: name(m.attacker), attackerSquare: m.attackerSquare, forWhat: piecesInWords(m.forPieces) };
    const template = m.free ? MOMENT.unprotectedFree : m.forPieces.length ? MOMENT.unprotectedTrade : MOMENT.unprotectedPlain;
    out.push(fill(template, v), fill(MOMENT.better, values));
  } else if (m.type === "capture") {
    out.push(fill(m.free ? MOMENT.captureFree : MOMENT.captureTrade, { ...values, captured: name(m.captured) }));
  } else if (m.type === "mate") {
    // a first move that promotes names the new piece (after the Phase 2e fresh review); Phase 2g: one
    // that takes names what it takes, en passant included, and castling says so (after the Phase 2g
    // fresh review), in mate in one and in two. The facts come
    // from playing the better move on the position (plain code), never from the engine.
    const f = mateMoveFacts(m.fenBefore, m.better);
    const kind = f.castle ? "Castle" : f.enPassant ? "EnPassant" : f.promo && f.captured ? "CapturePromote" : f.promo ? "Promote" : f.captured ? "Capture" : "";
    const template = MOMENT[`mate${m.mateIn === 1 ? 1 : 2}${kind}`];
    out.push(fill(template, { ...values, promo: f.promo ? name(f.promo) : "", captured: f.captured ? name(f.captured) : "", square: f.square ?? "" }));
  } else {
    out.push(fill(MOMENT[m.rule], values), fill(MOMENT.better, values));
  }
  return out;
}

// ---- Try again ----

// True when the player's try counts as right for this moment (rules agreed at the clarify gate).
// ctx: the opening-rule context for the moment's move (ruleContext in patterns.js), needed
// only for opening moments.
export async function judgeTry({ engine, moment, uci, ctx }) {
  if (uci === moment.better) return true;
  const chess = new Chess(moment.fenBefore);
  const move = chess.moves({ verbose: true }).find((m) => uciOf(m) === uci);
  if (!move) return false;
  if (moment.type === "mate") {
    if (isMateMove(moment.fenBefore, uci)) return true;
    const e = await evaluateMove(engine, moment.fenBefore, uci, [], ANALYSIS.tryMovetimeMs);
    return e.mateIn !== null && e.mateIn <= moment.mateIn;
  }
  if (uci === moment.played) return false;
  const c = chess.turn();
  if (moment.type === "opening") {
    if (!ctx || !keepsRule(moment.rule, moment.fenBefore, uci, ctx)) return false;
    const e = await evaluateMove(engine, moment.fenBefore, uci, [], ANALYSIS.tryMovetimeMs);
    return e.score >= moment.betterScore - ANALYSIS.tryOpeningCp;
  }
  const e = await evaluateMove(engine, moment.fenBefore, uci, [], ANALYSIS.tryMovetimeMs);
  const outcome = lineOutcome(moment.fenBefore, e.pv, c);
  // The better move's material outcome is looked at again with the same search, and the lower of
  // the two counts: a short search's line can count a pawn or two too many either way.
  const betterNow = await evaluateMove(engine, moment.fenBefore, moment.better, [], ANALYSIS.tryMovetimeMs);
  const betterOutcome = Math.min(moment.betterOutcome, lineOutcome(moment.fenBefore, betterNow.pv, c));
  return outcome >= betterOutcome - ANALYSIS.tryPointsSlack && e.score >= moment.betterScore - ANALYSIS.tryCp;
}

// ---- Checking saved data ----

const SQUARE = /^[a-h][1-8]$/;
const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const PIECE = /^[pnbrqk]$/;
const isInt = (x) => Number.isInteger(x);

export function validMoment(m) {
  if (!m || typeof m !== "object" || !TYPES.includes(m.type)) return false;
  const keys = [...MOMENT_FIELDS.common, ...MOMENT_FIELDS[m.type]];
  if (Object.keys(m).length !== keys.length || !keys.every((k) => Object.hasOwn(m, k))) return false;
  if (!isInt(m.ply) || m.ply < 0 || !isInt(m.moveNumber) || m.moveNumber < 1) return false;
  if (!UCI.test(m.played) || !UCI.test(m.better) || !PIECE.test(m.playedPiece) || !PIECE.test(m.betterPiece)) return false;
  if (!isInt(m.betterScore) || !isInt(m.betterOutcome) || !isInt(m.points)) return false;
  if (typeof m.fenBefore !== "string") return false;
  let chess;
  try {
    chess = new Chess(m.fenBefore);
  } catch {
    return false;
  }
  const legal = new Set(chess.moves({ verbose: true }).map(uciOf));
  if (!legal.has(m.played) || !legal.has(m.better)) return false;
  if (chess.get(m.played.slice(0, 2))?.type !== m.playedPiece || chess.get(m.better.slice(0, 2))?.type !== m.betterPiece) return false;
  if (m.type === "unprotected") {
    return SQUARE.test(m.lostSquare) && SQUARE.test(m.attackerSquare) && PIECE.test(m.lostPiece) && PIECE.test(m.attacker)
      && typeof m.free === "boolean" && Array.isArray(m.forPieces) && m.forPieces.length <= 8
      && m.forPieces.every((p) => typeof p === "string" && PIECE.test(p)) && !(m.free && m.forPieces.length > 0);
  }
  if (m.type === "capture") return PIECE.test(m.captured) && typeof m.free === "boolean";
  if (m.type === "mate") return m.mateIn === 1 || m.mateIn === 2;
  return RULES.includes(m.rule);
}

// Returns the review if it is a well-formed review of exactly this game, otherwise null.
export function validReview(data, expectedFingerprint) {
  if (!data || typeof data !== "object" || data.version !== REVIEW_VERSION) return null;
  if (data.game !== expectedFingerprint) return null;
  if (typeof data.noMoves !== "boolean" || typeof data.lost !== "boolean") return null;
  if (data.lesson !== null && !TYPES.includes(data.lesson)) return null;
  if (data.positive !== null && !Object.hasOwn(POSITIVE, data.positive)) return null;
  if (data.lesson === null && data.positive === null) return null;
  if (!data.counts || typeof data.counts !== "object" || !TYPES.every((t) => isInt(data.counts[t]) && data.counts[t] >= 0)) return null;
  if (!Array.isArray(data.moments) || data.moments.length > 3 || !data.moments.every(validMoment)) return null;
  // Phase 2e: a mate moment's words are only said when plain code proves its better move
  if (!data.moments.every((m) => m.type !== "mate" || provedMate(m))) return null;
  if ((data.lesson === null) !== (data.moments.length === 0)) return null;
  return data;
}
