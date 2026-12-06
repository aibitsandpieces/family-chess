// Phase 2b: the coach with the real engine (the browser's engine file and settings).
// Criteria 2 (hints of each kind), 4 (the warning), 7 (the nudge), 11 (time after the move) and
// 12 (the same position gives the same hint and warning, idle and with both CPUs busy).
// Fixtures: test/fixtures/patterns.json (Phase 2a) and test/fixtures/coach.json (picked by
// scripts/pick-coach-fixtures.mjs); sources in test/fixtures/SOURCE.md.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Worker } from "node:worker_threads";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { cachedEngine, enginePool, hintWords, nudgeWords, warningBudgetMs, isNewCapture, prefetchWarning, prepareWarning, turnCheck, warningCheck } from "../../public/js/coach.js";
import { analyseGame, isMateMove } from "../../public/js/review.js";
import { forcesMateInTwo, moveOf } from "../../public/js/patterns.js";
import { START_FEN } from "../../public/js/game.js";
import { createNodeEngine } from "./node-engine.mjs";
import { createThreadEngine } from "./node-engine-thread.mjs";

const patterns = JSON.parse(readFileSync(new URL("../fixtures/patterns.json", import.meta.url), "utf8"));
const coach = JSON.parse(readFileSync(new URL("../fixtures/coach.json", import.meta.url), "utf8"));
const engine = await createNodeEngine(); // the game's engine (the hints below use it)
const helper = await createThreadEngine(); // the coach's own engines, as in the browser
const helper2 = await createThreadEngine();
after(() => {
  engine.terminate();
  helper.terminate();
  helper2.terminate();
});

const colourOf = (fen) => (new Chess(fen).turn() === "w" ? "white" : "black");
const hintAt = (startFen, moves, colour) => turnCheck({ engine: cachedEngine(engine), startFen, moves, colour });

// The warning as in the browser: the turn check and the searches made while the player thinks
// (on the coach's first engine), then the check after the move on both coach engines side by side
// (timed: the part the player waits for).
async function warnAt(fen, played) {
  const cache = new Map();
  const background = cachedEngine(helper, { cache });
  const colour = colourOf(fen);
  await turnCheck({ engine: background, startFen: fen, moves: [], colour });
  await prepareWarning({ engine: background, fen });
  const both = cachedEngine(enginePool([helper, helper2]), { cache });
  const started = performance.now();
  const snapshot = { startFen: fen, moves: [played], colour };
  await prefetchWarning({ engine: both, ...snapshot });
  const finding = await warningCheck({ engine: both, ...snapshot });
  return { finding, ms: Math.round(performance.now() - started) };
}

const unprotected = patterns.positives.filter((f) => f.type === "unprotected");
const timings = [];
const BUDGET_MS = warningBudgetMs("beginner"); // the fixtures are played at Beginner

test("C4 coach warning: shown for every Phase 2a fixture move that leaves a piece to be won, naming the lesson's piece", async () => {
  assert.ok(unprotected.length >= 10);
  const missed = [];
  for (const fx of unprotected) {
    const { finding, ms } = await warnAt(fx.fen, fx.played);
    timings.push(ms);
    const lesson = (await analyseGame({ engine, game: { startFen: fx.fen, moves: [fx.played], colour: colourOf(fx.fen) } })).find((f) => f.type === "unprotected");
    if (!finding) missed.push(`${fx.id}: no warning`);
    else if (!lesson || lesson.lostSquare !== finding.lostSquare || lesson.lostPiece !== finding.lostPiece) missed.push(`${fx.id}: warning names ${finding.lostPiece}${finding.lostSquare}, lesson ${lesson?.lostPiece}${lesson?.lostSquare}`);
  }
  assert.deepEqual(missed, []);
});

test("C4 coach warning: never shown for the Phase 2a look-alike positions", async () => {
  // A look-alike with notBetter (a lost piece is real there; only one better move was wrong to
  // name) is not a look-alike for the warning, which names no better move: left out here.
  const negatives = patterns.negatives.filter((f) => !f.notBetter);
  assert.ok(negatives.length >= 20);
  const wrong = [];
  for (const fx of negatives) {
    const { finding, ms } = await warnAt(fx.fen, fx.played);
    timings.push(ms);
    if (finding) wrong.push(`${fx.fen} ${fx.played}: warned about ${finding.lostPiece}${finding.lostSquare} (${fx.why})`);
  }
  assert.deepEqual(wrong, []);
});

