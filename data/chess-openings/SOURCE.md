# Source of the opening names

- Data set: lichess-org/chess-openings (https://github.com/lichess-org/chess-openings)
- Pinned commit: 48a8c0e733facfdc9a3723fe882e51ec28014074
- Files: a.tsv, b.tsv, c.tsv, d.tsv, e.tsv, copied unchanged.
- Licence: CC0 Public Domain Dedication. The upstream repo has no licence file; its README
  says the data set is in the public domain as a collection of facts and, insofar as
  copyright applies, is released under CC0
  (https://creativecommons.org/publicdomain/zero/1.0/).

`npm run openings` turns these files into `public/data/openings.json`.
A unit test checks that regenerating gives exactly the committed file.

To update: download the five TSV files from a newer commit, change the commit above,
run `npm run openings`, run the tests, and commit all of it together.
