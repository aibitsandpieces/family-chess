// The game screen: board, setup, controls and the computer opponent.
import { Chessboard, COLOR, FEN, INPUT_EVENT_TYPE, BORDER_TYPE } from "../vendor/cm-chessboard@8.15.8/src/Chessboard.js";
import { Markers } from "../vendor/cm-chessboard@8.15.8/src/extensions/markers/Markers.js";
import { PromotionDialog, PROMOTION_DIALOG_RESULT_TYPE } from "../vendor/cm-chessboard@8.15.8/src/extensions/promotion-dialog/PromotionDialog.js";
import { Arrows } from "../vendor/cm-chessboard@8.15.8/src/extensions/arrows/Arrows.js";
import { Engine } from "./engine.js";
import { chooseMove } from "./choose-move.js";
import { Game, REASON_TEXT, START_FEN } from "./game.js";
import { LEVELS, LEVEL_IDS } from "./levels.js";
import { openingName } from "./openings.js";
import { clearGame, loadGame, loadPrefs, safeStorage, saveGame, savePrefs } from "./storage.js";
import { createReviewScreen } from "./review-screen.js";
import { TEXT } from "./review-text.js";
import { visibleTimer, withVisibleTimeout } from "./timers.js";

const $ = (id) => document.getElementById(id);

// How long the engine may take to load, and how long past its time limit a search may run,
// before the game says the computer could not start. Not level settings. Both count only
// while the page is visible, because a phone suspends a hidden tab.
const ENGINE_LOAD_TIMEOUT_MS = 20_000;
const STILL_LOADING_MS = 6_000; // visible time before the "still loading" note shows
const SEARCH_GRACE_MS = 5_000;
const ENGINE_FAILED_TEXT = "The computer could not start. Please reload the page.";

const ui = {
  board: $("board"),
  status: $("status"),
  opening: $("opening"),
  setup: $("setup"),
  levelChoices: $("level-choices"),
  controls: $("controls"),
  gameButtons: $("game-buttons"),
  undo: $("undo"),
  resign: $("resign"),
  newGame: $("new-game"),
  confirm: $("confirm"),
  confirmText: $("confirm-text"),
  confirmYes: $("confirm-yes"),
  confirmNo: $("confirm-no"),
  gameInfo: $("game-info"),
  undoCount: $("undo-count"),
  storageNote: $("storage-note"),
  review: $("review"),
  progress: $("review-progress"),
  progressText: $("review-progress-text"),
  progressBar: $("review-bar"),
  reviewFailed: $("review-failed"),
  seeLesson: $("see-lesson"),
  lesson: $("lesson"),
  lessonHeading: $("lesson-heading"),
  lessonName: $("lesson-name"),
  lessonText: $("lesson-text"),
  tryFeedback: $("try-feedback"),
  lessonBack: $("lesson-back"),
  tryAgain: $("try-again"),
  lessonNext: $("lesson-next"),
  lessonExit: $("lesson-exit"),
  lessonNew: $("lesson-new"),
};

// The game plays on without saving if the device storage is full or blocked.
const storage = safeStorage(() => window.localStorage, () => {
  ui.storageNote.hidden = false;
});

let game = null;
let openings = {};
let searchToken = 0; // bumps whenever a pending computer reply must be ignored
let thinking = false;
let inputEnabled = false;
let pendingConfirm = null;
let engineFailed = false;
let engineIsReady = false;
let stillLoading = false;

// ---- Engine (Stockfish in a Web Worker, so the page stays responsive) ----

let rejectEngine = () => {};
const engineBroken = new Promise((resolve, reject) => {
  rejectEngine = reject;
});
engineBroken.catch(() => {});

function engineFailure() {
  if (engineFailed) return;
  engineFailed = true;
  searchToken++;
  thinking = false;
  document.body.dataset.engine = "failed";
  rejectEngine(new Error("engine failed"));
  render();
}

const worker = new Worker(new URL("../vendor/stockfish@19.0.1/stockfish-19-lite-single.js", import.meta.url));
let lineHandler = () => {};
worker.onmessage = (event) => lineHandler(event.data);
worker.onerror = (event) => {
  event.preventDefault();
  engineFailure();
};
worker.onmessageerror = () => engineFailure();
const engine = new Engine({ send: (command) => worker.postMessage(command), onLine: (f) => (lineHandler = f) });
const slowLoad = visibleTimer(STILL_LOADING_MS, () => {
  stillLoading = true;
  render();
});
const engineReady = withVisibleTimeout(Promise.race([engine.init(), engineBroken]), ENGINE_LOAD_TIMEOUT_MS).then(
  () => {
    engineIsReady = true;
    document.body.dataset.engine = "ready";
    render();
  },
  () => engineFailure(),
).finally(() => slowLoad.cancel());

// ---- Board ----