test("C11 coach warning: the check after the move stays within the Beginner budget (1.3 s) here, with at least 30 per cent to spare", () => {
  assert.ok(timings.length > 20);
  const max = Math.max(...timings);
  const sorted = [...timings].sort((a, b) => a - b);
  console.log(`warning check after the move: median ${sorted[sorted.length >> 1]} ms, max ${max} ms of ${BUDGET_MS} ms (${timings.length} moves)`);
  assert.ok(max <= BUDGET_MS * 0.7, `max ${max} ms`);
});

test("C2 coach hints: mate fixtures give the mate hint with a proved mating move", async () => {
  const mates = patterns.positives.filter((f) => f.type === "mate");
  const wrong = [];
  for (const fx of mates) {
    const facts = await hintAt(fx.fen, [], colourOf(fx.fen));
    const h = facts?.hint;
    const proved = h?.kind === "mate" && (h.mateIn === 1 ? isMateMove(fx.fen, h.move) : forcesMateInTwo(fx.fen, h.move));
    if (!proved) wrong.push(`${fx.id}: ${h?.kind} ${h?.move}`);
    else assert.equal(h.focus, h.move.slice(0, 2), "step 2 marks the piece that gives mate");
  }
  assert.deepEqual(wrong, []);
});

test("C2 coach hints: free-capture fixtures give the free-piece hint, marking the capturing piece, never the target", async () => {
  const caps = patterns.positives.filter((f) => f.type === "capture");
  const wrong = [];
  for (const fx of caps) {
    const facts = await hintAt(fx.fen, [], colourOf(fx.fen));
    const h = facts?.hint;
    if (h?.kind !== "capture") wrong.push(`${fx.id}: ${h?.kind}`);
    else {
      assert.equal(h.focus, h.move.slice(0, 2));
      assert.ok(new Chess(fx.fen).moves({ verbose: true }).some((m) => m.from + m.to === h.move.slice(0, 4) && m.captured));
    }
  }
  assert.deepEqual(wrong, []);
});

test("C2 coach hints: danger fixtures give the danger hint, marking the piece in danger, with a move that keeps it", async () => {
  assert.ok(coach.danger.length >= 5);
  const wrong = [];
  for (const fx of coach.danger) {
    const facts = await hintAt(fx.fen, [], colourOf(fx.fen));
    const h = facts?.hint;
    if (h?.kind !== "danger" || h.square !== fx.square || h.focus !== fx.square || h.move !== fx.move) wrong.push(`${fx.from}: ${h?.kind} ${h?.square} ${h?.move}`);
  }
  assert.deepEqual(wrong, []);
});

test("C2 coach hints: opening fixtures give the right reminder; quiet positions give the plain nothing-found hint", async () => {
  assert.ok(coach.opening.length >= 3);
  for (const fx of coach.opening) {
    const facts = await hintAt(START_FEN, fx.moves, fx.colour);
    assert.equal(facts.hint.kind, "opening", fx.moves.join(" "));
    assert.equal(facts.hint.reminder, fx.reminder);
    assert.equal(facts.hint.move, fx.move);
  }
  assert.ok(coach.opening.some((f) => f.reminder === "centre") && coach.opening.some((f) => f.reminder === "develop"));
  assert.ok(coach.nothing.length >= 3);
  for (const fx of coach.nothing) {
    const facts = await hintAt(fx.fen, [], colourOf(fx.fen));
    assert.equal(facts.hint.kind, "none", fx.fen);
    assert.equal(facts.hint.move, undefined, "nothing found shows no move");
  }
});

test("C3 coach hints: patterns plain code sees but the engine does not confirm give no such hint", async () => {
  assert.ok(coach.unconfirmed.length >= 2);
  for (const fx of coach.unconfirmed) {
    const facts = await hintAt(fx.fen, [], colourOf(fx.fen));
    assert.ok(!(facts.hint.kind === fx.kind && facts.hint.square === fx.square), `${fx.why}: got ${facts.hint.kind}`);
  }
});

test("C7 coach nudge: only when the computer's last move left a confirmed free capture (and nothing more urgent)", async () => {
  assert.ok(coach.nudge.filter((f) => f.nudge).length >= 2 && coach.nudge.filter((f) => !f.nudge).length >= 2);
  assert.ok(coach.nudge.some((f) => f.decidedBy === "new"));
  for (const fx of coach.nudge) {
    const facts = await hintAt(START_FEN, fx.moves, fx.colour);
    const before = new Chess(START_FEN);
    for (const m of fx.moves.slice(0, -1)) before.move(moveOf(m));
    const would = facts.hint.kind === "capture" && Boolean(facts.capture) && isNewCapture(before.fen(), facts.capture);
    assert.equal(would, fx.nudge, fx.why);
    // where only the "just left" check decides, the free capture itself must be confirmed
    if (fx.decidedBy === "new") assert.equal(facts.hint.kind, "capture", fx.why);
  }
});

