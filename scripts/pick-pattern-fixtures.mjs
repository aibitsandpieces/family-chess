// Picks the pattern finder's positive fixture positions from the Lichess puzzle database (CC0).
// It reads the start of the compressed puzzle file, which you download yourself, for example:
//   curl -r 0-3000000 -o /tmp/puzzles/head.zst https://database.lichess.org/lichess_db_puzzle.csv.zst
//   node scripts/pick-pattern-fixtures.mjs /tmp/puzzles/head.zst > candidates.json
// The chosen fixtures are committed in test/fixtures/patterns.json (see test/fixtures/SOURCE.md),
// so the tests never download anything. This script is kept to show how they were chosen.
//
// A puzzle's FEN is the position before the side to move makes a mistake (Moves[0]); Moves[1]
// is the answer. Rules, applied in file order:
//  unprotected: theme hangingPiece, not a mate theme; the answer captures a piece worth 3 or more;
//    Moves[0] captures nothing (so it is a piece left loose, not a trade that went wrong). The
//    fixture is the puzzle FEN with Moves[0] as the player's move.
//  capture: theme hangingPiece, not a mate theme; the answer captures a piece worth 3 or more.
//    The fixture is the position after Moves[0], where the player plays a quiet move instead.
//  (Mate themes are left out of both: allowing or missing a mate is a different finding.)
//  mate: theme mateIn1 or mateIn2. The fixture is the position after Moves[0], where the player
//    plays a quiet move instead.
import { readFileSync } from "node:fs";
import { createZstdDecompress } from "node:zlib";
import { Chess } from "../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { VALUE, loosePieces, uciOf } from "../public/js/patterns.js";

const PER_TYPE = Number(process.env.PER_TYPE ?? 14);

// The quiet move the player "plays instead" of the answer: the first legal move in chess.js order
// that captures nothing, gives no check, is not the answer, and leaves no piece of the player's
// that the opponent could win for 3 or more (so a different finding cannot take priority).
export function quietMove(fen, answer) {
  const chess = new Chess(fen);
  const me = chess.turn();
  for (const m of chess.moves({ verbose: true })) {
    if (m.captured || m.san.includes("+") || m.san.includes("#") || uciOf(m) === answer) continue;
    chess.move(m);
    const loose = loosePieces(chess.fen(), me, 3);
    chess.undo();
    if (loose.length === 0) return uciOf(m);
  }
  return null;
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

const rows = await readCsv(process.argv[2]);
const picked = { unprotected: [], capture: [], mate: [] };
for (const row of rows) {
  const [id, fen, movesText, rating, , , , themesText, url] = row.split(",");
  if (!id || !fen || !movesText || !url) continue;
  const moves = movesText.split(" ");
  const themes = themesText.split(" ");
  const chess = new Chess(fen);
  let first;
  try {
    first = chess.move({ from: moves[0].slice(0, 2), to: moves[0].slice(2, 4), promotion: moves[0][4] });
  } catch {
    continue;
  }
  const afterFirst = chess.fen();
  const answer = moves[1];
  const target = chess.get(answer.slice(2, 4));
  const source = { id, url, rating: Number(rating), themes: themesText };
  const mateTheme = themes.some((t) => t.startsWith("mate") || t.endsWith("Mate"));
  if (themes.includes("hangingPiece") && !mateTheme && target && VALUE[target.type] >= 3) {
    if (!first.captured && picked.unprotected.length < PER_TYPE) picked.unprotected.push({ ...source, fen, played: uciOf(first) });
    const quiet = quietMove(afterFirst, answer);
    if (quiet && picked.capture.length < PER_TYPE) picked.capture.push({ ...source, fen: afterFirst, played: quiet, answer });
  }
  if ((themes.includes("mateIn1") || themes.includes("mateIn2")) && picked.mate.length < PER_TYPE) {
    const quiet = quietMove(afterFirst, answer);
    if (quiet) picked.mate.push({ ...source, fen: afterFirst, played: quiet, answer, mateIn: themes.includes("mateIn1") ? 1 : 2 });
  }
  if (Object.values(picked).every((list) => list.length >= PER_TYPE)) break;
}
console.log(JSON.stringify(picked, null, 2));
