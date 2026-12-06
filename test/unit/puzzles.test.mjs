// Phase 2c "Today's puzzles": the day's set, judging by the puzzle's own moves with the agreed
// alternatives, and the saved results. Hand-built puzzles here; the committed file is checked in
// puzzles-file.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import {
  PUZZLE_SETTINGS, answerMove, emptyPuzzleRecord, judgePuzzleMove, markShown, markSolved, playAnswer, puzzleStart, setIndex, solvedThisWeek,
  todaysPuzzles, validPuzzleData, validPuzzleRecord,
} from "../../public/js/puzzles.js";
import { forcesMateInTwo, uciOf } from "../../public/js/patterns.js";

const MATE1 = { theme: "mate1", id: "aaaa1", fen: "6k1/5ppp/8/8/8/8/1R3PPP/R5K1 b - - 0 1", moves: "g8h8 a1a8", rating: 600 };
const HANGING = { theme: "hanging", id: "bbbb1", fen: "4k3/8/8/3n4/8/1B6/3R4/4K3 b - - 0 1", moves: "e8e7 d2d5 e7e6 d5d1", rating: 700 };

const neverAsked = { newGame: async () => assert.fail("no engine"), search: async () => assert.fail("no engine") };
const key = (fen) => fen.split(" ").slice(0, 4).join(" ");
function fakeEngine(table = {}) {
  return {
    asked: 0,
    async newGame() {},
    async search(fen) {
      this.asked++;
      const l = table[key(fen)];
      const first = uciOf(new Chess(fen).moves({ verbose: true })[0]);
      return { bestMove: l?.move ?? first, lines: [{ multipv: 1, move: l?.move ?? first, cp: l?.cp ?? 0, pv: [l?.move ?? first] }] };
    },
  };
}
const afterMoves = (fen, ...ucis) => {
  const c = new Chess(fen);
  for (const u of ucis) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  return c.fen();
};

// A pretend puzzle file: 30 days' worth of each theme, ids that say their theme and number.
function fakeData() {
  const make = (theme, n) => Array.from({ length: n }, (_, i) => ({ id: `${theme.slice(0, 2)}${String(i).padStart(3, "0")}`, fen: MATE1.fen, moves: MATE1.moves, rating: 1000 - i }));
  return { source: "test", mate1: make("mate1", 120), hanging: make("hanging", 120), mate2: make("mate2", 60) };
}

test("C3 puzzles: ten a day from the file, mate in one, then hanging piece, then mate in two, each easiest first", () => {
  const data = fakeData();
  assert.ok(validPuzzleData(data));
  const day = todaysPuzzles(data, "2026-01-01");
  assert.equal(day.length, 10);
  assert.deepEqual(day.map((p) => p.theme), ["mate1", "mate1", "mate1", "mate1", "hanging", "hanging", "hanging", "hanging", "mate2", "mate2"]);
  assert.deepEqual(day.slice(0, 4).map((p) => p.id), ["ma003", "ma002", "ma001", "ma000"], "the lowest rating first");
  for (const p of day) assert.ok(data[p.theme].some((q) => q.id === p.id), "every puzzle comes from the file");
});

test("C3 puzzles: the day's set changes with the date and repeats after 30 days", () => {
  const data = fakeData();
  const ids = (d) => todaysPuzzles(data, d).map((p) => p.id).join(" ");
  assert.notEqual(ids("2026-12-06"), ids("2026-12-07"));
  assert.equal(ids("2026-12-06"), ids("2027-01-05"));
  const seen = new Set();
  for (let i = 0; i < 30; i++) seen.add(setIndex(`2026-01-${String(i + 1).padStart(2, "0")}`));
  assert.equal(seen.size, 30, "thirty different sets in thirty days");
  assert.equal(setIndex("2025-12-31"), 29, "a date before the first day still works");
  assert.equal(PUZZLE_SETTINGS.cycleDays, 30);
});

test("C3 puzzles: the opponent's first move is played, and the player's colour is the side to move after it", () => {
  const s = puzzleStart(MATE1);
  assert.equal(s.fen, afterMoves(MATE1.fen, "g8h8"));
  assert.equal(s.step, 1);
  assert.equal(s.last, "g8h8");
});

