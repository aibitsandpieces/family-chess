// Phase 2f: pictures for the report (not a test). Run from the repo root:
//   node docs/phases/phase-2f-screens.mjs
// Saves in docs/phases/phase-2f-screens/: the icon at 512 px, the maskable icon under a circle mask
// (as many Android launchers show it), and the start screen with "A new version is ready." on a
// phone (390x844) and on a wide screen (1280x800). For the last two it serves public/ and then a
// temporary copy with one marker, as test/browser/z-offline-update.spec.mjs does.
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { startServer } from "../../scripts/serve.mjs";
import { PUBLIC_DIR, buildServiceWorker } from "../../scripts/build-sw.mjs";

const OUT = new URL("./phase-2f-screens/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
copyFileSync(join(PUBLIC_DIR, "icons", "icon-512.png"), join(OUT, "01-icon-512.png"));

const b = mkdtempSync(join(tmpdir(), "family-chess-b-"));
cpSync(PUBLIC_DIR, b, { recursive: true });
writeFileSync(join(b, "index.html"), readFileSync(join(b, "index.html"), "utf8").replace("<head>", '<head>\n  <meta name="test-version" content="B">'));
writeFileSync(join(b, "sw.js"), buildServiceWorker(b).text);
let dir = PUBLIC_DIR;
const { server, url } = await startServer({ dir: () => dir });
const browser = await chromium.launch();
try {
  const icon = await browser.newPage({ viewport: { width: 512, height: 512 } });
  const data = readFileSync(join(PUBLIC_DIR, "icons", "icon-maskable-512.png")).toString("base64");
  await icon.setContent(`<body style="margin:0;background:#ffffff"><img src="data:image/png;base64,${data}" style="display:block;width:512px;height:512px;clip-path:circle(50%)"></body>`);
  await icon.screenshot({ path: join(OUT, "02-maskable-icon-under-a-circle.png") });

  for (const [name, viewport] of [["03-start-screen-update-phone", { width: 390, height: 844 }], ["04-start-screen-update-wide", { width: 1280, height: 800 }]]) {
    dir = PUBLIC_DIR;
    const context = await browser.newContext({ viewport, timezoneId: "Europe/London" });
    const page = await context.newPage();
    await page.goto(url);
    await page.locator("body[data-engine=ready]").waitFor({ timeout: 20_000 });
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r, { once: true }));
    });
    dir = b;
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    await page.locator("#update-offer:not([hidden])").waitFor({ timeout: 30_000 });
    await page.screenshot({ path: join(OUT, `${name}.png`) });
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
  rmSync(b, { recursive: true, force: true });
}
console.log(`saved in ${OUT}`);
