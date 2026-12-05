import { test, expect } from "@playwright/test";
import { startServer } from "../../scripts/serve.mjs";
import { openGame } from "./helpers.mjs";

test("C13 the second time the game opens, the engine files come from the browser cache", async ({ browser }) => {
  const hits = [];
  const { server, url } = await startServer({ onRequest: (path) => hits.push(path) });
  try {
    const context = await browser.newContext();
    const engineHits = () => hits.filter((p) => p.includes("/vendor/stockfish@19.0.1/"));
    const first = await context.newPage();
    await openGame(first, url);
    expect(engineHits().sort()).toEqual([
      "/vendor/stockfish@19.0.1/stockfish-19-lite-single.js",
      "/vendor/stockfish@19.0.1/stockfish-19-lite-single.wasm",
    ]);
    await first.close();
    const pagesBefore = hits.filter((p) => p === "/").length;
    const second = await context.newPage();
    await openGame(second, url); // the engine starts again and reports ready
    expect(hits.filter((p) => p === "/").length).toBe(pagesBefore + 1); // the page itself was fetched again
    expect(engineHits().length).toBe(2); // but the engine files were not
    await context.close();
  } finally {
    server.close();
  }
});
