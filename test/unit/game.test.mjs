import { test } from "node:test";
import assert from "node:assert/strict";
import { Game, START_FEN } from "../../public/js/game.js";

const newGame = (extra = {}) => new Game({ colour: "white", level: "beginner", ...extra });

test("C1 Game: starts from the standard starting position", () => {
  assert.equal(newGame().fen(), "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1");
  assert.equal(START_FEN, "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1");
});

test("C2 Game: accepts white or black and the three levels, and rejects anything else", () => {
  for (const colour of ["white", "black"]) for (const level of ["beginner", "improver", "club"]) new Game({ colour, level });
  assert.throws(() => new Game({ colour: "random", level: "beginner" }));
  assert.throws(() => new Game({ colour: "white", level: "grandmaster" }));
});

test("C3 Game: the player may only make legal moves, and only on their turn", () => {
  const g = newGame();
  assert.equal(g.playerMove("e2", "e5"), null);
  assert.equal(g.playerMove("e7", "e5"), null); // not the player's piece
  assert.equal(g.fen(), START_FEN);
  assert.ok(g.playerMove("e2", "e4"));
  assert.equal(g.playerMove("d2", "d4"), null); // computer's turn now
  assert.equal(g.playerMove("e7", "e5"), null); // and its pieces are not the player's to move
  const black = new Game({ colour: "black", level: "club" });
  assert.equal(black.playerMove("e7", "e5"), null); // white (the computer) moves first
});

test("C4 Game: castling on both sides", () => {
  const fen = "r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1";
  const short = newGame({ startFen: fen });
  assert.ok(short.playerMove("e1", "g1"));
  assert.match(short.fen(), /^r3k2r\/pppppppp\/8\/8\/8\/8\/PPPPPPPP\/R4RK1 b kq/);
  const long = newGame({ startFen: fen });
  assert.ok(long.playerMove("e1", "c1"));
  assert.match(long.fen(), /\/2KR3R b kq/);
  const computer = new Game({ colour: "black", level: "club", startFen: fen });
  computer.computerMove("e1g1");
  assert.match(computer.fen(), /R4RK1 b kq/);
});

test("C4 Game: en passant, for the player and for the computer", () => {
  const g = newGame({ startFen: "rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3" });
  assert.ok(g.playerMove("e5", "d6"));
  assert.equal(g.fen().split(" ")[0], "rnbqkbnr/ppp1pppp/3P4/8/8/8/PPPP1PPP/RNBQKBNR");
  const c = new Game({ colour: "white", level: "club", startFen: "rnbqkbnr/pppp1ppp/8/8/3Pp3/8/PPP1PPPP/RNBQKBNR b KQkq d3 0 3" });
  c.computerMove("e4d3");
  assert.equal(c.fen().split(" ")[0], "rnbqkbnr/pppp1ppp/8/8/8/3p4/PPP1PPPP/RNBQKBNR");
});

test("C4 Game: promotion with a choice of piece, for the player and for the computer", () => {
  const fen = "8/P7/8/8/8/8/k7/4K3 w - - 0 1";
  for (const piece of ["q", "r", "b", "n"]) {
    const g = newGame({ startFen: fen });
    assert.ok(g.isPromotion("a7", "a8"));
    assert.ok(g.playerMove("a7", "a8", piece));
    assert.equal(g.chess.get("a8").type, piece);
  }
  assert.equal(newGame({ startFen: fen }).playerMove("a7", "a8"), null); // a piece must be chosen
  const c = new Game({ colour: "black", level: "club", startFen: fen });
  c.computerMove("a7a8n");
  assert.equal(c.chess.get("a8").type, "n");
});

test("C5 Game: checkmate ends the game with a winner", () => {
  const g = newGame({ startFen: "k7/8/1K6/8/8/8/8/7Q w - - 0 1" });
  g.playerMove("h1", "h8");
  assert.deepEqual(g.result(), { winner: "white", reason: "checkmate" });
  assert.ok(g.isOver());
  assert.ok(!g.isPlayerTurn() && !g.isComputerTurn());
});

