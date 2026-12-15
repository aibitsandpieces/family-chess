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
  assert.equal(typeof ChessboardView.prototype.redrawPieces, "function", "ChessboardView.redrawPieces");
  const view = vendor("view/ChessboardView.js");
  assert.match(view, /this\.piecesGroup = Svg\.addElement\(this\.piecesLayer, "g", \{class: "pieces"\}\)/, "view.piecesGroup, the group of drawn pieces");
  assert.match(view, /redrawPieces\(squares = this\.chessboard\.state\.position\.squares\)/, "redrawPieces() draws the model by default");
  const at = view.indexOf("drawPieceOnSquare(square, pieceName, hidden = false) {");
  assert.ok(at > 0, "drawPieceOnSquare");
  const draw = view.slice(at, at + 400);
  assert.match(draw, /pieceGroup\.setAttribute\("data-piece", pieceName\)/, "a drawn piece says which piece it is");
  assert.match(draw, /pieceGroup\.setAttribute\("data-square", square\)/, "a drawn piece says its square");
  const board = vendor("Chessboard.js");
  assert.match(board, /this\.view = new ChessboardView\(this\)/, "chessboard.view");
  assert.match(board, /this\.positionAnimationsQueue = new PositionAnimationsQueue\(this\)/, "chessboard.positionAnimationsQueue");
  assert.match(board, /this\.context = context/, "chessboard.context, the board's element");
  const q = new PromiseQueue();
  assert.ok(Array.isArray(q.queue), "the queue's waiting list");
  assert.equal(q.workingOnPromise, false, "the queue says when it is drawing");
});

// A stand-in for the board: a model (a placement) and the pieces drawn.
function standIn(model, drawn) {
  const pieces = drawn.map(([square, piece, hidden]) => ({ getAttribute: (name) => ({ "data-square": square, "data-piece": piece, visibility: hidden ? "hidden" : null })[name] }));
  const board = {
    redraws: 0,
    getPosition: () => model,
    positionAnimationsQueue: { queue: [], workingOnPromise: false },
    state: {},
    view: {
      piecesGroup: { querySelectorAll: () => pieces },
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
