// A second (third...) engine for Node tests, in its own worker thread, driven by the same Engine
// class the browser uses.
import { Worker } from "node:worker_threads";
import { Engine } from "../../public/js/engine.js";

export async function createThreadEngine() {
  const worker = new Worker(new URL("./engine-thread.cjs", import.meta.url));
  let callback = () => {};
  worker.on("message", (line) => callback(line));
  const engine = new Engine({ send: (c) => worker.postMessage(c), onLine: (f) => (callback = f) });
  engine.terminate = () => worker.terminate();
  await engine.init();
  return engine;
}
