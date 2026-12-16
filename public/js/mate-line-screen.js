// Phase 2e: the second half of a mate in two and "Show the checkmate", on the lesson screen and on
// a practice card. After the first move is found or shown, the board plays it, then the computer's
// reply, then asks for the checkmate (two tries, Show me after a wrong one, any checkmate accepted,
// judged by plain code). Afterwards one button plays the whole line again, one step per tap. The
// second half never changes a practice card's schedule. Every word comes from review-text.js.
import { ARROW_TYPE } from "../vendor/cm-chessboard@8.15.8/src/extensions/arrows/Arrows.js";
import { INPUT_EVENT_TYPE } from "../vendor/cm-chessboard@8.15.8/src/Chessboard.js";
import { Chess } from "../vendor/chess.js@1.4.0/dist/esm/chess.js";
import { isMateMove } from "./review.js";
import { uciOf } from "./patterns.js";
import { answerMate, chooseDefence, fenAfter, firstMoveFor, makeLine, mateSentence, replySentence, stepSentence, switchSentence } from "./mate-line.js";
import { MATE_LINE } from "./review-text.js";
import { showOnBoard } from "./board-show.js";

const PAUSE_MS = 600;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const placement = (fen) => fen.split(" ")[0];

// root: the element that carries the data attributes; feedback: the line for the prompt, the
// feedback and the replay's sentences; button: "Show the checkmate". setInput(on, handler, colour
// letter) turns the board's input on or off. engine() gives the engine, or null when it has
// failed. onChange() redraws the screen around it.
export function createMateLine({ board, root, feedback, button, setInput, engine, onChange = () => {} }) {
  let token = 0;
  let half = ""; // "" (not a mate in two) | first | second | done
  let mateState = ""; // "" | waiting | right | answer | revealed | skipped
  let defence = "";
  let defenceBy = "";
  let mate = "";
  let mateTry = "";
  let lineStep = 0;
  let tries = 0;
  let line = null; // the line the replay plays
  let afterReply = null; // the position the checkmate is asked for in
  let answer = null;
  let busy = false;
  let ready = false; // the board takes a try at the checkmate now
  let lineReady = false; // the whole line is known and its last move has finished playing
  let moment = null; // the moment or card begin() was given: only its first half goes on
  // True once the moment, card or step this work began for has gone (after the Phase 2e fresh
  // review, every wait checks it).
  const gone = (my) => my !== token;

  function resetState() {
    token++;
    half = "";
    mateState = "";
    defence = "";
    defenceBy = "";
    mate = "";
    mateTry = "";
    lineStep = 0;
    tries = 0;
    line = null;
    afterReply = null;
    answer = null;
    busy = false;
    ready = false;
    lineReady = false;
    moment = null;
    button.disabled = false;
  }

  // A new moment or card is shown: a mate in two starts its first half; anything else has none.
  function begin(m) {
    resetState();
    moment = m ?? null;
    half = m && m.type === "mate" && m.mateIn === 2 ? "first" : "";
    draw();
  }

  function clear() {
    resetState();
    draw();
  }

  const isMateInTwo = () => half !== "";

  // The first half has ended. tried: the player's right try, or null when the answer was shown.
  // Only the moment begin() was given goes on (after the Phase 2e fresh review).
  async function afterFirst(m, tried) {
    if (half !== "first" || m !== moment) return;
    const my = token;
    setInput(false);
    if (tried && isMateMove(m.fenBefore, tried)) {
      // a quicker checkmate: nothing more to find; the replay plays the moment's own line
      half = "done";
      mate = tried;
      feedback.textContent = MATE_LINE.mateAtOnce;
      draw();
      const { reply } = await chooseDefence(engine(), fenAfter(m.fenBefore, m.better));
      if (gone(my)) return;
      const shown = answerMate(fenAfter(fenAfter(m.fenBefore, m.better), reply));
      line = shown ? makeLine(m.fenBefore, m.better, reply, shown.move) : null;
      lineReady = Boolean(line);
      draw();
      return;
    }
    half = "second";
    const { first, switched } = firstMoveFor(m.fenBefore, m.better, tried);
    if (tried) await wait(PAUSE_MS); // time to read "That's it!"
    if (gone(my)) return;
    if (switched) {
      feedback.textContent = switchSentence(m.fenBefore, m.better);
      draw();
      await wait(PAUSE_MS * 2);
      if (gone(my)) return;
    }
    const afterFirstFen = fenAfter(m.fenBefore, first);
    board.removeArrows();
    if (placement(board.getPosition()) !== placement(afterFirstFen)) {
      await showOnBoard(board, m.fenBefore, { still: () => !gone(my) });
      if (gone(my)) return;
      await showOnBoard(board, afterFirstFen, { animated: true, still: () => !gone(my) });
      if (gone(my)) return;
    }
    board.addArrow(ARROW_TYPE.success, first.slice(0, 2), first.slice(2, 4));
    // "choosing" only while a search really runs; the fallback keeps the pause without it
    const searching = engine();
    if (searching) feedback.textContent = MATE_LINE.choosing;
    draw();
    const chosen = await chooseDefence(searching, afterFirstFen);
    if (gone(my)) return;
    await wait(PAUSE_MS);
    if (gone(my)) return;
    afterReply = fenAfter(afterFirstFen, chosen.reply);
    await showOnBoard(board, afterReply, { animated: true, still: () => !gone(my) });
    if (gone(my)) return;
    board.addArrow(ARROW_TYPE.info, chosen.reply.slice(0, 2), chosen.reply.slice(2, 4));
    defence = chosen.reply;
    defenceBy = chosen.by;
    answer = answerMate(afterReply);
    const replyWords = replySentence(afterFirstFen, chosen.reply);
    line = { fens: [m.fenBefore, afterFirstFen, afterReply], moves: [first, chosen.reply] };
    if (!answer) {
      // cannot happen after a proved first move: end quietly, with no claim made
      half = "done";
      line = null;
      feedback.textContent = replyWords;
      draw();
      return;
    }
    if (answer.skip) {
      feedback.textContent = `${replyWords} ${MATE_LINE.hereIs}`;
      draw();
      await wait(PAUSE_MS);
      if (gone(my)) return;
      await showMate("skipped", MATE_LINE.hereIs);
      return;
    }
    feedback.textContent = `${replyWords} ${MATE_LINE.prompt}`;
    waitForMate();
  }

  // The feedback for a wrong try comes once the board is ready for the next one.
  function waitForMate() {
    mateState = "waiting";
    ready = true;
    if (tries > 0) feedback.textContent = MATE_LINE.notQuite;
    const my = token;
    const chess = new Chess(afterReply);
    const colour = chess.turn();
    setInput(true, (event) => {
      if (event.type === INPUT_EVENT_TYPE.moveInputStarted) return Boolean(event.piece && event.piece[0] === colour);
      if (event.type !== INPUT_EVENT_TYPE.validateMoveInput) return undefined;
      const move = chess.moves({ verbose: true }).find((x) => x.from === event.squareFrom && x.to === event.squareTo && (!x.promotion || x.promotion === "q"));
      if (!move) return false;
      setInput(false);
      ready = false;
      judgeMate(uciOf(move), my);
      return true;
    }, colour);
    draw();
  }

  async function judgeMate(uci, my) {
    mateTry = uci;
    if (isMateMove(afterReply, uci)) {
      mateState = "right";
      mate = uci;
      half = "done";
      line = makeLine(line.fens[0], line.moves[0], line.moves[1], uci);
      feedback.textContent = `${MATE_LINE.right} ${mateSentence(afterReply, uci)}`;
      board.addArrow(ARROW_TYPE.success, uci.slice(0, 2), uci.slice(2, 4));
      draw();
      // a promotion shows its queen; set once the board has finished taking the move
      await Promise.resolve();
      if (gone(my)) return;
      await showOnBoard(board, fenAfter(afterReply, uci), { still: () => !gone(my) });
      if (gone(my)) return;
      lineReady = Boolean(line);
      draw();
      return;
    }
    tries++;
    draw();
    // Phase 2j: the wrong try glides back at once (it used to snap back after a 600 ms pause)
    await showOnBoard(board, afterReply, { animated: true, still: () => !gone(my) });
    if (gone(my)) return;
    if (tries < 2) {
      waitForMate();
      return;
    }
    await showMate("answer", MATE_LINE.answer);
  }

  // Draws the checkmate shown as the answer. how: answer | revealed | skipped.
  async function showMate(how, lead) {
    const my = token;
    setInput(false);
    mateState = how;
    mate = answer.move;
    half = "done";
    line = makeLine(line.fens[0], line.moves[0], line.moves[1], answer.move);
    feedback.textContent = `${lead} ${mateSentence(afterReply, answer.move)}`;
    draw();
    await showOnBoard(board, afterReply, { animated: true, still: () => !gone(my) });
    if (gone(my)) return;
    board.addArrow(ARROW_TYPE.success, answer.move.slice(0, 2), answer.move.slice(2, 4));
    await showOnBoard(board, fenAfter(afterReply, answer.move), { animated: true, still: () => !gone(my) });
    if (gone(my)) return;
    lineReady = Boolean(line);
    draw();
  }

  // "Show me", offered only after a wrong try at the checkmate.
  const showMeOffered = () => half === "second" && mateState === "waiting" && ready && tries > 0;
  function showMe() {
    if (!showMeOffered()) return false;
    ready = false;
    showMate("revealed", MATE_LINE.hereIs);
    return true;
  }

  // "Show the checkmate": one step per tap; after the last, the next tap starts again.
  async function replayNext() {
    if (busy || !lineReady || !line || line.moves.length < 3) return;
    busy = true;
    button.disabled = true;
    const my = token;
    setInput(false);
    const step = lineStep === 0 || lineStep === 3 ? 1 : lineStep + 1;
    board.removeArrows();
    feedback.textContent = stepSentence(line, step);
    await showOnBoard(board, line.fens[step - 1], { still: () => !gone(my) });
    if (gone(my)) return;
    const uci = line.moves[step - 1];
    board.addArrow(step === 2 ? ARROW_TYPE.info : ARROW_TYPE.success, uci.slice(0, 2), uci.slice(2, 4));
    await showOnBoard(board, line.fens[step], { animated: true, still: () => !gone(my) });
    if (gone(my)) return;
    lineStep = step;
    busy = false;
    button.disabled = false;
    draw();
  }

  function draw() {
    const d = root.dataset;
    d.half = half;
    d.mateState = mateState;
    d.defence = defence;
    d.defenceBy = defenceBy;
    d.mate = mate;
    d.mateTry = mateTry;
    d.lineStep = lineStep ? String(lineStep) : "";
    button.hidden = !(half === "done" && lineReady && line && line.moves.length === 3);
    button.textContent = lineStep === 0 ? MATE_LINE.showLine : lineStep === 3 ? MATE_LINE.watchAgain : MATE_LINE.nextStep;
    onChange();
  }

  button.addEventListener("click", replayNext);

  // The second half is asking for the checkmate (the lesson's Try again waits meanwhile).
  const asking = () => half === "second" && mateState === "waiting";

  return { begin, clear, afterFirst, showMe, showMeOffered, isMateInTwo, asking };
}
