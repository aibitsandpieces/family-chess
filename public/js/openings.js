// Opening names: look up the current position in the Lichess opening names data.

// The key for a position: piece placement, side to move, castling rights and
// en passant square. Move counters are left out so transpositions match.
export function positionKey(fen) {
  return fen.split(" ").slice(0, 4).join(" ");
}

// fens: the FEN after each move of the game, in order (not including the start).
// Returns the name for the latest position that matches, or null if none has.
// So the name stays once the game leaves known positions, and an undo
// recalculates it from the moves that remain.
export function openingName(table, fens) {
  for (let i = fens.length - 1; i >= 0; i--) {
    const hit = table[positionKey(fens[i])];
    if (hit) return { eco: hit[0], name: hit[1] };
  }
  return null;
}
