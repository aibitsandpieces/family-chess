// Phase 1 fail-first evidence.
//
// For every test, this script shows that it FAILS against a deliberately broken copy of
// the code. Each mutation is applied to a fresh throwaway copy of the committed code
// (git archive HEAD into a temporary folder), never to the repo itself, and nothing
// broken is ever committed.
//
// Usage (from the repo root):
//   node docs/phases/phase-1-fail-first.mjs              run every mutation except the slow ones
//   node docs/phases/phase-1-fail-first.mjs --slow       run only the slow strength mutations
//   node docs/phases/phase-1-fail-first.mjs M12 M40      run chosen mutations
//   node docs/phases/phase-1-fail-first.mjs R01 ... R08  the fix round 1 mutations
//   node docs/phases/phase-1-fail-first.mjs --check      check every mutation still applies
// Output: raw test output for each mutation, then a summary that checks every test failed
// under at least one mutation.

import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync, appendFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const repo = process.cwd();
const NODE = process.execPath;
const unit = (file) => [NODE, "--test", `test/unit/${file}`];
const browser = (file, grep) => ["npx", "playwright", "test", `test/browser/${file}`, "--reporter=list", ...(grep ? ["-g", grep] : [])];

// Each mutation: id, what it breaks, edits to apply, the command to run, and the tests that must fail.
// edit: { file, find, replace } (find must occur exactly once), { file, append }, or { file, remove: true }.
const MUTATIONS = [
  // ---- levels ----
  { id: "M01", what: "Rename the Improver level", edits: [{ file: "public/js/levels.js", find: 'label: "Improver"', replace: 'label: "Intermediate"' }],
    run: unit("levels.test.mjs"), fails: ["C2 levels: exactly Beginner, Improver and Club, in that order"] },
  { id: "M02", what: "Club searches for 1.8 seconds, too long to reply within 2 seconds", edits: [{ file: "public/js/levels.js", find: "movetimeMs: 500", replace: "movetimeMs: 1800" }],
    run: unit("levels.test.mjs"), fails: ["C6 levels: every level searches for a time limit and replies well inside 2 seconds"] },
  { id: "M03", what: "Beginner never slips (weakening left to Skill Level only)", edits: [{ file: "public/js/levels.js", find: "slipChance: 0.58", replace: "slipChance: 0" }],
    run: unit("levels.test.mjs"), fails: ["levels: weakening is done in plain code, not only through Skill Level"] },
  { id: "M04", what: "Beginner's upper strength target raised to 75 per cent", edits: [{ file: "public/js/levels.js", find: "beginner: { min: 0.3, max: 0.7 }", replace: "beginner: { min: 0.3, max: 0.75 }" }],
    run: unit("levels.test.mjs"), fails: ["C7 C8 levels: test sizes and strength targets are the ones the owner set"] },

  // ---- choose-move ----
  { id: "M05", what: "Slower mates scored higher than quicker ones", edits: [{ file: "public/js/choose-move.js", find: "MATE - line.mate : -MATE - line.mate", replace: "MATE + line.mate : -MATE + line.mate" }],
    run: unit("choose-move.test.mjs"), fails: ["scoreOf: mates rank above any centipawn score and quicker mates rank higher"] },
  { id: "M06", what: "No centipawn window: any candidate may be picked", edits: [{ file: "public/js/choose-move.js", find: "best - scoreOf(l) <= level.windowCp", replace: "true" }],
    run: unit("choose-move.test.mjs"), fails: ["chooseMove: without a slip it only picks candidates within the window of the best"] },
  { id: "M07", what: "Slips happen at half the set chance", edits: [{ file: "public/js/choose-move.js", find: "random() < level.slipChance", replace: "random() < level.slipChance / 2" }],
    run: unit("choose-move.test.mjs"), fails: ["chooseMove: slips happen at the set chance"] },
  { id: "M08", what: "Every slip picks from all legal moves", edits: [{ file: "public/js/choose-move.js", find: 'level.slipFrom === "legal" || usable.length === 0 ? legalMoves : usable.map((l) => l.move)', replace: "legalMoves" }],
    run: unit("choose-move.test.mjs"), fails: ["chooseMove: a 'legal' slip can play any legal move; a 'candidates' slip stays in the list"] },
  { id: "M09", what: "Engine lines are trusted without a legality filter", edits: [{ file: "public/js/choose-move.js", find: "const usable = lines.filter((l) => legal.has(l.move));", replace: "const usable = lines;" }],
    run: unit("choose-move.test.mjs"), fails: ["C7 chooseMove: never returns a move that is not legal, even if the engine lists one"] },

  // ---- engine protocol ----
  { id: "M10", what: "Mate scores read as centipawns", edits: [{ file: "public/js/engine.js", find: 'else if (w === "score" && words[i + 1] === "mate") info.mate = Number(words[i + 2]);', replace: 'else if (w === "score" && words[i + 1] === "mate") info.cp = Number(words[i + 2]);' }],
    run: unit("engine.test.mjs"), fails: ["parseInfo: reads multipv, centipawn and mate scores and the first move"] },
  { id: "M11", what: "Search by fixed depth instead of a time limit", edits: [{ file: "public/js/engine.js", find: "this.send(`go movetime ${level.movetimeMs}`);", replace: "this.send(`go depth 12`);" }],
    run: unit("engine.test.mjs"), fails: ["C6 Engine: searches use a time limit (go movetime), never a fixed depth"] },
  { id: "M12", what: "stop is sent even when no search is running", edits: [{ file: "public/js/engine.js", find: 'if (this.current) this.send("stop");', replace: 'this.send("stop");' }],
    run: unit("engine.test.mjs"), fails: ["Engine: searches queue one after another, and stop is sent only during a search"] },

  // ---- game rules ----
  { id: "M13", what: "Start position loses castling rights", edits: [{ file: "public/js/game.js", find: 'export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";', replace: 'export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1";' }],
    run: unit("game.test.mjs"), fails: ["C1 Game: starts from the standard starting position"] },
  { id: "M14", what: "Colour is not checked", edits: [{ file: "public/js/game.js", find: "if (!COLOURS.includes(colour)) throw new Error(`bad colour: ${colour}`);", replace: "" }],
    run: unit("game.test.mjs"), fails: ["C2 Game: accepts white or black and the three levels, and rejects anything else"] },
  { id: "M15", what: "The player may move whenever a move is legal, even on the computer's turn", edits: [{ file: "public/js/game.js", find: "    if (!this.isPlayerTurn()) return null;\n", replace: "" }],
    run: unit("game.test.mjs"), fails: ["C3 Game: the player may only make legal moves, and only on their turn"] },
  { id: "M16", what: "Castling moves dropped from the legal moves", edits: [{ file: "public/js/game.js", find: "return this.chess.moves({ verbose: true }).map(toUci);", replace: 'return this.chess.moves({ verbose: true }).filter((m) => !/[kq]/.test(m.flags)).map(toUci);' }],
    run: unit("game.test.mjs"), fails: ["C4 Game: castling on both sides"] },
  { id: "M17", what: "En passant dropped from the legal moves", edits: [{ file: "public/js/game.js", find: "return this.chess.moves({ verbose: true }).map(toUci);", replace: 'return this.chess.moves({ verbose: true }).filter((m) => !m.flags.includes("e")).map(toUci);' }],
    run: unit("game.test.mjs"), fails: ["C4 Game: en passant, for the player and for the computer"] },
  { id: "M18", what: "Promotion always makes a queen", edits: [{ file: "public/js/game.js", find: "promotion: uci[4] });", replace: 'promotion: uci[4] ? "q" : undefined });' }],
    run: unit("game.test.mjs"), fails: ["C4 Game: promotion with a choice of piece, for the player and for the computer"] },
  { id: "M19", what: "Checkmate credited to the wrong side", edits: [{ file: "public/js/game.js", find: 'winner: c.turn() === "w" ? "black" : "white", reason: "checkmate"', replace: 'winner: c.turn() === "w" ? "white" : "black", reason: "checkmate"' }],
    run: unit("game.test.mjs"), fails: ["C5 Game: checkmate ends the game with a winner"] },
  { id: "M20", what: "Threefold repetition not detected", edits: [{ file: "public/js/game.js", find: '    if (c.isThreefoldRepetition()) return { winner: null, reason: "threefold" };\n', replace: "" }],
    run: unit("game.test.mjs"), fails: ["C5 Game: stalemate, insufficient material, threefold repetition and the fifty-move rule end the game as draws"] },
  { id: "M21", what: "Resignation credited to the player", edits: [{ file: "public/js/game.js", find: 'return { winner: this.computerColour, reason: "resignation" };', replace: 'return { winner: this.colour, reason: "resignation" };' }],
    run: unit("game.test.mjs"), fails: ["C5 C12 Game: resignation ends the game; no moves or undo after the game ends"] },
  { id: "M22", what: "Illegal computer moves are silently ignored", edits: [{ file: "public/js/game.js", find: "    if (!this.legalMoves().includes(uci)) throw new Error(`illegal computer move: ${uci}`);\n    return this.apply(uci);", replace: "    try { return this.apply(uci); } catch { return null; }" }],
    run: unit("game.test.mjs"), fails: ["C7 Game: an illegal computer move is refused"] },
  { id: "M23", what: "Undo is not counted", edits: [{ file: "public/js/game.js", find: "    this.undoCount += 1;\n", replace: "" }],
    run: unit("game.test.mjs"), fails: ["C9 Game: undo takes back the player's last move and the computer's reply, and counts"] },
  { id: "M24", what: "Undo allowed with only the computer's move on the board", edits: [{ file: "public/js/game.js", find: "return this.moves.length >= 2 ? 2 : 0;", replace: "return this.moves.length >= 1 ? 2 : 0;" }],
    run: unit("game.test.mjs"), fails: ["C9 Game: playing black, the computer's first move alone cannot be undone"] },
  { id: "M25", what: "Undo count not saved", edits: [{ file: "public/js/game.js", find: "      undoCount: this.undoCount,\n", replace: "      undoCount: 0,\n" }],
    run: unit("game.test.mjs"), fails: ["C11 Game: a saved game rebuilds exactly, including colour, level and undo count"] },
  { id: "M26", what: "Saved data version not checked", edits: [{ file: "public/js/game.js", find: '    if (data.version !== SAVE_VERSION) throw new Error("unknown version");\n', replace: "" }],
    run: unit("game.test.mjs"), fails: ["C11 Game: bad saved data is refused"] },

  // ---- storage ----
  { id: "M27", what: "Saving drops the undo count", edits: [{ file: "public/js/storage.js", find: "storage.setItem(GAME_KEY, JSON.stringify(game.toJSON()));", replace: "storage.setItem(GAME_KEY, JSON.stringify({ ...game.toJSON(), undoCount: 0 }));" }],
    run: unit("storage.test.mjs"), fails: ["C11 storage: a saved game loads back with position, colour, level and undo count"] },
  { id: "M28", what: "Corrupt saved data is kept", edits: [{ file: "public/js/storage.js", find: "  } catch {\n    storage.removeItem(GAME_KEY);\n    return null;", replace: "  } catch {\n    return null;" }],
    run: unit("storage.test.mjs"), fails: ["C11 storage: corrupt or unknown saved data is thrown away, not used"] },
  { id: "M29", what: "Saved colour choice not checked", edits: [{ file: "public/js/storage.js", find: '["white", "black", "random"].includes(p?.colour)', replace: "p?.colour" }],
    run: unit("storage.test.mjs"), fails: ["C2 storage: last colour and level choices are remembered, with safe defaults"] },

  // ---- openings ----
  { id: "M30", what: "A source TSV file is changed", edits: [{ file: "data/chess-openings/a.tsv", find: "\tAmar Opening\t1. Nh3\n", replace: "\tAmar Opening Renamed\t1. Nh3\n" }],
    run: unit("openings.test.mjs"), fails: ["openings: the source files are the pinned Lichess files", "openings: regenerating from the pinned files gives exactly the committed openings.json"] },
  { id: "M31", what: "Position key keeps the move counters", edits: [{ file: "public/js/openings.js", find: 'return fen.split(" ").slice(0, 4).join(" ");', replace: 'return fen.split(" ").slice(0, 6).join(" ");' }],
    run: unit("openings.test.mjs"), fails: ["openings: the position key leaves out the move counters", "C10 openings: names known positions after each move", "C10 openings: transpositions get the same name"] },
  { id: "M32", what: "Opening name looked up for the latest position only", edits: [{ file: "public/js/openings.js", find: "for (let i = fens.length - 1; i >= 0; i--)", replace: "for (let i = fens.length - 1; i >= fens.length - 1 && i >= 0; i--)" }],
    run: unit("openings.test.mjs"), fails: ["C10 openings: the last matched name stays once the game leaves known positions"] },
  { id: "M33", what: "Opening name taken from the earliest match", edits: [{ file: "public/js/openings.js", find: "for (let i = fens.length - 1; i >= 0; i--)", replace: "for (let i = 0; i < fens.length; i++)" }],
    run: unit("openings.test.mjs"), fails: ["C10 openings: after an undo the name is worked out from the moves that remain"] },

  // ---- vendoring, names, server ----
  { id: "M34", what: "A dependency uses a version range", edits: [{ file: "package.json", find: '"@playwright/test": "1.65.2"', replace: '"@playwright/test": "^1.65.2"' }],
    run: unit("vendor.test.mjs"), fails: ["vendor: dependencies are pinned to exact versions"] },
  { id: "M35", what: "A vendored chess.js file is edited", edits: [{ file: "public/vendor/chess.js@1.4.0/dist/esm/chess.js", append: "\n// edited\n" }],
    run: unit("vendor.test.mjs"), fails: ["vendor: chess.js and cm-chessboard in public/vendor match the pinned npm packages exactly"] },
  { id: "M36", what: "The Stockfish licence file is changed", edits: [{ file: "public/vendor/stockfish@19.0.1/Copying.txt", append: "\nchanged\n" }],
    run: unit("vendor.test.mjs"), fails: ["vendor: the Stockfish files match their recorded SHA-256 checksums"] },
  { id: "M37", what: "cm-chessboard's licence file removed", edits: [{ file: "public/vendor/cm-chessboard@8.15.8/LICENSE", remove: true }],
    run: unit("vendor.test.mjs"), fails: ["vendor: every third-party part keeps its licence file beside it"] },
  { id: "M38", what: "Chessground mentioned in the game code", edits: [{ file: "public/js/app.js", append: "\n// import { Chessground } from 'chessground'\n" }],
    run: unit("vendor.test.mjs"), fails: ["vendor: Chessground is not used"] },
  { id: "M39", what: "A banned feature name appears on the page", edits: [{ file: "public/index.html", find: "<title>Family Chess</title>", replace: "<title>Family Chess Puzzle Rush</title>" }],
    run: unit("names.test.mjs"), fails: ["names: no shipped file uses Chess.com's name or its feature names"] },
  { id: "M40", what: "Cache rule no longer matches the vendor folder", edits: [{ file: "vercel.json", find: '"source": "/vendor/(.*)"', replace: '"source": "/vendors/(.*)"' }],
    run: unit("serve.test.mjs"), fails: ["C13 serve: engine files get long-lived immutable caching; the page does not"] },
  { id: "M41", what: "Local server no longer stays inside public/", edits: [{ file: "scripts/serve.mjs", find: "if (!file.startsWith(PUBLIC_DIR + sep)) {", replace: "if (false) {" }],
    run: unit("serve.test.mjs"), fails: ["serve: serves the game, the wasm type, and nothing outside public/"] },

  // ---- bots (test helpers that decide criteria 7 and 8) ----
  { id: "M42", what: "Greedy bot treats every capture as undefended", edits: [{ file: "test/engine/bots.mjs", find: "  return !recapture;", replace: "  return true;" }],
    run: unit("bots.test.mjs"), fails: ["C8 greedy bot: takes the most valuable undefended piece"] },
  { id: "M43", what: "Greedy bot always takes a capture when one exists", edits: [{ file: "test/engine/bots.mjs", find: "return toUci(pick(best.length ? best : moves, random));", replace: "const any = moves.filter((m) => m.captured);\n  return toUci(pick(best.length ? best : any.length ? any : moves, random));" }],
    run: unit("bots.test.mjs"), fails: ["C8 greedy bot: does not go for defended pieces; otherwise plays a random legal move"] },
  { id: "M44", what: "Random mover only ever plays pawn moves", edits: [{ file: "test/engine/bots.mjs", find: "return toUci(pick(chess.moves({ verbose: true }), random));", replace: 'return toUci(pick(chess.moves({ verbose: true }).filter((m) => m.piece === "p"), random));' }],
    run: unit("bots.test.mjs"), fails: ["C7 random mover: only legal moves, spread across them"] },

  // ---- engine games in Node ----
  { id: "M45", what: "Both guards broken: the engine is always given the starting position, and its moves are trusted without a legality filter",
    edits: [
      { file: "public/js/engine.js", find: "this.send(`position fen ${fen}`);", replace: 'this.send("position startpos");' },
      { file: "public/js/choose-move.js", find: "const usable = lines.filter((l) => legal.has(l.move));", replace: "const usable = lines;" },
      { file: "public/js/choose-move.js", find: 'const pool = level.slipFrom === "legal" || usable.length === 0 ? legalMoves : usable.map((l) => l.move);', replace: "const pool = usable.length ? usable.map((l) => l.move) : legalMoves;" },
    ],
    run: [NODE, "--test", "test/engine/legality.test.mjs"], fails: [
      "C7 legality: beginner plays only legal moves over 20 complete games against a random mover",
      "C7 legality: improver plays only legal moves over 20 complete games against a random mover",
      "C7 legality: club plays only legal moves over 20 complete games against a random mover"] },
  { id: "S1", slow: true, what: "Beginner never slips, so it is far too strong", edits: [{ file: "public/js/levels.js", find: "slipChance: 0.58", replace: "slipChance: 0" }],
    env: { STRENGTH_LEVELS: "beginner" }, run: [NODE, "--test", "--test-timeout=7200000", "test/engine/strength.test.mjs"],
    fails: ["C8 strength: beginner scores between 30% and 70% over 50 games against the greedy bot"] },
  { id: "S2", slow: true, what: "Improver and Club play random legal moves (10 ms searches), so they are far too weak",
    edits: [
      { file: "public/js/levels.js", find: 'movetimeMs: 250,\n    multiPv: 4,\n    skillLevel: 5,\n    windowCp: 80,\n    slipChance: 0.1,\n    slipFrom: "candidates"', replace: 'movetimeMs: 10,\n    multiPv: 4,\n    skillLevel: 5,\n    windowCp: 80,\n    slipChance: 1,\n    slipFrom: "legal"' },
      { file: "public/js/levels.js", find: 'movetimeMs: 500,\n    multiPv: 2,\n    skillLevel: 12,\n    windowCp: 30,\n    slipChance: 0.02,\n    slipFrom: "candidates"', replace: 'movetimeMs: 10,\n    multiPv: 2,\n    skillLevel: 12,\n    windowCp: 30,\n    slipChance: 1,\n    slipFrom: "legal"' },
    ],
    env: { STRENGTH_LEVELS: "improver,club" }, run: [NODE, "--test", "--test-timeout=7200000", "test/engine/strength.test.mjs"],
    fails: ["C8 strength: improver scores between 80% and 100% over 50 games against the greedy bot", "C8 strength: club scores between 95% and 100% over 50 games against the greedy bot"] },

  // ---- browser ----
  { id: "B01", what: "The board is drawn 120 px too big for the screen", edits: [{ file: "public/css/app.css", find: ".board { width: var(--board); height: var(--board);", replace: ".board { width: calc(var(--board) + 120px); height: calc(var(--board) + 120px);" }],
    run: browser("layout.spec.mjs"), fails: [
      "C1 an 8 by 8 board in the starting position fits without scrolling at 360x640", "C1 an 8 by 8 board in the starting position fits without scrolling at 390x844",
      "C1 an 8 by 8 board in the starting position fits without scrolling at 412x915", "C1 an 8 by 8 board in the starting position fits without scrolling at 1280x800"] },
  { id: "B02", what: "Random colour option renamed", edits: [{ file: "public/index.html", find: 'value="random"> Random</label>', replace: 'value="random"> Any</label>' }],
    run: browser("setup.spec.mjs", "chooses white"), fails: ["C2 the player chooses white, black or random, and Beginner, Improver or Club"] },
  { id: "B03", what: "Board never turns round for black", edits: [{ file: "public/js/app.js", find: '  board.setOrientation(colour === "white" ? COLOR.white : COLOR.black);\n  showPosition();', replace: "  board.setOrientation(COLOR.white);\n  showPosition();" }],
    run: browser("setup.spec.mjs", "turns the board"), fails: ["C2 playing black turns the board round and the computer moves first"] },
  { id: "B04", what: "The colour choice is not remembered", edits: [{ file: "public/js/app.js", find: "savePrefs(storage, { colour: colourChoice, level: levelId });", replace: 'savePrefs(storage, { colour: "white", level: levelId });' }],
    run: browser("setup.spec.mjs", "random gives"), fails: ["C2 random gives the player white or black, and the choice is remembered"] },
  { id: "B05", what: "The board takes moves before a game starts", edits: [{ file: "public/js/app.js", find: "function showPosition(animated = false) {", replace: "board.enableMoveInput(() => true);\n\nfunction showPosition(animated = false) {" }],
    run: browser("setup.spec.mjs", "takes no moves"), fails: ["C2 the board takes no moves until a game is started"] },
  { id: "B06", what: "The board never lets a move start", edits: [{ file: "public/js/app.js", find: "return Boolean(game?.isPlayerTurn() && event.piece && event.piece[0] === game.colour[0]);", replace: "return false;" }],
    run: browser("moves.spec.mjs", "legal move by|works by touch"), fails: [
      "C3 a legal move by dragging", "C3 a legal move by tapping the piece then the square", "C3 tapping the piece then the square works by touch", "C3 dragging works by touch"] },
  { id: "B07", what: "Illegal moves are left on the board", edits: [{ file: "public/js/app.js", find: "if (!game.playerMove(from, to)) return false;", replace: "if (!game.playerMove(from, to)) return true;" }],
    run: browser("moves.spec.mjs", "illegal"), fails: ["C3 an illegal drag puts the piece back on its square", "C3 an illegal tap move is refused"] },
  { id: "B08", what: "All three guards removed: input always on, for both colours, with no turn check",
    edits: [
      { file: "public/js/app.js", find: "return Boolean(game?.isPlayerTurn() && event.piece && event.piece[0] === game.colour[0]);", replace: "return true;" },
      { file: "public/js/app.js", find: 'if (enabled) board.enableMoveInput(onBoardInput, game.colour === "white" ? COLOR.white : COLOR.black);', replace: "if (enabled) board.enableMoveInput(onBoardInput);" },
      { file: "public/js/app.js", find: "setInput(Boolean(game?.isPlayerTurn()) && !pendingConfirm && !engineFailed);", replace: "setInput(Boolean(game) && !pendingConfirm);" },
      { file: "public/js/app.js", find: "      if (!game?.isPlayerTurn()) return false;\n", replace: "" },
      { file: "public/js/game.js", find: "    if (!this.isPlayerTurn()) return null;\n", replace: "" },
    ],
    run: browser("moves.spec.mjs", "computer's pieces"), fails: ["C3 the player cannot move the computer's pieces, even while it is thinking"] },
  { id: "B09", what: "Castling dropped from the legal moves", edits: [{ file: "public/js/game.js", find: "return this.chess.moves({ verbose: true }).map(toUci);", replace: 'return this.chess.moves({ verbose: true }).filter((m) => !/[kq]/.test(m.flags)).map(toUci);' }],
    run: browser("special.spec.mjs", "castling"), fails: ["C4 castling: dragging the king two squares also moves the rook", "C4 castling queen's side by tapping"] },
  { id: "B10", what: "En passant dropped from the legal moves", edits: [{ file: "public/js/game.js", find: "return this.chess.moves({ verbose: true }).map(toUci);", replace: 'return this.chess.moves({ verbose: true }).filter((m) => !m.flags.includes("e")).map(toUci);' }],
    run: browser("special.spec.mjs", "en passant"), fails: ["C4 en passant removes the captured pawn"] },
  { id: "B11", what: "No promotion choice is offered", edits: [{ file: "public/js/app.js", find: "if (game.isPromotion(from, to)) {", replace: "if (false) {" }],
    run: browser("special.spec.mjs", "promotion"), fails: ["C4 promotion lets the player choose the piece"] },
  { id: "B12", what: "The result is never shown", edits: [{ file: "public/js/app.js", find: "  const result = game.result();\n  if (result) {", replace: "  const result = game.result();\n  if (result && false) {" }],
    run: browser("endings.spec.mjs"), fails: [
      "C5 the game stops and shows the result and reason: checkmate", "C5 the game stops and shows the result and reason: stalemate",
      "C5 the game stops and shows the result and reason: insufficient", "C5 the game stops and shows the result and reason: fifty",
      "C5 the game stops and shows the result and reason: threefold", "C5 a lost game shows that the computer won and why"] },
  { id: "B13", what: "The computer waits six times the minimum reply time", edits: [{ file: "public/js/app.js", find: "const wait = level.minReplyMs - (performance.now() - started);", replace: "const wait = level.minReplyMs * 6 - (performance.now() - started);" }],
    run: browser("computer.spec.mjs", "replies with a legal move"), fails: [
      "C6 C7 the engine in a Web Worker replies with a legal move within 2 seconds: beginner",
      "C6 C7 the engine in a Web Worker replies with a legal move within 2 seconds: improver",
      "C6 C7 the engine in a Web Worker replies with a legal move within 2 seconds: club"] },
  { id: "B14", what: "The page is blocked for 900 ms while the computer thinks", edits: [{ file: "public/js/app.js", find: "  thinking = true;\n  render();\n  await engineReady;", replace: "  thinking = true;\n  render();\n  setTimeout(() => { const until = performance.now() + 900; while (performance.now() < until) {} }, 0);\n  await engineReady;" }],
    run: browser("computer.spec.mjs", "responsive"), fails: ["C6 the board stays responsive while the computer thinks"] },
  { id: "B15", what: "The Undo button does nothing", edits: [{ file: "public/js/app.js", find: 'ui.undo.addEventListener("click", undo);', replace: "" }],
    run: browser("undo.spec.mjs", "count is saved"), fails: ["C9 undo takes back the player's move and the computer's reply, and the count is saved"] },
  { id: "B16", what: "Undo is not possible while the computer is thinking", edits: [{ file: "public/js/game.js", find: "if (this.turn() === this.computerColour) return 1;", replace: "if (this.turn() === this.computerColour) return 0;" }],
    run: browser("undo.spec.mjs", "while the computer is thinking"), fails: ["C9 undo while the computer is thinking takes back the player's move and the reply never arrives"] },
  { id: "B17", what: "Undo still offered after the game ends", edits: [{ file: "public/js/game.js", find: "if (this.isOver() || this.moves.length === 0) return 0;", replace: "if (this.moves.length === 0) return 0;" }],
    run: browser("undo.spec.mjs", "not offered"), fails: ["C9 undo is not offered after the game ends"] },
  { id: "B18", what: "The opening name is never shown", edits: [{ file: "public/js/app.js", find: 'ui.opening.textContent = name ? `Opening: ${name.name} (${name.eco})` : "";', replace: 'ui.opening.textContent = "";' }],
    run: browser("openings.spec.mjs", "shows after"), fails: ["C10 the opening name shows after the player's move"] },
  { id: "B19", what: "Opening name looked up for the latest position only", edits: [{ file: "public/js/openings.js", find: "for (let i = fens.length - 1; i >= 0; i--)", replace: "for (let i = fens.length - 1; i >= fens.length - 1 && i >= 0; i--)" }],
    run: browser("openings.spec.mjs", "stays once"), fails: ["C10 the last matched name stays once the game leaves known positions"] },
  { id: "B20", what: "The saved game is ignored on load", edits: [{ file: "public/js/app.js", find: "game = loadGame(storage);\nif (game) {", replace: "game = null;\nif (game) {" }],
    run: browser("restore.spec.mjs", "reloading"), fails: ["C11 reloading mid-game restores the position, colour, level and undo count", "C11 reloading while the computer is thinking: the computer still replies"] },
  { id: "B21", what: "Broken saved data is kept", edits: [{ file: "public/js/storage.js", find: "  } catch {\n    storage.removeItem(GAME_KEY);\n    return null;", replace: "  } catch {\n    return null;" }],
    run: browser("restore.spec.mjs", "broken saved data"), fails: ["C11 broken saved data is thrown away and a fresh start is shown"] },
  { id: "B22", what: "Confirming resign does not resign", edits: [{ file: "public/js/app.js", find: 'if (kind === "resign") resign();', replace: 'if (kind === "resign") render();' }],
    run: browser("resign-new.spec.mjs", "asks to confirm"), fails: ["C12 resign asks to confirm, then ends the game"] },
  { id: "B23", what: "Resign only works on the player's turn", edits: [{ file: "public/js/app.js", find: 'ui.resign.addEventListener("click", () => askToConfirm("resign"));', replace: 'ui.resign.addEventListener("click", () => game.isPlayerTurn() && askToConfirm("resign"));' }],
    run: browser("resign-new.spec.mjs", "resigning while"), fails: ["C12 resigning while the computer is thinking stops the game at once"] },
  { id: "B24", what: "New game only works after the game ends", edits: [{ file: "public/js/app.js", find: 'ui.newGame.addEventListener("click", () => (game && !game.isOver() ? askToConfirm("new") : showSetup()));', replace: 'ui.newGame.addEventListener("click", () => (game?.isOver() ? showSetup() : null));' }],
    run: browser("resign-new.spec.mjs", "new game can be started"), fails: ["C12 a new game can be started at any time"] },
  { id: "B25", what: "Engine files are sent with no-store", edits: [{ file: "vercel.json", find: '"value": "public, max-age=31536000, immutable"', replace: '"value": "no-store"' }],
    run: browser("cache.spec.mjs"), fails: ["C13 the second time the game opens, the engine files come from the browser cache"] },
  { id: "B26", what: "No Content Security Policy, and the page loads an image from another site",
    edits: [
      { file: "vercel.json", find: '"key": "Content-Security-Policy"', replace: '"key": "X-Removed-Policy"' },
      { file: "public/index.html", find: '<p class="footer">', replace: '<img src="https://example.com/pixel.png" alt="" width="1" height="1"><p class="footer">' },
    ],
    run: browser("security.spec.mjs", "asks no other site"), fails: ["security: the game asks no other site for anything"] },
  { id: "B27", what: "The policy blocks the engine's WebAssembly", edits: [{ file: "vercel.json", find: "script-src 'self' 'wasm-unsafe-eval'", replace: "script-src 'self'" }],
    run: browser("security.spec.mjs", "Content Security Policy"), fails: ["security: the page is served with a Content Security Policy and nothing breaks it"] },
  { id: "B28", what: "Bad saved data starts a game anyway", edits: [{ file: "public/js/storage.js", find: "  } catch {\n    storage.removeItem(GAME_KEY);\n    return null;", replace: '  } catch {\n    return new Game({ colour: "white", level: "beginner" });' }],
    run: browser("security.spec.mjs", "tampered"), fails: ["security: tampered saved data is thrown away, not shown"] },
  { id: "B29", what: "The Stockfish source link is missing", edits: [{ file: "public/licences.html", find: '<a href="https://github.com/nmrugg/stockfish.js/tree/v19.0.1">github.com/nmrugg/stockfish.js at tag v19.0.1</a>', replace: "github.com/nmrugg/stockfish.js" }],
    run: browser("security.spec.mjs", "licences"), fails: ["licences: the page lists every third-party part with its licence and the Stockfish source"] },
  { id: "B30", what: "The post-deploy check tries an illegal move", edits: [{ file: "scripts/post-deploy-check.mjs", find: 'for (const square of ["e2", "e4"]) {', replace: 'for (const square of ["e2", "e5"]) {' }],
    run: browser("post-deploy.spec.mjs", "plays one legal move"), fails: ["C14 the post-deploy check loads a URL, starts a game and plays one legal move"] },
  { id: "B31", what: "The post-deploy check reports success on any error", edits: [{ file: "scripts/post-deploy-check.mjs", find: '  console.log(JSON.stringify({ ok: false, url, error: error.message.split("\\n")[0] }));\n  process.exit(1);', replace: '  console.log(JSON.stringify({ ok: false, url, error: error.message.split("\\n")[0] }));\n  process.exit(0);' }],
    run: browser("post-deploy.spec.mjs", "fails when"), fails: ["C14 the post-deploy check fails when the site does not work"] },

  // ---- fix round 1 ----
  { id: "R01", what: "Greedy bot takes the least valuable undefended piece", edits: [{ file: "test/engine/bots.mjs", find: "if (value > bestValue) {", replace: "if (best.length === 0 || value < bestValue) {" }],
    run: unit("bots.test.mjs"), fails: ["C8 greedy bot: of two undefended pieces it always takes the more valuable one"] },
  { id: "R02", what: "Game checks the level with a plain property lookup again", edits: [{ file: "public/js/game.js", find: 'typeof level !== "string" || !Object.hasOwn(LEVELS, level)', replace: "!LEVELS[level]" }],
    run: [NODE, "--test", "test/unit/game.test.mjs", "test/unit/storage.test.mjs"], fails: [
      "C2 C11 Game: level names that are not real levels (constructor, __proto__, toString) are refused",
      "C11 storage: a saved game or choice naming a level such as constructor, __proto__ or toString is not used"] },
  { id: "R03", what: "Saved choices check the level with a plain property lookup again", edits: [{ file: "public/js/storage.js", find: 'typeof p?.level === "string" && Object.hasOwn(LEVELS, p.level)', replace: "LEVELS[p?.level]" }],
    run: unit("storage.test.mjs"), fails: ["C11 storage: a saved game or choice naming a level such as constructor, __proto__ or toString is not used"] },
  { id: "R04", what: "Storage errors are no longer caught", edits: [{ file: "public/js/storage.js", find: "    try {\n      return action(getStorage());\n    } catch {\n      fail();\n      return fallback;\n    }", replace: "    return action(getStorage());" }],
    run: unit("storage.test.mjs"), fails: ["C11 storage: when the device storage is full or blocked, nothing throws and the failure is reported once"] },
  { id: "R05", what: "Storage errors are no longer caught (in the browser)", edits: [{ file: "public/js/storage.js", find: "    try {\n      return action(getStorage());\n    } catch {\n      fail();\n      return fallback;\n    }", replace: "    return action(getStorage());" }],
    run: browser("robustness.spec.mjs", "cannot save"), fails: ["C11 C12 when the device cannot save, the game still plays and says it will not be saved"] },
  { id: "R06", what: "New game leaves the promotion chooser open and its callback unguarded",
    edits: [
      { file: "public/js/app.js", find: "function showSetup() {\n  closePromotion();\n", replace: "function showSetup() {\n" },
      { file: "public/js/app.js", find: "          if (game !== owner) return; // the game was replaced while the chooser was open\n", replace: "" },
    ],
    run: browser("robustness.spec.mjs", "promotion chooser"), fails: ["C4 C12 the promotion chooser closes when a new game starts, and tapping where it was is safe"] },
  { id: "R07", what: "No error handler on the engine Worker", edits: [{ file: "public/js/app.js", find: "worker.onerror = (event) => {\n  event.preventDefault();\n  engineFailure();\n};", replace: "" }],
    run: browser("robustness.spec.mjs", "script cannot load"), fails: ["C6 if the engine script cannot load, the game says so at once"] },
  { id: "R08", what: "No load timeout for the engine", edits: [{ file: "public/js/app.js", find: "withTimeout(Promise.race([engine.init(), engineBroken]), ENGINE_LOAD_TIMEOUT_MS)", replace: "Promise.race([engine.init(), engineBroken])" }],
    run: browser("robustness.spec.mjs", "WebAssembly cannot load"), fails: ["C6 if the engine's WebAssembly cannot load, the game says so and stops thinking"] },
];

