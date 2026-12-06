// Picks the Phase 2b coach fixtures and writes test/fixtures/coach.json.
//  danger: positions derived from the Phase 2a pattern fixtures (test/fixtures/patterns.json,
//    from the Lichess puzzle database, CC0): the position after a confirmed lost-piece move with
//    the side to move passed back to its player (so that piece is in danger), and the free-capture
//    positions passed to the other side. A candidate is kept only when the coach's turn check
//    gives a danger hint AND a long (2 s) search confirms it (scripts/coach-deep.mjs).
//  opening, nothing, unconfirmed, nudge: hand-built candidates, each checked the same way.
// Usage (from the repo root): node scripts/pick-coach-fixtures.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { Chess } from "../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { createNodeEngine } from "../test/engine/node-engine.mjs";
import { cachedEngine, turnCheck, isNewCapture } from "../public/js/coach.js";
import { freeCaptures, loosePieces, moveOf, passPosition } from "../public/js/patterns.js";
import { START_FEN } from "../public/js/game.js";
import { deepChecker } from "./coach-deep.mjs";

const patterns = JSON.parse(readFileSync(new URL("../test/fixtures/patterns.json", import.meta.url), "utf8"));
const engine = await createNodeEngine();
const deep = deepChecker(engine, 2000);
const colourOf = (fen) => (new Chess(fen).turn() === "w" ? "white" : "black");
const check = (startFen, moves, colour) => turnCheck({ engine: cachedEngine(engine), startFen, moves, colour });
const log = [];

// ---- danger ----
const candidates = [];
for (const p of patterns.positives) {
  if (p.type === "unprotected") {
    const c = new Chess(p.fen);
    c.move(moveOf(p.played));
    const pass = passPosition(c.fen());
    if (pass) candidates.push({ fen: pass, from: `${p.id} after ${p.played}, passed back`, url: p.url });
  }
  if (p.type === "capture") {
    const pass = passPosition(p.fen);
    if (pass) candidates.push({ fen: pass, from: `${p.id}, passed to the other side`, url: p.url });
  }
}
const danger = [];
for (const cand of candidates) {
  const facts = await check(cand.fen, [], colourOf(cand.fen));
  const h = facts?.hint;
  if (h?.kind !== "danger") {
    log.push(`danger candidate ${cand.from}: the coach gives ${h?.kind} (not kept)`);
    continue;
  }
  const d = await deep.danger(cand.fen, h);
  if (d.flags.length) {
    log.push(`danger candidate ${cand.from}: FLAGGED by the long search: ${d.flags.join("; ")} (not kept)`);
    continue;
  }
  danger.push({ fen: cand.fen, square: h.square, piece: h.piece, move: h.move, source: "derived from test/fixtures/patterns.json (Lichess puzzle database, CC0)", from: cand.from, url: cand.url });
  log.push(`danger ${cand.from}: kept (${h.piece} on ${h.square}, move ${h.move})`);
}

