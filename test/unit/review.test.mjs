import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { START_FEN } from "../../public/js/game.js";
import {
  ANALYSIS, analyseGame, buildReview, chooseLesson, chooseMoments, findAt, judgeTry, lessonWords, momentSentences, positivePoint, validReview, fingerprint, wonBack,
} from "../../public/js/review.js";
import { LESSONS, MOMENT, NO_MISTAKES, NO_MISTAKES_LOST, POSITIVE } from "../../public/js/review-text.js";
import { lineOutcome, openingCandidates, uciOf } from "../../public/js/patterns.js";

// A pretend engine: answers from a table of positions (by the first four FEN fields);
// any other position gets one dull line (its first legal move, score 0).
const key = (fen) => fen.split(" ").slice(0, 4).join(" ");
function fakeEngine(table = {}) {
  const searched = [];
  return {
    searched,
    async search(fen, level) {
      searched.push({ fen, level });
      assert.equal(level.withPv, true, "the analysis always asks for whole lines");
      assert.equal(level.depth, undefined, "never a fixed depth");
      const lines = table[key(fen)];
      if (lines) return { bestMove: lines[0].move, lines: lines.map((l, i) => ({ multipv: i + 1, pv: [l.move], ...l })) };
      const first = new Chess(fen).moves({ verbose: true })[0];
      return { bestMove: uciOf(first), lines: [{ multipv: 1, move: uciOf(first), cp: 0, pv: [uciOf(first)] }] };
    },
  };
}

function step(fen, played, opts = {}) {
  const chess = new Chess(fen);
  const legal = chess.moves({ verbose: true });
  return {
    game: { startFen: fen, moves: [played], colour: chess.turn() === "w" ? "white" : "black" },
    c: chess.turn(), ply: 0, moveNumber: 1, fenBefore: fen, played, legal, openings: [], confirmedRules: new Set(), ...opts,
  };
}
function after(fen, uci) {
  const chess = new Chess(fen);
  chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return chess.fen();
}

// (a) the knight on c3 goes to e4, where the d5 pawn takes it
const A_FEN = "4k3/7p/8/3p4/8/2N5/7P/4K3 w - - 0 1"; // pawns on h2 and h7 keep the material sufficient
const confirmA = {
  [key(A_FEN)]: [{ move: "c3b5", cp: 250, pv: ["c3b5", "e8e7"] }, { move: "c3d5", cp: 240, pv: ["c3d5", "e8d7"] }],
  [key(after(A_FEN, "c3e4"))]: [{ move: "d5e4", cp: 60, pv: ["d5e4", "e1d2"] }],
  // the better move's own search (fix round 3: the better move is searched on its own)
  [key(after(A_FEN, "c3b5"))]: [{ move: "e8e7", cp: -250, pv: ["e8e7"] }],
};
const refuseA = {
  [key(A_FEN)]: [{ move: "c3b5", cp: 20, pv: ["c3b5", "e8e7"] }],
  [key(after(A_FEN, "c3e4"))]: [{ move: "e8e7", cp: 0, pv: ["e8e7"] }],
};

test("C1 C4 review (a): a loose piece the engine confirms is reported with its pieces, squares and material", async () => {
  const f = await findAt({ engine: fakeEngine(confirmA), ...step(A_FEN, "c3e4") });
  assert.equal(f.type, "unprotected");
  assert.equal(f.played, "c3e4");
  assert.equal(f.better, "c3b5");
  assert.equal(f.lostSquare, "e4");
  assert.equal(f.lostPiece, "n");
  assert.equal(f.attacker, "p");
  assert.equal(f.points, 3);
  assert.equal(f.free, true);
});

test("C4 review (a): the same loose piece is dropped when the engine does not confirm the loss", async () => {
  assert.equal(await findAt({ engine: fakeEngine(refuseA), ...step(A_FEN, "c3e4") }), null);
});

