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
  // Phase 2g: a mating move that takes or promotes says so (plain code proves each from the position)
  mate1Capture: "Your {betterPiece} could have taken the {captured} on {betterTo} and given checkmate at once.",
  mate1Promote: "Your pawn could have moved from {betterFrom} to {betterTo}, become a {promo} and given checkmate at once.",
  mate1CapturePromote: "Your pawn could have taken the {captured} on {betterTo}, become a {promo} and given checkmate at once.",
  mate1EnPassant: "Your pawn could have taken the pawn on {square} en passant, landing on {betterTo}, and given checkmate at once.",
  mate1Castle: "You could have castled, moving your king from {betterFrom} to {betterTo}, and given checkmate at once.",
  mate2: "After your {betterPiece} goes from {betterFrom} to {betterTo}, whatever the computer replies, you can give checkmate on your next move.",
  mate2Promote: "After your pawn goes from {betterFrom} to {betterTo} and becomes a {promo}, whatever the computer replies, you can give checkmate on your next move.",
  mate2Capture: "After your {betterPiece} takes the {captured} on {betterTo}, whatever the computer replies, you can give checkmate on your next move.",
  mate2CapturePromote: "After your pawn takes the {captured} on {betterTo} and becomes a {promo}, whatever the computer replies, you can give checkmate on your next move.",
  mate2EnPassant: "After your pawn takes the pawn on {square} en passant and lands on {betterTo}, whatever the computer replies, you can give checkmate on your next move.",
  mate2Castle: "After you castle, moving your king from {betterFrom} to {betterTo}, whatever the computer replies, you can give checkmate on your next move.",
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

// ---- Phase 2c: practice spread over days ----

// The start screen's offers.
export const START = {
  // Version 11 (the owner): no number, only an invitation; one card due reads as one (decided after
  // the Phase 2j fresh review)
  offer: "Some of your mistakes are ready to practise.",
  oneReady: "A mistake is ready to practise.",
  practise: "Practise",
  puzzles: "Puzzles",
  mates: "Checkmate practice",
  progress: "How you are doing",
  back: "Back",
};

// "Your mistakes": practice cards from earlier games.
export const PRACTICE = {
  heading: "Your mistakes: {n} of {count}",
  findBetter: "Find a better move.",
  preparing: "Getting the card ready...",
  yourTry: "Your turn. Find a better move on the board.",
  checking: "Checking your move...",
  right: "That's it!",
  notQuite: "Not quite. Have one more go.",
  answer: "Not quite. Here is a better move.",
  hereIs: "Here is a better move.",
  unchecked: "The computer could not check that move.",
  showMe: "Show me",
  next: "Next",
  finish: "Finish",
  warningExplain: "That left your {lostPiece} on {lostSquare} where it could be taken. A better move was your {betterPiece} from {betterFrom} to {betterTo}, which kept it safe.",
  doneHeading: "Well done",
  done: "That is all your practice for now. These mistakes will come back on another day, so you can check you remember.",
  moreWaiting: "There are more when you want them: press Back, then Practise.",
  noneDue: "No mistakes to practise today.",
};

// Today's puzzles.
export const PUZZLES = {
  heading: "Today's puzzles: {n} of {count}",
  loading: "Getting the puzzles ready...",
  failed: "The puzzles could not be loaded.",
  theme: {
    mate1: "Find checkmate in one move.",
    mate2: "Find checkmate in two moves.",
    hanging: "Find the move that wins a piece.",
  },
  youPlay: { w: "You play White.", b: "You play Black." },
  yourMove: "Your move.",
  checking: "Checking your move...",
  right: "Good move!",
  alt: "That works too!",
  wrong: "Not that one. Have another go.",
  unchecked: "The computer could not check that move. Try another.",
  solved: "Solved! Well done.",
  shownDone: "That is the answer. Have a look at how it works.",
  showMe: "Show me",
  next: "Next puzzle",
  allDone: "That is all ten for today. New puzzles come tomorrow.",
  // after the first move of a puzzle of more than one move
  followUp: {
    mate2: "Now give checkmate.",
    hanging: "Keep going. Find the next move.",
  },
};

