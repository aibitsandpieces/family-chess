// Phase 2g criteria 3 and 4 (plain code and the stylesheet): the board's size comes from the screen
// size only (no dvh, lvh or bare vh sizing anywhere: headless Chromium cannot simulate Chrome's address
// bar, so this is checked here, and in the browser by changing what the page's boxes would follow);
// the board colours are saved as versioned JSON with anything unknown meaning Warm; the stylesheet's
// squares match; the coordinates keep 4.5:1 on every square of every board and every mark (their
// halo); and every mark is at least as clear on Blue and Green as on Warm.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BOARD_COLOURS, BOARD_KEY, COLOUR_IDS, DEFAULT_COLOUR, loadBoardColour, saveBoardColour, validBoardChoice } from "../../public/js/board-colours.js";
import { BOARD_COLOURS as WORDS } from "../../public/js/review-text.js";
import { contrast } from "./look-text.test.mjs";

const css = readFileSync(new URL("../../public/css/app.css", import.meta.url), "utf8");
const markersCss = readFileSync(new URL("../../public/vendor/cm-chessboard@8.15.8/assets/extensions/markers/markers.css", import.meta.url), "utf8");
const arrowsCss = readFileSync(new URL("../../public/vendor/cm-chessboard@8.15.8/assets/extensions/arrows/arrows.css", import.meta.url), "utf8");
const noComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, "");

function memoryStorage(initial = {}) {
  const m = new Map(Object.entries(initial));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}

// ---- Criterion 3 ----