test("C5 Game: stalemate, insufficient material, threefold repetition and the fifty-move rule end the game as draws", () => {
  const stalemate = newGame({ startFen: "k7/8/1K6/8/8/8/8/2Q5 w - - 0 1" });
  stalemate.playerMove("c1", "c7");
  assert.deepEqual(stalemate.result(), { winner: null, reason: "stalemate" });

  const insufficient = newGame({ startFen: "k7/8/8/8/8/8/1n6/K1B5 w - - 0 1" });
  insufficient.playerMove("a1", "b2");
  assert.deepEqual(insufficient.result(), { winner: null, reason: "insufficient" });

  const threefold = new Game({ colour: "black", level: "beginner", moves: ["g1f3", "g8f6", "f3g1", "f6g8", "g1f3", "g8f6", "f3g1"] });
  assert.equal(threefold.result(), null);
  threefold.playerMove("f6", "g8");
  assert.deepEqual(threefold.result(), { winner: null, reason: "threefold" });

  const fifty = newGame({ startFen: "k7/8/8/8/8/8/8/K6R w - - 99 80" });
  assert.equal(fifty.result(), null);
  fifty.playerMove("h1", "h2");
  assert.deepEqual(fifty.result(), { winner: null, reason: "fifty" });
});

test("C5 C12 Game: resignation ends the game; no moves or undo after the game ends", () => {
  const g = newGame();
  g.playerMove("e2", "e4");
  g.computerMove("e7e5");
  assert.ok(g.resign());
  assert.deepEqual(g.result(), { winner: "black", reason: "resignation" });
  assert.equal(g.playerMove("d2", "d4"), null);
  assert.throws(() => g.computerMove("d7d5"));
  assert.equal(g.canUndo(), false);
  assert.equal(g.undo(), 0);
  assert.equal(g.resign(), false);
});

test("C7 Game: an illegal computer move is refused", () => {
  const g = new Game({ colour: "black", level: "club" });
  assert.throws(() => g.computerMove("e2e5"), /illegal/);
  assert.throws(() => g.computerMove("e7e5"), /illegal/);
  assert.equal(g.fen(), START_FEN);
});

test("C9 Game: undo takes back the player's last move and the computer's reply, and counts", () => {
  const g = newGame();
  assert.equal(g.canUndo(), false);
  g.playerMove("e2", "e4");
  g.computerMove("e7e5");
  g.playerMove("g1", "f3");
  g.computerMove("b8c6");
  assert.equal(g.undo(), 2);
  assert.deepEqual(g.moves, ["e2e4", "e7e5"]);
  assert.equal(g.undoCount, 1);
  assert.ok(g.isPlayerTurn());
  g.playerMove("d2", "d4"); // computer has not replied yet: undo takes back one half-move
  assert.equal(g.undo(), 1);
  assert.deepEqual(g.moves, ["e2e4", "e7e5"]);
  assert.equal(g.undoCount, 2);
  assert.equal(g.toJSON().undoCount, 2);
});

test("C9 Game: playing black, the computer's first move alone cannot be undone", () => {
  const g = new Game({ colour: "black", level: "beginner" });
  g.computerMove("e2e4");
  assert.equal(g.canUndo(), false);
  g.playerMove("e7", "e5");
  g.computerMove("g1f3");
  assert.equal(g.undo(), 2);
  assert.deepEqual(g.moves, ["e2e4"]);
});

test("C11 Game: a saved game rebuilds exactly, including colour, level and undo count", () => {
  const g = new Game({ colour: "black", level: "improver" });
  g.computerMove("d2d4");
  g.playerMove("g8", "f6");
  g.computerMove("c2c4");
  g.playerMove("e7", "e6");
  g.computerMove("b1c3");
  g.undo();
  const copy = Game.fromJSON(JSON.parse(JSON.stringify(g)));
  assert.equal(copy.fen(), g.fen());
  assert.equal(copy.colour, "black");
  assert.equal(copy.level, "improver");
  assert.equal(copy.undoCount, 1);
  assert.deepEqual(copy.moves, g.moves);
});

test("C11 Game: bad saved data is refused", () => {
  const good = newGame().toJSON();
  const bad = [
    null, 7, {}, { ...good, version: 2 }, { ...good, colour: "green" }, { ...good, level: "expert" },
    { ...good, undoCount: -1 }, { ...good, undoCount: 1.5 }, { ...good, moves: "e2e4" },
    { ...good, moves: ["e2e5"] }, { ...good, moves: ["<script>"] }, { ...good, startFen: "not a fen" },
  ];
  for (const data of bad) assert.throws(() => Game.fromJSON(data), JSON.stringify(data));
});

test("C2 C11 Game: level names that are not real levels (constructor, __proto__, toString) are refused", () => {
  for (const level of ["constructor", "__proto__", "toString", "hasOwnProperty"]) {
    assert.throws(() => new Game({ colour: "white", level }), /bad level/, level);
    const data = { ...new Game({ colour: "white", level: "beginner" }).toJSON(), level };
    assert.throws(() => Game.fromJSON(JSON.parse(JSON.stringify(data))), /bad level/, level);
  }
});
