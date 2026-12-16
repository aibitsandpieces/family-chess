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
// vendored board's own view.redrawPieces(); if the board has not finished drawing in time, they are
// drawn again without comparing. "Drawn" means where each piece really is on the screen: the board
// moves a piece by its transform and changes its data-square only when the animation ends, so an
// animation that never ends leaves a piece drawn on one square and named on another (found by the
// Phase 2j fresh review, a tapped move). A piece fading in or out is not counted as drawn right.
// That and the other parts read here (view.piecesGroup, view.squareToPoint, view.squareWidth and
// squareHeight, the pieces' data-piece and transform, positionAnimationsQueue, and since the re-check
// view.visualMoveInput with isDragging() and draggablePiece, and the dragged piece's class
// cm-chessboard-draggable-piece) are internals of
// cm-chessboard 8.15.8: test/unit/board-show.test.mjs fails if a new version no longer has them.
// The position is also written to the board's data-board hook every time.
const STUCK_MS = 1000; // beyond its own animation, how long a position may take to be drawn
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const FILES = "abcdefgh";

// The square a piece is drawn on, from where its transform puts it (null: off every square).
function drawnSquare(board, g) {
  const list = g.transform.baseVal;
  let x = 0;
  let y = 0;
  for (let i = 0; i < list.numberOfItems; i++) {
    const m = list.getItem(i).matrix;
    x += m.e;
    y += m.f;
  }
  const { view } = board;
  for (let f = 0; f < 8; f++) {
    for (let r = 1; r <= 8; r++) {
      const square = FILES[f] + r;
      const p = view.squareToPoint(square);
      if (Math.abs(p.x - x) < view.squareWidth / 2 && Math.abs(p.y - y) < view.squareHeight / 2) return square;
    }
  }
  return null;
}

// The placement part of a FEN for the pieces drawn on the board, where they are really drawn
// (hidden or fully faded ones are not drawn; a piece off the board, part faded or two on one
// square never match).
export function drawnPlacement(board) {
  const grid = Array.from({ length: 8 }, () => Array(8).fill(""));
  let off = "";
  for (const g of board.view.piecesGroup.querySelectorAll("g[data-piece]")) {
    if (g.getAttribute("visibility") === "hidden") continue;
    const piece = g.getAttribute("data-piece");
    let letter = piece[0] === "w" ? piece[1].toUpperCase() : piece[1].toLowerCase();
    const opacity = g.style && g.style.opacity !== "" && g.style.opacity !== undefined ? Number(g.style.opacity) : 1;
    if (opacity <= 0) continue; // faded out: not seen
    if (opacity < 1) letter = `~${letter}`; // part way in or out: not drawn as the position
    const square = drawnSquare(board, g);
    if (!square) {
      off += letter;
      continue;
    }
    const file = FILES.indexOf(square[0]);
    const rank = Number(square[1]);
    grid[8 - rank][file] += letter;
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
  }).join("/") + (off ? ` off ${off}` : "");
}

const modelPlacement = (board) => board.getPosition().split(" ")[0];

// True when the board has no drawing waiting or running (its animation queue is empty).
export function boardIdle(board) {
  const q = board.positionAnimationsQueue;
  return !q || (q.queue.length === 0 && !q.workingOnPromise);
}

// Removes a dragged piece the board has left behind (after the Phase 2j re-check). The board draws a
// piece being dragged as its own picture on the page, outside its pieces, and takes it away only once
// its move has been drawn; when its drawing is stuck, the picture stays where the player let go. One
// the player is dragging right now is never touched. True if one was removed.
export function clearLeftoverDrag(board) {
  const input = board.view?.visualMoveInput;
  if (!input || input.isDragging()) return false;
  const left = [...document.querySelectorAll(".cm-chessboard-draggable-piece")];
  for (const element of left) element.remove();
  input.draggablePiece = null; // so the board does not try to take it away again
  return left.length > 0;
}

// Draws the pieces again from the board's model if the drawing differs from it, or always when
// force is set (the board has not finished drawing in time; then a dragged piece left behind goes
// too). True if it did.
export function redrawIfBehind(board, force = false) {
  if (!board.view || !board.state) return false; // the board was destroyed
  if (!force && drawnPlacement(board) === modelPlacement(board)) return false;
  if (force) clearLeftoverDrag(board);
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
// drawn are the position's. A drawing that does not finish in time is drawn again after a short limit,
// and checked again whenever it finishes.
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
  // break its animation), or when the drawing has not finished in time (stuck): then it is drawn
  // again from the model without comparing, since a drawing stuck part way cannot be trusted.
  redrawIfBehind(board, !inTime);
  if (!inTime) done.then(() => still() && boardIdle(board) && redrawIfBehind(board));
  board.context.dataset.board = board.getPosition();
}
