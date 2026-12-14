// Phase 2g: the Board colours screen, opened from How you are doing (never during a game). The three
// boards side by side as large choices; choosing one uses it at once on every board and keeps it on
// the device. Every word comes from review-text.js; everything is set with textContent.
import { COLOUR_IDS, loadBoardColour, saveBoardColour } from "./board-colours.js";
import { BOARD_COLOURS } from "./review-text.js";

const $ = (id) => document.getElementById(id);

// Shows the colour on every board of the game (the stylesheet follows body[data-board-colour]).
export function applyBoardColour(colour) {
  document.body.dataset.boardColour = colour;
}

export function createColoursScreen({ storage, onBack }) {
  const el = { root: $("colours"), heading: $("colours-heading"), intro: $("colours-intro"), choices: $("board-choices"), back: $("colours-back") };
  el.heading.textContent = BOARD_COLOURS.heading;
  el.intro.textContent = BOARD_COLOURS.intro;
  el.back.setAttribute("aria-label", BOARD_COLOURS.back);
  const inputs = COLOUR_IDS.map((id) => {
    const label = document.createElement("label");
    label.className = "board-choice";
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "board-colour";
    input.value = id;
    const swatch = document.createElement("span");
    swatch.className = "swatch";
    swatch.dataset.colour = id;
    swatch.setAttribute("aria-hidden", "true");
    const name = document.createElement("span");
    name.textContent = BOARD_COLOURS.names[id];
    label.append(input, swatch, name);
    el.choices.append(label);
    input.addEventListener("change", () => {
      if (!input.checked) return;
      saveBoardColour(storage, id);
      applyBoardColour(id);
      el.root.dataset.colour = id;
    });
    return input;
  });

  function open() {
    const colour = loadBoardColour(storage);
    for (const input of inputs) input.checked = input.value === colour;
    el.root.dataset.colour = colour;
    el.root.dataset.state = "open";
    el.root.hidden = false;
  }

  function close() {
    el.root.hidden = true;
    el.root.dataset.state = "none";
  }

  el.back.addEventListener("click", () => onBack());
  return { open, close };
}

