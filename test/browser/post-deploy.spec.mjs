import { test, expect } from "@playwright/test";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

test("C14 the post-deploy check loads a URL, starts a game and plays one legal move", async ({ baseURL }) => {
  const { stdout } = await run(process.execPath, ["scripts/post-deploy-check.mjs", baseURL], { timeout: 60_000 });
  const lines = stdout.trim().split("\n");
  const result = JSON.parse(lines.at(-1));
  expect(result.ok).toBe(true);
  expect(result.playerMove).toBe("e2e4");
  expect(result.legal).toBe(true);
});

test("C14 the post-deploy check fails when the site does not work", async () => {
  const failed = await run(process.execPath, ["scripts/post-deploy-check.mjs", "http://127.0.0.1:9/"], { timeout: 60_000 })
    .then(() => false, (error) => error.code === 1);
  expect(failed).toBe(true);
});