// ---- opening reminders ----
const OPENING_CANDIDATES = [
  { moves: [], colour: "white" },
  { moves: ["e2e4", "e7e5"], colour: "white" },
  { moves: ["d2d4", "d7d5"], colour: "white" },
  { moves: ["e2e4"], colour: "black" },
  { moves: ["d2d4"], colour: "black" },
  { moves: ["e2e4", "e7e5", "g1f3"], colour: "black" },
  { moves: ["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "g8f6", "d2d3", "f8c5"], colour: "white" },
  { moves: ["e2e4", "e7e5", "g1f3", "b8c6", "f1b5", "g8f6", "d2d3", "f8c5", "c2c3", "d7d6"], colour: "white" },
  { moves: ["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "f8c5", "c2c3", "g8f6", "d2d3", "d7d6"], colour: "white" },
  { moves: ["d2d4", "d7d5", "c2c4", "e7e6", "b1c3", "g8f6", "c1g5", "f8e7", "e2e3"], colour: "black" },
];
const opening = [];
for (const cand of OPENING_CANDIDATES) {
  const facts = await check(START_FEN, cand.moves, cand.colour);
  const h = facts?.hint;
  if (h?.kind !== "opening") {
    log.push(`opening candidate [${cand.moves.join(" ")}]: the coach gives ${h?.kind} (not kept)`);
    continue;
  }
  const d = await deep.opening(facts.fen, h);
  if (d.flags.length) {
    log.push(`opening candidate [${cand.moves.join(" ")}]: FLAGGED: ${d.flags.join("; ")} (not kept)`);
    continue;
  }
  opening.push({ ...cand, reminder: h.reminder, move: h.move, source: "hand-built" });
  log.push(`opening [${cand.moves.join(" ")}]: kept (${h.reminder}, ${h.move})`);
}

// ---- nothing to point out (not from the standard start, so no opening reminder) ----
const NOTHING_CANDIDATES = [
  { fen: "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1", why: "King and pawn against king: nothing to win and nothing in danger." },
  { fen: "r1bq1rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 7", why: "A quiet, balanced Italian position after castling." },
  { fen: "r2q1rk1/pp2bppp/2n1pn2/3p4/3P4/2NBPN2/PP3PPP/R2Q1RK1 b - - 0 10", why: "A quiet Queen's Gambit position with every piece guarded." },
  { fen: "8/5pk1/6p1/8/8/6P1/5PK1/8 w - - 0 40", why: "A pawn ending with nothing loose." },
];
const nothing = [];
for (const cand of NOTHING_CANDIDATES) {
  const facts = await check(cand.fen, [], colourOf(cand.fen));
  if (facts?.hint.kind !== "none") {
    log.push(`nothing candidate ${cand.fen}: the coach gives ${facts?.hint.kind} (not kept)`);
    continue;
  }
  nothing.push({ ...cand, source: "hand-built" });
  log.push(`nothing ${cand.fen}: kept`);
}

// ---- patterns plain code sees that the engine does not confirm ----
const after = (fen, ...m) => {
  const c = new Chess(fen);
  for (const x of m) c.move(moveOf(x));
  return c.fen();
};
const neg2 = after("r3k1n1/p4p2/2n5/4B2p/6P1/2R5/PP1QPP1P/4KBNR b Kq - 2 21", "a8d8");
const UNCONFIRMED_CANDIDATES = [
  {
    fen: "4r1k1/5ppp/8/3n4/8/8/5PPP/3R2K1 w - - 0 1", kind: "capture", square: "d5",
    why: "Plain code sees a free knight on d5, but Rxd5 allows Re1 checkmate on the back rank (Phase 2a negative).",
  },
  {
    fen: neg2.replace(" w ", " b "), kind: "danger", square: "c6",
    why: "If Black passed, plain code sees the knight on c6 lost to the rook, but Rxc6 loses the queen to Rxd2 (Phase 2a negative, side to move swapped).",
  },
];
const unconfirmed = [];
for (const cand of UNCONFIRMED_CANDIDATES) {
  const c = new Chess(cand.fen).turn();
  const plain = cand.kind === "capture"
    ? freeCaptures(cand.fen, 3, 3).some((f) => f.square === cand.square)
    : loosePieces(passPosition(cand.fen), c, 3).some((l) => l.square === cand.square);
  const facts = await check(cand.fen, [], colourOf(cand.fen));
  const claimed = facts?.hint.kind === cand.kind && (facts.hint.square === cand.square);
  if (!plain || claimed) {
    log.push(`unconfirmed candidate ${cand.fen}: plain ${plain}, coach ${facts?.hint.kind} (not kept)`);
    continue;
  }
  unconfirmed.push({ ...cand, source: "hand-built" });
  log.push(`unconfirmed ${cand.fen}: kept (coach gives ${facts?.hint.kind})`);
}

// ---- the nudge (the last move is the computer's) ----
const NUDGE_CANDIDATES = [
  { moves: ["e2e4", "e7e5", "g1f3", "d8g5"], colour: "white", nudge: true, why: "The computer's queen goes to g5, where the knight on f3 takes it for free." },
  { moves: ["e2e4", "g8f6", "b1c3", "f6g4"], colour: "white", nudge: true, why: "The computer's knight goes to g4, where the queen takes it for free." },
  { moves: ["d2d4", "e7e5", "c1g5"], colour: "black", nudge: true, why: "The computer's bishop goes to g5, where the queen on d8 takes it for free." },
  { moves: ["e2e4", "e7e5", "d1h5", "b8c6", "f1c4", "g8f6"], colour: "white", nudge: false, why: "Checkmate (Qxf7) is there: the hint is the mate, so no nudge." },
  { moves: ["e2e4", "g8f6", "b1c3", "f6g4", "a2a3", "a7a6"], colour: "white", nudge: false, why: "The knight on g4 was already free before the computer's last move: it did not just leave it." },
];
const nudge = [];
for (const cand of NUDGE_CANDIDATES) {
  const facts = await check(START_FEN, cand.moves, cand.colour);
  const c = new Chess(START_FEN);
  for (const m of cand.moves.slice(0, -1)) c.move(moveOf(m));
  const isNew = facts?.capture ? isNewCapture(c.fen(), facts.capture) : false;
  const would = facts?.hint.kind === "capture" && isNew;
  if (would !== cand.nudge) {
    log.push(`nudge candidate [${cand.moves.join(" ")}]: expected ${cand.nudge}, the coach gives ${would} (not kept)`);
    continue;
  }
  if (would) {
    const d = await deep.capture(facts.fen, facts.capture.move ?? facts.hint.move);
    if (d.flags.length) {
      log.push(`nudge candidate [${cand.moves.join(" ")}]: FLAGGED: ${d.flags.join("; ")} (not kept)`);
      continue;
    }
  }
  nudge.push({ ...cand, source: "hand-built" });
  log.push(`nudge [${cand.moves.join(" ")}]: kept (${cand.nudge})`);
}

writeFileSync(new URL("../test/fixtures/coach.json", import.meta.url), `${JSON.stringify({ danger, opening, nothing, unconfirmed, nudge }, null, 1)}\n`);
console.log(log.join("\n"));
console.log(`danger ${danger.length}, opening ${opening.length}, nothing ${nothing.length}, unconfirmed ${unconfirmed.length}, nudge ${nudge.length}`);
engine.terminate?.();
process.exit(0);
