# Phase 2f clarify gate

The builder's questions with the default it proposed, then the overseer's answers (2026-12-07).
Everything not mentioned in the answers was agreed as proposed.

## What was checked before asking

- public/ holds 79 files, about 3.2 MB (the engine wasm is 1.8 MB, openings.json 0.47 MB).
- The game fetches data/openings.json, data/puzzles.json and the engine script (in 3 Workers: the
  game's and the coach's two); there is no dynamic import().
- serve.mjs already applies vercel.json's header rules, so a new vercel.json rule reaches both.
- Six earlier browser tests use page.route (wasm and puzzles.json aborts) and cache.spec C13 counts
  server hits. Playwright says routing cannot see requests a service worker handles, and a service
  worker would also change C13's counts.
- In a scratch folder outside the repo: Chrome's installability check over CDP
  (Page.getInstallabilityErrors) returns nothing in headless-shell even for a broken manifest, so it
  proves nothing there. With launchPersistentContext and channel "chromium" (the full Chromium, which
  `npx playwright install chromium` installs next to the headless shell), a good manifest gives [] and
  a broken one gives real errors.

## The questions (as sent)

Manifest and icons
1. public/manifest.webmanifest, linked from index.html with crossorigin="use-credentials" (Chrome
   fetches a manifest without cookies unless told to, so this lets install work on a Vercel preview
   behind Vercel's sign-in; harmless otherwise). name "Family chess", short_name "Family chess" (12
   characters, fits under the icon; matches BOARD_BARS.title; the `<title>` "Family Chess" stays, Phase 1
   words stay where they were), id "./", start_url "./", scope "./", display "standalone",
   orientation "portrait" (locks the installed app upright on Android; the manifest has no
   "preferred"; computers ignore it; the browser tab is unaffected), lang "en-GB", categories
   ["games"], description "A chess game that helps a beginner improve." The manifest is static JSON,
   so its words go in review-text.js as APP { name, shortName, description } and a unit test checks
   the manifest equals them.
2. background_color #f4efe6 (the launch splash) and theme_color #f4efe6 (the status bar blends with the
   page; the alternative is green #2f6b4f). A matching `<meta name="theme-color">` in index.html.
3. Icon: our own simple pawn (circle head, collar, flared base) in cream #f4efe6 on green #2f6b4f, plain
   SVG shapes. Two SVG sources in assets/icons/ (not shipped): icon.svg (rounded green square) and
   icon-maskable.svg (full-bleed green, pawn inside the central safe zone). PNGs in public/icons/:
   icon-192, icon-512, icon-maskable-192, icon-maskable-512. Plus `<link rel="icon">` to icon-192.png
   (no missing /favicon.ico request, which would also fail offline). No apple-touch-icon.
