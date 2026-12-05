import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { Game } from "../../public/js/game.js";
import { openingName, positionKey } from "../../public/js/openings.js";
import { OUTPUT_FILE, SOURCE_FILES, buildOpenings } from "../../scripts/build-openings.mjs";

const table = JSON.parse(readFileSync(OUTPUT_FILE, "utf8"));

// The pinned Lichess files (commit 48a8c0e733facfdc9a3723fe882e51ec28014074).
const SOURCE_SHA256 = {
  "a.tsv": "3282e4c9155289a29224f9a85fba0decb46efa35c2fa5e39662d2ac48fb0f793",
  "b.tsv": "2744a3890879bd9dce79093147fe5b6c3a9d9d42a3388af698e67b6829be1c48",
  "c.tsv": "447bbd4b15d68067b150faf12bf66aa14b18582cf80d736aaa7c0081131806ef",
  "d.tsv": "1cf4057a8aece94f27bb3f278ad410ee2844831a642364eeceaafa091dbcceda",
  "e.tsv": "48c6f6645b031a5937c8386839debab0e2e48837251687ba1afb6369677f8546",
};

function nameAfter(moves) {
  const g = new Game({ colour: "white", level: "beginner" });
  for (const m of moves) g.apply(m);
  return openingName(table, g.fens);
}

test("openings: the source files are the pinned Lichess files", () => {
  for (const file of SOURCE_FILES) {
    const name = file.split("/").pop();
    assert.equal(createHash("sha256").update(readFileSync(file)).digest("hex"), SOURCE_SHA256[name], name);
  }
});

test("openings: regenerating from the pinned files gives exactly the committed openings.json", () => {
  assert.equal(buildOpenings(), readFileSync(OUTPUT_FILE, "utf8"));
});

test("openings: the position key leaves out the move counters", () => {
  assert.equal(positionKey("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1"),
    "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -");
});

test("C10 openings: names known positions after each move", () => {
  assert.equal(openingName(table, []), null);
  assert.equal(nameAfter(["e2e4"]).name, "King's Pawn Game");
  assert.equal(nameAfter(["e2e4", "e7e5", "g1f3", "b8c6", "f1c4"]).name, "Italian Game");
  assert.equal(nameAfter(["e2e4", "c7c5"]).name, "Sicilian Defense");
  assert.equal(nameAfter(["d2d4", "d7d5", "c2c4"]).name, "Queen's Gambit");
});

test("C10 openings: transpositions get the same name", () => {
  const viaKnight = nameAfter(["g1f3", "d7d5", "d2d4"]);
  assert.ok(viaKnight, "the position must have a name");
  assert.deepEqual(viaKnight, nameAfter(["d2d4", "d7d5", "g1f3"]));
  assert.equal(viaKnight.name, "Queen's Pawn Game: Zukertort Variation");
});

test("C10 openings: the last matched name stays once the game leaves known positions", () => {
  const g = new Game({ colour: "white", level: "beginner" });
  for (const m of ["e2e4", "e7e5", "g1f3", "b8c6", "f1c4"]) g.apply(m);
  assert.equal(openingName(table, g.fens).name, "Italian Game");
  for (const m of ["a8b8", "h1g1", "b8a8", "g1h1"]) {
    g.apply(m);
    assert.equal(table[positionKey(g.fen())], undefined, "this position must be out of the book");
    assert.equal(openingName(table, g.fens).name, "Italian Game");
  }
});

test("C10 openings: after an undo the name is worked out from the moves that remain", () => {
  const g = new Game({ colour: "white", level: "beginner" });
  for (const m of ["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "f8c5"]) g.apply(m);
  assert.equal(openingName(table, g.fens).name, "Italian Game: Giuoco Piano");
  g.undo();
  assert.equal(openingName(table, g.fens).name, "King's Knight Opening: Normal Variation");
  g.undo();
  assert.equal(openingName(table, g.fens).name, "King's Pawn Game");
});
