// Phase 2d truth check of the "Before you move" checklist (agreed at the clarify gate): every step's
// facts, for every position of the nine messy fixture games (test/fixtures/messy-games.json) and of
// the games the Phase 2c truth check used (docs/phases/phase-2b-truth-games.json), for whichever side
// is to move, compared with an independent brute-force count from chess.js's own legal moves
// (test/unit/checklist-brute.mjs). Step 1 uses the move that led to the position.
// Run: node docs/phases/phase-2d-checklist-truth.mjs > docs/phases/phase-2d-checklist-truth.log
// The first run found 21 mismatches, all at en passant: the brute force used chess.js's isCapture(),
// which is false for an en passant capture in chess.js 1.4.0. The brute force now uses m.captured; the
// checklist itself was not changed. The log is the run after that fix.
import { readFileSync } from "node:fs";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { attackedPieces, captures, checkingMoves, theirMove, threats } from "../../public/js/checklist.js";
import { bruteStep1, bruteStep2, bruteStep3, bruteStep4, bruteStep5 } from "../../test/unit/checklist-brute.mjs";
import { factLines } from "../../public/js/checklist-screen.js";
import { CHECKLIST, PIECE_NAME, fill } from "../../public/js/review-text.js";

// After the fresh review (2026-12-07, N4): each promotion move is one sentence naming its choices.
// The choices are worked out here from chess.js alone (every legal promotion piece for a capture;
// only the pieces after which the side to move is in check for a check) and the sentence must say
// exactly those.
const ORDER = ["q", "r", "b", "n"];
const orList = (ps) => { const w = ps.map((p) => PIECE_NAME[p]); return w.length < 2 ? w.join("") : `${w.slice(0, -1).join(", ")} or ${w.at(-1)}`; };
function promotionSentences(fen) {
  const out = { checks: [], captures: [] };
  const moves = new Chess(fen).moves({ verbose: true }).filter((m) => m.promotion);
  const keys = [...new Set(moves.map((m) => m.from + m.to))];
  for (const k of keys) {
    const group = moves.filter((m) => m.from + m.to === k);
    const checking = group.filter((m) => new Chess(m.after).isCheck()).map((m) => m.promotion).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
    if (checking.length) out.checks.push(fill(CHECKLIST.facts.checkPromotion, { from: group[0].from, to: group[0].to, promotion: orList(checking) }));
    if (group[0].captured) {
      const takers = group.map((m) => new Set(new Chess(m.after).moves({ verbose: true }).filter((r) => r.to === m.to).map((r) => r.from)).size);
      if (takers.every((t) => t === takers[0])) {
        const n = takers[0];
        out.captures.push(fill(CHECKLIST.facts.capturePromotion, { from: group[0].from, to: group[0].to, captured: PIECE_NAME[group[0].captured], promotion: orList(group.map((m) => m.promotion).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b))), defenders: n === 0 ? CHECKLIST.pieces.none : n === 1 ? CHECKLIST.pieces.one : fill(CHECKLIST.pieces.many, { n }) }));
      } else out.captures.push("(differs)");
    }
  }
  return out;
}

const lan = (m) => `${m.from}${m.to}${m.promotion ?? ""}`;
const sortBy = (k) => (a, b) => (a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0);
const games = [
  ...JSON.parse(readFileSync(new URL("../../test/fixtures/messy-games.json", import.meta.url), "utf8")).games.map((g) => ({ ...g, from: "messy" })),
  ...JSON.parse(readFileSync(new URL("./phase-2b-truth-games.json", import.meta.url), "utf8")).games.map((g) => ({ ...g, from: "2b" })),
];

const totals = { positions: 0, facts: { move: 0, attacked: 0, checks: 0, captures: 0, threats: 0 }, special: { pinnedPositions: 0, enPassant: 0, promotions: 0, castling: 0, inCheck: 0 }, mismatches: [] };
const started = Date.now();

function compare(step, fen, mine, brute) {
  const a = JSON.stringify(mine);
  const b = JSON.stringify(brute);
  if (a !== b) totals.mismatches.push({ step, fen, mine: a, brute: b });
}

