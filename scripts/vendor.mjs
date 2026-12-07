// Copies the browser files of chess.js and cm-chessboard from node_modules
// into public/vendor/<name>@<version>/, with their licence files, and (Phase 2d) the
// font files the game uses into public/vendor/<font>@<version>/.
// Run with: npm run vendor
// Stockfish is vendored by hand (see CLAUDE.md), not by this script.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// Each entry: npm package name, and which files or folders to copy (relative to the package).
export const VENDORED = [
  { name: "chess.js", files: ["LICENSE", "dist/esm/chess.js"] },
  { name: "cm-chessboard", files: ["LICENSE", "src", "assets"] },
];

// Phase 2d: the self-hosted fonts. Only the latin woff2 files of the weights used, and the
// licence. Each goes into public/vendor/<folder>@<version>/ (without the @fontsource scope).
export const FONTS = [
  { name: "@fontsource/inter", folder: "inter", files: ["LICENSE", "files/inter-latin-400-normal.woff2", "files/inter-latin-600-normal.woff2", "files/inter-latin-700-normal.woff2"] },
  { name: "@fontsource/fraunces", folder: "fraunces", files: ["LICENSE", "files/fraunces-latin-600-normal.woff2"] },
];

export function fontDir({ name, folder }) {
  return join(root, "public", "vendor", `${folder}@${versionOf(name)}`);
}

// Files inside copied folders that the browser never needs.
export function wanted(path) {
  return !/\.(scss|map|md)$/.test(path);
}

export function versionOf(name) {
  const pkg = JSON.parse(readFileSync(join(root, "node_modules", name, "package.json"), "utf8"));
  return pkg.version;
}

export function vendorDir(name) {
  return join(root, "public", "vendor", `${name}@${versionOf(name)}`);
}

function main() {
  for (const { name, files } of VENDORED) {
    const target = vendorDir(name);
    rmSync(target, { recursive: true, force: true });
    mkdirSync(target, { recursive: true });
    for (const file of files) {
      const from = join(root, "node_modules", name, file);
      if (!existsSync(from)) throw new Error(`missing ${from}`);
      cpSync(from, join(target, file), { recursive: true, filter: (src) => wanted(src) });
    }
    console.log(`vendored ${name} into ${target}`);
  }
  for (const font of FONTS) {
    const target = fontDir(font);
    rmSync(target, { recursive: true, force: true });
    mkdirSync(target, { recursive: true });
    for (const file of font.files) {
      const from = join(root, "node_modules", font.name, file);
      if (!existsSync(from)) throw new Error(`missing ${from}`);
      cpSync(from, join(target, basename(file)));
    }
    console.log(`vendored ${font.name} into ${target}`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
