// Phase 2e truth script (criterion 6): every mate-in-two moment's whole line, re-checked. Not shipped.
//
//   node docs/phases/phase-2e-truth.mjs [ms]
//
// Sources, each counted on its own (agreed at the clarify gate, Q19):
//   messy   every mate-in-two finding (not only the three moments shown) of the nine messy games
//           (test/fixtures/messy-games.json), made exactly as the game makes them (analyseGame,
//           node-limited searches);
//   2b      the same for the Phase 2b truth games used by the Phase 2c truth check
//           (docs/phases/phase-2b-truth-games.json);
//   pattern the five mate-in-two pattern fixtures (test/fixtures/patterns.json);
//   puzzle  the 60 mate-in-two starter puzzles (public/data/puzzles.json), first move = the solution.
// For each moment, with the first move = the moment's better move:
//   - plain code (forcesMateInTwo) and an independent count written here both say that after the
//     first move every legal reply allows a checkmate (FLAG otherwise), so the words are true;
//   - the computer's reply (chooseDefence, node-limited, clean memory) is legal, comes from the
//     engine, is the same on a second run, and leaves a checkmate (FLAG otherwise);
//   - the checkmate shown (answerMate) is legal and is checkmate by an independent check; every legal
//     move after the reply is judged by the game (isMateMove) exactly as the independent check says;
//   - the fallback reply is legal and leaves a checkmate;
//   - a long time-limited search (2 s by default) of the position after the first move says the side
//     to move is mated after its reply (mate -1), else FLAG.
import { readFileSync } from "node:fs";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { createNodeEngine } from "../../test/engine/node-engine.mjs";
import { analyseGame, isMateMove, momentSentences } from "../../public/js/review.js";
import { forcesMateInTwo, moveOf, uciOf } from "../../public/js/patterns.js";
import { answerMate, chooseDefence, fallbackReply, fenAfter, makeLine, stepSentence } from "../../public/js/mate-line.js";

const MS = Number(process.argv[2] ?? 2000);
const engine = await createNodeEngine();
const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const counts = {};
const count = (source, key) => {
  counts[source] ??= { moments: 0, checks: 0, quiet: 0, replies: 0, matesJudged: 0, engineReplies: 0, flags: 0 };
  counts[source][key]++;
};
let flags = 0;
const flag = (source, text) => {
  flags++;
  count(source, "flags");
  console.log(`FLAG ${source} ${text}`);
};

// Independent of patterns.js and mate-line.js.
const isMate = (fen, uci) => {
  const c = new Chess(fen);
  try {
    c.move(moveOf(uci));
  } catch {
    return false;
  }
  return c.isCheckmate();
};
function everyReplyAllowsMate(fen, first) {
  const c = new Chess(fen);
  c.move(moveOf(first));
  if (c.isGameOver()) return false;
  return c.moves({ verbose: true }).every((r) => {
    const d = new Chess(c.fen());
    d.move(r);
    return d.moves({ verbose: true }).some((m) => isMate(d.fen(), uciOf(m)));
  });
}
async function deep(fen) {
  await engine.newGame();
  const r = await engine.search(fen, { skillLevel: 20, multiPv: 1, movetimeMs: MS, withPv: true });
  return r.lines.find((l) => l.multipv === 1) ?? r.lines[0];
}

