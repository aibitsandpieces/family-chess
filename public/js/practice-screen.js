// The "Your mistakes" screen (Phase 2c): a short session of the practice cards that are due.
// Each card opens on the position before the mistake with only the played move drawn; the better
// move and the explanation come only after a right try, two wrong tries, or "Show me" (offered
// only after a wrong try). Every word comes from review-text.js.
import { ARROW_TYPE } from "../vendor/cm-chessboard@8.15.8/src/extensions/arrows/Arrows.js";
import { COLOR, INPUT_EVENT_TYPE } from "../vendor/cm-chessboard@8.15.8/src/Chessboard.js";
import { Chess } from "../vendor/chess.js@1.4.0/dist/esm/chess.js";
import { moveOf, uciOf } from "./patterns.js";
import { momentSentences } from "./review.js";
import { answerCard, dropCard, dueCards, explanation, judgeCard, playedSentence, prepareCard, sessionCards } from "./practice.js";
import { PRACTICE, fill } from "./review-text.js";
import { today } from "./coach.js";
import { loadCards, saveCards } from "./storage.js";
import { createMateLine } from "./mate-line-screen.js";
import { showOnBoard } from "./board-show.js";

const $ = (id) => document.getElementById(id);

export function createPracticeScreen({ board, engine, engineFailed, storage, onBack }) {
  const el = {
    root: $("practice"), heading: $("practice-heading"), text: $("practice-text"), feedback: $("practice-feedback"),
    showMe: $("practice-show-me"), next: $("practice-next"), back: $("practice-back"), showLine: $("practice-show-line"),
  };
  el.showMe.textContent = PRACTICE.showMe;
  // the back arrow shows an icon; its label is set by app.js (Phase 2d)
  let cards = [];
  let index = 0;
  let tries = 0;
  let tryState = "idle"; // idle | waiting | checking | right | answer | revealed | unchecked
  let revealed = false;
  let token = 0;
  let inputOn = false;
  let moment = null; // what the judge needs for the card showing (prepareCard)

  function setInput(on, handler, colour) {
    if (inputOn) board.disableMoveInput();
    inputOn = false;
    el.root.dataset.input = on ? "on" : "off";
    if (on) {
      board.enableMoveInput(handler, colour === "w" ? COLOR.white : COLOR.black);
      inputOn = true;
    }
  }

  const card = () => cards[index];

  // Phase 2e: a mate in two's second half and "Show the checkmate". Practice only: nothing in it
  // writes to the cards, so the schedule is decided by the first try of the first half alone.
  const mateLine = createMateLine({
    board,
    root: el.root,
    feedback: el.feedback,
    button: el.showLine,
    setInput,
    engine: () => (engineFailed() ? null : engine),
    onChange: () => draw(),
  });

  function open() {
    token++;
    cards = sessionCards(loadCards(storage), today());
    index = 0;
    if (cards.length === 0) {
      showDone(PRACTICE.noneDue);
      return;
    }
    showCard();
  }

  function close() {
    token++;
    mateLine.clear();
    setInput(false);
    board.removeArrows();
    el.root.hidden = true;
  }

  // The board is turned and drawn before a try can start, so a move is never made on a board that
  // is still being redrawn.
  async function showCard() {
    const my = ++token;
    const c = card();
    setInput(false);
    board.removeArrows();
    tries = 0;
    revealed = false;
    tryState = "idle";
    el.root.dataset.state = "card";
    mateLine.begin(c.source === "lesson" ? c.m : null);
    el.text.textContent = PRACTICE.preparing;
    el.feedback.textContent = "";
    draw();
    // a card that fails the checks (a warning card's fresh search may show the player far behind)
    // is removed quietly and the next one shown: nothing is said about it
    const prepared = await prepareCard({ engine, card: c, engineOk: !engineFailed() });
    if (my !== token) return;
    if (prepared.drop) {
      saveCards(storage, dropCard(loadCards(storage), c.key));
      cards = cards.filter((x) => x.key !== c.key);
      if (index < cards.length) showCard();
      else if (cards.length === 0) showDone(PRACTICE.noneDue);
      else showDone(doneWords());
      return;
    }
    moment = prepared.moment;
    el.text.textContent = `${playedSentence(c)} ${PRACTICE.findBetter}`;
    const turn = c.m.fenBefore.split(" ")[1];
    board.setOrientation(turn === "w" ? COLOR.white : COLOR.black);
    await showOnBoard(board, c.m.fenBefore, { still: () => my === token });
    if (my !== token) return;
    board.addArrow(ARROW_TYPE.danger, c.m.played.slice(0, 2), c.m.played.slice(2, 4));
    waitForTry();
  }

  function waitForTry() {
    const c = card();
    const my = token;
    tryState = "waiting";
    el.feedback.textContent = tries === 0 ? PRACTICE.yourTry : PRACTICE.notQuite;
    const chess = new Chess(c.m.fenBefore);
    const colour = chess.turn();
    setInput(true, (event) => {
      if (event.type === INPUT_EVENT_TYPE.moveInputStarted) return Boolean(event.piece && event.piece[0] === colour);
      if (event.type !== INPUT_EVENT_TYPE.validateMoveInput) return undefined;
      const move = chess.moves({ verbose: true }).find((x) => x.from === event.squareFrom && x.to === event.squareTo && (!x.promotion || x.promotion === "q"));
      if (!move) return false;
      setInput(false);
      checkTry(uciOf(move), my);
      return true;
    }, colour);
    draw();
  }

  async function checkTry(uci, my) {
    const c = card();
    tryState = "checking";
    el.feedback.textContent = PRACTICE.checking;
    el.root.dataset.lastTry = uci;
    draw();
    const verdict = await judgeCard({ engine, card: c, uci, engineOk: !engineFailed(), moment });
    if (my !== token) return;
    // only the first try of a showing moves the card
    if (tries === 0 && verdict !== "unchecked") saveCards(storage, answerCard(loadCards(storage), c.key, verdict === "right", today()));
    if (verdict === "right") {
      el.feedback.textContent = PRACTICE.right;
      reveal("right", uci);
      return;
    }
    if (verdict === "unchecked") {
      // nothing is said about the move either way, and the card is not moved
      tryState = "unchecked";
      el.feedback.textContent = PRACTICE.unchecked;
      draw();
      await showOnBoard(board, c.m.fenBefore, { animated: true, still: () => my === token });
      return;
    }
    tries++;
    // Phase 2j: the wrong try glides back at once, and the words for the next try come with the board
    // back where it was (they used to change after a 600 ms pause, with the board snapping back).
    await showOnBoard(board, c.m.fenBefore, { animated: true, still: () => my === token });
    if (my !== token) return;
    if (tries < 2) {
      waitForTry();
      return;
    }
    el.feedback.textContent = PRACTICE.answer;
    await playAnswer(c, my);
    if (my !== token) return;
    reveal("answer");
  }

  async function playAnswer(c, my) {
    const after = new Chess(c.m.fenBefore);
    after.move(moveOf(c.m.better));
    const still = () => my === token;
    await showOnBoard(board, c.m.fenBefore, { animated: true, still });
    await showOnBoard(board, after.fen(), { animated: true, still });
  }

  async function showAnswer() {
    const c = card();
    if (!c || revealed || tries === 0 || tryState === "checking") return;
    const my = token;
    setInput(false);
    el.feedback.textContent = PRACTICE.hereIs;
    await playAnswer(c, my);
    if (my !== token) return;
    reveal("revealed");
  }

  // tried: the player's right try. A mate in two then goes on to its second half (Phase 2e).
  function reveal(how, tried = null) {
    const c = card();
    revealed = true;
    tryState = how;
    board.removeArrows();
    board.addArrow(ARROW_TYPE.danger, c.m.played.slice(0, 2), c.m.played.slice(2, 4));
    board.addArrow(ARROW_TYPE.success, c.m.better.slice(0, 2), c.m.better.slice(2, 4));
    el.text.textContent = explanation(c, momentSentences);
    draw();
    if (mateLine.isMateInTwo()) mateLine.afterFirst(c.m, how === "right" ? tried : null);
  }

  function showNext() {
    if (index + 1 < cards.length) {
      index++;
      showCard();
      return;
    }
    showDone(doneWords());
  }

  // The end of a session: "all done for now" only when no card is left due today.
  function doneWords() {
    return dueCards(loadCards(storage), today()).length > 0 ? PRACTICE.moreWaiting : PRACTICE.done;
  }

  function showDone(text) {
    mateLine.clear();
    setInput(false);
    board.removeArrows();
    tryState = "idle";
    revealed = false;
    el.root.dataset.state = "done";
    el.text.textContent = text;
    el.feedback.textContent = "";
    draw();
  }

  function draw() {
    const r = el.root;
    r.hidden = false;
    const done = r.dataset.state === "done";
    const c = done ? null : card();
    r.dataset.count = String(cards.length);
    r.dataset.index = done ? "" : String(index);
    r.dataset.try = tryState;
    r.dataset.revealed = String(revealed);
    r.dataset.fen = c ? c.m.fenBefore : "";
    r.dataset.played = c ? c.m.played : "";
    r.dataset.key = c ? c.key : "";
    // the better move is in the page only once it has been revealed
    r.dataset.better = c && revealed ? c.m.better : "";
    el.heading.textContent = done ? PRACTICE.doneHeading : fill(PRACTICE.heading, { n: index + 1, count: cards.length });
    el.showMe.hidden = done || !((!revealed && tries > 0 && tryState !== "unchecked") || mateLine.showMeOffered());
    el.showMe.disabled = tryState === "checking";
    el.next.hidden = done || !(revealed || tryState === "unchecked");
    el.next.textContent = index + 1 < cards.length ? PRACTICE.next : PRACTICE.finish;
  }

  el.showMe.addEventListener("click", () => {
    if (!mateLine.showMe()) showAnswer();
  });
  el.next.addEventListener("click", showNext);
  el.back.addEventListener("click", () => onBack());

  return { open, close };
}
