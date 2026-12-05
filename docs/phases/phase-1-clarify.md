# Phase 1 clarify gate

The builder's questions (with the default it proposed in brackets), then the overseer's answers.
Where the overseer said "agree", the bracketed default was used.

## What the builder found first

- main held only "Initial commit" with a README. The repo is private.
- Node 22.23.5 and npm 10.9.9 in the build sandbox.
- chess.js 1.4.0 (BSD-2), cm-chessboard 8.15.8 (MIT, no dependencies), stockfish 19.0.1 (GPL-3).
  The stockfish npm tarball is 161 MB (it bundles the full nets); the lite single-threaded files
  are about 28 KB of JavaScript plus a 1.8 MB wasm file. The lite engine runs directly in Node.
- Lichess chess-openings: five TSV files (eco, name, pgn), about 3,860 lines, CC0 stated in the
  README only.
- Playwright 1.65.2 needs Chromium build 1255; its download was reachable.

## Questions and answers

1. GPL-3 and a private repo. [A Licences page listing each part and linking to Stockfish's source
   at v19.0.1; licence files beside vendored files.]
   **Answer:** Agree. Phase 0 (open source) is still open; nothing more for this phase.
2. Licence for our own code. [No LICENSE file until the owner decides.]
   **Answer:** Agree. Record in CLAUDE.md that the owner will decide (GPL-3 public repo is the
   recommended option).
3. The deployed site is reachable by anyone with the URL (unlisted, no sign-in).
   **Answer:** Agree for this phase. Connecting Vercel is the owner's step, so nothing goes live
   without him.
4. Serve only `public/`; `vercel.json` sets outputDirectory "public", no build command.
   **Answer:** Agree.
5. Vendor chess.js and cm-chessboard with `npm run vendor`, plus a test that the copies match
   `node_modules`. **Answer:** Agree.
6. Vendor the Stockfish lite-single files and Copying.txt by hand with a SHA-256 test, instead of
   installing the 161 MB package. **Answer:** Agree. Record in CLAUDE.md exactly how to update
   Stockfish by hand, since Dependabot will not.
7. Native ES modules with an import map; no bundler. **Answer:** Agree.
8. Commit a generated openings JSON from pinned TSVs. **Answer:** Yes. Commit the generator too,
   and add a test that regenerating gives an identical file (or that a checksum matches).
9. Match openings by position; longest line wins; recalculate after undo; no name at the start.
   **Answer:** Agree.
10. One config file `levels.js`; MultiPV, centipawn window, slip chance, Skill Level, movetime.
    **Answer:** Agree, including the slip idea. Tune against the greedy bot. Keep Skill Level as
    one input, not the only weakening.
11. A minimum reply time? [None unless wanted.] **Answer:** Yes: about 400 ms, set per level in
    levels.js. Replies must still be under 2 s in total.
12. Run criteria 7 and 8 in Node with the same engine file and move-choice code, seeded.
    **Answer:** Agree. Also keep at least one browser test proving the Web Worker engine plays a
    legal reply.
13. Greedy bot definition, alternating colours, 400-ply cap scored as a draw. **Answer:** Agree.
14. Aim Beginner near 50 per cent with fixed seeds; report "not met" rather than touch targets.
    **Answer:** Agree.
15. CI time: (a) everything on every push and PR, or (b) strength suite as a separate job on PRs to
    main and manual dispatch. **Answer:** Option (b), accepted by the overseer as a deviation from
    the brief. Record it as a dated decision in CLAUDE.md with the reason (CI minutes on a private
    repo). Still run the full strength suite locally and include the raw results.
16. "Fits without scrolling" covers the whole game screen. **Answer:** Agree.
17. Start flow, defaults White and Beginner, last choices remembered, board flips for Black.
    **Answer:** Agree.
18. Undo: unlimited, stop the search if thinking, off after the game ends, count shown.
    **Answer:** Agree. No undo after the game ends in this phase.
19. Confirm tap for Resign and New game mid-game. **Answer:** Agree.
20. Automatic draws at threefold repetition and fifty moves. **Answer:** Agree. Record it in CLAUDE.md.
21. Saved game format: one versioned JSON key; bad data thrown away. **Answer:** Agree.
22. Tests reach special positions through a saved game; no debug URL; data attributes for state.
    **Answer:** Agree.
23. Engine caching by immutable HTTP headers (A) or a service worker (B). **Answer:** Option A.
24. A small local server applying the `vercel.json` headers. **Answer:** Agree.
25. Responsiveness test with requestAnimationFrame gaps and a Resign tap while thinking.
    **Answer:** Agree.
26. gitleaks as a pinned binary with a checked checksum, no licence secret. **Answer:** Agree.
27. Actions pinned to commit SHAs; Dependabot for npm and github-actions weekly. **Answer:** Agree.
28. Node version. **Answer:** Node 22 via .nvmrc and engines, matching the sandbox. Record that
    Node 22 reaches end of life in April 2027 and should move to the current LTS before then.
29. Playwright version. **Answer:** 1.65.2.
30. Strict CSP and headers; a no-other-origins test; a banned-names test. **Answer:** Agree to all
    three. They are flagged changes and go under "Flagged changes" in the report.
31. Post-deploy check: script plus a manual-dispatch workflow taking a URL. **Answer:** Agree. Not
    wired to production yet.
32. Vercel: only `vercel.json` in the repo; previews per PR are Vercel's default. **Answer:** Confirmed.
33. Commit identity and trailer lines. **Answer:** Confirmed, with the two trailer lines given.
34. CLAUDE.md dates. **Answer:** Use 2026-12-04 as instructed.

The overseer also asked for: fail-first evidence for every test with the mutation script and
raw output saved under `docs/phases/` (never committing a broken version); the brief and these
answers in `docs/phases/`; and the branch pushed with `push.negotiate=true`.
