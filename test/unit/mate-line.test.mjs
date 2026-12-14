// Phase 2e: seeing the whole checkmate. The words of a mate in two are literally true, the
// computer's reply and its fallback, the checkmate shown, the first move the second half uses, the
// checks on saved lessons and cards, and the house rules for the new words and code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { moveOf, uciOf } from "../../public/js/patterns.js";
import { ANALYSIS, fingerprint, momentSentences, provedMate, searchLevel, validReview } from "../../public/js/review.js";
import {
  answerMate, chooseDefence, fallbackReply, fenAfter, firstMoveFor, firstSentence, makeLine, mateAfter, mateSentence, matingMoves,
  replySentence, stepSentence, switchSentence,
} from "../../public/js/mate-line.js";
import { MATE_LINE } from "../../public/js/review-text.js";
import { cardFromMoment, prepareCard } from "../../public/js/practice.js";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const pub = (p) => read(`../../public/${p}`);
const NAME = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };

// Every mate-in-two position the tests know: the Phase 2a pattern fixtures (their first moves all
// give check), the 60 mate-in-two starter puzzles (all checks too) and hand-built quiet first moves.
const QUIET = [
  { fen: "k7/8/2K5/8/8/8/8/7R w - - 0 1", better: "c6b6", played: "h1h2" },
  { fen: "k7/8/2K5/8/8/8/8/7R w - - 0 1", better: "c6c7", played: "h1h2" },
];
function allPositions() {
  const patterns = JSON.parse(read("../fixtures/patterns.json")).positives.filter((x) => x.type === "mate" && x.mateIn === 2)
    .map((x) => ({ fen: x.fen, better: x.answer, played: x.played, from: `pattern ${x.id}` }));
  const puzzles = JSON.parse(pub("data/puzzles.json")).mate2.map((x) => {
    const moves = x.moves.split(" ");
    return { fen: fenAfter(x.fen, moves[0]), better: moves[1], played: null, from: `puzzle ${x.id}` };
  });
  return [...patterns, ...puzzles, ...QUIET.map((q, i) => ({ ...q, from: `quiet ${i}` }))];
}

// A mate moment as the lesson saves it.
function mateMoment(fen, better, played, mateIn = 2) {
  const chess = new Chess(fen);
  const p = played ?? chess.moves({ verbose: true }).map(uciOf).find((u) => u !== better);
  return {
    type: "mate", ply: 10, moveNumber: 6, fenBefore: fen, played: p, playedPiece: chess.get(p.slice(0, 2)).type, better,
    betterPiece: chess.get(better.slice(0, 2)).type, betterScore: 9998, betterOutcome: 0, points: 100, mateIn,
  };
}

// An independent count, written apart from patterns.js: after the first move it is not over, and
// after every legal reply some legal move gives checkmate.
function everyReplyAllowsMate(fen, first) {
  const chess = new Chess(fen);
  chess.move(moveOf(first));
  if (chess.isCheckmate() || chess.isDraw() || chess.moves().length === 0) return false;
  for (const reply of chess.moves()) {
    chess.move(reply);
    let mate = false;
    for (const m of chess.moves()) {
      chess.move(m);
      if (chess.isCheckmate()) mate = true;
      chess.undo();
      if (mate) break;
    }
    chess.undo();
    if (!mate) return false;
  }
  return true;
}

