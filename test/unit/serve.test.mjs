import { test } from "node:test";
import assert from "node:assert/strict";
import { headerRules, headersFor, startServer } from "../../scripts/serve.mjs";

test("C13 serve: engine files get long-lived immutable caching; the page does not", () => {
  const rules = headerRules();
  assert.match(headersFor("/vendor/stockfish@19.0.1/stockfish-19-lite-single.wasm", rules)["Cache-Control"], /max-age=31536000.*immutable/);
  assert.equal(headersFor("/index.html", rules)["Cache-Control"], undefined);
  assert.match(headersFor("/index.html", rules)["Content-Security-Policy"], /default-src 'self'/);
});

test("serve: serves the game, the wasm type, and nothing outside public/", async () => {
  const { server, url } = await startServer();
  try {
    const page = await fetch(url);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /<div id="board"/);
    const wasm = await fetch(new URL("vendor/stockfish@19.0.1/stockfish-19-lite-single.wasm", url));
    assert.equal(wasm.headers.get("content-type"), "application/wasm");
    for (const path of ["/../package.json", "/%2e%2e/package.json", "/..%2fpackage.json", "/nope.html"]) {
      const r = await fetch(url.replace(/\/$/, "") + path);
      assert.equal(r.status, 404, path);
    }
  } finally {
    server.close();
  }
});
