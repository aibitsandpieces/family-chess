// Helpers for the Phase 2f browser tests (the "offline app" project, where service workers are
// allowed). Each test runs its own copy of the local server, so it can count every request that
// reaches it, stop it to take the network away, or switch it to another version of the game.
// Nothing is added to the game: the tests ask the browser's own service worker interface.
import { expect } from "@playwright/test";
import { startServer } from "../../scripts/serve.mjs";

// Starts a server for one test. hits lists every path asked of it.
export async function ownServer(options = {}) {
  const hits = [];
  const { server, url } = await startServer({ ...options, onRequest: (path) => hits.push(path) });
  let stopped = false;
  return {
    url,
    hits,
    // Stops it for good: open connections are cut and no new ones are accepted.
    stop: async () => {
      if (stopped) return;
      stopped = true;
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

// Waits until the page is looked after by an active service worker whose install (every file
// checked and kept) has finished.
export async function workerInCharge(page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve) => navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true }));
    }
  });
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), { timeout: 30_000 }).toBe(true);
}

// The cache names this site keeps.
export const cacheNames = (page) => page.evaluate(() => caches.keys());

// Every key in localStorage with its exact text.
export const storageSnapshot = (page) => page.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])));

// Watches a context for any request to another site and any Content Security Policy violation.
export function watchContext(context, url) {
  const outside = [];
  const violations = [];
  const origin = new URL(url).origin;
  context.on("request", (r) => {
    const u = r.url();
    if (!u.startsWith("data:") && !u.startsWith("blob:") && new URL(u).origin !== origin) outside.push(u);
  });
  context.on("page", (page) => {
    page.on("console", (m) => m.text().startsWith("CSP:") && violations.push(m.text()));
  });
  return { outside, violations };
}

// Makes every page of the context report a policy violation on its console (see watchContext).
export async function reportViolations(context) {
  await context.addInitScript(() => document.addEventListener("securitypolicyviolation", (e) => console.error(`CSP: ${e.violatedDirective} ${e.blockedURI}`)));
}
