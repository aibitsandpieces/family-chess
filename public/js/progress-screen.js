// The "How you are doing" screen (Phase 2c): the last 10 finished games against the 10 before,
// with simple bars, plus mistakes cleared and puzzles solved. Numbers only, no verdict words.
// Every word comes from review-text.js; everything is set with textContent.
import { LEVELS, LEVEL_IDS } from "./levels.js";
import { progress } from "./history.js";
import { solvedThisWeek } from "./puzzles.js";
import { PROGRESS, START, fill } from "./review-text.js";
import { today } from "./coach.js";
import { loadCards, loadHistory, loadPuzzleRecord } from "./storage.js";

const $ = (id) => document.getElementById(id);

export function createProgressScreen({ storage, onBack }) {
  const el = { root: $("progress"), heading: $("progress-heading"), body: $("progress-body"), back: $("progress-back") };
  el.heading.textContent = PROGRESS.heading;
  el.back.textContent = START.back;

  const make = (tag, className, text) => {
    const e = document.createElement(tag);
    if (className) e.className = className;
    if (text !== undefined) e.textContent = text;
    return e;
  };

  // One cell: the number (or words) and, for counts, a bar as wide as the number allows.
  function cell(value, max, text) {
    const c = make("div", "cell");
    c.append(make("span", "value", text ?? String(value)));
    if (max !== null) {
      const bar = make("span", "bar");
      bar.style.width = `${max > 0 ? Math.round((value / max) * 100) : 0}%`;
      c.append(bar);
    }
    return c;
  }

  function row(id, label, last, before, { bars = true, text = (v) => String(v) } = {}) {
    const r = make("div", "row");
    r.dataset.row = id;
    r.dataset.last = last === null ? "" : String(last.value ?? last);
    r.dataset.before = before === null ? "" : String(before.value ?? before);
    r.append(make("div", "label", label));
    const lv = last?.value ?? last;
    const bv = before?.value ?? before;
    const max = bars ? Math.max(Number(lv) || 0, Number(bv) || 0) : null;
    r.append(last === null ? make("div", "cell") : cell(lv, max, text(last)));
    r.append(before === null ? make("div", "cell") : cell(bv, max, text(before)));
    return r;
  }

  function open() {
    const body = el.body;
    body.replaceChildren();
    const p = progress(loadHistory(storage));
    el.root.dataset.enough = String(p.enough);
    el.root.dataset.need = p.enough ? "0" : String(p.need);
    if (!p.enough) {
      body.append(make("p", "progress-note", p.need === 1 ? PROGRESS.notEnoughOne : fill(PROGRESS.notEnough, { need: p.need })));
    } else {
      const { last, before } = p;
      const head = make("div", "row head");
      head.append(make("div", "label"), make("div", "cell", PROGRESS.lastTen), make("div", "cell", before ? PROGRESS.tenBefore : ""));
      body.append(head);
      const own = (s) => ({ value: s.onYourOwn, games: s.games });
      const lessons = (s) => ({ value: s.lessonGames, games: s.games });
      const outOf = (v) => fill(PROGRESS.ownValue, { n: v.value, count: v.games });
      if (last.lessons || before?.lessons) {
        body.append(row("lessons", PROGRESS.lessonGames, lessons(last), before ? lessons(before) : null, { bars: false, text: outOf }));
      }
      for (const [id, key, label] of [["given", "unprotected", PROGRESS.given], ["missed", "capture", PROGRESS.missed], ["mates", "mate", PROGRESS.mates]]) {
        if (!last.lessons && !before?.lessons) continue;
        body.append(row(id, label, last.lessons ? last.lessons[key] : null, before?.lessons ? before.lessons[key] : null));
      }
      body.append(row("own", PROGRESS.own, own(last), before ? own(before) : null, { text: outOf }));
      for (const level of LEVEL_IDS) {
        const l = last.byLevel[level] ?? null;
        const b = before?.byLevel[level] ?? null;
        if (!l && !b) continue;
        const words = (v) => fill(PROGRESS.resultsValue, v);
        const r = row(`results-${level}`, fill(PROGRESS.results, { level: LEVELS[level].label }), l ? { value: `${l.win}/${l.draw}/${l.loss}`, ...l } : null,
          b ? { value: `${b.win}/${b.draw}/${b.loss}`, ...b } : null, { bars: false, text: words });
        body.append(r);
      }
    }
    const cleared = loadCards(storage).cleared;
    const puzzles = loadPuzzleRecord(storage);
    const extra = make("p", "progress-note", fill(PROGRESS.cleared, { n: cleared }));
    extra.dataset.row = "cleared";
    extra.dataset.value = String(cleared);
    const solved = make("p", "progress-note", fill(PROGRESS.puzzles, { total: puzzles.total, week: solvedThisWeek(puzzles, today()) }));
    solved.dataset.row = "puzzles";
    solved.dataset.value = String(puzzles.total);
    body.append(extra, solved);
    el.root.dataset.state = "open";
    el.root.hidden = false;
  }

  function close() {
    el.root.hidden = true;
  }

  el.back.addEventListener("click", () => onBack());
  return { open, close };
}
