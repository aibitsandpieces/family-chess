// Every sentence and label the lesson screen shows lives in this one file, so it can be read
// and changed in one place. House style: UK English, plain words a child can read, no em dashes.
// Gaps in {curly brackets} are filled with the real pieces, squares and numbers.

export const PIECE_NAME = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
export const PIECE_PLURAL = { p: "pawns", n: "knights", b: "bishops", r: "rooks", q: "queens", k: "kings" };
export const COUNT_WORD = { 2: "two", 3: "three", 4: "four", 5: "five", 6: "six", 7: "seven", 8: "eight" };

export const TEXT = {
  stillLoading: "Still loading the computer...",
  analysing: "Looking at your game: move {done} of {total}",
  seeLesson: "See your lesson",
  heading: "Your lesson",
  failed: "The computer could not look at this game.",
  noMoves: "There were no moves to look at in this game.",
  momentHeading: "Moment {n} of {count}",
  back: "Back",
  next: "Next",
  tryAgain: "Try again",
  exit: "Back to the game",
  newGame: "New game",
  yourTry: "Your turn. Find a better move on the board.",
  checking: "Checking your move...",
  right: "That's it!",
  notQuite: "Not quite. Have one more go.",
  answer: "Not quite. Here is a better move.",
  momentsIntro: "Press Next to see the moments that matter most.",
  findBetter: "Can you find a better move?",
  showMe: "Show me",
  hereIs: "Here is a better move.",
};

// One lesson per game: a name and two or three sentences.
export const LESSONS = {
  unprotected: {
    name: "Keep your pieces safe",
    text: "Before you move, look at each of your pieces. Ask yourself: can my opponent take it for free? If the answer is yes, move it away, guard it, or swap it off.",
  },
  capture: {
    name: "Look for free pieces",
    text: "After your opponent moves, look at each of their pieces. If one can be taken and nothing can take back, take it. Free pieces win games.",
  },
  mate: {
    name: "Look for checkmate",
    text: "On every move, look at the checks you can give. A check that leaves the king nowhere to go wins the game at once. Look at checks first, then captures.",
  },
  opening: {
    name: "Start the game well",
    text: "In the first moves, push a centre pawn, bring out your knights and bishops, and castle to keep your king safe. Keep your queen at home until the others are out.",
  },
};

// When the checks find no mistakes.
export const NO_MISTAKES = {
  name: "Well played",
  text: "The computer found no big mistakes in your moves. Well done!",
};
export const NO_MISTAKES_LOST = {
  name: "Keep practising",
  text: "The checks found no big mistakes this time, but the computer still won. Keep looking for checks, captures and threats.",
};

// One good thing to say when there were no mistakes (the first that is true is used).
export const POSITIVE = {
  castled: "You castled early, which kept your king safe.",
  developed: "You brought out all your knights and bishops by move ten.",
  wonMaterial: "You finished with more pieces than the computer.",
  safe: "You kept all your pieces safe.",
};

// The sentences for one moment.
export const MOMENT = {
  played: "You moved your {playedPiece} from {playedFrom} to {playedTo}.",
  better: "A better move was your {betterPiece} from {betterFrom} to {betterTo}.",
  unprotectedFree: "That left your {lostPiece} on {lostSquare} unprotected. The {attacker} on {attackerSquare} could take it for free, so you could lose a {lostPiece}.",
  unprotectedTrade: "That let the {attacker} on {attackerSquare} take your {lostPiece} on {lostSquare}. You could lose a {lostPiece} for {forWhat}.",
  unprotectedPlain: "That let the {attacker} on {attackerSquare} take your {lostPiece} on {lostSquare}, so you could lose a {lostPiece}.",
  forOne: "a {piece}",
  forSeveral: "{count} {pieces}",
  forJoin: " and ",
  captureFree: "Your {betterPiece} on {betterFrom} could have taken the {captured} on {betterTo} for free. That would have won a {captured}.",
  captureTrade: "Your {betterPiece} on {betterFrom} could have taken the {captured} on {betterTo}. That would have won a {captured} for a {betterPiece}.",
  mate1: "Your {betterPiece} could have moved from {betterFrom} to {betterTo} and given checkmate at once.",
  mate2: "Moving your {betterPiece} from {betterFrom} to {betterTo} would have led to checkmate on your next move.",
  queenEarly: "That brought your queen out on move {moveNumber}, before your knights and bishops.",
  samePiece: "That moved the same {playedPiece} again on move {moveNumber}, while other pieces were still at home.",
  kingCentre: "Your king stayed in the middle past move ten. Castling here would have kept it safe.",
  centrePawn: "None of your first three moves pushed a centre pawn, so you gave up the middle of the board.",
};

// Every word the coach says during play (Phase 2b), and its notes in the lesson.
export const COACH = {
  switchLabel: "Coach",
  hint: "Hint ({left} left)",
  noHintsLeft: "No hints left",
  showPiece: "Show the piece",
  showMove: "Show the move",
  looking: "The coach is looking...",
  noTime: "The coach could not look in time.",
  nothing: "The coach has nothing to point out here. Look for checks, captures and threats yourself.",
  idea: {
    danger: "One of your pieces is in danger.",
    capture: "There is a free piece you can take.",
    win: "There is something you can win.",
    mate1: "You can give checkmate.",
    mate2: "You can force checkmate in two moves.",
    develop: "Remember: bring out your knights and bishops.",
    castle: "Remember: castle to keep your king safe.",
    centre: "Remember: push a centre pawn.",
  },
  pieceStep: "Look at your {piece} on {square}.",
  moveStep: "Try your {piece} from {from} to {to}.",
  warning: "Look again. Is everything safe?",
  warningNamed: "Your {piece} on {square} can be taken.",
  takeBack: "Take it back",
  playOn: "Play on",
  showMe: "Show me",
  waiting: "The computer is waiting for you.",
  reminder: "Before you move, look for checks, captures and threats.",
  nudge: "The computer just left something unprotected. Can you find it?",
  nudgeWin: "The computer's last move lets you win something. Can you find it?",
  onYourOwn: "You played this game on your own.",
  withHelp: "You played this game with help.",
  fast: {
    unprotected: "You moved quickly here. Taking a moment to check might have saved your {lostPiece}.",
    capture: "You moved quickly here. Taking a moment to check might have helped you spot the free {captured}.",
    captureWin: "You moved quickly here. Taking a moment to check might have helped you spot the {captured} you could win.",
    mate: "You moved quickly here. Taking a moment to check might have helped you spot the checkmate.",
  },
};

// Fills the {gaps} in a template. A gap with no value is an error, so a sentence is never
// shown half filled.
export function fill(template, values = {}) {
  return template.replace(/\{(\w+)\}/g, (_, key) => {
    if (!Object.hasOwn(values, key)) throw new Error(`no value for ${key}`);
    return String(values[key]);
  });
}
