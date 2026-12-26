import { describe, expect, it, vi } from "vitest";
import type { H5PIntegration } from "../src/shared/h5p";
import { autofillH5P } from "../src/utils/autofill-h5p";
import { extractFromContents } from "../src/utils/extract-h5p";
import { highlightH5P } from "../src/utils/highlight-h5p";
import { resetDom } from "./helpers";

describe("DragText", () => {
  it("extracts raw H5P.DragText 1.10 and legacy wrapped format", () => {
    const result = extractFromContents({
      raw: {
        library: "H5P.DragText 1.10",
        jsonContent: JSON.stringify({
          textField: "1 *microphone* – a device\n2 *screen* – a surface",
        }),
      },
      legacy: {
        library: "H5P.DragText 1.10",
        jsonContent: JSON.stringify({
          library: "H5P.DragText 1.10",
          params: { textField: "1. *alpha* – first\n2. *beta* – second" },
        }),
      },
    });

    expect(result.items).toHaveLength(2);
    expect(result.items[0]).toMatchObject({ type: "DragText" });
    expect(result.items[0].type === "DragText" && result.items[0].pairs.map((p) => p.left)).toEqual([
      "microphone",
      "screen",
    ]);
    expect(result.items[1].type === "DragText" && result.items[1].pairs.map((p) => p.left)).toEqual([
      "alpha",
      "beta",
    ]);
  });

  it("highlights wide-screen draggables and autofills via drop()", () => {
    const contents: H5PIntegration["contents"] = {
      cid: {
        library: "H5P.DragText 1.10",
        jsonContent: JSON.stringify({
          library: "H5P.DragText 1.10",
          params: { textField: "1. *alpha* – first\n2. *beta* – second" },
        }),
      },
    };
    const result = extractFromContents(contents);
    resetDom(
      `<div class="h5p-drag-text">` +
        `<div class="h5p-drag-dropzone-container"><div class="ui-droppable"></div></div>` +
        `<div class="h5p-drag-dropzone-container"><div class="ui-droppable"></div></div>` +
        `<div class="h5p-drag-draggables-container">` +
        `<div class="ui-draggable h5p-drag-draggable-wide-screen"><span>alpha</span><span class="h5p-hidden-read">1 из 2</span></div>` +
        `<div class="ui-draggable h5p-drag-draggable-wide-screen"><span>beta</span><span class="h5p-hidden-read">2 из 2</span></div>` +
        `</div></div>`,
    );

    expect(highlightH5P(document, result.items)).toBe(4);
    expect(
      [...document.querySelectorAll(".h5p-drag-draggable-wide-screen")].every((node) =>
        node.classList.contains("moodle-answers-highlight"),
      ),
    ).toBe(true);

    const drop = vi.fn();
    const resetTask = vi.fn();
    (window as unknown as { H5P: unknown }).H5P = {
      instances: {
        "1": {
          libraryInfo: { machineName: "H5P.DragText" },
          draggables: [{ initialIndex: 0 }, { initialIndex: 1 }],
          droppables: [{ index: 1 }, { index: 2 }],
          drop,
          resetTask,
        },
      },
    };

    expect(autofillH5P(document, window, result.items)).toBe(2);
    expect(resetTask).toHaveBeenCalledTimes(1);
    expect(drop).toHaveBeenCalledTimes(2);
    expect(drop).toHaveBeenNthCalledWith(
      1,
      { initialIndex: 0 },
      { index: 1 },
    );
    expect(drop).toHaveBeenNthCalledWith(
      2,
      { initialIndex: 1 },
      { index: 2 },
    );
  });
});
