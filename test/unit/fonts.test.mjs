// Phase 2d criterion 6: the fonts are self-hosted (Fontsource packages, exact-pinned), copied
// unchanged with their OFL licence, small, and listed on the Licences page; the stylesheet asks for
// no font from another site.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { FONTS, fontDir, versionOf } from "../../scripts/vendor.mjs";

const root = new URL("../../", import.meta.url).pathname;
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

test("C6 fonts: the vendored font files match the pinned Fontsource packages exactly, with their OFL licence", () => {
  for (const font of FONTS) {
    assert.equal(versionOf(font.name), pkg.devDependencies[font.name], `${font.name} installed version`);
    const dir = fontDir(font);
    assert.ok(existsSync(dir), `${dir} missing: run npm run vendor`);
    assert.deepEqual(readdirSync(dir).sort(), font.files.map((f) => basename(f)).sort());
    for (const file of font.files) {
      const source = readFileSync(join(root, "node_modules", font.name, file));
      assert.ok(source.equals(readFileSync(join(dir, basename(file)))), `${font.name}/${file} differs`);
    }
    assert.match(readFileSync(join(dir, "LICENSE"), "utf8"), /SIL Open Font License, Version 1\.1/);
    for (const f of readdirSync(dir).filter((n) => n.endsWith(".woff2"))) {
      assert.ok(statSync(join(dir, f)).size < 30_000, `${f} is small`);
    }
  }
});

test("C6 fonts: the stylesheet loads only the vendored woff2 files, never another site", () => {
  const css = readFileSync(join(root, "public", "css", "app.css"), "utf8");
  const urls = [...css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)].map((m) => m[1]);
  const fonts = urls.filter((u) => u.endsWith(".woff2"));
  assert.equal(fonts.length, 4);
  for (const u of urls) {
    assert.ok(!/^(https?:)?\/\//.test(u), `${u} is on another site`);
    assert.ok(existsSync(join(root, "public", "css", u)), `${u} exists`);
  }
  assert.ok(!/@import/.test(css));
});

test("C6 fonts: the Licences page lists both fonts with their licence and source", () => {
  const html = readFileSync(join(root, "public", "licences.html"), "utf8");
  for (const font of FONTS) {
    const id = `licence-${font.folder}`;
    const item = html.slice(html.indexOf(`id="${id}"`), html.indexOf("</li>", html.indexOf(`id="${id}"`)));
    assert.ok(item.length > 50, id);
    assert.match(item, /SIL Open Font Licence 1\.1/);
    assert.match(item, new RegExp(`vendor/${font.folder}@${versionOf(font.name).replace(/\./g, "\\.")}/LICENSE`));
  }
});
