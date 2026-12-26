import { describe, expect, it, vi } from "vitest";
import type { H5PIntegration } from "../src/shared/h5p";
import { autofillH5P } from "../src/utils/autofill-h5p";
import { extractFromContents } from "../src/utils/extract-h5p";
import { highlightH5P } from "../src/utils/highlight-h5p";
import { resetDom } from "./helpers";

const contents: H5PIntegration["contents"] = {
  cid: {
    library: "H5P.TrueFalse 1.8",
    jsonContent: JSON.stringify({
      library: "H5P.TrueFalse 1.8",
      params: { question: "The sky is blue.", correct: true },
    }),
  },
};

describe("True/False", () => {
  it("extracts, highlights and selects the correct option", () => {
    const result = extractFromContents(contents);
    expect(result.items).toEqual([
      { type: "TrueFalse", question: "The sky is blue.", correct: true },
    ]);

    resetDom(
      `<div class="h5p-true-false">` +
        `<div class="h5p-question-introduction">The sky is blue.</div>` +
        `<div class="h5p-true-false-answer">True</div>` +
        `<div class="h5p-true-false-answer">False</div>` +
        `</div>`,
    );

    expect(highlightH5P(document, result.items)).toBe(1);
    const answers = [
      ...document.querySelectorAll<HTMLElement>(".h5p-true-false-answer"),
    ];
    expect(answers[0].classList.contains("moodle-answers-highlight")).toBe(true);

    const click = vi.fn();
    answers[0].addEventListener("click", click);
    expect(autofillH5P(document, window, result.items)).toBe(1);
    expect(click).toHaveBeenCalledTimes(1);
  });
});
