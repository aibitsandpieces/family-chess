// The game screen: board, setup, controls and the computer opponent.
import { Chessboard, COLOR, FEN, INPUT_EVENT_TYPE, BORDER_TYPE } from "../vendor/cm-chessboard@8.15.8/src/Chessboard.js";
import { Markers } from "../vendor/cm-chessboard@8.15.8/src/extensions/markers/Markers.js";
import { PromotionDialog, PROMOTION_DIALOG_RESULT_TYPE } from "../vendor/cm-chessboard@8.15.8/src/extensions/promotion-dialog/PromotionDialog.js";
import { Arrows } from "../vendor/cm-chessboard@8.15.8/src/extensions/arrows/Arrows.js";
import { Highlights, MARK } from "./highlights.js";
import { barsFor, lastCapture } from "./material.js";
import { createChecklist } from "./checklist-screen.js";
import { Engine } from "./engine.js";
import { chooseMove } from "./choose-move.js";
import { Game, REASON_TEXT, START_FEN } from "./game.js";
import { LEVELS, LEVEL_IDS } from "./levels.js";
import { DRILLS } from "./mates.js";
import { openingName } from "./openings.js";
import {
  clearGame, clearLast, importDone, loadLast, saveLast, loadCards, loadCoachSettings, loadGame, loadHistory, loadMistakes, loadPrefs, loadRecord, safeStorage, saveCards,
  saveCoachSetting, saveGame, saveHistory, savePrefs, saveRecord, savedLessonMoments,
} from "./storage.js";
import { createReviewScreen } from "./review-screen.js";
import { A11Y, BOARD_BARS, CHECKLIST, COACH, COUNT_WORD, HOME, LEVEL_HINT, MATES, MOMENT, PIECE_NAME, PIECE_PLURAL, START, TABS, TEXT, UPDATE, fill } from "./review-text.js";
import { visibleStopwatch, visibleTimer, withVisibleTimeout } from "./timers.js";
import { createCoach } from "./coach-screen.js";
import { addGame, coachOnFor, gameId, markLesson, today, warningBudget } from "./coach.js";
import { newCoachData, onYourOwn } from "./coach-state.js";
import { addCard, addLessonCards, cardFromFinding, cardFromWarning, dueCards } from "./practice.js";
import { addHistoryGame, addLessonCounts, resultFor, suggestion } from "./history.js";
import { createPracticeScreen } from "./practice-screen.js";
import { createPuzzlesScreen } from "./puzzles-screen.js";
import { createMatesScreen } from "./mates-screen.js";
import { createProgressScreen } from "./progress-screen.js";
import { takeAfterUpdate, watchForUpdates } from "./updates.js";
import { loadBoardColour } from "./board-colours.js";
import { applyBoardColour, createColoursScreen } from "./colours-screen.js";
import { loadStats, saveStats, addStatsGame } from "./stats.js";
import { addFinishedGame, emptyGames, entryFor } from "./games.js";
import { gamesKept, loadGames, saveGames } from "./storage.js";
import { versionLine } from "./version-line.js";
import { RELEASE } from "./version.js";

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
  lessonShowMe: $("lesson-show-me"),
  showLine: $("show-line"),
  coach: $("coach"),
  hint: $("hint"),
  warningButtons: $("warning-buttons"),
  takeBack: $("take-back"),
  playOn: $("play-on"),
  showMe: $("show-me"),
  coachSwitch: $("coach-switch"),
  coachSwitchLabel: $("coach-switch-label"),
  levelHint: $("level-hint"),
  levelHintText: $("level-hint-text"),
  levelHintChoose: $("level-hint-choose"),
  startExtras: $("start-extras"),
  practiceOffer: $("practice-offer"),
  practiceOfferText: $("practice-offer-text"),
  practiceStart: $("practice-start"),
  openPuzzles: $("open-puzzles"),
  openMates: $("open-mates"),
  openProgress: $("open-progress"),
  // Phase 2d
  head: $("head"),
  headTitle: $("head-title"),
  headNote: $("head-note"),
  homeGreeting: $("home-greeting"),
  gameBack: $("game-back"),
  computerBar: $("computer-bar"),
  computerName: $("computer-name"),
  computerLevel: $("computer-level"),
  computerTaken: $("computer-taken"),
  playerBar: $("player-bar"),
  playerName: $("player-name"),
  playerTaken: $("player-taken"),
  gameCard: $("game-card"),
  captureNote: $("capture-note"),
  checklistOpen: $("checklist-open"),
  checklistOpenLabel: $("checklist-open-label"),
  hintLabel: $("hint-label"),
  more: $("more"),
  moreLabel: $("more-label"),
  moreButtons: $("more-buttons"),
  moreClose: $("more-close"),
  tabs: $("tabs"),
  tabPlay: $("tab-play"),
  lastGame: $("last-game"),
  lastGameResult: $("last-game-result"),
  lastGameSee: $("last-game-see"),
  // Version 11: a game in progress kept while the start screen shows
  start: $("start"),
  keptGame: $("kept-game"),
  keptGameText: $("kept-game-text"),
  keptContinue: $("kept-continue"),
  keptConfirm: $("kept-confirm"),
  keptConfirmText: $("kept-confirm-text"),
  keptYes: $("kept-yes"),
  keptNo: $("kept-no"),
  hubMistakes: $("hub-mistakes"),
  hubLabel: $("hub-label"),
  hubText: $("hub-text"),
  hubNote: $("hub-note"),
  hubPractise: $("hub-practise"),
  practiceHeading: $("practice-heading"),
  puzzlesHeading: $("puzzles-heading"),
  progressHeading: $("progress-heading"),
  matesTitle: $("mates-title"),
  puzzleDots: $("puzzle-dots"),
  mates: $("mates"),
  updateOffer: $("update-offer"),
  updateOfferText: $("update-offer-text"),
  updateUse: $("update-use"),
  // Phase 2g
  lessonTop: $("lesson-top"),
  versionLine: $("version-line"),
  cardScroll: $("card-scroll"),
  cardMore: $("card-more"),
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
let turnWatch = null; // visible time since the player's turn began
let extra = null; // the practice screen open instead of the setup: practice | puzzles | mates | progress
// Phase 2d: "home" while the start screen shows with a finished game kept (for the "last game" row).
// Version 11 (the owner, 15 December 2026): also with a game in progress kept, after the back arrow;
// its row's button opens it again as it was.
let view = "game";
let keptAsk = false; // the start screen asks before a new game replaces the kept one
let keptAskedAt = 0; // when the question about the kept game appeared (performance.now())
const KEPT_YES_WAIT_MS = 400; // the yes button (keptYes) waits this long after the question appears
// Phase 2f: the service worker's page side (set up at the end, once everything it asks about exists)
let updates = { ready: () => false, useNow: () => false };
let moreOpen = false; // the More row (Resign, New game, Close) shows instead of the game buttons
let practiceFrom = "home"; // where a practice-card session was opened from: home | hub
let picked = null; // the square of the piece the player has picked up (its legal moves are marked)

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
  extensions: [{ class: Markers }, { class: PromotionDialog }, { class: Arrows }, { class: Highlights }],
});

