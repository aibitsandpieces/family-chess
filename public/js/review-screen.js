// The lesson screen after a game: progress while the engine looks at the game, then the
// lesson and up to three moments. Each moment asks the player to find the better move first;
// the arrow and the explanation come only after he finds it, has had two tries, or asks.
// Every word shown here comes from review-text.js.
import { ARROW_TYPE } from "../vendor/cm-chessboard@8.15.8/src/extensions/arrows/Arrows.js";
import { COLOR, INPUT_EVENT_TYPE } from "../vendor/cm-chessboard@8.15.8/src/Chessboard.js";
import { Chess } from "../vendor/chess.js@1.4.0/dist/esm/chess.js";
import { moveOf, ruleContext, uciOf } from "./patterns.js";
import { analyseGame, buildReview, fingerprint, judgeTry, lessonWords, momentSentences } from "./review.js";
import { TEXT, fill } from "./review-text.js";
import { fastNote } from "./coach.js";
import { clearReview, loadReview, saveReview } from "./storage.js";
import { createMateLine } from "./mate-line-screen.js";
import { showOnBoard } from "./board-show.js";

export function createReviewScreen({ ui, board, engine, engineReady, engineFailed, storage, getGame, showFinalPosition, newGame, render, onReview = () => {} }) {
  let state = "none"; // none | analysing | ready | failed
  let review = null;
  let forGame = null; // fingerprint of the game the state belongs to
  let token = 0;
  let open = false;
  let step = 0; // 0 = the lesson, 1 to 3 = a moment
  let tries = 0;
  let tryState = "idle"; // idle | waiting | checking | right | answer | revealed | failed
  let revealed = false; // the better move and the explanation are showing
  let inputOn = false;

  // Labels that never change.
  ui.seeLesson.textContent = TEXT.seeLesson;
  ui.lessonBack.textContent = TEXT.back;
  ui.lessonNext.textContent = TEXT.next;
  ui.tryAgain.textContent = TEXT.tryAgain;
  ui.lessonExit.setAttribute("aria-label", TEXT.exit); // the back arrow at the top (Phase 2d)
  ui.lessonNew.textContent = TEXT.newGame;
  ui.lessonShowMe.textContent = TEXT.showMe;

  function setInputOn(on, handler, colour) {
    if (inputOn) board.disableMoveInput();
    inputOn = false;
    if (on) {
      board.enableMoveInput(handler, colour === "white" ? COLOR.white : COLOR.black);
      inputOn = true;
    }
  }

  function clearArrows() {
    board.removeArrows();
  }

  // Phase 2e: a mate in two's second half (the computer's reply, then "Now give checkmate.") and
  // "Show the checkmate".
  const mateLine = createMateLine({
    board,
    root: ui.review,
    feedback: ui.tryFeedback,
    button: ui.showLine,
    setInput: (on, handler, c) => setInputOn(on, handler, c === "w" ? "white" : "black"),
    engine: () => (engineFailed() ? null : engine),
    onChange: () => draw(),
  });

  // Forget everything (a new game is starting, or the game screen is being cleared).
  function reset() {
    token++;
    mateLine.clear();
    setInputOn(false);
    if (open) clearArrows();
    state = "none";
    review = null;
    forGame = null;
    open = false;
    clearReview(storage);
    draw();
  }

  async function analyse(game, id) {
    const my = ++token;
    state = "analysing";
    ui.review.dataset.progress = "0/0";
    draw();
    await engineReady;
    if (my !== token) return;
    if (engineFailed()) {
      state = "failed";
      draw();
      return;
    }
    let findings;
    try {
      findings = await analyseGame({
        engine,
        game: { startFen: game.startFen, moves: [...game.moves], colour: game.colour },
        cancelled: () => my !== token || engineFailed(),
        onProgress: (done, total) => {
          if (my !== token) return;
          ui.review.dataset.progress = `${done}/${total}`;
          ui.progressText.textContent = fill(TEXT.analysing, { done, total });
          ui.progressBar.max = Math.max(total, 1);
          ui.progressBar.value = done;
        },
      });
    } catch {
      findings = null;
    }
    if (my !== token) return;
    if (!findings) {
      state = "failed";
      forGame = id;
      draw();
      return;
    }
    review = buildReview(game, findings, game.result());
    saveReview(storage, review);
    forGame = id;
    state = "ready";
    onReview(game, review);
    draw();
  }

  // Called whenever the game screen is drawn: starts the lesson for a finished game.
  function sync() {
    const game = getGame();
    if (!game || !game.isOver()) {
      if (state !== "none" || open) {
        token++;
        if (open) close(false);
        state = "none";
        review = null;
        forGame = null;
      }
      draw();
      return;
    }
    const id = fingerprint(game.startFen, game.moves);
    if (forGame === id || (state === "analysing" && ui.review.dataset.game === id)) {
      draw();
      return;
    }
    ui.review.dataset.game = id;
    const saved = loadReview(storage, game);
    if (saved) {
      review = saved;
      forGame = id;
      state = "ready";
      onReview(game, review);
      draw();
      return;
    }
    if (engineFailed()) {
      state = "failed";
      forGame = id;
      draw();
      return;
    }
    analyse(game, id);
  }

  function openLesson() {
    if (state !== "ready") return;
    open = true;
    step = 0;
    showStep();
    render();
  }

  function close(redraw = true) {
    mateLine.clear();
    setInputOn(false);
    clearArrows();
    open = false;
    tryState = "idle";
    if (redraw) {
      showFinalPosition();
      render();
    }
  }

  function moments() {
    return review ? review.moments : [];
  }

  // A moment opens on the position before the move, with only the played move drawn, and asks
  // for a better move straight away. Nothing about the answer is drawn until it is revealed.
  function showStep() {
    token++; // a try or answer still on its way for the last step is dropped (after the Phase 2e fresh review)
    setInputOn(false);
    clearArrows();
    tries = 0;
    tryState = "idle";
    revealed = false;
    ui.tryFeedback.textContent = "";
    mateLine.begin(step === 0 ? null : moments()[step - 1]);
    if (step === 0) {
      showFinalPosition();
      draw();
      return;
    }
    const m = moments()[step - 1];
    const my = token;
    showOnBoard(board, m.fenBefore, { still: () => my === token && open });
    board.addArrow(ARROW_TYPE.danger, m.played.slice(0, 2), m.played.slice(2, 4));
    if (engineFailed()) {
      reveal(m, "failed");
      return;
    }
    waitForTry(m);
  }

  // Shows the better move's arrow and the explanation. how: right | answer | revealed | failed.
  // tried: the player's right try. A mate in two then goes on to its second half (Phase 2e).
  function reveal(m, how, tried = null) {
    if (!open || m !== moments()[step - 1]) return; // only the moment on show
    revealed = true;
    tryState = how;
    clearArrows();
    board.addArrow(ARROW_TYPE.danger, m.played.slice(0, 2), m.played.slice(2, 4));
    board.addArrow(ARROW_TYPE.success, m.better.slice(0, 2), m.better.slice(2, 4));
    draw();
    if (mateLine.isMateInTwo()) mateLine.afterFirst(m, how === "right" ? tried : null);
  }

  // "Try again" after the reveal: practise the moment once more.
  function startTry() {
    const m = moments()[step - 1];
    if (!m || engineFailed()) return; // tries need the engine
    const my = ++token;
    mateLine.begin(m);
    clearArrows();
    showOnBoard(board, m.fenBefore, { still: () => my === token && open });
    tries = 0;
    waitForTry(m);
  }

  // "Show me" (offered only after a wrong try): the answer at once.
  async function showAnswer() {
    const m = moments()[step - 1];
    if (!m || revealed || tryState === "checking") return;
    const my = token;
    setInputOn(false);
    ui.tryFeedback.textContent = TEXT.hereIs;
    await playAnswer(m, my);
    if (my !== token || !open) return;
    reveal(m, "revealed");
  }

  // Phase 2j: the wrong try glides back first (nothing to do if the board is already there), then the
  // better move is played.
  async function playAnswer(m, my) {
    const after = new Chess(m.fenBefore);
    after.move(moveOf(m.better));
    const still = () => my === token && open;
    await showOnBoard(board, m.fenBefore, { animated: true, still });
    await showOnBoard(board, after.fen(), { animated: true, still });
  }

  function waitForTry(m) {
    tryState = "waiting";
    ui.tryFeedback.textContent = tries === 0 ? TEXT.yourTry : TEXT.notQuite;
    const game = getGame();
    const colour = game.colour;
    const my = token;
    const chess = new Chess(m.fenBefore);
    setInputOn(true, (event) => {
      if (event.type === INPUT_EVENT_TYPE.moveInputStarted) return Boolean(event.piece && event.piece[0] === colour[0]);
      if (event.type !== INPUT_EVENT_TYPE.validateMoveInput) return undefined;
      const move = chess.moves({ verbose: true }).find((x) => x.from === event.squareFrom && x.to === event.squareTo && (!x.promotion || x.promotion === "q"));
      if (!move) return false;
      setInputOn(false);
      checkTry(m, uciOf(move), my);
      return true;
    }, colour);
    draw();
  }

  async function checkTry(m, uci, my) {
    tryState = "checking";
    ui.tryFeedback.textContent = TEXT.checking;
    draw();
    const game = getGame();
    const c = game.colour[0];
    const ctx = m.type === "opening" ? ruleContext(game.startFen, game.moves, c, m.ply) : undefined;
    let right = false;
    try {
      right = await judgeTry({ engine, moment: m, uci, ctx });
    } catch {
      // the engine stopped working: say so, and offer no more tries. The try is taken back first, so
      // the answer's arrows are never drawn over it (Phase 2j).
      if (my !== token || !open) return;
      ui.tryFeedback.textContent = TEXT.failed;
      await showOnBoard(board, m.fenBefore, { animated: true, still: () => my === token && open });
      if (my !== token || !open) return;
      reveal(m, "failed");
      return;
    }
    if (my !== token || !open) return;
    ui.review.dataset.lastTry = uci;
    if (right) {
      ui.tryFeedback.textContent = TEXT.right;
      reveal(m, "right", uci);
      return;
    }
    tries++;
    // Phase 2j: the wrong try glides back at once, and the words for the next try come with the board
    // back where it was (they used to change after a 600 ms pause, with the board snapping back).
    if (tries < 2) {
      await showOnBoard(board, m.fenBefore, { animated: true, still: () => my === token && open });
      if (my !== token || !open) return;
      waitForTry(m);
      return;
    }
    ui.tryFeedback.textContent = TEXT.answer;
    await playAnswer(m, my);
    if (my !== token || !open) return;
    reveal(m, "answer");
  }

  // ---- drawing ----

  function draw() {
    const r = ui.review;
    r.dataset.review = state;
    r.hidden = state === "none";
    ui.progress.hidden = state !== "analysing";
    ui.reviewFailed.hidden = state !== "failed";
    ui.reviewFailed.textContent = state === "failed" ? TEXT.failed : "";
    ui.seeLesson.hidden = !(state === "ready" && !open);
    ui.lesson.hidden = !open;
    document.body.dataset.screen = open ? "lesson" : "game";
    r.dataset.lesson = review ? review.lesson ?? "none" : "";
    r.dataset.moments = review ? String(review.moments.length) : "";
    r.dataset.try = tryState;
    r.dataset.revealed = String(revealed);
    if (!open || !review) {
      r.dataset.step = "";
      return;
    }
    const list = moments();
    ui.lessonBack.disabled = step === 0;
    ui.lessonNext.disabled = step >= list.length;
    if (step === 0) {
      const words = lessonWords(review);
      r.dataset.step = "lesson";
      ui.lessonHeading.textContent = TEXT.heading;
      ui.lessonShowMe.hidden = true;
      delete r.dataset.fastNote;
      ui.lessonName.textContent = words.name;
      const text = review.noMoves ? TEXT.noMoves : [words.text, words.positive].filter(Boolean).join(" ");
      ui.lessonText.textContent = text;
      ui.tryAgain.hidden = true;
      ui.tryFeedback.textContent = list.length ? TEXT.momentsIntro : "";
      for (const key of ["momentType", "fen", "played", "better"]) delete r.dataset[key];
    } else {
      const m = list[step - 1];
      r.dataset.step = "moment";
      r.dataset.momentType = m.type;
      r.dataset.fen = m.fenBefore;
      r.dataset.played = m.played;
      r.dataset.better = m.better;
      ui.lessonHeading.textContent = fill(TEXT.momentHeading, { n: step, count: list.length });
      ui.lessonName.textContent = "";
      const sentences = momentSentences(m);
      if (revealed) {
        // the note about a very fast move comes with the explanation, never changing it
        const game = getGame();
        const note = fastNote(m, game?.coach?.moveTimes[m.ply] ?? null);
        r.dataset.fastNote = note ? "true" : "false";
        ui.lessonText.textContent = [...sentences, note].filter(Boolean).join(" ");
      } else {
        delete r.dataset.fastNote;
        ui.lessonText.textContent = `${sentences[0]} ${TEXT.findBetter}`;
      }
      ui.tryAgain.hidden = !revealed;
      // Try again waits while the second half asks for the checkmate (changed after the Phase 2e
      // fresh review, N5), so it is never taken for another go at the mate
      ui.tryAgain.disabled = tryState === "waiting" || tryState === "checking" || engineFailed() || mateLine.asking();
      ui.lessonShowMe.hidden = !((!revealed && tries > 0) || mateLine.showMeOffered());
      ui.lessonShowMe.disabled = tryState === "checking";
    }
  }

  ui.seeLesson.addEventListener("click", openLesson);
  ui.lessonBack.addEventListener("click", () => {
    if (step > 0) {
      step--;
      showStep();
    }
  });
  ui.lessonNext.addEventListener("click", () => {
    if (step < moments().length) {
      step++;
      showStep();
    }
  });
  ui.tryAgain.addEventListener("click", startTry);
  ui.lessonShowMe.addEventListener("click", () => {
    if (!mateLine.showMe()) showAnswer();
  });
  ui.lessonExit.addEventListener("click", () => close(true));
  ui.lessonNew.addEventListener("click", () => {
    close(false);
    newGame();
  });

  // Phase 2d: the player went to the start screen from a finished game. Stop any analysis and close
  // the lesson, but keep the saved lesson (sync starts again from it, or from the start).
  function leave() {
    token++;
    if (open) close(false);
    state = "none";
    review = null;
    forGame = null;
    delete ui.review.dataset.game;
    draw();
  }

  return { sync, reset, leave, isOpen: () => open };
}
