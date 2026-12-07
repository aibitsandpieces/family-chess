// Phase 2d criteria 7 and 8: every new word comes from the templates file (review-text.js), in the
// house style, with no Chess.com names; the checklist's words never judge a move; the new code and
// page hold no words of their own and set text with textContent only; text colours on the design's
// colours have a contrast of at least 4.5:1.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { A11Y, BOARD_BARS, CHECKLIST, HOME, TABS } from "../../public/js/review-text.js";
import { factLines } from "../../public/js/checklist-screen.js";
import { attackedPieces, captures, checkingMoves, theirMove, threats } from "../../public/js/checklist.js";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";

// The same banned names as names.test.mjs and names-2c.test.mjs.
const BANNED = [/chess\s*\.?\s*com/i, /chesscom/i, /puzzle\s+rush/i, /puzzle\s+battle/i, /game\s+review/i, /daily\s+puzzle/i, /\binsights?\b/i];
const pub = (p) => readFileSync(new URL(`../../public/${p}`, import.meta.url), "utf8");
function allStrings(value, out = []) {
  if (typeof value === "string") out.push(value);
  else if (value && typeof value === "object") for (const v of Object.values(value)) allStrings(v, out);
  return out;
}
const strings = allStrings({ TABS, HOME, BOARD_BARS, A11Y, CHECKLIST });
const NEW_CODE = ["js/checklist.js", "js/checklist-screen.js", "js/highlights.js", "js/material.js"];

test("C7 look templates: house style: no em dashes, UK spelling, short plain sentences, no banned names, no streaks or timers", () => {
  assert.ok(strings.length >= 80);
  for (const s of strings) {
    assert.ok(!s.includes("—") && !s.includes("–"), `dash in: ${s}`);
    assert.ok(!/\bcolor|\bcenter|\bfavorite|\banalyz|\brealiz|\bdefense\b|\bpracticing\b/i.test(s), `US spelling in: ${s}`);
    for (const pattern of BANNED) assert.ok(!pattern.test(s), `banned name in: ${s}`);
    for (const sentence of s.split(/(?<=[.!?:])\s+/)) assert.ok(sentence.split(/\s+/).length <= 25, `long sentence: ${sentence}`);
    assert.ok(!/\bstreak|\bin a row\b|\btimer\b|\bhurry\b/i.test(s), `streak or timer in: ${s}`);
  }
  // the owner's checklist, in its fixed order
  assert.deepEqual(Object.values(CHECKLIST.labels), ["Their move", "Attacked", "Checks", "Captures", "Threats", "Safe?"]);
  assert.equal(CHECKLIST.questions.attacked, "Which of my pieces are attacked?");
  assert.equal(CHECKLIST.facts.threatsIntro, "Moves where the piece you move attacks a piece it did not attack before:");
  assert.equal(HOME.greeting, "Hello");
});

test("C4 C7 checklist words: the facts never judge a move or present silence as safety", () => {
  for (const s of allStrings(CHECKLIST.facts)) {
    assert.ok(!/\b(best|better|worse|should|must|good|bad|great|mistake|danger|dangerous|safe|blunder|winning|mate|checkmate)\b/i.test(s), `verdict in: ${s}`);
  }
  for (const s of [CHECKLIST.facts.noneAttacked, CHECKLIST.facts.noChecks, CHECKLIST.facts.noCaptures, CHECKLIST.facts.noThreats]) {
    assert.ok(!/safe|fine|nothing wrong|all clear/i.test(s), s);
  }
  // the sentences made for real positions (one where a check is mate) hold no verdict either
  const positions = [
    { fen: "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1", last: null, colour: "white" },
    { fen: "4k3/4n3/2p5/3N4/8/8/8/4RK2 w - - 0 1", last: null, colour: "white" },
    { fen: "r6k/1P6/8/8/8/8/8/K7 w - - 0 1", last: null, colour: "white" },
  ];
  const before = new Chess("8/3pk3/8/4P3/8/8/8/4K3 b - - 0 1");
  const ep = before.move("d5");
  positions.push({ fen: ep.after, last: ep, colour: "white" });
  for (const p of positions) {
    const lines = [
      ...factLines("move", theirMove(p.fen, p.last)), ...factLines("attacked", attackedPieces(p.fen, p.colour)),
      ...factLines("checks", checkingMoves(p.fen)), ...factLines("captures", captures(p.fen)), ...factLines("threats", threats(p.fen)),
    ];
    assert.ok(lines.length >= 5);
    for (const l of lines) {
      assert.ok(!/\{|\}|undefined|null|NaN/.test(l), `unfilled: ${l}`);
      assert.ok(!/\b(best|better|should|mate|checkmate|safe|danger)\b/i.test(l), `verdict in: ${l}`);
    }
  }
  assert.deepEqual(factLines("checks", checkingMoves(positions[0].fen)), ["Your rook from d1 to d8 gives check."]);
  assert.deepEqual(factLines("captures", captures(positions[3].fen)), ["Your pawn on e5 can take the pawn on d5 by moving to d6 (en passant). The square d6 is defended by 1 piece."]);
  assert.deepEqual(factLines("attacked", attackedPieces(positions[1].fen, "white")), ["Your knight on d5 is attacked by 1 piece and defended by no pieces."]);
});

