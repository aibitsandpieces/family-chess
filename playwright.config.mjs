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
  },
  // Phase 2b: the coach's timing tests measure how long its check takes after a move, so they run
  // last, on their own, once every other test has finished (no other engine competing for the
  // CPU). Every other test runs as before.
  projects: [
    { name: "game", testIgnore: /z-coach-speed\.spec\.mjs/ },
    { name: "coach timing", testMatch: /z-coach-speed\.spec\.mjs/, dependencies: ["game"] },
  ],
});
