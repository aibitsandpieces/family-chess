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
import {
  clearGame, clearLast, importDone, loadLast, saveLast, loadCards, loadCoachSettings, loadGame, loadHistory, loadMistakes, loadPrefs, loadRecord, safeStorage, saveCards,
  saveCoachSetting, saveGame, saveHistory, savePrefs, saveRecord, savedLessonMoments,
} from "./storage.js";
import { createReviewScreen } from "./review-screen.js";
import { COACH, LEVEL_HINT, START, TEXT, fill } from "./review-text.js";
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

function undo() {
  if (!game?.canUndo() || coach.isWarning()) return;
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
  cancelComputer();
  coach.reset();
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
  if (coach.isWarning()) return { text: COACH.waiting };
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

  ui.setup.hidden = Boolean(game) || Boolean(extra);
  ui.startExtras.hidden = Boolean(game) || Boolean(extra);
  ui.status.hidden = Boolean(extra);
  ui.controls.hidden = !game;
  if (game) {
    const over = game.isOver();
    if (over) pendingConfirm = null;
    ui.undo.disabled = !game.canUndo() || coach.isWarning();
    ui.resign.disabled = over;
    ui.gameButtons.hidden = Boolean(pendingConfirm) || coach.isWarning();
    ui.confirm.hidden = !pendingConfirm;
    ui.gameInfo.textContent = `You play ${game.colour}. Level: ${LEVELS[game.level].label}.`;
    // after a game started with the coach's record, say whether it was played with help
    ui.gameInfo.dataset.help = over && game.coach ? (onYourOwn(game) ? "own" : "help") : "";
    if (over && game.coach) ui.gameInfo.textContent = onYourOwn(game) ? COACH.onYourOwn : COACH.withHelp;
    ui.undoCount.textContent = String(game.undoCount);
  }
  setInput(Boolean(game?.isPlayerTurn()) && !pendingConfirm && !engineFailed && !coach.isWarning());
  ui.opening.hidden = screen.isOpen();
  ui.controls.hidden = !game || screen.isOpen();
  noteGameEnd();
  noteHistory();
  matchCoachEngines();
  coach.draw();
  ui.coach.hidden = ui.coach.hidden || screen.isOpen();
  screen.sync();
  if (extra) document.body.dataset.screen = extra;
  else if (!game) document.body.dataset.screen = "setup";
  document.body.dataset.startExtra = String(!game && !extra && (!ui.practiceOffer.hidden || !ui.levelHint.hidden));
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
  saveHistory(storage, addHistoryGame(history, {
    id: entryId, date: today(), level: game.level, result: resultFor(game.result(), game.colour), onYourOwn: onYourOwn(game),
    coach: Boolean(game.coach?.on), playerMoves, counts: null,
  }));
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

// The start screen's offer of practice and the level suggestion.
function refreshStart() {
  const due = dueCards(loadCards(storage), today()).length;
  ui.practiceOffer.hidden = due === 0;
  ui.practiceOffer.dataset.due = String(due);
  ui.practiceOfferText.textContent = due === 1 ? START.offerOne : fill(START.offerMany, { count: due });
  showLevelHint();
}

// Suggests moving up or down for the level picked. Its button only picks that level; the player
// still presses Start.
function showLevelHint() {
  const level = ui.setup.elements.level.value;
  const s = Object.hasOwn(LEVELS, level) ? suggestion(loadHistory(storage), level) : null;
  ui.levelHint.hidden = !s;
  ui.levelHint.dataset.suggest = s ? `${s.direction}:${s.to}` : "";
  document.body.dataset.startExtra = String(!game && !extra && (!ui.practiceOffer.hidden || Boolean(s)));
  if (!s) return;
  ui.levelHintText.textContent = fill(LEVEL_HINT[s.direction], { level: LEVELS[level].label, to: LEVELS[s.to].label, wins: s.wins, draws: s.draws, losses: s.losses });
  ui.levelHintChoose.textContent = fill(LEVEL_HINT.choose, { to: LEVELS[s.to].label });
  ui.levelHintChoose.dataset.to = s.to;
}

function openExtra(name) {
  if (game || extra) return;
  closePromotion();
  extra = name;
  render();
  extras[name].open();
}

function closeExtra() {
  if (!extra) return;
  const closing = extra;
  extra = null; // from now on practice searches are refused
  engine.stop();
  extras[closing].close();
  board.removeArrows();
  board.removeMarkers();
  board.setOrientation(COLOR.white);
  showPosition();
  refreshStart();
  render();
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
  const wanted = engineIsReady && !engineFailed && Boolean(game?.coach?.on) && !game.isOver();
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
  blocked: () => Boolean(pendingConfirm), // a Resign or New game confirm shows instead of the warning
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
  progress: createProgressScreen(extraArgs),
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
ui.openPuzzles.textContent = START.puzzles;
ui.openMates.textContent = START.mates;
ui.openProgress.textContent = START.progress;
ui.practiceStart.addEventListener("click", () => openExtra("practice"));
ui.openPuzzles.addEventListener("click", () => openExtra("puzzles"));
ui.openMates.addEventListener("click", () => openExtra("mates"));
ui.openProgress.addEventListener("click", () => openExtra("progress"));
ui.coachSwitch.addEventListener("change", () => saveCoachSetting(storage, ui.setup.elements.level.value, ui.coachSwitch.checked));
ui.coachSwitchLabel.addEventListener("click", () => ui.coachSwitch.click());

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

importCards();
refreshStart();
game = loadGame(storage);
if (game) {
  board.setOrientation(game.colour === "white" ? COLOR.white : COLOR.black);
  engine.newGame();
}
showPosition();
render();
if (game?.isPlayerTurn()) playerTurnBegins();
render();
computerTurn();