test("C1 mate line: every mate-in-two moment's words are literally true, with a checking and a quiet first move among them", () => {
  const positions = allPositions();
  assert.ok(positions.length >= 60);
  let checks = 0;
  let quiet = 0;
  for (const p of positions) {
    const m = mateMoment(p.fen, p.better, p.played);
    const words = momentSentences(m)[1];
    const piece = NAME[new Chess(p.fen).get(p.better.slice(0, 2)).type];
    // Phase 2g (owner's item 5, agreed at the clarify gate): a first move that takes says what it takes
    const taken = new Chess(p.fen).get(p.better.slice(2, 4));
    const move = taken ? `takes the ${NAME[taken.type]} on ${p.better.slice(2, 4)}` : `goes from ${p.better.slice(0, 2)} to ${p.better.slice(2, 4)}`;
    assert.equal(words, `After your ${piece} ${move}, whatever the computer replies, you can give checkmate on your next move.`, p.from);
    // what the words say: whatever the computer replies, a checkmate follows on the next move
    assert.ok(everyReplyAllowsMate(p.fen, p.better), `${p.from}: not every reply allows a mate`);
    assert.ok(provedMate(m), p.from);
    const after = new Chess(fenAfter(p.fen, p.better));
    if (after.inCheck()) checks++;
    else quiet++;
  }
  assert.ok(checks >= 1 && quiet >= 1, `${checks} checking, ${quiet} quiet`);
  // the old, vaguer words are gone
  assert.ok(!momentSentences(mateMoment(QUIET[0].fen, QUIET[0].better, QUIET[0].played)).join(" ").includes("would have led to"));
});

test("C1 mate line: the mate-in-one words stay, and are exact (the better move is checkmate)", () => {
  const fen = "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1";
  const m = mateMoment(fen, "a1a8", "g1f1", 1);
  assert.equal(momentSentences(m)[1], "Your rook could have moved from a1 to a8 and given checkmate at once.");
  assert.ok(provedMate(m));
});

test("C3 mate line: the fallback reply is the first legal reply in sorted UCI order after which a checkmate exists", () => {
  for (const p of allPositions()) {
    const after = fenAfter(p.fen, p.better);
    const sorted = new Chess(after).moves({ verbose: true }).map(uciOf).sort();
    const reply = fallbackReply(after);
    assert.equal(reply, sorted.find((u) => mateAfter(after, u)), p.from);
    assert.equal(reply, sorted[0], `${p.from}: after a proved first move every reply allows a mate`);
    assert.ok(matingMoves(fenAfter(after, reply)).length > 0, p.from);
  }
});

// A pretend engine that records what it is asked.
function recorder(answer) {
  const asked = [];
  return {
    asked,
    async newGame() {
      asked.push("new");
    },
    async search(fen, level) {
      asked.push(level);
      return typeof answer === "function" ? answer(fen) : answer;
    },
  };
}

test("C3 mate line: the reply is one node-limited search from a clean memory; a failed, stuck or wrong answer gives the fallback", async () => {
  const fen = "r1bq3r/pp1nbkp1/2p1p2p/8/2BP4/1PN3P1/P3QP1P/3R1RK1 w - - 0 20";
  const after = fenAfter(fen, "e2e6"); // Qxe6+: the king goes to e8 or f8
  const engine = recorder({ bestMove: "f7f8", lines: [{ multipv: 1, move: "f7f8" }] });
  assert.deepEqual(await chooseDefence(engine, after), { reply: "f7f8", by: "engine" });
  assert.deepEqual(engine.asked, ["new", searchLevel(1, ANALYSIS.defenceMs)]);
  assert.equal(ANALYSIS.defenceMs, 300);
  assert.equal(searchLevel(1, ANALYSIS.defenceMs).nodes, 180000);
  const fallback = { reply: "f7e8", by: "fallback" };
  assert.deepEqual(await chooseDefence(null, after), fallback, "the engine has failed");
  const broken = { newGame: async () => {}, search: async () => Promise.reject(new Error("stopped")) };
  assert.deepEqual(await chooseDefence(broken, after), fallback, "the engine stops answering or runs out of time");
  assert.deepEqual(await chooseDefence(recorder({ lines: [{ multipv: 1, move: "a1a2" }] }), after), fallback, "an illegal move is never used");
  assert.deepEqual(await chooseDefence(recorder({ lines: [] }), after), fallback, "no answer at all");
});

