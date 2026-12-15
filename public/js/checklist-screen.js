// The "Before you move" checklist screen (Phase 2d): six steps in a fixed order, one at a time.
// Each step first shows only its question; Show me (steps 1 to 5) then lights squares and gives the
// plain facts from checklist.js. Show me counts as help (the coach data's checks count); opening the
// checklist and reading the questions does not. Closing it leaves the game exactly as it was.
// Every word comes from review-text.js.
import { STEP_IDS, STEPS_WITH_SHOW_ME, litSquares, stepFacts } from "./checklist.js";
import { countCheck } from "./coach-state.js";
import { MARK } from "./highlights.js";
import { A11Y, CHECKLIST, PIECE_NAME, fill } from "./review-text.js";

const $ = (id) => document.getElementById(id);

function pieces(n) {
  if (n === 0) return CHECKLIST.pieces.none;
  return n === 1 ? CHECKLIST.pieces.one : fill(CHECKLIST.pieces.many, { n });
}

function joinList(items, last = CHECKLIST.join.and) {
  if (items.length <= 1) return items.join("");
  return items.slice(0, -1).join(CHECKLIST.join.comma) + last + items.at(-1);
}

// Moves that differ only in the piece a pawn becomes, kept together in their first move's place.
function byPromotion(list) {
  const groups = [];
  for (const m of list) {
    const g = m.promotion && groups.find((x) => x[0].promotion && x[0].from === m.from && x[0].to === m.to);
    if (g) g.push(m);
    else groups.push([m]);
  }
  return groups;
}
const choices = (group) => joinList(group.map((m) => name(m.promotion)), CHECKLIST.join.or);

const name = (p) => PIECE_NAME[p];

// The sentences for one step's facts.
export function factLines(step, facts) {
  const F = CHECKLIST.facts;
  if (step === "move") {
    if (facts.none) return [F.none];
    const lines = [];
    if (facts.castle) lines.push(fill(facts.castle === "king" ? F.castledKing : F.castledQueen, facts));
    else if (facts.promotion) lines.push(fill(F.promoted, { from: facts.from, to: facts.to, promotion: name(facts.promotion) }));
    else lines.push(fill(F.moved, { piece: name(facts.piece), from: facts.from, to: facts.to }));
    if (facts.captured) lines.push(fill(F.took, { captured: name(facts.captured), square: facts.capturedSquare }));
    if (facts.attacks.length === 0) lines.push(F.attacksNone);
    else lines.push(facts.castle ? F.attacksCastle : F.attacks);
    // the check comes last, so "it" above always means the piece that moved (after the re-check)
    if (facts.check) lines.push(F.gaveCheck);
    return lines;
  }
  if (step === "attacked") {
    const lines = facts.check ? [F.inCheck] : [];
    for (const i of facts.items) {
      lines.push(fill(F.attacked, { piece: name(i.piece), square: i.square, attackers: pieces(i.attackers.length), defenders: pieces(i.defenders.length) }));
    }
    if (facts.items.length === 0) lines.push(facts.check ? F.noneOtherAttacked : F.noneAttacked);
    return lines;
  }
  if (step === "checks") {
    if (facts.length === 0) return [F.noChecks];
    // a pawn that can promote with check: one line naming only the pieces that give check
    return byPromotion(facts).map((group) => {
      const m = group[0];
      if (m.castle) return m.castle === "king" ? F.checkCastleKing : F.checkCastleQueen;
      if (m.promotion) return fill(F.checkPromotion, { from: m.from, to: m.to, promotion: choices(group) });
      return fill(F.check, { piece: name(m.piece), from: m.from, to: m.to });
    });
  }
  if (step === "captures") {
    if (facts.length === 0) return [F.noCaptures];
    // a capture that promotes: one line naming the choices, unless the number of pieces that could
    // take back is not the same for every choice (then one line for each)
    return byPromotion(facts).flatMap((group) => {
      const m = group[0];
      const defenders = pieces(m.defenders.length);
      if (m.enPassant) return [fill(F.captureEnPassant, { from: m.from, to: m.to, square: m.capturedSquare, defenders })];
      if (m.promotion && group.every((x) => x.defenders.length === m.defenders.length)) {
        return [fill(F.capturePromotion, { from: m.from, to: m.to, captured: name(m.captured), promotion: choices(group), defenders })];
      }
      if (m.promotion) return group.map((x) => fill(F.capturePromotionEach, { from: x.from, to: x.to, captured: name(x.captured), promotion: name(x.promotion), defenders: pieces(x.defenders.length) }));
      return [fill(F.capture, { piece: name(m.piece), from: m.from, to: m.to, captured: name(m.captured), defenders })];
    });
  }
  if (step === "threats") {
    if (facts.length === 0) return [F.noThreats];
    return [F.threatsIntro, ...facts.map((m) => {
      const targets = joinList(m.targets.map((t) => fill(F.target, { piece: name(t.piece), square: t.square })));
      if (m.castle) return fill(m.castle === "king" ? F.threatCastleKing : F.threatCastleQueen, { piece: name(m.moverPiece), square: m.mover, targets });
      if (m.promotion) return fill(F.threatPromotion, { from: m.from, to: m.to, promotion: name(m.promotion), targets });
      return fill(F.threat, { piece: name(m.piece), from: m.from, to: m.to, targets });
    })];
  }
  return [];
}