function freshCopy(id) {
  const dir = mkdtempSync(join(tmpdir(), `fail-first-${id}-`));
  execFileSync("bash", ["-c", `git -C "${repo}" archive HEAD | tar -x -C "${dir}"`]);
  symlinkSync(join(repo, "node_modules"), join(dir, "node_modules"));
  return dir;
}

function applyEdit(dir, edit) {
  const path = join(dir, edit.file);
  if (edit.remove) return unlinkSync(path);
  const text = readFileSync(path, "utf8");
  if (edit.append) return writeFileSync(path, text + edit.append);
  const count = text.split(edit.find).length - 1;
  if (count !== 1) throw new Error(`${edit.file}: expected the text once, found it ${count} times: ${edit.find}`);
  writeFileSync(path, text.replace(edit.find, edit.replace));
}

function failedTests(output) {
  const names = new Set();
  for (const line of output.split("\n")) {
    const tap = line.match(/^\s*not ok \d+ - (.*)$/);
    if (tap) names.add(tap[1].trim());
    const pw = line.match(/✘\s+\d+\s+.*?›\s+(?:.*?›\s+)?(.*?)\s+\(\d+(?:\.\d+)?(?:ms|s|m)\)\s*$/);
    if (pw) names.add(pw[1].trim());
  }
  return names;
}

