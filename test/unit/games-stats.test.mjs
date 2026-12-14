// Phase 2g criteria 6, 6b and 6c (plain code): the last finished games kept for copying, as standard
// PGN that chess.js loads back to the same final positions, newest first; and the all-time numbers
// per level and in total, a resignation counted as a loss, filled from the history the first time and
// rebuilt from it when corrupt, each game counted once.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { Game, START_FEN } from "../../public/js/game.js";
import { GAMES_KEY, GAMES_SETTINGS, addFinishedGame, checkGames, copyText, emptyGames, entryFor, gamePgn, validEntry, validGames } from "../../public/js/games.js";
import { STATS_KEY, addStatsGame, checkStats, emptyStats, loadStats, saveStats, statsFromHistory, statsRows, validStats } from "../../public/js/stats.js";
import { loadGames, saveGames } from "../../public/js/storage.js";
import { ALL_TIME, COPY_GAMES } from "../../public/js/review-text.js";

function memoryStorage(initial = {}) {
  const m = new Map(Object.entries(initial));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}

const FOOLS = ["f2f3", "e7e5", "g2g4", "d8h4"]; // the player (white) is mated
const SCHOLARS = ["e2e4", "e7e5", "d1h5", "b8c6", "f1c4", "g8f6", "h5f7"]; // the player (white) mates
const PROMOTE = ["a2a4", "b7b5", "a4b5", "a7a6", "b5a6", "c8b7", "a6b7", "g8f6", "b7a8q"]; // capture and promotion

let n = 0;
const entry = (moves, over = {}) => ({ id: (0x500 + n++).toString(16), date: "2026-12-14", level: "beginner", colour: "white", result: "win", resigned: false, startFen: START_FEN, moves, ...over });
const finalFen = (e) => {
  const c = new Chess(e.startFen);
  for (const u of e.moves) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  return c.fen();
};