function showPosition(animated = false) {
  const fen = game ? game.fen() : START_FEN;
  return board.setPosition(fen, animated).then(() => {
    ui.board.dataset.board = board.getPosition();
  });
}

function onBoardInput(event) {
  switch (event.type) {
    case INPUT_EVENT_TYPE.moveInputStarted: {
      const ok = Boolean(game?.isPlayerTurn() && event.piece && event.piece[0] === game.colour[0]);
      picked = ok ? event.squareFrom : null;
      drawMarks();
      return ok;
    }
    case INPUT_EVENT_TYPE.moveInputCanceled:
    case INPUT_EVENT_TYPE.moveInputFinished:
      picked = null;
      drawMarks();
      return undefined;
    case INPUT_EVENT_TYPE.validateMoveInput: {
      const { squareFrom: from, squareTo: to } = event;
      picked = null;
      if (!game?.isPlayerTurn()) return false;
      if (game.isPromotion(from, to)) {
        const owner = game;
        board.showPromotionDialog(to, game.colour === "white" ? COLOR.white : COLOR.black, (result) => {
          if (game !== owner) return; // the game was replaced while the chooser was open
          if (result?.type === PROMOTION_DIALOG_RESULT_TYPE.pieceSelected && game.playerMove(from, to, result.piece[1], moveMs())) {
            afterPlayerMove();
          } else {
            showPosition();
          }
        });
        return true;
      }
      if (!game.playerMove(from, to, undefined, moveMs())) return false; // illegal: the piece goes back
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

const moveMs = () => (turnWatch ? turnWatch.elapsed() : null);

// The player's turn begins: the move timer starts and the coach gets ready.
function playerTurnBegins() {
  turnWatch?.stop();
  turnWatch = game?.isPlayerTurn() ? visibleStopwatch() : null;
  coach.onPlayerTurn();
}

function afterPlayerMove() {
  turnWatch?.stop();
  turnWatch = null;
  saveGame(storage, game);
  coach.playerMoved();
  // Show the board as chess.js sees it (castling rook, en passant capture, promoted piece).
  setTimeout(() => showPosition(false), 0);
  render();
  computerTurn({ check: true });
}

// The computer's reply. startedAt: when the wait for the reply began (the player's move, or
// "Play on"), so the coach's check counts towards the minimum reply time and the 2 second limit.
// check: first let the coach check the player's move (it may show a warning instead).
async function computerTurn({ startedAt = performance.now(), check = false } = {}) {
  if (!game?.isComputerTurn() || engineFailed) return;
  const token = ++searchToken;
  const level = LEVELS[game.level];
  const started = startedAt;
  thinking = true;
  render();
  await engineReady;
  if (engineFailed) {
    thinking = false;
    render();
    return;
  }
  if (token !== searchToken) return;
  if (check) {
    let finding = null;
    try {
      finding = await coach.checkMove();
    } catch {
      finding = null;
    }
    if (token !== searchToken || engineFailed) return;
    if (finding) {
      thinking = false;
      coach.showWarning(finding, {
        onTakeBack: () => takeBack(),
        onPlayOn: () => computerTurn({ startedAt: performance.now() }),
      });
      addWarningCard(finding);
      render();
      return;
    }
  }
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
  if (token !== searchToken) return;
  render();
  playerTurnBegins();
  render();
}

// The coach's "Take it back": only the player's move, before the computer replies.
function takeBack() {
  if (!game?.takeBack()) return;
  saveGame(storage, game);
  showPosition(true);
  render();
  playerTurnBegins();
  render();
}

function cancelComputer() {
  searchToken++;
  thinking = false;
  coach.cancel();
  engine.stop();
}

function startGame(colourChoice, levelId) {
  closePromotion();
  savePrefs(storage, { colour: colourChoice, level: levelId });
  const colour = colourChoice === "random" ? (Math.random() < 0.5 ? "white" : "black") : colourChoice;
  clearLast(storage); // this is a new game, even if its moves turn out the same as the last one
  historyNoted = null;
  view = "game";
  moreOpen = false;
  picked = null;
  cancelComputer();
  screen.reset();
  coach.reset();
  const on = ui.coachSwitch.checked;
  saveCoachSetting(storage, levelId, on);
  game = new Game({ colour, level: levelId, coach: newCoachData(levelId, on, warningBudget(levelId, loadRecord(storage))) });
  saveGame(storage, game);
  engine.newGame();
  board.setOrientation(colour === "white" ? COLOR.white : COLOR.black);
  showPosition();
  render();
  if (game.isPlayerTurn()) playerTurnBegins();
  render();
  computerTurn();
}

function showSetup() {
  closePromotion();
  view = "game";
  moreOpen = false;
  picked = null;
  checklist.close();
  cancelComputer();
  setInput(false);
  screen.reset();
  coach.reset();
  turnWatch?.stop();
  turnWatch = null;
  game = null;
  clearGame(storage);
  showPosition();
  refreshStart();
  render();
}

// Phase 2d: after a game ends, the back arrow and New game go to the start screen. The finished game
// and its lesson stay saved (for the "last game" row) until the next game starts. A lesson analysis
// still running stops; it runs again if the player opens the lesson (the same answers every time).
function goHome() {
  if (!game) return showSetup();
  closePromotion();
  checklist.close();
  cancelComputer();
  setInput(false);
  screen.leave();
  moreOpen = false;
  pendingConfirm = null;
  picked = null;
  keptAsk = false;
  // Version 11: a game in progress is kept exactly as saved; its move time and the hint's pause stop
  // counting until it is continued (the computer's and the coach's searches stopped above)
  if (!game.isOver()) {
    turnWatch?.hold();
    coach.away();
  }
  view = "home";
  board.removeArrows();
  board.setOrientation(COLOR.white);
  board.setPosition(START_FEN, false).then(() => {
    ui.board.dataset.board = board.getPosition();
  });
  refreshStart();
  render();
}

// The "last game" row: back to the finished game's screen, where its lesson is.
function backToLastGame() {
  if (!game?.isOver() || view !== "home" || extra) return;
  view = "game";
  board.setOrientation(game.colour === "white" ? COLOR.white : COLOR.black);
  showPosition();
  render();
}

// Version 11: back to the kept game, as it was. The computer searches again if it was its turn
// (its moves use a time limit); the coach's turn check runs again (remembered results, node-limited
// searches with a clean memory: the same answers); a warning that showed shows again.
function continueGame() {
  if (!kept() || extra) return;
  view = "game";
  keptAsk = false;
  board.setOrientation(game.colour === "white" ? COLOR.white : COLOR.black);
  showPosition();
  render(); // the coach's engines start again (matchCoachEngines)
  turnWatch?.release();
  coach.back();
  render();
  if (!coach.isWarning()) computerTurn();
}

// Version 11: New game on the start screen while a game is kept asks first; Yes abandons the kept
// game as New game does, then starts the new one with the choices made.
function startFromForm() {
  if (kept()) {
    // after the Phase 2j re-check: only the yes button (keptYes) ever abandons a kept game; the
    // form (a second tap on New game, Enter on a choice) only opens the question, with the safe
    // answer focused
    if (!keptAsk) {
      keptAsk = true;
      keptAskedAt = performance.now();
      refreshStart();
      render();
      ui.keptNo.focus();
    }
    return;
  }
  newFromForm();
}

// Version 11: a new game from the form's choices (with a kept game, only after its yes button).
function newFromForm() {
  keptAsk = false;
  checklist.close();
  turnWatch?.stop();
  turnWatch = null;
  startGame(ui.setup.elements.colour.value, ui.setup.elements.level.value);
}

function undo() {
  if (!game?.canUndo() || coach.isWarning() || checklist.isOpen()) return;
  if (thinking) cancelComputer();
  closePromotion();
  game.undo();
  saveGame(storage, game);
  showPosition(true);
  render();
  playerTurnBegins();
  render();
}

function resign() {
  closePromotion();
  moreOpen = false;
  cancelComputer();
  coach.reset();
  if (game?.resign()) saveGame(storage, game);
  render();
}

function askToConfirm(kind) {
  pendingConfirm = kind;
  moreOpen = false;
  ui.confirmText.textContent = kind === "resign" ? "Resign this game?" : "Start a new game? This one will be lost.";
  ui.confirmYes.textContent = kind === "resign" ? "Yes, resign" : HOME.keptYes; // one template for both (Version 11)
  render();
}

// ---- Drawing the panel ----

function statusText() {
  // (also on the start screen while a finished game is kept, after the Phase 2d fresh review)
  if (engineFailed && (!game?.isOver() || atHome())) return { text: ENGINE_FAILED_TEXT, outcome: "", reason: "engine" };
  if (stillLoading && !engineIsReady && !engineFailed && (!game?.isOver() || atHome())) return { text: TEXT.stillLoading };
  if (kept()) return { text: HOME.keptPrompt, prompt: true };
  if (atHome()) return { text: "Choose your colour and level, then press Start.", prompt: true };
  const result = game.result();
  if (result) {
    const reason = REASON_TEXT[result.reason];
    if (result.reason === "resignation") return { text: "You resigned. The computer wins.", outcome: "loss", reason: result.reason };
    if (!result.winner) return { text: `Draw by ${reason}.`, outcome: "draw", reason: result.reason };
    if (result.winner === game.colour) return { text: `You win by ${reason}.`, outcome: "win", reason: result.reason };
    return { text: `The computer wins by ${reason}.`, outcome: "loss", reason: result.reason };
  }
  if (coach.isWarning()) return { text: COACH.waiting };
  if (game.isComputerTurn()) return { text: "The computer is thinking." };
  return { text: game.chess.isCheck() ? "Your move. You are in check." : "Your move." };
}

// A game that is not finished (on the game screen, or kept while the start screen shows).
const inProgress = () => Boolean(game) && !game.isOver();
// Version 11: a game in progress kept while the start screen shows (after the back arrow).
const kept = () => inProgress() && view === "home";
// A game in progress on its own screen: the tabs never show there.
const playing = () => inProgress() && view !== "home";
// The start screen shows: no game, or a game kept (finished or not) while the player is on it.
const atHome = () => !game || view === "home";

function render() {
  const status = statusText();
  ui.status.textContent = status.text;
  ui.status.dataset.outcome = status.outcome ?? "";
  ui.status.dataset.reason = status.reason ?? "";
  ui.status.dataset.prompt = String(Boolean(status.prompt));

  const name = game ? openingName(openings, game.fens) : null;
  ui.opening.textContent = name ? `Opening: ${name.name} (${name.eco})` : "";
  ui.opening.dataset.eco = name?.eco ?? "";

  const home = atHome();
  const listOpen = checklist.isOpen();
  const shown = home ? null : game; // the game whose screen shows
  ui.board.dataset.fen = shown ? game.fen() : START_FEN;
  ui.board.dataset.colour = shown?.colour ?? "";
  ui.board.dataset.level = shown?.level ?? "";
  ui.board.dataset.thinking = String(thinking);

  ui.setup.hidden = !home || Boolean(extra);
  ui.startExtras.hidden = !home || Boolean(extra);
  ui.keptGame.hidden = !home || Boolean(extra) || !kept();
  // Phase 2f: a new version is offered only on the start screen, never in a game or a lesson
  ui.updateOffer.dataset.state = updates.ready() ? "ready" : "";
  // never while a game in progress is kept (an update is never used during a game)
  ui.updateOffer.hidden = !home || kept() || Boolean(extra) || !updates.ready();
  // Phase 2g: the version this is; a new version waiting takes its place, saying its number if it can
  const waitingNumber = updates.ready() ? updates.waitingNumber?.() ?? null : null;
  ui.updateOffer.dataset.version = waitingNumber === null ? "" : String(waitingNumber);
  const offerText = waitingNumber === null ? UPDATE.ready : fill(UPDATE.readyNumber, { n: waitingNumber });
  if (ui.updateOfferText.textContent !== offerText) ui.updateOfferText.textContent = offerText;
  ui.versionLine.hidden = !ui.updateOffer.hidden;
  ui.status.hidden = Boolean(extra) || listOpen;
  if (shown) {
    const over = game.isOver();
    if (over) pendingConfirm = null;
    if (over) moreOpen = false;
    const warning = coach.isWarning();
    ui.undo.disabled = !game.canUndo() || warning;
    ui.resign.disabled = over;
    ui.resign.hidden = over;
    ui.moreClose.hidden = over;
    ui.gameButtons.hidden = over || Boolean(pendingConfirm) || moreOpen || warning;
    ui.moreButtons.hidden = Boolean(pendingConfirm) || !(moreOpen || over);
    ui.confirm.hidden = !pendingConfirm;
    ui.confirmText.hidden = !pendingConfirm; // the question sits at the top of the card (Phase 2g)
    ui.checklistOpen.disabled = !game.isPlayerTurn() || Boolean(pendingConfirm) || warning || over;
    ui.gameInfo.textContent = `You play ${game.colour}. Level: ${LEVELS[game.level].label}.`;
    // after a game started with the coach's record, say whether it was played with help
    ui.gameInfo.dataset.help = over && game.coach ? (onYourOwn(game) ? "own" : "help") : "";
    if (over && game.coach) ui.gameInfo.textContent = onYourOwn(game) ? COACH.onYourOwn : COACH.withHelp;
    ui.undoCount.textContent = String(game.undoCount);
  }
  if (!shown) ui.confirmText.hidden = true;
  setInput(Boolean(shown?.isPlayerTurn()) && !pendingConfirm && !engineFailed && !coach.isWarning() && !listOpen);
  ui.controls.hidden = !shown || screen.isOpen() || listOpen || Boolean(extra);
  noteGameEnd();
  noteHistory();
  matchCoachEngines();
  coach.draw();
  ui.coach.hidden = ui.coach.hidden || screen.isOpen() || listOpen || home;
  if (!(game && home)) screen.sync();
  if (extra) document.body.dataset.screen = extra;
  else if (home) document.body.dataset.screen = "setup";
  else if (listOpen) document.body.dataset.screen = "checklist";
  else document.body.dataset.screen = screen.isOpen() ? "lesson" : "game";
  document.body.dataset.startExtra = String(home && !extra && (!ui.practiceOffer.hidden || !ui.levelHint.hidden));
  drawBars();
  drawMarks();
  drawChrome();
  if (toFit) {
    toFit = false;
    fitTaken(ui.computerTaken);
    fitTaken(ui.playerTaken);
  }
}

// ---- Phase 2d: the header, name bars, board marks, tabs and the Practise screen ----

function showOnly(elements, visible) {
  for (const el of elements) el.hidden = el !== visible;
}

const BACKS = [ui.gameBack, ui.lessonExit, $("checklist-close"), $("practice-back"), $("puzzles-back"), $("mates-back"), $("progress-back"), $("colours-back")];
const TITLES = [ui.headTitle, ui.practiceHeading, ui.puzzlesHeading, ui.progressHeading, ui.matesTitle, $("colours-heading")];

// The parts of the screen around the board that depend on which screen shows.
function drawChrome() {
  const screenName = document.body.dataset.screen;
  const matesState = ui.mates.dataset.state;
  const hub = screenName === "mates" && matesState === "choose";
  let back = null;
  let title = ui.headTitle;
  let note = "";
  ui.homeGreeting.hidden = screenName !== "setup";
  if (screenName === "setup") {
    ui.homeGreeting.textContent = HOME.greeting;
    ui.headTitle.textContent = HOME.heading;
  } else if (screenName === "game") {
    back = ui.gameBack;
    ui.headTitle.textContent = BOARD_BARS.title;
  } else if (screenName === "lesson") {
    back = ui.lessonExit;
    ui.headTitle.textContent = TEXT.heading;
  } else if (screenName === "checklist") {
    back = $("checklist-close");
    ui.headTitle.textContent = CHECKLIST.title;
    note = ui.headNote.textContent; // the checklist writes its step
  } else if (screenName === "practice") {
    back = $("practice-back");
    back.setAttribute("aria-label", practiceFrom === "hub" ? A11Y.backToPractise : A11Y.backToStart);
    title = ui.practiceHeading;
  } else if (screenName === "puzzles") {
    back = $("puzzles-back");
    title = ui.puzzlesHeading;
  } else if (screenName === "progress") {
    back = $("progress-back");
    title = ui.progressHeading;
  } else if (screenName === "colours") {
    back = $("colours-back");
    title = $("colours-heading");
  } else if (screenName === "mates") {
    back = $("mates-back");
    back.setAttribute("aria-label", hub ? A11Y.backToStart : A11Y.backToPractise);
    if (hub) ui.headTitle.textContent = HOME.practiseHeading;
    else {
      title = ui.matesTitle;
      const drill = ui.mates.dataset.drill;
      ui.matesTitle.textContent = Object.hasOwn(MATES.name, drill) ? MATES.name[drill] : MATES.heading;
      const at = Object.hasOwn(DRILLS, drill) ? DRILLS[drill].indexOf(ui.mates.dataset.start) : -1;
      note = at >= 0 ? fill(HOME.startOf, { n: at + 1, count: DRILLS[drill].length }) : "";
    }
  }
  showOnly(BACKS, back);
  showOnly(TITLES, title);
  ui.headNote.textContent = note;
  // the tab bar: only where it belongs, and never with a game in progress
  const tabs = !playing() && (screenName === "setup" || screenName === "puzzles" || screenName === "progress" || hub);
  ui.tabs.hidden = !tabs;
  const active = screenName === "setup" ? ui.tabPlay : hub ? ui.openMates : screenName === "puzzles" ? ui.openPuzzles : screenName === "progress" ? ui.openProgress : null;
  for (const t of [ui.tabPlay, ui.openMates, ui.openPuzzles, ui.openProgress]) {
    if (t === active) t.setAttribute("aria-current", "page");
    else t.removeAttribute("aria-current");
  }
  // screens with no board: the start screen, the Practise screen and Progress
  const layout = screenName === "setup" || screenName === "progress" || screenName === "colours" || hub ? "plain" : "board";
  const shownAgain = layout === "board" && document.body.dataset.layout !== "board";
  document.body.dataset.layout = layout;
  // the board was hidden (no size); size it again at once rather than when the browser reports the
  // resize, so it is ready for the first move as soon as it shows
  if (shownAgain) board.view.handleResize();
  // the Practise screen's mistakes card
  ui.hubMistakes.hidden = !hub;
  if (hub) {
    const due = dueCards(loadCards(storage), today()).length;
    ui.hubText.textContent = due === 0 ? HOME.noneDue : offerWords(due);
    ui.hubPractise.hidden = due === 0;
    ui.hubMistakes.dataset.due = String(due);
  }
  // the puzzles' dots: done, this one, still to come (and the rows around the board only when used)
  const puzzles = $("puzzles");
  ui.puzzleDots.hidden = screenName !== "puzzles" || puzzles.dataset.index === "";
  if (!ui.puzzleDots.hidden) {
    const index = Number(puzzles.dataset.index);
    [...ui.puzzleDots.children].forEach((dot, i) => {
      dot.className = i < index ? "dot done" : i === index ? "dot now" : "dot";
    });
  }
  // Phase 2g: on every screen with a board the strip above it is there, used or empty, so the board
  // is always in the same place; the lesson's heading and the checklist's steps sit in it
  $("above").hidden = layout === "plain";
  $("below").hidden = ui.playerBar.hidden;
  ui.lessonTop.hidden = screenName !== "lesson" || ui.lesson.hidden;
  updateCardMore();
}

// Phase 2g: the card keeps one height, so when its words are longer than it is, they scroll and the
// card says so (the checklist's words) until they are scrolled to the end.
// After the fresh review: only the question, the coach's message, the status and the capture
// sentence count; the game info and the opening name (the last lines) can be scrolled to, but the
// note does not come and go for them.
function updateCardMore() {
  const box = ui.cardScroll;
  let shown = false;
  if (box.offsetParent !== null) {
    const bottom = box.getBoundingClientRect().bottom;
    shown = [ui.confirmText, ui.coach, ui.status, ui.captureNote].some((el) => !el.hidden && el.offsetParent !== null && el.getBoundingClientRect().bottom > bottom + 2);
  }
  if (ui.cardMore.hidden === !shown) return;
  ui.cardMore.hidden = !shown;
}

// After the fresh review: when the coach's message or a question appears or changes, the card
// scrolls so all of it shows.
function showInCard(el) {
  if (el.hidden || el.offsetParent === null) return;
  const box = ui.cardScroll.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  if (r.top < box.top) ui.cardScroll.scrollTop -= box.top - r.top;
  else if (r.bottom > box.bottom) ui.cardScroll.scrollTop += Math.min(r.bottom - box.bottom, r.top - box.top);
}

const TAKEN_ORDER_WORDS = (list) => {
  const counts = {};
  for (const p of list) counts[p] = (counts[p] ?? 0) + 1;
  const parts = Object.entries(counts).map(([p, n]) => (n === 1 ? fill(MOMENT.forOne, { piece: PIECE_NAME[p] }) : fill(MOMENT.forSeveral, { count: COUNT_WORD[n] ?? String(n), pieces: PIECE_PLURAL[p] })));
  if (parts.length === 0) return BOARD_BARS.noneTaken;
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")}${MOMENT.forJoin}${parts.at(-1)}`;
};

function drawTaken(el, bar, side, colourLetter, latest = null) {
  el.replaceChildren();
  let marked = false;
  for (const p of side.taken) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "taken-piece");
    svg.setAttribute("viewBox", "0 0 40 40");
    svg.setAttribute("aria-hidden", "true");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", `vendor/cm-chessboard@8.15.8/assets/pieces/standard.svg#${colourLetter}${p}`);
    svg.append(use);
    // the piece taken by the last move is marked until the next move
    if (latest === p && !marked) {
      svg.classList.add("latest");
      marked = true;
    }
    el.append(svg);
  }
  bar.dataset.latest = marked ? latest : "";
  if (side.ahead > 0) {
    const ahead = document.createElement("span");
    ahead.className = "ahead";
    ahead.textContent = fill(BOARD_BARS.ahead, { n: side.ahead });
    el.append(ahead);
  }
  bar.dataset.taken = side.taken.join(",");
  bar.dataset.ahead = side.ahead > 0 ? String(side.ahead) : "";
  toFit = true;
}
let toFit = false;

// Phase 2g: the taken pieces stay on one row: with many, they are drawn smaller and closer, as little
// as the bar's width needs (worked out again when the screen changes size).
function fitTaken(el) {
  el.dataset.squeeze = "0";
  if (el.offsetParent === null) return;
  const bar = el.closest(".name-bar");
  const fits = () => el.scrollWidth <= el.clientWidth + 0.5 && bar.scrollWidth <= bar.clientWidth + 0.5;
  for (let level = 1; level <= 4 && !fits(); level++) el.dataset.squeeze = String(level);
}

// The two name bars around the board, with the pieces each side has taken and who is ahead.
// The screen is drawn very often (the coach redraws it while it checks), so the bars are worked out
// again only when the game, its moves or what shows has changed.
let barsDrawn = "";
function drawBars() {
  const show = Boolean(game) && !atHome() && !extra && !screen.isOpen() && !checklist.isOpen();
  const key = `${show}|${game && !atHome() ? `${game.startFen}|${game.colour}|${game.level}|${game.moves.join(",")}` : ""}`;
  if (key === barsDrawn) return;
  barsDrawn = key;
  ui.computerBar.hidden = !show;
  ui.playerBar.hidden = !show;
  // what the last move took, said in the card as well as the usual status (C3b)
  const took = game && !atHome() ? lastCapture(game.chess.history({ verbose: true }), game.colour) : null;
  ui.board.dataset.lastCapture = took?.piece ?? "";
  ui.captureNote.hidden = !show || !took;
  ui.captureNote.dataset.by = took?.by ?? "";
  ui.captureNote.textContent = took ? fill(took.by === "player" ? BOARD_BARS.youTook : BOARD_BARS.computerTook, { piece: PIECE_NAME[took.piece], square: took.square }) : "";
  if (!show) return;
  const bars = barsFor(game.chess, game.colour);
  const mine = game.colour[0];
  const theirs = mine === "w" ? "b" : "w";
  ui.computerName.textContent = BOARD_BARS.computer;
  ui.computerLevel.textContent = LEVELS[game.level].label;
  ui.playerName.textContent = BOARD_BARS.you;
  drawTaken(ui.computerTaken, ui.computerBar, bars.computer, mine, took?.by === "computer" ? took.piece : null);
  drawTaken(ui.playerTaken, ui.playerBar, bars.player, theirs, took?.by === "player" ? took.piece : null);
  const aheadWords = (side, many, one) => (side.ahead === 0 ? "" : ` ${side.ahead === 1 ? one : fill(many, { n: side.ahead })}`);
  ui.computerTaken.setAttribute("aria-label", fill(BOARD_BARS.computerTaken, { list: TAKEN_ORDER_WORDS(bars.computer.taken) }) + aheadWords(bars.computer, BOARD_BARS.computerAhead, BOARD_BARS.computerAheadOne));
  ui.playerTaken.setAttribute("aria-label", fill(BOARD_BARS.youTaken, { list: TAKEN_ORDER_WORDS(bars.player.taken) }) + aheadWords(bars.player, BOARD_BARS.youAhead, BOARD_BARS.youAheadOne));
}

function kingSquareOf(chess, colourLetter) {
  for (const row of chess.board()) for (const p of row) if (p && p.type === "k" && p.color === colourLetter) return p.square;
  return null;
}

// The game screen's marks: the last move, the king in check, and the legal moves of a piece picked up.
function drawMarks() {
  if (checklist.isOpen()) return; // the checklist draws its own lit squares
  const onGame = document.body.dataset.screen === "game" && game && !atHome();
  const marks = [];
  let last = "";
  let inCheck = "";
  let legal = [];
  if (onGame) {
    last = game.moves.at(-1)?.slice(0, 4) ?? "";
    if (last) marks.push({ square: last.slice(0, 2), kind: MARK.last }, { square: last.slice(2, 4), kind: MARK.last });
    if (game.chess.isCheck()) {
      inCheck = kingSquareOf(game.chess, game.chess.turn()) ?? "";
      if (inCheck) marks.push({ square: inCheck, kind: MARK.check });
    }
    if (picked && game.isPlayerTurn()) {
      const seen = new Set();
      for (const m of game.chess.moves({ square: picked, verbose: true })) {
        if (seen.has(m.to)) continue;
        seen.add(m.to);
        legal.push(m.to);
        marks.push({ square: m.to, kind: m.captured ? MARK.ring : MARK.dot });
      }
    }
  }
  // only when the marks change (the screen is drawn very often)
  if (JSON.stringify(marks) !== JSON.stringify(board.getHighlights())) board.setHighlights(marks);
  ui.board.dataset.lastMove = last;
  ui.board.dataset.inCheck = inCheck;
  ui.board.dataset.legal = legal.join(",");
}

// ---- The player's record (for the warning budget) ----

// A finished game with coach data goes into the record once.
function noteGameEnd() {
  if (!game?.isOver() || !game.coach) return;
  const id = gameId(game.startFen, game.moves);
  const record = loadRecord(storage);
  if (record.games.some((g) => g.id === id)) return;
  let playerMoves = 0;
  for (let ply = 0; ply < game.moves.length; ply++) if (game.isPlayerPly(ply)) playerMoves++;
  saveRecord(storage, addGame(record, {
    id, level: game.level, date: today(), playerMoves, onYourOwn: onYourOwn(game), warningsOn: game.coach.features.warning,
    warnings: game.coach.counts.warnings, lesson: null,
  }));
}

// The lesson is ready: note whether it found a lost piece, add its counts to the history, and
// turn its moments into practice cards (once per game).
function noteLesson(finished, review) {
  if (!finished) return;
  const id = gameId(finished.startFen, finished.moves);
  noteHistory();
  const last = loadLast(storage);
  saveHistory(storage, addLessonCounts(loadHistory(storage), last?.game === id ? last.id : id, review.counts));
  saveCards(storage, addLessonCards(loadCards(storage), id, review.moments, today()));
  if (!finished.coach) return;
  noteGameEnd();
  saveRecord(storage, markLesson(loadRecord(storage), id, review.counts.unprotected > 0));
}

// ---- Practice spread over days (Phase 2c) ----

// A finished game with at least one player move goes into the history once.
let historyNoted = null;
function noteHistory() {
  if (!game?.isOver()) return;
  const id = gameId(game.startFen, game.moves);
  if (historyNoted === id) return;
  historyNoted = id;
  let playerMoves = 0;
  for (let ply = 0; ply < game.moves.length; ply++) if (game.isPlayerPly(ply)) playerMoves++;
  if (playerMoves === 0) return;
  if (loadLast(storage)?.game === id) return; // this finished game is already in the history
  const history = loadHistory(storage);
  // each finished game gets its own entry, even with the same moves as an earlier one
  // (the time and a random number: a fixed clock alone, as in tests, would give the same id twice)
  const entryId = gameId(`${id}|${game.level}|${today()}`, [String(Date.now()), String(Math.random())]);
  if (history.games.some((g) => g.id === entryId)) return;
  const entry = {
    id: entryId, date: today(), level: game.level, result: resultFor(game.result(), game.colour), onYourOwn: onYourOwn(game),
    coach: Boolean(game.coach?.on), playerMoves, counts: null,
  };
  // Phase 2g: the all-time numbers (filled from the history before this game the first time) and the
  // game's moves, counted once at the same moment as the history entry
  const stats = loadStats(storage, history);
  saveHistory(storage, addHistoryGame(history, entry));
  saveStats(storage, addStatsGame(stats, entry));
  saveGames(storage, addFinishedGame(loadGames(storage), entryFor(game, entryId, entry.date, entry.result)));
  saveLast(storage, { version: 1, game: id, id: entryId });
}

// Every warning shown becomes a practice card.
function addWarningCard(finding) {
  if (!game) return;
  saveCards(storage, addCard(loadCards(storage), cardFromFinding(finding, game.level, today())));
}

// The first time (the import was never done), the warnings kept since Phase 2b and the last game's
// lesson become cards, through the same checks as every card.
function importCards() {
  if (importDone(storage)) return;
  const date = today();
  let cards = loadCards(storage);
  for (const item of loadMistakes(storage).items) cards = addCard(cards, cardFromWarning(item, date));
  const lesson = savedLessonMoments(storage);
  if (lesson) cards = addLessonCards(cards, lesson.id, lesson.moments, date);
  // nothing is written when there is nothing to import, so opening the game saves nothing
  if (cards.cards.length > 0) saveCards(storage, cards);
}

// Phase 2g: the first time (no games key yet), the finished game still saved is taken in once, if the
// history already counted it (otherwise noteHistory adds it with its history entry).
function importFinishedGame() {
  if (gamesKept(storage) || !game?.isOver()) return;
  const last = loadLast(storage);
  if (last?.game !== gameId(game.startFen, game.moves)) return;
  const entry = loadHistory(storage).games.find((g) => g.id === last.id);
  if (!entry) return;
  saveGames(storage, addFinishedGame(emptyGames(), entryFor(game, entry.id, entry.date, entry.result)));
}

// The offer's words: no number; one card due reads as one (after the Phase 2j fresh review).
function offerWords(due) {
  return due === 1 ? START.oneReady : START.offer;
}

// The start screen's offer of practice and the level suggestion.
function refreshStart() {
  const due = dueCards(loadCards(storage), today()).length;
  ui.practiceOffer.hidden = due === 0;
  ui.practiceOffer.dataset.due = String(due);
  ui.practiceOfferText.textContent = offerWords(due); // no number (Version 11, the owner)
  // the "last game" row, while a finished game is kept on the start screen
  const last = game?.isOver() && view === "home" ? resultFor(game.result(), game.colour) : null;
  ui.lastGame.hidden = !last;
  if (last) {
    ui.lastGameResult.textContent = HOME.last[last];
    ui.lastGameSee.textContent = TEXT.seeLesson;
  }
  // Version 11: the kept game's row, the form's button and the question before a new game
  const keeping = kept();
  if (!keeping) keptAsk = false;
  ui.keptGame.hidden = !keeping || !atHome() || Boolean(extra);
  if (keeping) ui.keptGameText.textContent = fill(HOME.keptText, { level: LEVELS[game.level]?.label ?? "", colour: HOME.colours[game.colour] ?? "" });
  // with a game kept, Continue is the large main button and the form's New game the second one
  ui.start.textContent = keeping ? HOME.newGame : HOME.start;
  ui.start.classList.toggle("primary", !keeping);
  ui.start.hidden = keptAsk;
  ui.keptConfirm.hidden = !keptAsk;
  // while the question about the kept game shows, its own answers stand in for Continue ("No, keep
  // it" goes back to it), so a short phone still fits the question
  ui.keptContinue.hidden = keptAsk;
  showLevelHint();
}

// Suggests moving up or down for the level picked. Its button only picks that level; the player
// still presses Start.
function showLevelHint() {
  const level = ui.setup.elements.level.value;
  const s = Object.hasOwn(LEVELS, level) ? suggestion(loadHistory(storage), level) : null;
  ui.levelHint.hidden = !s;
  ui.levelHint.dataset.suggest = s ? `${s.direction}:${s.to}` : "";
  document.body.dataset.startExtra = String(atHome() && !extra && (!ui.practiceOffer.hidden || Boolean(s)));
  if (!s) return;
  ui.levelHintText.textContent = fill(LEVEL_HINT[s.direction], { level: LEVELS[level].label, to: LEVELS[s.to].label, wins: s.wins, draws: s.draws, losses: s.losses });
  ui.levelHintChoose.textContent = fill(LEVEL_HINT.choose, { to: LEVELS[s.to].label });
  ui.levelHintChoose.dataset.to = s.to;
}

// Practice screens open only when no game is in progress (a finished game kept for the "last game"
// row is not in progress). Another practice screen open is closed first (the tabs switch directly).
function openExtra(name, from = "home") {
  if (game && view !== "home") return; // Version 11: also with a game in progress kept
  keptAsk = false;
  if (extra === name && name !== "practice") return;
  if (extra) closeExtra({ toHome: false });
  closePromotion();
  if (name === "practice") practiceFrom = from;
  extra = name;
  render();
  extras[name].open();
  drawChrome();
}

function closeExtra({ toHome = true } = {}) {
  if (!extra) return;
  const closing = extra;
  extra = null; // from now on practice searches are refused
  engine.stop();
  extras[closing].close();
  board.removeArrows();
  board.removeMarkers();
  board.setOrientation(COLOR.white);
  if (game && view === "home") {
    board.setPosition(START_FEN, false).then(() => {
      ui.board.dataset.board = board.getPosition();
    });
  } else showPosition();
  refreshStart();
  render();
  // a card session opened from the Practise screen goes back to it
  if (toHome && closing === "practice" && practiceFrom === "hub") openExtra("mates");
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
  newGame: () => goHome(),
  render: () => render(),
  onReview: (finished, review) => noteLesson(finished, review),
});

