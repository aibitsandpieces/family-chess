// Post-deploy check: loads the game at a URL, starts a game, plays one legal move,
// and waits for the computer's legal reply. Phase 2f: it also checks that the deployed service
// worker file is served with no caching (so phones find new versions) and that the home-screen
// manifest loads; then (after the Phase 2f fresh review) that the worker really installs (one cache of
// this game holding every file of the deployed list) and that the game loads again and its engine
// starts with the browser offline. Exits 0 on success, 1 on failure.
// Usage: node scripts/post-deploy-check.mjs https://your-site.example/
import { chromium } from "@playwright/test";
import { Chess } from "../public/vendor/chess.js@1.4.0/dist/esm/chess.js";

const url = process.argv[2];
if (!url) {
  console.error("Usage: node scripts/post-deploy-check.mjs <url>");
  process.exit(2);
}

// The board redraws its squares when it turns or resizes, so wait until the square is drawn.
async function squareBox(page, square) {
  const until = Date.now() + 10_000;
  while (Date.now() < until) {
    const box = await page.locator(`#board rect[data-square=${square}]`).boundingBox({ timeout: 1000 }).catch(() => null);
    if (box) return box;
    await page.waitForTimeout(100);
  }
  throw new Error(`square ${square} not found`);
}

// The deployed worker's list of files (one line per file in its generated block).
function listedFiles(workerText) {
  return (workerText.match(/^ {2}\["[^"\n]+","[0-9a-f]{64}"\],$/gm) ?? []).length;
}

// Waits for the worker to be in charge, counts what it keeps, then goes offline and loads again.
async function offlineCheck(page, expectedFiles) {
  const out = { installed: false, cacheFiles: null, expectedFiles, offlineOk: false };
  // (installed: a worker is in charge; cacheFiles: what its cache holds; offlineOk: loaded again offline)
  out.installed = await page.evaluate(() => Promise.race([
    (async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r, { once: true }));
      return true;
    })(),
    new Promise((r) => setTimeout(() => r(false), 30_000)),
  ]));
  if (!out.installed) return out;
  const caches = await page.evaluate(async () => {
    const names = (await caches.keys()).filter((n) => n.startsWith("family-chess-"));
    return Promise.all(names.map(async (n) => (await (await caches.open(n)).keys()).length));
  });
  out.cacheFiles = caches.length === 1 ? caches[0] : caches;
  if (caches.length !== 1 || caches[0] !== expectedFiles || expectedFiles === 0) return out;
  await page.context().setOffline(true);
  try {
    const response = await page.reload({ waitUntil: "load", timeout: 30_000 });
    await page.locator("body[data-engine=ready]").waitFor({ timeout: 30_000 });
    out.offlineOk = Boolean(response?.fromServiceWorker()); // the page came from the phone's copy
  } catch {
    out.offlineOk = false;
  }
  return out;
}

async function check() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(url, { waitUntil: "load", timeout: 30_000 });
    // the start screen shows no board (Phase 2d), so wait for the board to be drawn, not shown
    await page.locator("#board rect[data-square]").first().waitFor({ state: "attached", timeout: 15_000 });
    await page.locator("body[data-engine=ready]").waitFor({ timeout: 30_000 });
    await page.locator("label:has(input[name=colour][value=white])").click();
    await page.locator("label:has(input[name=level][value=beginner])").click();
    await page.locator("#start").click();
    const before = await page.locator("#board").getAttribute("data-fen");
    for (const square of ["e2", "e4"]) {
      const box = await squareBox(page, square);
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    }
    await page.waitForFunction(() => / w /.test(document.getElementById("board").dataset.fen) && document.getElementById("board").dataset.fen.includes(" 2"), null, { timeout: 15_000 });
    const after = await page.locator("#board").getAttribute("data-fen");
    const chess = new Chess(before);
    chess.move({ from: "e2", to: "e4" });
    const reply = chess.moves({ verbose: true }).find((m) => {
      chess.move(m);
      const same = chess.fen() === after;
      chess.undo();
      return same;
    });
    const sw = await fetch(new URL("sw.js", url), { cache: "no-store" });
    const swCache = sw.headers.get("cache-control") ?? "";
    const swNoCache = sw.ok && /no-store/.test(swCache) && /no-cache/.test(swCache);
    const expectedFiles = sw.ok ? listedFiles(await sw.text()) : 0;
    const manifestResponse = await fetch(new URL("manifest.webmanifest", url), { cache: "no-store" });
    const manifest = manifestResponse.ok ? await manifestResponse.json().catch(() => null) : null;
    const manifestOk = Boolean(manifest?.name && manifest.display === "standalone" && manifest.icons?.length);
    const offline = await offlineCheck(page, expectedFiles);
    return {
      ok: Boolean(reply) && swNoCache && manifestOk && offline.offlineOk, url, playerMove: "e2e4", computerReply: reply ? reply.lan : null, legal: Boolean(reply), fen: after,
      swCacheControl: swCache, swNoCache, manifestOk, ...offline,
    };
  } finally {
    await browser.close();
  }
}

try {
  const result = await check();
  console.log(JSON.stringify(result));
  process.exit(result.ok ? 0 : 1);
} catch (error) {
  console.log(JSON.stringify({ ok: false, url, error: error.message.split("\n")[0] }));
  process.exit(1);
}
