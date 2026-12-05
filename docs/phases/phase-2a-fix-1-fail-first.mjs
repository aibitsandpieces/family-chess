// Phase 2a fix round 1 fail-first evidence: the new wide-font layout tests.
//
// 1. "before": the code as it was at 184ee6e (before the fix), with the new test file copied in.
//    The lesson tests at 360x640 must fail, as the CI run did on the ubuntu runner.
// 2. Mutations of the fixed code, each in a throwaway copy (git archive HEAD); nothing broken is
//    committed.
// 3. "after": the fixed code, unchanged. Every test must pass.
// Usage (from the repo root): node docs/phases/phase-2a-fix-1-fail-first.mjs
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const repo = process.cwd();
const SPEC = "test/browser/layout-fonts.spec.mjs";
const lesson = (font, size) => `C15 with ${font}, the lesson screen fits with the storage note showing at ${size}`;
const CASES = [
  { id: "before", what: "The code before the fix (184ee6e), with the new tests", commit: "184ee6e", edits: [],
    mustFail: [lesson("a wide font", "360x640"), lesson("a very wide font", "360x640")] },
  { id: "X1", what: "The lesson panel no longer fits the room left (flex and scroll rules removed)", commit: "HEAD",
    edits: [{ find: /\/\* On the lesson screen the panel takes exactly[\s\S]*?overflow-y: auto; }\n/, replace: "" }],
    mustFail: [lesson("a very wide font", "360x640")] },
  { id: "X2", what: "The lesson text box hides what does not fit instead of scrolling", commit: "HEAD",
    edits: [{ find: "min-height: calc(3 * 1.3em); overflow-y: auto; }", replace: "min-height: calc(3 * 1.3em); overflow-y: hidden; }" }],
    mustFail: [lesson("a very wide font", "360x640")] },
  { id: "after", what: "The fixed code, unchanged", commit: "HEAD", edits: [], mustFail: [] },
];

function copyOf(c) {
  const dir = mkdtempSync(join(tmpdir(), `fix1-${c.id}-`));
  execFileSync("bash", ["-c", `git -C "${repo}" archive ${c.commit} | tar -x -C "${dir}"`]);
  symlinkSync(join(repo, "node_modules"), join(dir, "node_modules"));
  copyFileSync(join(repo, SPEC), join(dir, SPEC));
  const css = join(dir, "public/css/app.css");
  for (const e of c.edits) {
    const text = readFileSync(css, "utf8");
    const count = typeof e.find === "string" ? text.split(e.find).length - 1 : (text.match(new RegExp(e.find.source, "g")) ?? []).length;
    if (count !== 1) throw new Error(`${c.id}: expected the text once in app.css, found it ${count} times`);
    writeFileSync(css, text.replace(e.find, e.replace));
  }
  return dir;
}

let bad = 0;
for (const c of CASES) {
  const dir = copyOf(c);
  const r = spawnSync("npx", ["playwright", "test", SPEC, "--reporter=list"], { cwd: dir, encoding: "utf8", env: { ...process.env, CI: "" } });
  rmSync(dir, { recursive: true, force: true });
  const out = `${r.stdout}\n${r.stderr}`;
  const failed = new Set([...out.matchAll(/✘\s+\d+\s+.*?›\s+(.*?)\s+\(\d/g)].map((m) => m[1].trim()));
  const ok = c.mustFail.length === 0 ? r.status === 0 && failed.size === 0 : c.mustFail.every((t) => failed.has(t));
  if (!ok) bad++;
  console.log(`\n===== ${c.id}: ${c.what}`);
  console.log(out.split("\n").filter((l) => /✘|✓|passed|failed/.test(l)).join("\n"));
  console.log(`exit code: ${r.status}; ${c.mustFail.length ? `must fail: ${c.mustFail.join(" | ")}` : "must pass"}; ${ok ? "AS EXPECTED" : "NOT AS EXPECTED"}`);
}
console.log(bad ? `\n${bad} case(s) not as expected` : "\nall cases as expected");
process.exit(bad ? 1 : 0);
