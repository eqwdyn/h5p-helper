import { describe, expect, it, vi } from "vitest";
import type { H5PIntegration } from "../src/shared/h5p";
import { autofillH5P } from "../src/utils/autofill-h5p";
import { extractFromContents } from "../src/utils/extract-h5p";
import { highlightH5P } from "../src/utils/highlight-h5p";
import { mockRect, resetDom, textWithoutHiddenRead } from "./helpers";

function dragQuestionContents(task: unknown): H5PIntegration["contents"] {
  return {
    cid: {
      library: "H5P.DragQuestion 1.14",
      jsonContent: JSON.stringify({ question: { task }, behaviour: {} }),
    },
  };
}

function imageElement(alt: string) {
  return {
    type: { library: "H5P.Image 1.1", params: { alt } },
  };
}

function textElement(text: string) {
  return {
    type: {
      library: "H5P.AdvancedText 1.1",
      params: { text: `<p><span>${text}</span></p>` },
    },
  };
}

function zone(label: string, correctElements: string[], single = false) {
  return {
    label: `<div>${label}</div>\n`,
    correctElements,
    showLabel: false,
    single,
  };
}

describe("DragQuestion", () => {
  it("highlights image cards and drops them into labelled text zones", () => {
    const result = extractFromContents(
      dragQuestionContents({
        elements: [imageElement("microphone"), imageElement("screen")],
        dropZones: [zone("microphone", ["0"]), zone("screen", ["1"])],
      }),
    );
    expect(result.items).toHaveLength(1);
    const item = result.items[0];
    expect(item.type).toBe("DragQuestion");
    if (item.type !== "DragQuestion") throw new Error("wrong type");
    expect(item.pairs).toEqual([
      { draggable: "microphone", dropZone: "microphone" },
      { draggable: "screen", dropZone: "screen" },
    ]);

    resetDom(
      `<div class="h5p-dragquestion">` +
        `<div class="h5p-draggable"><img alt="microphone"></div>` +
        `<div class="h5p-draggable"><img alt="screen"></div>` +
        `<div class="h5p-dropzone"><div class="h5p-label">microphone</div><div class="h5p-inner ui-droppable"></div></div>` +
        `<div class="h5p-dropzone"><div class="h5p-label">screen</div><div class="h5p-inner ui-droppable"></div></div>` +
        `</div>`,
    );

    expect(highlightH5P(document, result.items)).toBe(2);
    const draggables = [...document.querySelectorAll<HTMLElement>(".h5p-draggable")];
    const dropZones = [...document.querySelectorAll<HTMLElement>(".h5p-dropzone")];
    expect(
      draggables.every((node) => node.querySelector(".moodle-answers-hint")),
    ).toBe(true);
    expect(dropZones.every((node) => node.querySelector(".moodle-answers-hint"))).toBe(false);

    let cursor = 100;
    for (const node of [...draggables, ...dropZones]) {
      mockRect(node, cursor, node.classList.contains("h5p-dropzone") ? 500 : 50);
      if (node.classList.contains("h5p-dropzone")) {
        mockRect(node.querySelector(".h5p-inner") as Element, cursor, 500);
      }
      cursor += 40;
    }

    const order: string[] = [];
    for (const node of draggables) {
      node.addEventListener("mousedown", () =>
        order.push(node.querySelector("img")?.alt ?? ""),
      );
    }
    const mouseup = vi.fn();
    dropZones[0]
      .querySelector(".h5p-inner")
      ?.addEventListener("mouseup", () => mouseup());
    dropZones[1]
      .querySelector(".h5p-inner")
      ?.addEventListener("mouseup", () => mouseup());

    expect(autofillH5P(document, window, result.items)).toBe(2);
    expect(order).toEqual(["microphone", "screen"]);
    expect(mouseup).toHaveBeenCalledTimes(2);
  });

  it("matches shuffled text cards by text and puts hints on picture zones", () => {
    const result = extractFromContents(
      dragQuestionContents({
        elements: [textElement("bar chart"), textElement("pie chart")],
        dropZones: [zone("1", ["0"]), zone("2", ["1"])],
      }),
    );
    resetDom(
      `<div class="h5p-dragquestion">` +
        `<div class="h5p-draggable"><div class="h5p-advanced-text"><p>pie chart</p></div><span class="h5p-hidden-read">Захвачено</span></div>` +
        `<div class="h5p-draggable"><div class="h5p-advanced-text"><p>bar chart</p></div><span class="h5p-hidden-read">Захвачено</span></div>` +
        `<div class="h5p-dropzone"><div class="h5p-inner ui-droppable"></div></div>` +
        `<div class="h5p-dropzone"><div class="h5p-inner ui-droppable"></div></div>` +
        `</div>`,
    );

    expect(highlightH5P(document, result.items)).toBe(2);
    const hints = [...document.querySelectorAll(".moodle-answers-hint")];
    expect(hints).toHaveLength(2);
    expect(hints.every((hint) => hint.closest(".h5p-dropzone"))).toBe(true);
    expect(hints.map((hint) => hint.textContent)).toEqual([
      "✓ bar chart",
      "✓ pie chart",
    ]);

    const draggables = [...document.querySelectorAll<HTMLElement>(".h5p-draggable")];
    const dropZones = [...document.querySelectorAll<HTMLElement>(".h5p-dropzone")];
    let cursor = 100;
    for (const node of draggables) {
      mockRect(node, cursor, 50);
      cursor += 40;
    }
    for (const node of dropZones) {
      mockRect(node.querySelector(".h5p-inner") as Element, cursor, 500);
      cursor += 40;
    }

    const order: string[] = [];
    for (const node of draggables) {
      node.addEventListener("mousedown", () =>
        order.push(textWithoutHiddenRead(node)),
      );
    }
    const zonesDropped: number[] = [];
    dropZones.forEach((node, index) => {
      node.querySelector(".h5p-inner")?.addEventListener("mouseup", () =>
        zonesDropped.push(index),
      );
    });

    expect(autofillH5P(document, window, result.items)).toBe(2);
    expect(order).toEqual(["bar chart", "pie chart"]);
    expect(zonesDropped).toEqual([0, 1]);
  });

  it("supports multi-element dropzones (Upward / Downward / Other)", () => {
    const result = extractFromContents(
      dragQuestionContents({
        elements: [
          textElement("go up"),
          textElement("rise"),
          textElement("go down"),
          textElement("fall"),
          textElement("stay the same"),
          textElement("fluctuate"),
        ],
        dropZones: [
          zone("Upward", ["0", "1"]),
          zone("Downward", ["2", "3"]),
          zone("Other", ["4", "5"]),
        ],
      }),
    );
    const item = result.items[0];
    expect(item.type).toBe("DragQuestion");
    if (item.type !== "DragQuestion") throw new Error("wrong type");
    expect(item.pairs).toHaveLength(6);
    expect(item.pairs.map((pair) => pair.dropZone)).toEqual([
      "Upward",
      "Upward",
      "Downward",
      "Downward",
      "Other",
      "Other",
    ]);

    resetDom(
      `<div class="h5p-dragquestion">` +
        `<div class="h5p-draggable"><p>fluctuate</p><span class="h5p-hidden-read">Захвачено</span></div>` +
        `<div class="h5p-draggable"><p>go down</p><span class="h5p-hidden-read">Захвачено</span></div>` +
        `<div class="h5p-draggable"><p>stay the same</p><span class="h5p-hidden-read">Захвачено</span></div>` +
        `<div class="h5p-draggable"><p>rise</p><span class="h5p-hidden-read">Захвачено</span></div>` +
        `<div class="h5p-draggable"><p>go up</p><span class="h5p-hidden-read">Захвачено</span></div>` +
        `<div class="h5p-draggable"><p>fall</p><span class="h5p-hidden-read">Захвачено</span></div>` +
        `<div class="h5p-dropzone"><div class="h5p-inner ui-droppable"></div></div>` +
        `<div class="h5p-dropzone"><div class="h5p-inner ui-droppable"></div></div>` +
        `<div class="h5p-dropzone"><div class="h5p-inner ui-droppable"></div></div>` +
        `</div>`,
    );

    expect(highlightH5P(document, result.items)).toBe(6);
    const draggables = [...document.querySelectorAll<HTMLElement>(".h5p-draggable")];
    const dropZones = [...document.querySelectorAll<HTMLElement>(".h5p-dropzone")];
    expect(
      dropZones.filter((node) => node.classList.contains("moodle-answers-highlight")),
    ).toHaveLength(3);
    expect(
      [...document.querySelectorAll(".moodle-answers-hint")].filter((hint) =>
        hint.closest(".h5p-dropzone"),
      ),
    ).toHaveLength(0);
    expect(
      draggables.map((node) => ({
        text: textWithoutHiddenRead(node),
        hint: node.querySelector<HTMLElement>(".moodle-answers-hint")?.textContent,
      })),
    ).toEqual([
      { text: "fluctuate", hint: "✓ Other" },
      { text: "go down", hint: "✓ Downward" },
      { text: "stay the same", hint: "✓ Other" },
      { text: "rise", hint: "✓ Upward" },
      { text: "go up", hint: "✓ Upward" },
      { text: "fall", hint: "✓ Downward" },
    ]);

    let cursor = 100;
    for (const node of draggables) {
      mockRect(node, cursor, 50);
      cursor += 40;
    }
    for (const node of dropZones) {
      mockRect(node.querySelector(".h5p-inner") as Element, cursor, 500);
      cursor += 40;
    }

    const order: string[] = [];
    for (const node of draggables) {
      node.addEventListener("mousedown", () =>
        order.push(textWithoutHiddenRead(node)),
      );
    }
    const zonesDropped: number[] = [];
    dropZones.forEach((node, index) => {
      node.querySelector(".h5p-inner")?.addEventListener("mouseup", () =>
        zonesDropped.push(index),
      );
    });

    expect(autofillH5P(document, window, result.items)).toBe(6);
    expect(order).toEqual(["go up", "rise", "go down", "fall", "stay the same", "fluctuate"]);
    expect(zonesDropped).toEqual([0, 0, 1, 1, 2, 2]);
  });
});