for (const g of games) {
  const chess = new Chess();
  for (const uci of g.moves) {
    const last = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    const fen = chess.fen();
    const colour = chess.turn() === "w" ? "white" : "black";
    totals.positions++;

    const m = theirMove(fen, last);
    compare("move", fen, m.attacks, bruteStep1(fen, m.movedSquares));
    totals.facts.move += m.attacks.length;
    if (m.castle) totals.special.castling++;

    const att = attackedPieces(fen, colour);
    const mine2 = att.items.map((i) => ({ square: i.square, attackers: i.attackers.length, defenders: i.defenders.length })).sort(sortBy("square"));
    compare("attacked", fen, mine2, bruteStep2(fen, colour).sort(sortBy("square")));
    totals.facts.attacked += att.items.length;
    if (att.check) totals.special.inCheck++;

    const chk = checkingMoves(fen);
    compare("checks", fen, chk.map(lan).sort(), bruteStep3(fen));
    totals.facts.checks += chk.length;

    const cap = captures(fen);
    compare("captures", fen, cap.map((c) => ({ lan: lan(c), defenders: c.defenders.length })).sort(sortBy("lan")), bruteStep4(fen));
    totals.facts.captures += cap.length;
    totals.special.enPassant += cap.filter((c) => c.enPassant).length;
    totals.special.promotions += [...chk, ...cap].filter((c) => c.promotion).length;

    const promo = promotionSentences(fen);
    if (promo.checks.length || promo.captures.length) {
      totals.special.promotionSentences = (totals.special.promotionSentences ?? 0) + promo.checks.length + promo.captures.length;
      const lines = [...factLines("checks", chk), ...factLines("captures", cap)];
      for (const want of [...promo.checks, ...promo.captures]) {
        if (want === "(differs)") totals.special.promotionDiffers = (totals.special.promotionDiffers ?? 0) + 1;
        else if (!lines.includes(want)) totals.mismatches.push({ step: "promotion sentence", fen, mine: JSON.stringify(lines), brute: want });
      }
    }

    const thr = threats(fen);
    const norm = (s) => { const [a, b, c] = s.split(":"); return `${a}:${b}:${c.split(",").sort().join(",")}`; };
    compare("threats", fen, thr.map((t) => norm(`${lan(t)}:${t.mover}:${t.targets.map((x) => x.square).join(",")}`)).sort(), bruteStep5(fen).map(norm).sort());
    totals.facts.threats += thr.length;

    // a position where the side to move has a piece that cannot legally move because of a pin
    const legal = new Set(new Chess(fen).moves({ verbose: true }).map((x) => x.from));
    const pseudo = new Chess(fen);
    if (pseudo.isCheck() === false) {
      const board = pseudo.board().flat().filter((p) => p && p.color === chess.turn() && p.type !== "k");
      if (board.some((p) => !legal.has(p.square) && pseudo["_moves"]({ legal: false, square: p.square }).length > 0)) totals.special.pinnedPositions++;
    }
  }
}

console.log(`Phase 2d checklist truth check, ${new Date().toISOString().slice(0, 10)}`);
console.log(`games: ${games.length} (${games.filter((g) => g.from === "messy").length} messy fixture games, ${games.filter((g) => g.from === "2b").length} truth games)`);
console.log(`positions: ${totals.positions}`);
console.log(`facts checked: step 1 squares lit ${totals.facts.move}, step 2 attacked pieces ${totals.facts.attacked}, step 3 checking moves ${totals.facts.checks}, step 4 captures ${totals.facts.captures}, step 5 threat moves ${totals.facts.threats}`);
console.log(`special cases met: positions with a pinned piece ${totals.special.pinnedPositions}, en passant captures ${totals.special.enPassant}, promotion moves ${totals.special.promotions}, computer castling moves ${totals.special.castling}, positions in check ${totals.special.inCheck}`);
console.log(`promotion sentences checked (N4, after the fresh review): ${totals.special.promotionSentences ?? 0}; promotion captures whose recapture count differs by piece: ${totals.special.promotionDiffers ?? 0}`);
console.log(`mismatches with the brute-force count: ${totals.mismatches.length}`);
for (const x of totals.mismatches.slice(0, 20)) console.log(JSON.stringify(x));
console.log(`time: ${Math.round((Date.now() - started) / 1000)} s`);
process.exitCode = totals.mismatches.length ? 1 : 0;
