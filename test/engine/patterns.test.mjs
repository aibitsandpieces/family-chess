// Acceptance criteria 1 and 2: the pattern finder, with the real engine confirming, finds every
// positive fixture and reports none of the negative ones. Same engine file and settings as the
// browser. Fixtures and their sources: test/fixtures/patterns.json and test/fixtures/SOURCE.md.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { analyseGame } from "../../public/js/review.js";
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
      if (found.some((f) => f.type === type)) wrong.push(`${fx.fen} ${fx.played}: ${fx.why}`);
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

test("C6 patterns (a): a queen lost for a rook and a pawn is named that way, not as a queen for a pawn", async () => {
  // fix round 3 review: after Bxd8 Black takes the h1 rook, having already taken a pawn with h5g4
  const found = await findingsFor({ fen: "r2qkb1r/1bpp1pp1/8/n3p1Bp/2pP2P1/8/PP2PPP1/RN1QKBNR b KQkq - 1 11", played: "h5g4" });
  const a = found.find((f) => f.type === "unprotected");
  assert.ok(a, "the queen is lost");
  assert.equal(a.lostPiece, "q");
  assert.deepEqual(a.forPieces, ["r", "p"]);
  assert.ok(a.points >= 3);
});