async function checkMoment(source, label, fen, first) {
  count(source, "moments");
  const afterFirst = fenAfter(fen, first);
  count(source, new Chess(afterFirst).inCheck() ? "checks" : "quiet");
  const words = momentSentences({ type: "mate", mateIn: 2, played: first, better: first, playedPiece: "p", betterPiece: new Chess(fen).get(first.slice(0, 2)).type, moveNumber: 1 })[1];
  if (!words.includes("whatever the computer replies")) flag(source, `${label}: unexpected words: ${words}`);
  if (!forcesMateInTwo(fen, first)) flag(source, `${label}: plain code does not prove the first move ${first}`);
  if (!everyReplyAllowsMate(fen, first)) flag(source, `${label}: the independent count finds a reply with no checkmate after ${first}`);
  const legalReplies = new Chess(afterFirst).moves({ verbose: true }).map(uciOf);
  count(source, "replies");
  const a = await chooseDefence(engine, afterFirst);
  const b = await chooseDefence(engine, afterFirst);
  if (a.by === "engine") count(source, "engineReplies");
  else flag(source, `${label}: the reply came from the fallback with a working engine`);
  if (a.reply !== b.reply) flag(source, `${label}: the reply differs between runs (${a.reply}, ${b.reply})`);
  if (!legalReplies.includes(a.reply)) flag(source, `${label}: the reply ${a.reply} is not legal`);
  const afterReply = fenAfter(afterFirst, a.reply);
  const shown = answerMate(afterReply);
  if (!shown) flag(source, `${label}: no checkmate after the reply ${a.reply}`);
  else {
    if (!isMate(afterReply, shown.move)) flag(source, `${label}: the checkmate shown ${shown.move} is not checkmate`);
    const line = makeLine(fen, first, a.reply, shown.move);
    if (!line) flag(source, `${label}: the line could not be made`);
    else for (let s = 1; s <= 3; s++) if (/[{}]/.test(stepSentence(line, s))) flag(source, `${label}: step ${s} has an unfilled gap`);
  }
  for (const m of new Chess(afterReply).moves({ verbose: true })) {
    count(source, "matesJudged");
    const uci = uciOf(m);
    if (isMateMove(afterReply, uci) !== isMate(afterReply, uci)) flag(source, `${label}: the game judges ${uci} wrongly after ${a.reply}`);
  }
  const fb = fallbackReply(afterFirst);
  if (!legalReplies.includes(fb) || !answerMate(fenAfter(afterFirst, fb))) flag(source, `${label}: the fallback reply ${fb} is not legal or leaves no checkmate`);
  const long = await deep(afterFirst);
  if (!(long && long.mate === -1)) flag(source, `${label}: the ${MS} ms search does not say mate after ${first} (mate ${long?.mate}, cp ${long?.cp})`);
  console.log(`${source} ${label}: ${first} ${new Chess(afterFirst).inCheck() ? "check" : "quiet"}, reply ${a.reply} (${legalReplies.length} legal), mate ${shown?.move}, fallback ${fb}, long mate ${long?.mate}`);
}

// ---- games ----
const games = [
  ...read("../../test/fixtures/messy-games.json").games.map((g) => ({ ...g, from: "messy" })),
  ...read("./phase-2b-truth-games.json").games.map((g) => ({ ...g, colour: g.playerColour, from: "2b" })),
];
for (const g of games) {
  const game = { startFen: g.startFen ?? new Chess().fen(), moves: g.moves, colour: g.colour ?? g.playerColour };
  const findings = await analyseGame({ engine, game });
  const mates = findings.filter((f) => f.type === "mate" && f.mateIn === 2);
  console.log(`game ${g.from} ${g.seed}: ${findings.length} findings, ${mates.length} mate in two`);
  for (const f of mates) await checkMoment(g.from, `${g.seed} ply ${f.ply} played ${f.played}`, f.fenBefore, f.better);
  counts[g.from] ??= { moments: 0, checks: 0, quiet: 0, replies: 0, matesJudged: 0, engineReplies: 0, flags: 0 };
}

// ---- pattern fixtures and puzzles ----
for (const x of read("../../test/fixtures/patterns.json").positives.filter((p) => p.type === "mate" && p.mateIn === 2)) {
  await checkMoment("pattern", x.id, x.fen, x.answer);
}
for (const x of read("../../public/data/puzzles.json").mate2) {
  const moves = x.moves.split(" ");
  await checkMoment("puzzle", x.id, fenAfter(x.fen, moves[0]), moves[1]);
}

console.log(`SUMMARY ${JSON.stringify({ ms: MS, flags, counts })}`);
engine.terminate();
