// The "How you are doing" screen (Phase 2c): the last 10 finished games against the 10 before,
// with simple bars, plus mistakes cleared and puzzles solved. Numbers only, no verdict words.
// Phase 2g: a second view, "All time" (games per level and in total from family-chess:stats, with
// puzzles solved, mistakes cleared and checkmate practice wins together); a button that copies the
// last games as plain text; the Board colours button; the version line by the Licences link.
// Every word comes from review-text.js; everything is set with textContent.
import { LEVELS, LEVEL_IDS } from "./levels.js";
import { progress } from "./history.js";
import { solvedThisWeek } from "./puzzles.js";
import { ALL_TIME, BOARD_COLOURS, COPY_GAMES, PROGRESS, fill } from "./review-text.js";
import { today } from "./coach.js";
import { loadCards, loadDrillRecord, loadGames, loadHistory, loadPuzzleRecord } from "./storage.js";
import { loadStats, statsRows } from "./stats.js";
import { copyText, GAMES_SETTINGS } from "./games.js";
import { versionLine } from "./version-line.js";
import { RELEASE } from "./version.js";

const $ = (id) => document.getElementById(id);

export function createProgressScreen({ storage, onBack, onColours = () => {}, clipboard = () => globalThis.navigator?.clipboard }) {
  const el = {
    root: $("progress"), heading: $("progress-heading"), body: $("progress-body"), back: $("progress-back"),
    switch: $("view-switch"), copyRow: $("copy-row"), copy: $("copy-games"), copyNote: $("copy-note"), copyText: $("copy-text"),
    colours: $("open-colours"), version: $("progress-version"),
  };
  let recentPart = null;
  let gamesKept = 0;
  let allTimePart = null;
  el.heading.textContent = PROGRESS.heading;
  el.copy.textContent = COPY_GAMES.button;
  el.colours.textContent = BOARD_COLOURS.open;
  el.copyText.setAttribute("aria-label", COPY_GAMES.label);
  el.version.textContent = versionLine(RELEASE);
  el.version.dataset.number = String(RELEASE.number);
  // the back arrow shows an icon; its label is set by app.js (Phase 2d)

  const make = (tag, className, text) => {
    const e = document.createElement(tag);
    if (className) e.className = className;
    if (text !== undefined) e.textContent = text;
    return e;
  };

  // One cell: the number (or words) and, for counts, a bar: its width is the cell's bar value
  // (the number, or for lesson counts the number per game) against the larger of the two.
  function cell(barValue, max, text) {
    const c = make("div", "cell");
    c.append(make("span", "value", text));
    if (max !== null) {
      const bar = make("span", "bar");
      bar.style.width = `${max > 0 ? Math.round((barValue / max) * 100) : 0}%`;
      c.append(bar);
    }
    return c;
  }

  function row(id, label, last, before, { bars = true, text = (v) => String(v.value ?? v), barOf = (v) => Number(v.value ?? v) || 0 } = {}) {
    const r = make("div", "row");
    r.dataset.row = id;
    r.dataset.last = last === null ? "" : String(last.value ?? last);
    r.dataset.before = before === null ? "" : String(before.value ?? before);
    r.append(make("div", "label", label));
    const max = bars ? Math.max(last === null ? 0 : barOf(last), before === null ? 0 : barOf(before)) : null;
    r.append(last === null ? make("div", "cell") : cell(barOf(last), max, text(last)));
    r.append(before === null ? make("div", "cell") : cell(barOf(before), max, text(before)));
    return r;
  }

  function open() {
    // Phase 2g: the body holds the last games' part and the all-time part; one shows at a time
    recentPart = make("div", "recent-part");
    allTimePart = make("div", "all-time");
    allTimePart.id = "all-time";
    el.body.replaceChildren(recentPart, allTimePart);
    const body = recentPart;
    const p = progress(loadHistory(storage));
    el.root.dataset.enough = String(p.enough);
    el.root.dataset.need = p.enough ? "0" : String(p.need);
    if (!p.enough) {
      body.append(make("p", "progress-note", p.need === 1 ? PROGRESS.notEnoughOne : fill(PROGRESS.notEnough, { need: p.need })));
    } else {
      const { last, before } = p;
      const head = make("div", "row-head");
      head.append(make("div", "label"), make("div", "cell", PROGRESS.lastTen), make("div", "cell", before ? PROGRESS.tenBefore : ""));
      body.append(head);
      const own = (s) => ({ value: s.onYourOwn, games: s.games });
      const lessons = (s) => ({ value: s.lessonGames, games: s.games });
      const outOf = (v) => fill(PROGRESS.ownValue, { n: v.value, count: v.games });
      if (last.lessons || before?.lessons) {
        body.append(row("lessons", PROGRESS.lessonGames, lessons(last), before ? lessons(before) : null, { bars: false, text: outOf }));
      }
      // lesson counts: "{x} in {n} games", and bars by the number per game, since the two groups
      // can have lessons for different numbers of games (after the Phase 2c fresh review)
      const lessonCount = (s, key) => (s?.lessons ? { value: s.lessons[key], games: s.lessonGames } : null);
      for (const [id, key, label] of [["given", "unprotected", PROGRESS.given], ["missed", "capture", PROGRESS.missed], ["mates", "mate", PROGRESS.mates]]) {
        if (!last.lessons && !before?.lessons) continue;
        const r = row(id, label, lessonCount(last, key), lessonCount(before, key), {
          text: (v) => fill(PROGRESS.inGames, { x: v.value, n: v.games }),
          barOf: (v) => (v.games > 0 ? v.value / v.games : 0),
        });
        r.dataset.lastGames = last.lessons ? String(last.lessonGames) : "";
        r.dataset.beforeGames = before?.lessons ? String(before.lessonGames) : "";
        body.append(r);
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
    // shown in the all-time part, with the checkmate practice wins (Phase 2g)
    drawAllTime(extra, solved);
    const games = loadGames(storage).games.length;
    el.copy.dataset.count = String(Math.min(games, GAMES_SETTINGS.copy));
    gamesKept = games;
    hideCopied();
    show("recent");
    el.root.dataset.state = "open";
    el.root.hidden = false;
  }

  // ---- Phase 2g ----

  function show(which) {
    el.root.dataset.view = which;
    recentPart.hidden = which !== "recent";
    allTimePart.hidden = which !== "all-time";
    el.copyRow.hidden = which !== "all-time" || gamesKept === 0;
    el.switch.dataset.view = which;
    el.switch.textContent = which === "recent" ? ALL_TIME.heading : PROGRESS.lastTen;
    if (which === "recent") hideCopied();
    el.body.scrollTop = 0;
  }

  // All time: each level played and all levels together (played, won, drawn, lost, the win
  // percentage with a bar, and games on your own), then puzzles, mistakes cleared and checkmate wins.
  function drawAllTime(cleared, solved) {
    const box = allTimePart;
    box.append(make("h3", "at-heading", ALL_TIME.heading));
    const { levels, total } = statsRows(loadStats(storage, loadHistory(storage)));
    const atRow = (r, label) => {
      const row = make("div", "at-row");
      row.dataset.row = `all-${r.id}`;
      for (const k of ["played", "won", "drawn", "lost", "own", "pct"]) row.dataset[k] = String(r[k]);
      row.append(make("div", "at-label", label));
      const c = make("div", "at-cell");
      c.append(make("span", "value", fill(r.played === 1 ? ALL_TIME.playedOne : ALL_TIME.played, { n: r.played, win: r.won, draw: r.drawn, loss: r.lost })));
      c.append(make("span", "value", fill(ALL_TIME.won, { pct: r.pct })));
      const bar = make("span", "bar");
      bar.style.width = `${r.pct}%`;
      c.append(bar);
      c.append(make("span", "value", fill(ALL_TIME.own, { n: r.own })));
      row.append(c);
      return row;
    };
    if (total.played === 0) box.append(make("p", "at-note", ALL_TIME.none));
    for (const r of levels) box.append(atRow(r, LEVELS[r.id].label));
    if (total.played > 0) box.append(atRow(total, ALL_TIME.total));
    const mates = Object.values(loadDrillRecord(storage).won).reduce((t, n) => t + n, 0);
    const matesNote = make("p", "progress-note", fill(ALL_TIME.mates, { n: mates }));
    matesNote.dataset.row = "mates-won";
    matesNote.dataset.value = String(mates);
    box.append(solved, cleared, matesNote);
  }

  // Copying: the newest games as standard PGN. If the clipboard is refused (or missing), the text is
  // shown, already selected, for the player to copy.
  let copiedTimer = null;
  function hideCopied() {
    clearTimeout(copiedTimer);
    el.copy.dataset.state = "";
    el.root.dataset.copy = "";
    el.copyNote.hidden = true;
    el.copyText.hidden = true;
    el.copyText.value = "";
  }
  async function copy() {
    const text = copyText(loadGames(storage));
    if (!text) return;
    hideCopied();
    try {
      const cb = clipboard();
      if (!cb?.writeText) throw new Error("clipboard");
      await cb.writeText(text);
      if (el.root.hidden) return;
      el.copy.dataset.state = "copied";
      el.copyNote.textContent = COPY_GAMES.copied;
      el.copyNote.hidden = false;
      copiedTimer = setTimeout(() => {
        el.copyNote.hidden = true;
        el.copy.dataset.state = "";
      }, 4000);
    } catch {
      if (el.root.hidden) return;
      el.copy.dataset.state = "fallback";
      el.root.dataset.copy = "fallback";
      el.copyNote.textContent = COPY_GAMES.fallback;
      el.copyNote.hidden = false;
      el.copyText.value = text;
      el.copyText.hidden = false;
      el.copyText.focus();
      el.copyText.select();
    }
  }

  function close() {
    hideCopied();
    el.root.hidden = true;
  }

  el.back.addEventListener("click", () => onBack());
  el.switch.addEventListener("click", () => show(el.switch.dataset.view === "recent" ? "all-time" : "recent"));
  el.copy.addEventListener("click", copy);
  el.colours.addEventListener("click", () => onColours());
  return { open, close };
}
