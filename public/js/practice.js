// "Your mistakes" practice (Phase 2c): every lesson moment and every warning shown becomes a card,
// the position before the mistake, and the player finds a better move. Cards come back at 1, 3,
// 7 and 14 days (rules agreed at the Phase 2c clarify gate). No engine and no drawing here,
// except judgeCard, which uses the lesson's Try again rules (review.js).
import { Chess } from "../vendor/chess.js@1.4.0/dist/esm/chess.js";
import { forcesMateInTwo, lineOutcome, uciOf } from "./patterns.js";
import { ANALYSIS, evaluateMove, isMateMove, judgeTry, provedMate, validMoment } from "./review.js";
import { COACH_SETTINGS, validMistake } from "./coach.js";
import { MOMENT, PIECE_NAME, PRACTICE, fill } from "./review-text.js";

export const CARDS_KEY = "family-chess:cards";
// Set once the first-run import has been done (or cards were first saved), kept apart from the cards
// themselves so a thrown-away card store is never filled again from old warnings and lessons.
export const IMPORT_KEY = "family-chess:cards-import";
export const CARDS_VERSION = 1;
export const GAPS = [1, 3, 7, 14]; // days
export const PRACTICE_SETTINGS = {
  sessionCards: 5, // cards in one session
  maxCards: 200, // cards kept, active and cleared together
  gamesKept: 20, // games already turned into cards, remembered so a reload adds nothing again
  // Behind rule (agreed by the overseer after the Phase 2c truth check, 2026-12-06): no card when
  // the better move's saved score still leaves the player this far behind. The same as the
  // coach's behind rule.
  behindCp: COACH_SETTINGS.behindCp,
};

// True when a saved score for the better move leaves the player too far behind for a card.
export const tooFarBehind = (betterScore) => Number.isFinite(betterScore) && betterScore <= -PRACTICE_SETTINGS.behindCp;
const CARD_TYPES = ["unprotected", "capture", "mate"]; // (d) opening moments are not practised

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[0-9a-f]{1,16}$/;
const exactKeys = (o, keys) => o && typeof o === "object" && !Array.isArray(o)
  && Object.keys(o).length === keys.length && keys.every((k) => Object.hasOwn(o, k));
const isInt = (x) => Number.isInteger(x);

// ---- Dates (local calendar days, written YYYY-MM-DD) ----

function dayNumber(date) {
  const [y, m, d] = date.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}

export function addDays(date, days) {
  const t = new Date((dayNumber(date) + days) * 86400000);
  const p = (n) => String(n).padStart(2, "0");
  return `${t.getUTCFullYear()}-${p(t.getUTCMonth() + 1)}-${p(t.getUTCDate())}`;
}

export const daysBetween = (from, to) => dayNumber(to) - dayNumber(from);

export function validDate(s) {
  if (typeof s !== "string" || !ISO_DATE.test(s)) return false;
  return addDays(s, 0) === s;
}

// ---- Cards ----

// A card's key: the position (first four FEN fields) and the move that was played.
export function cardKey(fen, played) {
  return `${fen.split(" ").slice(0, 4).join(" ")}|${played}`;
}

// The plain-code checks every card must pass (agreed after the Phase 2c truth check and fresh
// review): no card when the better move is a promotion to anything but a queen (the board promotes
// to a queen), when a saved score for the better move leaves the player 500 cp or more behind, or
// (mateCheck) when the played move is itself a mate in one or two, proved by plain code. The mate
// check is slow, so it runs only when a card is made and before it is shown, never when cards are
// loaded (after the re-check).
export function keepFacts(m, betterScore = null, { mateCheck = true } = {}) {
  if (m.better.length === 5 && m.better[4] !== "q") return false;
  if (tooFarBehind(betterScore)) return false;
  return !(mateCheck && (isMateMove(m.fenBefore, m.played) || forcesMateInTwo(m.fenBefore, m.played)));
}

export const keepCard = (card, options) => keepFacts(card.m, card.source === "lesson" ? card.m.betterScore : null, options);

// A card from a lesson moment (types a, b and c only), or null.
export function cardFromMoment(moment, today) {
  if (!CARD_TYPES.includes(moment.type) || !keepFacts(moment, moment.betterScore)) return null;
  return { key: cardKey(moment.fenBefore, moment.played), source: "lesson", made: today, due: addDays(today, 1), gap: 1, cleared: false, m: moment };
}

// A card from a warning shown during play (always type a). betterScore: the warning's score for the
// better move, when known (a warning kept since Phase 2b has none saved, so the behind rule cannot
// be applied to it).
export function cardFromWarning(item, today, betterScore = null) {
  if (!keepFacts(item, betterScore)) return null;
  const m = {
    date: item.date, level: item.level, fenBefore: item.fenBefore, played: item.played, better: item.better,
    lostPiece: item.lostPiece, lostSquare: item.lostSquare, takenBack: item.takenBack,
  };
  return { key: cardKey(m.fenBefore, m.played), source: "warning", made: today, due: addDays(today, 1), gap: 1, cleared: false, m };
}

