// Phase 2f: draws the home-screen icons from their SVG sources in assets/icons/ with the Playwright
// Chromium the tests already use (no other tool), and writes the PNGs to public/icons/.
// It also writes assets/icons/made-from.json with each SVG's SHA-256, so a test can tell when an SVG
// was changed without the PNGs being made again.
// Run with: npm run icons
import { chromium } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SOURCES = join(root, "assets", "icons");

// Each PNG: its source SVG, its size in pixels and its file name in public/icons/.
export const ICONS = [
  { svg: "icon.svg", size: 192, png: "icon-192.png" },
  { svg: "icon.svg", size: 512, png: "icon-512.png" },
  { svg: "icon-maskable.svg", size: 192, png: "icon-maskable-192.png" },
  { svg: "icon-maskable.svg", size: 512, png: "icon-maskable-512.png" },
];

export const sha256 = (data) => createHash("sha256").update(data).digest("hex");

async function build() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ deviceScaleFactor: 1 });
    for (const { svg, size, png } of ICONS) {
      const data = readFileSync(join(SOURCES, svg)).toString("base64");
      await page.setViewportSize({ width: size, height: size });
      await page.setContent(`<html><body style="margin:0;background:transparent"><img id="i" width="${size}" height="${size}" style="display:block" src="data:image/svg+xml;base64,${data}"></body></html>`);
      await page.locator("#i").evaluate((img) => img.decode());
      await page.screenshot({ path: join(root, "public", "icons", png), clip: { x: 0, y: 0, width: size, height: size }, omitBackground: true });
      console.log(`made public/icons/${png} from assets/icons/${svg}`);
    }
  } finally {
    await browser.close();
  }
  const made = {};
  for (const svg of [...new Set(ICONS.map((i) => i.svg))]) made[svg] = sha256(readFileSync(join(SOURCES, svg)));
  writeFileSync(join(SOURCES, "made-from.json"), `${JSON.stringify(made, null, 2)}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await build();
