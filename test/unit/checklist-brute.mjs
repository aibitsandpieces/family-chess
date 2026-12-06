// An independent brute-force count of the checklist's facts, using only chess.js's own legal move
// generation (never the checklist's put-and-check method). Used by test/unit/checklist.test.mjs and
// docs/phases/phase-2d-checklist-truth.mjs. Not shipped.
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";

const FILES = "abcdefgh";
export const SQUARES = [];
for (let rank = 1; rank <= 8; rank++) for (const file of FILES) SQUARES.push(`${file}${rank}`);
const other = (c) => (c === "w" ? "b" : "w");
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const ORDER = { k: 0, q: 1, r: 2, b: 3, n: 4, p: 5 };
const idx = (sq) => (Number(sq[1]) - 1) * 8 + FILES.indexOf(sq[0]);

// The same placement with `turn` to move, no en passant and no castling.
function turned(fen, turn) {
  const f = fen.split(" ");
  return `${f[0]} ${turn} - - 0 1`;
}

// Can the piece on `from` take on `to` by a chess.js legal move, with its side to move? Whatever
// stands on `to` (unless it is that side's own king) is replaced by a knight of the other side.
export function canTake(fen, from, to) {
  if (from === to) return false;
  const c = new Chess(turned(fen, "w"), { skipValidation: true });
  const p = c.get(from);
  if (!p) return false;
  const there = c.get(to);
  if (there && there.type === "k" && there.color === p.color) return false;
  if (there) c.remove(to);
  c.put({ type: "n", color: other(p.color) }, to);
  const g = new Chess(turned(c.fen(), p.color), { skipValidation: true });
  return g.moves({ square: from, verbose: true }).some((m) => m.to === to);
}

const pieceOf = (fen, sq) => new Chess(turned(fen, "w"), { skipValidation: true }).get(sq);

export function bruteAttackers(fen, square, colour) {
  return SQUARES.filter((s) => {
    const p = pieceOf(fen, s);
    return p && p.color === colour && canTake(fen, s, square);
  });
}

export function bruteStep1(fen, movedSquares) {
  const lit = new Set();
  for (const m of movedSquares) for (const t of SQUARES) if (canTake(fen, m, t)) lit.add(t);
  return [...lit].sort((a, b) => idx(a) - idx(b));
}

export function bruteStep2(fen, colour) {
  const me = colour[0];
  const out = [];
  for (const sq of SQUARES) {
    const p = pieceOf(fen, sq);
    if (!p || p.color !== me || p.type === "k") continue;
    const attackers = bruteAttackers(fen, sq, other(me));
    if (!attackers.length) continue;
    const cheapest = [...attackers].sort((a, b) => VALUE[pieceOf(fen, a).type] - VALUE[pieceOf(fen, b).type]
      || ORDER[pieceOf(fen, a).type] - ORDER[pieceOf(fen, b).type] || idx(a) - idx(b))[0];
    const g = new Chess(turned(fen, other(me)), { skipValidation: true });
    g.move({ from: cheapest, to: sq, promotion: "q" });
    const after = g.fen();
    const defenders = new Set(new Chess(after, { skipValidation: true }).moves({ verbose: true }).filter((m) => m.to === sq && m.captured).map((m) => m.from));
    out.push({ square: sq, attackers: attackers.length, defenders: defenders.size });
  }
  return out.sort((a, b) => idx(a.square) - idx(b.square));
}

export function bruteStep3(fen) {
  const c = new Chess(fen);
  return c.moves({ verbose: true }).filter((m) => {
    c.move(m);
    const check = c.isCheck();
    c.undo();
    return check;
  }).map((m) => m.lan).sort();
}

// m.captured, not m.isCapture(): chess.js 1.4.0 flags an en passant capture as "e" only.
export function bruteStep4(fen) {
  return new Chess(fen).moves({ verbose: true }).filter((m) => m.captured).map((m) => {
    const after = new Chess(m.after);
    const takers = new Set(after.moves({ verbose: true }).filter((r) => r.to === m.to).map((r) => r.from));
    return { lan: m.lan, defenders: takers.size };
  }).sort((a, b) => (a.lan < b.lan ? -1 : 1));
}

export function bruteStep5(fen) {
  const out = [];
  for (const m of new Chess(fen).moves({ verbose: true })) {
    if (m.captured) continue; // (isCapture() is false for en passant in chess.js 1.4.0)
    const castle = m.isKingsideCastle() ? "h" : m.isQueensideCastle() ? "a" : null;
    const movers = castle ? [[m.from, m.to], [`${castle}${m.from[1]}`, `${castle === "h" ? "f" : "d"}${m.from[1]}`]] : [[m.from, m.to]];
    for (const [from, to] of movers) {
      const targets = SQUARES.filter((sq) => {
        const p = pieceOf(m.after, sq);
        return p && p.color !== m.color && p.type !== "k" && canTake(m.after, to, sq) && !canTake(fen, from, sq);
      });
      if (targets.length) out.push(`${m.lan}:${to}:${targets.join(",")}`);
    }
  }
  return out.sort();
}