// (b) a black knight on d5 is free for the rook on d1; the player moves the king instead
const B_FEN = "4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1";
test("C1 C4 review (b): a free capture the engine confirms is reported; dropped when the engine disagrees", async () => {
  const kingMoved = { [key(after(B_FEN, "e1f2"))]: [{ move: "d5c3", cp: 0, pv: ["d5c3", "d1d3"] }] };
  const yes = { ...kingMoved, [key(B_FEN)]: [{ move: "d1d5", cp: 400, pv: ["d1d5", "e8e7"] }, { move: "e1f2", cp: 0, pv: ["e1f2", "d5c3"] }] };
  const f = await findAt({ engine: fakeEngine(yes), ...step(B_FEN, "e1f2") });
  assert.equal(f.type, "capture");
  assert.equal(f.better, "d1d5");
  assert.equal(f.captured, "n");
  assert.equal(f.points, 3);
  const no = { ...kingMoved, [key(B_FEN)]: [{ move: "e1f2", cp: 0, pv: ["e1f2", "d5c3"] }, { move: "d1d5", cp: -50, pv: ["d1d5", "e8e7"] }] };
  assert.equal(await findAt({ engine: fakeEngine(no), ...step(B_FEN, "e1f2") }), null);
});

// (c) Rd8 is mate; the player moves the king instead
const C_FEN = "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1";
test("C1 C4 review (c): a missed mate the engine confirms is reported; dropped when the engine sees no mate", async () => {
  const yes = { [key(C_FEN)]: [{ move: "d1d8", mate: 1, pv: ["d1d8"] }, { move: "g1f1", cp: 0, pv: ["g1f1"] }] };
  const f = await findAt({ engine: fakeEngine(yes), ...step(C_FEN, "g1f1") });
  assert.equal(f.type, "mate");
  assert.equal(f.better, "d1d8");
  assert.equal(f.mateIn, 1);
  const no = { [key(C_FEN)]: [{ move: "g1f1", cp: 0, pv: ["g1f1"] }, { move: "d1d8", cp: 0, pv: ["d1d8"] }] };
  assert.equal(await findAt({ engine: fakeEngine(no), ...step(C_FEN, "g1f1") }), null);
  const played = await findAt({ engine: fakeEngine(yes), ...step(C_FEN, "d1d8") });
  assert.equal(played, null, "finding the mate is not a mistake");
});

test("C4 review (c): an engine mate that plain code cannot prove is dropped", async () => {
  // the engine claims mate in 1 with a move that is not mate
  const lie = { [key(C_FEN)]: [{ move: "g1f1", mate: 1, pv: ["g1f1"] }] };
  const f = await findAt({ engine: fakeEngine(lie), ...step(C_FEN, "h2h3") });
  assert.equal(f?.better, "d1d8", "plain code finds the real mate and shows it");
  const twoLie = { [key(C_FEN)]: [{ move: "g1f1", mate: 2, pv: ["g1f1"] }] };
  assert.equal(await findAt({ engine: fakeEngine(twoLie), ...step(C_FEN, "h2h3") }), null);
});

// (d) the queen comes out on move 2
test("C4 review (d): an opening break is reported only when the engine rates a rule-keeping move 30 cp better", async () => {
  const game = { startFen: START_FEN, moves: ["e2e4", "e7e5", "d1h5"], colour: "white" };
  const fen2 = "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2";
  const yes = fakeEngine({ [key(fen2)]: [{ move: "g1f3", cp: 50, pv: ["g1f3"] }, { move: "d1h5", cp: 0, pv: ["d1h5"] }] });
  const found = await analyseGame({ engine: yes, game });
  assert.deepEqual(found.map((f) => [f.type, f.rule, f.better, f.moveNumber]), [["opening", "queenEarly", "g1f3", 2]]);
  const queenOut = key(after(fen2, "d1h5"));
  const no = fakeEngine({ [key(fen2)]: [{ move: "d1h5", cp: 40, pv: ["d1h5"] }, { move: "g1f3", cp: 30, pv: ["g1f3"] }], [queenOut]: [{ move: "b8c6", cp: -40, pv: ["b8c6"] }] });
  assert.deepEqual(await analyseGame({ engine: no, game }), []);
  assert.equal(openingCandidates(START_FEN, game.moves, "w").length, 1, "the plain-code rule did fire");
});

