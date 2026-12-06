// Picks the starter puzzles (Phase 2c) from the Lichess puzzle database (CC0).
// It reads the start of the compressed puzzle file, which you download yourself, for example:
//   curl -r 0-20000000 -o /tmp/puzzles/head.zst https://database.lichess.org/lichess_db_puzzle.csv.zst
//   node scripts/pick-puzzles.mjs /tmp/puzzles/head.zst public/data/puzzles.json data/puzzles/sources.tsv
// The chosen puzzles are committed in public/data/puzzles.json, with their sources in
// data/puzzles/sources.tsv (see data/puzzles/SOURCE.md), so the game and the tests never
// download anything. This script is kept to show how they were chosen.
//
// Rules, applied in file order (agreed at the Phase 2c clarify gate):
//  - Rating 1000 or less, RatingDeviation 100 or less, Popularity 80 or more, NbPlays 500 or more.
//  - Theme mateIn1 (mate1), mateIn2 (mate2), or hangingPiece with no mate theme (hanging).
//  - The puzzle's first move (the opponent's) is legal, and no move of the player's is a
//    promotion to anything but a queen (the board promotes to a queen in puzzles).
//  - mate1: the player's one move is checkmate (plain code). mate2: the player's first move forces
//    mate next move (plain code, every reply tried) and the last move is checkmate.
//  - hanging: at every player move a 2 s search's best move is the solution move.
//  - 120 mate1, 120 hanging and 60 mate2.
import { readFileSync, writeFileSync } from "node:fs";
import { createZstdDecompress } from "node:zlib";
import { Chess } from "../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { forcesMateInTwo, moveOf } from "../public/js/patterns.js";
import { createNodeEngine } from "../test/engine/node-engine.mjs";

export const WANT = { mate1: 120, hanging: 120, mate2: 60 };
export const LIMITS = { maxRating: 1000, maxDeviation: 100, minPopularity: 80, minPlays: 500 };
const DEEP_MS = Number(process.env.DEEP_MS ?? 2000);

// The theme a puzzle row is picked for, or null.
export function themeOf(themesText) {
  const themes = themesText.split(" ");
  const mateTheme = themes.some((t) => t.startsWith("mate") || t.endsWith("Mate"));
  if (themes.includes("mateIn1")) return "mate1";
  if (themes.includes("mateIn2")) return "mate2";
  if (themes.includes("hangingPiece") && !mateTheme) return "hanging";
  return null;
}

// Plain-code checks that need no engine. Returns true when the puzzle keeps the rules.
export function plainChecks(theme, fen, moves) {
  const chess = new Chess(fen);
  const playerMoves = moves.filter((_, i) => i % 2 === 1);
  if (playerMoves.some((m) => m.length === 5 && m[4] !== "q")) return false;
  const positions = [];
  for (const m of moves) {
    positions.push(chess.fen());
    try {
      chess.move(moveOf(m));
    } catch {
      return false;
    }
  }
  if (theme === "mate1") return moves.length === 2 && chess.isCheckmate();
  if (theme === "mate2") return moves.length === 4 && chess.isCheckmate() && forcesMateInTwo(positions[1], moves[1]);
  return moves.length >= 2 && moves.length % 2 === 0;
}

async function readCsv(path) {
  const buf = readFileSync(path).subarray(12); // skip the seekable-format frame at the start
  const out = [];
  await new Promise((resolve) => {
    const z = createZstdDecompress();
    z.on("data", (c) => out.push(c));
    z.on("end", resolve);
    z.on("error", resolve); // the file is cut short on purpose
    z.end(buf);
  });
  return Buffer.concat(out).toString("utf8").split("\n").slice(1);
}

async function main() {
  const [input, output, sourcesOut] = process.argv.slice(2);
  const rows = await readCsv(input);
  const engine = await createNodeEngine();
  const picked = { mate1: [], hanging: [], mate2: [] };
  const sources = [];
  let looked = 0;
  for (const row of rows) {
    const [id, fen, movesText, rating, deviation, popularity, plays, themesText, url] = row.split(",");
    if (!id || !fen || !movesText || !url || !themesText) continue;
    if (!(Number(rating) <= LIMITS.maxRating && Number(deviation) <= LIMITS.maxDeviation
      && Number(popularity) >= LIMITS.minPopularity && Number(plays) >= LIMITS.minPlays)) continue;
    const theme = themeOf(themesText);
    if (!theme || picked[theme].length >= WANT[theme]) continue;
    const moves = movesText.split(" ");
    if (!plainChecks(theme, fen, moves)) continue;
    if (theme === "hanging") {
      looked++;
      const chess = new Chess(fen);
      let ok = true;
      for (let i = 0; i < moves.length; i++) {
        if (i % 2 === 1) {
          await engine.newGame();
          const r = await engine.search(chess.fen(), { skillLevel: 20, multiPv: 1, movetimeMs: DEEP_MS, withPv: true });
          const best = (r.lines.find((l) => l.multipv === 1) ?? r.lines[0])?.move ?? r.bestMove;
          if (best !== moves[i]) {
            ok = false;
            break;
          }
        }
        chess.move(moveOf(moves[i]));
      }
      if (!ok) continue;
    }
    picked[theme].push({ id, fen, moves: movesText, rating: Number(rating) });
    sources.push([id, theme, rating, url, themesText].join("\t"));
    if (Object.keys(WANT).every((t) => picked[t].length >= WANT[t])) break;
  }
  engine.terminate();
  for (const t of Object.keys(WANT)) if (picked[t].length < WANT[t]) throw new Error(`only ${picked[t].length} ${t} puzzles`);
  const data = {
    source: "Lichess puzzle database (CC0), https://database.lichess.org/#puzzles. Picked by scripts/pick-puzzles.mjs; see data/puzzles/SOURCE.md.",
    ...picked,
  };
  writeFileSync(output, `${JSON.stringify(data, null, 1)}\n`);
  writeFileSync(sourcesOut, `id\ttheme\trating\tgame\tthemes\n${sources.join("\n")}\n`);
  console.log(`picked ${picked.mate1.length} mate1, ${picked.hanging.length} hanging, ${picked.mate2.length} mate2; ${looked} hanging puzzles searched`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
