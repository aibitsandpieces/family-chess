// Talks to Stockfish over UCI. The same class drives the browser Web Worker
// and the Node test engine; only the transport differs.
//
// transport: { send(command), onLine(callback) }

export function parseInfo(line) {
  if (!line.startsWith("info ") || !line.includes(" pv ")) return null;
  const words = line.split(/\s+/);
  const info = { multipv: 1 };
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w === "depth") info.depth = Number(words[i + 1]);
    else if (w === "multipv") info.multipv = Number(words[i + 1]);
    else if (w === "score" && words[i + 1] === "cp") info.cp = Number(words[i + 2]);
    else if (w === "score" && words[i + 1] === "mate") info.mate = Number(words[i + 2]);
    else if (w === "pv") {
      info.move = words[i + 1];
      break;
    }
  }
  return info.move ? info : null;
}

// The whole line of moves after " pv " (used by the after-game analysis, which needs to
// follow a line to count material). Returns [] when the line has none.
export function parsePv(line) {
  const at = line.indexOf(" pv ");
  return at < 0 ? [] : line.slice(at + 4).trim().split(/\s+/);
}

export class Engine {
  constructor(transport) {
    this.transport = transport;
    this.waiters = [];
    this.current = null;
    this.queue = Promise.resolve();
    transport.onLine((line) => this.onLine(String(line)));
  }

  send(command) {
    this.transport.send(command);
  }

  onLine(line) {
    for (const waiter of [...this.waiters]) {
      if (line.startsWith(waiter.prefix)) {
        this.waiters.splice(this.waiters.indexOf(waiter), 1);
        waiter.resolve(line);
      }
    }
    const search = this.current;
    if (!search) return;
    const info = parseInfo(line);
    if (info) search.lines.set(info.multipv, search.withPv ? { ...info, pv: parsePv(line) } : info);
    else if (line.startsWith("bestmove")) {
      this.current = null;
      search.resolve({ bestMove: line.split(/\s+/)[1], lines: [...search.lines.values()] });
    }
  }

  waitFor(prefix) {
    return new Promise((resolve) => this.waiters.push({ prefix, resolve }));
  }

  async init() {
    const ok = this.waitFor("uciok");
    this.send("uci");
    await ok;
    await this.ready();
  }

  async ready() {
    const ok = this.waitFor("readyok");
    this.send("isready");
    await ok;
  }

  // Runs after any search already queued.
  enqueue(task) {
    const run = this.queue.then(task, task);
    this.queue = run.catch(() => {});
    return run;
  }

  newGame() {
    return this.enqueue(async () => {
      this.send("ucinewgame");
      await this.ready();
    });
  }

  // Searches the position for level.movetimeMs milliseconds (a time limit, not a depth).
  // With level.withPv each line also carries its whole move list as pv.
  search(fen, level) {
    return this.enqueue(async () => {
      this.send(`setoption name Skill Level value ${level.skillLevel}`);
      this.send(`setoption name MultiPV value ${level.multiPv}`);
      await this.ready();
      return new Promise((resolve) => {
        this.current = { lines: new Map(), resolve, withPv: Boolean(level.withPv) };
        this.send(`position fen ${fen}`);
        // The after-game analysis may ask for a node count instead (the same result every run);
        // the computer's moves always use a time limit.
        this.send(level.nodes ? `go nodes ${level.nodes}` : `go movetime ${level.movetimeMs}`);
      });
    });
  }

  // Ends the current search early. Its result still arrives, and callers ignore it.
  stop() {
    if (this.current) this.send("stop");
  }
}