// Checkmate practice.
export const MATES = {
  heading: "Checkmate practice",
  choose: "Choose which pieces to practise with. You play White, and the computer moves the black king.",
  name: {
    kq: "Queen and king",
    kr: "Rook and king",
    rr: "Two rooks",
  },
  done: "Done",
  method: {
    kq: "Use your queen to make the king's box smaller and smaller. Before each move that is not a check, make sure the king will still have a square to go to, or it will be stalemate. When the king is stuck on the edge, bring your own king up close. Then give checkmate with the queen next to the king, guarded by your own king.",
    kr: "Use your rook to cut the king off, one row or column at a time. Walk your own king towards it. When the two kings stand face to face, give check with the rook to push the king back. On the edge of the board, that check is checkmate, as long as the king cannot take the rook.",
    rr: "Use your two rooks like a ladder. One rook stops the king crossing a row, and the other gives check on the next row. Take turns with them to push the king to the edge. Keep the rooks far away from the king so it cannot take them.",
  },
  how: "How",
  yourMove: "Your move.",
  thinking: "The king is thinking.",
  stalemateWarning: "Careful! After that move the king could not move, but it would not be in check. That is stalemate, and stalemate is a draw.",
  chooseAnother: "Choose another move",
  playAnyway: "Play it anyway",
  won: "Checkmate! You did it.",
  stalemate: "Stalemate. The king cannot move but is not in check, so it is a draw. Try again.",
  lost: "The king took one of your pieces. Try again, and keep your pieces away from the king.",
  nomate: "Checkmate is not possible now. Try again.",
  draw: "That is a draw. Try again, and push the king to the edge a bit faster.",
  takeBack: "Take back",
  again: "Try again",
  failed: "The computer is not working, so this practice cannot start. Please reload the page.",
};

// How you are doing.
export const PROGRESS = {
  heading: "How you are doing",
  notEnough: "Play {need} more games to see how you are doing.",
  notEnoughOne: "Play 1 more game to see how you are doing.",
  lastTen: "Last 10 games",
  tenBefore: "The 10 before",
  given: "Pieces given away",
  missed: "Free pieces missed",
  mates: "Checkmates missed",
  lessonGames: "Games with a lesson",
  inGames: "{x} in {n} games",
  own: "Games on your own",
  ownValue: "{n} of {count}",
  results: "Results at {level}",
  resultsValue: "won {win}, drew {draw}, lost {loss}",
  cleared: "Mistakes cleared: {n}",
  puzzles: "Puzzles solved: {total} (this week: {week})",
};

// The suggestion to move up or down a level. It never changes the level by itself.
export const LEVEL_HINT = {
  up: "In your last 10 games at {level} on your own you won {wins}, drew {draws} and lost {losses}. Ready to try {to}?",
  down: "In your last 10 games at {level} on your own you won {wins}, drew {draws} and lost {losses}. {to} might be more fun for now.",
  choose: "Choose {to}",
};

// Fills the {gaps} in a template. A gap with no value is an error, so a sentence is never
// shown half filled.
export function fill(template, values = {}) {
  return template.replace(/\{(\w+)\}/g, (_, key) => {
    if (!Object.hasOwn(values, key)) throw new Error(`no value for ${key}`);
    return String(values[key]);
  });
}

// ---- Phase 2d: the look, and the "Before you move" checklist ----

// The tab bar under the start screen, the Practise screen, Puzzles and Progress.
export const TABS = {
  label: "Main",
  play: "Play",
  practise: "Practise",
  puzzles: "Puzzles",
  progress: "Progress",
};

// The start screen and the Practise screen.
export const HOME = {
  greeting: "Hello",
  heading: "Ready for a game?",
  last: { win: "Last game: you won.", loss: "Last game: you lost.", draw: "Last game: it was a draw." },
  practiseHeading: "Practise",
  mistakes: "Your mistakes",
  noneDue: "No mistakes are due today.",
  schedule: "A mistake comes back after 1, 3, 7 and 14 days. A wrong first try starts it again at 1 day.",
  startPractising: "Start practising",
  startOf: "Start position {n} of {count}",
  // Version 11 (the owner): the back arrow keeps a game in progress
  start: "Start",
  newGame: "New game",
  // which game is kept, by its level and colour (after the Phase 2j fresh review)
  keptText: "Your {level} game as {colour} is saved.",
  colours: { white: "White", black: "Black" },
  continue: "Continue your game",
  keptPrompt: "Press Continue your game, or choose your colour and level for a new game.",
  keptConfirm: "Start a new game? The game you left will be lost.",
  keptYes: "Yes, new game",
  keptNo: "No, keep it",
};

// The game screen: its title, the two name bars and the button row.
export const BOARD_BARS = {
  title: "Chess",
  computer: "Computer",
  you: "You",
  ahead: "+{n}",
  computerTaken: "Pieces the computer has taken: {list}.",
  youTaken: "Pieces you have taken: {list}.",
  noneTaken: "none",
  computerAhead: "The computer is {n} points ahead.",
  computerAheadOne: "The computer is 1 point ahead.",
  youAhead: "You are {n} points ahead.",
  youAheadOne: "You are 1 point ahead.",
  checklist: "Checklist",
  more: "More",
  close: "Close",
  // after a move that takes a piece (until the next move)
  youTook: "You took the computer's {piece} on {square}.",
  computerTook: "The computer took your {piece} on {square}.",
};