test("C3 coach hints: 500 cp or more behind, the four positions the truth check flagged give no capture or danger hint and no nudge", async () => {
  assert.equal(coach.behind.length, 4);
  for (const fx of coach.behind) {
    const facts = await hintAt(START_FEN, fx.moves, fx.colour);
    assert.ok(!["capture", "danger"].includes(facts.hint.kind), `${fx.why}: got ${facts.hint.kind}`);
    assert.equal(facts.capture, null, fx.why);
  }
});

test("C13 coach wording: a piece that can be taken back is never called free or unprotected (hint and nudge, exact words)", async () => {
  assert.ok(coach.wording.length >= 4);
  for (const fx of coach.wording) {
    const startFen = fx.startFen ?? START_FEN;
    const facts = await hintAt(startFen, fx.moves, fx.colour);
    assert.equal(hintWords(facts.hint, 1), fx.idea, fx.why);
    const before = new Chess(startFen);
    for (const m of fx.moves.slice(0, -1)) before.move(moveOf(m));
    const nudge = facts.hint.kind === "capture" && facts.capture && isNewCapture(before.fen(), facts.capture) ? nudgeWords(facts.capture) : null;
    assert.equal(nudge, fx.nudge, fx.why);
  }
});

// ---- C12: the same answers on every run, idle and with both CPUs busy ----

const REPEAT = [
  ...unprotected.slice(0, 5).map((fx) => ({ label: `warn ${fx.id}`, run: () => warnAt(fx.fen, fx.played) })),
  ...patterns.negatives.filter((f) => f.type === "unprotected" && !f.notBetter).slice(0, 2).map((fx) => ({ label: `warn negative ${fx.played}`, run: () => warnAt(fx.fen, fx.played) })),
  ...coach.danger.slice(0, 3).map((fx) => ({ label: `danger ${fx.from}`, run: () => hintAt(fx.fen, [], colourOf(fx.fen)) })),
  ...patterns.positives.filter((f) => f.type === "capture").slice(0, 3).map((fx) => ({ label: `capture ${fx.id}`, run: () => hintAt(fx.fen, [], colourOf(fx.fen)) })),
  ...patterns.positives.filter((f) => f.type === "mate").slice(0, 2).map((fx) => ({ label: `mate ${fx.id}`, run: () => hintAt(fx.fen, [], colourOf(fx.fen)) })),
  ...coach.opening.slice(0, 2).map((fx) => ({ label: `opening ${fx.moves.join(" ")}`, run: () => hintAt(START_FEN, fx.moves, fx.colour) })),
  ...coach.nothing.slice(0, 2).map((fx) => ({ label: `nothing ${fx.fen}`, run: () => hintAt(fx.fen, [], colourOf(fx.fen)) })),
];

// What the player would be told (and the move shown), without timings.
const told = (r) => JSON.stringify(r?.finding !== undefined
  ? { warn: r.finding && { piece: r.finding.lostPiece, square: r.finding.lostSquare } }
  : { hint: r?.hint, capture: r?.capture });

function busyCpus(n) {
  const code = "const end = Date.now() + 3600000; let x = 0; while (Date.now() < end) { x = (x + Math.sqrt(x + 1)) % 1e9; }";
  return Array.from({ length: n }, () => new Worker(code, { eval: true }));
}

test("C12 coach: the same position always gives the same hint and warning, 3 runs idle and 3 with both CPUs busy", async () => {
  const answers = new Map();
  const warnTimes = { idle: [], busy: [] };
  for (const mode of ["idle", "busy"]) {
    const workers = mode === "busy" ? busyCpus(2) : [];
    try {
      for (let run = 0; run < 3; run++) {
        for (const item of REPEAT) {
          const r = await item.run();
          if (r?.ms !== undefined) warnTimes[mode].push(r.ms);
          const t = told(r);
          if (!answers.has(item.label)) answers.set(item.label, t);
          assert.equal(t, answers.get(item.label), `${item.label} changed on ${mode} run ${run + 1}`);
        }
      }
    } finally {
      for (const w of workers) await w.terminate();
    }
  }
  for (const mode of ["idle", "busy"]) {
    const t = warnTimes[mode];
    console.log(`C12 ${mode}: warning check after the move: max ${Math.max(...t)} ms, median ${[...t].sort((a, b) => a - b)[t.length >> 1]} ms of ${BUDGET_MS} ms; every run: ${t.join(" ")}`);
  }
  assert.ok(Math.max(...warnTimes.idle) <= BUDGET_MS);
});
