# family-chess

A chess game for one family, made to help a beginner improve. You play a full game
against the computer at a level you can beat, on a phone (portrait) or a computer.

This first version has:

- a board you can drag or tap to move on, with every rule of chess (castling, en passant, promotion);
- three computer levels: Beginner, Improver and Club;
- undo, resign and new game;
- the name of the opening you are playing;
- your game saved on your device, so a reload carries on where you were.

Later versions will add coaching.

## Play it on your computer

You need Node 22.

```sh
npm ci
npm start
```

Then open http://127.0.0.1:8080/ in a browser. There is no build step: the game is the
static files in `public/`, and any static web server will do.

## Run the tests

```sh
npx playwright install chromium   # once, for the browser tests
npm run test:unit                 # rules, saving, levels, openings, vendored files
npm run test:browser              # the game in Chromium
npm run test:legality             # 20 full games per level: the computer only plays legal moves
npm run test:strength             # 50 games per level against a simple bot (slow)
```

Check a deployed copy with `npm run post-deploy-check -- https://your-address/`.

## Licences

The game uses Stockfish (GPL-3), chess.js (BSD-2), cm-chessboard (MIT) and the Lichess
opening names (CC0). Each licence is kept beside its files in `public/vendor/`, and the
game's Licences page lists them. The licence for this project's own code has not been
chosen yet.