// Labels for buttons that show only an icon, and for groups of controls (read out by screen readers).
export const A11Y = {
  backToStart: "Back to the start screen",
  backToPractise: "Back to Practise",
  backToGame: "Back to the game",
  closeChecklist: "Close the checklist and go back to the game",
  more: "More: resign or new game",
  gameActions: "Game actions",
  steps: "The six steps",
};

// The "Before you move" checklist. The questions are the owner's checklist; the facts are worked out
// in plain code from the position (public/js/checklist.js) and never say which move is best.
export const CHECKLIST = {
  title: "Before you move",
  stepOf: "Step {n} of {count}",
  labels: { move: "Their move", attacked: "Attacked", checks: "Checks", captures: "Captures", threats: "Threats", safe: "Safe?" },
  questions: {
    move: "What did the computer's last move do?",
    attacked: "Which of my pieces are attacked?",
    checks: "Which moves give check?",
    captures: "Which captures can I make, and is the piece defended?",
    threats: "Which moves attack one of their pieces?",
    safe: "Pick your move, then picture the board after it: can they check me? Can they take something for free? If both answers are no, play it.",
  },
  think: "Think about it first. Then press Show me.",
  thinkLast: "Think it through, then go back and play your move.",
  showMe: "Show me",
  noShowMe: "Show me is not available for this older saved game.",
  scrollMore: "Scroll down for more.",
  previous: "Previous step",
  next: "Next: {label}",
  done: "Back to the game",
  pieces: { one: "1 piece", many: "{n} pieces", none: "no pieces" },
  join: { comma: ", ", and: " and ", or: " or " },
  facts: {
    none: "The computer has not made a move yet.",
    moved: "The computer moved its {piece} from {from} to {to}.",
    promoted: "The computer moved its pawn from {from} to {to}, and it became a {promotion}.",
    castledKing: "The computer castled on the king's side. Its king moved from {from} to {to} and its rook from {rookFrom} to {rookTo}.",
    castledQueen: "The computer castled on the queen's side. Its king moved from {from} to {to} and its rook from {rookFrom} to {rookTo}.",
    took: "It took your {captured} on {square}.",
    gaveCheck: "Your king is in check now.",
    attacks: "The lit squares are the squares it attacks now.",
    attacksCastle: "The lit squares are the squares its king and rook attack now.",
    attacksNone: "It attacks no squares now.",
    inCheck: "Your king is in check.",
    attacked: "Your {piece} on {square} is attacked by {attackers} and defended by {defenders}.",
    noneAttacked: "None of your pieces are attacked.",
    noneOtherAttacked: "None of your other pieces are attacked.",
    check: "Your {piece} from {from} to {to} gives check.",
    checkPromotion: "Your pawn from {from} to {to} gives check if it becomes a {promotion}.",
    checkCastleKing: "Castling on the king's side gives check.",
    checkCastleQueen: "Castling on the queen's side gives check.",
    noChecks: "No move gives check.",
    capture: "Your {piece} on {from} can take the {captured} on {to}. The {captured} is defended by {defenders}.",
    capturePromotion: "Your pawn on {from} can take the {captured} on {to} and become a {promotion}. The {captured} is defended by {defenders}.",
    capturePromotionEach: "Your pawn on {from} can take the {captured} on {to} and become a {promotion}. The {captured} is then defended by {defenders}.",
    captureEnPassant: "Your pawn on {from} can take the pawn on {square} by moving to {to} (en passant). The square {to} is defended by {defenders}.",
    noCaptures: "You cannot take anything.",
    threatsIntro: "Moves where the piece you move attacks a piece it did not attack before:",
    threat: "Your {piece} from {from} to {to} attacks {targets}.",
    threatPromotion: "Your pawn from {from} to {to}, becoming a {promotion}, attacks {targets}.",
    threatCastleKing: "Castling on the king's side: your {piece} on {square} attacks {targets}.",
    threatCastleQueen: "Castling on the queen's side: your {piece} on {square} attacks {targets}.",
    target: "the {piece} on {square}",
    noThreats: "No move makes the piece you move attack a piece of theirs that it did not attack before.",
  },
};

// ---- Phase 2e: seeing the whole checkmate ----