test("C3 mate line: an engine reply after which plain code finds no checkmate is never used", async () => {
  // a made-up position where one reply escapes: after Ra8+ the king takes or blocks
  const fen = "6k1/8/6K1/8/8/8/8/R7 b - - 0 1";
  const safe = "g8f8";
  assert.ok(new Chess(fen).moves({ verbose: true }).some((m) => uciOf(m) === safe));
  const r = await chooseDefence(recorder({ lines: [{ multipv: 1, move: safe }] }), fen);
  assert.deepEqual(r, { reply: "g8h8", by: "fallback" });
  assert.ok(mateAfter(fen, r.reply), "the reply used always leaves a checkmate");
});

test("C2 mate line: the checkmate shown is the first in sorted order that the board can enter; an underpromotion-only mate is shown at once", () => {
  const two = fenAfter(fenAfter("R1b3k1/4pp2/3p2p1/2pP3p/2P1PP2/2Q2B1P/5qPK/1r6 w - - 0 28", "a8c8"), "g8h7");
  assert.deepEqual(matingMoves(two), ["c3h8", "c8h8"]);
  assert.deepEqual(answerMate(two), { move: "c3h8", skip: false });
  // (after the Phase 2e fresh review: legal positions only)
  assert.deepEqual(answerMate("k7/2P5/1K6/8/8/8/8/8 w - - 0 1"), { move: "c7c8q", skip: false }, "a queen promotion before an underpromotion");
  assert.deepEqual(answerMate("rb6/kpP1N3/pp6/8/8/8/8/7K w - - 0 1"), { move: "e7c8", skip: false }, "a move the board can enter before a knight promotion sorted earlier");
  assert.deepEqual(answerMate("rb6/kpP5/pp6/8/8/8/8/7K w - - 0 1"), { move: "c7c8n", skip: true }, "only a knight promotion mates");
  assert.equal(answerMate("k7/8/2K5/8/8/8/8/7R w - - 0 1"), null, "no checkmate at all");
});

test("C2 mate line: the second half starts from the player's own right try only when plain code proves it, otherwise from the better move", () => {
  const fen = QUIET[0].fen;
  assert.deepEqual(firstMoveFor(fen, "c6b6", null), { first: "c6b6", switched: false }, "the answer was shown");
  assert.deepEqual(firstMoveFor(fen, "c6b6", "c6b6"), { first: "c6b6", switched: false });
  assert.deepEqual(firstMoveFor(fen, "c6b6", "c6c7"), { first: "c6c7", switched: false }, "another proved first move");
  assert.deepEqual(firstMoveFor(fen, "c6b6", "h1h2"), { first: "c6b6", switched: true }, "a try plain code cannot prove");
  assert.equal(switchSentence(fen, "c6b6"), "Here is how the checkmate goes after your king from c6 to b6.");
});