// The coach's own engines: two more copies of the same engine file, each in its own Web Worker.
// They are started only while a game with the coach on is in progress (never for a finished game
// or the lesson, which then has the computer to itself) and shut down when the game ends. All the
// coach's searches run there (the background on the first, the check after a move on both side
// by side), so the game's engine stays free for the computer and the lesson. One that fails or
// stops answering is dropped; with none (also while they load), the coach uses the game's engine
// as before. They never play the computer's moves.
const COACH_ENGINES = 2;
const coachHelpers = []; // ready to use
const coachWorkers = []; // every coach worker started, loading or ready
function startCoachEngine() {
  let helperWorker;
  try {
    helperWorker = new Worker(new URL("../vendor/stockfish@19.0.1/stockfish-19-lite-single.js", import.meta.url));
  } catch {
    return;
  }
  let onLine = () => {};
  const helper = new Engine({ send: (command) => helperWorker.postMessage(command), onLine: (f) => (onLine = f) });
  helperWorker.onmessage = (event) => onLine(event.data);
  const drop = () => {
    const at = coachHelpers.indexOf(wrapped);
    if (at >= 0) coachHelpers.splice(at, 1);
    const w = coachWorkers.indexOf(helperWorker);
    if (w >= 0) coachWorkers.splice(w, 1);
    helperWorker.terminate();
  };
  helperWorker.onerror = (event) => {
    event.preventDefault();
    drop();
  };
  const wrapped = {
    newGame: () => withVisibleTimeout(helper.newGame(), SEARCH_GRACE_MS).catch((error) => {
      drop();
      throw error;
    }),
    search: (fen, level) => withVisibleTimeout(helper.search(fen, level), level.movetimeMs + SEARCH_GRACE_MS).catch((error) => {
      drop();
      throw error;
    }),
    stop: () => helper.stop(),
  };
  coachWorkers.push(helperWorker);
  withVisibleTimeout(helper.init(), ENGINE_LOAD_TIMEOUT_MS).then(() => {
    if (coachWorkers.includes(helperWorker)) coachHelpers.push(wrapped);
  }, drop);
}