// The card for a warning just shown during play: the warning's facts, as family-chess:mistakes keeps
// them, and its score for the better move for the behind rule.
export function cardFromFinding(finding, level, today) {
  const item = {
    date: today, level, fenBefore: finding.fenBefore, played: finding.played, better: finding.better,
    lostPiece: finding.lostPiece, lostSquare: finding.lostSquare, takenBack: false,
  };
  return cardFromWarning(item, today, finding.betterScore);
}

export const emptyCards = () => ({ version: CARDS_VERSION, cards: [], cleared: 0, games: [] });

// Adds a card unless one with the same key is there. An active card is left alone (except that a
// lesson moment replaces a warning's facts for the same move, keeping the dates); a cleared card
// comes back at the 1-day gap, because the mistake was made again.
export function addCard(store, card) {
  if (!card) return store;
  const at = store.cards.findIndex((c) => c.key === card.key);
  let cards;
  if (at === -1) {
    cards = [...store.cards, card];
  } else {
    const old = store.cards[at];
    let next = old;
    if (old.cleared) next = { ...card, made: old.made };
    else if (old.source === "warning" && card.source === "lesson") next = { ...old, source: "lesson", m: card.m };
    if (next === old) return store;
    cards = store.cards.map((c, i) => (i === at ? next : c));
  }
  return { ...store, cards: trim(cards) };
}

// At most maxCards: the oldest cleared cards go first, then the oldest active ones.
function trim(cards) {
  const list = [...cards];
  while (list.length > PRACTICE_SETTINGS.maxCards) {
    const i = list.findIndex((c) => c.cleared);
    list.splice(i === -1 ? 0 : i, 1);
  }
  return list;
}

// Adds the cards from one game's lesson, once per game.
export function addLessonCards(store, gameId, moments, today) {
  if (store.games.includes(gameId)) return store;
  let next = store;
  for (const m of moments) next = addCard(next, cardFromMoment(m, today));
  return { ...next, games: [...next.games, gameId].slice(-PRACTICE_SETTINGS.gamesKept) };
}

// The cards due today: active, due on or before today; the most overdue first, then the oldest.
export function dueCards(store, today) {
  return store.cards
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => !c.cleared && c.due <= today)
    .sort((x, y) => (x.c.due < y.c.due ? -1 : x.c.due > y.c.due ? 1 : x.i - y.i))
    .map(({ c }) => c);
}

// The cards for one session (at most sessionCards).
export const sessionCards = (store, today) => dueCards(store, today).slice(0, PRACTICE_SETTINGS.sessionCards);

// Records the first answer of a showing. right: the card moves to the next gap (from today), or is
// cleared after the 14-day gap. Wrong: back to the 1-day gap.
export function answerCard(store, key, right, today) {
  const card = store.cards.find((c) => c.key === key);
  if (!card || card.cleared) return store;
  let next;
  let cleared = store.cleared;
  if (!right) {
    next = { ...card, gap: 1, due: addDays(today, 1) };
  } else {
    const at = GAPS.indexOf(card.gap);
    if (at === GAPS.length - 1) {
      next = { ...card, cleared: true };
      cleared += 1;
    } else {
      next = { ...card, gap: GAPS[at + 1], due: addDays(today, GAPS[at + 1]) };
    }
  }
  return { ...store, cleared, cards: store.cards.map((c) => (c.key === key ? next : c)) };
}

// ---- Checking saved cards ----

const CARD_KEYS = ["key", "source", "made", "due", "gap", "cleared", "m"];

function validCard(c) {
  if (!exactKeys(c, CARD_KEYS)) return false;
  if (c.source !== "lesson" && c.source !== "warning") return false;
  if (!validDate(c.made) || !validDate(c.due) || !GAPS.includes(c.gap) || typeof c.cleared !== "boolean") return false;
  if (c.source === "lesson" && !(validMoment(c.m) && CARD_TYPES.includes(c.m.type))) return false;
  if (c.source === "warning" && !validMistake(c.m)) return false;
  return typeof c.key === "string" && c.key === cardKey(c.m.fenBefore, c.m.played);
}

// Removes a card without counting it as cleared (it was dropped by the checks, not learnt).
export function dropCard(store, key) {
  return { ...store, cards: store.cards.filter((c) => c.key !== key) };
}

// The saved cards, card by card: { store, dropped } where store keeps every card that is exactly
// right and passes the checks (the first of any duplicate key), or null when the store itself
// (version, counts, game list) is not right.
export function checkCards(data) {
  if (!exactKeys(data, ["version", "cards", "cleared", "games"]) || data.version !== CARDS_VERSION) return null;
  if (!Array.isArray(data.cards)) return null;
  if (!isInt(data.cleared) || data.cleared < 0 || data.cleared > 1e6) return null;
  if (!Array.isArray(data.games) || data.games.length > PRACTICE_SETTINGS.gamesKept || !data.games.every((g) => typeof g === "string" && ID.test(g))) return null;
  const seen = new Set();
  const cards = [];
  for (const c of data.cards) {
    if (cards.length >= PRACTICE_SETTINGS.maxCards) break;
    let ok = false;
    try {
      ok = validCard(c) && keepCard(c, { mateCheck: false }) && !seen.has(c.key);
    } catch {
      ok = false;
    }
    if (!ok) continue;
    seen.add(c.key);
    cards.push(c);
  }
  return { store: { ...data, cards }, dropped: data.cards.length - cards.length };
}

