// Phase 2d: the game's own marks on the board (the last move, the legal moves of a piece picked up,
// the king in check, and the checklist's lit squares), drawn by a small cm-chessboard extension in a
// group of its own, under the pieces and the coordinates. They use fc-* classes and never the
// Markers extension's "marker" classes, so the coach's markers stay separate.
import { Extension, EXTENSION_POINT } from "../vendor/cm-chessboard@8.15.8/src/model/Extension.js";
import { Svg } from "../vendor/cm-chessboard@8.15.8/src/lib/Svg.js";

export const MARK = { last: "last", check: "check", lit: "lit", moved: "moved", dot: "dot", ring: "ring" };

export class Highlights extends Extension {
  constructor(chessboard) {
    super(chessboard);
    this.marks = []; // [{ square, kind }]
    this.group = Svg.addElement(chessboard.view.svg, "g", { class: "fc-highlights" });
    this.attach();
    this.registerExtensionPoint(EXTENSION_POINT.afterRedrawBoard, () => this.draw());
    chessboard.setHighlights = (marks) => {
      this.marks = marks.filter((m) => /^[a-h][1-8]$/.test(m.square) && Object.values(MARK).includes(m.kind));
      this.draw();
    };
    chessboard.getHighlights = () => [...this.marks];
  }

  // Just above the squares, under the coordinates and the pieces.
  attach() {
    const view = this.chessboard.view;
    if (view.coordinatesGroup && this.group.nextSibling !== view.coordinatesGroup) view.svg.insertBefore(this.group, view.coordinatesGroup);
  }

  draw() {
    this.attach();
    while (this.group.firstChild) this.group.removeChild(this.group.firstChild);
    const view = this.chessboard.view;
    const w = view.squareWidth;
    const h = view.squareHeight;
    for (const { square, kind } of this.marks) {
      const p = view.squareToPoint(square);
      if (kind === MARK.dot) {
        Svg.addElement(this.group, "circle", { class: "fc-dot", cx: p.x + w / 2, cy: p.y + h / 2, r: w * 0.16, "data-mark": square });
      } else if (kind === MARK.ring) {
        Svg.addElement(this.group, "circle", { class: "fc-ring", cx: p.x + w / 2, cy: p.y + h / 2, r: w * 0.44, "stroke-width": w * 0.08, "data-mark": square });
      } else {
        Svg.addElement(this.group, "rect", { class: `fc-${kind}`, x: p.x, y: p.y, width: w, height: h, "data-mark": square });
      }
    }
  }
}