const board = new Chessboard(ui.board, {
  position: FEN.start,
  assetsUrl: "vendor/cm-chessboard@8.15.8/assets/",
  style: { borderType: BORDER_TYPE.none, animationDuration: 150 },
  extensions: [{ class: Markers }, { class: PromotionDialog }, { class: Arrows }],
});

function showPosition(animated = false) {
  const fen = game ? game.fen() : START_FEN;
  return board.setPosition(fen, animated).then(() => {
    ui.board.dataset.board = board.getPosition();
  });
}

function onBoardInput(event) {
  switch (event.type) {
    case INPUT_EVENT_TYPE.moveInputStarted:
      return Boolean(game?.isPlayerTurn() && event.piece && event.piece[0] === game.colour[0]);
    case INPUT_EVENT_TYPE.validateMoveInput: {
      const { squareFrom: from, squareTo: to } = event;
      if (!game?.isPlayerTurn()) return false;
      if (game.isPromotion(from, to)) {
        const owner = game;
        board.showPromotionDialog(to, game.colour === "white" ? COLOR.white : COLOR.black, (result) => {
          if (game !== owner) return; // the game was replaced while the chooser was open
          if (result?.type === PROMOTION_DIALOG_RESULT_TYPE.pieceSelected && game.playerMove(from, to, result.piece[1])) {
            afterPlayerMove();
          } else {
            showPosition();
          }
        });
        return true;
      }
      if (!game.playerMove(from, to)) return false; // illegal: the piece goes back
      afterPlayerMove();
      return true;
    }
    default:
      return undefined;
  }
}

// Closes the promotion chooser if it is open (without making a move).
function closePromotion() {
  if (board.isPromotionDialogShown()) board.getExtension(PromotionDialog).setDisplayState("hidden");
}

function setInput(enabled) {
  if (enabled === inputEnabled) return;
  inputEnabled = enabled;
  if (enabled) board.enableMoveInput(onBoardInput, game.colour === "white" ? COLOR.white : COLOR.black);
  else board.disableMoveInput();
}

// ---- Game flow ----

function afterPlayerMove() {
  saveGame(storage, game);
  // Show the board as chess.js sees it (castling rook, en passant capture, promoted piece).
  setTimeout(() => showPosition(false), 0);
  render();
  computerTurn();
}

async function computerTurn() {
  if (!game?.isComputerTurn() || engineFailed) return;
  const token = ++searchToken;
  const level = LEVELS[game.level];
  const started = performance.now();
  thinking = true;
  render();
  await engineReady;
  if (engineFailed) {
    thinking = false;
    render();
    return;
  }
  if (token !== searchToken) return;
  let found;
  try {
    found = await withVisibleTimeout(Promise.race([engine.search(game.fen(), level), engineBroken]), level.movetimeMs + SEARCH_GRACE_MS);
  } catch {
    engineFailure();
    return;
  }
  const { lines, bestMove } = found;
  if (token !== searchToken) return;
  const { move } = chooseMove({ lines, legalMoves: game.legalMoves(), bestMove, level, random: Math.random, chess: game.chess });
  const wait = level.minReplyMs - (performance.now() - started);
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  if (token !== searchToken) return;
  game.computerMove(move);
  thinking = false;
  saveGame(storage, game);
  await showPosition(true);
  render();
}

function cancelComputer() {
  searchToken++;
  thinking = false;
  engine.stop();
}

function startGame(colourChoice, levelId) {
  closePromotion();
  savePrefs(storage, { colour: colourChoice, level: levelId });
  const colour = colourChoice === "random" ? (Math.random() < 0.5 ? "white" : "black") : colourChoice;
  cancelComputer();
  screen.reset();
  game = new Game({ colour, level: levelId });
  saveGame(storage, game);
  engine.newGame();
  board.setOrientation(colour === "white" ? COLOR.white : COLOR.black);
  showPosition();
  render();
  computerTurn();
}

function showSetup() {
  closePromotion();
  cancelComputer();
  setInput(false);
  screen.reset();
  game = null;
  clearGame(storage);
  showPosition();
  render();
}

function undo() {
  if (!game?.canUndo()) return;
  if (thinking) cancelComputer();
  closePromotion();
  game.undo();
  saveGame(storage, game);
  showPosition(true);
  render();
}

function resign() {
  closePromotion();
  cancelComputer();
  if (game?.resign()) saveGame(storage, game);
  render();
}

function askToConfirm(kind) {
  pendingConfirm = kind;
  ui.confirmText.textContent = kind === "resign" ? "Resign this game?" : "Start a new game? This one will be lost.";
  ui.confirmYes.textContent = kind === "resign" ? "Yes, resign" : "Yes, new game";
  render();
}

// ---- Drawing the panel ----

