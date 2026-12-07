// The pieces each side has taken and who is ahead in material (Phase 2d), in plain code. No words.
// Taken pieces come from the game's moves (an en passant capture is a pawn; a promoted piece that is
// taken counts as the piece it became). The material difference comes from the pieces on the board
// (P 1, N 3, B 3, R 5, Q 9; kings not counted), so a promotion counts correctly.

export const TAKEN_ORDER = ["q", "r", "b", "n", "p"];
export const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

const sortTaken = (list) => [...list].sort((a, b) => TAKEN_ORDER.indexOf(a) - TAKEN_ORDER.indexOf(b));

// history: chess.js verbose moves. Returns the pieces taken by white ("w") and by black ("b").
export function takenPieces(history) {
  const taken = { w: [], b: [] };
  for (const m of history) if (m.captured) taken[m.color].push(m.captured);
  return { w: sortTaken(taken.w), b: sortTaken(taken.b) };
}

// White's material minus black's, from the placement field of a FEN.
export function materialDifference(fen) {
  let diff = 0;
  for (const ch of fen.split(" ")[0]) {
    const v = VALUES[ch.toLowerCase()];
    if (v === undefined) continue;
    diff += ch === ch.toUpperCase() ? v : -v;
  }
  return diff;
}

// Phase 2d (C3b, the owner's request): what the last move on the board took, if anything, worked out
// from the move itself: who took it, the piece taken (for a promotion with capture, the piece taken,
// not the new piece) and the square it stood on (for en passant, the square the pawn left).
export function lastCapture(history, playerColour) {
  const m = history.at(-1);
  if (!m || !m.captured) return null;
  const square = m.flags.includes("e") ? `${m.to[0]}${m.from[1]}` : m.to;
  return { by: m.color === playerColour[0] ? "player" : "computer", piece: m.captured, square };
}

// What the two name bars show for a game: for each side ("player", "computer"), the pieces it has
// taken and how many points it is ahead (0 when it is not ahead).
export function barsFor(chess, playerColour) {
  const taken = takenPieces(chess.history({ verbose: true }));
  const diff = materialDifference(chess.fen());
  const p = playerColour[0];
  const playerAhead = p === "w" ? diff : -diff;
  return {
    player: { taken: taken[p], ahead: Math.max(playerAhead, 0) },
    computer: { taken: taken[p === "w" ? "b" : "w"], ahead: Math.max(-playerAhead, 0) },
  };
}