test("C3 puzzles: the solution is accepted, step by step, with the puzzle's own replies", async () => {
  let s = puzzleStart(HANGING);
  let r = await judgePuzzleMove({ engine: neverAsked, puzzle: HANGING, state: s, uci: "d2d5" });
  assert.equal(r.verdict, "right");
  assert.equal(r.solved, false);
  assert.equal(r.reply, "e7e6");
  s = r.state;
  assert.equal(s.fen, afterMoves(HANGING.fen, "e8e7", "d2d5", "e7e6"));
  r = await judgePuzzleMove({ engine: neverAsked, puzzle: HANGING, state: s, uci: "d5d1" });
  assert.deepEqual([r.verdict, r.solved], ["right", true]);
  const m = await judgePuzzleMove({ engine: neverAsked, puzzle: MATE1, state: puzzleStart(MATE1), uci: "a1a8" });
  assert.deepEqual([m.verdict, m.solved], ["right", true]);
});

test("C3 puzzles: a wrong move is refused and the position stays", async () => {
  const s = puzzleStart(MATE1);
  const r = await judgePuzzleMove({ engine: neverAsked, puzzle: MATE1, state: s, uci: "g1f1" });
  assert.deepEqual([r.verdict, r.solved], ["wrong", false]);
  assert.equal(r.state, s);
  const h = await judgePuzzleMove({ engine: fakeEngine(), puzzle: HANGING, state: puzzleStart(HANGING), uci: "e1f1" });
  assert.equal(h.verdict, "wrong", "a move that wins less is refused without asking the engine");
});

test("C3 puzzles: any other checkmate is accepted (rule i)", async () => {
  const r = await judgePuzzleMove({ engine: neverAsked, puzzle: MATE1, state: puzzleStart(MATE1), uci: "b2b8" });
  assert.deepEqual([r.verdict, r.solved], ["alt", true]);
});

test("C3 puzzles: in a mate in two, another first move proved to force mate is accepted, then any mate ends it (rule ii)", async () => {
  // two rooks against a king on the edge: find two different first moves that force mate in two
  const fen = "7k/8/8/8/8/8/1R6/R5K1 b - - 0 1";
  const start = afterMoves(fen, "h8g8");
  const forcing = new Chess(start).moves({ verbose: true }).map(uciOf).filter((m) => forcesMateInTwo(start, m));
  assert.ok(forcing.length >= 2, `found ${forcing}`);
  const [solution, alt] = forcing;
  const c = new Chess(afterMoves(start, solution));
  const reply = uciOf(c.moves({ verbose: true })[0]);
  c.move(reply);
  const finish = c.moves({ verbose: true }).map(uciOf).find((m) => {
    const d = new Chess(c.fen());
    d.move({ from: m.slice(0, 2), to: m.slice(2, 4) });
    return d.isCheckmate();
  });
  const puzzle = { theme: "mate2", id: "cccc1", fen, moves: `h8g8 ${solution} ${reply} ${finish}`, rating: 900 };
  const engine = fakeEngine();
  const r = await judgePuzzleMove({ engine, puzzle, state: puzzleStart(puzzle), uci: alt });
  assert.equal(r.verdict, "alt");
  assert.equal(r.solved, false);
  assert.equal(r.state.free, true);
  assert.ok(engine.asked > 0, "the engine defends");
  const mate = answerMove(puzzle, r.state);
  assert.ok(mate, "plain code finds the mate for Show me");
  const wrongNow = new Chess(r.state.fen).moves({ verbose: true }).map(uciOf).find((m) => m !== mate && !new Chess(afterMoves(r.state.fen, m)).isCheckmate());
  assert.equal((await judgePuzzleMove({ engine, puzzle, state: r.state, uci: wrongNow })).verdict, "wrong");
  const end = await judgePuzzleMove({ engine, puzzle, state: r.state, uci: mate });
  assert.deepEqual([end.verdict, end.solved], ["alt", true]);
  // a first move that does not force mate is refused
  const quiet = new Chess(start).moves({ verbose: true }).map(uciOf).find((m) => !forcing.includes(m) && !new Chess(afterMoves(start, m)).isCheckmate());
  assert.equal((await judgePuzzleMove({ engine, puzzle, state: puzzleStart(puzzle), uci: quiet })).verdict, "wrong");
});