function statusText() {
  if (engineFailed && !game?.isOver()) return { text: ENGINE_FAILED_TEXT, outcome: "", reason: "engine" };
  if (stillLoading && !engineIsReady && !engineFailed && !game?.isOver()) return { text: TEXT.stillLoading };
  if (!game) return { text: "Choose your colour and level, then press Start." };
  const result = game.result();
  if (result) {
    const reason = REASON_TEXT[result.reason];
    if (result.reason === "resignation") return { text: "You resigned. The computer wins.", outcome: "loss", reason: result.reason };
    if (!result.winner) return { text: `Draw by ${reason}.`, outcome: "draw", reason: result.reason };
    if (result.winner === game.colour) return { text: `You win by ${reason}.`, outcome: "win", reason: result.reason };
    return { text: `The computer wins by ${reason}.`, outcome: "loss", reason: result.reason };
  }
  if (game.isComputerTurn()) return { text: "The computer is thinking." };
  return { text: game.chess.isCheck() ? "Your move. You are in check." : "Your move." };
}

function render() {
  const status = statusText();
  ui.status.textContent = status.text;
  ui.status.dataset.outcome = status.outcome ?? "";
  ui.status.dataset.reason = status.reason ?? "";

  const name = game ? openingName(openings, game.fens) : null;
  ui.opening.textContent = name ? `Opening: ${name.name} (${name.eco})` : "";
  ui.opening.dataset.eco = name?.eco ?? "";

  ui.board.dataset.fen = game ? game.fen() : START_FEN;
  ui.board.dataset.colour = game?.colour ?? "";
  ui.board.dataset.level = game?.level ?? "";
  ui.board.dataset.thinking = String(thinking);

  ui.setup.hidden = Boolean(game);
  ui.controls.hidden = !game;
  if (game) {
    const over = game.isOver();
    if (over) pendingConfirm = null;
    ui.undo.disabled = !game.canUndo();
    ui.resign.disabled = over;
    ui.gameButtons.hidden = Boolean(pendingConfirm);
    ui.confirm.hidden = !pendingConfirm;
    ui.gameInfo.textContent = `You play ${game.colour}. Level: ${LEVELS[game.level].label}.`;
    ui.undoCount.textContent = String(game.undoCount);
  }
  setInput(Boolean(game?.isPlayerTurn()) && !pendingConfirm && !engineFailed);
  ui.opening.hidden = screen.isOpen();
  ui.controls.hidden = !game || screen.isOpen();
  screen.sync();
}

// ---- The lesson after a game ----

// The lesson's engine: each search (and the memory clear before one) races the engine failing
// and a visible-time limit, so a stuck or dead engine ends in the lesson's failure sentence
// instead of a message that stays for ever.
const lessonEngine = {
  newGame: () => withVisibleTimeout(Promise.race([engine.newGame(), engineBroken]), SEARCH_GRACE_MS).catch((error) => {
    engineFailure();
    throw error;
  }),
  search: (fen, level) => withVisibleTimeout(Promise.race([engine.search(fen, level), engineBroken]), level.movetimeMs + SEARCH_GRACE_MS).catch((error) => {
    engineFailure();
    throw error;
  }),
};

const screen = createReviewScreen({
  ui,
  board,
  engine: lessonEngine,
  engineReady,
  engineFailed: () => engineFailed,
  storage,
  getGame: () => game,
  showFinalPosition: () => showPosition(),
  newGame: () => showSetup(),
  render: () => render(),
});

// ---- Wiring ----

for (const id of LEVEL_IDS) {
  const label = document.createElement("label");
  const input = document.createElement("input");
  input.type = "radio";
  input.name = "level";
  input.value = id;
  label.append(input, ` ${LEVELS[id].label}`);
  ui.levelChoices.append(label);
}

const prefs = loadPrefs(storage);
ui.setup.elements.colour.value = prefs.colour;
ui.setup.elements.level.value = prefs.level;

ui.setup.addEventListener("submit", (event) => {
  event.preventDefault();
  startGame(ui.setup.elements.colour.value, ui.setup.elements.level.value);
});
ui.undo.addEventListener("click", undo);
ui.resign.addEventListener("click", () => askToConfirm("resign"));
ui.newGame.addEventListener("click", () => (game && !game.isOver() ? askToConfirm("new") : showSetup()));
ui.confirmNo.addEventListener("click", () => {
  pendingConfirm = null;
  render();
});
ui.confirmYes.addEventListener("click", () => {
  const kind = pendingConfirm;
  pendingConfirm = null;
  if (kind === "resign") resign();
  else showSetup();
});

fetch("data/openings.json")
  .then((response) => response.json())
  .then((table) => {
    openings = table;
    render();
  });

game = loadGame(storage);
if (game) {
  board.setOrientation(game.colour === "white" ? COLOR.white : COLOR.black);
  engine.newGame();
}
showPosition();
render();
computerTurn();