test("C8 review: analysis reports progress for every player move and stops when cancelled", async () => {
  const game = { startFen: START_FEN, moves: ["e2e4", "e7e5", "g1f3", "b8c6", "f1c4"], colour: "white" };
  const seen = [];
  await analyseGame({ engine: fakeEngine(), game, onProgress: (d, t) => seen.push(`${d}/${t}`) });
  assert.deepEqual(seen, ["0/3", "1/3", "2/3", "3/3"]);
  let calls = 0;
  const stopped = await analyseGame({ engine: fakeEngine(), game, cancelled: () => ++calls > 2 });
  assert.equal(stopped, null);
  const e = fakeEngine();
  await analyseGame({ engine: e, game });
  assert.ok(e.searched.every((s) => s.level.movetimeMs > 0 && s.level.skillLevel === 20));
});

// ---- choosing moments and the lesson ----
const f = (type, ply, points) => ({ type, ply, points });
test("C5 review: at most three moments, by teaching priority, then material at stake, then the earliest move", () => {
  const findings = [f("opening", 1, 0), f("mate", 9, 100), f("capture", 7, 3), f("unprotected", 12, 3), f("unprotected", 5, 3), f("unprotected", 20, 9)];
  assert.deepEqual(chooseMoments(findings).map((m) => [m.type, m.ply]), [["unprotected", 20], ["unprotected", 5], ["unprotected", 12]]);
  assert.deepEqual(chooseMoments([f("opening", 3, 0), f("mate", 9, 100), f("capture", 7, 5), f("capture", 2, 3)]).map((m) => [m.type, m.ply]),
    [["capture", 7], ["capture", 2], ["mate", 9]]);
  assert.equal(chooseMoments([]).length, 0);
});

test("C5 review: exactly one lesson, the type found most often, with priority breaking ties", () => {
  assert.equal(chooseLesson([f("opening", 1, 0), f("opening", 2, 0), f("unprotected", 9, 3)]), "opening");
  assert.equal(chooseLesson([f("opening", 1, 0), f("mate", 9, 100), f("capture", 7, 3)]), "capture");
  assert.equal(chooseLesson([f("mate", 9, 100), f("capture", 7, 3), f("mate", 11, 100), f("capture", 13, 3)]), "capture");
  assert.equal(chooseLesson([]), null);
});

// ---- words ----
const momentA = {
  type: "unprotected", ply: 0, moveNumber: 1, fenBefore: A_FEN, played: "c3e4", playedPiece: "n", better: "c3b5", betterPiece: "n",
  betterScore: 250, betterOutcome: 0, points: 3, lostSquare: "e4", lostPiece: "n", attacker: "p", attackerSquare: "d5", free: true, forPieces: [],
};
test("C6 review: a moment's sentences name the real pieces, squares, moves and material, from the templates", () => {
  const text = momentSentences(momentA).join(" ");
  assert.equal(text, [
    "You moved your knight from c3 to e4.",
    "That left your knight on e4 unprotected. The pawn on d5 could take it for free, so you could lose a knight.",
    "A better move was your knight from c3 to b5.",
  ].join(" "));
  const mate = { ...momentA, type: "mate", fenBefore: C_FEN, played: "g1f1", playedPiece: "k", better: "d1d8", betterPiece: "r", mateIn: 1 };
  assert.match(momentSentences(mate).join(" "), /^You moved your king from g1 to f1\. Your rook could have moved from d1 to d8 and given checkmate at once\.$/);
  assert.ok(MOMENT.played.includes("{playedPiece}"));
});

