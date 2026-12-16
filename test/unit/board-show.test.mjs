// Phase 2j (Version 11): board-show.js checks the pieces the board has drawn against its model and
// draws them again when they differ. It relies on internals of the vendored cm-chessboard 8.15.8,
// so this test fails if a new version (a Dependabot bump) no longer has them (agreed at the Phase 2j
// clarify gate, Q1 (b)). It also checks the comparison itself on a stand-in board.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ChessboardView } from "../../public/vendor/cm-chessboard@8.15.8/src/view/ChessboardView.js";
import { PromiseQueue } from "../../public/vendor/cm-chessboard@8.15.8/src/view/PositionAnimationsQueue.js";
import { boardIdle, drawnPlacement, redrawIfBehind } from "../../public/js/board-show.js";

const vendor = (file) => readFileSync(new URL(`../../public/vendor/cm-chessboard@8.15.8/src/${file}`, import.meta.url), "utf8");

test("2j C1 board-show: the vendored board still has what board-show.js uses (view.redrawPieces, view.piecesGroup, the pieces' data-square and data-piece, the animation queue)", () => {
  // Added after the Phase 2j fresh review: where a piece is drawn is read from its transform (which
  // the board's animation moves), against view.squareToPoint and the square's size.
  assert.equal(typeof ChessboardView.prototype.squareToPoint, "function", "ChessboardView.squareToPoint");
  assert.equal(typeof ChessboardView.prototype.redrawPieces, "function", "ChessboardView.redrawPieces");
  const view = vendor("view/ChessboardView.js");
  assert.match(view, /this\.piecesGroup = Svg\.addElement\(this\.piecesLayer, "g", \{class: "pieces"\}\)/, "view.piecesGroup, the group of drawn pieces");
  assert.match(view, /redrawPieces\(squares = this\.chessboard\.state\.position\.squares\)/, "redrawPieces() draws the model by default");
  const at = view.indexOf("drawPieceOnSquare(square, pieceName, hidden = false) {");
  assert.ok(at > 0, "drawPieceOnSquare");
  const draw = view.slice(at, at + 900);
  assert.match(draw, /pieceGroup\.setAttribute\("data-piece", pieceName\)/, "a drawn piece says which piece it is");
  assert.match(draw, /pieceGroup\.setAttribute\("data-square", square\)/, "a drawn piece says its square");
  assert.match(draw, /const point = this\.squareToPoint\(square\)[\s\S]*transform\.setTranslate\(point\.x, point\.y\)[\s\S]*pieceGroup\.transform\.baseVal\.appendItem\(transform\)/, "a drawn piece is placed by a translate to squareToPoint");
  assert.match(view, /this\.squareWidth = this\.innerWidth \/ 8/, "view.squareWidth");
  assert.match(view, /this\.squareHeight = this\.innerHeight \/ 8/, "view.squareHeight");
  const anim = vendor("view/PositionAnimationsQueue.js");
  assert.match(anim, /animatedItem\.element\.transform\.baseVal\.appendItem\(transform\)/, "a moving piece is moved by its transform");
  assert.match(anim, /animatedItem\.element\.style\.opacity = /, "a piece fades by its opacity");
  // added after the Phase 2j re-check: a dragged piece left behind is found and taken away
  const input = vendor("view/VisualMoveInput.js");
  assert.match(view, /this\.visualMoveInput = new VisualMoveInput\(this\)/, "view.visualMoveInput");
  assert.match(input, /isDragging\(\) \{/, "visualMoveInput.isDragging()");
  assert.match(input, /this\.draggablePiece = Svg\.createSvg\(document\.body\)\n\s*this\.draggablePiece\.classList\.add\("cm-chessboard-draggable-piece"\)/, "the dragged piece: its own picture on the page, with its class");
  assert.match(input, /if \(this\.draggablePiece\) \{\n\s*Svg\.removeElement\(this\.draggablePiece\)\n\s*this\.draggablePiece = null/, "the board takes it away only when it holds it");
  const board = vendor("Chessboard.js");
  assert.match(board, /this\.view = new ChessboardView\(this\)/, "chessboard.view");
  assert.match(board, /this\.positionAnimationsQueue = new PositionAnimationsQueue\(this\)/, "chessboard.positionAnimationsQueue");
  assert.match(board, /this\.context = context/, "chessboard.context, the board's element");
  const q = new PromiseQueue();
  assert.ok(Array.isArray(q.queue), "the queue's waiting list");
  assert.equal(q.workingOnPromise, false, "the queue says when it is drawing");
});

// A stand-in for the board: a model (a placement) and the pieces drawn. A drawn piece is
// [square it says, piece, hidden, square it is drawn on (the same by default), opacity].
const point = (square) => ({ x: "abcdefgh".indexOf(square[0]) * 10, y: (8 - Number(square[1])) * 10 });
function standIn(model, drawn) {
  const pieces = drawn.map(([square, piece, hidden, at = square, opacity = ""]) => {
    const p = at === "off" ? { x: -40, y: -40 } : point(at);
    return {
      getAttribute: (name) => ({ "data-square": square, "data-piece": piece, visibility: hidden ? "hidden" : null })[name],
      style: { opacity },
      transform: { baseVal: { numberOfItems: 1, getItem: () => ({ matrix: { e: p.x, f: p.y } }) } },
    };
  });
  const board = {
    redraws: 0,
    getPosition: () => model,
    positionAnimationsQueue: { queue: [], workingOnPromise: false },
    state: {},
    view: {
      piecesGroup: { querySelectorAll: () => pieces },
      squareToPoint: point,
      squareWidth: 10,
      squareHeight: 10,
      redrawPieces() {
        board.redraws++;
      },
    },
  };
  return board;
}

test("2j C1 board-show: the drawing is read as a placement; hidden pieces are not drawn; two pieces on one square never match", () => {
  assert.equal(drawnPlacement(standIn("", [["e1", "wk"], ["e8", "bk"], ["a2", "wp"]])), "4k3/8/8/8/8/8/P7/4K3");
  assert.equal(drawnPlacement(standIn("", [["e1", "wk"], ["e8", "bk"], ["a2", "wp", true]])), "4k3/8/8/8/8/8/8/4K3");
  assert.equal(drawnPlacement(standIn("", [["e1", "wk"], ["e1", "wq"]])), "8/8/8/8/8/8/8/4(KQ)3");
});

test("2j C1 board-show (fresh review): a piece is read where it is drawn, not where its data-square says; a fading or off-board piece never matches", () => {
  // a tapped move whose animation never ended: the pawn is drawn on a3 but still says a2
  assert.equal(drawnPlacement(standIn("", [["e1", "wk"], ["e8", "bk"], ["a2", "wp", false, "a3"]])), "4k3/8/8/8/8/P7/8/4K3");
  // part way between two squares it counts on the nearer one
  const half = standIn("", [["a2", "wp", false, "a2"]]);
  half.view.piecesGroup.querySelectorAll()[0].transform.baseVal.getItem = () => ({ matrix: { e: 0, f: 57 } });
  assert.equal(drawnPlacement(half), "8/8/8/8/8/8/P7/8");
  assert.equal(drawnPlacement(standIn("", [["a2", "wp", false, "a2", "0.4"]])), "8/8/8/8/8/8/(~P)7/8");
  assert.equal(drawnPlacement(standIn("", [["a2", "wp", false, "a2", "1"]])), "8/8/8/8/8/8/P7/8");
  assert.equal(drawnPlacement(standIn("", [["a2", "wp", false, "a2", "0"]])), "8/8/8/8/8/8/8/8", "faded out: not seen");
  assert.equal(drawnPlacement(standIn("", [["a2", "wp", false, "off"]])), "8/8/8/8/8/8/8/8 off P");
  const stuck = standIn("4k3/8/8/8/8/8/P7/4K3", [["e1", "wk"], ["e8", "bk"], ["a2", "wp", false, "a3"]]);
  assert.equal(redrawIfBehind(stuck), true, "drawn on a3, the model has a2: drawn again");
  assert.equal(stuck.redraws, 1);
  const faded = standIn("4k3/8/8/8/8/8/P7/4K3", [["e1", "wk"], ["e8", "bk"], ["a2", "wp", false, "a2", "0.5"]]);
  assert.equal(redrawIfBehind(faded), true, "a half-faded pawn: drawn again");
  // forced (the board did not finish drawing in time): drawn again even when it looks right
  const looksRight = standIn("4k3/8/8/8/8/8/P7/4K3", [["e1", "wk"], ["e8", "bk"], ["a2", "wp"]]);
  assert.equal(redrawIfBehind(looksRight, true), true);
  assert.equal(looksRight.redraws, 1);
});

test("2j C1 board-show: a drawing behind the model is drawn again; a drawing that matches is left alone; a board drawing something is busy", () => {
  const behind = standIn("4k3/8/8/8/8/8/P7/4K3", [["e1", "wk"], ["e8", "bk"], ["a3", "wp"]]);
  assert.equal(redrawIfBehind(behind), true);
  assert.equal(behind.redraws, 1);
  const same = standIn("4k3/8/8/8/8/8/P7/4K3", [["e1", "wk"], ["e8", "bk"], ["a2", "wp"]]);
  assert.equal(redrawIfBehind(same), false);
  assert.equal(same.redraws, 0);
  assert.equal(boardIdle(same), true);
  same.positionAnimationsQueue.workingOnPromise = true;
  assert.equal(boardIdle(same), false);
  same.positionAnimationsQueue = { queue: [{}], workingOnPromise: false };
  assert.equal(boardIdle(same), false);
});