4. scripts/build-icons.mjs draws each SVG with the Playwright Chromium we already have and writes the
   PNGs and assets/icons/made-from.json (each SVG's SHA-256). Tests: PNG sizes from the header,
   maskable corners opaque, every manifest icon exists with matching sizes, made-from.json matches the
   current SVGs. Not pixel-identical regeneration (not dependable across machines).
5. No install prompt or "Add to home screen" hint of our own.

Service worker
6. public/sw.js at the root, hand-written apart from one generated block between marker comments
   (VERSION and FILES as [path, sha256] pairs). scripts/build-sw.mjs, with an exported
   buildServiceWorker(dir), rewrites only that block. VERSION = the first 16 hex characters of a
   SHA-256 over the sorted (path, file SHA-256) list plus the text of sw.js outside the block. Cache
   name "family-chess-<VERSION>". A unit test fails if sw.js is out of date; another changes each
   cached file in turn in a temporary copy and checks VERSION changes.
7. Cache every file under public/ except sw.js (includes licence texts and about 110 KB of files the
   game never loads). Test: the list equals a walk of public/; a crawl of every reference (pages'
   href/src, the manifest and its icons, JS imports, `new URL(..., import.meta.url)`, fetch strings, CSS
   url()) finds every target in the list.
8. Install: /vendor/ files use the normal HTTP cache (versioned, immutable folders, so the wasm is not
   downloaded twice on the first visit), the rest cache "no-cache". Each file's SHA-256 is checked;
   on a mismatch one retry with cache "reload"; still wrong, the install fails, the old version keeps
   working and the browser tries again later. No skipWaiting on install.
9. Activate: delete only caches named "family-chess-*" other than the current one, then
   clients.claim(). Fetch: same-origin GET only, cache-first from the current cache; a navigation to
   "/" or "/index.html" (query ignored for navigations) gets index.html; anything not listed goes to
   the network. Cached responses keep their headers (CSP and the wasm type apply offline). No Workbox.

Updates
10. Register with updateViaCache "none"; the browser checks on every navigation; the page also calls
    registration.update() when it becomes visible again, at most once an hour. A new version installs
    and waits. A "use-now" message makes the waiting worker skipWaiting(); the page reloads on
    controllerchange only if it sent that message.
11. Never on the game screen, the lesson, the checklist, practice, puzzles, checkmate practice or
    progress. (a) While open: "A new version is ready." with "Use it now" only on the start screen (no
    other screen open), words in review-text.js as UPDATE { ready, use }, a slim row under Start.
    (b) Next start: a fully closed app switches by itself (browser behaviour), and a saved game in
    progress continues on the new code; if the page starts with a client still open (a reload) and a
    version waiting, the app switches at once while loading, only if no unfinished game is saved.
    (c) After "Use it now" the app comes back to the start screen, using a one-time sessionStorage flag
    "family-chess:after-update" (not localStorage).
12. An update never touches localStorage. When running as the installed app (display-mode standalone),
    navigator.storage.persist() once, silently. Edge case: with two tabs open on a computer, "Use it
    now" in one switches the other's files too; that tab keeps its loaded code.

Headers
13. vercel.json: one rule, source "/sw.js", Cache-Control "no-cache, no-store, must-revalidate"; vendor
    and the rest unchanged; the CSP covers sw.js and the manifest. serve.mjs: type ".webmanifest" ->
    "application/manifest+json"; optional startServer({ dir }) (a folder or a function returning one per
    request). Unit tests: the two agree; real response headers. CLAUDE.md: dated Caching change, Where
    things are, Test hooks.
14. The post-deploy check also checks the deployed /sw.js has a no-cache Cache-Control and the manifest
    loads.

Earlier tests and config
15. playwright.config.mjs: top-level use.serviceWorkers "block" (every earlier project runs exactly as
    before; browser.newContext() inside tests also takes it), a last project "offline app"
    (/z-offline-.*\.spec\.mjs/, serviceWorkers "allow", depends on "coach timing"), and /z-offline-/ in
    the "game" project's testIgnore. No earlier test file edited. Test hook: #update-offer data-state
    ("" or "ready"). A refused registration is caught silently.
16. package.json: scripts "sw" and "icons". No workflow change.

New tests
17. Unit: manifest, icons and words; precache list and crawl; sw.js up to date and VERSION changes;
    headers; no words of their own; names tests cover sw.js and the manifest. Browser (z-offline-*): C1
    installability (persistent context, channel "chromium", no installability or manifest errors); C2
    offline (stop the test's own server and set the context offline, then reload, engine reply, finish
    a game, its lesson, practice card, puzzles, checkmate practice, Progress, Licences, a coach game;
    nothing reaches any server or another site; no CSP violation); C4 update (versions A and B, mid-game
    nothing happens, start screen offer, "Use it now" loads B on the start screen, every localStorage
    key identical, the next-start cases); C5 CSP with the worker in control. The offline project run 5
    times back to back, log kept.
18. No full strength suite (nothing in levels, move choice or engine changes; 2d and 2e did not run it).
19. No offline words.
20. Docs: this file, the brief, fail-first script and logs, screens (icon 512, maskable under a circle,
    the start screen with the offer on a phone and a wide screen).

## The overseer's answers (2026-12-07)

- Q1 to Q5: agreed.
- Q6 to Q9: agreed.
- Q10, Q11: agreed. 11(b) is acceptable: when the app was fully closed, a saved game continues on the
  new code, under the locked rule that every saved-game version still loads. Add one line to
  CLAUDE.md's Saving decision: an update can load a game saved by the previous version, so a save
  format change must always keep loading the older version. 11(c): the sessionStorage flag, agreed.
- Q12: agreed; note the two-tab edge case in CLAUDE.md.
- Q13, Q14: agreed.
- Q15, Q16: agreed; add #update-offer data-state to the test hooks.
- Q17: agreed, including stopping the server as well as going offline in C2, and 5 back-to-back runs
  of the offline project with the log kept.
- Q18: agreed, no strength run (say so in the report).
- Q19, Q20: agreed.
- The report includes the owner's install steps for his Pixel in plain words.

## Changes made during the build (2026-12-07)

- Q11(b): the switch at the start of the app waits until the game's engine has loaded (or failed),
  then checks that no game is in progress and nothing else is open. In repeated runs of the "starts
  again" test with two browsers at once, about 1 in 15 starts never switched: the waiting version
  received "use-now" but Chrome never activated it, because the old version was still answering the
  engine's own file requests (the page asked while it was still loading). With the wait, 60 of 60
  runs passed. The worker also keeps itself alive for the switch (`event.waitUntil(skipWaiting())`).
  A unit test checks that nothing is registered or switched before the engine has loaded.

## Changes after the fresh review (2026-12-07)

The fresh review of fead10d found no blockers. Folded in (each checked first and found right):
1. A late switch could reload mid-game: the page now reloads only if `canReload()` (no game in
   progress, nothing else open) still holds when the new version takes over; otherwise it forgets the
   ask. Tested in the browser by holding the old version busy with one request the test keeps open.
2. An activate could delete a newer version's half-filled cache: install now checks its cache exists
   and holds every file at the end; a cache miss is fetched, checked and kept again.
3. The post-deploy check now proves the worker installs and the game loads offline; redirected
   answers are refused.
4. Covered by 2 (a miss is put back).
5. Hidden files are skipped; `public/` has none (tested).
6. The Licences page has the tab icon.
7. The start-screen mark is set only when the switch really happens.
8. The first-visit mixed-version case is noted in CLAUDE.md.
9. A browser test with a third version C replacing a waiting B: "Use it now" brings in C, its cache
   is whole and it works offline. The exact race of item 2 (B taking over while C is still being
   kept) is proved with the unit stand-ins rather than in the browser, where its timing cannot be
   held.
