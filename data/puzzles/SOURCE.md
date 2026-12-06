# Where the starter puzzles come from

`public/data/puzzles.json` holds the 300 starter puzzles of "Today's puzzles" (Phase 2c). They
come from the [Lichess puzzle database](https://database.lichess.org/#puzzles), which Lichess
publishes under CC0 (public domain). `sources.tsv` lists each puzzle's ID, theme, rating, game
URL and Lichess themes.

They were picked by `scripts/pick-puzzles.mjs` from the first 20,000,001 bytes of
`lichess_db_puzzle.csv.zst`, downloaded on 2026-12-06 with
`curl -r 0-20000000` (SHA-256 of that part:
`1576660db10e0da4b88096f63380ca1bc1c9ea68dd86f7af0ea7dffec1392046`), in file order, by these rules
(agreed at the Phase 2c clarify gate):

- Rating 1000 or less, rating deviation 100 or less, popularity 80 or more, 500 or more plays.
- Theme `mateIn1` (mate in one), `mateIn2` (mate in two), or `hangingPiece` with no mate theme
  (hanging piece).
- The puzzle's first move (the opponent's) is legal, and no move of the player's promotes to
  anything but a queen (the board promotes to a queen in puzzles).
- Mate in one: the player's move is checkmate (plain code). Mate in two: the player's first move
  forces mate next move (plain code, every reply tried), and the last move is checkmate.
- Hanging piece: at every move of the player's, a 2 s search's best move is the solution move
  (every one of the 120 hanging-piece puzzles looked at passed).
- 120 mate in one, 120 hanging piece and 60 mate in two.

`test/unit/puzzles-file.test.mjs` checks the file's SHA-256 and that every puzzle keeps these
rules. The game never downloads anything: it reads only this committed file.
