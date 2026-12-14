// A small static file server with no dependencies, for playing locally and for the tests.
// It serves public/ and applies the same headers as vercel.json, so local runs behave like Vercel.
// Run with: npm start   (PORT=8080 by default)
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { dirname, extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const PUBLIC_DIR = join(root, "public");

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm",
  ".txt": "text/plain; charset=utf-8",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2", // Phase 2d: the self-hosted fonts
  ".webmanifest": "application/manifest+json", // Phase 2f: the home-screen app's manifest
};

// Turns vercel.json "source" patterns such as "/vendor/(.*)" into regular expressions.
export function headerRules(config = JSON.parse(readFileSync(join(root, "vercel.json"), "utf8"))) {
  return (config.headers ?? []).map((rule) => {
    const pattern = rule.source.split("(.*)").map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("(.*)");
    return { regex: new RegExp(`^${pattern}$`), headers: rule.headers };
  });
}

export function headersFor(path, rules) {
  const out = {};
  for (const rule of rules) {
    if (rule.regex.test(path)) for (const { key, value } of rule.headers) out[key] = value;
  }
  return out;
}

// onRequest(path) is called for every request; the tests use it to count network hits.
// dir is the folder served, public/ by default; it may be a function returning the folder for each
// request (Phase 2f: the update test switches one address from one version of the game to another).
export function startServer({ port = 0, onRequest = () => {}, dir = PUBLIC_DIR } = {}) {
  const rules = headerRules();
  const server = createServer(async (req, res) => {
    let path;
    try {
      path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    } catch {
      res.writeHead(400).end("Bad request");
      return;
    }
    onRequest(path);
    if (path.endsWith("/")) path += "index.html";
    const base = typeof dir === "function" ? dir() : dir;
    const file = normalize(join(base, path));
    if (!file.startsWith(base + sep)) {
      res.writeHead(404).end("Not found");
      return;
    }
    try {
      if (!(await stat(file)).isFile()) throw new Error("not a file");
      const body = await readFile(file);
      res.writeHead(200, {
        "Content-Type": TYPES[extname(file)] ?? "application/octet-stream",
        "Cache-Control": "public, max-age=0, must-revalidate",
        ...headersFor(path, rules),
      });
      res.end(req.method === "HEAD" ? undefined : body);
    } catch {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Not found");
    }
  });
  return new Promise((resolve) => {
    server.listen(port, "127.0.0.1", () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/` }));
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { url } = await startServer({ port: Number(process.env.PORT ?? 8080) });
  console.log(`Family Chess is running at ${url}`);
}
