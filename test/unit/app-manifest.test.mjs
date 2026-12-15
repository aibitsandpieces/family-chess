// Phase 2f criteria 1 and 6: the manifest is complete for installing the game as a home-screen app,
// its words come from the templates file, and the icons are our own, drawn from the committed SVGs
// and the right sizes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { APP, BOARD_BARS, UPDATE } from "../../public/js/review-text.js";
// The same banned names as names.test.mjs and names-2c.test.mjs.
const BANNED = [/chess\s*\.?\s*com/i, /chesscom/i, /puzzle\s+rush/i, /puzzle\s+battle/i, /game\s+review/i, /daily\s+puzzle/i, /\binsights?\b/i];
import { readPng } from "./png.mjs";

const repo = (p) => new URL(`../../${p}`, import.meta.url);
const manifest = JSON.parse(readFileSync(repo("public/manifest.webmanifest"), "utf8"));
const index = readFileSync(repo("public/index.html"), "utf8");
const icon = (src) => readPng(readFileSync(repo(`public/${src}`)));
const LOOK = { background: "#f4efe6", cream: [0xf4, 0xef, 0xe6] };
const near = (a, b, d = 6) => b.every((v, i) => Math.abs(a[i] - v) <= d);

test("C1 manifest: name, short name, start address, standalone display, portrait, the look's colours", () => {
  assert.equal(manifest.name, "Family chess");
  assert.equal(manifest.short_name, "Family chess");
  assert.ok(manifest.short_name.length <= 12, "short enough to fit under the icon");
  assert.equal(manifest.id, "./");
  assert.equal(manifest.start_url, "./");
  assert.equal(manifest.scope, "./");
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.orientation, "portrait");
  assert.equal(manifest.background_color, LOOK.background);
  assert.equal(manifest.theme_color, LOOK.background);
  assert.equal(manifest.lang, "en-GB");
});

test("C1 manifest: icons of 192 and 512 px for any use and for masking, each a PNG that exists at that size", () => {
  const want = [["192x192", "any"], ["512x512", "any"], ["192x192", "maskable"], ["512x512", "maskable"]];
  for (const [sizes, purpose] of want) {
    const found = manifest.icons.find((i) => i.sizes === sizes && i.purpose === purpose);
    assert.ok(found, `${sizes} ${purpose}`);
    assert.equal(found.type, "image/png");
    assert.ok(existsSync(repo(`public/${found.src}`)), found.src);
    const png = icon(found.src);
    assert.equal(`${png.width}x${png.height}`, sizes, found.src);
  }
  assert.equal(manifest.icons.length, want.length);
});

test("C1 manifest: the page links it (with cookies, for a preview behind a sign-in), the bar colour matches, and the tab icon is ours", () => {
  assert.match(index, /<link rel="manifest" href="manifest\.webmanifest" crossorigin="use-credentials">/);
  assert.match(index, new RegExp(`<meta name="theme-color" content="${manifest.theme_color}">`));
  assert.match(index, /<link rel="icon" href="icons\/icon-192\.png" type="image\/png">/);
});

test("C1 manifest (fresh review nit 6): the Licences page has the same tab icon", () => {
  const licences = readFileSync(repo("public/licences.html"), "utf8");
  assert.match(licences, /<link rel="icon" href="icons\/icon-192\.png" type="image\/png">/);
});

test("C6 manifest words: they are the templates file's APP words, which match the game's title, in the house style", () => {
  assert.equal(manifest.name, APP.name);
  assert.equal(manifest.short_name, APP.shortName);
  assert.equal(manifest.description, APP.description);
  assert.equal(APP.name, BOARD_BARS.title);
  for (const s of [...Object.values(APP), ...Object.values(UPDATE)]) {
    assert.ok(!s.includes("—") && !s.includes("–"), `dash in: ${s}`);
    assert.ok(!/\bcolor|\bcenter|\banalyz|\bdefense\b/i.test(s), `US spelling in: ${s}`);
    for (const pattern of BANNED) assert.ok(!pattern.test(s), `banned name in: ${s}`);
    assert.ok(!/offline|internet|network|download/i.test(s), `nothing is said about the network: ${s}`);
  }
  assert.equal(UPDATE.ready, "A new version is ready.");
  assert.equal(UPDATE.use, "Use it now");
});

