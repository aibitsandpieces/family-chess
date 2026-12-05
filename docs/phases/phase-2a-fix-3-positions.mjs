// Fix round 3: runs the second reviewer's positions through the lesson analysis N times.
// Usage (from the repo root): node docs/phases/phase-2a-fix-3-positions.mjs 3
import { createNodeEngine } from "../../test/engine/node-engine.mjs";
import { analyseGame, momentSentences } from "../../public/js/review.js";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
const e = await createNodeEngine();
const N = Number(process.argv[2] ?? 3);
export const CASES = [
  ["queen for rook and pawn", "r2qkb1r/1bpp1pp1/8/n3p1Bp/2pP2P1/8/PP2PPP1/RN1QKBNR b KQkq - 1 11", "h5g4"],
  ["taking would be a blunder", "r3k1n1/p4p2/2n5/4B2p/6P1/2R5/PP1QPP1P/4KBNR b Kq - 2 21", "a8d8"],
  ["better move allows mate", "r3k1n1/p4p2/8/7p/1n3BP1/2R5/PP1QPP1P/4KBNR b Kq - 0 20", "b4c6"],
  ["capture several moves deep", "1r1Bkb2/2pp1pp1/8/n6r/8/3QP3/Pp2BKb1/6R1 b - - 0 1", "b2b1b"],
];
for (const [name, fen, played] of CASES) {
  for (let i = 1; i <= N; i++) {
    const colour = new Chess(fen).turn() === "w" ? "white" : "black";
    const f = await analyseGame({ engine: e, game: { startFen: fen, moves: [played], colour } });
    console.log(`${name} run ${i}: ${f.length ? f.map((x) => `${x.type}: ${momentSentences(x).join(" ")}`).join(" | ") : "no finding"}`);
  }
}
process.exit(0);
