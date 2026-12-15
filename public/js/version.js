// Phase 2g: the game's release number and date, in one place. Every release raises the number by one
// and sets the date of its final commit (see CLAUDE.md). A waiting new version's service worker
// reads the number from this file in its own cache (public/sw.js), so it can say which it is.
export const RELEASE = { number: 10, date: "2026-12-15" };
