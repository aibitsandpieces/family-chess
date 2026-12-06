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
  // Phase 2b: the coach's tests run only after every earlier test has finished, so their engines
  // never compete with the earlier phases' timing tests (such as the lesson's 20 second limit).
  // The coach's timing tests then run last, on their own.
  projects: [
    { name: "game", testIgnore: /z-coach-/ },
    { name: "coach", testMatch: /z-coach-(?!speed).*\.spec\.mjs/, dependencies: ["game"] },
    { name: "coach timing", testMatch: /z-coach-speed\.spec\.mjs/, dependencies: ["coach"] },
  ],
});