// Starts or shuts down the coach's engines to match the game (called whenever the screen is drawn).
function matchCoachEngines() {
  // Version 11: only while the game's own screen shows (shut down while the game is kept)
  const wanted = engineIsReady && !engineFailed && Boolean(game?.coach?.on) && !game.isOver() && view !== "home";
  if (wanted && coachWorkers.length === 0) {
    for (let i = 0; i < COACH_ENGINES; i++) startCoachEngine();
  } else if (!wanted && coachWorkers.length > 0) {
    for (const w of coachWorkers.splice(0)) w.terminate();
    coachHelpers.splice(0);
  }
}

const coach = createCoach({
  ui,
  board,
  engines: () => ({
    main: {
      newGame: () => lessonEngine.newGame(),
      search: (fen, level) => lessonEngine.search(fen, level),
      stop: () => engine.stop(),
    },
    helpers: [...coachHelpers],
  }),
  storage,
  getGame: () => game,
  saveGame: () => game && saveGame(storage, game),
  render: () => render(),
  blocked: () => Boolean(pendingConfirm) || moreOpen, // a confirm or the More row shows instead of the warning
});

// Phase 2d: the checklist before each move (plain code only). Closing it redraws the game as it was.
const checklist = createChecklist({
  board,
  getGame: () => game,
  saveGame: () => game && saveGame(storage, game),
  onClose: () => {
    render();
    ui.checklistOpen.focus();
  },
});