// How many facts a step gave (for the data-count hook).
function factCount(step, facts) {
  if (step === "move") return facts.none ? 0 : 1;
  if (step === "attacked") return facts.items.length + (facts.check ? 1 : 0);
  return facts.length;
}

export function createChecklist({ board, getGame, saveGame, onClose }) {
  const el = {
    root: $("checklist"), steps: $("checklist-steps"), question: $("checklist-question"), think: $("checklist-think"),
    facts: $("checklist-facts"), more: $("checklist-more"), showMe: $("checklist-show-me"), buttons: $("checklist-buttons"), prev: $("checklist-prev"),
    next: $("checklist-next"), close: $("checklist-close"),
  };
  let open = false;
  let step = 0; // 0 to 5
  let shown = new Map(); // step index -> facts, for the steps shown in this opening

  el.showMe.textContent = CHECKLIST.showMe;
  el.more.textContent = CHECKLIST.scrollMore;
  el.prev.textContent = CHECKLIST.previous;
  el.close.setAttribute("aria-label", A11Y.closeChecklist);
  el.steps.setAttribute("aria-label", A11Y.steps);
  const stepItems = STEP_IDS.map((id) => {
    const li = document.createElement("li");
    li.textContent = CHECKLIST.labels[id];
    li.dataset.step = id;
    el.steps.append(li);
    return li;
  });

  function context() {
    const game = getGame();
    const history = game.chess.history({ verbose: true });
    const last = history.length > 0 && !game.isPlayerPly(history.length - 1) ? history.at(-1) : null;
    return { fen: game.fen(), colour: game.colour, lastMove: last };
  }

  function draw() {
    el.root.hidden = !open;
    el.steps.hidden = !open; // in the strip above the board (Phase 2g)
    el.buttons.hidden = !open;
    el.close.hidden = !open;
    if (!open) return;
    const id = STEP_IDS[step];
    const facts = shown.get(step);
    const canShow = step < STEPS_WITH_SHOW_ME && Boolean(getGame()?.coach);
    el.root.dataset.step = String(step + 1);
    el.root.dataset.revealed = String(Boolean(facts));
    stepItems.forEach((li, i) => {
      li.className = i < step ? "done" : i === step ? "current" : "";
      if (i === step) li.setAttribute("aria-current", "step");
      else li.removeAttribute("aria-current");
    });
    el.question.textContent = CHECKLIST.questions[id];
    // a game saved before the coach data existed has nowhere to count Show me: say so plainly
    el.think.textContent = facts ? "" : step < STEPS_WITH_SHOW_ME ? (canShow ? CHECKLIST.think : CHECKLIST.noShowMe) : CHECKLIST.thinkLast;
    el.facts.replaceChildren(...(facts ? factLines(id, facts).map((line) => {
      const p = document.createElement("p");
      p.textContent = line;
      return p;
    }) : []));
    el.root.dataset.count = facts ? String(factCount(id, facts)) : "";
    el.facts.scrollTop = 0;
    showScrollNote();
    const lit = facts ? litSquares(id, facts) : [];
    el.root.dataset.lit = lit.join(",");
    const moved = facts && id === "move" && !facts.none ? facts.movedSquares : [];
    board.setHighlights(lit.map((square) => ({ square, kind: moved.includes(square) ? MARK.moved : MARK.lit })));
    el.showMe.hidden = !canShow || Boolean(facts);
    el.prev.disabled = step === 0;
    el.next.textContent = step === STEP_IDS.length - 1 ? CHECKLIST.done : fill(CHECKLIST.next, { label: CHECKLIST.labels[STEP_IDS[step + 1]] });
    document.getElementById("head-note").textContent = fill(CHECKLIST.stepOf, { n: step + 1, count: STEP_IDS.length });
  }

  // A list of facts longer than its box says that it scrolls, until it is scrolled to the end.
  function showScrollNote() {
    const f = el.facts;
    el.more.hidden = !open || f.scrollHeight - f.clientHeight - f.scrollTop <= 2;
  }
  el.facts.addEventListener("scroll", showScrollNote);

  // Focus goes to the step's question when the step changes or the checklist opens.
  function focusQuestion() {
    el.question.focus({ preventScroll: true });
  }

  function openChecklist() {
    const game = getGame();
    if (open || !game || game.isOver() || !game.isPlayerTurn()) return false;
    open = true;
    step = 0;
    shown = new Map();
    draw();
    focusQuestion();
    return true;
  }

  function close() {
    if (!open) return;
    open = false;
    shown = new Map();
    board.setHighlights([]);
    draw();
    onClose();
  }

  el.showMe.addEventListener("click", () => {
    const game = getGame();
    if (!open || shown.has(step) || step >= STEPS_WITH_SHOW_ME || !countCheck(game)) return;
    saveGame();
    shown.set(step, stepFacts(STEP_IDS[step], context()));
    draw();
  });
  el.prev.addEventListener("click", () => {
    if (step > 0) step--;
    draw();
    focusQuestion();
  });
  el.next.addEventListener("click", () => {
    if (step === STEP_IDS.length - 1) close();
    else {
      step++;
      draw();
      focusQuestion();
    }
  });
  el.close.addEventListener("click", close);

  return { open: openChecklist, close, isOpen: () => open, draw };
}
