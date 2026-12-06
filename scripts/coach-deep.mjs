// Deep re-checks of what the coach says, with long time-limited searches (2 s by default),
// used by the coach fixture picker and the Phase 2b truth check. Each check returns
// { flags: [...], notes: [...] }: a flag means the claim is not borne out by the long search.
// Not shipped: the game itself never uses these.
import { Chess } from "../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { VALUE, forcesMateInTwo, isCastle, lineOutcome, loosePieces, moveOf, passPosition, pieceTakenInLine, uciOf } from "../public/js/patterns.js";
import { isMateMove, lineScore } from "../public/js/review.js";

export function deepChecker(engine, ms = 2000) {
  const deep = async (fen) => {
    await engine.newGame();
    const r = await engine.search(fen, { skillLevel: 20, multiPv: 1, movetimeMs: ms, withPv: true });
    return r.lines.find((l) => l.multipv === 1) ?? r.lines[0];
  };
  const after = (fen, ...moves) => {
    const c = new Chess(fen);
    for (const m of moves) c.move(moveOf(m));
    return c;
  };
  // A move's long score (side to move's view in fen) and its line.
  const evalMove = async (fen, uci) => {
    const c = after(fen, uci);
    if (c.isCheckmate()) return { score: 9999, pv: [uci] };
    if (c.isGameOver()) return { score: 0, pv: [uci] };
    const l = await deep(c.fen());
    return { score: -lineScore(l), pv: [uci, ...(l.pv ?? [l.move])] };
  };
  const bestOf = async (fen) => {
    const l = await deep(fen);
    return { move: l.move, score: lineScore(l), pv: l.pv ?? [l.move] };
  };

  // "One of your pieces is in danger" (the piece on hint.square), step 3's move keeps it.
  async function danger(fen, hint) {
    const flags = [];
    const notes = [];
    const c = new Chess(fen).turn();
    const pass = passPosition(fen);
    if (!pass) return { flags: ["no legal pass position"], notes };
    const opp = await bestOf(pass);
    // the long search's best line in the pass position takes the piece at once and leaves the
    // player 3 or more points down
    const firstTakes = new Chess(pass).moves({ verbose: true }).some((m) => uciOf(m) === opp.pv[0] && m.to === hint.square && m.captured);
    let lost = firstTakes && -lineOutcome(pass, opp.pv, c) >= 3;
    if (!lost) {
      const q = new Chess(pass);
      const takes = q.moves({ verbose: true }).filter((m) => m.to === hint.square && m.captured);
      for (const t of takes) {
        const e = await evalMove(pass, uciOf(t));
        if (e.score >= opp.score - 150 && -lineOutcome(pass, e.pv, c) >= 3) lost = true;
      }
    }
    if (!lost) flags.push(`the long search does not win the piece on ${hint.square} if the player passes`);
    const best = await bestOf(fen);
    const mine = await evalMove(fen, hint.move);
    if (mine.score < best.score - 200) flags.push(`the shown move is ${best.score - mine.score} cp below the long search's best (${best.move})`);
    const to = hint.move.slice(0, 2) === hint.square ? hint.move.slice(2, 4) : hint.square;
    const t = pieceTakenInLine(fen, mine.pv, hint.square, 10);
    if (t && t.net >= 3 && lineOutcome(fen, mine.pv, c) <= 0) flags.push("the shown move's long line loses the piece anyway");
    const afterMove = after(fen, hint.move);
    if (!afterMove.isGameOver() && loosePieces(afterMove.fen(), c, 3).some((l) => l.square === to) && lineOutcome(fen, mine.pv, c) <= 0) {
      notes.push("after the shown move the piece still stands where plain code says it can be won");
    }
    return { flags, notes };
  }

  // "There is a free piece you can take" (hint.move), or the nudge's capture.
  async function capture(fen, move) {
    const flags = [];
    const notes = [];
    const c = new Chess(fen).turn();
    const best = await bestOf(fen);
    // The long search's own best move, when it is the capture, needs no more checking: plain code
    // has already shown the exchange on that square wins 3 or more.
    if (best.move === move) return { flags, notes: ["the capture is the long search's best move"] };
    const e = await evalMove(fen, move);
    const out = lineOutcome(fen, e.pv, c);
    // The claim is a piece won for free. A long line may give a pawn back later for quick
    // development; that does not make the capture less free while the long search still rates the
    // player at least a minor piece (300 cp) up after it. Otherwise it is flagged.
    if (out < 3 && e.score < 300) flags.push(`the long line for the capture wins only ${out} points (${e.score} cp)`);
    else if (out < 3) notes.push(`the long line gives back material later (${out} points) but rates the player ${e.score} cp up`);
    // a capture that keeps the player decisively winning (1000 cp or more) is not a mistake, even
    // when the long search finds something stronger (a long mate, say)
    if (e.score < best.score - 200 && e.score < 1000) flags.push(`the capture is ${best.score - e.score} cp below the long search's best (${best.move})`);
    else if (e.score < best.score - 200) notes.push(`the long search finds something stronger (${best.move}), but the capture keeps the player ${e.score} cp up`);
    return { flags, notes };
  }

  // "You can give checkmate": plain code proves it, so only the proof is re-run.
  async function mate(fen, hint) {
    const ok = hint.mateIn === 1 ? isMateMove(fen, hint.move) : forcesMateInTwo(fen, hint.move);
    return { flags: ok ? [] : ["the mate is not proved by plain code"], notes: [] };
  }

  // An opening reminder: the move matches the reminder, and it is a good move.
  async function opening(fen, hint) {
    const flags = [];
    const m = new Chess(fen).moves({ verbose: true }).find((x) => uciOf(x) === hint.move);
    const kind = !m ? null : isCastle(m) ? "castle" : m.piece === "n" || m.piece === "b" ? "develop" : m.piece === "p" && "de".includes(m.from[0]) ? "centre" : null;
    if (kind !== hint.reminder) flags.push(`the move ${hint.move} does not match the reminder ${hint.reminder}`);
    const best = await bestOf(fen);
    // the long search's own best move needs no comparison (its two searches can disagree a little)
    if (best.move === hint.move) return { flags, notes: ["the move is the long search's best move"] };
    const e = await evalMove(fen, hint.move);
    if (e.score < best.score - 100) flags.push(`the shown move is ${best.score - e.score} cp below the long search's best (${best.move})`);
    return { flags, notes: [] };
  }

  // The warning's words: after the played move the named piece, on the named square, "can be
  // taken": the named taker can capture it, and plain code's exchange on that square wins the
  // opponent 3 or more. Whether the long search's line after that capture still leaves the player
  // 3 or more points down overall is reported as a note (the warning's trigger, the lesson's (a),
  // asks that of the engine's shorter line).
  async function warning(f) {
    const flags = [];
    const notes = [];
    const c = new Chess(f.fenBefore).turn();
    const tk = after(f.fenBefore, f.played);
    const piece = tk.get(f.lostSquare);
    if (!piece || piece.type !== f.lostPiece || piece.color !== c) flags.push("the named piece is not on the named square");
    const tm = tk.moves({ verbose: true }).find((m) => m.from === f.attackerSquare && m.to === f.lostSquare);
    if (!tm) flags.push("the named taker cannot take");
    else {
      tk.move(tm);
      const line = [f.played, uciOf(tm)];
      if (!tk.isGameOver()) {
        const d = await deep(tk.fen());
        line.push(...(d.pv ?? [d.move]));
      }
      const net = -lineOutcome(f.fenBefore, line, c);
      if (net < 3) notes.push(`the long take line leaves the player ${net} points down overall (the piece is taken, something comes back later)`);
      const plain = loosePieces(after(f.fenBefore, f.played).fen(), c, 3).some((l) => l.square === f.lostSquare);
      if (!plain) flags.push("plain code's exchange on the square does not win 3 points");
    }
    const p = await evalMove(f.fenBefore, f.played);
    const b = await evalMove(f.fenBefore, f.better);
    if (b.score < p.score) notes.push(`a long search rates the better move below the played move (${b.score} < ${p.score})`);
    return { flags, notes };
  }

  return { deep, evalMove, bestOf, danger, capture, mate, opening, warning };
}

export const pieceValue = (p) => VALUE[p];