test("C6b copy: each game is standard PGN (the seven tags, the level, You and Computer) that chess.js loads back to the same final position", () => {
  const games = [
    entry(SCHOLARS),
    entry(FOOLS, { result: "loss", level: "club" }),
    entry(["e2e4", "e7e5"], { colour: "black", result: "loss", resigned: true, level: "learner" }),
    entry(PROMOTE, { result: "draw", level: "improver" }),
    entry(["e8d7", "e2e4"], { startFen: "4k3/8/8/8/8/8/4P3/4K3 b - - 0 40", colour: "black", result: "draw" }),
  ];
  for (const g of games) {
    const text = gamePgn(g);
    const c = new Chess();
    c.loadPgn(text);
    assert.equal(c.fen(), finalFen(g), text);
    const h = c.getHeaders();
    assert.equal(h.Event, COPY_GAMES.event);
    assert.equal(h.Date, "2026.12.14");
    assert.deepEqual([h.White, h.Black], g.colour === "white" ? ["You", "Computer"] : ["Computer", "You"]);
    assert.equal(h.Level, { beginner: "Beginner", learner: "Learner", improver: "Improver", club: "Club" }[g.level]);
    const result = g.result === "draw" ? "1/2-1/2" : (g.result === "win") === (g.colour === "white") ? "1-0" : "0-1";
    assert.equal(h.Result, result);
    assert.ok(text.trimEnd().endsWith(result));
    assert.equal(text.includes("[FEN "), g.startFen !== START_FEN);
    assert.equal(text.includes(`{${COPY_GAMES.resigned}}`), g.resigned);
    assert.ok(!/[^\x20-\x7e\n]/.test(text), "plain text");
    for (const line of text.split("\n")) assert.ok(line.length <= 80, line);
  }
  assert.match(gamePgn(games[0]), /\n\n1\. e4 e5 2\. Qh5 Nc6 3\. Bc4 Nf6 4\. Qxf7# 1-0\n$/);
  assert.match(gamePgn(games[4]), /\n\n40\.\.\. Kd7 41\. e4 1\/2-1\/2\n$/);
});

test("C6b copy: the newest five, newest first, one blank line between them; the store keeps the newest twenty", () => {
  let store = emptyGames();
  const added = [];
  for (let i = 0; i < 25; i++) {
    const e = entry(i % 2 ? SCHOLARS : FOOLS, { result: i % 2 ? "win" : "loss", date: `2026-12-${String(i + 1).padStart(2, "0")}` });
    added.push(e);
    store = addFinishedGame(store, e);
    store = addFinishedGame(store, e); // once only
  }
  assert.equal(GAMES_SETTINGS.keep, 20);
  assert.equal(GAMES_SETTINGS.copy, 5);
  assert.deepEqual(store.games.map((g) => g.id), added.slice(-20).map((g) => g.id));
  const text = copyText(store);
  const parts = text.split(/\n(?=\[Event )/);
  assert.equal(parts.length, 5);
  assert.deepEqual(parts.map((p) => /\[Date "([^"]+)"\]/.exec(p)[1]), ["2026.12.25", "2026.12.24", "2026.12.23", "2026.12.22", "2026.12.21"]);
  for (let i = 0; i < 5; i++) {
    const c = new Chess();
    c.loadPgn(parts[i]);
    assert.equal(c.fen(), finalFen(added[24 - i]));
  }
  assert.equal(copyText(emptyGames()), "");
  const two = addFinishedGame(addFinishedGame(emptyGames(), added[0]), added[1]);
  assert.equal(copyText(two).split(/\n(?=\[Event )/).length, 2);
});

test("C6b copy: the store is version 1, checked field by field (every move replayed); anything wrong is thrown away", () => {
  const good = { version: 1, games: [entry(SCHOLARS)] };
  assert.ok(validGames(good));
  const bad = [
    { ...good, version: 2 },
    { version: 1, games: [{ ...entry(SCHOLARS), extra: 1 }] },
    { version: 1, games: [entry(["e2e5"])] },
    { version: 1, games: [entry(["e2e4", "e2e4"])] },
    { version: 1, games: [entry([])] },
    { version: 1, games: [entry(SCHOLARS, { level: "expert" })] },
    { version: 1, games: [entry(SCHOLARS, { colour: "red" })] },
    { version: 1, games: [entry(SCHOLARS, { result: "won" })] },
    { version: 1, games: [entry(SCHOLARS, { resigned: true })] },
    { version: 1, games: [entry(SCHOLARS, { date: "2026-02-30" })] },
    { version: 1, games: [entry(SCHOLARS, { startFen: "nonsense" })] },
    { version: 1, games: [entry(SCHOLARS, { id: "XYZ" })] },
    { version: 1, games: [good.games[0], good.games[0]] },
    { version: 1, games: Array.from({ length: 21 }, () => entry(SCHOLARS)) },
  ];
  for (const b of bad) assert.equal(validGames(b), null, JSON.stringify(b).slice(0, 120));
  const s = memoryStorage({ [GAMES_KEY]: "{oops" });
  assert.deepEqual(loadGames(s), emptyGames());
  assert.equal(s.getItem(GAMES_KEY), null);
  saveGames(s, good);
  assert.deepEqual(loadGames(s), good);
});

test("C6b copy: a finished game's entry has its history entry's id and date, and the game's own moves", () => {
  const game = new Game({ colour: "white", level: "improver", moves: FOOLS });
  const e = entryFor(game, "abc", "2026-12-14", "loss");
  assert.deepEqual(e, { id: "abc", date: "2026-12-14", level: "improver", colour: "white", result: "loss", resigned: false, startFen: START_FEN, moves: FOOLS });
  e.moves.push("x");
  assert.equal(game.moves.length, 4, "a copy of the moves");
});

// ---- The all-time numbers ----

let h = 0;
const hist = (over) => ({ id: (0x900 + h++).toString(16), date: "2026-12-01", level: "beginner", result: "win", onYourOwn: true, coach: true, playerMoves: 20, counts: null, ...over });

test("C6c all time: per level and in total, played, won, drawn, lost (a resignation is a loss), the win percentage and games on your own", () => {
  let stats = emptyStats();
  const records = [
    hist({ result: "win" }), hist({ result: "win", onYourOwn: false }), hist({ result: "loss" }), // a resignation is recorded as a loss
    hist({ result: "draw" }), hist({ level: "club", result: "loss", onYourOwn: false }), hist({ level: "club", result: "win" }),
    hist({ level: "learner", result: "draw" }),
  ];
  for (const r of records) stats = addStatsGame(stats, r);
  assert.ok(validStats(stats));
  const { levels, total } = statsRows(stats);
  assert.deepEqual(levels.map((l) => l.id), ["beginner", "learner", "club"], "levels in order, only those played");
  assert.deepEqual(levels[0], { id: "beginner", played: 4, won: 2, drawn: 1, lost: 1, own: 3, pct: 50 });
  assert.deepEqual(levels[1], { id: "learner", played: 1, won: 0, drawn: 1, lost: 0, own: 1, pct: 0 });
  assert.deepEqual(levels[2], { id: "club", played: 2, won: 1, drawn: 0, lost: 1, own: 1, pct: 50 });
  assert.deepEqual(total, { id: "total", played: 7, won: 3, drawn: 2, lost: 2, own: 5, pct: 43 });
  assert.deepEqual(statsRows(emptyStats()).levels, []);
  assert.equal(statsRows(emptyStats()).total.played, 0);
  // the words
  assert.equal(ALL_TIME.played.replace("{n}", 4).replace("{win}", 2).replace("{draw}", 1).replace("{loss}", 1), "4 games: won 2, drew 1, lost 1");
});

test("C6c all time: filled the first time from the history (saved only when there is something); each game counted once; a corrupt store is rebuilt from the history", () => {
  const history = { version: 1, games: [hist({}), hist({ result: "loss" }), hist({ level: "club", result: "draw", onYourOwn: false })] };
  const empty = memoryStorage();
  assert.deepEqual(loadStats(empty, { version: 1, games: [] }), emptyStats());
  assert.equal(empty.getItem(STATS_KEY), null, "nothing written for an empty history");
  const s = memoryStorage();
  const first = loadStats(s, history);
  assert.deepEqual(first, statsFromHistory(history));
  assert.deepEqual(JSON.parse(s.getItem(STATS_KEY)), first, "kept from now on");
  // later games are added once; the history no longer decides
  saveStats(s, addStatsGame(first, hist({ level: "club", result: "win" })));
  const later = loadStats(s, { version: 1, games: [] });
  assert.equal(statsRows(later).total.played, 4);
  // corrupt or unknown: thrown away and rebuilt from the history
  for (const bad of ["{", "null", '{"version":2,"levels":{}}', JSON.stringify({ ...first, extra: 1 }),
    JSON.stringify({ version: 1, levels: { ...first.levels, beginner: { won: -1, drawn: 0, lost: 0, own: 0 } } }),
    JSON.stringify({ version: 1, levels: { ...first.levels, beginner: { won: 1, drawn: 0, lost: 0, own: 2 } } }),
    JSON.stringify({ version: 1, levels: { ...first.levels, beginner: { won: 1.5, drawn: 0, lost: 0, own: 0 } } }),
    JSON.stringify({ version: 1, levels: [] }), JSON.stringify({ version: 1, levels: { ...first.levels, club: null } })]) {
    const c = memoryStorage({ [STATS_KEY]: bad });
    assert.deepEqual(loadStats(c, history), statsFromHistory(history), bad);
    assert.deepEqual(JSON.parse(c.getItem(STATS_KEY)), statsFromHistory(history));
  }
  // unknown levels or results are not counted
  assert.deepEqual(addStatsGame(emptyStats(), { level: "expert", result: "win", onYourOwn: true }), emptyStats());
  assert.deepEqual(addStatsGame(emptyStats(), { level: "club", result: "won", onYourOwn: true }), emptyStats());
});

test("C6c all time: no time played, no streaks or days in a row are recorded or shown", () => {
  const code = ["js/stats.js", "js/progress-screen.js"].map((f) => readFileSync(new URL(`../../public/${f}`, import.meta.url), "utf8")).join("\n");
  assert.ok(!/streak|in a row|duration|elapsed|minutes/i.test(code.replace(/^\s*\/\/.*$/gm, "")));
  assert.ok(!/streak|in a row|time played|minutes/i.test(JSON.stringify(ALL_TIME)));
  assert.deepEqual(Object.keys(emptyStats().levels.beginner), ["won", "drawn", "lost", "own"]);
});

// ---- After the Phase 2g fresh review ----

test("F2 all time: a store from a version with fewer levels keeps its numbers, the missing levels start at zero; an unknown level drops only its own entry", () => {
  const three = { version: 1, levels: { beginner: { won: 5, drawn: 1, lost: 4, own: 7 }, improver: { won: 2, drawn: 0, lost: 3, own: 1 }, club: { won: 0, drawn: 0, lost: 2, own: 2 } } };
  const s = memoryStorage({ [STATS_KEY]: JSON.stringify(three) });
  const history = { version: 1, games: [hist({}), hist({})] }; // not used: the store is kept
  const stats = loadStats(s, history);
  assert.deepEqual(stats.levels.beginner, three.levels.beginner);
  assert.deepEqual(stats.levels.improver, three.levels.improver);
  assert.deepEqual(stats.levels.club, three.levels.club);
  assert.deepEqual(stats.levels.learner, { won: 0, drawn: 0, lost: 0, own: 0 });
  assert.deepEqual(Object.keys(stats.levels), ["beginner", "learner", "improver", "club"]);
  assert.deepEqual(JSON.parse(s.getItem(STATS_KEY)), stats, "written back with every level");
  assert.equal(statsRows(stats).total.played, 17);
  // a level this version does not know: only that entry goes
  const future = { version: 1, levels: { ...three.levels, expert: { won: 9, drawn: 9, lost: 9, own: 9 } } };
  const f = checkStats(future);
  assert.ok(f && f.changed);
  assert.ok(!Object.hasOwn(f.stats.levels, "expert"));
  assert.deepEqual(f.stats.levels.beginner, three.levels.beginner);
  // even a broken entry for an unknown level costs nothing else
  assert.deepEqual(checkStats({ version: 1, levels: { ...three.levels, expert: "nonsense" } }).stats.levels.club, three.levels.club);
  // a store already whole is kept as it is
  assert.equal(validStats(emptyStats()) !== null, true);
  assert.equal(checkStats(emptyStats()).changed, false);
});

const fen = (moves) => {
  const c = new Chess();
  for (const u of moves) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  return c;
};

test("F2 copy: a bad saved game (an unknown level, an illegal move, a result that does not fit) is dropped on its own; the others are kept", () => {
  const good = [entry(SCHOLARS), entry(FOOLS, { result: "loss" }), entry(["e2e4"], { resigned: true, result: "loss" })];
  const bad = [entry(SCHOLARS, { level: "expert" }), entry(["e2e5"], { resigned: true, result: "loss" }), entry(SCHOLARS, { result: "draw" })];
  const store = { version: 1, games: [good[0], bad[0], good[1], bad[1], bad[2], good[2], good[0]] };
  const checked = checkGames(store);
  assert.deepEqual(checked.store.games.map((g) => g.id), good.map((g) => g.id), "the bad ones and a repeated id go, in order");
  assert.equal(checked.dropped, 4);
  const s = memoryStorage({ [GAMES_KEY]: JSON.stringify(store) });
  assert.deepEqual(loadGames(s).games.map((g) => g.id), good.map((g) => g.id));
  assert.deepEqual(JSON.parse(s.getItem(GAMES_KEY)).games.map((g) => g.id), good.map((g) => g.id), "written back without them");
  // a store of the wrong shape is still thrown away
  assert.equal(checkGames({ version: 2, games: [] }), null);
  assert.equal(checkGames({ version: 1, games: {} }), null);
});

test("F6 copy: the saved result must fit the final position where it can be decided (checkmate, stalemate, the draw rules); a resignation is accepted as saved", () => {
  // checkmate: who moved last won
  assert.ok(validEntry(entry(SCHOLARS, { result: "win" })));
  assert.ok(!validEntry(entry(SCHOLARS, { result: "loss" })));
  assert.ok(!validEntry(entry(SCHOLARS, { result: "draw" })));
  assert.ok(validEntry(entry(FOOLS, { result: "loss" })));
  assert.ok(!validEntry(entry(FOOLS, { result: "win" })));
  // the player black, mated by white
  assert.ok(validEntry(entry(SCHOLARS, { colour: "black", result: "loss" })));
  assert.ok(!validEntry(entry(SCHOLARS, { colour: "black", result: "win" })));
  // stalemate and too little material are draws
  const stale = { startFen: "k7/8/1Q6/8/8/8/8/K7 w - - 0 1", moves: ["b6c7"] };
  assert.ok(new Chess(stale.startFen).move({ from: "b6", to: "c7" }) && fen([]));
  assert.ok(validEntry(entry(stale.moves, { startFen: stale.startFen, result: "draw" })));
  assert.ok(!validEntry(entry(stale.moves, { startFen: stale.startFen, result: "win" })));
  const bare = { startFen: "k7/8/8/8/8/8/1q6/K7 w - - 0 1", moves: ["a1b2"] };
  assert.ok(validEntry(entry(bare.moves, { startFen: bare.startFen, result: "draw" })));
  // threefold repetition
  const rep = ["g1f3", "g8f6", "f3g1", "f6g8", "g1f3", "g8f6", "f3g1", "f6g8"];
  assert.ok(fen(rep).isThreefoldRepetition());
  assert.ok(validEntry(entry(rep, { result: "draw" })));
  assert.ok(!validEntry(entry(rep, { result: "loss" })));
  // a game not over on the board ended only by resigning
  assert.ok(!validEntry(entry(["e2e4", "e7e5"], { result: "win" })));
  assert.ok(!validEntry(entry(["e2e4", "e7e5"], { result: "draw" })));
  assert.ok(validEntry(entry(["e2e4", "e7e5"], { result: "loss", resigned: true })));
});