// The practice screens use the game's one engine, through the lesson's engine wrapper (every
// search races the engine failing and a visible-time limit).
// The board for these screens also notes each position it shows on #board (data-board), as the
// game screen does.
const extraBoard = {
  setPosition: (fen, animated) => board.setPosition(fen, animated).then(() => {
    ui.board.dataset.board = board.getPosition();
  }),
  getPosition: () => board.getPosition(),
  setOrientation: (colour) => board.setOrientation(colour),
  enableMoveInput: (handler, colour) => board.enableMoveInput(handler, colour),
  disableMoveInput: () => board.disableMoveInput(),
  addArrow: (...args) => board.addArrow(...args),
  removeArrows: () => board.removeArrows(),
  addMarker: (...args) => board.addMarker(...args),
  removeMarkers: () => board.removeMarkers(),
  // Phase 2j: what board-show.js needs to check the pieces drawn and draw them again
  get view() {
    return board.view;
  },
  get state() {
    return board.state;
  },
  get positionAnimationsQueue() {
    return board.positionAnimationsQueue;
  },
  props: board.props,
  context: board.context,
};
// Their searches wait until the engine has loaded, so a move made while it loads is never taken for
// an engine that stopped working. Leaving a practice screen stops the search running, and any
// search asked for while no practice screen is open is refused, so a game started straight after
// never waits behind practice work (after the Phase 2c fresh review).
const LEFT = "left-practice";
const extraEngine = {
  newGame: async () => {
    if (!extra) throw new Error(LEFT);
    await engineReady;
    if (!extra) throw new Error(LEFT);
    return lessonEngine.newGame();
  },
  search: async (fen, level) => {
    if (!extra) throw new Error(LEFT);
    await engineReady;
    if (!extra) throw new Error(LEFT);
    return lessonEngine.search(fen, level);
  },
};
const extraArgs = { board: extraBoard, engine: extraEngine, engineFailed: () => engineFailed, storage, onBack: () => closeExtra() };
const extras = {
  practice: createPracticeScreen(extraArgs),
  puzzles: createPuzzlesScreen(extraArgs),
  mates: createMatesScreen(extraArgs),
  progress: createProgressScreen({ ...extraArgs, onColours: () => openExtra("colours") }),
  colours: createColoursScreen({ storage, onBack: () => openExtra("progress") }),
};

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