test("C7 look templates: the new code and page hold no words of their own", () => {
  for (const file of NEW_CODE) {
    const code = pub(file).replace(/^\s*(import|\/\/|\*).*$/gm, "");
    const literals = code.match(/(["'`])(?:\\.|(?!\1)[^\\\n])*\1/g) ?? [];
    const wordy = literals.filter((l) => /[A-Za-z]{2,}\s+[A-Za-z]{2,}/.test(l));
    assert.deepEqual(wordy, [], `${file} has text that belongs in review-text.js`);
  }
  const html = pub("index.html");
  const ids = [
    "home-greeting", "head-title", "head-note", "computer-name", "computer-level", "computer-taken", "player-name", "player-taken",
    "checklist-open-label", "hint-label", "more-label", "more-close", "tab-play-label", "tab-practise-label", "tab-puzzles-label", "tab-progress-label",
    "last-game-result", "last-game-see", "hub-label", "hub-text", "hub-note", "hub-practise", "practice-offer-count", "mates-title",
    "checklist-steps", "checklist-question", "checklist-think", "checklist-facts", "checklist-show-me", "checklist-prev", "checklist-next",
    "game-back", "checklist-close", "practice-back", "puzzles-back", "mates-back", "progress-back", "lesson-exit",
  ];
  for (const id of ids) {
    const m = html.match(new RegExp(`<[a-z0-9]+ [^>]*id="${id}"[^>]*>([^<]*)<`));
    assert.ok(m, id);
    assert.equal(m[1].trim(), "", `#${id} starts empty and is filled from the templates`);
  }
  // no aria-label is written in the page: they are all set from the templates
  assert.ok(!/aria-label="(?!Chess board|Game"|Lesson"|Practice"|Puzzles"|Checkmate practice"|Progress")/.test(html), "aria-labels come from review-text.js");
  const app = pub("js/app.js");
  for (const s of strings.filter((t) => t.length > 12)) assert.ok(!app.includes(s), `app.js repeats a template: ${s}`);
});

test("C7 look screens: text is set with textContent, never as HTML", () => {
  for (const file of [...NEW_CODE, "js/app.js"]) {
    const code = pub(file);
    assert.ok(!/\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML|document\.write|createContextualFragment/.test(code), `${file} writes HTML`);
  }
});

// ---- Contrast (criterion 8) ----

function luminance(hex) {
  const n = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

test("C8 contrast: every text colour on the background it is used on is at least 4.5:1", () => {
  const css = readFileSync(new URL("../../public/css/app.css", import.meta.url), "utf8");
  const v = Object.fromEntries([...css.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));
  // the design's colours, as the stylesheet defines them
  assert.deepEqual([v.bg, v.card, v.ink, v.muted, v.green, v["green-dark"], v["green-pale"], v.grey, v.gold, v["gold-pale"], v.red],
    ["#f4efe6", "#ffffff", "#2b2a26", "#6b6458", "#2f6b4f", "#1f4a37", "#dcebe2", "#ebe3d4", "#f2c14e", "#fff4dd", "#b5452a"]);
  const pairs = [
    ["ink on the background", v.ink, v.bg], ["muted text on the background", v.muted, v.bg], ["ink on a card", v.ink, v.card],
    ["muted text on a card", v.muted, v.card], ["green headings on a card", v.green, v.card], ["green text on the background", v.green, v.bg],
    ["white on green buttons", "#ffffff", v.green], ["ink on grey buttons", v.ink, v.grey], ["dark green on pale green", v["green-dark"], v["green-pale"]],
    ["green on pale green (+N)", v.green, v["green-pale"]], ["ink on pale gold", v.ink, v["gold-pale"]], ["gold card text", v["gold-ink"], v["gold-pale"]],
    ["badge text on gold", "#3d2a00", v.gold], ["warning red on a card", v.red, v.card], ["warning red on the background", v.red, v.bg],
    ["step labels on their grey", "#5f584d", v.step], ["muted tab labels on white", v.muted, v.card],
    ["computer avatar icon", "#5b4f3e", v["border-2"]], ["coordinates on their halo", "#2b2a26", "#f6efe0"],
  ];
  for (const [name, fg, bg] of pairs) {
    assert.ok(fg && bg, name);
    assert.ok(contrast(fg, bg) >= 4.5, `${name}: ${fg} on ${bg} is ${contrast(fg, bg).toFixed(2)}:1`);
  }
  // the stylesheet uses these exact colours for the board coordinates and the step labels
  for (const literal of ["#2b2a26", "#5f584d", "#3d2a00", "#5b4f3e"]) assert.ok(css.includes(literal), literal);
  // N2 (after the Phase 2d fresh review): the coordinates are drawn on a light halo, so they keep
  // 4.5:1 on every square, plain or marked (the last move, check, the checklist's lit squares)
  const coord = css.slice(css.indexOf(".cm-chessboard.default .coordinates .coordinate.white"), css.indexOf("}", css.indexOf(".cm-chessboard.default .coordinates .coordinate.white")));
  assert.match(coord, /\.coordinate\.black/);
  assert.match(coord, /fill: #2b2a26/);
  assert.match(coord, /stroke: #f6efe0/);
  assert.match(coord, /paint-order: stroke fill/);
  const blend = (rgba, under) => {
    const [r, g, b, a] = rgba;
    const u = [1, 3, 5].map((i) => parseInt(under.slice(i, i + 2), 16));
    return `#${[r, g, b].map((c, i) => Math.round(a * c + (1 - a) * u[i]).toString(16).padStart(2, "0")).join("")}`;
  };
  const marks = [...css.matchAll(/\.fc-(last|moved|check|lit) \{ fill: rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/g)].map((m) => [+m[2], +m[3], +m[4], +m[5]]);
  assert.equal(marks.length, 4);
  // without the halo some marked squares would fall below 4.5:1, which is why it is there
  const lowest = Math.min(...marks.flatMap((m) => ["#efe5cf", "#b08a62"].map((sq) => contrast("#2b2a26", blend(m, sq)))));
  assert.ok(lowest < 4.5);
  assert.ok(contrast("#2b2a26", "#f6efe0") >= 4.5);
});
