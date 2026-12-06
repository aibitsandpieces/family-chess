import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { VENDORED, vendorDir, versionOf, wanted } from "../../scripts/vendor.mjs";

const root = new URL("../../", import.meta.url).pathname;
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

function filesUnder(dir) {
  if (statSync(dir).isFile()) return [dir];
  return readdirSync(dir).flatMap((name) => filesUnder(join(dir, name)));
}

test("vendor: dependencies are pinned to exact versions", () => {
  for (const [name, version] of Object.entries(pkg.devDependencies)) {
    assert.match(version, /^\d+\.\d+\.\d+$/, `${name} must be an exact version`);
  }
});

test("vendor: chess.js and cm-chessboard in public/vendor match the pinned npm packages exactly", () => {
  for (const { name, files } of VENDORED) {
    assert.equal(versionOf(name), pkg.devDependencies[name], `${name} installed version`);
    const target = vendorDir(name);
    assert.ok(existsSync(target), `${target} missing: run npm run vendor`);
    const expected = files.flatMap((f) => filesUnder(join(root, "node_modules", name, f))).filter(wanted);
    const actual = filesUnder(target);
    assert.equal(actual.length, expected.length, `${name}: file count`);
    for (const source of expected) {
      const rel = relative(join(root, "node_modules", name), source);
      assert.ok(readFileSync(source).equals(readFileSync(join(target, rel))), `${name}/${rel} differs`);
    }
  }
});

// Stockfish is vendored by hand from the npm tarball stockfish@19.0.1
// (shasum c557a1b9f075a67f38e01332c6db7472d8df744e). See CLAUDE.md for how to update it.
const STOCKFISH = {
  "stockfish-19-lite-single.js": "ccb130d7ff29408531c47d859a49f91d59d4f482d05a53eb1a3231a4f624c91a",
  "stockfish-19-lite-single.wasm": "ee4f115bdb2d32cadf96cada104a05b5ec257d7ad6f57582190b49bc71f096de",
  "Copying.txt": "0b383d5a63da644f628d99c33976ea6487ed89aaa59f0b3257992deac1171e6b",
};

test("vendor: the Stockfish files match their recorded SHA-256 checksums", () => {
  const dir = join(root, "public", "vendor", "stockfish@19.0.1");
  for (const [file, sha] of Object.entries(STOCKFISH)) {
    const actual = createHash("sha256").update(readFileSync(join(dir, file))).digest("hex");
    assert.equal(actual, sha, file);
  }
});

test("vendor: every third-party part keeps its licence file beside it", () => {
  const vendor = join(root, "public", "vendor");
  assert.ok(existsSync(join(vendor, "chess.js@1.4.0", "LICENSE")));
  assert.ok(existsSync(join(vendor, "cm-chessboard@8.15.8", "LICENSE")));
  assert.match(readFileSync(join(vendor, "stockfish@19.0.1", "Copying.txt"), "utf8"), /GNU GENERAL PUBLIC LICENSE\s+Version 3/);
  assert.match(readFileSync(join(root, "public", "data", "openings-LICENCE.txt"), "utf8"), /CC0/);
  // Phase 2d (agreed at the clarify gate): the two self-hosted font folders are vendored too.
  assert.deepEqual(readdirSync(vendor).sort(), ["chess.js@1.4.0", "cm-chessboard@8.15.8", "fraunces@5.3.1", "inter@5.3.1", "stockfish@19.0.1"]);
});

test("vendor: Chessground is not used", () => {
  const all = filesUnder(join(root, "public")).filter((f) => /\.(js|html|css)$/.test(f));
  for (const f of all) assert.ok(!/chessground/i.test(readFileSync(f, "utf8")), f);
  assert.ok(!Object.keys(pkg.devDependencies).some((n) => /chessground/i.test(n)));
});
