import { defineConfig, devices } from "@playwright/test";

const PORT = 4173;

export default defineConfig({
  testDir: "test/browser",
  timeout: 60_000,
  fullyParallel: false,
  workers: 2,
  retries: 0,
  reporter: [["list"]],
  webServer: {
    command: "node scripts/serve.mjs",
    env: { PORT: String(PORT) },
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: false,
  },
  use: {
    baseURL: `http://127.0.0.1:${PORT}/`,
    ...devices["Desktop Chrome"],
    viewport: { width: 1280, height: 800 },
    // Phase 2f: the game now has a service worker. Every earlier project runs with it blocked, so
    // those tests behave exactly as before (page.route still sees every request, cache.spec counts
    // the same server hits, no install download competes with the timing tests). The "offline app"
    // project below allows it.
    serviceWorkers: "block",
  },
  // Phase 2b: the two lesson timing tests of Phase 2a (a 40-move lesson within 20 seconds) each
  // run on their own, after the other earlier tests, so no other engine competes with them (on a
  // two-CPU runner, running them side by side took them past 20 s). Then the coach's tests, so
  // their engines never compete with those, and last the coach's own timing tests, on their own.
  // No test is changed; only the order.
  projects: [
    { name: "game", testIgnore: [/z-coach-/, /z-offline-/, /review-messy\.spec\.mjs/, /review\.spec\.mjs/] },
    { name: "lesson timing 1", testMatch: /review-messy\.spec\.mjs/, dependencies: ["game"] },
    { name: "lesson timing 2", testMatch: /\/review\.spec\.mjs/, dependencies: ["lesson timing 1"] },
    { name: "coach", testMatch: /z-coach-(?!speed).*\.spec\.mjs/, dependencies: ["lesson timing 2"] },
    { name: "coach timing", testMatch: /z-coach-speed\.spec\.mjs/, dependencies: ["coach"] },
    // Phase 2f: the home-screen app with its service worker (offline, updates, install), last.
    { name: "offline app", testMatch: /z-offline-.*\.spec\.mjs/, dependencies: ["coach timing"], use: { serviceWorkers: "allow" } },
  ],
});
