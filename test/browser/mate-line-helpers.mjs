// Helpers for the Phase 2e browser tests: mate-in-two positions, the moment the lesson saves for
// them, and holding back the engine's answers (as the Phase 2a engine-failure tests do). Nothing is
// added to the game.
import { expect } from "@playwright/test";
import { Chess } from "../../public/vendor/chess.js@1.4.0/dist/esm/chess.js";
import { fingerprint } from "../../public/js/review.js";
import { GAME_KEY, START_FEN, openGame } from "./helpers.mjs";

// Rxc8+ Kh7 (the only reply), then Qh8 or Rh8 mates: two checkmates to choose from.
export const TWO_MATES = { fen: "R1b3k1/4pp2/3p2p1/2pP3p/2P1PP2/2Q2B1P/5qPK/1r6 w - - 0 28", better: "a8c8", played: "h3h4" };
// Qxe6+ Ke8 or Kf8, then Qf7 mates.
export const TWO_REPLIES = { fen: "r1bq3r/pp1nbkp1/2p1p2p/8/2BP4/1PN3P1/P3QP1P/3R1RK1 w - - 0 20", better: "e2e6", played: "c4b5" };
// A quiet first move: Kb6 Kb8, then Rh8 mates (Kc7 Ka7 Ra1 mates too).
export const QUIET = { fen: "k7/8/2K5/8/8/8/8/7R w - - 0 1", better: "c6b6", played: "h1h2" };
// The same with a queen on b2, so Qb7 mates at once.
export const QUICKER = { fen: "k7/8/2K5/8/8/8/1Q6/7R w - - 0 1", better: "c6b6", played: "h1h2" };

export function mateMoment({ fen, better, played }) {
  const chess = new Chess(fen);
  return {
    type: "mate", ply: 30, moveNumber: 16, fenBefore: fen, played, playedPiece: chess.get(played.slice(0, 2)).type, better,
    betterPiece: chess.get(better.slice(0, 2)).type, betterScore: 9998, betterOutcome: 0, points: 100, mateIn: 2,
  };
}

// Holds back the engine's "go" commands while window.__holdGo is true, as if the engine had
// stopped answering (as the Phase 2a engine-failure tests do).
export function controlSearches(page, holdFromStart) {
  return page.addInitScript((hold) => {
    const send = Worker.prototype.postMessage;
    window.__holdGo = hold;
    Worker.prototype.postMessage = function (message, ...rest) {
      if (window.__holdGo && typeof message === "string" && message.startsWith("go ")) return undefined;
      return send.call(this, message, ...rest);
    };
  }, holdFromStart);
}

const QUEEN_LOST = ["e2e4", "e7e5", "d1g4", "d7d5", "a2a3"];

// Opens the lesson of a finished game on its first moment. position: one position, or a list of them
// (one moment each, in that order).
export async function openMoment(page, position) {
  await openGame(page);
  const positions = Array.isArray(position) ? position : [position];
  const review = {
    version: 1, game: fingerprint(START_FEN, QUEEN_LOST), noMoves: false, lost: true, lesson: "mate",
    counts: { unprotected: 0, capture: 0, mate: positions.length, opening: 0 }, positive: null, moments: positions.map(mateMoment),
  };
  await page.evaluate(([gk, game, review]) => {
    localStorage.clear();
    localStorage.setItem(gk, JSON.stringify(game));
    localStorage.setItem("family-chess:review", JSON.stringify(review));
  }, [GAME_KEY, { version: 1, startFen: START_FEN, moves: QUEEN_LOST, colour: "white", level: "beginner", undoCount: 0, resigned: true }, review]);
  await openGame(page);
  await expect(page.locator("#review")).toHaveAttribute("data-review", "ready", { timeout: 10_000 });
  await page.locator("#see-lesson").click();
  await page.locator("#lesson-next").click();
  await expect(page.locator("#review")).toHaveAttribute("data-moment-type", "mate");
  await expect(page.locator("#review")).toHaveAttribute("data-try", "waiting");
}