// The Coach switch follows the chosen level and is remembered for that level.
ui.coachSwitchLabel.textContent = COACH.switchLabel;
const showCoachSwitch = () => {
  ui.coachSwitch.checked = coachOnFor(loadCoachSettings(storage), ui.setup.elements.level.value);
};
showCoachSwitch();
ui.levelChoices.addEventListener("change", () => {
  showCoachSwitch();
  showLevelHint();
});
ui.levelHintChoose.addEventListener("click", () => {
  const to = ui.levelHintChoose.dataset.to;
  if (!Object.hasOwn(LEVELS, to)) return;
  ui.setup.elements.level.value = to;
  showCoachSwitch();
  showLevelHint();
});
ui.practiceStart.textContent = START.practise;
// Phase 2d: the tab bar (the Puzzles, Progress and Practise tabs keep the ids of the Phase 2c buttons)
ui.tabs.setAttribute("aria-label", TABS.label);
$("tab-play-label").textContent = TABS.play;
$("tab-practise-label").textContent = TABS.practise;
$("tab-puzzles-label").textContent = TABS.puzzles;
$("tab-progress-label").textContent = TABS.progress;
ui.checklistOpenLabel.textContent = BOARD_BARS.checklist;
ui.moreLabel.textContent = BOARD_BARS.more;
ui.more.setAttribute("aria-label", A11Y.more);
ui.moreClose.textContent = BOARD_BARS.close;
ui.gameButtons.setAttribute("role", "group");
ui.gameButtons.setAttribute("aria-label", A11Y.gameActions);
ui.gameBack.setAttribute("aria-label", A11Y.backToStart);
$("puzzles-back").setAttribute("aria-label", A11Y.backToStart);
$("progress-back").setAttribute("aria-label", A11Y.backToStart);
ui.hubLabel.textContent = HOME.mistakes;
ui.hubNote.textContent = HOME.schedule;
ui.hubPractise.textContent = HOME.startPractising;
for (let i = 0; i < 10; i++) ui.puzzleDots.append(document.createElement("span"));
// the practice screens change their own state; the header and tabs follow it
new MutationObserver(() => drawChrome()).observe(document.querySelector(".main-panel"), {
  subtree: true, attributes: true, attributeFilter: ["data-state", "data-index", "data-drill", "data-start"],
});
ui.practiceStart.addEventListener("click", () => openExtra("practice", "home"));
ui.openPuzzles.addEventListener("click", () => openExtra("puzzles"));
ui.openMates.addEventListener("click", () => openExtra("mates"));
ui.openProgress.addEventListener("click", () => openExtra("progress"));
ui.coachSwitch.addEventListener("change", () => saveCoachSetting(storage, ui.setup.elements.level.value, ui.coachSwitch.checked));
// The whole row of the Coach switch takes a press, not only the box and its word (after the Phase 2d
// re-check). A <label> would do the same, but the Phase 1 test counts the labels of the setup form.
ui.coachSwitch.closest(".switch").addEventListener("click", (event) => {
  if (event.target !== ui.coachSwitch) ui.coachSwitch.click();
});

