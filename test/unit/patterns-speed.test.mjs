// Phase 2b made the pattern finder's capture checks faster for the coach (only the attackers of
// a square are asked for their moves, and results are remembered by position). This proves the
// answers are exactly those of the Phase 2a code, on every position of the fixture games.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { START_FEN } from "../../public/js/game.js";
import { VALUE, captureSearch, freeCaptures, loosePieces } from "../../public/js/patterns.js";

// ---- The Phase 2a code, copied unchanged (the full move list every time) ----
const ORDER = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
function oldCheapestCaptureOn(chess, square) {
  let best = null;
  for (const m of chess.moves({ verbose: true })) {
    if (m.to !== square || !m.captured || m.flags.includes("e")) continue;
    if (m.promotion && m.promotion !== "q") continue;
    if (!best || ORDER[m.piece] < ORDER[best.piece]) best = m;
  }
  return best;
}
function oldExchangeGain(chess, square) {
  const capture = oldCheapestCaptureOn(chess, square);
  if (!capture) return 0;
  chess.move(capture);
  const reply = oldExchangeGain(chess, square);
  chess.undo();
  return Math.max(0, VALUE[capture.captured] - reply);
}
function oldLoosePieces(fen, colour, minGain = 3) {
  const chess = new Chess(fen);
  if (chess.turn() === colour) return [];
  const found = [];
  for (const row of chess.board()) {
    for (const sq of row) {
      if (!sq || sq.color !== colour || sq.type === "k") continue;
      const gain = oldExchangeGain(chess, sq.square);
      if (gain >= minGain) {
        const attacker = oldCheapestCaptureOn(chess, sq.square);
        found.push({ square: sq.square, piece: sq.type, gain, attacker: attacker.piece, attackerSquare: attacker.from });
      }
    }
  }
  return found.sort((x, y) => y.gain - x.gain || VALUE[y.piece] - VALUE[x.piece]);
}
function oldCaptureSearch(chess, depth = 2) {
  if (depth === 0) return 0;
  let best = 0;
  for (const m of chess.moves({ verbose: true })) {
    if (!m.captured) continue;
    if (m.promotion && m.promotion !== "q") continue;
    chess.move(m);
    const gain = VALUE[m.captured] + (m.promotion ? VALUE.q - VALUE.p : 0) - oldCaptureSearch(chess, depth - 1);
    chess.undo();
    if (gain > best) best = gain;
  }
  return best;
}
function oldFreeCaptures(fen, minValue = 3, minGain = 3) {
  const chess = new Chess(fen);
  const found = [];
  for (const m of chess.moves({ verbose: true })) {
    if (!m.captured || VALUE[m.captured] < minValue || (m.promotion && m.promotion !== "q")) continue;
    chess.move(m);
    const reply = oldExchangeGain(chess, m.to);
    chess.undo();
    const gain = VALUE[m.captured] - reply;
    if (gain >= minGain) found.push({ move: m.from + m.to + (m.promotion ?? ""), piece: m.piece, from: m.from, square: m.to, captured: m.captured, gain });
  }
  return found.sort((x, y) => y.gain - x.gain);
}

// Every position of the fixture games, plus the pattern fixtures and positions with en passant.
const read = (p) => JSON.parse(readFileSync(new URL(`../fixtures/${p}`, import.meta.url), "utf8"));
const fens = [];
for (const g of [...read("messy-games.json").games, { moves: read("game-40-moves.json").moves }]) {
  const c = new Chess(START_FEN);
  for (const m of g.moves) {
    c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
    fens.push(c.fen());
  }
}
const patterns = read("patterns.json");
for (const f of [...patterns.positives, ...patterns.negatives]) fens.push(f.fen);
fens.push("rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3", "4k3/8/8/2pP4/8/8/8/4K3 w - c6 0 2", "4k3/1P6/8/8/8/8/8/4K3 w - - 0 1");

test("C11 coach speed: the faster capture checks give exactly the Phase 2a answers on every fixture position", () => {
  assert.ok(fens.length > 700);
  for (const fen of fens) {
    for (const colour of ["w", "b"]) assert.deepEqual(loosePieces(fen, colour, 3), oldLoosePieces(fen, colour, 3), `loosePieces ${fen} ${colour}`);
    assert.equal(captureSearch(new Chess(fen)), oldCaptureSearch(new Chess(fen)), `captureSearch ${fen}`);
    assert.deepEqual(freeCaptures(fen, 3, 3), oldFreeCaptures(fen, 3, 3), `freeCaptures ${fen}`);
  }
  // and asking again (now remembered) gives the same, and a caller changing an answer changes nothing
  const fen = fens[40];
  const first = loosePieces(fen, "w", 1);
  first.push({ square: "a1" });
  assert.deepEqual(loosePieces(fen, "w", 1), oldLoosePieces(fen, "w", 1));
});
