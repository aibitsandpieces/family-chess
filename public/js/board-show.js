// Phase 2j (Version 11): the try boards (the lesson, practice cards, the mate line and puzzles) set
// their positions through here, so a wrong try is always taken back on the screen, not only in the
// board's own model.
//
// Why: cm-chessboard's setPosition(fen) compares the board's model with fen and, when they are
// equal, draws nothing. Every drawing goes through one animation queue run by requestAnimationFrame.
// So if the drawing ever falls behind the model (an animation that failed or was never painted), no
// later setPosition of the same position can repair it, and the player's wrong move stays on the
// screen while the words say "Not quite. Have one more go." (the owner's report, 15 December 2026,
// moving by tapping the piece, then the square).
//
// After every position set here, once the board has nothing more to draw, the pieces actually drawn
// are compared with the board's model and, if they differ, drawn again from the model with the
// vendored board's own view.redrawPieces(). That and the other parts read here (view.piecesGroup,
// the pieces' data-square and data-piece, positionAnimationsQueue) are internals of cm-chessboard
// 8.15.8: test/unit/board-show.test.mjs fails if a new version no longer has them. The position is
// also written to the board's data-board hook every time.
const STUCK_MS = 1000; // beyond its own animation, how long a position may take to be drawn
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const FILES = "abcdefgh";

// The placement part of a FEN for the pieces drawn on the board (hidden ones are not drawn).
export function drawnPlacement(board) {
  const grid = Array.from({ length: 8 }, () => Array(8).fill(""));
  for (const g of board.view.piecesGroup.querySelectorAll("g[data-square][data-piece]")) {
    if (g.getAttribute("visibility") === "hidden") continue;
    const square = g.getAttribute("data-square");
    const piece = g.getAttribute("data-piece");
    const file = FILES.indexOf(square[0]);
    const rank = Number(square[1]);
    if (file < 0 || !(rank >= 1 && rank <= 8)) continue;
    const letter = piece[1];
    grid[8 - rank][file] += piece[0] === "w" ? letter.toUpperCase() : letter.toLowerCase();
  }
  return grid.map((row) => {
    let out = "";
    let empty = 0;
    for (const cell of row) {
      if (cell === "") {
        empty++;
        continue;
      }
      if (empty) out += String(empty);
      empty = 0;
      out += cell.length === 1 ? cell : `(${cell})`; // two pieces drawn on one square never match
    }
    return out + (empty ? String(empty) : "");
  }).join("/");
}

const modelPlacement = (board) => board.getPosition().split(" ")[0];

// True when the board has no drawing waiting or running (its animation queue is empty).
export function boardIdle(board) {
  const q = board.positionAnimationsQueue;
  return !q || (q.queue.length === 0 && !q.workingOnPromise);
}

// Draws the pieces again from the board's model if the drawing differs from it. True if it did.
export function redrawIfBehind(board) {
  if (!board.view || !board.state) return false; // the board was destroyed
  if (drawnPlacement(board) === modelPlacement(board)) return false;
  board.view.redrawPieces();
  return true;
}

// Waits until the board has nothing more to draw, or ms have passed. True if it is idle.
async function idleWithin(board, ms) {
  const end = Date.now() + ms;
  while (!boardIdle(board)) {
    if (Date.now() >= end) return false;
    await wait(16);
  }
  return true;
}

// Sets the board to fen (with the board's own animation when animated), waits until the board has
// drawn it and has nothing more to draw (the player's own try included), then makes sure the pieces
// drawn are the position's. A drawing that never finishes is repaired after a short limit, and again
// whenever it finishes.
// still(): false once the screen, moment or card this was asked for has gone (nothing is set then).
export async function showOnBoard(board, fen, { animated = false, still = () => true } = {}) {
  // A try is judged inside the board's own move handler, before the board has moved the piece in its
  // model (it does that straight after the handler returns, in the same call from the browser's
  // event). Setting the position before then would be undone by the board's own move, so the position
  // is set in a microtask: it runs once that event's code has finished (the board's own move
  // included), and before the browser handles anything else. It used to wait for the next task, but
  // the callers switch the board's input on at once (Try again, a moment opening), and Chrome handles
  // a press before a waiting timer: a move made in that gap was judged against the old position and
  // lost (found by CI on pull request #11). Now the board's model always holds the position the try
  // is judged on before the next press can be handled; its drawing follows in the next frame.
  await Promise.resolve();
  if (!still()) return;
  const done = board.setPosition(fen, animated).then(() => true, () => true);
  const limit = (animated ? board.props.style.animationDuration : 0) + STUCK_MS;
  const started = Date.now();
  const inTime = (await Promise.race([done, wait(limit).then(() => false)])) && (await idleWithin(board, Math.max(0, limit - (Date.now() - started))));
  if (!still()) return; // the screen has gone meanwhile: what it shows now is not ours to repair
  // Repaired once nothing more is waiting to be drawn (drawing under a change still to come would
  // break its animation), or when the drawing has not finished in time (stuck).
  redrawIfBehind(board);
  if (!inTime) done.then(() => still() && boardIdle(board) && redrawIfBehind(board));
  board.context.dataset.board = board.getPosition();
}