test("C3 puzzles: in a hanging-piece puzzle, a move that wins as much and is rated within 50 cp is accepted (rule iii)", async () => {
  const s = puzzleStart(HANGING);
  const rook = key(afterMoves(s.fen, "d2d5"));
  const bishop = key(afterMoves(s.fen, "b3d5"));
  const close = fakeEngine({ [rook]: { cp: -400 }, [bishop]: { cp: -360 } }); // 400 against 360
  const r = await judgePuzzleMove({ engine: close, puzzle: HANGING, state: s, uci: "b3d5" });
  assert.deepEqual([r.verdict, r.solved], ["alt", true]);
  const far = fakeEngine({ [rook]: { cp: -400 }, [bishop]: { cp: -340 } }); // 60 worse
  assert.equal((await judgePuzzleMove({ engine: far, puzzle: HANGING, state: s, uci: "b3d5" })).verdict, "wrong");
  assert.equal((await judgePuzzleMove({ engine: close, puzzle: HANGING, state: s, uci: "b3d5", engineOk: false })).verdict, "unchecked", "without the engine nothing is said");
  const broken = { newGame: async () => {}, search: async () => Promise.reject(new Error("stopped")) };
  assert.equal((await judgePuzzleMove({ engine: broken, puzzle: HANGING, state: s, uci: "b3d5" })).verdict, "unchecked");
});

test("C3 puzzles: Show me plays the solution move and the puzzle goes on", () => {
  const s = puzzleStart(HANGING);
  const shown = playAnswer(HANGING, s);
  assert.equal(shown.uci, "d2d5");
  assert.equal(shown.solved, false);
  assert.equal(shown.state.step, 3);
  const last = playAnswer(HANGING, shown.state);
  assert.equal(last.solved, true);
});

test("C8 puzzles: saved results are checked field by field, and solved puzzles counted once", () => {
  let r = emptyPuzzleRecord();
  r = markSolved(r, "2026-12-06", "aaaa1");
  r = markSolved(r, "2026-12-06", "aaaa1");
  r = markShown(r, "2026-12-06", "bbbb1");
  r = markSolved(r, "2026-12-06", "bbbb1");
  assert.equal(r.total, 1);
  assert.deepEqual(r.days["2026-12-06"], { solved: ["aaaa1"], shown: ["bbbb1"] });
  r = markSolved(r, "2026-12-01", "cccc1");
  assert.equal(solvedThisWeek(r, "2026-12-06"), 2);
  assert.equal(solvedThisWeek(r, "2026-12-08"), 1);
  assert.ok(validPuzzleRecord(JSON.parse(JSON.stringify(r))));
  for (let i = 0; i < 40; i++) r = markSolved(r, `2027-01-${String(i % 28 + 1).padStart(2, "0")}`, "dddd1");
  r = markSolved(r, "2027-03-01", "eeee1");
  r = markSolved(r, "2027-03-02", "eeee1");
  r = markSolved(r, "2027-03-03", "eeee1");
  assert.ok(Object.keys(r.days).length <= 30, "only 30 days are kept");
  assert.ok(validPuzzleRecord(r));
  const bad = [
    (s) => (s.version = 0),
    (s) => (s.total = -2),
    (s) => (s.extra = []),
    (s) => (s.days = []),
    (s) => (s.days["yesterday"] = { solved: [], shown: [] }),
    (s) => (s.days["2026-12-06"].solved.push("<img src=x onerror=alert(1)>")),
    (s) => (s.days["2026-12-06"].solved.push("aaaa1")),
    (s) => (s.days["2026-12-06"].shown.push("aaaa1")),
    (s) => (s.days["2026-12-06"].extra = 1),
    (s) => (s.days["2026-12-06"].solved = "aaaa1"),
  ];
  for (const [i, change] of bad.entries()) {
    const s = { version: 1, total: 1, days: { "2026-12-06": { solved: ["aaaa1"], shown: ["bbbb1"] } } };
    change(s);
    assert.equal(validPuzzleRecord(s), null, `change ${i} must be refused`);
  }
});

test("C3 puzzles: a broken puzzle file is refused", () => {
  assert.equal(validPuzzleData(null), false);
  const d = fakeData();
  d.mate1 = d.mate1.slice(0, 50);
  assert.equal(validPuzzleData(d), false);
  const e = fakeData();
  e.hanging[3].moves = "<script>";
  assert.equal(validPuzzleData(e), false);
});
