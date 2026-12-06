// The "Checkmate practice" screen (Phase 2c): the player (White) mates a lone king, the engine
// defending. Plain code warns before a stalemate move and says when it is checkmate. Every word
// comes from review-text.js.
import { COLOR, INPUT_EVENT_TYPE } from "../vendor/cm-chessboard@8.15.8/src/Chessboard.js";
import { Chess } from "../vendor/chess.js@1.4.0/dist/esm/chess.js";
import { moveOf, uciOf } from "./patterns.js";
import { DRILL_IDS, MATE_SETTINGS, defendingMove, drillState, markWon, takeStart, wouldStalemate } from "./mates.js";
import { MATES } from "./review-text.js";
import { loadDrillRecord, saveDrillRecord } from "./storage.js";

const $ = (id) => document.getElementById(id);
const END_WORDS = { won: MATES.won, stalemate: MATES.stalemate, lost: MATES.lost, nomate: MATES.nomate, draw: MATES.draw };

export function createMatesScreen({ board, engine, engineFailed, storage, onBack }) {
  const el = {
    root: $("mates"), heading: $("mates-heading"), choices: $("mates-choices"), text: $("mates-text"), feedback: $("mates-feedback"),
    warning: $("mates-warning"), another: $("mates-another"), anyway: $("mates-anyway"), buttons: $("mates-buttons"),
    how: $("mates-how"), takeBack: $("mates-take-back"), again: $("mates-again"), back: $("mates-back"),
  };
  el.heading.textContent = MATES.heading;
  el.another.textContent = MATES.chooseAnother;
  el.anyway.textContent = MATES.playAnyway;
  el.how.textContent = MATES.how;
  el.takeBack.textContent = MATES.takeBack;
  el.again.textContent = MATES.again;
  // the back arrow shows an icon; its label is set by app.js (Phase 2d)
  const choiceButtons = {};
  for (const id of DRILL_IDS) {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.drill = id;
    const name = document.createElement("span");
    name.textContent = MATES.name[id];
    const done = document.createElement("span");
    done.className = "done-mark";
    done.textContent = ` (${MATES.done})`;
    b.append(name, done);
    b.addEventListener("click", () => start(id));
    el.choices.append(b);
    choiceButtons[id] = { button: b, done };
  }

  let mode = "choose"; // choose | playing | thinking | warning | won | stalemate | nomate | draw | failed
  let drill = null;
  let startFen = "";
  let chess = null;
  let pending = null; // a stalemate move held back until the player chooses
  let token = 0;
  let inputOn = false;

  function setInput(on) {
    if (inputOn) board.disableMoveInput();
    inputOn = false;
    el.root.dataset.input = on ? "on" : "off";
    if (on) {
      board.enableMoveInput(onInput, COLOR.white);
      inputOn = true;
    }
  }

  function open() {
    token++;
    mode = "choose";
    drill = null;
    setInput(false);
    board.setOrientation(COLOR.white);
    board.setPosition("8/8/8/8/8/8/8/8", false);
    el.text.textContent = MATES.choose;
    el.feedback.textContent = "";
    draw();
  }

  function close() {
    token++;
    setInput(false);
    el.root.hidden = true;
  }

  function start(id) {
    const taken = takeStart(loadDrillRecord(storage), id);
    saveDrillRecord(storage, taken.record);
    drill = id;
    begin(taken.fen);
  }

  function begin(fen) {
    token++;
    startFen = fen;
    chess = new Chess(fen);
    pending = null;
    board.setOrientation(COLOR.white);
    board.setPosition(fen, false);
    el.text.textContent = MATES.method[drill];
    if (engineFailed()) {
      mode = "failed";
      el.feedback.textContent = MATES.failed;
      setInput(false);
      draw();
      return;
    }
    mode = "playing";
    el.feedback.textContent = MATES.yourMove;
    setInput(true);
    draw();
  }

  function onInput(event) {
    if (event.type === INPUT_EVENT_TYPE.moveInputStarted) return mode === "playing" && Boolean(event.piece && event.piece[0] === "w");
    if (event.type !== INPUT_EVENT_TYPE.validateMoveInput || mode !== "playing") return undefined;
    const move = chess.moves({ verbose: true }).find((x) => x.from === event.squareFrom && x.to === event.squareTo && (!x.promotion || x.promotion === "q"));
    if (!move) return false;
    const uci = uciOf(move);
    if (wouldStalemate(chess.fen(), uci)) {
      // the move is held back, and the player is warned before it is played
      pending = uci;
      mode = "warning";
      setInput(false);
      el.feedback.textContent = MATES.stalemateWarning;
      draw();
      return false;
    }
    setInput(false);
    play(uci);
    return true;
  }

  async function play(uci) {
    const my = token;
    chess.move(moveOf(uci));
    el.text.textContent = "";
    await board.setPosition(chess.fen(), false);
    if (my !== token) return;
    if (finished()) return;
    mode = "thinking";
    el.feedback.textContent = MATES.thinking;
    draw();
    const started = performance.now();
    let reply;
    try {
      reply = await defendingMove(engine, chess.fen());
    } catch {
      if (my !== token) return;
      mode = "failed";
      el.feedback.textContent = MATES.failed;
      draw();
      return;
    }
    const wait = MATE_SETTINGS.minReplyMs - (performance.now() - started);
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    if (my !== token) return;
    chess.move(moveOf(reply));
    el.root.dataset.lastReply = reply;
    await board.setPosition(chess.fen(), true);
    if (my !== token) return;
    if (finished()) return;
    mode = "playing";
    el.feedback.textContent = MATES.yourMove;
    setInput(true);
    draw();
  }

  // Ends the drill if it is over. Only checkmate counts as done.
  function finished() {
    const st = drillState(chess, startFen);
    if (st === "playing") return false;
    mode = st;
    if (st === "won") saveDrillRecord(storage, markWon(loadDrillRecord(storage), drill));
    el.feedback.textContent = END_WORDS[st];
    setInput(false);
    draw();
    return true;
  }

  function takeBack() {
    if (!["playing", "stalemate", "lost", "nomate", "draw"].includes(mode) || chess.history().length === 0) return;
    token++;
    chess.undo();
    if (chess.turn() === "b") chess.undo(); // the reply of the king, then the move of the player
    board.setPosition(chess.fen(), false);
    mode = "playing";
    el.feedback.textContent = MATES.yourMove;
    setInput(true);
    draw();
  }

  function draw() {
    const r = el.root;
    r.hidden = false;
    r.dataset.state = mode;
    r.dataset.drill = drill ?? "";
    r.dataset.start = startFen;
    r.dataset.fen = chess && mode !== "choose" ? chess.fen() : "";
    r.dataset.pending = pending ?? "";
    const choosing = mode === "choose";
    el.choices.hidden = !choosing;
    const record = loadDrillRecord(storage);
    for (const id of DRILL_IDS) {
      choiceButtons[id].done.hidden = record.won[id] === 0;
      choiceButtons[id].button.dataset.done = String(record.won[id] > 0);
    }
    el.warning.hidden = mode !== "warning";
    el.buttons.hidden = mode === "warning";
    el.how.hidden = choosing;
    el.takeBack.hidden = choosing;
    el.takeBack.disabled = !chess || chess.history().length === 0 || ["thinking", "won", "failed"].includes(mode);
    el.again.hidden = choosing || mode === "failed";
    el.again.disabled = mode === "thinking";
  }

  el.another.addEventListener("click", () => {
    pending = null;
    mode = "playing";
    el.feedback.textContent = MATES.yourMove;
    setInput(true);
    draw();
  });
  el.anyway.addEventListener("click", () => {
    const uci = pending;
    pending = null;
    if (!uci) return;
    mode = "playing";
    play(uci);
  });
  el.how.addEventListener("click", () => {
    if (drill) el.text.textContent = MATES.method[drill];
  });
  el.takeBack.addEventListener("click", takeBack);
  el.again.addEventListener("click", () => drill && begin(startFen));
  el.back.addEventListener("click", () => (mode === "choose" ? onBack() : open()));

  return { open, close };
}
