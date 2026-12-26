import { describe, expect, it, vi } from "vitest";
import type { H5PIntegration } from "../src/shared/h5p";
import { autofillH5P } from "../src/utils/autofill-h5p";
import { extractFromContents } from "../src/utils/extract-h5p";
import { highlightH5P } from "../src/utils/highlight-h5p";
import { resetDom } from "./helpers";

const contents: H5PIntegration["contents"] = {
  cid: {
    library: "H5P.Crossword 0.4",
    jsonContent: JSON.stringify({
      words: [
        { clue: "to stop talking for a short time before continuing", answer: "PAUSE" },
        {
          clue: "serious and often showing that you do not approve of somebody/something",
          answer: "STERN",
        },
      ],
    }),
  },
};

function clueWrapper(clue: string, answerLength: number, number: number): string {
  return (
    `<div class="h5p-crossword-input-fields-group-wrapper">` +
    `<div class="h5p-crossword-input-fields-group-wrapper-clue">` +
    `<div class="h5p-crossword-input-fields-group-clue-id">${number}</div>` +
    `<div class="h5p-crossword-input-fields-group-clue-content">` +
    `<span class="h5p-crossword-input-fields-group-clue">${clue}</span>` +
    `</div></div>` +
    `<input class="h5p-crossword-input-fields-group-input" maxlength="${answerLength}">` +
    `</div>`
  );
}

describe("Crossword", () => {
  it("extracts clues, highlights inputs and fills the grid via H5P API", () => {
    const result = extractFromContents(contents);
    expect(result.items).toEqual([
      {
        type: "Crossword",
        clues: [
          { clue: "to stop talking for a short time before continuing", answer: "PAUSE" },
          {
            clue: "serious and often showing that you do not approve of somebody/something",
            answer: "STERN",
          },
        ],
      },
    ]);

    resetDom(
      `<div class="h5p-crossword"><div class="h5p-crossword-input-fields-group">` +
        clueWrapper("to stop talking for a short time before continuing", 5, 3) +
        clueWrapper(
          "serious and often showing that you do not approve of somebody/something",
          5,
          8,
        ) +
        `</div></div>`,
    );

    const inputs = [
      ...document.querySelectorAll<HTMLInputElement>(
        "input.h5p-crossword-input-fields-group-input",
      ),
    ];
    expect(highlightH5P(document, result.items)).toBe(2);
    expect(inputs.every((input) => input.classList.contains("moodle-answers-highlight"))).toBe(
      true,
    );

    const handleFieldInput = vi.fn();
    const setInputFieldValue = vi.fn((input: HTMLInputElement, value: string) => {
      input.value = value.toUpperCase();
    });
    (window as unknown as { H5P: unknown }).H5P = {
      instances: {
        "1": {
          libraryInfo: { machineName: "H5P.Crossword" },
          content: {
            crosswordLayout: {
              result: [
                { clueId: 3, orientation: "across", answer: "PAUSE" },
                { clueId: 8, orientation: "across", answer: "STERN" },
              ],
            },
            handleFieldInput,
            inputarea: {
              inputFields: [
                { clueId: 3, orientation: "across", inputField: inputs[0] },
                { clueId: 8, orientation: "across", inputField: inputs[1] },
              ],
              setInputFieldValue,
            },
          },
        },
      },
    };

    expect(autofillH5P(document, window, result.items)).toBe(2);
    expect(handleFieldInput).toHaveBeenCalledTimes(2);
    expect(handleFieldInput).toHaveBeenCalledWith({
      clueId: 3,
      orientation: "across",
      cursorPosition: 4,
      text: "PAUSE",
      readOffset: -1,
    });
    expect(setInputFieldValue).toHaveBeenCalledTimes(2);
    expect(inputs.map((input) => input.value)).toEqual(["PAUSE", "STERN"]);
  });
});
