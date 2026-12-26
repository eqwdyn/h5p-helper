import { describe, expect, it, vi } from "vitest";
import type { H5PIntegration } from "../src/shared/h5p";
import { autofillH5P } from "../src/utils/autofill-h5p";
import { extractFromContents } from "../src/utils/extract-h5p";
import { highlightH5P } from "../src/utils/highlight-h5p";
import { resetDom } from "./helpers";

const contents: H5PIntegration["contents"] = {
  cid: {
    library: "H5P.MultiChoice 1.16",
    jsonContent: JSON.stringify({
      library: "H5P.MultiChoice 1.16",
      params: {
        question: "Capital of France?",
        answers: [
          { text: "London", correct: false },
          { text: "Paris", correct: true },
        ],
      },
    }),
  },
};

describe("MultiChoice", () => {
  it("extracts, highlights and selects the correct answer", () => {
    const result = extractFromContents(contents);
    expect(result.items).toEqual([
      { type: "MultiChoice", question: "Capital of France?", correct: ["Paris"] },
    ]);

    resetDom(
      `<div class="h5p-multichoice">` +
        `<div class="h5p-question-introduction">Capital of France?</div>` +
        `<div class="h5p-answer"><div class="h5p-alternative-inner">London</div></div>` +
        `<div class="h5p-answer"><div class="h5p-alternative-inner">Paris</div></div>` +
        `</div>`,
    );

    expect(highlightH5P(document, result.items)).toBe(1);
    const answers = [...document.querySelectorAll<HTMLElement>(".h5p-answer")];
    expect(answers[1].classList.contains("moodle-answers-highlight")).toBe(true);

    const click = vi.fn();
    answers[1].addEventListener("click", click);
    expect(autofillH5P(document, window, result.items)).toBe(1);
    expect(click).toHaveBeenCalledTimes(1);
  });
});