test("C3 board size: the stylesheet sizes nothing by dvh, lvh or a bare vh; the board's side uses only the screen's width and its small height (svh)", () => {
  const code = noComments(css);
  assert.ok(!/\d(dvh|lvh|dvw|lvw)\b/.test(code), "no dynamic or large viewport units");
  // the only vh is the fallback for browsers without svh, replaced where svh is known
  const vh = [...code.matchAll(/\d+vh\b/g)].map((m) => m[0]);
  assert.deepEqual(vh, ["100vh"]);
  assert.match(code, /--vh: 100vh;/);
  assert.match(code, /@supports \(height: 100svh\) \{ :root \{ --vh: 100svh; \} \}/);
  assert.match(code, /\.layout \{\s*height: var\(--vh\);/);
  // the board's side, one column and wide screens
  const boards = [...code.matchAll(/--board: (min\([\s\S]*?\));/g)].map((m) => m[1]);
  assert.equal(boards.length, 2);
  for (const b of boards) {
    const units = [...b.matchAll(/\d+(?:\.\d+)?([a-z%]+)/g)].map((m) => m[1]);
    for (const u of units) assert.ok(["vw", "px"].includes(u), `${u} in ${b}`);
    assert.ok(!/%|cq|em\b/.test(b), b);
    for (const v of b.match(/var\(--[a-z-]+/g)) assert.ok(["var(--pad-x", "var(--vh", "var(--pad-y", "var(--head-h", "var(--strip", "var(--gap", "var(--panel-min", "var(--tabs-l"].includes(v), v);
  }
  // the board and its area take that size and never flex
  assert.match(code, /\.board-area \{\s*flex: none;\s*height: var\(--board\);/);
  assert.match(code, /\.board \{\s*width: var\(--board\);\s*height: var\(--board\);\s*flex: none;/);
  assert.ok(!/container-type|cqw|cqh/.test(code), "the board does not follow its container");
});

// ---- Criterion 4 ----

test("C4 board colours: Warm, Blue and Green with the agreed colours; Warm is the default", () => {
  assert.deepEqual(COLOUR_IDS, ["warm", "blue", "green"]);
  assert.deepEqual(BOARD_COLOURS, {
    warm: { light: "#efe5cf", dark: "#b08a62" },
    blue: { light: "#f3f7ff", dark: "#8fb3e8" },
    green: { light: "#d9e4dd", dark: "#5f8f86" },
  });
  assert.equal(DEFAULT_COLOUR, "warm");
  assert.deepEqual(Object.keys(WORDS.names), COLOUR_IDS);
});

test("C4 board colours: the choice is kept as version 1; anything missing, corrupt or unknown means Warm and is removed", () => {
  const s = memoryStorage();
  assert.equal(loadBoardColour(s), "warm");
  assert.equal(s.m.size, 0, "nothing is written by reading");
  saveBoardColour(s, "blue");
  assert.equal(s.getItem(BOARD_KEY), '{"version":1,"colour":"blue"}');
  assert.equal(loadBoardColour(s), "blue");
  saveBoardColour(s, "purple");
  assert.equal(loadBoardColour(s), "blue", "an unknown colour is never saved");
  for (const bad of ["{", "null", "[]", '"green"', '{"version":2,"colour":"green"}', '{"version":1,"colour":"purple"}', '{"version":1,"colour":"green","x":1}',
    '{"version":1}', '{"version":"1","colour":"green"}', '{"version":1,"colour":"constructor"}', '{"version":1,"colour":"__proto__"}']) {
    const b = memoryStorage({ [BOARD_KEY]: bad });
    assert.equal(loadBoardColour(b), "warm", bad);
    assert.equal(b.getItem(BOARD_KEY), null, `${bad} is removed`);
  }
  assert.equal(validBoardChoice({ version: 1, colour: "green" }).colour, "green");
});

const rule = (selector) => {
  const at = css.indexOf(selector);
  assert.ok(at >= 0, selector);
  return css.slice(at, css.indexOf("}", at));
};

test("C4 board colours: the stylesheet colours only the squares, with the same values, for each choice", () => {
  assert.match(rule(".cm-chessboard.default .board .square.white { fill:"), /fill: #efe5cf/);
  assert.match(rule(".cm-chessboard.default .board .square.black { fill:"), /fill: #b08a62/);
  for (const id of ["blue", "green"]) {
    assert.match(rule(`body[data-board-colour="${id}"] .cm-chessboard.default .board .square.white`), new RegExp(`fill: ${BOARD_COLOURS[id].light}`));
    assert.match(rule(`body[data-board-colour="${id}"] .cm-chessboard.default .board .square.black`), new RegExp(`fill: ${BOARD_COLOURS[id].dark}`));
  }
  // nothing else follows the board colour: every rule that names it is about the board's squares or marks
  for (const m of noComments(css).matchAll(/([^{}]*data-board-colour[^{}]*)\{/g)) {
    assert.match(m[1], /cm-chessboard|fc-/, m[1].trim());
  }
  // the coordinates' rule is the same for every board (no board colour changes it)
  assert.ok(!/data-board-colour[^{]*coordinate/.test(css));
});

test("C4 board colours: the coordinates keep 4.5:1 on every square of every board, plain or marked (they are drawn on their own light halo)", () => {
  const coord = rule(".cm-chessboard.default .coordinates .coordinate.white");
  assert.match(coord, /fill: #2b2a26/);
  assert.match(coord, /stroke: #f6efe0/);
  assert.match(coord, /paint-order: stroke fill/);
  assert.ok(contrast("#2b2a26", "#f6efe0") >= 4.5);
  // and the coordinates' ink against each square, for the record (the halo is what keeps 4.5:1 on Green's dark square)
  for (const id of COLOUR_IDS) assert.ok(contrast("#2b2a26", BOARD_COLOURS[id].light) >= 4.5, id);
});

// ---- Every mark, on every square, at least as clear as on Warm ----

function lab(hex) {
  const n = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  const y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}
// CIE76 colour difference
export const deltaE = (a, b) => {
  const p = lab(a);
  const q = lab(b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
};
const blend = ([r, g, b, a], under) => {
  const u = [1, 3, 5].map((i) => parseInt(under.slice(i, i + 2), 16));
  return `#${[r, g, b].map((c, i) => Math.round(a * c + (1 - a) * u[i]).toString(16).padStart(2, "0")).join("")}`;
};
const NAMED = { black: [0, 0, 0], red: [255, 0, 0], green: [0, 128, 0], blue: [0, 0, 255], orange: [255, 165, 0] };

// A mark's colour as [r, g, b, alpha] on the board colour given, read from the stylesheets.
function markColour(mark, board) {
  const scoped = (sel) => {
    const own = noComments(css);
    const re = new RegExp(`body(?::is\\([^)]*\\))?\\[?[^{]*${board}[^{]*${sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[^{]*\\{([^}]*)\\}`);
    const m = board === "warm" ? null : re.exec(own);
    return m ? m[1] : null;
  };
  if (mark.startsWith("fc-")) {
    const base = new RegExp(`^\\.${mark} \\{ (?:fill: none; )?(fill|stroke): rgba\\((\\d+), (\\d+), (\\d+), ([\\d.]+)\\)`, "m").exec(css);
    const over = scoped(`.${mark}`);
    const v = over ? /rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/.exec(over) : null;
    const src = v ? [v[1], v[2], v[3], v[4]] : [base[2], base[3], base[4], base[5]];
    return src.map(Number);
  }
  // cm-chessboard's markers and arrows: a named colour and an opacity in the vendored stylesheet,
  // with this game's stronger opacity where it sets one
  const [file, selector, prop] = {
    "marker-circle-primary": [markersCss, ".marker.marker-circle-primary {", "stroke"],
    "marker-circle-danger": [markersCss, ".marker.marker-circle-danger {", "stroke"],
    "marker-square": [markersCss, ".marker.marker-square {", "fill"],
    "arrow-danger": [arrowsCss, ".arrow-danger .arrow-line {", "stroke"],
    "arrow-success": [arrowsCss, ".arrow-success .arrow-line {", "stroke"],
    "arrow-info": [arrowsCss, ".arrow-info .arrow-line {", "stroke"],
  }[mark];
  const at = file.indexOf(selector);
  const body = file.slice(at, file.indexOf("}", at));
  const name = new RegExp(`${prop}: (\\w+)`).exec(body)[1];
  let opacity = Number(/opacity: ([\d.]+)/.exec(body)[1]);
  const over = scoped(selector.replace(" {", "").replace(/^\.marker/, ".markers .marker"));
  if (over) opacity = Number(/opacity: ([\d.]+)/.exec(over)[1]);
  return [...NAMED[name], opacity];
}

const MARKS = ["fc-last", "fc-moved", "fc-check", "fc-lit", "fc-dot", "fc-ring", "marker-circle-primary", "marker-circle-danger", "marker-square", "arrow-danger", "arrow-success", "arrow-info"];

test("C4 board colours: every mark (last move, legal moves, check, lit squares, the coach's circles, the puzzles' squares, the lesson's arrows) is at least as clear on Blue and Green as on Warm, on both squares", () => {
  const table = [];
  for (const mark of MARKS) {
    const warm = markColour(mark, "warm");
    const floor = Math.min(...["light", "dark"].map((sq) => deltaE(blend(warm, BOARD_COLOURS.warm[sq]), BOARD_COLOURS.warm[sq])));
    for (const board of ["blue", "green"]) {
      const c = markColour(mark, board);
      for (const sq of ["light", "dark"]) {
        const d = deltaE(blend(c, BOARD_COLOURS[board][sq]), BOARD_COLOURS[board][sq]);
        table.push(`${mark} ${board} ${sq} ${d.toFixed(1)} (Warm ${floor.toFixed(1)})`);
        assert.ok(d >= floor, `${mark} on ${board}'s ${sq} square: ${d.toFixed(1)} < Warm's ${floor.toFixed(1)}`);
      }
    }
  }
  assert.equal(table.length, MARKS.length * 4);
});

test("C4 board colours: a mark is made stronger only on the board that needs it (Warm keeps every mark as it was)", () => {
  // Warm: the Phase 2d marks, unchanged
  assert.match(css, /\.fc-dot \{ fill: rgba\(40, 60, 40, 0\.35\); \}/);
  assert.match(css, /\.fc-ring \{ fill: none; stroke: rgba\(40, 60, 40, 0\.35\); \}/);
  // with the vendored opacity these would fall below Warm on the board named, so they are overridden there only
  const weaker = (mark, board) => {
    const base = markColour(mark, "warm");
    const floor = Math.min(...["light", "dark"].map((sq) => deltaE(blend(base, BOARD_COLOURS.warm[sq]), BOARD_COLOURS.warm[sq])));
    return ["light", "dark"].some((sq) => deltaE(blend(base, BOARD_COLOURS[board][sq]), BOARD_COLOURS[board][sq]) < floor);
  };
  for (const mark of MARKS) {
    for (const board of ["blue", "green"]) {
      const changed = JSON.stringify(markColour(mark, board)) !== JSON.stringify(markColour(mark, "warm"));
      assert.equal(changed, weaker(mark, board), `${mark} on ${board}: changed only if needed`);
    }
  }
});