test("C4 mate line: one plain sentence for each step of the line, and the sentences for replies and mates", () => {
  const fen = "r1bq3r/pp1nbkp1/2p1p2p/8/2BP4/1PN3P1/P3QP1P/3R1RK1 w - - 0 20";
  const after = fenAfter(fen, "e2e6");
  const line = makeLine(fen, "e2e6", "f7f8", "e6f7");
  assert.equal(line.fens.length, 4);
  assert.ok(new Chess(line.fens[3]).isCheckmate());
  assert.equal(stepSentence(line, 1), "Your queen takes the pawn on e6. That is check.");
  assert.equal(stepSentence(line, 2), "The computer moves its king from f7 to f8.");
  assert.equal(stepSentence(line, 3), "Your queen moves from e6 to f7. That is checkmate.");
  assert.equal(firstSentence(QUIET[0].fen, "c6b6"), "You move your king from c6 to b6.", "a quiet move says nothing about check");
  assert.equal(makeLine(fen, "e2e6", "f7f8", "e6e7"), null, "a line that does not end in checkmate is never made");
  assert.equal(replySentence(after, "f7e8"), "The computer moves its king from f7 to e8.");
  const d8 = fenAfter("6k1/5ppp/r1p5/p1n1rP2/8/2P2N1P/2P3P1/3R2K1 w - - 0 22", "d1d8");
  assert.equal(replySentence(d8, "e5e8"), "The computer moves its rook from e5 to e8.");
  assert.equal(mateSentence(fenAfter(d8, "e5e8"), "d8e8"), "Your rook takes the rook on e8. That is checkmate.");
  assert.equal(mateSentence("rb6/kpP5/pp6/8/8/8/8/7K w - - 0 1", "c7c8n"), "Your pawn moves from c7 to c8 and becomes a knight. That is checkmate.");
  assert.equal(mateSentence("n6k/1P4pp/8/8/8/8/8/K5R1 w - - 0 1", "b7a8q"), "Your pawn takes the knight on a8 and becomes a queen. That is checkmate.");
  assert.equal(replySentence("r3k3/8/8/8/8/8/8/4K3 b q - 0 1", "e8c8"), "The computer castles, moving its king from e8 to c8.");
  assert.equal(replySentence("4k3/8/8/8/8/8/1p6/4K2R b - - 0 1", "b2b1q"), "The computer's pawn moves from b2 to b1 and becomes a queen.");
  assert.equal(replySentence("4k3/8/8/8/8/8/1p6/R3K3 b - - 0 1", "b2a1r"), "The computer's pawn takes your rook on a1 and becomes a rook.");
  assert.equal(replySentence("4k3/8/8/8/8/8/8/R3K3 b - - 0 1", "e8d7"), "The computer moves its king from e8 to d7.");
  assert.equal(replySentence("4k3/8/8/8/8/8/3r4/3QK3 b - - 0 1", "d2d1"), "The computer's rook takes your queen on d1.");
});

test("C3 mate line: a saved lesson whose mate the plain code does not prove is thrown away; a proved one is kept", () => {
  const moves = ["e2e4", "e7e5"];
  const start = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  const review = (moment) => ({
    version: 1, game: fingerprint(start, moves), noMoves: false, lost: false, lesson: "mate",
    counts: { unprotected: 0, capture: 0, mate: 1, opening: 0 }, positive: null, moments: [moment],
  });
  const good = mateMoment(QUIET[0].fen, "c6b6", "h1h2");
  assert.ok(validReview(review(good), fingerprint(start, moves)));
  const unproved = { ...good, better: "h1h7", betterPiece: "r" }; // legal, but no forced mate
  assert.equal(validReview(review(unproved), fingerprint(start, moves)), null);
  const notMate = { ...mateMoment("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", "a1a7", "g1f1", 1) };
  assert.equal(validReview(review(notMate), fingerprint(start, moves)), null, "a mate in one that is not mate");
});

test("C5 mate line: a mate card whose mate the plain code does not prove is dropped when it would be shown", async () => {
  const good = cardFromMoment(mateMoment(QUIET[0].fen, "c6b6", "h1h2"), "2026-12-06");
  assert.deepEqual(await prepareCard({ engine: null, card: good, engineOk: false }), { drop: false, moment: good.m });
  const bad = { ...good, m: { ...good.m, better: "h1h7", betterPiece: "r" } };
  assert.deepEqual(await prepareCard({ engine: null, card: bad, engineOk: false }), { drop: true, moment: null });
});

// ---- the words and the code (house style, one templates file) ----

const BANNED = [/chess\s*\.?\s*com/i, /chesscom/i, /puzzle\s+rush/i, /puzzle\s+battle/i, /game\s+review/i, /daily\s+puzzle/i, /\binsights?\b/i];