const args = process.argv.slice(2);

// --check: confirm every mutation still applies to the current code, without running tests.
if (args.includes("--check")) {
  let bad = 0;
  for (const m of MUTATIONS) {
    const dir = freshCopy(m.id);
    try {
      for (const edit of m.edits) applyEdit(dir, edit);
      console.log(`${m.id}: applies`);
    } catch (error) {
      bad++;
      console.log(`${m.id}: DOES NOT APPLY: ${error.message}`);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  console.log(bad ? `${bad} mutation(s) no longer apply` : `all ${MUTATIONS.length} mutations apply`);
  process.exit(bad ? 1 : 0);
}
const chosen = args.includes("--slow")
  ? MUTATIONS.filter((m) => m.slow)
  : args.length ? MUTATIONS.filter((m) => args.includes(m.id)) : MUTATIONS.filter((m) => !m.slow);

const logDir = join(repo, "docs", "phases");
mkdirSync(logDir, { recursive: true });
const results = [];
for (const m of chosen) {
  const dir = freshCopy(m.id);
  let output;
  let status;
  try {
    for (const edit of m.edits) applyEdit(dir, edit);
    const r = spawnSync(m.run[0], m.run.slice(1), { cwd: dir, env: { ...process.env, ...(m.env ?? {}), CI: "" }, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    output = `${r.stdout}\n${r.stderr}`;
    status = r.status;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const failed = failedTests(output);
  const missing = m.fails.filter((name) => !failed.has(name));
  const verdict = status !== 0 && missing.length === 0 ? "FAILED AS EXPECTED" : "DID NOT FAIL AS EXPECTED";
  results.push({ id: m.id, verdict, failed: [...failed], missing });
  const lines = output.split("\n").filter((l) => /^\s*(not ok|ok) \d+ - |✘|✓|^# (tests|pass|fail)|failed|passed/.test(l) || /strength |legality /.test(l));
  console.log(`\n===== ${m.id}: ${m.what}`);
  console.log(`command: ${m.run.map((a) => (a === NODE ? "node" : a)).join(" ")}${m.env ? `  env ${JSON.stringify(m.env)}` : ""}`);
  console.log(`exit code: ${status}`);
  console.log(lines.join("\n"));
  console.log(`expected to fail: ${m.fails.length} test(s); ${verdict}${missing.length ? `; did not fail: ${missing.join(" | ")}` : ""}`);
}

console.log("\n===== SUMMARY");
for (const r of results) console.log(`${r.id}: ${r.verdict}`);
const bad = results.filter((r) => r.verdict !== "FAILED AS EXPECTED");
console.log(bad.length ? `${bad.length} mutation(s) did not fail as expected` : `all ${results.length} mutations failed as expected`);
process.exit(bad.length ? 1 : 0);
