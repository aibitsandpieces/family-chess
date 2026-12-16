// The "Today's puzzles" screen (Phase 2c): ten easy puzzles a day from public/data/puzzles.json.
// The opponent's first move is played and marked; the player finds the rest. No timer. Every word
// comes from review-text.js.
import { MARKER_TYPE } from "../vendor/cm-chessboard@8.15.8/src/extensions/markers/Markers.js";
import { COLOR, INPUT_EVENT_TYPE } from "../vendor/cm-chessboard@8.15.8/src/Chessboard.js";
import { Chess } from "../vendor/chess.js@1.4.0/dist/esm/chess.js";
import { uciOf } from "./patterns.js";
import {
  PUZZLE_SETTINGS, judgePuzzleMove, markShown, markSolved, playAnswer, playerColour, puzzleStart, todaysPuzzles, validPuzzleData,
} from "./puzzles.js";
import { PUZZLES, fill } from "./review-text.js";
import { today } from "./coach.js";
import { loadPuzzleRecord, savePuzzleRecord } from "./storage.js";
import { showOnBoard } from "./board-show.js";

const PAUSE_MS = 500;
const $ = (id) => document.getElementById(id);

export function createPuzzlesScreen({ board, engine, engineFailed, storage, onBack }) {
  const el = {
    root: $("puzzles"), heading: $("puzzles-heading"), text: $("puzzles-text"), feedback: $("puzzles-feedback"),
    showMe: $("puzzles-show-me"), next: $("puzzles-next"), back: $("puzzles-back"),
  };
  el.showMe.textContent = PUZZLES.showMe;
  // the back arrow shows an icon; its label is set by app.js (Phase 2d)
  let data = null;
  let loading = null;
  let list = [];
  let date = "";
  let index = 0;
  let state = null; // the puzzle's state (puzzles.js)
  let tries = 0;
  let shown = false;
  let result = "waiting"; // waiting | checking | right | alt | wrong | unchecked | solved | shown
  let screenState = "none"; // loading | failed | puzzle
  let token = 0;
  let inputOn = false;

  function setInput(on, handler, colour) {
    if (inputOn) board.disableMoveInput();
    inputOn = false;
    el.root.dataset.input = on ? "on" : "off";
    if (on) {
      board.enableMoveInput(handler, colour === "w" ? COLOR.white : COLOR.black);
      inputOn = true;
    }
  }

  const puzzle = () => list[index];
  const record = () => loadPuzzleRecord(storage);
  const doneToday = (id) => {
    const day = record().days[date];
    return Boolean(day && (day.solved.includes(id) || day.shown.includes(id)));
  };

  function load() {
    loading ??= fetch("data/puzzles.json")
      .then((r) => r.json())
      .then((d) => {
        if (!validPuzzleData(d)) throw new Error("bad-puzzle-file");
        data = d;
      });
    return loading;
  }

  async function open() {
    const my = ++token;
    screenState = "loading";
    el.text.textContent = PUZZLES.loading;
    el.feedback.textContent = "";
    draw();
    try {
      await load();
    } catch {
      loading = null;
      if (my !== token) return;
      screenState = "failed";
      el.text.textContent = PUZZLES.failed;
      draw();
      return;
    }
    if (my !== token) return;
    date = today();
    list = todaysPuzzles(data, date);
    const first = list.findIndex((p) => !doneToday(p.id));
    index = first === -1 ? 0 : first;
    showPuzzle(first === -1);
  }

  function close() {
    token++;
    setInput(false);
    board.removeMarkers();
    el.root.hidden = true;
  }

  function markLast(uci) {
    board.removeMarkers();
    if (!uci) return;
    board.addMarker(MARKER_TYPE.square, uci.slice(0, 2));
    board.addMarker(MARKER_TYPE.square, uci.slice(2, 4));
  }

  async function showPuzzle(allDone = false) {
    const my = ++token;
    const p = puzzle();
    setInput(false);
    screenState = "puzzle";
    tries = 0;
    shown = false;
    result = "waiting";
    state = puzzleStart(p);
    const colour = playerColour(p);
    board.setOrientation(colour === "w" ? COLOR.white : COLOR.black);
    board.removeMarkers();
    el.text.textContent = `${PUZZLES.theme[p.theme]} ${PUZZLES.youPlay[colour]}`;
    el.feedback.textContent = allDone ? PUZZLES.allDone : "";
    draw();
    await board.setPosition(p.fen, false);
    if (my !== token) return;
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
    if (my !== token) return;
    await board.setPosition(state.fen, true);
    if (my !== token) return;
    markLast(state.last);
    waitForMove(allDone ? PUZZLES.allDone : PUZZLES.yourMove);
  }

  function waitForMove(text) {
    const my = token;
    const chess = new Chess(state.fen);
    const colour = chess.turn();
    el.feedback.textContent = text;
    setInput(true, (event) => {
      if (event.type === INPUT_EVENT_TYPE.moveInputStarted) return Boolean(event.piece && event.piece[0] === colour);
      if (event.type !== INPUT_EVENT_TYPE.validateMoveInput) return undefined;
      const move = chess.moves({ verbose: true }).find((x) => x.from === event.squareFrom && x.to === event.squareTo && (!x.promotion || x.promotion === "q"));
      if (!move) return false;
      setInput(false);
      check(uciOf(move), my);
      return true;
    }, colour);
    draw();
  }

  async function check(uci, my) {
    const p = puzzle();
    result = "checking";
    el.feedback.textContent = PUZZLES.checking;
    el.root.dataset.lastTry = uci;
    draw();
    const before = state;
    const judged = await judgePuzzleMove({ engine, puzzle: p, state, uci, engineOk: !engineFailed() });
    if (my !== token) return;
    if (judged.verdict === "wrong" || judged.verdict === "unchecked") {
      // Phase 2j: the wrong move glides back, and the drawing is checked (board-show.js)
      await showOnBoard(board, before.fen, { animated: true, still: () => my === token });
      if (my !== token) return;
      if (judged.verdict === "unchecked") {
        result = "unchecked";
        waitForMove(PUZZLES.unchecked);
        return;
      }
      tries++;
      result = "wrong";
      if (tries < PUZZLE_SETTINGS.tries) {
        waitForMove(PUZZLES.wrong);
        return;
      }
      await showAnswer();
      return;
    }
    result = judged.verdict;
    await moveOn(judged, judged.verdict === "alt" ? PUZZLES.alt : PUZZLES.right, my);
  }

  // After the player's move (found or shown): the opponent's reply, or the end of the puzzle.
  async function moveOn(judged, words, my) {
    const p = puzzle();
    state = judged.state;
    if (judged.solved) {
      const r = record();
      savePuzzleRecord(storage, shown ? markShown(r, date, p.id) : markSolved(r, date, p.id));
      result = shown ? "shown" : "solved";
      await board.setPosition(state.fen, true);
      if (my !== token) return;
      const finishedWords = shown ? PUZZLES.shownDone : `${words === PUZZLES.alt ? `${PUZZLES.alt} ` : ""}${PUZZLES.solved}`;
      // the tenth puzzle done today: say so at once
      el.feedback.textContent = list.every((q) => doneToday(q.id)) ? `${finishedWords} ${PUZZLES.allDone}` : finishedWords;
      markLast(state.last);
      draw();
      return;
    }
    tries = 0;
    el.feedback.textContent = words;
    // the first prompt ("Find the move that wins a piece.") is no longer true after the first move
    el.text.textContent = `${PUZZLES.followUp[p.theme] ?? ""} ${PUZZLES.youPlay[playerColour(p)]}`.trim();
    draw();
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
    if (my !== token) return;
    await board.setPosition(state.fen, true);
    if (my !== token) return;
    markLast(state.last);
    waitForMove(words);
  }

  // "Show me" (after a wrong try), or after two wrong tries: the move is played for the player.
  async function showAnswer() {
    if (screenState !== "puzzle" || result === "checking" || result === "solved" || result === "shown") return;
    const my = ++token;
    setInput(false);
    if (!shown) savePuzzleRecord(storage, markShown(record(), date, puzzle().id));
    shown = true;
    const played = playAnswer(puzzle(), state);
    await board.setPosition(state.fen, false);
    if (my !== token) return;
    const mid = new Chess(state.fen);
    mid.move({ from: played.uci.slice(0, 2), to: played.uci.slice(2, 4), promotion: played.uci[4] });
    await board.setPosition(mid.fen(), true);
    if (my !== token) return;
    markLast(played.uci);
    await moveOn(played, PUZZLES.yourMove, my);
  }

  function next() {
    index = (index + 1) % list.length;
    showPuzzle(false);
  }

  function draw() {
    const r = el.root;
    r.hidden = false;
    r.dataset.state = screenState;
    const p = screenState === "puzzle" ? puzzle() : null;
    r.dataset.index = p ? String(index) : "";
    r.dataset.puzzle = p ? p.id : "";
    r.dataset.theme = p ? p.theme : "";
    r.dataset.date = date;
    r.dataset.step = p && state ? String(state.step) : "";
    r.dataset.fen = p && state ? state.fen : "";
    r.dataset.result = result;
    const day = date ? record().days[date] : null;
    r.dataset.solvedToday = String(day ? day.solved.length : 0);
    el.heading.textContent = p ? fill(PUZZLES.heading, { n: index + 1, count: list.length }) : "";
    const finished = result === "solved" || result === "shown";
    el.showMe.hidden = !p || finished || tries === 0;
    el.showMe.disabled = result === "checking";
    el.next.hidden = !p;
    el.next.textContent = PUZZLES.next;
    el.next.disabled = result === "checking";
  }

  el.showMe.addEventListener("click", showAnswer);
  el.next.addEventListener("click", next);
  el.back.addEventListener("click", () => onBack());

  return { open, close };
}