test("C7 mate line: the new words are in the templates file, in the house style, with no banned names", () => {
  const strings = Object.values(MATE_LINE);
  assert.ok(strings.length >= 20);
  for (const s of strings) {
    assert.ok(!s.includes("—") && !s.includes("–"), `dash in: ${s}`);
    assert.ok(!/\bcolor|\bcenter|\bdefense\b/i.test(s), `US spelling in: ${s}`);
    for (const pattern of BANNED) assert.ok(!pattern.test(s), `banned name in: ${s}`);
    for (const sentence of s.split(/(?<=[.!?])\s+/)) assert.ok(sentence.split(/\s+/).length <= 25, `long sentence: ${sentence}`);
    assert.ok(!/\bbest\b|\bonly\b/i.test(s), `the reply is never called the best or the only one: ${s}`);
  }
});

test("C7 mate line: the new code holds no words of its own and sets text with textContent only", () => {
  for (const file of ["js/mate-line.js", "js/mate-line-screen.js"]) {
    const code = pub(file).replace(/^\s*(import|\/\/|\*).*$/gm, "");
    const literals = code.match(/(["'`])(?:\\.|(?!\1)[^\\\n])*\1/g) ?? [];
    const wordy = literals.filter((l) => /[A-Za-z]{2,}\s+[A-Za-z]{2,}/.test(l));
    assert.deepEqual(wordy, [], `${file} has text that belongs in review-text.js`);
    assert.ok(!/\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML|document\.write|createContextualFragment/.test(pub(file)), `${file} writes HTML`);
  }
  const html = pub("index.html");
  for (const id of ["show-line", "practice-show-line"]) {
    const m = html.match(new RegExp(`<button [^>]*id="${id}"[^>]*>([^<]*)<`));
    assert.ok(m, id);
    assert.equal(m[1].trim(), "", `#${id} starts empty and is filled from the templates`);
  }
});

// ---- after the Phase 2e fresh review ----

// A position is legal for these tests: the side not to move is not in check.
function legal(fen) {
  const parts = fen.split(" ");
  parts[1] = parts[1] === "w" ? "b" : "w";
  parts[3] = "-";
  return !new Chess(parts.join(" ")).inCheck();
}

test("C2 mate line review: every position the word and answer tests use is legal", () => {
  for (const fen of ["k7/2P5/1K6/8/8/8/8/8 w - - 0 1", "rb6/kpP1N3/pp6/8/8/8/8/7K w - - 0 1", "rb6/kpP5/pp6/8/8/8/8/7K w - - 0 1", "k7/8/2K5/8/8/8/8/7R w - - 0 1",
    "5k2/4R1R1/8/8/8/8/8/4K2R w K - 0 1", "4k3/8/8/8/2pP4/8/8/4K3 b - d3 0 1", "4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1", "2k5/4P3/8/8/8/8/8/4K3 w - - 0 1",
    "3rk3/4P3/8/8/8/8/8/4K3 w - - 0 1", "4k2r/8/8/8/8/8/8/4K3 b k - 0 1", "4k3/8/8/8/8/8/3r4/3QK3 b - - 0 1", "n6k/1P4pp/8/8/8/8/8/K5R1 w - - 0 1"]) {
    assert.ok(legal(fen), fen);
  }
  assert.equal(legal("3k4/2PR4/3K4/8/8/8/8/8 w - - 0 1"), false, "the old position had Black in check with White to move");
});

test("C4 S2 mate line review: en passant is named plainly and exactly in a reply, a checkmate, a first move and the switch line", () => {
  // Black's c4 pawn takes White's d4 pawn, landing on d3
  const black = "4k3/8/8/8/2pP4/8/8/4K3 b - d3 0 1";
  assert.equal(replySentence(black, "c4d3"), "The computer's pawn takes your pawn on d4 en passant and lands on d3.");
  // White's e5 pawn takes Black's d5 pawn, landing on d6
  const white = "4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1";
  assert.equal(firstSentence(white, "e5d6"), "Your pawn takes the pawn on d5 en passant and lands on d6.");
  assert.equal(mateSentence(white, "e5d6"), "Your pawn takes the pawn on d5 en passant and lands on d6. That is checkmate.");
  assert.equal(switchSentence(white, "e5d6"), "Here is how the checkmate goes after your pawn takes the pawn on d5 en passant and lands on d6.");
  // the same term as the checklist's capture sentence (Phase 2d)
  assert.ok(MATE_LINE.replyEnPassant.includes("en passant"));
});

test("C4 S3 mate line review: the player's castling, captures and promotions have their own words, and so does a castling checkmate", () => {
  const castleMate = "5k2/4R1R1/8/8/8/8/8/4K2R w K - 0 1";
  assert.ok(new Chess(fenAfter(castleMate, "e1g1")).isCheckmate(), "castling is checkmate here");
  assert.ok(matingMoves(castleMate).includes("e1g1"));
  assert.equal(mateSentence(castleMate, "e1g1"), "You castle, moving your king from e1 to g1. That is checkmate.");
  assert.equal(firstSentence(castleMate, "e1g1"), "You castle, moving your king from e1 to g1. That is check.");
  assert.equal(switchSentence(castleMate, "e1g1"), "Here is how the checkmate goes after you castle, moving your king from e1 to g1.");
  const fen = "r1bq3r/pp1nbkp1/2p1p2p/8/2BP4/1PN3P1/P3QP1P/3R1RK1 w - - 0 20";
  assert.equal(firstSentence(fen, "e2e6"), "Your queen takes the pawn on e6. That is check.");
  assert.equal(switchSentence(fen, "e2e6"), "Here is how the checkmate goes after your queen takes the pawn on e6.");
  const promote = "2k5/4P3/8/8/8/8/8/4K3 w - - 0 1";
  assert.equal(firstSentence(promote, "e7e8q"), "Your pawn moves from e7 to e8 and becomes a queen. That is check.");
  assert.equal(firstSentence(promote, "e7e8n"), "Your pawn moves from e7 to e8 and becomes a knight.");
  assert.equal(switchSentence(promote, "e7e8q"), "Here is how the checkmate goes after your pawn moves from e7 to e8 and becomes a queen.");
  assert.equal(firstSentence("3rk3/4P3/8/8/8/8/8/4K3 w - - 0 1", "e7d8q"), "Your pawn takes the rook on d8 and becomes a queen. That is check.");
  assert.equal(switchSentence("3rk3/4P3/8/8/8/8/8/4K3 w - - 0 1", "e7d8q"), "Here is how the checkmate goes after your pawn takes the rook on d8 and becomes a queen.");
  assert.equal(replySentence("4k2r/8/8/8/8/8/8/4K3 b k - 0 1", "e8g8"), "The computer castles, moving its king from e8 to g8.");
  for (const f of [castleMate, fen, promote, "3rk3/4P3/8/8/8/8/8/4K3 w - - 0 1", "4k2r/8/8/8/8/8/8/4K3 b k - 0 1"]) assert.ok(legal(f), f);
});

test("C1 S3 mate line review: a mate-in-two moment whose first move promotes names the new piece", () => {
  // a made-up moment, only for its words (a legal position: White Ka1, Rg1, pawn b7; Black Kh8)
  const fen = "7k/1P6/8/8/8/8/8/K5R1 w - - 0 1";
  assert.ok(legal(fen));
  const m = mateMoment(fen, "b7b8q", "a1a2");
  assert.equal(momentSentences(m)[1], "After your pawn goes from b7 to b8 and becomes a queen, whatever the computer replies, you can give checkmate on your next move.");
  const plain = mateMoment(QUIET[0].fen, "c6b6", "h1h2");
  assert.ok(!momentSentences(plain)[1].includes("becomes"));
});

test("C7 N4 mate line review: one verb for a promotion everywhere: becomes", () => {
  for (const s of Object.values(MATE_LINE)) assert.ok(!/\bmakes? a\b/.test(s), s);
});