// The second half of a mate in two (in the lesson and on a practice card) and its replay. The
// computer's reply is said the same way whoever chose it (the engine or the fixed fallback), and
// never called the best or the only reply.
export const MATE_LINE = {
  choosing: "The computer is choosing its reply...",
  prompt: "Now give checkmate.",
  right: "Checkmate! Well found.",
  notQuite: "That is not checkmate. Have one more go.",
  answer: "Not quite. Here is a checkmate.",
  hereIs: "Here is a checkmate.",
  mateAtOnce: "That is checkmate straight away.",
  // The player's first move (in the replay), with " That is check." added when it gives check.
  first: "You move your {piece} from {from} to {to}.",
  firstCapture: "Your {piece} takes the {captured} on {to}.",
  firstCastle: "You castle, moving your king from {from} to {to}.",
  firstPromote: "Your pawn moves from {from} to {to} and becomes a {promo}.",
  firstCapturePromote: "Your pawn takes the {captured} on {to} and becomes a {promo}.",
  firstEnPassant: "Your pawn takes the pawn on {square} en passant and lands on {to}.",
  check: "That is check.",
  // Said before the board leaves the player's own right try for the moment's better move.
  switchNote: "Here is how the checkmate goes after your {piece} from {from} to {to}.",
  switchCapture: "Here is how the checkmate goes after your {piece} takes the {captured} on {to}.",
  switchCastle: "Here is how the checkmate goes after you castle, moving your king from {from} to {to}.",
  switchPromote: "Here is how the checkmate goes after your pawn moves from {from} to {to} and becomes a {promo}.",
  switchCapturePromote: "Here is how the checkmate goes after your pawn takes the {captured} on {to} and becomes a {promo}.",
  switchEnPassant: "Here is how the checkmate goes after your pawn takes the pawn on {square} en passant and lands on {to}.",
  // The computer's reply.
  reply: "The computer moves its {piece} from {from} to {to}.",
  replyCapture: "The computer's {piece} takes your {captured} on {to}.",
  replyCastle: "The computer castles, moving its king from {from} to {to}.",
  replyPromote: "The computer's pawn moves from {from} to {to} and becomes a {promo}.",
  replyCapturePromote: "The computer's pawn takes your {captured} on {to} and becomes a {promo}.",
  replyEnPassant: "The computer's pawn takes your pawn on {square} en passant and lands on {to}.",
  // The checkmate.
  mate: "Your {piece} moves from {from} to {to}. That is checkmate.",
  mateCapture: "Your {piece} takes the {captured} on {to}. That is checkmate.",
  mateCastle: "You castle, moving your king from {from} to {to}. That is checkmate.",
  matePromote: "Your pawn moves from {from} to {to} and becomes a {promo}. That is checkmate.",
  mateCapturePromote: "Your pawn takes the {captured} on {to} and becomes a {promo}. That is checkmate.",
  mateEnPassant: "Your pawn takes the pawn on {square} en passant and lands on {to}. That is checkmate.",
  showLine: "Show the checkmate",
  nextStep: "Next step",
  watchAgain: "Watch again",
};

// Phase 2f: the app's name for the home screen. The manifest (public/manifest.webmanifest) is static
// JSON the browser reads, so it repeats these words; test/unit/app-manifest.test.mjs checks they match.
export const APP = {
  name: "Chess",
  shortName: "Chess",
  description: "A chess game that helps a beginner improve.",
};

// Phase 2f: a new version of the game is on the phone. Shown only on the start screen.
export const UPDATE = {
  ready: "A new version is ready.",
  readyNumber: "Version {n} is ready.", // Phase 2g: when the waiting version says its number
  use: "Use it now",
};

// ---- Phase 2g: board colours, the version line, copying games, all-time numbers ----

// The version line on the start screen and on Progress (the number and date are in js/version.js).
export const VERSION = {
  line: "Version {n}, {date}",
  date: "{day} {month} {year}",
  months: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};

// The board colours: only the squares change.
export const BOARD_COLOURS = {
  open: "Board colours",
  heading: "Board colours",
  intro: "Choose the colours of the board. They are used on every board in the game.",
  names: { warm: "Warm", blue: "Blue", green: "Green" },
  back: "Back to How you are doing",
};

// Copying the last games, as plain text the player can paste into a chat. Nothing leaves the device
// unless they paste it.
export const COPY_GAMES = {
  button: "Copy my last games",
  copied: "Copied.",
  fallback: "Select the text and copy it.",
  label: "Your last games as text",
  // the games themselves (standard PGN)
  event: "Family chess",
  resigned: "You resigned.",
};

// The "All time" section of How you are doing.
export const ALL_TIME = {
  heading: "All time",
  total: "All levels",
  played: "{n} games: won {win}, drew {draw}, lost {loss}",
  playedOne: "1 game: won {win}, drew {draw}, lost {loss}",
  won: "Won {pct}%",
  own: "On your own: {n}",
  none: "No finished games yet.",
  mates: "Checkmate practice wins: {n}",
};
