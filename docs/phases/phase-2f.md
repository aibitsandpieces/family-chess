# Phase brief: family-chess, Phase 2f (an offline home-screen app)

Status: agreed with the owner on 2026-12-06 ("If we have that home screen app that works offline,
that would be fantastic"), to follow Phase 2e. The owner agreed to change the locked "Caching"
decision for this. Builder: a fresh session on `aibitsandpieces/family-chess`, Opus, high effort.

```
You are the BUILDER in the AI Potential coding build loop. I am the OVERSEER (a separate session that plans and reviews). I say what to build and how we will know it is right. You decide how to build it and you prove it works. Read CLAUDE.md first: its locked decisions and conventions govern this phase (static files, no build step to play, the Content Security Policy, the local server mirroring vercel.json, vendoring, the templates file, test hooks).

REPORTING RULE (standing): put your report inside ONE fenced code block, with nothing outside it except one line saying the report is ready.

GIT STARTING POSITION: fetch, check out main, pull (main is at d0a06de or later), then create a branch named phase-2f. Never merge. Never push to main. Never force push. The repo is public (GPL-3.0-or-later): never commit anything private.

STOP FIRST: CLARIFY GATE
Before you build anything, send me a numbered list of every question or decision you would otherwise make silently, with your proposed default for each, including every earlier test, workflow, package script, Playwright config or vercel.json change you expect and why. Then wait for my answers. Do not create files or commits until I reply.

THE PHASE
Make the game installable on the owner's phone (a Pixel, Chrome on Android) as a home-screen app that opens full screen and works with no internet at all, including the engine, the lesson, practice, puzzles, checkmate practice, progress and the Licences page. Updates must still arrive when the phone is online, without ever losing a game in progress or saved data, and without the owner having to do anything technical.

WHAT TO BUILD
1. A web app manifest (name "Family chess", a short name, start URL, standalone display, the look's background and theme colours, portrait preferred) and original icons (192 and 512 px, plus a maskable version) in the warm club look: drawn by us (for example a simple knight or pawn shape on the green), never another product's logo. Keep the icon's source (an SVG) in the repo and how the PNGs were made.
2. A service worker that keeps every file the game needs on the phone, so a second visit works with the network off. It must be versioned so a changed file always reaches the phone: the cache name carries a version derived from the content of the files it caches (a committed generator script plus a test that fails if the version or the file list is out of date, in the same way as openings.json). No file the game needs may be missing from the list (a test walks public/ and the pages' imports and compares).
3. Updates: when a new version is found, it installs in the background; the game says so plainly ("A new version is ready." with "Use it now") only when no game is in progress, or applies it at the next start of the app; never in the middle of a game or a lesson try. Saved data in localStorage is never touched by an update.
4. The locked "Caching" decision changes (owner agreed): vendored files keep their immutable HTTP headers and versioned folders; the service worker file itself must be served with no caching so updates are found; record the change, dated, in CLAUDE.md. Make vercel.json and scripts/serve.mjs agree (they must stay identical in effect).
5. Offline words: anything that needs the network in future (the talking coach in Phase 4) is out of scope now, but nothing in the game may assume the network. If there is any message for being offline, it lives in review-text.js. Nothing is ever said about being offline unless it matters.
6. Install: no install prompt of our own is required (Chrome offers "Install app"); decide at the clarify gate whether a small "Add to home screen" hint on the start screen is worth it (default: no, keep the screen calm).
7. No new third-party code unless needed and agreed (no Workbox unless you argue for it at the clarify gate; a small hand-written service worker is preferred for a static site this size).

ACCEPTANCE CRITERIA ("How we will know"; each covered by an automated test where a machine can check it)
1. The manifest is valid and complete for installation (name, icons 192 and 512 and maskable, start URL, display standalone, colours) and Chrome's installability checks pass in a browser test where they can be read.
2. After one online visit, the game works fully offline (Playwright with the context offline): it loads, the engine replies to a move, a game can be finished, its lesson runs, practice cards, puzzles, checkmate practice, progress and Licences open; nothing is requested from another site.
3. The precache list matches what the game needs, and the cache version changes whenever any cached file changes (tests).
4. An update: serving a changed file leads to the new version being used, at the agreed moment only, never mid-game; saved games, lessons, cards, history and settings survive it (test).
5. The service worker file is served with no caching and the rest keep their agreed headers, identically by vercel.json and scripts/serve.mjs; the Content Security Policy still holds with no violations.
6. Icons are original, sized correctly and listed in the manifest; any new words come from the templates file; the names tests pass.
7. All earlier tests pass, apart from edits agreed at the clarify gate.

OUT OF SCOPE
An APK or Play Store package, push notifications, background sync, the talking coach, accounts, sound.

RULES
Same as earlier phases (see CLAUDE.md): small labelled commits ending with the session trailer lines, fail-first proof for every new test saved under docs/phases/, never edit a test to pass, flag every edit to an existing test, workflow, package script, Playwright config or vercel.json (protected), no secrets, record new locked decisions in CLAUDE.md with the date, commit and push after every commit or two (restarts happen), push phase-2f and report; the overseer opens the pull request.

REPORT (inside one fenced code block)
Branch and head; git log; diff stat; raw test output (unit, patterns, coach, browser, legality); fail-first proof; each criterion met or not with test names; new CLAUDE.md decisions; flagged changes; blocked or not done; how the owner installs it on his Pixel in plain steps; the icon at 512 px saved under docs/phases/phase-2f-screens/.
```
