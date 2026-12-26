import { describe, expect, it, vi } from "vitest";
import type { H5PIntegration } from "../src/shared/h5p";
import { autofillH5P } from "../src/utils/autofill-h5p";
import { extractFromContents } from "../src/utils/extract-h5p";
import { highlightH5P } from "../src/utils/highlight-h5p";
import { resetDom } from "./helpers";

const contents: H5PIntegration["contents"] = {
  cid: {
    library: "H5P.Blanks 1.15",
    jsonContent: JSON.stringify({
      library: "H5P.Blanks 1.15",
      params: { questions: ["The *capital* of France is *Paris*."] },
    }),
  },
};

describe("Blanks", () => {
  it("extracts answers, highlights inputs and fills them", () => {
    const result = extractFromContents(contents);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      type: "Blanks",
      answers: ["capital", "Paris"],
    });

    resetDom(
      `<div class="h5p-blanks">` +
        `<div class="h5p-question-content">The capital of France is Paris.</div>` +
        `<span class="h5p-input-wrapper"><input class="h5p-text-input"></span>` +
        `<span class="h5p-input-wrapper"><input class="h5p-text-input"></span>` +
        `</div>`,
    );

    const inputs = [...document.querySelectorAll<HTMLInputElement>("input.h5p-text-input")];
    const inputEvent = vi.fn();
    inputs[0].addEventListener("input", inputEvent);
    expect(highlightH5P(document, result.items)).toBe(2);
    expect(
      inputs.every((input) => input.classList.contains("moodle-answers-highlight")),
    ).toBe(true);

    expect(autofillH5P(document, window, result.items)).toBe(2);
    expect(inputs.map((input) => input.value)).toEqual(["capital", "Paris"]);
    expect(inputEvent).toHaveBeenCalledTimes(1);
  });
});