// The saved cards, or null if the data is not exactly right.
export function validCards(data) {
  if (!exactKeys(data, ["version", "cards", "cleared", "games"]) || data.version !== CARDS_VERSION) return null;
  if (!Array.isArray(data.cards) || data.cards.length > PRACTICE_SETTINGS.maxCards || !data.cards.every(validCard)) return null;
  if (new Set(data.cards.map((c) => c.key)).size !== data.cards.length) return null;
  if (!isInt(data.cleared) || data.cleared < 0 || data.cleared > 1e6) return null;
  if (!Array.isArray(data.games) || data.games.length > PRACTICE_SETTINGS.gamesKept || !data.games.every((g) => typeof g === "string" && ID.test(g))) return null;
  return data;
}

// ---- Judging a try ----

// The moment the lesson's judge needs for a card. A warning card has no saved score for the
// better move, so it gets one from a fresh search of that move (agreed at the clarify gate).
async function momentFor(card, engine) {
  if (card.source === "lesson") return card.m;
  const e = await evaluateMove(engine, card.m.fenBefore, card.m.better, [], ANALYSIS.tryMovetimeMs);
  const c = new Chess(card.m.fenBefore).turn();
  return { type: "unprotected", fenBefore: card.m.fenBefore, played: card.m.played, better: card.m.better, betterScore: e.score, betterOutcome: lineOutcome(card.m.fenBefore, e.pv, c) };
}

// Before a card is shown: { drop, moment }. drop is true when the card fails the plain-code checks,
// or when a warning card's fresh search of the better move shows the player 500 cp or more behind
// (then the card is removed quietly and nothing is said). moment is what the judge needs, or null
// when it could not be worked out (then the judge says "unchecked" for anything but the better move).
// Phase 2e: a mate card is also dropped when plain code does not prove its better move (provedMate),
// since its words say so (checked here, when it is shown, as agreed at the clarify gate).
export async function prepareCard({ engine, card, engineOk = true }) {
  if (!keepCard(card)) return { drop: true, moment: null };
  if (card.source === "lesson" && card.m.type === "mate" && !provedMate(card.m)) return { drop: true, moment: null };
  if (card.source === "lesson") return { drop: false, moment: card.m };
  if (!engineOk) return { drop: false, moment: null };
  try {
    const moment = await momentFor(card, engine);
    return { drop: tooFarBehind(moment.betterScore), moment };
  } catch {
    return { drop: false, moment: null };
  }
}

// "right", "wrong" or "unchecked" (the engine could not be asked, so nothing is said either way).
// The played move is always refused. Without the engine only the better move itself (or a mate,
// proved by plain code, on a mate card) is accepted.
export async function judgeCard({ engine, card, uci, engineOk = true, moment = null }) {
  const fen = card.m.fenBefore;
  const legal = new Chess(fen).moves({ verbose: true }).map(uciOf);
  if (!legal.includes(uci) || uci === card.m.played) return "wrong";
  if (uci === card.m.better) return "right";
  if (card.source === "lesson" && card.m.type === "mate" && isMateMove(fen, uci)) return "right";
  if (!engineOk) return "unchecked";
  try {
    const m = moment ?? (await momentFor(card, engine));
    if (tooFarBehind(m.betterScore)) return "unchecked"; // never judged against a lost position
    return (await judgeTry({ engine, moment: m, uci })) ? "right" : "wrong";
  } catch {
    return "unchecked";
  }
}

// ---- Words (all from review-text.js) ----

const pieceAt = (fen, square) => new Chess(fen).get(square)?.type;

// The first sentence: what was played.
export function playedSentence(card) {
  const m = card.m;
  return fill(MOMENT.played, { playedPiece: PIECE_NAME[pieceAt(m.fenBefore, m.played.slice(0, 2))], playedFrom: m.played.slice(0, 2), playedTo: m.played.slice(2, 4) });
}

// The explanation shown after the answer.
export function explanation(card, momentSentences) {
  if (card.source === "lesson") return momentSentences(card.m).join(" ");
  const m = card.m;
  return [
    playedSentence(card),
    fill(PRACTICE.warningExplain, {
      lostPiece: PIECE_NAME[m.lostPiece], lostSquare: m.lostSquare,
      betterPiece: PIECE_NAME[pieceAt(m.fenBefore, m.better.slice(0, 2))], betterFrom: m.better.slice(0, 2), betterTo: m.better.slice(2, 4),
    }),
  ].join(" ");
}
