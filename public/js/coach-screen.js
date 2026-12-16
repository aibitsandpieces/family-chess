// The coach on the game screen: the hint button and its three steps, the warning after a move,
// the reminder and the nudge. It runs the checks in coach.js on the shared engine, between the
// computer's moves, and shows nothing that the engine did not confirm. Every word comes from
// review-text.js.
import { ARROW_TYPE } from "../vendor/cm-chessboard@8.15.8/src/extensions/arrows/Arrows.js";
import { MARKER_TYPE } from "../vendor/cm-chessboard@8.15.8/src/extensions/markers/Markers.js";
import {
  COACH_SETTINGS, addMistake, cachedEngine, enginePool, hintWords, isNewCapture, prefetchWarning, prepareWarning, reminderDue,
  nudgeWords, today, turnCheck, warningBudgetMs, warningCheck, warningNamed,
} from "./coach.js";
import { COACH, fill } from "./review-text.js";
import { loadMistakes, saveMistakes } from "./storage.js";
import { visibleTimer } from "./timers.js";

const CACHE_LIMIT = 400;

// engines(): { main, helpers }: the game's engine (shared with the computer and the lesson) and the
// coach's own engines in their own Web Workers (none while they load, or if they failed). Each
// has newGame, search and stop. When the coach has its own engines it uses only them (the
// background on the first, the check after a move on all side by side), so it never queues in
// front of the computer, and the computer can start its reply at once when the check runs out of
// time. Without them it uses the game's engine, as before.
// blocked(): true while another row of buttons (the Resign or New game confirm, or the More row) must
// show instead.
export function createCoach({ ui, board, engines, storage, getGame, saveGame, render, blocked = () => false }) {
  let gen = 0; // bumps whenever background work must stop
  const running = new Map(); // engine -> { count, gen }: coach searches running on it now
  const cache = new Map();
  let turn = null; // { ply, done, facts, promise } for the player's turn now
  let message = null; // { kind, text } shown in #coach
  let hint = { step: 0, kind: "" }; // hint step on this turn (0 = not opened)
  let warning = null; // { finding, named } while the warning shows
  let checkState = "none"; // the last warning check: none | running | done | timeout | skipped
  let checkMs = null;
  let pauseTimer = null;
  let pauseOver = false;

  ui.takeBack.textContent = COACH.takeBack;
  ui.playOn.textContent = COACH.playOn;
  ui.showMe.textContent = COACH.showMe;

  const coachOf = () => getGame()?.coach ?? null;
  const on = (feature) => Boolean(coachOf()?.features[feature]);

  // The engine for coach searches: remembered results, refused once the work is not wanted.
  // after: the check after a move; otherwise background work.
  function engineFor(myGen, after = false) {
    if (cache.size > CACHE_LIMIT) cache.clear();
    // never once the game is over: the lesson then has the engine to itself
    const live = () => myGen === gen && !getGame()?.isOver();
    const { main, helpers } = engines();
    const list = !helpers.length ? [main] : after ? helpers : [helpers[0]];
    const counted = list.map((e) => ({
      newGame: () => e.newGame(),
      search: async (fen, level) => {
        const r = running.get(e) ?? { count: 0, gen: myGen };
        r.count++;
        r.gen = myGen;
        running.set(e, r);
        try {
          return await e.search(fen, level);
        } finally {
          r.count--;
        }
      },
    }));
    return cachedEngine(enginePool(counted), { live, cache });
  }

  // Stops all background work. A coach search running now is stopped; its answer is ignored.
  function cancel() {
    gen++;
    turn = null;
    stopOld();
  }

  // A search may still be getting ready when it is cancelled, so the stop is sent again until
  // no search of old work is left running.
  function stopOld(tries = 0) {
    let left = false;
    for (const [e, r] of running) {
      if (r.count > 0 && r.gen !== gen) {
        e.stop();
        left = true;
      }
    }
    if (left && tries < 20) setTimeout(() => stopOld(tries + 1), 25);
  }

  function clearBoardMarks() {
    board.removeArrows?.(ARROW_TYPE.info);
    board.removeMarkers?.(MARKER_TYPE.circlePrimary);
    board.removeMarkers?.(MARKER_TYPE.circleDanger);
  }

  function stopPause() {
    pauseTimer?.cancel();
    pauseTimer = null;
    pauseOver = false;
  }

  // Everything back to nothing (a new game, the setup screen, a game loaded).
  function reset() {
    cancel();
    stopPause();
    clearBoardMarks();
    message = null;
    hint = { step: 0, kind: "" };
    warning = null;
    checkState = "none";
    checkMs = null;
    cache.clear();
    draw();
  }

  // Version 11: the game is kept while the start screen shows. Background work stops (the coach's
  // engines are shut down meanwhile) and the hint's pause stops counting; nothing else changes.
  function away() {
    cancel();
    pauseTimer?.hold();
  }

  // Version 11: the kept game is continued. The pause goes on, the coach's marks are drawn again, and
  // on the player's turn the turn check runs again: its results are remembered per position and its
  // searches are node-limited with a clean memory, so the answers are the same. A warning that showed
  // shows again as it was.
  function back() {
    pauseTimer?.release();
    // the start screen took the board's marks away: the hint's circle (step 2 on) and arrow (step 3),
    // and a named warning's circle, are drawn again as they were (after the Phase 2j fresh review)
    clearBoardMarks();
    if (hint.step >= 2 && hint.facts) board.addMarker(MARKER_TYPE.circlePrimary, hint.facts.focus);
    if (hint.step === 3 && hint.facts) board.addArrow(ARROW_TYPE.info, hint.facts.from, hint.facts.to);
    if (warning?.named) board.addMarker(MARKER_TYPE.circleDanger, warning.finding.lostSquare);
    const game = getGame();
    const coach = coachOf();
    if (game && coach && game.isPlayerTurn() && !warning && (coach.features.hints || coach.features.nudge || coach.features.warning)) startTurnCheck(game);
    draw();
  }

  // ---- The player's turn ----

  // Called when the player's turn begins: the reminder, then the turn check in the background
  // (for the hint and the nudge, and the searches the warning may need).
  function onPlayerTurn() {
    const game = getGame();
    cancel();
    stopPause();
    clearBoardMarks();
    hint = { step: 0, kind: "" };
    warning = null;
    message = null;
    const coach = coachOf();
    if (!game || !coach || !game.isPlayerTurn()) {
      draw();
      return;
    }
    const due = reminderDue(game);
    if (due.due) {
      coach.counts.reminders += 1;
      coach.lastReminder = due.turnIndex;
      coach.remindNext = false;
      saveGame();
      message = { kind: "reminder", text: COACH.reminder };
    } else if (coach.remindNext) {
      coach.remindNext = false;
      saveGame();
    }
    if (coach.features.hints || coach.features.nudge || coach.features.warning) startTurnCheck(game);
    draw();
  }

  function startTurnCheck(game) {
    const myGen = gen;
    const ply = game.moves.length;
    const eng = engineFor(myGen);
    const snapshot = { startFen: game.startFen, moves: [...game.moves], colour: game.colour };
    const t = { ply, done: false, prepared: false, facts: null, promise: null };
    turn = t;
    // The warning's searches first (a quick move needs them most), then the hint's facts.
    const fenNow = game.fen();
    t.promise = (async () => {
      if (warningsLeft() > 0) {
        await prepareWarning({ engine: eng, fen: fenNow });
        t.prepared = true;
        if (myGen === gen) draw();
      }
      const facts = await turnCheck({ engine: eng, ...snapshot });
      t.facts = facts;
      t.done = true;
      if (myGen !== gen) return facts;
      afterTurnCheck(facts);
      draw();
      return facts;
    })().catch(() => {
      t.done = true;
      return null;
    });
  }

  // The nudge: only when the turn check confirms a free capture that the computer's last move
  // left, nothing more urgent is there, no hint is open, and the budget allows.
  function afterTurnCheck(facts) {
    const game = getGame();
    const coach = coachOf();
    if (!facts || !game || !coach || !game.isPlayerTurn()) return;
    if (!coach.features.nudge || coach.counts.nudges >= coach.budgets.nudges) return;
    if (hint.step > 0 || coach.hintPly === game.moves.length || coach.nudgedPly === game.moves.length) return;
    if (facts.hint.kind !== "capture" || !facts.capture) return;
    const last = game.moves.length - 1;
    if (last < 0 || game.isPlayerPly(last)) return;
    const before = last === 0 ? game.startFen : game.fens[last - 1];
    if (!isNewCapture(before, facts.capture)) return;
    coach.counts.nudges += 1;
    coach.nudgedPly = game.moves.length; // not again on this turn (after a take-back or a reload)
    saveGame();
    message = { kind: "nudge", text: nudgeWords(facts.capture) };
    draw();
  }

  // ---- Hints ----

  const hintsLeft = (coach) => coach.budgets.hints - coach.counts.hints;

  async function onHint() {
    const game = getGame();
    const coach = coachOf();
    if (!game || !coach?.features.hints || !game.isPlayerTurn() || warning) return;
    if (hint.step === 0) return openHint(game, coach);
    if (hint.kind === "none" || hint.kind === "wait") return;
    if (hint.step === 1) {
      hint.step = 2;
      board.addMarker(MARKER_TYPE.circlePrimary, hint.facts.focus);
      message = { kind: "hint", text: hintWords(hint.facts, 2) };
      pauseOver = false;
      pauseTimer = visibleTimer(COACH_SETTINGS.hintPauseMs, () => {
        if (hint.step !== 2) return;
        pauseOver = true;
        draw();
      });
      draw();
      return;
    }
    if (hint.step === 2 && pauseOver) {
      hint.step = 3;
      board.addArrow(ARROW_TYPE.info, hint.facts.from, hint.facts.to);
      message = { kind: "hint", text: hintWords(hint.facts, 3) };
      draw();
    }
  }

  async function openHint(game, coach) {
    const ply = game.moves.length;
    const again = coach.hintPly === ply; // the hint for this turn was already paid for
    if (!again && hintsLeft(coach) <= 0) return;
    if (!turn || turn.ply !== ply) startTurnCheck(game);
    const t = turn;
    let facts = t.done ? t.facts : null;
    if (!t.done) {
      hint = { step: 0, kind: "wait" };
      message = { kind: "looking", text: COACH.looking };
      draw();
      const my = gen;
      facts = await new Promise((resolve) => {
        const timer = visibleTimer(COACH_SETTINGS.hintWaitMs, () => resolve(undefined));
        t.promise.then((f) => {
          timer.cancel();
          resolve(f);
        });
      });
      if (my !== gen || getGame() !== game || game.moves.length !== ply) return;
    }
    if (!facts) {
      // not ready in time (or the engine gave nothing): no budget used, nothing claimed
      hint = { step: 0, kind: "" };
      message = { kind: "notime", text: COACH.noTime };
      draw();
      return;
    }
    if (!again) {
      if (facts.hint.kind === "none") coach.counts.nothingFound += 1;
      else coach.counts.hints += 1;
      coach.hintPly = ply;
      saveGame();
    }
    hint = { step: 1, kind: facts.hint.kind, facts: facts.hint };
    message = { kind: facts.hint.kind === "none" ? "nothing" : "hint", text: hintWords(facts.hint, 1) };
    draw();
  }

  // ---- After the player's move ----

  // Called as soon as the player has moved: hint marks go, background work stops.
  function playerMoved() {
    stopPause();
    clearBoardMarks();
    hint = { step: 0, kind: "" };
    message = null;
    cancel(); // the searches already made stay remembered in the cache
    draw();
  }

  function warningsLeft() {
    const coach = coachOf();
    if (!coach?.features.warning) return 0;
    return coach.budgets.warnings - coach.counts.warnings;
  }

  // The warning check for the move just played, within the agreed time. Returns the confirmed
  // finding, or null (nothing found, or not found in time: then nothing is shown).
  async function checkMove() {
    const game = getGame();
    if (!game || warningsLeft() <= 0) {
      checkState = "skipped";
      checkMs = null;
      draw();
      return null;
    }
    const myGen = ++gen;
    const eng = engineFor(myGen, true);
    const started = performance.now();
    checkState = "running";
    checkMs = null;
    draw();
    let timedOut = false;
    const snapshot = { startFen: game.startFen, moves: [...game.moves], colour: game.colour };
    const found = await new Promise((resolve) => {
      const timer = visibleTimer(warningBudgetMs(game.level), () => {
        timedOut = true;
        resolve(null);
      });
      // every search the check can need starts at once, side by side; then the check itself
      prefetchWarning({ engine: eng, ...snapshot }).then(() => warningCheck({ engine: eng, ...snapshot })).then(
        (f) => {
          timer.cancel();
          resolve(f);
        },
        () => {
          timer.cancel();
          resolve(null);
        },
      );
    });
    if (timedOut && myGen === gen) cancel();
    if (myGen !== gen && !timedOut) return null;
    checkMs = Math.round(performance.now() - started);
    checkState = timedOut ? "timeout" : "done";
    draw();
    return timedOut ? null : found;
  }

  // Shows the warning. The computer waits until "Play on".
  function showWarning(finding, { onTakeBack, onPlayOn }) {
    const game = getGame();
    const coach = coachOf();
    coach.counts.warnings += 1;
    coach.remindNext = true;
    saveGame();
    const mistakes = addMistake(loadMistakes(storage), {
      date: today(), level: game.level, fenBefore: finding.fenBefore, played: finding.played, better: finding.better,
      lostPiece: finding.lostPiece, lostSquare: finding.lostSquare, takenBack: false,
    });
    saveMistakes(storage, mistakes);
    warning = { finding, named: false, onTakeBack, onPlayOn };
    message = { kind: "warning", text: COACH.warning };
    draw();
  }

  function onShowMe() {
    if (!warning || warning.named) return;
    warning.named = true;
    board.addMarker(MARKER_TYPE.circleDanger, warning.finding.lostSquare);
    message = { kind: "warning-named", text: warningNamed(warning.finding) };
    draw();
  }

  function onTakeBackClick() {
    if (!warning) return;
    const w = warning;
    const mistakes = loadMistakes(storage);
    const lastItem = mistakes.items.at(-1);
    if (lastItem && lastItem.fenBefore === w.finding.fenBefore && lastItem.played === w.finding.played) {
      saveMistakes(storage, { ...mistakes, items: [...mistakes.items.slice(0, -1), { ...lastItem, takenBack: true }] });
    }
    warning = null;
    message = null;
    clearBoardMarks();
    w.onTakeBack();
  }

  function onPlayOnClick() {
    if (!warning) return;
    const w = warning;
    warning = null;
    message = null;
    clearBoardMarks();
    draw();
    w.onPlayOn();
  }

  // ---- Drawing ----

  function draw() {
    const game = getGame();
    const coach = coachOf();
    const el = ui.coach;
    const text = game?.isOver() ? "" : message?.text ?? "";
    const kind = game?.isOver() ? "" : message?.kind ?? "";
    el.textContent = text;
    el.hidden = !text;
    el.dataset.coach = kind;
    el.dataset.hintStep = String(hint.step);
    el.dataset.hintKind = hint.step > 0 ? hint.kind : "";
    el.dataset.hintsLeft = coach ? String(hintsLeft(coach)) : "";
    el.dataset.warningsLeft = coach ? String(warningsLeft()) : "";
    el.dataset.check = checkState;
    el.dataset.checkMs = checkMs === null ? "" : String(checkMs);
    el.dataset.turnCheck = turn ? (turn.done ? "done" : "running") : "";
    el.dataset.prepared = String(Boolean(turn?.prepared || (turn?.done && warningsLeft() <= 0)));
    if (turn?.done && turn.facts) {
      el.dataset.factKind = turn.facts.hint.kind;
      el.dataset.factMove = turn.facts.hint.move ?? "";
      el.dataset.factCapture = turn.facts.capture ? "true" : "false";
    } else {
      delete el.dataset.factKind;
      delete el.dataset.factMove;
      delete el.dataset.factCapture;
    }

    // the hint button
    const showHint = Boolean(game && coach?.features.hints && !game.isOver());
    ui.hint.hidden = !showHint;
    if (showHint) {
      const playerTurn = game.isPlayerTurn() && !warning;
      if (hint.step === 0) {
        const again = coach.hintPly === game.moves.length;
        const left = hintsLeft(coach);
        ui.hintLabel.textContent = left > 0 || again ? fill(COACH.hint, { left: Math.max(left, 0) }) : COACH.noHintsLeft;
        ui.hint.disabled = !playerTurn || (left <= 0 && !again) || hint.kind === "wait";
      } else if (hint.step === 1) {
        ui.hintLabel.textContent = COACH.showPiece;
        ui.hint.disabled = !playerTurn || hint.kind === "none";
      } else {
        ui.hintLabel.textContent = COACH.showMove;
        ui.hint.disabled = !playerTurn || hint.step === 3 || !pauseOver;
      }
    }

    // the warning's buttons take the place of the game buttons
    ui.warningButtons.hidden = !warning || blocked();
    ui.showMe.hidden = !warning || warning.named;
    document.body.dataset.warning = warning ? "true" : "false";
    document.body.dataset.coachOn = String(Boolean(coach?.on && game && !game.isOver()));
  }

  ui.hint.addEventListener("click", onHint);
  ui.showMe.addEventListener("click", onShowMe);
  ui.takeBack.addEventListener("click", onTakeBackClick);
  ui.playOn.addEventListener("click", onPlayOnClick);

  return {
    reset,
    cancel,
    onPlayerTurn,
    playerMoved,
    away,
    back,
    checkMove,
    showWarning,
    warningsLeft,
    isWarning: () => Boolean(warning),
    draw,
  };
}