ui.setup.addEventListener("submit", (event) => {
  event.preventDefault();
  startFromForm();
});
ui.keptContinue.textContent = HOME.continue;
ui.keptConfirmText.textContent = HOME.keptConfirm;
ui.keptYes.textContent = HOME.keptYes;
ui.keptNo.textContent = HOME.keptNo;
ui.keptContinue.addEventListener("click", continueGame);
ui.keptYes.addEventListener("click", () => {
  // a press in the first moments after the question appears is ignored: a quick second tap on New game
  // can land on it (after the Phase 2j re-check)
  if (!keptAsk) return;
  if (performance.now() - keptAskedAt < KEPT_YES_WAIT_MS) {
    ui.keptNo.focus(); // the press is ignored, and the safe answer keeps the focus
    return;
  }
  newFromForm();
});
ui.keptNo.addEventListener("click", () => {
  keptAsk = false;
  refreshStart();
  render();
  ui.start.focus();
});
ui.undo.addEventListener("click", undo);
ui.resign.addEventListener("click", () => askToConfirm("resign"));
ui.newGame.addEventListener("click", () => (game && !game.isOver() ? askToConfirm("new") : goHome()));
// Focus follows the row that takes the pressed button's place (after the Phase 2d fresh review).
ui.more.addEventListener("click", () => {
  moreOpen = true;
  render();
  (ui.resign.hidden ? ui.newGame : ui.resign).focus();
});
ui.moreClose.addEventListener("click", () => {
  moreOpen = false;
  render();
  ui.more.focus();
});
// Version 11: the back arrow keeps a game in progress (no question; it is never lost from here)
ui.gameBack.addEventListener("click", goHome);
ui.checklistOpen.addEventListener("click", () => {
  if (!game?.isPlayerTurn() || pendingConfirm || coach.isWarning()) return;
  closePromotion();
  picked = null;
  if (checklist.open()) render();
});
ui.tabPlay.addEventListener("click", () => extra && closeExtra({ toHome: false }));
ui.hubPractise.addEventListener("click", () => openExtra("practice", "hub"));
ui.lastGame.addEventListener("click", backToLastGame);
ui.confirmNo.addEventListener("click", () => {
  pendingConfirm = null;
  render();
});
ui.confirmYes.addEventListener("click", () => {
  const kind = pendingConfirm;
  pendingConfirm = null;
  if (kind === "resign") resign();
  else showSetup(); // a new game: the game is abandoned
});

