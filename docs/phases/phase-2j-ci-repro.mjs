// Phase 2j (Version 11): how CI's failure of review.spec C7 on pull request #11 was reproduced.
//
// CI: after "Try again" and the better move, #review data-try stayed "waiting" (the move was lost).
// The cause: Try again switches the board's input on at once, but the position was set in the
// board's model one task later (a timer), and Chrome handles a press before a waiting timer. CPU
// throttling (4x, 12x) and a busy machine did not reproduce it here, so this makes that one timer
// late instead: a copy of review.spec.mjs whose tests are byte-identical, with an init script that
// adds MS to the page's timers set while a click on Try again is handled. Nothing else changes.
//
// Usage (from the repo root; nothing in the repo is changed, the copy goes in scratch/):
//   node docs/phases/phase-2j-ci-repro.mjs [--at <commit>] [--grep <title>] [--repeat N] [--ms MS] [--port P]
// --at runs the tests and the game of that commit (git archive), for example 9ec5f0e (before the fix).
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const repo = process.cwd();
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const at = arg("at", null);
const grep = arg("grep", "");
const repeat = Number(arg("repeat", "1"));
const ms = Number(arg("ms", "150"));
const port = Number(arg("port", "4173"));

mkdirSync(join(repo, "scratch"), { recursive: true });
const dir = mkdtempSync(join(repo, "scratch", "ci-repro-"));
try {
  if (at) {
    execFileSync("bash", ["-c", `git -C "${repo}" archive ${at} | tar -x -C "${dir}"`]);
    symlinkSync(join(repo, "node_modules"), join(dir, "node_modules"));
  }
  const root = at ? dir : repo;
  const spec = readFileSync(join(root, "test/browser/review.spec.mjs"), "utf8");
  const late = `
test.beforeEach(async ({ page }) => {
  await page.addInitScript((ms) => {
    let inClick = false;
    addEventListener("click", (e) => { if (e.target.closest && e.target.closest("#try-again")) inClick = true; }, true);
    addEventListener("click", () => { inClick = false; }, false);
    const original = window.setTimeout;
    window.setTimeout = function (fn, delay, ...rest) {
      return original.call(this, fn, inClick ? (delay || 0) + ms : delay, ...rest);
    };
  }, ${ms});
});
`;
  mkdirSync(join(dir, "late"), { recursive: true });
  writeFileSync(join(dir, "late", "review-late.spec.mjs"), spec.replaceAll('from "./', `from "${root}/test/browser/`).replaceAll('from "../../', `from "${root}/`).replace('new URL("../fixtures/', `new URL("file://${root}/test/fixtures/`).replace('from "@playwright/test"', `from "${repo}/node_modules/@playwright/test/index.mjs"`) + late);
  writeFileSync(join(dir, "late.config.mjs"), `import { defineConfig } from "${repo}/node_modules/@playwright/test/index.mjs";
import base from "${root}/playwright.config.mjs";
export default defineConfig({ ...base, testDir: "${dir}/late", outputDir: "${dir}/results", projects: [{ name: "late timer" }],
  webServer: { ...base.webServer, cwd: "${root}", env: { PORT: "${port}" }, url: "http://127.0.0.1:${port}/" },
  use: { ...base.use, baseURL: "http://127.0.0.1:${port}/" } });
`);
  console.log(`code: ${at ?? "working tree"}; Try again's timers ${ms} ms late; repeat ${repeat}${grep ? `; -g ${grep}` : ""}`);
  const r = spawnSync("npx", ["playwright", "test", "-c", join(dir, "late.config.mjs"), "--reporter=list", "--workers=1", `--repeat-each=${repeat}`, ...(grep ? ["-g", grep] : [])], { cwd: repo, encoding: "utf8", env: { ...process.env, CI: "" }, maxBuffer: 64 * 1024 * 1024 });
  console.log(`${r.stdout}\n${r.stderr}`.split("\n").filter((l) => /✓|✘|passed|failed|Expected|Received|at .*late\.spec/.test(l)).map((l) => l.replace(dir, "scratch")).join("\n"));
  console.log(`exit code: ${r.status}`);
  process.exitCode = r.status;
} finally {
  rmSync(dir, { recursive: true, force: true });
}
