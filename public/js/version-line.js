// Phase 2g: the version line ("Version 8, 14 December 2026"), from js/version.js and the templates.
import { VERSION, fill } from "./review-text.js";

export function versionLine(release) {
  const [year, month, day] = release.date.split("-").map(Number);
  const date = fill(VERSION.date, { day, month: VERSION.months[month - 1], year });
  return fill(VERSION.line, { n: release.number, date });
}