// Phase 2h (agreed test edit, 2026-12-15): the icon is now the knight drawn as a pair with the
// solitaire icon (felt green with a soft light, the knight with a soft shadow), so the sources may use
// a gradient and a shadow filter, as family-solitaire's test allows, referring only to their own ids.
const ALLOWED_TAGS = ["svg", "rect", "g", "path", "circle", "defs", "radialGradient", "linearGradient", "stop", "filter", "feGaussianBlur", "feOffset", "feDropShadow", "feMerge", "feMergeNode"];

test("C6 icons: drawn from the committed SVGs (made-from.json matches them), shapes of our own, referring only to their own gradient and filter", () => {
  const made = JSON.parse(readFileSync(repo("assets/icons/made-from.json"), "utf8"));
  assert.deepEqual(Object.keys(made).sort(), ["icon-maskable.svg", "icon.svg"]);
  for (const [svg, hash] of Object.entries(made)) {
    const text = readFileSync(repo(`assets/icons/${svg}`), "utf8");
    assert.equal(createHash("sha256").update(text).digest("hex"), hash, `${svg} changed: run npm run icons`);
    const tags = [...text.matchAll(/<([a-zA-Z]+)/g)].map((m) => m[1]);
    assert.deepEqual([...new Set(tags)].filter((t) => !ALLOWED_TAGS.includes(t)), [], `${svg} uses only allowed shapes`);
    assert.ok(!/href|<image|<text/.test(text), `${svg} has no picture, link or text`);
    const ids = new Set([...text.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
    for (const [, ref] of text.matchAll(/url\(([^)]*)\)/g)) assert.ok(/^#/.test(ref) && ids.has(ref.slice(1)), `${svg}: url(${ref}) is one of its own ids`);
    assert.match(text, /<radialGradient id="felt"/, "the felt green with a soft light");
    assert.match(text, /stop-color="#2a7339"/);
    assert.match(text, /fill="#f4efe6"/, "the cream knight");
  }
});

// felt: green stronger than red and blue (the gradient and the knight's shadow on it)
const isFelt = ([r, g, b]) => g > r && g > b + 8;

test("C6 icons: cream knight on the felt green; the maskable icon is full-bleed and keeps the knight inside the central safe zone", () => {
  for (const size of [192, 512]) {
    const any = icon(`icons/icon-${size}.png`);
    const at = (fx, fy) => any.pixel(Math.round(size * fx), Math.round(size * fy));
    assert.equal(any.pixel(0, 0)[3], 0, "rounded corners are clear");
    assert.ok(near(at(0.5, 0.6), LOOK.cream), "the knight's body is cream");
    assert.ok(near(at(0.5, 0.84), LOOK.cream), "its base is cream");
    assert.ok(isFelt(at(0.12, 0.5)) && isFelt(at(0.5, 0.08)) && isFelt(at(0.88, 0.5)), "the felt around it");
    const mask = icon(`icons/icon-maskable-${size}.png`);
    assert.ok(isFelt(mask.pixel(0, 0)) && isFelt(mask.pixel(size - 1, size - 1)), "the felt reaches the corners");
    assert.ok(near(mask.pixel(size / 2, Math.round(size * 0.6)), LOOK.cream), "the knight in the middle is cream");
    let outside = 0;
    let drawn = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const p = mask.pixel(x, y);
        assert.equal(p[3], 255, `opaque at ${x},${y}`);
        if (!isFelt(p)) {
          drawn++;
          if (Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) > size * 0.4) outside++;
        }
      }
    }
    assert.equal(outside, 0, `the knight inside the safe zone (${size})`);
    assert.ok(drawn > size * size * 0.08, `the knight is there (${drawn})`);
  }
});