test("C10 review: no mistakes gives the encouraging message and one positive point; a loss gets the softer message", () => {
  const game = { startFen: START_FEN, moves: ["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "g8f6", "e1g1"], colour: "white" };
  const won = buildReview(game, [], { winner: "white", reason: "resignation" });
  assert.equal(won.lesson, null);
  assert.equal(won.positive, "castled");
  assert.deepEqual(lessonWords(won), { name: NO_MISTAKES.name, text: NO_MISTAKES.text, positive: POSITIVE.castled });
  const lost = buildReview(game, [], { winner: "black", reason: "checkmate" });
  assert.equal(lessonWords(lost).name, NO_MISTAKES_LOST.name);
  assert.equal(positivePoint({ ...game, moves: ["e2e4", "e7e5"] }), "safe");
  const withMistake = buildReview(game, [{ ...momentA }], null);
  assert.equal(lessonWords(withMistake).name, LESSONS.unprotected.name);
  assert.equal(withMistake.moments.length, 1);
});

// ---- Try again ----
test("C7 review: Try again accepts the better move and an engine-approved alternative, and refuses a losing move", async () => {
  const table = {
    [key(after(A_FEN, "c3d5"))]: [{ move: "e8d7", cp: -240, pv: ["e8d7"] }],
    [key(after(A_FEN, "c3e4"))]: [{ move: "d5e4", cp: 60, pv: ["d5e4", "e1d2"] }],
    [key(after(A_FEN, "c3a4"))]: [{ move: "e8d7", cp: -30, pv: ["e8d7"] }],
  };
  const engine = fakeEngine(table);
  assert.equal(await judgeTry({ engine, moment: momentA, uci: "c3b5" }), true, "the better move");
  assert.equal(await judgeTry({ engine, moment: momentA, uci: "c3d5" }), true, "takes a pawn, rated close to the best");
  assert.equal(await judgeTry({ engine, moment: momentA, uci: "c3e4" }), false, "the move that was played");
  assert.equal(await judgeTry({ engine, moment: momentA, uci: "c3a4" }), false, "keeps the knight but rated far worse");
  assert.equal(await judgeTry({ engine, moment: momentA, uci: "e2e4" }), false, "not a legal move here");
  assert.ok(engine.searched.every((s) => s.level.movetimeMs === ANALYSIS.tryMovetimeMs));
});

test("C7 review: Try again on a missed mate accepts any mate", async () => {
  const fen = "6k1/5ppp/8/8/8/8/5PPP/3RR1K1 w - - 0 1";
  const moment = { ...momentA, type: "mate", fenBefore: fen, played: "g1f1", playedPiece: "k", better: "d1d8", betterPiece: "r", mateIn: 1 };
  const engine = fakeEngine();
  assert.equal(await judgeTry({ engine, moment, uci: "e1e8" }), true, "the other rook also mates");
  assert.equal(await judgeTry({ engine, moment, uci: "h2h3" }), false);
});

// ---- saved data ----
test("C9 review: a built review passes the saved-data check; changed or foreign data does not", () => {
  const game = { startFen: A_FEN, moves: ["c3e4"], colour: "white" };
  const review = buildReview(game, [{ ...momentA }], null);
  const id = fingerprint(game.startFen, game.moves);
  assert.ok(validReview(JSON.parse(JSON.stringify(review)), id));
  assert.equal(validReview(review, fingerprint(game.startFen, ["c3b5"])), null, "another game");
  const bad = (change) => validReview(change(JSON.parse(JSON.stringify(review))), id);
  assert.equal(bad((r) => ({ ...r, version: 2 })), null);
  assert.equal(bad((r) => ({ ...r, lesson: "pins" })), null);
  assert.equal(bad((r) => ((r.moments[0].played = "c3c4"), r)), null, "not a legal move");
  assert.equal(bad((r) => ((r.moments[0].lostSquare = "<img src=x onerror=alert(1)>"), r)), null);
  assert.equal(bad((r) => ((r.moments[0].extra = 1), r)), null, "unknown field");
  assert.equal(bad((r) => ((r.moments = [...r.moments, ...r.moments, ...r.moments, ...r.moments]), r)), null, "more than three");
  assert.equal(bad(() => null), null);
});

test("C7 review: Try again compares material with a fresh look at the better move, and refuses a move that loses a piece", async () => {
  // the saved moment counted 3 points too many for the better move; a fresh look finds 0
  const inflated = { ...momentA, betterOutcome: 3 };
  const table = {
    [key(after(A_FEN, "c3a2"))]: [{ move: "e8d7", cp: -200, pv: ["e8d7"] }],
    [key(after(A_FEN, "c3b5"))]: [{ move: "e8d7", cp: -250, pv: ["e8d7"] }],
    [key(after(A_FEN, "c3e4"))]: [{ move: "d5e4", cp: -200, pv: ["d5e4"] }],
  };
  assert.equal(await judgeTry({ engine: fakeEngine(table), moment: inflated, uci: "c3a2" }), true, "a safe move, rated close to the best");
  // the knight walks into the pawn: rated close (as the pretend engine says) but it loses 3 points
  assert.equal(await judgeTry({ engine: fakeEngine(table), moment: { ...momentA, played: "c3a4" }, uci: "c3e4" }), false);
});

test("C1 C4 review (b): a capture the engine does not rate among its best moves is not reported, even if the played move did worse", async () => {
  // the rook could take the free knight, but the engine prefers another move by far
  const fen = "4k3/8/8/3n4/8/8/r6P/3RK3 w - - 0 1";
  const table = {
    [key(fen)]: [{ move: "d1d4", cp: 400, pv: ["d1d4", "d5c3"] }, { move: "d1d5", cp: 50, pv: ["d1d5", "e8e7"] }, { move: "e1f1", cp: -300, pv: ["e1f1"] }],
    [key(after(fen, "e1f1"))]: [{ move: "a2h2", cp: 300, pv: ["a2h2", "f1e1", "d5c3"] }],
  };
  const f = await findAt({ engine: fakeEngine(table), ...step(fen, "e1f1") });
  assert.notEqual(f?.type, "capture");
  // when the engine does rate the capture as its best move, it is reported, with the knight's value
  table[key(fen)] = [{ move: "d1d5", cp: 400, pv: ["d1d5", "e8e7"] }, { move: "e1f1", cp: -300, pv: ["e1f1"] }];
  const g = await findAt({ engine: fakeEngine(table), ...step(fen, "e1f1") });
  assert.equal(g?.type, "capture");
  assert.equal(g.points, 3);
});

test("C1 C4 review (a): when the engine's line does not take the loose piece, the engine is asked about taking it; a capture that costs the opponent too much means no finding", async () => {
  const quietLine = { [key(after(A_FEN, "c3e4"))]: [{ move: "e8e7", cp: 60, pv: ["e8e7"] }] };
  const takeIt = key(after(after(A_FEN, "c3e4"), "d5e4"));
  // taking the knight is fine for black (white is then 250 cp worse off): the knight is lost
  const yes = { ...confirmA, ...quietLine, [takeIt]: [{ move: "e1d2", cp: -250, pv: ["e1d2", "e8e7"] }] };
  const f = await findAt({ engine: fakeEngine(yes), ...step(A_FEN, "c3e4") });
  assert.equal(f?.type, "unprotected");
  assert.equal(f.lostSquare, "e4");
  assert.equal(f.attacker, "p");
  // taking the knight would cost black a lot (white is then 400 cp better off): no finding
  const no = { ...confirmA, ...quietLine, [takeIt]: [{ move: "e1d2", cp: 400, pv: ["e1d2", "e8e7"] }] };
  assert.equal(await findAt({ engine: fakeEngine(no), ...step(A_FEN, "c3e4") }), null);
});

test("C1 C4 review (a): no lost-piece lesson when the played move lets the opponent force mate", async () => {
  const mated = { ...confirmA, [key(after(A_FEN, "c3e4"))]: [{ move: "d5e4", mate: 2, pv: ["d5e4", "e1f1", "e4e3"] }] };
  const f = await findAt({ engine: fakeEngine(mated), ...step(A_FEN, "c3e4") });
  assert.notEqual(f?.type, "unprotected");
});

// ---- fix round 3 ----
const Q_FEN = "4k2r/8/8/3p4/8/8/2Q5/4K2R w - - 0 1"; // the queen can walk into the pawn on d5
const qTables = (extra = {}) => ({
  [key(Q_FEN)]: [{ move: "c2c7", cp: 300, pv: ["c2c7"] }, { move: "c2e4", cp: -300, pv: ["c2e4", "d5e4"] }],
  [key(after(Q_FEN, "c2c7"))]: [{ move: "e8f8", cp: -300, pv: ["e8f8"] }],
  [key(after(Q_FEN, "c2e4"))]: [{ move: "d5e4", cp: 300, pv: ["d5e4", "h1h8"] }],
  [key(after(after(Q_FEN, "c2e4"), "d5e4"))]: [{ move: "h1h8", cp: -400, pv: ["h1h8", "e8e7"] }],
  ...extra,
});

test("C1 C6 review (a): the loss is counted over the whole line, and the sentence names what is won back", async () => {
  const f = await findAt({ engine: fakeEngine(qTables()), ...step(Q_FEN, "c2e4") });
  assert.equal(f?.type, "unprotected");
  assert.equal(f.points, 4, "a queen (9) for a rook (5)");
  assert.deepEqual(f.forPieces, ["r"]);
  assert.match(momentSentences(f).join(" "), /You could lose a queen for a rook\./);
  // a knight that is taken while the player wins a rook back is not a lost piece at all
  const N_FEN = "4k2r/8/8/3p4/8/2N5/8/4K2R w - - 0 1";
  const nTables = {
    [key(N_FEN)]: [{ move: "c3b5", cp: 300, pv: ["c3b5"] }, { move: "c3e4", cp: 0, pv: ["c3e4", "d5e4"] }],
    [key(after(N_FEN, "c3b5"))]: [{ move: "e8f8", cp: -300, pv: ["e8f8"] }],
    [key(after(N_FEN, "c3e4"))]: [{ move: "d5e4", cp: 0, pv: ["d5e4", "h1h8"] }],
    [key(after(after(N_FEN, "c3e4"), "d5e4"))]: [{ move: "h1h8", cp: 0, pv: ["h1h8", "e8e7"] }],
  };
  assert.notEqual((await findAt({ engine: fakeEngine(nTables), ...step(N_FEN, "c3e4") }))?.type, "unprotected");
});

test("C4 review (a): when the player is far behind, a take that costs the opponent a lot still does not count", async () => {
  // after the take the player is 200 cp down: well short of the opponent's best (the played move left it 500 up)
  const behind = qTables({
    [key(after(Q_FEN, "c2e4"))]: [{ move: "e8e7", cp: 500, pv: ["e8e7", "e1d2"] }], // its own line does not take
    [key(after(after(Q_FEN, "c2e4"), "d5e4"))]: [{ move: "h1h8", cp: -200, pv: ["h1h8", "e8e7"] }],
  });
  assert.notEqual((await findAt({ engine: fakeEngine(behind), ...step(Q_FEN, "c2e4") }))?.type, "unprotected");
});

test("C4 review (a): the better move gets its own search, and is dropped if that search shows it is not better", async () => {
  const mateAfterBetter = qTables({ [key(after(Q_FEN, "c2c7"))]: [{ move: "h8h1", mate: 1, pv: ["h8h1"] }] });
  assert.notEqual((await findAt({ engine: fakeEngine(mateAfterBetter), ...step(Q_FEN, "c2e4") }))?.type, "unprotected");
});

test("C4 review (a): a piece taken several moves deep in the engine's line does not count", async () => {
  const deep = qTables({
    [key(after(Q_FEN, "c2e4"))]: [{ move: "e8e7", cp: 300, pv: ["e8e7", "e1d2", "d5e4"] }],
    [key(after(after(Q_FEN, "c2e4"), "d5e4"))]: [{ move: "h1h8", cp: 400, pv: ["h1h8", "e8e7"] }],
  });
  assert.notEqual((await findAt({ engine: fakeEngine(deep), ...step(Q_FEN, "c2e4") }))?.type, "unprotected");
});

test("C4 review (a): the better move must keep the piece; one that leaves it where it can be won is not offered", async () => {
  // the only strong candidate puts the queen on c4, where the d5 pawn can take it
  const tables = qTables({
    [key(Q_FEN)]: [{ move: "c2c4", cp: 300, pv: ["c2c4"] }, { move: "c2e4", cp: -300, pv: ["c2e4", "d5e4"] }],
    [key(after(Q_FEN, "c2c4"))]: [{ move: "e8f8", cp: -300, pv: ["e8f8"] }],
  });
  assert.notEqual((await findAt({ engine: fakeEngine(tables), ...step(Q_FEN, "c2e4") }))?.type, "unprotected");
});

// ---- fix round 4 ----
test("C6 review (a): pieces won back are named only when they add up to the net loss", () => {
  // the queen is lost for nothing; a later knight-for-bishop swap must not be named
  const swap = "4k3/8/8/3p1n2/8/4B3/2Q5/4K3 w - - 0 1";
  const line = ["c2e4", "d5e4", "e1d2", "f5e3", "d2e3"];
  assert.equal(-lineOutcome(swap, line, "w"), 9);
  assert.deepEqual(wonBack(swap, line, "w", "q", "e4", 9), []);
  // everything taken back adds up: named
  const rook = "4k2r/8/8/3p4/8/8/2Q5/4K2R w - - 0 1";
  assert.deepEqual(wonBack(rook, ["c2e4", "d5e4", "h1h8"], "w", "q", "e4", 4), ["r"]);
  // the played move's own capture: named
  const grab = "4k3/8/8/3p4/4n3/8/2Q5/4K3 w - - 0 1";
  assert.deepEqual(wonBack(grab, ["c2e4", "d5e4"], "w", "q", "e4", 6), ["n"]);
});

test("C6 review (a): plain words for what comes back: two pawns, not a pawn and a pawn; no 'unprotected' unless it was", () => {
  const base = { ...momentA, lostPiece: "r", points: 3, free: false };
  assert.match(momentSentences({ ...base, forPieces: ["p", "p"] }).join(" "), /You could lose a rook for two pawns\./);
  assert.match(momentSentences({ ...base, forPieces: ["n", "p", "p"] }).join(" "), /for a knight and two pawns\./);
  const plain = momentSentences({ ...base, forPieces: [] }).join(" ");
  assert.match(plain, /That let the pawn on d5 take your rook on e4, so you could lose a rook\./);
  assert.doesNotMatch(plain, /unprotected|for free/);
});

test("C4 review (b): no missed capture when the player took that piece another way, or won about as much", async () => {
  // promoting to a rook while taking the knight on g8: the queen promotion is not a missed capture
  const promo = "6n1/7P/8/8/8/8/8/K6k w - - 0 1";
  const pTables = {
    [key(promo)]: [{ move: "h7g8q", cp: 900, pv: ["h7g8q"] }, { move: "h7g8r", cp: 500, pv: ["h7g8r"] }],
    [key(after(promo, "h7g8r"))]: [{ move: "h1h2", cp: -500, pv: ["h1h2"] }],
  };
  assert.notEqual((await findAt({ engine: fakeEngine(pTables), ...step(promo, "h7g8r") }))?.type, "capture");
  // taking a free bishop elsewhere instead of the free knight
  const other = "4k3/8/8/3n4/6b1/8/5N2/3RK3 w - - 0 1";
  const oTables = {
    [key(other)]: [{ move: "d1d5", cp: 300, pv: ["d1d5", "g4f3"] }, { move: "f2g4", cp: 0, pv: ["f2g4"] }],
    [key(after(other, "f2g4"))]: [{ move: "d5c3", cp: 0, pv: ["d5c3"] }],
  };
  assert.notEqual((await findAt({ engine: fakeEngine(oTables), ...step(other, "f2g4") }))?.type, "capture");
  // taking the queen with the queen (and losing it back) is still taking on that square: no missed capture
  const same = "4k3/8/3b4/8/8/3Q2q1/7P/4K3 w - - 0 1";
  const sTables = {
    [key(same)]: [{ move: "h2g3", cp: 900, pv: ["h2g3", "d6g3"] }, { move: "d3g3", cp: 0, pv: ["d3g3", "d6g3"] }],
    [key(after(same, "d3g3"))]: [{ move: "d6g3", cp: 0, pv: ["d6g3"] }],
  };
  assert.notEqual((await findAt({ engine: fakeEngine(sTables), ...step(same, "d3g3") }))?.type, "capture");
});

test("C4 review (a): no lost-piece lesson while the played move still leaves the player far ahead", async () => {
  const ahead = qTables({
    [key(Q_FEN)]: [{ move: "c2c7", cp: 2000, pv: ["c2c7"] }, { move: "c2e4", cp: 1200, pv: ["c2e4", "d5e4"] }],
    [key(after(Q_FEN, "c2c7"))]: [{ move: "e8f8", cp: -2000, pv: ["e8f8"] }],
    [key(after(Q_FEN, "c2e4"))]: [{ move: "d5e4", cp: -1200, pv: ["d5e4", "h1h8"] }],
  });
  // the same position with the player not far ahead does give the lesson, so only the rule stops it
  assert.equal((await findAt({ engine: fakeEngine(qTables()), ...step(Q_FEN, "c2e4") }))?.type, "unprotected");
  assert.notEqual((await findAt({ engine: fakeEngine(ahead), ...step(Q_FEN, "c2e4") }))?.type, "unprotected");
});
