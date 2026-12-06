// Acceptance criteria 1 and 2: the pattern finder, with the real engine confirming, finds every
// positive fixture and reports none of the negative ones. Same engine file and settings as the
// browser. Fixtures and their sources: test/fixtures/patterns.json and test/fixtures/SOURCE.md.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { analyseGame, momentSentences } from "../../public/js/review.js";
import { VALUE } from "../../public/js/patterns.js";
import { createNodeEngine } from "./node-engine.mjs";

const fixtures = JSON.parse(readFileSync(new URL("../fixtures/patterns.json", import.meta.url), "utf8"));
const engine = await createNodeEngine();
after(() => engine.terminate());

async function findingsFor(fx) {
  const colour = new Chess(fx.fen).turn() === "w" ? "white" : "black";
  return analyseGame({ engine, game: { startFen: fx.fen, moves: [fx.played], colour } });
}

const LABEL = { unprotected: "(a) left a piece unprotected", capture: "(b) missed a free capture", mate: "(c) missed a mate" };

for (const type of ["unprotected", "capture", "mate"]) {
  const positives = fixtures.positives.filter((f) => f.type === type);
  const negatives = fixtures.negatives.filter((f) => f.type === type);

  test(`C1 patterns ${LABEL[type]}: finds all ${positives.length} fixture positions (at least 10)`, async () => {
    assert.ok(positives.length >= 10);
    const missed = [];
    for (const fx of positives) {
      const found = await findingsFor(fx);
      const hit = found.find((f) => f.type === type);
      if (!hit) missed.push(`${fx.id ?? fx.fen} ${fx.url ?? fx.played}: found ${JSON.stringify(found.map((f) => f.type))}`);
      else if (fx.answer && type === "mate") assert.ok(hit.better, fx.id);
    }
    console.log(`${type}: ${positives.length - missed.length} of ${positives.length} found${missed.length ? `; missed: ${missed.join(" | ")}` : ""}`);
    assert.deepEqual(missed, []);
  });

  test(`C2 patterns ${LABEL[type]}: reports none of the ${negatives.length} look-alike positions (at least 5)`, async () => {
    assert.ok(negatives.length >= 5);
    const wrong = [];
    for (const fx of negatives) {
      const found = await findingsFor(fx);
      // a look-alike with notBetter forbids only a finding that names that better move
      const bad = found.filter((f) => f.type === type && (!fx.notBetter || f.better === fx.notBetter));
      if (bad.length) wrong.push(`${fx.fen} ${fx.played}: ${fx.why}`);
    }
    assert.deepEqual(wrong, []);
  });
}

test("C1 patterns: every positive fixture records its source", () => {
  for (const fx of fixtures.positives) {
    if (fx.source === "hand-built") {
      assert.ok(fx.why.length > 10);
      continue;
    }
    assert.equal(fx.source, "Lichess puzzle database (CC0)");
    assert.match(fx.url, /^https:\/\/lichess\.org\//);
    assert.match(fx.id, /^\w{5}$/);
  }
  for (const fx of fixtures.negatives) assert.ok(fx.source === "hand-built" && fx.why.length > 10);
});

test("C6 patterns (a): a queen lost after taking a pawn, with a rook won back later, is never called a queen for a pawn", async () => {
  // fix round 3 review: after Bxd8 Black takes the h1 rook, having already taken a pawn with h5g4
  const found = await findingsFor({ fen: "r2qkb1r/1bpp1pp1/8/n3p1Bp/2pP2P1/8/PP2PPP1/RN1QKBNR b KQkq - 1 11", played: "h5g4" });
  const a = found.find((f) => f.type === "unprotected");
  assert.ok(a, "the queen is lost");
  assert.equal(a.lostPiece, "q");
  assert.ok(a.points >= 3);
  // fix round 4: what comes back is named only if it adds up to the loss; never "a queen for a pawn"
  assert.doesNotMatch(momentSentences(a).join(" "), /for a pawn\./);
  if (a.forPieces.length) assert.equal(VALUE.q - a.forPieces.reduce((t, p) => t + VALUE[p], 0), a.points);
});

// fix round 4: "for a ..." names only what really comes back
const sentenceFor = async (fen, played) => {
  const found = await findingsFor({ fen, played });
  const a = found.find((f) => f.type === "unprotected");
  return a ? { a, text: momentSentences(a).join(" ") } : null;
};
test("C6 patterns (a): pieces won back are named only when they add up to the loss", async () => {
  const queen = await sentenceFor("rnb1kbnr/ppp1pppp/8/3q4/8/5N2/PP1PPPPP/RNBQKB1R b KQkq - 1 3", "d5d3");
  assert.ok(queen, "the queen is lost");
  assert.match(queen.text, /That left your queen on d3 unprotected\. The pawn on e2 could take it for free, so you could lose a queen\./);
  const rook = await sentenceFor("2b1k1n1/p2p3p/n7/2pNp1p1/1rp1P3/P1B3Np/4KP2/R6R b - - 0 25", "g8h6");
  assert.ok(rook, "the rook is lost");
  assert.doesNotMatch(rook.text, /for a knight/);
  assert.doesNotMatch(rook.text, /unprotected|for free/, "the rook on b4 was guarded by the c5 pawn");
  for (const r of [queen, rook, await sentenceFor("rnbqk1nr/pp1p2bp/4p1P1/2P2p2/R7/6P1/PPP1PP2/RNBQKBN1 w Qkq - 0 9", "a4g4")]) {
    if (!r || !r.a.forPieces.length) continue;
    assert.equal(VALUE[r.a.lostPiece] - r.a.forPieces.reduce((t, p) => t + VALUE[p], 0), r.a.points, r.text);
  }
});
