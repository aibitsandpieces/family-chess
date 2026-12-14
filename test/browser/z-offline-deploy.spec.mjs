// Phase 2f, after the fresh review (item 3): the post-deploy check proves the worker really installs
// (one cache of this game holding every file of the deployed list) and that the game loads again from
// it with the browser offline. Run here against the local server, as it would run against Vercel.
import { test, expect } from "@playwright/test";
import { execFile } from "node:child_process";
import { appendFileSync, cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { PUBLIC_DIR, buildServiceWorker } from "../../scripts/build-sw.mjs";
import { ownServer } from "./offline-helpers.mjs";

const run = promisify(execFile);
const check = (url) => run(process.execPath, ["scripts/post-deploy-check.mjs", url], { timeout: 120_000 })
  .then(({ stdout }) => ({ code: 0, result: JSON.parse(stdout.trim().split("\n").at(-1)) }), (error) => ({ code: error.code, result: JSON.parse(error.stdout.trim().split("\n").at(-1)) }));

test("C14 C2 post-deploy check (fresh review 3): the worker installs every listed file and the game loads again offline from it", async () => {
  test.setTimeout(150_000);
  const site = await ownServer();
  try {
    const { code, result } = await check(site.url);
    expect(code).toBe(0);
    expect(result).toMatchObject({ ok: true, legal: true, swNoCache: true, manifestOk: true, installed: true, offlineOk: true });
    expect(result.expectedFiles).toBe(buildServiceWorker().files.length);
    expect(result.cacheFiles).toBe(result.expectedFiles);
  } finally {
    await site.stop();
  }
});

test("C14 C2 post-deploy check (fresh review 3): a site whose worker cannot install (a file that does not match its list) fails the check", async () => {
  test.setTimeout(150_000);
  const broken = mkdtempSync(join(tmpdir(), "family-chess-broken-"));
  cpSync(PUBLIC_DIR, broken, { recursive: true });
  writeFileSync(join(broken, "sw.js"), buildServiceWorker(broken).text);
  appendFileSync(join(broken, "css", "licences.css"), "\n/* changed after the list was made */\n");
  const site = await ownServer({ dir: broken });
  try {
    const { code, result } = await check(site.url);
    expect(code).toBe(1);
    expect(result.ok).toBe(false);
    expect(result.legal).toBe(true); // the game itself still plays online
    expect(result.installed).toBe(false);
    expect(result.offlineOk).toBe(false);
  } finally {
    await site.stop();
    rmSync(broken, { recursive: true, force: true });
  }
});
