// Fix round 4 truth check, adapted from the third reviewer's verify.mjs (/home/claude/rr2a3/rr).
// For every lesson finding in each game it re-checks the claim with long, time-limited searches
// (2 s by default) and FLAGS any finding whose sentence is not borne out:
//  all types: the better move must not be worse than the played move in a long search;
//  (a) lost piece: after the take, the long line must leave the player at least 3 points down,
//      the named "for ..." pieces must add up (piece value less them = points), "for free" must
//      mean nothing comes back, and the better move's long line must not lose the piece (unless that
//      line comes out ahead overall, for example by winning the queen first);
//  (b) missed capture: the long line for the capture must leave the player at least 3 points up,
//      and the played move must not have taken on the same square.
// Usage (from the repo root): node docs/phases/phase-2a-fix-4-truth-check.mjs [ms] [seed ...]
import { readFileSync } from "node:fs";
import { createNodeEngine } from "../../test/engine/node-engine.mjs";
import { analyseGame, lineScore, momentSentences } from "../../public/js/review.js";
import { VALUE, lineOutcome, moveOf, pieceTakenInLine } from "../../public/js/patterns.js";
import { START_FEN } from "../../public/js/game.js";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";

const MS = Number(process.argv[2] ?? 2000);
const only = process.argv.slice(3).map(Number);
const { games: allGames } = JSON.parse(readFileSync(new URL("./phase-2a-fix-4-games.json", import.meta.url), "utf8"));
const games = only.length ? allGames.filter((g) => only.includes(g.seed)) : allGames;
const engine = await createNodeEngine();
const deep = async (fen) => {
  await engine.newGame();
  const r = await engine.search(fen, { skillLevel: 20, multiPv: 1, movetimeMs: MS, withPv: true });
  return r.lines.find((l) => l.multipv === 1) ?? r.lines[0];
};
const after = (fen, ...ms) => { const c = new Chess(fen); for (const m of ms) c.move(moveOf(m)); return c; };
const evalMove = async (fen, uci) => {
  const c = after(fen, uci);
  if (c.isCheckmate()) return { score: 9999, pv: [uci] };
  if (c.isGameOver()) return { score: 0, pv: [uci] };
  const l = await deep(c.fen());
  return { score: -lineScore(l), pv: [uci, ...(l.pv ?? [l.move])] };
};

let total = 0;
const flagged = [];
for (const g of games) {
  const findings = await analyseGame({ engine, game: { startFen: START_FEN, moves: g.moves, colour: g.playerColour } });
  for (const f of findings) {
    total++;
    const sentence = momentSentences(f).join(" ");
    const flags = [];
    const notes = [];
    if (f.type !== "mate") {
      const c = new Chess(f.fenBefore).turn();
      const p = await evalMove(f.fenBefore, f.played);
      const b = await evalMove(f.fenBefore, f.better);
      if (b.score < p.score) flags.push(`better move rated worse in a long search (${b.score} < ${p.score})`);
      if (f.type === "unprotected") {
        const tk = after(f.fenBefore, f.played);
        const tm = tk.moves({ verbose: true }).find((m) => m.from === f.attackerSquare && m.to === f.lostSquare);
        if (!tm) flags.push("the named taker cannot take");
        else {
          tk.move(tm);
          const line = [f.played, tm.from + tm.to + (tm.promotion ?? "")];
          if (!tk.isGameOver()) { const d = await deep(tk.fen()); line.push(...(d.pv ?? [d.move])); }
          const net = -lineOutcome(f.fenBefore, line, c);
          if (net < 3) flags.push(`long take line loses only ${net} points`);
        }
        const named = f.forPieces.reduce((t, x) => t + VALUE[x], 0);
        if (f.forPieces.length && VALUE[f.lostPiece] - named !== f.points) flags.push(`"for ..." pieces do not add up (${VALUE[f.lostPiece]} - ${named} != ${f.points})`);
        if (f.free && f.forPieces.length) flags.push("says free but names pieces back");
        const startSq = f.played.slice(2, 4) === f.lostSquare ? f.played.slice(0, 2) : f.lostSquare;
        const t = pieceTakenInLine(f.fenBefore, b.pv, startSq, 10);
        // the piece being taken later in the better move's line only counts against the lesson if
        // that line does not come out ahead overall (it may win the queen first, for example)
        if (t && t.net >= 3 && lineOutcome(f.fenBefore, b.pv, c) <= 0) flags.push("the better move's long line loses the piece too");
        else if (t && t.net >= 3) notes.push("the better move's long line gives the piece up later, but comes out ahead overall");
      }
      if (f.type === "capture") {
        const out = lineOutcome(f.fenBefore, b.pv, c);
        if (out < 3) flags.push(`long line for the capture wins only ${out} points`);
        if (f.played.slice(2, 4) === f.better.slice(2, 4)) flags.push("the played move took on the same square");
      }
    }
    console.log(`${g.seed} m${f.moveNumber} [${f.type}] ${flags.length ? "FLAG " + flags.join("; ") : "ok"}${notes.length ? " (note: " + notes.join("; ") + ")" : ""} | ${sentence} (points ${f.points})`);
    if (flags.length) flagged.push(`${g.seed} m${f.moveNumber}`);
  }
}
console.log(`\n${total} findings checked in ${games.length} games; ${flagged.length} flagged${flagged.length ? ": " + flagged.join(", ") : ""}`);
process.exit(0);
