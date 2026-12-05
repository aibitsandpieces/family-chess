// Runs the vendored Stockfish lite single-threaded engine inside Node,
// driven by the same Engine class the browser uses.
import { createRequire } from "node:module";
import { Engine } from "../../public/js/engine.js";

const require = createRequire(import.meta.url);
export const ENGINE_FILE = "../../public/vendor/stockfish@19.0.1/stockfish-19-lite-single.js";

export async function createNodeEngine() {
  const stockfish = require(ENGINE_FILE)();
  let callback = () => {};
  stockfish.listener = (line) => callback(line);
  const engine = new Engine({ send: (c) => stockfish.processCommand(c), onLine: (f) => (callback = f) });
  engine.terminate = () => stockfish.terminate?.();
  await engine.init();
  return engine;
}
