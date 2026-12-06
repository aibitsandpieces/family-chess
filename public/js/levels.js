// All level settings live here. The browser game and the Node tests both read this file.
//
// How the computer is weakened, in plain code (see choose-move.js):
//  1. Stockfish searches for movetimeMs (a time limit, never a fixed depth),
//     reporting its multiPv best candidate moves, at its own skillLevel (0 to 20).
//  2. With chance slipChance the computer "slips": it plays a random move from
//     slipFrom ("legal" = any legal move, "candidates" = any of the multiPv candidates,
//     "human" = a human-style slip from slips.js, one of the kinds in slipKinds, chosen by
//     weight among the kinds that apply; if none applies there is no slip).
//  3. Otherwise it picks at random among the candidates within windowCp centipawns of the best.
//  4. The browser waits at least minReplyMs before showing a reply, so the
//     computer never answers instantly. Reply time stays under REPLY_LIMIT_MS.
export const LEVELS = {
  beginner: {
    label: "Beginner",
    movetimeMs: 100,
    multiPv: 6,
    skillLevel: 0,
    windowCp: 150,
    slipChance: 0.58,
    slipFrom: "human",
    slipKinds: { overlookThreat: 1, missCapture: 1, hangPiece: 1 },
    minReplyMs: 400,
  },
  // Learner (Phase 2c): between Beginner and Improver. Human-style slips like Beginner's, less often,
  // and a slightly stronger search.
  learner: {
    label: "Learner",
    movetimeMs: 150,
    multiPv: 5,
    skillLevel: 2,
    windowCp: 120,
    slipChance: 0.35,
    slipFrom: "human",
    slipKinds: { overlookThreat: 1, missCapture: 1, hangPiece: 1 },
    minReplyMs: 400,
  },
  improver: {
    label: "Improver",
    movetimeMs: 250,
    multiPv: 4,
    skillLevel: 5,
    windowCp: 80,
    slipChance: 0.1,
    slipFrom: "candidates",
    minReplyMs: 400,
  },
  club: {
    label: "Club",
    movetimeMs: 500,
    multiPv: 2,
    skillLevel: 12,
    windowCp: 30,
    slipChance: 0.02,
    slipFrom: "candidates",
    minReplyMs: 400,
  },
};

export const LEVEL_IDS = Object.keys(LEVELS);

// The computer must reply within this time (acceptance criterion 6).
export const REPLY_LIMIT_MS = 2000;

// Strength targets against the scripted greedy bot (acceptance criterion 8).
// Score = (wins + draws / 2) / games. Changing these is the owner's decision.
export const STRENGTH_TARGETS = {
  games: 50,
  maxPlies: 400, // a game still going at this many half-moves is scored as a draw
  beginner: { min: 0.3, max: 0.7 },
  learner: { min: 0.5, max: 0.8 }, // owner-set 2026-12-06 (Phase 2c clarify gate)
  improver: { min: 0.8, max: 1 },
  club: { min: 0.95, max: 1 },
};

// Legality check (acceptance criterion 7): complete games per level against a random legal mover.
export const LEGALITY_GAMES = 20;

// The coach during play (Phase 2b). The coach never changes how the computer plays: nothing here
// is read by choose-move.js or the engine settings above.
//  on: the Coach switch's default for the level (the player's own choice is remembered).
//  features: what the coach does when the switch is on.
//  hints, warnings, nudges: the most of each in one game. The warning budget then shrinks as the
//    player's unaided record improves (see coach.js).
export const COACH_LEVELS = {
  beginner: { on: true, features: ["hints", "warning", "reminder", "nudge"], hints: 5, warnings: 3, nudges: 2 },
  learner: { on: true, features: ["hints", "warning", "reminder"], hints: 4, warnings: 2, nudges: 0 },
  improver: { on: true, features: ["hints", "warning"], hints: 3, warnings: 2, nudges: 0 },
  club: { on: false, features: ["hints", "warning"], hints: 3, warnings: 1, nudges: 0 },
};
