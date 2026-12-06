// Runs one vendored Stockfish lite single-threaded engine in a Node worker thread, so a test can
// have two engines side by side (as the browser game does with its two Web Workers).
const { parentPort } = require("node:worker_threads");
const stockfish = require("../../public/vendor/stockfish@19.0.1/stockfish-19-lite-single.js")();
stockfish.listener = (line) => parentPort.postMessage(String(line));
parentPort.on("message", (command) => stockfish.processCommand(command));
