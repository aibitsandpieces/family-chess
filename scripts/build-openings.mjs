// Builds public/data/openings.json from the pinned Lichess opening TSV files.
// Run with: npm run openings
// Output: one object mapping a position key (the first four FEN fields) to [eco, name].
// When two lines reach the same position, the longer line (more specific) wins;
// on a tie, the first one in file order wins.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Chess } from "../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { positionKey } from "../public/js/openings.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const SOURCE_FILES = ["a", "b", "c", "d", "e"].map((x) => join(root, "data", "chess-openings", `${x}.tsv`));
export const OUTPUT_FILE = join(root, "public", "data", "openings.json");

export function sanMoves(pgn) {
  return pgn.split(/\s+/).filter((t) => t && !/^\d+\.+$/.test(t));
}

export function buildOpenings(files = SOURCE_FILES) {
  const best = new Map(); // key -> { eco, name, plies }
  for (const file of files) {
    const lines = readFileSync(file, "utf8").split("\n");
    const header = lines.shift().split("\t");
    if (header.join(",") !== "eco,name,pgn") throw new Error(`unexpected header in ${file}`);
    for (const line of lines) {
      if (!line.trim()) continue;
      const [eco, name, pgn] = line.split("\t");
      const chess = new Chess();
      const moves = sanMoves(pgn);
      for (const san of moves) chess.move(san);
      const key = positionKey(chess.fen());
      const seen = best.get(key);
      if (!seen || moves.length > seen.plies) best.set(key, { eco, name, plies: moves.length });
    }
  }
  const keys = [...best.keys()].sort();
  const body = keys.map((k) => `${JSON.stringify(k)}:${JSON.stringify([best.get(k).eco, best.get(k).name])}`);
  return `{\n${body.join(",\n")}\n}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const text = buildOpenings();
  writeFileSync(OUTPUT_FILE, text);
  console.log(`wrote ${Object.keys(JSON.parse(text)).length} positions to ${OUTPUT_FILE}`);
}
