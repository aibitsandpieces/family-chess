import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

// The game must never use Chess.com's name or its feature names.
export const BANNED = [/chess\s*\.?\s*com/i, /chesscom/i, /puzzle\s+rush/i, /puzzle\s+battle/i, /game\s+review/i];

// The one allowed exception: the copyright notice at the top of the vendored Stockfish.js
// build, which the GPL requires us to keep unchanged. It is never shown in the game.
const STOCKFISH_NOTICE = /^\/\*!\n \* Stockfish\.js 19 \(c\) 2026, Chess\.com, LLC\n/;

const publicDir = new URL("../../public/", import.meta.url).pathname;
const files = (dir) => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? files(join(dir, n)) : [join(dir, n)]));

test("names: no shipped file uses Chess.com's name or its feature names", () => {
  const checked = files(publicDir).filter((f) => !f.endsWith(".wasm"));
  assert.ok(checked.length > 10);
  for (const file of checked) {
    let text = readFileSync(file, "utf8");
    if (file.endsWith("stockfish@19.0.1/stockfish-19-lite-single.js")) {
      assert.match(text, STOCKFISH_NOTICE);
      text = text.replace(STOCKFISH_NOTICE, "");
    }
    for (const pattern of BANNED) assert.ok(!pattern.test(text), `${file} matches ${pattern}`);
  }
});