ui.cardMore.textContent = CHECKLIST.scrollMore;
ui.cardScroll.addEventListener("scroll", updateCardMore);
for (const el of [ui.coach, ui.confirmText]) {
  new MutationObserver(() => {
    showInCard(el);
    updateCardMore();
  }).observe(el, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
}
// the fonts arrive after the first drawing: the taken pieces are fitted again with them
document.fonts?.ready.then(() => {
  barsDrawn = "";
  render();
});
new MutationObserver(updateCardMore).observe(ui.cardScroll, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["hidden"] });
// the screen changed size (a phone turned, a window resized): the bars are fitted again
window.addEventListener("resize", () => {
  barsDrawn = "";
  render();
});

ui.updateOfferText.textContent = UPDATE.ready;
ui.versionLine.textContent = versionLine(RELEASE);
ui.versionLine.dataset.number = String(RELEASE.number);
ui.updateUse.textContent = UPDATE.use;
ui.updateUse.addEventListener("click", () => {
  if (atHome() && !kept() && !extra && updates.useNow()) render();
});

fetch("data/openings.json")
  .then((response) => response.json())
  .then((table) => {
    openings = table;
    render();
  });

applyBoardColour(loadBoardColour(storage));
importCards();
game = loadGame(storage);
importFinishedGame();
// Phase 2f: straight after "Use it now" the game opens on the start screen, a finished game kept
if (takeAfterUpdate() && game?.isOver()) view = "home";
refreshStart();
if (game) {
  if (view === "game") board.setOrientation(game.colour === "white" ? COLOR.white : COLOR.black);
  engine.newGame();
}
showPosition();
render();
if (game?.isPlayerTurn()) playerTurnBegins();
render();
computerTurn();

// Phase 2f: at the start of the app, a new version already waiting is used at once only when no game
// is in progress and nothing else is open; otherwise it is offered on the start screen.
// The game may load again only with no game in progress and nothing else open (the start screen,
// or a finished game's screen before its lesson opens).
const quietMoment = () => !inProgress() && !extra && !screen.isOpen() && !checklist.isOpen();
updates = watchForUpdates({
  onChange: render,
  canSwitchAtStart: quietMoment,
  canReload: quietMoment,
  startAfter: engineReady,
  release: RELEASE.number,
});
