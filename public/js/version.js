// Phase 2g: the game's release number and date, in one place. Every release raises the number by one
// and sets the date of its final commit (see CLAUDE.md). scripts/build-sw.mjs copies the number into
// the service worker, so a waiting new version can say which it is.
export const RELEASE = { number: 8, date: "2026-12-14" };
