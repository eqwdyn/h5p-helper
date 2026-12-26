import { describe, expect, it, vi } from "vitest";
import type { H5PIntegration } from "../src/shared/h5p";
import { autofillH5P } from "../src/utils/autofill-h5p";
import { extractFromContents } from "../src/utils/extract-h5p";
import { highlightH5P } from "../src/utils/highlight-h5p";
import { resetDom } from "./helpers";

const contents: H5PIntegration["contents"] = {
  cid: {
    library: "H5P.Flashcards 1.6",
    jsonContent: JSON.stringify({
      cards: [
        { text: "meetings with reporters", answer: "press conference" },
        { text: "a show or display", answer: "demonstration" },
      ],
    }),
  },
};

describe("Flashcards", () => {
  it("extracts cards, shows hints and fills inputs", () => {
    const result = extractFromContents(contents);
    expect(result.items).toEqual([
      {
        type: "Flashcards",
        cards: [
          { text: "meetings with reporters", answer: "press conference" },
          { text: "a show or display", answer: "demonstration" },
        ],
      },
    ]);

    resetDom(
      `<div class="h5p-flashcards">` +
        `<div class="h5p-card"><div class="h5p-imagetext">meetings with reporters</div>` +
        `<div class="h5p-answer"><div class="h5p-input"><input class="h5p-textinput"></div></div></div>` +
        `<div class="h5p-card"><div class="h5p-imagetext">a show or display</div>` +
        `<div class="h5p-answer"><div class="h5p-input"><input class="h5p-textinput"></div></div></div>` +
        `</div>`,
    );

    const inputs = [...document.querySelectorAll<HTMLInputElement>("input.h5p-textinput")];
    const inputEvent = vi.fn();
    inputs[0].addEventListener("input", inputEvent);
    expect(highlightH5P(document, result.items)).toBe(2);
    expect(document.querySelectorAll(".moodle-answers-hint")).toHaveLength(2);

    expect(autofillH5P(document, window, result.items)).toBe(2);
    expect(inputs.map((input) => input.value)).toEqual([
      "press conference",
      "demonstration",
    ]);
    expect(inputEvent).toHaveBeenCalledTimes(1);
  });
});
